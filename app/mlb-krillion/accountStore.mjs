import { GetCommand, PutCommand, QueryCommand, TransactWriteCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";

const totalRounds = 7;
const gameType = "MLB_KRILLION";

const leaderboardScope = day => `${gameType}#${day}`;
export const guestUserID = attemptID => "guest-" + attemptID;
const entryKey = (day, userID) => ({id: leaderboardScope(day) + "#" + userID});
const claimKey = attemptID => ({id: "claim#" + attemptID});

async function readDailyEntries(client, table, day, projection, limit) {
  const entries = [];
  const abortSignal = AbortSignal.timeout(6000);
  let cursor;
  do {
    const page = await client.send(new QueryCommand({
      TableName: table,
      IndexName: "byScopeAndRank",
      KeyConditionExpression: "scopeKey = :scope",
      ExpressionAttributeValues: { ":scope": leaderboardScope(day) },
      ProjectionExpression: projection,
      ExclusiveStartKey: cursor,
      Limit: limit && limit - entries.length,
    }), { abortSignal });
    entries.push(...(page.Items ?? []));
    cursor = page.LastEvaluatedKey;
  } while (cursor && (!limit || entries.length < limit));
  return entries;
}

export function readStandings(client, table, day) {
  return readDailyEntries(client, table, day, "id, userID, username, gridiron, primaryValue, tiebreakMs", 100);
}

export async function readFinisherScores(client, table, day, finisher) {
  const rows = await readDailyEntries(client, table, day, finisher ? "id, primaryValue" : "primaryValue");
  // The index can lag the finish that this same response just saved.
  if (finisher && !rows.some(row => row.id === entryKey(day, finisher.userID).id)) {
    rows.push({primaryValue:finisher.total});
  }
  return rows.map(row => row.primaryValue).filter(score => Number.isFinite(score) && score >= 0).sort((a,b) => a-b);
}

export function dailyEntry({ day, userID, username, gridiron, total, correct, elapsedMs, stamp }) {
  const scopeKey = leaderboardScope(day);
  const pad = value => String(value).padStart(7, "0");
  return {
    ...entryKey(day,userID),
    scopeKey,
    userScopeKey: `${userID}#${scopeKey}`,
    userID,
    username,
    gridiron,
    gameType,
    dateET: day,
    gameID: day,
    didWin: correct > 0,
    attempts: 1,
    completionTime: elapsedMs,
    primaryValue: total,
    tiebreakMs: elapsedMs,
    rankSortKey: `${pad(9_999_999 - total)}#${pad(elapsedMs)}#${userID}`,
    createdAt: stamp,
    updatedAt: stamp,
    __typename: "DailyGameLeaderboardEntry",
  };
}

export async function rankGuest(client, tables, day, attemptID, run, total, correct) {
  const userID = guestUserID(attemptID);
  const row = dailyEntry({day,userID,username:"Guest",gridiron:0,total,correct,
    elapsedMs:run.elapsedMs,stamp:new Date().toISOString()});
  try {
    await client.send(new TransactWriteCommand({TransactItems:[
      {ConditionCheck:{TableName:tables.attempts,Key:claimKey(attemptID),ConditionExpression:"attribute_not_exists(id)"}},
      {Put:{TableName:tables.leaderboard,Item:row,ConditionExpression:"attribute_not_exists(id)",
        ReturnValuesOnConditionCheckFailure:"ALL_OLD"}},
    ]}));
    return {name:"Guest",named:false};
  } catch (error) {
    if (error.name !== "TransactionCanceledException") throw error;
    if (error.CancellationReasons?.[0]?.Code === "ConditionalCheckFailed") return null;
    if (error.CancellationReasons?.[1]?.Code !== "ConditionalCheckFailed") throw error;
    const existing = error.CancellationReasons[1].Item;
    const name=existing?.username?.S ?? existing?.username ?? "Guest";
    return {name,named:(existing?.guestNameSet?.BOOL ?? existing?.guestNameSet) === true};
  }
}

export async function nameGuest(client, table, day, attemptID, name) {
  await client.send(new UpdateCommand({
    TableName:table,Key:entryKey(day,guestUserID(attemptID)),
    ConditionExpression:"attribute_exists(id)",
    UpdateExpression:"SET username = :name, guestNameSet = :named, updatedAt = :stamp",
    ExpressionAttributeValues:{":name":name,":named":true,":stamp":new Date().toISOString()},
  }));
}

// Called by the trusted flight scorer with its authenticated Cognito subject.
export function createAccountStore(client, tables, userID, day, boardChecksum, guestID) {
  const key = { id: `mlb-krillion:${userID}:${day}` };
  const find = async () => (await client.send(new GetCommand({
    TableName: tables.attempts, Key: key, ConsistentRead: true,
  }))).Item;
  const decode = value => typeof value === "string" ? JSON.parse(value) : value;

  async function read() {
    const item = await find();
    return item && { ...item, boardHash: item.boardChecksum, run: decode(item.flight) };
  }

  async function save(run, revision) {
    if (!boardChecksum) throw new Error("Missing official board checksum.");
    const stamp = new Date().toISOString();
    try {
      const put = {
        TableName: tables.attempts,
        Item: {
          ...key, userID, gameID: day, boardChecksum, revision: (revision ?? 0) + 1,
          completed: run.picks.length === totalRounds, flight: JSON.stringify(run),
          createdAt: (await find())?.createdAt ?? stamp, updatedAt: stamp, __typename: "UserMLBKrillionGame",
        },
        ConditionExpression: revision == null
          ? "attribute_not_exists(id)"
          : "revision = :revision AND boardChecksum = :board AND attribute_not_exists(points)",
        ...(revision == null ? {} : { ExpressionAttributeValues: { ":revision": revision, ":board": boardChecksum } }),
      };
      if (revision == null && guestID) {
        await client.send(new TransactWriteCommand({ TransactItems: [
          { Put: put },
          { Put: { TableName: tables.attempts, Item: {...claimKey(guestID), user: userID},
            ConditionExpression: "attribute_not_exists(id)" } },
        ] }));
      } else {
        await client.send(new PutCommand(put));
      }
    } catch (error) {
      if (error.name === "ConditionalCheckFailedException" || error.name === "TransactionCanceledException" && error.CancellationReasons?.some(reason => reason.Code === "ConditionalCheckFailed")) error.conflict = true;
      throw error;
    }
  }

  async function settle(points, total, correct) {
    const saved = await read();
    if (saved?.points != null) return saved.points;
    if (!saved?.completed || saved.boardChecksum !== boardChecksum ||
        !Number.isSafeInteger(saved.run?.elapsedMs)) throw new Error("Official flight is incomplete.");
    const { Item: user } = await client.send(new GetCommand({
      TableName: tables.users, Key: { id: userID }, ConsistentRead: true,
    }));
    if (!user) throw new Error("Diamond profile is unavailable.");
    const stamp = new Date().toISOString();
    try {
      await client.send(new TransactWriteCommand({
        TransactItems: [
          { Update: {
            TableName: tables.attempts, Key: key,
            ConditionExpression: "revision = :revision AND boardChecksum = :board AND attribute_not_exists(points)",
            UpdateExpression: "SET points = :points, flight = :flight, updatedAt = :stamp",
            ExpressionAttributeValues: {
              ":revision": saved.revision, ":board": boardChecksum, ":points": points,
              ":flight": JSON.stringify({ ...saved.run, totalKm: total, correct }), ":stamp": stamp,
            },
          } },
          { Put: {
            TableName: tables.leaderboard, ConditionExpression: "attribute_not_exists(id)",
            Item: dailyEntry({
              day, userID, username: user.username, gridiron: (user.gridiron ?? 0) + points,
              total, correct, elapsedMs: saved.run.elapsedMs, stamp,
            }),
          } },
          { Update: {
            TableName: tables.users, Key: { id: userID }, ConditionExpression: "attribute_exists(id)",
            UpdateExpression: "ADD gridiron :points", ExpressionAttributeValues: { ":points": points },
          } },
          ...(saved.run.guestAttemptID ? [{Delete:{
            TableName:tables.leaderboard,Key:entryKey(day,guestUserID(saved.run.guestAttemptID)),
          }}] : []),
        ],
      }));
    } catch (error) {
      const settled = await read();
      if (settled?.points != null) return settled.points;
      throw error;
    }
    return points;
  }

  async function history() {
    const flights = {};
    let startKey;
    do {
      const page = await client.send(new QueryCommand({
        TableName: tables.attempts, IndexName: "byUserAndGame",
        KeyConditionExpression: "userID = :user",
        ExpressionAttributeValues: { ":user": userID },
        ExclusiveStartKey: startKey,
      }));
      for (const item of page.Items ?? []) {
        if (item.points == null) continue;
        const run = decode(item.flight);
        flights[item.gameID] = [run.totalKm, run.correct];
      }
      startKey = page.LastEvaluatedKey;
    } while (startKey);
    // The just-settled flight can be visible before the index catches up.
    const latest = await read();
    if (latest?.points != null) flights[day] = [latest.run.totalKm, latest.run.correct];
    return flights;
  }

  return { read, save, settle, history };
}
