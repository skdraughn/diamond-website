import { DynamoDBClient, GetItemCommand, TransactWriteItemsCommand } from "@aws-sdk/client-dynamodb";

const suffix = "5ezgpew36fe4zjst6hkrfpimze-staging";
const userTable = "User-" + suffix;
const attemptTable = "UserGrillionGame-" + suffix;
let client;
const send = command => (client ??= new DynamoDBClient({region:"us-east-1"})).send(command);

// Stat Stack's three scoring bands award 25/50/80 Gridiron and 3/6/9 coins.
const coinsByGridiron = new Map([[0, 0], [25, 3], [50, 6], [80, 9]]);

export async function claimRankedFlightCoins(userID, day, gridiron, execute = send) {
  const coins = coinsByGridiron.get(gridiron);
  if (coins === undefined) throw new Error("Unknown Grillion reward tier");
  if (!coins) return 0;
  const Key = {id:{S:`grillion:${userID}:${day}`}};
  const read = async () => {
    const {Item} = await execute(new GetItemCommand({TableName:attemptTable, Key, ConsistentRead:true,
      ProjectionExpression:"grillionCoinsPaid"}));
    return Item?.grillionCoinsPaid?.N;
  };
  // Most reopened results cost one projected read. The conditional transaction
  // also covers simultaneous finishes and retries after a lost response.
  const existing = await read();
  if (existing !== undefined) return Number(existing);
  const amount = {N:String(coins)};
  const transaction = new TransactWriteItemsCommand({TransactItems:[
    {Update:{TableName:attemptTable, Key, UpdateExpression:"SET grillionCoinsPaid = :coins",
      ConditionExpression:"userID = :user AND completed = :yes AND attribute_not_exists(grillionCoinsPaid)",
      ExpressionAttributeValues:{":user":{S:userID}, ":yes":{BOOL:true}, ":coins":amount}}},
    {Update:{TableName:userTable, Key:{id:{S:userID}}, UpdateExpression:"ADD coins :coins",
      ConditionExpression:"attribute_exists(id)", ExpressionAttributeValues:{":coins":amount}}},
  ]});
  for (let attempt = 0; ; attempt++) {
    try {
      await execute(transaction);
      return coins;
    } catch (error) {
      const paid = await read();
      if (paid !== undefined) return Number(paid);
      const conflict = error.CancellationReasons?.some(reason => reason.Code === "TransactionConflict");
      if (!conflict || attempt >= 3) throw error;
      await new Promise(resolve => setTimeout(resolve, 50 * 2 ** attempt));
    }
  }
}
