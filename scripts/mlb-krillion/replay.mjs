import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {readFile,mkdir} from "node:fs/promises";
import {randomBytes} from "node:crypto";
import {once} from "node:events";
import {chromium,webkit,devices} from "playwright";

const day="2026-12-02", port=3479, origin="http://127.0.0.1:"+port;
const digest=JSON.parse(await readFile("data/mlb-krillion/days/"+day+".json"));
const board=JSON.parse(await readFile("data/mlb-krillion/boards/"+digest+".json"));
const roster=JSON.parse(await readFile("data/mlb-krillion/rosters/"+board.rosterSha256+".json"));
const names=new Map(roster.map(([id,name])=>[id,name]));
const evidence=process.env.KRILLION_REPLAY_OUTPUT;
if(evidence) await mkdir(evidence,{recursive:true});
// The isolated server clock keeps the published test board reproducible.
const freeze='Date.now=()=>Date.parse("'+day+'T17:00:00Z")+performance.now();';
const child=spawn(process.execPath,["--import","data:text/javascript,"+encodeURIComponent(freeze),
  "node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port",String(port)],{
  stdio:["ignore","pipe","pipe"],env:{...process.env,MLB_KRILLION_ATTEMPT_SECRET:randomBytes(32).toString("hex")}});
let log="";child.stderr.on("data",d=>log+=d);child.stdout.on("data",d=>log+=d);
let browser;
try{
  for(let i=0;i<60;i++){
    if(child.exitCode!==null)throw Error(log);
    try{if((await fetch(origin+"/mlb-krillion")).ok)break;}catch{}
    await new Promise(r=>setTimeout(r,500));
  }
  const targets=[
    ["desktop",chromium,{viewport:{width:1440,height:920}}],
    ["phone",chromium,devices["Pixel 7"]],
    ["iphone-webkit",webkit,{...devices["iPhone 13"],reducedMotion:"reduce"}],
  ];
  for(const [device,engine,options] of targets){
    browser=await engine.launch();
    const record=device==="desktop" && evidence && process.env.KRILLION_REPLAY_VIDEO==="1";
    const context=await browser.newContext({...options,...(record?{recordVideo:{dir:evidence,size:{width:960,height:614}}}:{})});
    const page=await context.newPage();page.setDefaultTimeout(12000);
    const errors=[];
    page.on("pageerror",e=>{errors.push(e.message);console.error(e.stack);});
    page.on("response",async r=>{if(r.url().includes("/api/mlb-krillion") && r.status()>=400)console.error(r.status(),await r.text());});
    page.on("response",r=>{if(r.url().startsWith(origin) && r.status()>=400)errors.push(r.status()+" "+r.url());});
    const shot=async name=>{if(evidence)await page.screenshot({path:evidence+"/"+device+"-"+name+".png"});};
    await page.goto(origin+"/mlb-krillion",{waitUntil:"domcontentloaded"});
    const api=await context.request.get(origin+"/api/mlb-krillion");
    assert.equal(api.status(),200,"Build with NEXT_PUBLIC_MLB_KRILLION_ENABLED=1 for the flight replay.");
    const state=await api.json();assert.equal(state.questions.length,7);assert.equal(state.devAnswers,undefined);
    const directory=await context.request.get(origin+"/api/mlb-krillion?directory=1");
    assert.equal(directory.status(),200);
    assert.equal(state.boardChecksum,digest);
    assert.equal(directory.headers()["x-krillion-board-checksum"],digest);
    await page.locator("button[data-ready=true]").waitFor();
    await page.waitForTimeout(260);
    await shot("start");
    await page.getByRole("button",{name:/Start daily game/}).click();
    for(let round=0;round<7;round++){
      const input=page.getByPlaceholder("Type a player name...");
      if(round===0){
        await input.fill("Babe Ruth");await page.getByText("Babe Ruth",{exact:true}).first().click();
        await page.getByText("That player doesn’t fit. Try another.").waitFor();
      }
      if(round===1){
        await input.waitFor();
        await page.reload({waitUntil:"domcontentloaded"});
        await page.getByRole("button",{name:/Resume game/}).click();
      }
      if(round===3 && device==="desktop"){
        await page.getByRole("button",{name:/Play round 5/}).waitFor({timeout:35000});
      }else{
        const id=Object.keys(board.rounds[round].answers).find(id=>board.rounds[round].answers[id][3]===100 &&
          roster.filter(p=>p[1]===names.get(id)).length===1)??Object.keys(board.rounds[round].answers)[0];
        const name=names.get(id);
        await input.fill(name);await page.getByText(name,{exact:true}).last().click();
      }
      if(round===0){await page.waitForTimeout(450);await shot("launch");}
      if(round<6){
        const nextRound=page.waitForResponse(response=>
          response.url().includes("/api/mlb-krillion") && response.request().method()==="POST" &&
          response.request().postDataJSON()?.type==="next");
        await page.getByRole("button",{name:new RegExp("Play round "+(round+2))}).click();
        const state=await (await nextRound).json();
        assert.ok(state.deadline);
      }
    }
    await page.getByRole("button",{name:/View final result/}).click();
    await page.getByRole("heading",{name:"Flight result"}).waitFor();
    await shot("summary");
    const rows=page.getByRole("button",{name:/^Round [1-7],/});
    assert.equal(await rows.count(),7);
    for(let i=0;i<7;i++){
      await rows.nth(i).click();
      await page.getByRole("button",{name:/See all/}).click();
    }
    await shot("results");
    await page.getByRole("button",{name:/Share/}).click();
    assert.equal(await page.getByRole("link",{name:/Play 162-0 next/}).getAttribute("href"),"/162-0");
    await page.reload({waitUntil:"domcontentloaded"});await page.getByRole("heading",{name:"Flight result"}).waitFor();
    await page.getByRole("button",{name:/Retry/}).click();await page.getByPlaceholder("Type a player name...").waitFor();
    const practice=await (await context.request.get(origin+"/api/mlb-krillion?mode=practice")).json();
    assert.equal(practice.practice,true);assert.equal(practice.results.length,0);
    assert.equal((await (await context.request.get(origin+"/api/mlb-krillion")).json()).results.length,7);
    await page.reload({waitUntil:"domcontentloaded"});
    await page.getByRole("button",{name:/Resume game/}).click();
    for(let round=0;round<7;round++){
      const id=Object.keys(board.rounds[round].answers)[0];
      const [,name,pos,start,end]=roster.find(row=>row[0]===id);
      await page.getByPlaceholder("Type a player name...").fill(name);
      const match=page.getByRole("button").filter({has:page.getByText(name,{exact:true})})
        .filter({hasText:start+" - "+end+(pos?" | "+pos:"")});
      await match.click();
      if(round<6)await page.getByRole("button",{name:new RegExp("Play round "+(round+2))}).click();
    }
    await page.getByRole("button",{name:/View final result/}).click();
    await page.getByRole("heading",{name:"Practice result"}).waitFor();
    await page.getByRole("button",{name:"Daily result"}).click();
    await page.getByRole("heading",{name:"Flight result"}).waitFor();
    assert.deepEqual(errors,[]);console.log(device+" passed official and practice flights, including reload and results.");const video=page.video();
    await context.close();
    if(video && record){await video.saveAs(evidence+"/desktop-replay.webm");await video.delete();}
    await browser.close();browser=undefined;
  }
}catch(error){console.error(log);throw error;}
finally{await browser?.close();if(child.exitCode===null){const closed=once(child,"exit");child.kill();await closed;}}
