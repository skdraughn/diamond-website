import {useEffect,useState} from "react";
import {generateClient} from "aws-amplify/api";
import {Button} from "@mui/material";
import s from "./orbit.module.css";

const query=`query KrillionStandings($scope:String!, $token:String){
  dailyGameLeaderboardEntriesByScopeKeyAndRankSortKey(scopeKey:$scope,sortDirection:ASC,limit:25,nextToken:$token){
    items{id userID username primaryValue tiebreakMs} nextToken
  }
}`;

export default function FlightStandings({day,userID}){
  const [rows,setRows]=useState([]),[page,setPage]=useState({token:null});
  const [next,setNext]=useState(null),[status,setStatus]=useState("loading");
  useEffect(()=>{
    let current=true;
    setStatus("loading");
    async function load(){
      try{
        const {data}=await generateClient().graphql({query,variables:{scope:"MLB_KRILLION#"+day,token:page.token},authMode:"userPool"});
        if(!current)return;
        const result=data.dailyGameLeaderboardEntriesByScopeKeyAndRankSortKey;
        setRows(previous=>Array.from(new Map([...(page.token?previous:[]),...result.items].map(row=>[row.id,row])).values()));
        setNext(result.nextToken);
        setStatus("ready");
      }catch{if(current)setStatus("error");}
    }
    load();
    return ()=>{current=false;};
  },[day,page]);
  return <section aria-label="Daily standings"><h3>Daily standings</h3>
    {rows.length>0 && <table className={s.tierTable}><thead><tr><th>Rank</th><th>Player</th><th>Altitude</th><th>Time</th></tr></thead>
      <tbody>{rows.map((row,index)=><tr key={row.id} data-entry-id={row.id}><td>{index+1}</td><th scope="row">{row.userID===userID?"You":row.username || "Diamond player"}</th><td>{row.primaryValue} km</td><td>{(row.tiebreakMs/1000).toFixed(2)} s</td></tr>)}</tbody></table>}
    {status==="loading" && <p role="status">Loading standings…</p>}
    {status==="error" && <p role="alert">Standings unavailable. <Button onClick={()=>setPage({...page})}>Retry</Button></p>}
    {status==="ready" && <>{!rows.length && <p>No finishes posted yet.</p>}
      {next && <Button onClick={()=>setPage({token:next})}>More players</Button>}
      <Button onClick={()=>setPage({token:null})}>Refresh standings</Button></>}
  </section>;
}
