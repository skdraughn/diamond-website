const prefix="diamond_mlb_krillion_attempt:";
const cacheKey=id=>"diamond_mlb_krillion_cloud:"+id;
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
