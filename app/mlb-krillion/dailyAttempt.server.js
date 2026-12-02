// The caller supplies an owner-scoped store. The revision protects timed picks
// from duplicate submissions and simultaneous updates on two devices.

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
