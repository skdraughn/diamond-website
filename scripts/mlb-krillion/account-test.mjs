import assert from "node:assert/strict";
import {DynamoDBClient,CreateTableCommand} from "@aws-sdk/client-dynamodb";
import {DynamoDBDocumentClient,PutCommand,GetCommand} from "@aws-sdk/lib-dynamodb";

const endpoint=process.env.AWS_ENDPOINT_URL_DYNAMODB;
if(!endpoint || new URL(endpoint).hostname!=="127.0.0.1")throw Error("Account tests require a loopback DynamoDB emulator");
const day="2026-12-02", hash="local-fixture-hash", user="local-account", guest="guest-session-id";
const db=DynamoDBDocumentClient.from(new DynamoDBClient({region:"us-east-1",endpoint}));
const suffix=Date.now();
const attempts="diamond-flight-test-"+suffix, users="diamond-profile-test-"+suffix,leaderboard="diamond-standings-test-"+suffix;
Object.assign(process.env,{MLB_KRILLION_ATTEMPTS_TABLE:attempts,MLB_KRILLION_USERS_TABLE:users,MLB_KRILLION_LEADERBOARD_TABLE:leaderboard});
for(const TableName of [attempts,users,leaderboard])await db.send(new CreateTableCommand({TableName,KeySchema:[{AttributeName:"id",KeyType:"HASH"}],
  AttributeDefinitions:[{AttributeName:"id",AttributeType:"S"},...(TableName===attempts?["userID","gameID"].map(AttributeName=>({AttributeName,AttributeType:"S"})):[])],
  ...(TableName===attempts?{GlobalSecondaryIndexes:[{IndexName:"byUserAndGame",Projection:{ProjectionType:"ALL"},
    KeySchema:[{AttributeName:"userID",KeyType:"HASH"},{AttributeName:"gameID",KeyType:"RANGE"}]}]}:{}),BillingMode:"PAY_PER_REQUEST"}));
const {accountStore}=await import("../../app/mlb-krillion/account.server.js");
const {officialAttempt}=await import("../../app/mlb-krillion/dailyAttempt.server.js");
const {loadBoard}=await import("../../app/mlb-krillion/board.server.js");
const {prompts}=await loadBoard(day);
const now=Date.parse(day+"T17:00:00Z");
const initial={picks:[Object.keys(prompts[0].answers)[0]],version:12,roundMs:25000,elapsedMs:3000,deadline:null};
const store=accountStore(user,day,hash,guest);
await db.send(new PutCommand({TableName:users,Item:{id:user,username:"Local QA",gridiron:11,coins:43}}));
const act=(action,time)=>officialAttempt({store,guest:initial,action,now:time,getPrompts:()=>prompts});
await act({},now);
assert.deepEqual((await store.read()).run.picks,initial.picks);
await assert.rejects(accountStore("other-account",day,hash,guest).save(initial,null));
await assert.rejects(store.settle(80,700,7));
for(let i=1;i<7;i++){
  await act({type:"next",round:i},now+i*5000);
  const pick={type:"pick",round:i,id:Object.keys(prompts[i].answers)[0]};
  await Promise.all([act(pick,now+i*5000+1000),act(pick,now+i*5000+1000)]);
  assert.equal((await store.read()).run.picks.length,i+1);
}
await assert.rejects(accountStore(user,day,"wrong board",null).settle(80,700,7));
const results=await Promise.all([store.settle(50,300,7),store.settle(50,300,7)]);
assert.deepEqual(results,[50,50]);
assert.equal(await store.settle(80,700,7),50);
assert.deepEqual((await store.history())[day],[300,7]);
const {Item}=await db.send(new GetCommand({TableName:users,Key:{id:user}}));
assert.equal(Item.gridiron,61);assert.equal(Item.coins,43);
const {Item:entry}=await db.send(new GetCommand({TableName:leaderboard,Key:{id:"MLB_KRILLION#"+day+"#"+user}}));
assert.equal(entry.primaryValue,300);assert.equal(entry.tiebreakMs,9000);assert.equal(entry.gridiron,61);
console.log("Leaderboard entry, guest claim, concurrent picks, immutable settlement, history and unchanged coins passed.");
