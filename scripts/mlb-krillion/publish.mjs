// Run manually. The default path validates local inputs and performs no AWS writes.
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {S3Client,GetObjectCommand,PutObjectCommand} from "@aws-sdk/client-s3";

import {DynamoDBClient} from "@aws-sdk/client-dynamodb";
import {DynamoDBDocumentClient,PutCommand,GetCommand} from "@aws-sdk/lib-dynamodb";
import config from "../../src/aws-exports.js";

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
  const Bucket="diamondtrivia-public-bucket", region="us-east-1";
  const client=new S3Client({region});
  const db=DynamoDBDocumentClient.from(new DynamoDBClient({region}));
  const TableName="MLBKrillionGame-w4he56fwurcchnasluvbkmeire-prod";
  const publicKey="data/mlb-krillion/"+digest+".json";
  const payloadURL="https://"+Bucket+".s3."+region+".amazonaws.com/"+publicKey;
  const query="query CheckPublication($date:AWSDate!){mlbKrillionGamesByDate(date:$date,limit:2){items{id payloadURL payloadChecksum payloadSchemaVersion adLocked} nextToken}}";
  const response=await fetch(config.aws_appsync_graphqlEndpoint,{method:"POST",headers:{
    "content-type":"application/json","x-api-key":config.aws_appsync_apiKey},body:JSON.stringify({query,variables:{date:day}})});
  const result=await response.json();
  if(!response.ok || result.errors)throw Error("Cannot check existing game");
  const page=result.data.mlbKrillionGamesByDate;
  const matches=row=>row?.payloadChecksum===digest && row.payloadURL===payloadURL && row.payloadSchemaVersion===1 && row.adLocked===false;
  if(page.nextToken || page.items.length>1 || (page.items.length && !matches(page.items[0])))throw Error("Conflicting existing game on "+day);
  for(const [Key,body] of [["data/mlb-krillion/"+rosterKey,roster],[publicKey,boardBytes]]){
    try{await client.send(new PutObjectCommand({Bucket,Key,Body:body,IfNoneMatch:"*",ContentType:"application/json"}));}
    catch(error){if(error.$metadata?.httpStatusCode!==412)throw error;}
    const object=await client.send(new GetObjectCommand({Bucket,Key}));
    if(hash(await object.Body.transformToByteArray())!==hash(body))throw Error("Conflicting published object: "+Key);
    const publicResponse=await fetch("https://"+Bucket+".s3."+region+".amazonaws.com/"+Key);
    if(!publicResponse.ok || hash(Buffer.from(await publicResponse.arrayBuffer()))!==hash(body))throw Error("Public bytes unavailable: "+Key);
  }
  if(!page.items.length){
    const now=new Date().toISOString();
    const item={id:day,date:day,payloadChecksum:digest,payloadURL,payloadSchemaVersion:1,adLocked:false,
      __typename:"MLBKrillionGame",createdAt:now,updatedAt:now};
    try{await db.send(new PutCommand({TableName,Item:item,ConditionExpression:"attribute_not_exists(id)"}));}
    catch(error){
      if(error.name!=="ConditionalCheckFailedException")throw error;
      const existing=(await db.send(new GetCommand({TableName,Key:{id:day},ConsistentRead:true}))).Item;
      if(existing?.date!==day || !matches(existing))throw Error("Conflicting game ID");
    }
  }
  console.log("Verified publication for "+day);
}
