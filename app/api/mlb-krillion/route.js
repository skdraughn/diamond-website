import {tierMarkers} from "../../mlb-krillion/rarity";
import {mlbKrillionEnabled} from "../../mlb-krillion/enabled";
import {NextResponse} from "next/server";
import {randomUUID} from "node:crypto";
import {officialAttempt} from "../../mlb-krillion/dailyAttempt.server";
import {boardRoundMs,legacyRoundMs} from "../../mlb-krillion/roundTimer";
import {chartCourse,projectedScores,roundAnswers,dayKey,score} from "../../mlb-krillion/flight";
import {loadBoard} from "../../mlb-krillion/board.server";
import {accountStore,diamondProfile,finisherScores,postGuest,updateGuestName} from "../../mlb-krillion/account.server";
import {guestUserID} from "../../mlb-krillion/accountStore.mjs";
import {guestCookie,readGuest,sealGuest} from "../../mlb-krillion/guest.server";

import {signingKey} from "../../mlb-krillion/publication.server";

export const runtime="nodejs";
export const dynamic="force-dynamic";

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
  const guest=readGuest(req.cookies.get(guestCookie)?.value,day,key);
  const practiceCookie=guestCookie+"-practice";
  const previousPractice=practice && readGuest(req.cookies.get(practiceCookie)?.value,day,key,true);
  let action={};
  if(req.method==="POST"){
    try{action=await req.json();}catch{return reply({error:"Invalid game action."},400);}
    if(!action || !["start","next","pick","expire","retry","reset","guest-name"].includes(action.type))
      return reply({error:"Unknown game action."},400);
    if(action.day && action.day!==day)return reply({error:"The daily board changed."},409);
  }
  let userID=null;
  const token=req.headers.get("authorization");
  if(token){
    try{userID=await diamondProfile(token);}catch{return reply({error:"Sign in to your Diamond account again."},401);}
  }
  if(action.type==="guest-name"){
    if(userID || practice || !guest?.attemptID || guest.run?.picks.length!==7)
      return reply({error:"Finish your guest flight first."},403);
    const name=typeof action.name==="string" ? action.name.trim().normalize("NFC") : "";
    if(!name || name.length>24 || !/^[\p{L}\p{M}\p{N} ._'’-]+$/u.test(name))
      return reply({error:"Use up to 24 letters, numbers, spaces, or name punctuation."},400);
    try{await updateGuestName(day,guest.attemptID,name);}
    catch(error){
      if(error.name==="ConditionalCheckFailedException")return reply({error:"Your guest result is no longer available."},409);
      throw error;
    }
    return reply({name});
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
  const guestRun=userID && guest?.run ? {...guest.run,guestAttemptID:guest.attemptID} : guest?.run;
  const run=reset?null:await officialAttempt({store:practice?null:account,
    guest:practice?(retry?null:previousPractice.run):guestRun,
    action:retry?{type:"start"}:action,now,getPrompts:()=>board.prompts});
  const prompts=board.prompts;
  const results=chartCourse((run?.picks??[]).map((id,i)=>score(prompts[i],id)));
  const i=results.length,finished=i===7,total=results.reduce((sum,r)=>sum+r.km,0);
  const correct=results.filter(r=>r.valid).length;
  const attemptID=userID?day+"/"+userID:guest?.attemptID??randomUUID();
  const guestResult=finished && !userID && !practice ? await postGuest(day,attemptID,run,total,correct) : null;
  let rewards=null;
  if(finished && account && !practice){
    const projection=projectedScores(prompts);
    const band=Math.round(1000*projection.filter(km=>km<total).length/projection.length);
    const points=correct?(band>=900?80:band>=700?50:25):0;
    rewards={points:await account.settle(points,total,correct)};
  }
  const finisher=!practice && (rewards || guestResult) ? {userID:userID ?? guestUserID(attemptID),total} : undefined;
  const projection=finished?await finisherScores(day,finisher):undefined;
  const questions=prompts.map(({text,range})=>({text,range}));
  const res=reply({day,boardChecksum:board.digest,now:Date.now(),practice,started:!!run,attemptID:run && !practice?attemptID:null,version:run?.version,
    guestName:guestResult?.name,guestNameSet:guestResult?.named,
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
  if(!practice && (reset || (userID && guest)))res.cookies.delete(guestCookie);
  else if((practice || !userID) && run){
    const payload=sealGuest({day,boardHash:board.digest,practice,owner:userID,attemptID,run},key);
    res.cookies.set(practice?practiceCookie:guestCookie,payload,{httpOnly:true,sameSite:"lax",
      secure:url.protocol==="https:",path:"/",maxAge:172800});
  }
  return res;
}
export const GET=handle;
export const POST=handle;
