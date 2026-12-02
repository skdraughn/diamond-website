"use client";
import {useEffect} from "react";
import {generateClient} from "aws-amplify/api";
import {syncFlights} from "./flightStats";

const fields="id grillionGamesPlayed grillionDailyFlights";
const readQuery=`query GrillionStats($id:ID!){getUser(id:$id){${fields}}}`;
const saveQuery='mutation SaveGrillionStats($input:UpdateUserInput!,$condition:ModelUserConditionInput){updateUser(input:$input,condition:$condition){id}}';
const read=async id=>(await generateClient().graphql({query:readQuery,variables:{id},authMode:"userPool"})).data.getUser;
const write=(input,condition)=>generateClient().graphql({query:saveQuery,variables:{input,condition},authMode:"userPool"});

export function useFlightStatsSync(id,load=false){
  useEffect(()=>{
    if(!id)return;
    let active=true;
    async function sync(){
      try{
        if(await syncFlights(localStorage,id,read,write,{load}) && active)
          window.dispatchEvent(new Event("grillion-stats-ready"));
      }catch(error){
        // Pending local results survive network outages and an older cloud schema.
        console.warn("Grillion stats pending cloud sync",error.errors?.[0]?.message || error.message);
      }
    }
    sync();
    for(const e of ["gridiron-stats-updated","online","focus","storage"])window.addEventListener(e,sync);
    return ()=>{active=false;for(const e of ["gridiron-stats-updated","online","focus","storage"])window.removeEventListener(e,sync);};
  },[id,load]);
}
