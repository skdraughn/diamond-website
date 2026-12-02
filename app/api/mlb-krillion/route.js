import {claimRankedFlightCoins} from "../../nfl-krillion/flightCoins.server";
import {boardRoundMs,legacyRoundMs} from "../../nfl-krillion/roundTimer";
import {finisherDistribution} from "../../nfl-krillion/finisherDistribution.server";
import {loadDailyBoard} from "../../nfl-krillion/dailyBoard.server";
import { createWeeklyAccrual } from "../../leaderboards/weeklyAccrual";
import { NextResponse } from "next/server";
import {getPlayerIndex} from "../../data/lib/dataset";
import {isGridironId,resolveBoardPick} from "../../nfl-krillion/playerIdentity";
import {gzip} from "node:zlib";
import {promisify} from "node:util";
import {createHmac,timingSafeEqual,randomUUID} from "node:crypto";
import {getGridironAdjustment} from "../../utils/getGridironAdjustment";
import awsmobile from "@/aws-exports";
import {officialAttempt, accountFlightStore,postOfficialScore,creditOfficialFlight} from "../../nfl-krillion/dailyAttempt.server";
import {
  chartCourse, projectedScores, roundAnswers,
  dayKey,
  pack,
  score,
  pickerPlayers,
} from "../../nfl-krillion/flight";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const cookieName="grillion-daily-run";
const signingKey=()=>process.env.GRILLION_ATTEMPT_SECRET ||
  (process.env.NODE_ENV!=="production" ? "grillion-local-development-only" : null);
function signature(payload){
  const key=signingKey();
  if(!key)throw Error("Missing Grillion attempt signing secret");
  return createHmac("sha256",key).update(payload).digest("base64url");
}
function readGuest(value,day,practice=false){
  if(!value)return null;
  const [payload,mac]=value.split(".");
  const expected=signature(payload);
  if(!mac || Buffer.byteLength(mac)!==expected.length || !timingSafeEqual(Buffer.from(mac),Buffer.from(expected)))return null;
  const saved=JSON.parse(Buffer.from(payload,"base64url"));
  return saved.day===day && Boolean(saved.practice)===practice ? saved : null;
}
function ownerClient(token){
  return async(query,variables)=>{
    const response=await fetch(awsmobile.aws_appsync_graphqlEndpoint,{method:"POST",cache:"no-store",
      headers:{"content-type":"application/json",Authorization:token},body:JSON.stringify({query,variables})});
    const body=await response.json();
    if(response.ok && !body.errors?.length){
      if(query.startsWith("mutation") && !Object.values(body.data??{}).some(row=>row?.id))
        throw new Error("Grillion write was not confirmed");
      return body.data;
    }
    if(!body.errors?.every(e=>e.errorType?.includes("ConditionalCheckFailed")))
      console.warn("Grillion cloud operation failed",body.errors?.map(e=>e.errorType??e.message));
    const err=new Error("Grillion cloud request failed");
    err.conflict=body.errors?.some(e=>e.errorType?.includes("ConditionalCheckFailed"));
    throw err;
  };
}
const compress=promisify(gzip);
let directoryCache;
function directoryFor(day,board,index) {
  if (directoryCache?.day===day && directoryCache.board===board && directoryCache.index===index) return directoryCache;
  const players = board?.canonical ? board.extraDirectory : pickerPlayers.concat(board?.extraDirectory ?? []);
  const aliases = new Map();
  const rows = players.map(player => {
    const source = board?.canonical ? board.extra[player.id][6] ?? player.id : player.id;
    const gridironId = isGridironId(player.id) ? player.id : index[source]?.gridironId;
    if (gridironId) aliases.set(gridironId,player.id);
    return {...player,gridironId};
  });
  return directoryCache={day,board,index,aliases,rows,json:JSON.stringify(rows)};
}
async function directory(day,board) {
  return directoryFor(day,board,await getPlayerIndex());
}
function directoryResponse(req,entry) {
  const headers={"Content-Type":"application/json","Cache-Control":"private, max-age=3600","Vary":"Accept-Encoding"};
  const encodings=(req.headers.get("accept-encoding") || "").toLowerCase().split(",").map(v=>v.trim());
  if(!encodings.includes("gzip"))return new Response(entry.json,{headers});
  entry.gzip??=compress(entry.json).catch(error=>{delete entry.gzip;throw error;});
  return entry.gzip.then(bytes=>new Response(bytes,{headers:{...headers,"Content-Encoding":"gzip"}}));
}
async function handle(req) {
  const url = new URL(req.url);
  const reply = (body, status = 200) =>
    NextResponse.json(body, {
      status,
      headers: { "Cache-Control": "private, no-store" },
    });
  if (
    process.env.NODE_ENV === "production" &&
    process.env.GRILLION_ENABLED !== "1"
  )
    return reply({}, 404);
  const now=Date.now(),day=dayKey(now);
  const board=await loadDailyBoard(day);
  if(!board && process.env.NODE_ENV==="production")return reply({error:"No published Grillion for today."},404);
  if (url.searchParams.has("directory")) {
    try {
      return directoryResponse(req,await directory(day,board));
    } catch (error) {
      console.warn("Grillion directory metadata unavailable",error?.message);
      return reply(board?.canonical ? board.extraDirectory.map(p=>({...p,gridironId:p.id})) : pickerPlayers.concat(board?.extraDirectory ?? []));
    }
  }
  if (url.searchParams.has("q")) {
    const q=url.searchParams.get("q").trim().toLowerCase();
    if (q.length<3) return reply([]);
    return reply((await directory(day,board)).rows.filter(p=>p.name.toLowerCase().includes(q)).slice(0,8));
  }
  const action = req.method === "POST" ? await req.json() : {};

  if(action.day && action.day!==day)return reply({error:"The daily game changed. Refresh to play today's flight."},409);
  if (action.type==="pick")
    action.id=await resolveBoardPick(action.id,board,async()=>(await directory(day,board)).aliases,getPlayerIndex);
  const token=req.headers.get("authorization");
  let userID=null,graphql=null;
  if(token){
    // AppSync validates the token and enforces ownership on each attempt.
    try{userID=JSON.parse(Buffer.from(token.split(".")[1],"base64url")).sub;}catch{return reply({},401);}
    if(typeof userID!=="string" || !userID)return reply({},401);
    graphql=ownerClient(token);
  }
  const guest=readGuest(req.cookies.get(cookieName)?.value,day);
  const practice=url.searchParams.get("mode")==="practice";
  const retry=practice && action.type==="retry";
  const accountStore=graphql && accountFlightStore(graphql,userID,day);
  const practiceCookie="grillion-practice-run";
  const savedPractice=practice && readGuest(req.cookies.get(practiceCookie)?.value,day,true);
  if(retry){
    const official=accountStore ? (await accountStore.read())?.run : guest?.run;
    if(official?.picks.length!==7)return reply({error:"Finish today's ranked flight first."},403);
  }else if(practice && (!savedPractice || savedPractice.owner!==userID)){
    return reply({error:"Retry today's flight from your results."},409);
  }
  const reset=!practice && process.env.NODE_ENV==="development" && action.type==="reset" && !userID;
  const getPrompts=version=>board?.prompts ?? pack(day,version);
  const run=reset ? null : await officialAttempt({
    store:practice ? null : accountStore,
    guest:practice ? (retry ? null : savedPractice.run) : guest?.run,
    action:retry ? {type:"start"} : action,now,getPrompts
  });
  if(userID && Number.isInteger(action.round) && (!run || run.picks.length < action.round)){
    return reply({error:"The saved flight has not caught up. Reconnect to resume."},409);
  }
  const prompts=getPrompts(run?.version);
  const results=chartCourse((run?.picks || []).map((id,i)=>score(prompts[i],id)));
  const i=results.length,finished=i===7,total=results.reduce((sum,r)=>sum+r.km,0);
  let simulated,weeklyAward=null,rewards=null;
  const simulate=()=>simulated??=projectedScores(prompts);
  if(finished && graphql && !practice){
    const correct=results.filter(r=>r.valid).length;
    const rewardScores=simulate();
    const percentile=rewardScores.filter(v=>v<total).length/rewardScores.length;
    const reward=correct ? getGridironAdjustment({gameType:"Grillion",relevantStats:{scoreTenths:Math.round(percentile*1000)}}) : 0;
    await postOfficialScore(graphql,userID,day,run,total);
    const credit=await creditOfficialFlight(graphql,userID,day,total,correct,reward);
    if(credit.delta!=null)weeklyAward={delta:credit.delta,careerGridiron:credit.careerGridiron,username:credit.username};
    if (weeklyAward?.delta) {
      const award = createWeeklyAccrual({
        graphql: async ({query,variables}) => ({data:await graphql(query,variables)}),
        storage: () => null,
        date: () => day,
        onFailure: () => console.warn("Grillion weekly reward could not be confirmed")
      });
      await award({user:{id:userID, username:weeklyAward.username, gridiron:weeklyAward.careerGridiron},
        delta:weeklyAward.delta, eventID:"GRILLION:"+day+":official",
        context:{source:"CORE_DAILY_GAME",isDaily:true}});
    }
    rewards={gridiron:credit.gridiron,coins:0};
    if(credit.coinEligible) {
      try {
        rewards.coins=await claimRankedFlightCoins(userID,day,credit.gridiron);
      } catch(error) {
        // The ranked result is durable. A later GET retries an unconfirmed payment.
        console.error("Grillion coin payout pending",error.name);
        rewards.coins=null;
      }
    }
  }
  const distribution=finished ? await finisherDistribution(day,simulate) : null;
  const attemptID=userID ? day+"/"+userID : guest?.attemptID || randomUUID();
  const questions=prompts.map(({text,range})=>({text,range}));
  const shownPrompt=run && questions[run.deadline ? i : i-1];
  const res=reply({day,now,practice,started:!!run,attemptID:run && !practice?attemptID:null,version:run?.version,
    pickRejected:action.type==="pick" && !!run?.deadline && action.round===i,
    roundMs:run ? run.roundMs ?? legacyRoundMs : boardRoundMs(day),
    deadline:run?.deadline??null,lastRemainingMs:run?.lastRemainingMs??null,results,questions,prompt:shownPrompt??null,
    board:finished?[{you:true,total}]:[],...(finished?{...distribution,weeklyAward,rewards,roundAnswers:prompts.map((p,i)=>roundAnswers(p,run.picks[i]))}:{})});
  if(!practice && (reset || (userID && guest)))res.cookies.delete(cookieName);
  else if((practice || !userID) && run){
    const payload=Buffer.from(JSON.stringify(practice ? {day,practice:true,owner:userID,run} : {day,attemptID,run})).toString("base64url");
    res.cookies.set(practice ? practiceCookie : cookieName,payload+"."+signature(payload),{httpOnly:true,sameSite:"lax",secure:req.nextUrl.protocol==="https:",path:"/",maxAge:172800});
  }
  return res;
}
export const GET=handle;
export const POST=handle;
