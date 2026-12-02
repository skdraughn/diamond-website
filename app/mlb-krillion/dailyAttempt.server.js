// The caller supplies an owner-scoped store. The revision protects timed picks
// from duplicate submissions and simultaneous updates on two devices.
import {flightTotals} from "./flightStats.js";
import {advance, scoringVersion, dayKey} from "./flight.js";

import {boardRoundMs, legacyRoundMs} from "./roundTimer.js";

export async function officialAttempt({store,guest,action,now,getPrompts}){
  for(let retry=0;retry<3;retry++){
    const saved=store ? await store.read() : null;
    let run=structuredClone(saved?.run ?? guest);
    if(!run && action.type==="start"){
      const roundMs=boardRoundMs(dayKey(now));
      run={version:scoringVersion,picks:[],roundMs,deadline:now+roundMs,elapsedMs:0};
    }
    if(!run)return null;
    const count=run.picks.length,deadline=run.deadline;
    const expired=deadline && now>=deadline;
    const prompt=!expired && action.type==="pick" && action.round===count && deadline
      ? getPrompts(run.version)[count] : null;
    advance(run,expired ? {type:"expire",round:count} : action,now,prompt);
    if(run.picks.length>count){
      const roundTime=run.roundMs ?? legacyRoundMs;
      run.lastRemainingMs=Math.max(0,Math.min(roundTime,deadline-now));
      run.elapsedMs+=roundTime-run.lastRemainingMs;
    }
    if(!store || (saved && JSON.stringify(run)===JSON.stringify(saved.run)))return run;
    try{await store.save(run,saved?.revision);return run;}
    catch(error){if(!error.conflict || retry===2)throw error;}
  }
}

export function accountFlightStore(graphql,userID,day){
  const id='grillion:'+userID+':'+day;
  return {
    async read(){
      const {getUserGrillionGame:row}=await graphql('query Attempt($id:ID!){getUserGrillionGame(id:$id){revision flight}}',{id});
      return row && {revision:row.revision,run:JSON.parse(row.flight)};
    },
    async save(run,revision){
      const input={id,userID,gameID:day,revision:(revision??0)+1,completed:run.picks.length===7,flight:JSON.stringify(run)};
      if(revision==null)return graphql('mutation Start($input:CreateUserGrillionGameInput!){createUserGrillionGame(input:$input){id}}',{input});
      return graphql('mutation Advance($input:UpdateUserGrillionGameInput!,$condition:ModelUserGrillionGameConditionInput!){updateUserGrillionGame(input:$input,condition:$condition){id}}',{input,condition:{revision:{eq:revision}}});
    },
  };
}

export async function postOfficialScore(graphql,userID,day,run,total){
  const scopeKey='GRILLION#'+day,id=scopeKey+'#'+userID;
  const {getDailyGameLeaderboardEntry:existing,getUser:user}=await graphql('query Standing($id:ID!,$user:ID!){getDailyGameLeaderboardEntry(id:$id){id} getUser(id:$user){username gridiron}}',{id,user:userID});
  if(existing)return;
  const input={id,userID,username:user.username,careerGridiron:user.gridiron??0,gameType:'GRILLION',dateET:day,gameID:day,
    scopeKey,userScopeKey:userID+'#'+scopeKey,attempts:1,didWin:total>0,primaryValue:total,tiebreakMs:run.elapsedMs,completionTime:run.elapsedMs,
    rankSortKey:[String(9999999-total).padStart(7,'0'),String(run.elapsedMs).padStart(7,'0'),userID].join('#')};
  try{await graphql('mutation Post($input:CreateDailyGameLeaderboardEntryInput!){createDailyGameLeaderboardEntry(input:$input){id}}',{input});}
  catch(error){if(!error.conflict)throw error;}
}

// Store the reward receipt and career balance in the same conditional User
// mutation. A retry after a leaderboard failure can finish without re-awarding.
export async function creditOfficialFlight(graphql,userID,day,total,correct,reward){
  for(let retry=0;retry<3;retry++){
    const {getUser:user}=await graphql('query FlightProfile($id:ID!){getUser(id:$id){id username gridiron grillionDailyFlights grillionGamesPlayed}}',{id:userID});
    const days=JSON.parse(user.grillionDailyFlights || '{}');
    const saved=days[day];
    if(saved?.length>=3)return {gridiron:saved[2], coinEligible:saved[3]===true};
    const conditionFor=value=>value==null?{attributeExists:false}:{eq:value};
    const condition={grillionGamesPlayed:conditionFor(user.grillionGamesPlayed),gridiron:conditionFor(user.gridiron)};
    // The fourth slot marks flights completed after coin payouts began.
    days[day]=[total,correct,reward,true];
    const input={id:userID,gridiron:(user.gridiron??0)+reward,...flightTotals(days),grillionDailyFlights:JSON.stringify(days)};
    try{
      await graphql('mutation CreditFlight($input:UpdateUserInput!,$condition:ModelUserConditionInput!){updateUser(input:$input,condition:$condition){id}}',{input,condition});
      return {gridiron:reward,coinEligible:true,delta:reward,careerGridiron:input.gridiron,username:user.username};
    }catch(error){if(!error.conflict || retry===2)throw error;}
  }
}
