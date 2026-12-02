import {tierMarkers} from "../../mlb-krillion/rarity";
import {mlbKrillionEnabled} from "../../mlb-krillion/enabled";
import {NextResponse} from "next/server";
import {createHmac,timingSafeEqual,randomUUID} from "node:crypto";
import {officialAttempt} from "../../mlb-krillion/dailyAttempt.server";
import {boardRoundMs,legacyRoundMs} from "../../mlb-krillion/roundTimer";
import {chartCourse,projectedScores,roundAnswers,dayKey,score} from "../../mlb-krillion/flight";
import {loadBoard} from "../../mlb-krillion/board.server";
import {accountStore,diamondProfile,finisherScores} from "../../mlb-krillion/account.server";

import {signingKey} from "../../mlb-krillion/publication.server";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const cookieName="diamond-mlb-krillion";
function signature(payload,key){
  return createHmac("sha256",key).update(payload).digest("base64url");
}
function readGuest(value,day,key,practice=false){
  if(!value)return null;
  const [payload,mac]=value.split(".");
  const expected=signature(payload,key);
  if(!mac || Buffer.byteLength(mac)!==expected.length || !timingSafeEqual(Buffer.from(mac),Buffer.from(expected)))return null;
  const saved=JSON.parse(Buffer.from(payload,"base64url"));
  return saved.day===day && Boolean(saved.practice)===practice ? saved : null;
}

async function handle(req){
  const url=new URL(req.url);
  const reply=(data,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
  // Next can reconstruct req.url with an internal hostname behind Amplify or loopback.
  if(!mlbKrillionEnabled)return reply({},404);
  const origin=req.headers.get("origin");
  const allowedOrigin=origin===url.origin || origin==="https://www.diamondtrivia.app" ||
    origin==="https://diamondtrivia.app" || (origin==="http://"+req.headers.get("host") &&
      /^(127\.0\.0\.1|localhost):[0-9]+$/.test(req.headers.get("host")??""));
  if(req.method==="POST" && origin && !allowedOrigin)
    return reply({error:"Invalid request origin."},403);
  const now=Date.now(),day=dayKey(now);
  const practice=url.searchParams.get("mode")==="practice";
  const key=await signingKey();
  const guest=readGuest(req.cookies.get(cookieName)?.value,day,key);
  const practiceCookie=cookieName+"-practice";
  const previousPractice=practice && readGuest(req.cookies.get(practiceCookie)?.value,day,key,true);
  let action={};
  if(req.method==="POST"){
    try{action=await req.json();}catch{return reply({error:"Invalid game action."},400);}
    if(!action || !["start","next","pick","expire","retry","reset"].includes(action.type))
      return reply({error:"Unknown game action."},400);
    if(action.day && action.day!==day)return reply({error:"The daily board changed."},409);
  }
  let userID=null;
  const token=req.headers.get("authorization");
  if(token){
    try{userID=await diamondProfile(token);}catch{return reply({error:"Sign in to your Diamond account again."},401);}
  }
  const store=userID && accountStore(userID,day,null,guest?.attemptID);
  const saved=store && await store.read();
  const retry=practice && action.type==="retry";
  if(practice && !retry && (!previousPractice || previousPractice.owner!==userID))
    return reply({error:"Start practice from today's result."},409);
  if(retry && (saved?.run??guest?.run)?.picks.length!==7)
    return reply({error:"Complete today's flight before practice."},403);
  let board;
  try{board=await loadBoard(day,(practice && !retry ? previousPractice?.boardHash : null) ?? saved?.boardHash ?? guest?.boardHash);}
  catch{return reply({error:"Today's MLB board is unavailable."},503);}
  if(url.searchParams.has("directory")){
    const directory=reply(board.directory);
    directory.headers.set("X-Krillion-Board-Checksum",board.digest);
    return directory;
  }
  const reset=!practice && !userID && process.env.NODE_ENV==="development" && action.type==="reset";
  const account=userID && accountStore(userID,day,board.digest,guest?.attemptID);
  const run=reset?null:await officialAttempt({store:practice?null:account,
    guest:practice?(retry?null:previousPractice.run):guest?.run,
    action:retry?{type:"start"}:action,now,getPrompts:()=>board.prompts});
  const prompts=board.prompts;
  const results=chartCourse((run?.picks??[]).map((id,i)=>score(prompts[i],id)));
  const i=results.length,finished=i===7,total=results.reduce((sum,r)=>sum+r.km,0);
  let rewards=null;
  if(finished && account && !practice){
    const projection=projectedScores(prompts);
    const band=Math.round(1000*projection.filter(km=>km<total).length/projection.length);
    const points=results.some(r=>r.valid)?(band>=900?80:band>=700?50:25):0;
    rewards={points:await account.settle(points,total,results.filter(r=>r.valid).length)};
  }
  const projection=finished?await finisherScores(day):undefined;
  const questions=prompts.map(({text,range})=>({text,range}));
  const attemptID=userID?day+"/"+userID:guest?.attemptID??randomUUID();
  const res=reply({day,boardChecksum:board.digest,now:Date.now(),practice,started:!!run,attemptID:run && !practice?attemptID:null,version:run?.version,
    ...(process.env.NODE_ENV==="development" && !finished ? {
      devAnswers:{round:i+1,rows:tierMarkers(100).reverse().map(([km,tier])=>{
        const option=Object.entries(prompts[i].answers).find(([,evidence])=>evidence[3]===km);
        return {km,tier,player:option?{id:option[0],name:prompts[i].extraPlayers[option[0]][0]}:null};
      })}
    }:{}),
    pickRejected:action.type==="pick" && !!run?.deadline && action.round===i,
    roundMs:run?run.roundMs??legacyRoundMs:boardRoundMs(day),deadline:run?.deadline??null,
    lastRemainingMs:run?.lastRemainingMs??null,results,questions,prompt:run?questions[run.deadline?i:i-1]:null,
    board:finished?[{you:true,total}]:[],...(finished?{projection,estimated:false,rewards,
    history:account?await account.history():null,roundAnswers:prompts.map((prompt,index)=>roundAnswers(prompt,run.picks[index]))}:{})});
  if(!practice && (reset || (userID && guest)))res.cookies.delete(cookieName);
  else if((practice || !userID) && run){
    const payload=Buffer.from(JSON.stringify({day,boardHash:board.digest,practice,owner:userID,attemptID,run})).toString("base64url");
    res.cookies.set(practice?practiceCookie:cookieName,payload+"."+signature(payload,key),{httpOnly:true,sameSite:"lax",
      secure:url.protocol==="https:",path:"/",maxAge:172800});
  }
  return res;
}
export const GET=handle;
export const POST=handle;
