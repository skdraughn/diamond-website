import { createHash } from "node:crypto";

const boardRoot = "https://diamondtrivia-public-bucket.s3.us-east-1.amazonaws.com/data/mlb-krillion";
const hashPattern = /^[0-9a-f]{64}$/;
const query = `query MLBKrillionGamesByDate($date: AWSDate!, $nextToken: String) {
  mlbKrillionGamesByDate(date: $date, nextToken: $nextToken) {
    items { date adLocked payloadURL payloadChecksum payloadSchemaVersion }
    nextToken
  }
}`;

export function publishedBoardLoader({ endpoint, apiKey, fetcher = fetch }) {
  let cache;

  async function checkedPayload(url, checksum) {
    const response = await fetcher(url);
    if (!response.ok) throw new Error("MLB Krillion payload is unavailable.");
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > 4_000_000 || createHash("sha256").update(bytes).digest("hex") !== checksum) {
      throw new Error("MLB Krillion payload checksum does not match.");
    }
    return JSON.parse(bytes);
  }

  return async function loadBoard(day, pinned) {
    let game;
    let nextToken = null;
    do {
      const response = await fetcher(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": apiKey },
        body: JSON.stringify({ query, variables: { date: day, nextToken } }),
        cache: "no-store",
      });
      if (!response.ok) throw new Error("MLB Krillion schedule is unavailable.");
      const result = await response.json();
      const page = result.data?.mlbKrillionGamesByDate;
      if (!page || result.errors?.length) throw new Error("MLB Krillion schedule is unavailable.");
      game = page.items.find(item => item && !item.adLocked && (!pinned || item.payloadChecksum === pinned));
      nextToken = page.nextToken;
    } while (!game && nextToken);

    const digest = game?.payloadChecksum;
    const url = `${boardRoot}/${digest}.json`;
    if (game?.date !== day || game.payloadSchemaVersion !== 1 || !hashPattern.test(digest) || url !== game.payloadURL) {
      throw new Error("MLB Krillion board has not been published.");
    }
    if (cache?.day === day && cache.digest === digest) return cache;
    const board = await checkedPayload(url, digest);
    if (board.day !== day || board.version !== 12 || board.rounds?.length !== 7 || !hashPattern.test(board.rosterSha256)) {
      throw new Error("MLB Krillion board is incomplete.");
    }
    const roster = await checkedPayload(`${boardRoot}/rosters/${board.rosterSha256}.json`, board.rosterSha256);
    if (!Array.isArray(roster) || !roster.length ||
        roster.some(row => !Array.isArray(row) || typeof row[0] !== "string" || typeof row[1] !== "string")) {
      throw new Error("MLB Krillion roster is incomplete.");
    }
    const directory = roster.map(([id, name, pos, start, end]) => ({ id, name, pos, start, end }));
    const extraPlayers = Object.fromEntries(roster.map(([id, ...rest]) => [id, rest]));
    const prompts = board.rounds.map(prompt => {
      const entries = Object.entries(prompt.answers ?? {});
      if (!entries.length || entries.some(([id, [value, season, recognition, tier]]) =>
        !Object.hasOwn(extraPlayers, id) || ![value, season, recognition].every(Number.isFinite) ||
        ![10, 20, 35, 60, 100].includes(tier))) {
        throw new Error("MLB Krillion answer evidence is incomplete.");
      }
      return { ...prompt, extraPlayers };
    });
    cache = { day, digest, prompts, directory };
    return cache;
  };
}
