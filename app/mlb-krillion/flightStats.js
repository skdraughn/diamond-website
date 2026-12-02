const prefix="gridiron_grillion_attempt:";
const cacheKey=id=>"gridiron_grillion_cloud:"+id;
const read=(storage,key)=>JSON.parse(storage.getItem(key)||"null");

export function rememberFlight(storage,flight,userID){
  if(!flight?.started || !flight.attemptID)return false;
  const key=prefix+flight.attemptID;
  const previous=read(storage,key);
  if(previous?.owner && previous.owner!==userID)return false;
  const row={day:flight.day,owner:userID || previous?.owner || null};
  if(flight.results.length===7){
    row.km=flight.results.reduce((total,r)=>total+r.km,0);
    row.correct=flight.results.filter(r=>r.valid).length;
  }
  if(previous?.km!=null)return false;
  if(JSON.stringify(row)===JSON.stringify(previous))return false;
  storage.setItem(key,JSON.stringify(row));
  return true;
}
function attempts(storage){
  const rows=[];
  for(let i=0;i<storage.length;i++){
    const key=storage.key(i);
    if(key?.startsWith(prefix))rows.push([key,read(storage,key)]);
  }
  return rows;
}
export function grillionPlayed(storage,day,userID){
  return attempts(storage).some(([,r])=>r.day===day && (!r.owner || r.owner===userID)) ||
    Boolean(userID && read(storage,cacheKey(userID))?.[day]);
}
export function localFlights(storage,userID){
  const days=userID ? read(storage,cacheKey(userID)) || {} : {};
  for(const [,r] of attempts(storage)){
    if(r.owner===(userID || null) && Number.isInteger(r.km))days[r.day]??=[r.km,r.correct];
  }
  return days;
}
export function flightTotals(days){
  const flights=Object.values(days);
  return {
    grillionGamesPlayed:flights.length,
    grillionTotalKm:flights.reduce((sum,[km])=>sum+km,0),
    grillionBestKm:flights.reduce((best,[km])=>Math.max(best,km),0),
    grillionCorrectAnswers:flights.reduce((sum,[,correct])=>sum+correct,0),
  };
}
// One immutable result per Eastern day. Conditional updates protect simultaneous
// first sign-ins and completions on different devices.
export async function syncFlights(storage,id,readUser,writeUser,{load=false}={}){
  const pending={};
  for(const [key,r] of attempts(storage)){
    if(r.owner && r.owner!==id)continue;
    if(!r.owner){r.owner=id;storage.setItem(key,JSON.stringify(r));}
    if(Number.isInteger(r.km))pending[r.day]??=[r.km,r.correct];
  }
  const cached=read(storage,cacheKey(id)) || {};
  if(!load && Object.keys(pending).every(day=>cached[day]))return false;
  for(let attempt=0;attempt<3;attempt++){
    const user=await readUser(id);
    if(!user)return false;
    const days=JSON.parse(user.grillionDailyFlights || "{}");
    const additions=Object.keys(pending).filter(day=>!days[day]);
    if(additions.length){
      for(const day of additions)days[day]=pending[day];
      const condition=user.grillionGamesPlayed==null ? {attributeExists:false} : {eq:user.grillionGamesPlayed};
      try{await writeUser({id,...flightTotals(days),grillionDailyFlights:JSON.stringify(days)}, {grillionGamesPlayed:condition});}
      catch(error){
        if(attempt<2 && error.errors?.some(e=>/ConditionalCheckFailed/.test(e.errorType)))continue;
        throw error;
      }
    }
    const changed=JSON.stringify(cached)!==JSON.stringify(days);
    if(changed)storage.setItem(cacheKey(id),JSON.stringify(days));
    return changed;
  }
}
