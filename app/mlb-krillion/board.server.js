import {createHash} from "node:crypto";
import {publicationBytes} from "./publication.server.js";
import {scoringVersion} from "./flight.js";


const digestPattern = /^[a-f0-9]{64}$/;
let cached;

async function readPinned(folder, digest) {
  if (!digestPattern.test(digest)) throw Error("Invalid publication digest");
  const bytes = await publicationBytes(folder, digest + ".json");
  if (createHash("sha256").update(bytes).digest("hex") !== digest) throw Error("Publication checksum mismatch");
  return JSON.parse(bytes);
}

export async function loadBoard(day, pinned) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw Error("Invalid date");
  const digest = pinned ?? JSON.parse(await publicationBytes("days", day + ".json"));
  if (cached?.digest === digest && cached.day === day) return cached;
  const board = await readPinned("boards", digest);
  if (board.day !== day || board.version !== scoringVersion || board.rounds.length !== 7) throw Error("Invalid board");
  const players = await readPinned("rosters", board.rosterSha256);
  const directory = players.map(([id,name,pos,start,end]) => ({id,name,pos,start,end}));
  const extraPlayers = Object.fromEntries(players.map(([id,...fields]) => [id,fields]));
  const prompts = board.rounds.map(prompt => {
    const entries = Object.entries(prompt.answers);
    if (!entries.length || entries.some(([id, [value,year,recognition,tier]]) =>
      !extraPlayers[id] || ![value,year,recognition].every(Number.isFinite) || ![10,20,35,60,100].includes(tier))) throw Error("Invalid published answers");
    return {...prompt,extraPlayers};
  });
  cached = {digest,day,prompts,directory};
  return cached;
}
