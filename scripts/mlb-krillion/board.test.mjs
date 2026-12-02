import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {publishedBoardLoader} from "../../app/mlb-krillion/publishedBoard.mjs";

const files=new URL("../../data/mlb-krillion/",import.meta.url);
const publishedRoot="https://diamondtrivia-public-bucket.s3.us-east-1.amazonaws.com/data/mlb-krillion";
async function fixtureFetch(url,options){
  if(options?.method==="POST"){
    const {date}=JSON.parse(options.body).variables;
    let items=[];
    try{
      const digest=JSON.parse(await readFile(new URL("days/"+date+".json",files)));
      items=[{date,adLocked:false,payloadSchemaVersion:1,payloadChecksum:digest,payloadURL:publishedRoot+"/"+digest+".json"}];
    }catch(error){if(error.code!=="ENOENT")throw error;}
    return Response.json({data:{mlbKrillionGamesByDate:{items,nextToken:null}}});
  }
  const key=url.slice(publishedRoot.length+1);
  return new Response(await readFile(new URL(key.startsWith("rosters/")?key:"boards/"+key,files)));
}
const loadBoard=publishedBoardLoader({endpoint:"fixture",apiKey:"fixture",fetcher:fixtureFetch});

import {chartCourse,dayKey,projectedScores,roundAnswers,score} from "../../app/mlb-krillion/flight.js";
import {sceneryOffset} from "../../app/mlb-krillion/ascentBackdrop.js";
import {planTierFlight,sampleTierFlight} from "../../app/mlb-krillion/verticalFlight.js";
import {officialAttempt} from "../../app/mlb-krillion/dailyAttempt.server.js";

test("Eastern rollover selects two independently pinned seven-round boards",async()=>{
  const before=Date.parse("2026-12-03T04:59:59.999Z");
  assert.equal(dayKey(before),"2026-12-02");assert.equal(dayKey(before+1),"2026-12-03");
  const a=await loadBoard(dayKey(before)),b=await loadBoard(dayKey(before+1));
  assert.notEqual(a.digest,b.digest);assert.equal(a.directory.length,20805);
  assert.equal((await loadBoard(a.day,a.digest)).digest,a.digest);
  await assert.rejects(loadBoard(b.day,a.digest));await assert.rejects(loadBoard("2026-12-04"));
});

test("published Diamond identities, season evidence and grades agree in play and review",async()=>{
  const board=await loadBoard("2026-12-02");
  const specific=[["Aaron Judge",0,58],["Tarik Skubal",1,228],["Shohei Ohtani",2,59],["Emmanuel Clase",4,47]];
  for(const [name,index,expected] of specific){
    const who=board.directory.find(p=>p.name===name);
    assert.equal(score(board.prompts[index],who.id).statValue,expected);
  }
  const {prompts}=await loadBoard("2026-12-03");
  const smith=board.directory.filter(p=>p.name==="Will Smith");
  assert.equal(score(prompts[4],smith.find(p=>p.pos==="P").id).valid,true);
  assert.equal(score(prompts[4],smith.find(p=>p.pos==="C").id).valid,false);
  for(const prompt of board.prompts){
    const options=roundAnswers(prompt,null).options;
    for(const row of options){
      const r=score(prompt,row.id);assert.equal(r.km,row.km);assert.equal(r.season,2024);
      assert.equal(r.km,prompt.answers[row.id][3]);
    }
    for(let i=1;i<options.length;i++)if(options[i].recognition===options[i-1].recognition)
      assert.equal(options[i].km,options[i-1].km);
  }
  assert.deepEqual(projectedScores(prompts),projectedScores(prompts));assert.equal(projectedScores(prompts).length,512);
});

test("server clock rejects invalid or late picks and retains the finished flight",async()=>{
  const {prompts}=await loadBoard("2026-12-02");
  const now=Date.parse("2026-12-02T17:00:00Z");
  let run;
  const act=async(action,time)=>run=await officialAttempt({store:null,guest:run,action,now:time,getPrompts:()=>prompts});
  await act({type:"start"},now);assert.equal(run.deadline,now+25000);
  await act({type:"pick",round:0,id:"not-a-player"},now+400);assert.equal(run.picks.length,0);
  await act({type:"pick",round:0,id:Object.keys(prompts[0].answers)[0]},now+25000);assert.deepEqual(run.picks,[null]);
  for(let i=1;i<7;i++){
    await act({type:"next",round:i},now+i*30000);
    await act({type:"pick",round:i,id:Object.keys(prompts[i].answers)[0]},now+i*30000+1500);
  }
  const completed=structuredClone(run);
  await act({type:"start"},now+240000);assert.deepEqual(run,completed);
  assert.equal(chartCourse(run.picks.map((id,i)=>score(prompts[i],id))).length,7);
});

test("a Starter from 160 km boosts at 170 and decelerates into each line",()=>{
  const start=sceneryOffset(160),end=sceneryOffset(180);
  const markers=[{at:sceneryOffset(170),label:"Benchwarmer"},{at:end,label:"Starter",finalTier:true}];
  const plan=planTierFlight(start,end,markers,1.6+.34*Math.sqrt(end-start),Infinity);
  assert.equal(plan.legs.length,2);
  assert.ok(plan.legs[1].launchSpeed>plan.legs[1].entry);
  for(const leg of plan.legs){
    // Measure actual distance per frame after the earned impulse.
    const from=leg.startTime+leg.attack+leg.recoil;
    const step=(leg.endTime-from)/120;
    let distance=sampleTierFlight(plan,from).distance,previousDelta=Infinity;
    for(let frame=1;frame<=120;frame++){
      const next=sampleTierFlight(plan,from+step*frame).distance;
      const delta=next-distance;
      assert.ok(delta>=-1e-10 && delta<=previousDelta+1e-10);
      previousDelta=delta;
      distance=next;
    }
    assert.ok(Math.abs(distance-(leg.to-start)/(end-start))<1e-10);
  }
  assert.equal(sampleTierFlight(plan,plan.duration).velocity,0);
});


test("publication rejects a mismatched pin and corrupted board or roster bytes",async()=>{
  await assert.rejects(loadBoard("2026-12-02","0".repeat(64)));
  for(const corruptRoster of [false,true]){
    const load=publishedBoardLoader({endpoint:"fixture",apiKey:"fixture",fetcher:(url,options)=>
      !options && url.includes("/rosters/")===corruptRoster ? new Response("corrupt") : fixtureFetch(url,options)});
    await assert.rejects(load("2026-12-02"),/checksum/);
  }
});

test("finisher scores use every page of the daily MLB standings and keep zero scores", async () => {
  const {readFinisherScores} = await import("../../app/mlb-krillion/accountStore.mjs");
  const cursor = {id:"previous-page"};
  const pages = [
    {Items:[{primaryValue:100},{primaryValue:0}],LastEvaluatedKey:cursor},
    {Items:[{primaryValue:100},{primaryValue:25},{}]},
  ];
  const client = {async send({input}){
    assert.equal(input.IndexName,"byScopeAndRank");
    assert.equal(input.ExpressionAttributeValues[":scope"],"MLB_KRILLION#2026-12-01");
    assert.equal(input.ProjectionExpression,"primaryValue");
    assert.equal(input.ExclusiveStartKey,pages.length===2 ? undefined : cursor);
    return pages.shift();
  }};
  assert.deepEqual(await readFinisherScores(client,"standings","2026-12-01"),[0,25,100,100]);
  assert.deepEqual(await readFinisherScores({send:async()=>({Items:[]})},"standings","2026-12-02"),[]);
});

test("guest finish posts once, stays in the distribution, and can be named", async () => {
  const {rankGuest,nameGuest,readFinisherScores}=await import("../../app/mlb-krillion/accountStore.mjs");
  const tables={attempts:"attempts",leaderboard:"daily"};
  const day="2026-12-02", attempt="test-attempt";
  const id="MLB_KRILLION#"+day+"#guest-"+attempt;
  const submitted=[];
  const client={send:async command=>{submitted.push(command.input);return {};}};
  assert.deepEqual(await rankGuest(client,tables,day,attempt,{elapsedMs:4321},100,7),{name:"Guest",named:false});
  const [claim, post]=submitted.shift().TransactItems;
  assert.equal(claim.ConditionCheck.Key.id,"claim#"+attempt);
  assert.equal(post.Put.Item.id,id);
  assert.equal(post.Put.Item.primaryValue,100);
  assert.equal(post.Put.Item.gridiron,0);
  assert.equal(post.Put.ConditionExpression,"attribute_not_exists(id)");
  await nameGuest(client,tables.leaderboard,day,attempt,"New Name");
  const update=submitted.shift();
  assert.equal(update.Key.id,id);
  assert.equal(update.ConditionExpression,"attribute_exists(id)");
  assert.equal(update.ExpressionAttributeValues[":name"],"New Name");
  const duplicate={send:async()=>{throw Object.assign(new Error(),{name:"TransactionCanceledException",
    CancellationReasons:[{Code:"None"},{Code:"ConditionalCheckFailed",Item:{username:{S:"New Name"},guestNameSet:{BOOL:true}}}],
  });}};
  assert.deepEqual(await rankGuest(duplicate,tables,day,attempt,{elapsedMs:1234},100,7),{name:"New Name",named:true});
  const finisher={userID:"guest-"+attempt,total:100};
  const standings=rows=>({send:async()=>({Items:rows})});
  assert.deepEqual(await readFinisherScores(standings([{id:"other",primaryValue:60}]),"daily",day,finisher),[60,100]);
  assert.deepEqual(await readFinisherScores(standings([{id,primaryValue:100}]),"daily",day,finisher),[100]);
});
