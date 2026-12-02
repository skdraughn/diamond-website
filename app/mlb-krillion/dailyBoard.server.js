import {createHash} from "node:crypto";
import {getDailyGame} from "../lib/dailyGames.server";
import {prepareBoard} from "./flight";

const origin="https://mockdraft-storageb6600-staging.s3.us-east-1.amazonaws.com";
let cached;
async function readBoard(data,day) {
  if (data.idScheme!=="gridiron") return prepareBoard(data,day);
  if (!/^players_basic_[\w.-]+\.json(?:\.gz)?$/.test(data.playerFileName)) throw Error("Invalid Grillion roster file");
  const response=await fetch(origin+"/data/"+data.playerFileName,{cache:"force-cache"});
  if (!response.ok) throw Error("Pinned Grillion roster unavailable");
  const bytes=Buffer.from(await response.arrayBuffer());
  if(createHash("sha256").update(bytes).digest("hex")!==data.playerFileSha256) throw Error("Grillion roster checksum mismatch");
  return prepareBoard(data,day,JSON.parse(bytes));
}
export async function loadDailyBoard(day){
  const game=await getDailyGame("nfl-krillion",day);
  if(!game){
    if(process.env.NODE_ENV==="development" && /^\d{4}-\d{2}-\d{2}$/.test(day)){
      const {readFile}=await import("node:fs/promises");
      const {join}=await import("node:path");
      try{
        const file=join(process.cwd(),"src/app/nfl-krillion/dailies",day+".json");
        return readBoard(JSON.parse(await readFile(file,"utf8")),day);
      }catch(error){if(error.code!=="ENOENT")throw error;}
    }
    return null;
  }
  const hash=game.payloadChecksum;
  const url=origin+"/data/grillion/"+hash+".json";
  if(game.date!==day || ![1,2].includes(game.payloadSchemaVersion) || !/^[a-f0-9]{64}$/.test(hash) || game.payloadURL!==url)
    throw Error("Invalid Grillion publication");
  if(cached?.day===day && cached.hash===hash)return cached.board;
  const response=await fetch(url,{cache:"force-cache"});
  if(!response.ok)throw Error("Grillion payload unavailable");
  const bytes=Buffer.from(await response.arrayBuffer());
  if(bytes.length>2000000 || createHash("sha256").update(bytes).digest("hex")!==hash)
    throw Error("Invalid Grillion checksum");
  const data=JSON.parse(bytes);
  if ((data.idScheme==="gridiron" ? 2 : 1)!==game.payloadSchemaVersion) throw Error("Grillion board schema mismatch");
  const board=await readBoard(data,day);
  cached={day,hash,board};
  return board;
}
