import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import GameOverAppPromo from "../components/GameOverAppPromo";
import {Button,Box,TextField} from "@mui/material";
import {gameResultRowSx} from "../components/gameResultActions";
import {GameKey} from "../components/GameKeyboardScope";
import FlightPercentile from "./FlightPercentile";
import {flightTier,tierColors} from "./rarity";
import {formatKm} from "./routeScale";
import s from "./orbit.module.css";

import {ChevronDown} from "lucide-react";
import {ordinal} from "./ordinal";
import {flightTotals,localFlights} from "./flightStats";

function RankedStats({userID,history}){
  const [totals,setTotals]=useState(null);
  useEffect(()=>{
    const update=()=>setTotals(flightTotals({...localFlights(localStorage,userID),...history}));
    update();
    const events=["grillion-stats-ready","diamond-stats-updated","storage"];
    events.forEach(event=>window.addEventListener(event,update));
    return ()=>events.forEach(event=>window.removeEventListener(event,update));
  },[userID,history]);
  if(!totals)return null;
  const played=totals.grillionGamesPlayed;
  return <table className={s.careerTable} aria-label="Your MLB Krillion stats">
    <thead><tr><th>Played</th><th>Average</th><th>Best</th></tr></thead>
    <tbody><tr><td>{played}</td><td>{played?Math.round(totals.grillionTotalKm/played):"0.0"} km</td><td>{totals.grillionBestKm||"0.0"} km</td></tr></tbody>
  </table>;
}

function AnswerRow({option, yourPick=false}){
  const tier=flightTier(option.km)[1];
  return <tr style={{"--tier":tierColors[tier]}}>
    <th scope="row">{yourPick && <small>Your pick</small>}{option.name}</th>
    <td>{option.value ?? "—"}{Boolean(option.season) && <small>{option.season}</small>}</td>
    <td>{tier}</td>
  </tr>;
}

function AnswerBreakdown({round,pick}){
  const [all,setAll]=useState(false);
  const mine=round.options.find(option=>option.id===pick.id);
  const others=round.options.filter(option=>option!==mine);
  const shown=all ? others : others.slice(0,5);
  return <div className={s.breakdown}>
    <b>{round.question}{round.range && " ("+round.range+")"}</b>
    <p>{round.options.length} qualifying players</p>
    <table className={s.tierTable} aria-label="Round answers">
      <thead><tr><th scope="col">Player</th><th scope="col">{round.stat}</th><th scope="col">Tier</th></tr></thead>
      <tbody>
        <AnswerRow yourPick option={mine ?? {name:pick.name || "Time expired",km:0}}/>
        {shown.map(option=><AnswerRow key={option.id} option={option}/>)}
      </tbody>
    </table>
    {others.length>5 && <button type="button" className={s.resultsTextAction} aria-expanded={all} onClick={()=>setAll(!all)}>
      {all ? "Show fewer" : "See all "+round.options.length+" players"}
    </button>}
  </div>;
}

function GuestName({day,onSaved}){
  const [name,setName]=useState("");
  const [focused,setFocused]=useState(false);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  async function save(event){
    event.preventDefault();
    if(saving || !name.trim())return;
    setSaving(true);
    try{
      const response=await fetch("/api/mlb-krillion",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({type:"guest-name",day,name}),
      });
      const result=await response.json();
      if(!response.ok)throw Error(result.error || "Could not save your name.");
      onSaved();
    }catch(reason){setError(reason.message);}
    finally{setSaving(false);}
  }
  return <Box component="form" onSubmit={save} sx={{mt:1.5,maxWidth:480}}>
    <Box sx={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:1}}>
      <TextField size="small" placeholder="Leaderboard name (optional)" value={name} autoComplete="off"
        sx={{flex:"1 1 245px",minWidth:0}}
        slotProps={{
          htmlInput:{maxLength:24,"aria-label":"Leaderboard name (optional)",readOnly:saving},
          input:{endAdornment:<GameKey label={focused ? "Esc" : "Tab"}/>},
        }}
        onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)}
        onKeyDown={event=>{if(event.key==="Escape")event.target.blur();}}
        onChange={event=>{setName(event.target.value);setError("");}}/>
      {name.trim() && <Button type="submit" variant="contained" disabled={saving}
        endIcon={<GameKey label="Enter"/>} sx={{minHeight:40,textTransform:"none",fontWeight:700}}>Submit</Button>}
    </Box>
    {error && <Box role="alert" sx={{mt:.5,fontSize:".875rem"}}>{error}</Box>}
  </Box>;
}

export default function FlightResults({flight,userID,km,layer,onRetry,onOfficial,busy,error,onShare,copied,shareFallback}){
  const [open,setOpen]=useState(null);
  const [namedAttempt,setNamedAttempt]=useState(null);
  const heading=useRef(null);
  const leaderboard=useRef(null);
  useEffect(()=>{heading.current?.focus({preventScroll:true});},[]);
  const results=flight.results;
  const maxBar=Math.max(1,...results.map(p=>Math.log1p(p.km)));
  return <div className={s.finishScreen}><div className={s.finishContent} role="region" aria-label="Flight results" tabIndex={-1} ref={heading}>
    <header className={s.finishHeader}>
      <h2>{flight.practice ? "Practice result" : "Flight result"}</h2>
      <dl className={s.finalScoreboard}>
        <div><dt>Altitude</dt><dd>{formatKm(km)} <small>km</small></dd></div>
        <div><dt>Location</dt><dd>{layer}</dd></div>
        <div><dt>Correct picks</dt><dd>{results.filter(r=>r.valid).length}/{results.length}</dd></div>
      </dl>
    </header>
    <FlightPercentile board={flight.board} projection={flight.projection} estimated={flight.estimated}/>
    {flight.rewards && <p>{flight.rewards.points} Diamond points earned</p>}
    <RankedStats userID={userID} history={flight.history}/>
    {!userID && !flight.practice && flight.guestName==="Guest" && !flight.guestNameSet && namedAttempt!==flight.attemptID &&
      <GuestName day={flight.day} onSaved={()=>{
        setNamedAttempt(flight.attemptID);
        leaderboard.current?.focus({preventScroll:true});
      }}/>}
    <Box component="nav" aria-label="Flight actions" sx={{...gameResultRowSx,my:2}}>
      {flight.practice && <Button onClick={onOfficial}>Daily result</Button>}
      <Button data-game-key="r" disabled={busy} endIcon={<GameKey label="R"/>} onClick={onRetry}>Retry</Button>
      <Button ref={leaderboard} component={Link} href={`/mlb-krillion/leaderboard?date=${flight.day}`}
        data-game-key="l" endIcon={<GameKey label="L"/>}>Daily leaderboard</Button>
      <Button component="a" href="/162-0">Play 162-0 next</Button>
      <Button data-game-key="s" endIcon={<GameKey label="S"/>} onClick={onShare}>{copied?"Copied":"Share"}</Button>
    </Box>
    <GameOverAppPromo/>
    {error && <p role="alert">{error}</p>}
    {shareFallback&&<textarea readOnly value={shareFallback} aria-label="Share text"/>}
    <section className={s.resultDetail}><h3>Flight log</h3>
      <div className={s.roundBars} aria-label="Distance gained each round, logarithmic height">{results.map((r,i)=><div key={i}><small>+{formatKm(r.km)}</small><i style={{height:(r.km?Math.max(3,72*Math.log1p(r.km)/maxBar):1)+"px",background:tierColors[flightTier(r.rarity??0)[1]]}}/><b>R{i+1}</b></div>)}</div>
      <div aria-hidden="true" className={s.logColumns}><span>Round</span><span>Player</span><span>Tier</span><span>Percentile</span></div>
      <ol className={s.flightLog}>{results.map((r,i)=>{
        const tier=flightTier(r.rarity??0)[1],round=flight.roundAnswers[i];
        return <li key={i}><button type="button" className={s.logRow} aria-label={"Round "+(i+1)+", "+(r.name||"Time expired")+", "+tier} aria-expanded={open===i} onClick={()=>setOpen(open===i?null:i)}>
          <small>{i+1}</small><b>{r.name||"Time expired"}</b><span style={{color:tierColors[tier]}}>{tier}</span>
          <span title="Ranks your pick among the eligible players by obscurity">{r.valid?ordinal(round.percentile):"—"}</span><ChevronDown aria-hidden="true" size={18} strokeWidth={2.3}/>
        </button>{open===i && <AnswerBreakdown round={round} pick={r}/>}</li>;
      })}</ol>
    </section></div></div>;
}
