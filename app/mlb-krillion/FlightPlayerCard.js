import {memo,useEffect,useState} from "react";
import dynamic from "next/dynamic";
import useMediaQuery from "@mui/material/useMediaQuery";
import {draftDataClient} from "../data/lib/draftDataClient";
import {triviaPlayerCard} from "../data/lib/redZonePlayerPreview";
import DataReleaseProvider from "../data/components/DataReleaseContext";
import data from "../data/data.module.css";
import styles from "./orbit.module.css";

const PlayerDetailsModal=dynamic(()=>import("../data/components/PlayerDetailsModal"));

export default memo(function FlightPlayerCard({player}){
  const fits=useMediaQuery("(min-width:1200px) and (min-height:620px)");
  const [profile,setProfile]=useState(undefined);
  useEffect(()=>{
    if(!fits)return;
    let active=true;
    draftDataClient.playerPreview(player.gridironId).catch(()=>null).then(value=>{
      if(active)setProfile(value);
    });
    return ()=>{active=false;};
  },[player.gridironId,fits]);
  if(!fits)return null;
  const preview=triviaPlayerCard({...player,id:player.gridironId},null,profile,profile===undefined);
  return <aside className={styles.playerRail+" "+data.playerPreviewSurface} aria-label={player.name+" player stats"}>
    <DataReleaseProvider release={profile?.dataVersion}><PlayerDetailsModal player={preview.player} team={preview.team} careerSummary={preview} previewSurface="grillion_player_card" analyticsTrigger="guess" inline /></DataReleaseProvider>
  </aside>;
});
