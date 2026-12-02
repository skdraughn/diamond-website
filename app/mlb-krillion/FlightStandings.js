"use client";

import {useState} from "react";
import Image from "next/image";
import Link from "next/link";
import {Box,Button} from "@mui/material";
import GameKeyboardScope,{GameKey} from "../components/GameKeyboardScope";
import {gameResultRowSx} from "../components/gameResultActions";
import {getCurrentBadge} from "../utils/gridironThresholds";
import {useDiamondIdentity} from "./identity";
import styles from "./leaderboard/standings.module.css";

const dateLabel=new Intl.DateTimeFormat("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"});
function duration(ms){
  const seconds=Math.floor(ms/1000);
  return Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
}

export default function FlightStandings({entries,day,today,guestID,guestFinished}){
  const {dbUser}=useDiamondIdentity();
  const [copied,setCopied]=useState(false);
  const [fallback,setFallback]=useState("");
  const viewer=dbUser?.id ?? guestID;
  const own=entries?.find(entry=>entry.userID===viewer);
  const canRetry=day===today && (own || (!dbUser && guestFinished));
  async function share(){
    const url=new URL("/mlb-krillion/leaderboard",location.origin);
    url.searchParams.set("date",day);
    const title=own ? "MLB Krillion · "+own.primaryValue+" km" : "MLB Krillion standings";
    const text=title+" · "+day+"\n"+url.href;
    try{await navigator.clipboard.writeText(text);setCopied(true);}
    catch{setFallback(text);}
  }
  return <section className={styles.board} aria-labelledby="standings-title">
    <h1 id="standings-title">MLB Krillion daily leaderboard</h1>
    <p className={styles.description}><time dateTime={day}>{dateLabel.format(new Date(day))}</time>
      <span>Higher altitude ranks first. Faster flights break ties.</span></p>
    {entries ? <div className={styles.panel}>
      <table aria-label="MLB Krillion daily standings">
        <thead><tr><th colSpan={2} scope="colgroup">Top 100 players</th><th scope="col">Result</th></tr></thead>
        <tbody>{entries.map((entry,index)=>{
          const you=entry.userID===viewer, guest=entry.userID.startsWith("guest-");
          const name=entry.username || "Guest";
          const label=[you && "You", guest && name!=="Guest" && "Guest"].filter(Boolean).join(" · ");
          return <tr key={entry.id} data-you={you || undefined}>
            <td className={styles.rank} data-first={index===0 || undefined}>{index+1}</td>
            <th scope="row"><div className={styles.player}>
              <Image src={getCurrentBadge(entry.gridiron)} width={32} height={32} alt=""/>
              <div><strong>{name}</strong>{label && <small>{label}</small>}</div>
            </div></th>
            <td className={styles.result}><b>{entry.primaryValue.toLocaleString("en-US")} km</b>
              {entry.tiebreakMs>0 && <small>{duration(entry.tiebreakMs)}</small>}
            </td>
          </tr>;
        })}</tbody>
      </table>
      {!entries.length && <div className={styles.empty}><strong>No scores yet</strong><p>Scores appear here as players finish their games.</p></div>}
    </div> : <p role="alert">The leaderboard is temporarily unavailable. Refresh to try again.</p>}
    <GameKeyboardScope>
      <Box component="nav" aria-label="Leaderboard actions" sx={{...gameResultRowSx,mt:2}}>
        {canRetry && <Button component={Link} href="/mlb-krillion#retry" data-game-key="r" endIcon={<GameKey label="R"/>}>Retry</Button>}
        <Button component={Link} href="/mlb-krillion" data-game-key="b" endIcon={<GameKey label="B"/>}>Back to game</Button>
        <Button onClick={share} data-game-key="s" endIcon={<GameKey label="S"/>}>{copied?"Copied":"Share"}</Button>
        <Button component={Link} href="/162-0">Play 162-0 next</Button>
      </Box>
    </GameKeyboardScope>
    {fallback && <textarea readOnly value={fallback} aria-label="Share text"/>}
  </section>;
}
