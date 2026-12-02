// Run manually. The default path validates local inputs and performs no AWS writes.
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {S3Client,GetObjectCommand,PutObjectCommand} from "@aws-sdk/client-s3";

const [day,option]=process.argv.slice(2);
if(!/^\d{4}-\d{2}-\d{2}$/.test(day) || (option && option!=="--publish"))throw Error("Usage: node publish.mjs YYYY-MM-DD [--publish]");
const root=new URL("../../data/mlb-krillion/",import.meta.url);
const read=key=>readFile(new URL(key,root));
const hash=b=>createHash("sha256").update(b).digest("hex");
const pointer="days/"+day+".json", dayBytes=await read(pointer), digest=JSON.parse(dayBytes);
if(!/^[a-f0-9]{64}$/.test(digest))throw Error("Bad board digest");
const boardKey="boards/"+digest+".json", boardBytes=await read(boardKey), board=JSON.parse(boardBytes);
if(hash(boardBytes)!==digest || board.day!==day || board.version!==12 || board.rounds?.length!==7 || !/^[a-f0-9]{64}$/.test(board.rosterSha256))throw Error("Invalid board");
const rosterKey="rosters/"+board.rosterSha256+".json", roster=await read(rosterKey);
if(hash(roster)!==board.rosterSha256)throw Error("Invalid roster");
const ids=new Set(JSON.parse(roster).map(r=>r[0]));
for(const clue of board.rounds){
  const entries=Object.entries(clue.answers);
  if(!clue.text || !entries.length || entries.some(([id,a])=>!ids.has(id) || !a.slice(0,3).every(Number.isFinite) || ![10,20,35,60,100].includes(a[3])))throw Error("Invalid evidence: "+clue.text);
}
console.log(day,digest,board.rounds.map(r=>Object.keys(r.answers).length));
if(option==="--publish"){
  const Bucket=process.env.MLB_KRILLION_BOARD_BUCKET;
  if(!Bucket)throw Error("Missing MLB_KRILLION_BOARD_BUCKET");
  const client=new S3Client({});
  for(const [key,body] of [[rosterKey,roster],[boardKey,boardBytes],[pointer,dayBytes]]){
    const Key="mlb-krillion/v1/"+key;
    try{await client.send(new PutObjectCommand({Bucket,Key,Body:body,IfNoneMatch:"*",ContentType:"application/json"}));}
    catch(error){if(error.$metadata?.httpStatusCode!==412)throw error;}
    const object=await client.send(new GetObjectCommand({Bucket,Key}));
    if(hash(await object.Body.transformToByteArray())!==hash(body))throw Error("Conflicting published object: "+Key);
  }
}
