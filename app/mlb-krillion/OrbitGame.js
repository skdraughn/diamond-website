"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {easternDateKey} from "../lib/dailyClock/core";
import {cognitoUserPoolsTokenProvider} from "aws-amplify/auth/cognito";
import { Button } from "@mui/material";
import { ArrowUpRight } from "lucide-react";

import GameKeyboardScope, { GameKey } from "../components/GameKeyboardScope";
import useGameAnalytics from "../hooks/useGameAnalytics";
import StrikeoutSearch from "../components/StrikeoutSearch";
import {rememberFlight} from "./flightStats";
import {useDiamondIdentity} from "./identity";
import {shareResult} from "../utils/shareResult";
import FlightResults from "./FlightResults";
import { gameResultActionSx } from "../components/gameResultActions";
import { colors } from "../theme/colors";

import { flightAltitude, formatKm, routePosition } from "./routeScale";
import { flightTier, revealTier, tierColors } from "./rarity";
import { flightAdSelector, watchFlightAds } from "./flightAdLayout";
import FlightScene from "./FlightScene";
import { FlightScoreboard, FlightPassage, distance } from "./FlightHud";
import { layerAt } from "./layers";
import s from "./orbit.module.css";

function RoundClock({deadline, offset, remaining, roundMs}) {
  const [,refresh]=useState(0);
  const left=deadline ? Math.min(roundMs,Math.max(0,deadline-performance.now()-offset.current)) : remaining ?? roundMs;
  const seconds=Math.ceil(left/1000);
  useEffect(()=>{
    if(!deadline)return;
    let timer;
    function tick(){
      clearTimeout(timer);
      const ms=deadline-performance.now()-offset.current;
      refresh(n=>n+1);
      if(ms>0)timer=setTimeout(tick,(ms%1000 || 1000)+1);
    }
    tick();
    document.addEventListener("visibilitychange",tick);
    return ()=>{clearTimeout(timer);document.removeEventListener("visibilitychange",tick);};
  },[deadline,offset]);
  return <div className={s.roundClock} role="timer" aria-label={deadline ? seconds+" seconds remaining" : "Timer stopped"} data-urgent={!!deadline && left<5000}>
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="18"/>
      <circle cx="20" cy="20" r="18" pathLength="100" strokeDasharray="100" strokeDashoffset={100*(1-Math.min(1,left/roundMs))}/>
    </svg>
    <b key={seconds}>{seconds}</b>
  </div>;
}

export default function OrbitGame(){
  const {dbUser,loading}=useDiamondIdentity();
  return <FlightSession key={dbUser?.id??"guest"} dbUser={dbUser} identityLoading={loading}/>;
}

function FlightSession({dbUser,identityLoading}) {
  const [flight, setFlight] = useState(null),
    [busy, setBusy] = useState(false),
    [openingRound, setOpeningRound] = useState(null),
    [error, setError] = useState("");
  const tracker=useGameAnalytics("mlb_krillion",flight?.day,flight?.practice?"practice":"daily",Boolean(flight?.practice));
  useEffect(()=>{
    if(!flight?.started)return;
    if(flight.results.length<7)tracker.start();
    else tracker.complete({score:flight.results.reduce((n,r)=>n+r.km,0),correct:flight.results.filter(r=>r.valid).length});
  },[flight,tracker]);
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);
  useEffect(()=>{
    if(identityLoading)return;
    if(rememberFlight(localStorage,flight,dbUser?.id)){
      window.dispatchEvent(new Event("diamond-stats-updated"));
    }
  },[flight,dbUser?.id,identityLoading]);
  const [boardPlayers, setDirectory] = useState(null),
    [copied, setCopied] = useState(false),
    [shareFallback, setShareFallback] = useState("");
  const directory=boardPlayers;
  const [ending,setEnding]=useState(null);
  const caught=useCallback(()=>{setImmersive(false);setEnding("results");},[]);
  const boardRef = useRef(null);
  const [immersive, setImmersive] = useState(false);
  const [resume, setResume] = useState({ revision: 0, round: 0 });
  const unit = "km";
  const launchRef = useRef(null);
  const leave = useCallback(() => {
    setEnding(null);
    setImmersive(false);
    requestAnimationFrame(() => launchRef.current?.focus({preventScroll:true}));
  }, []);
  const launchBounds = useRef(null);

  const [telemetry, setTelemetry] = useState({ km: 0, mph: 0 });
  const reportFrame = useCallback((view) => {
    setTelemetry({released:view.released,tier:view.tier, camera:view.camera, round:view.round, settled:view.settled, progress:view.progress, pastMidpoint:view.pastMidpoint, km: view.altitude, mph: view.mph });

  }, []);
  useLayoutEffect(() => {
    if (!immersive || !launchBounds.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = launchBounds.current, board = boardRef.current;
    const full = board.getBoundingClientRect();
    if (!full.width || !full.height) return;
    const motion = board.animate([
      {clipPath:`inset(${rect.top-full.top}px ${full.right-rect.right}px ${full.bottom-rect.bottom}px ${rect.left-full.left}px round 16px)`},
      {clipPath:"inset(0px 0px 0px 0px round 0px)"}
    ], {duration:350, easing:"cubic-bezier(.22,.72,.26,1)"});
    return () => motion.cancel();
  }, [immersive]);
  function enter() {
    launchBounds.current = boardRef.current.getBoundingClientRect();
    if (flight?.started && round > 0) {
      setResume(previous => ({ revision: previous.revision + 1, round }));
      setTelemetry({
        km: altitude.end, round, settled: true, progress: 1, pastMidpoint: true,
        tier: latest.valid ? flightTier(latest.rarity)[1] : "Miss",
        mph: 0,
      });
    }
    setImmersive(true);
    if (!flight?.started) request({ type: "start" });
  }
  useEffect(() => {
    if (!immersive) return;
    const board = boardRef.current;
    const stopWatchingAds = watchFlightAds(board);
    const hidden = [];
    for (let node = board; node && node !== document.body; node = node.parentElement) {
      for (const sibling of node.parentElement.children) {
        if (sibling !== node && sibling instanceof HTMLElement && !sibling.inert &&
            !sibling.matches(flightAdSelector) && !sibling.querySelector(flightAdSelector)) {
          sibling.inert = true;
          hidden.push(sibling);
        }
      }
    }
    const keydown = event => {
      if (event.key === "Escape") { event.preventDefault(); leave(); }
    };
    document.addEventListener("keydown", keydown, true);
    return () => {
      stopWatchingAds();
      hidden.forEach(node => {node.inert = false;});
      document.removeEventListener("keydown", keydown, true);
    };
  }, [immersive, leave]);
  const pickerRef=useRef(null);
  const documentDay=useRef(null);
  const practiceMode=useRef(false);
  const offset = useRef(0), lock = useRef(false);
  const request = useCallback(async (action) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    if(action?.type==="start" || action?.type==="next")setOpeningRound(action.round ?? 0);
    setError("");
    try {
      const headers={"Content-Type":"application/json"};
      if(dbUser?.id){
        const token=(await cognitoUserPoolsTokenProvider.getTokens())?.idToken;
        if(!token)throw Error("Sign in again to resume your flight.");
        headers.Authorization=token.toString();
      }
      let receivedAt;
      const [res, players] = await Promise.all([
        fetch(
          (action?.type!=="reset" && (action?.type==="retry" || practiceMode.current)) ? "/api/mlb-krillion?mode=practice" : "/api/mlb-krillion",
          action
            ? {
                method: "POST",
                headers,
                body: JSON.stringify({...action,day:documentDay.current}),
              }
            : { cache: "no-store",headers },
        ).then(response=>{receivedAt=performance.now();return response;}),
        action ? null : fetch(`/api/mlb-krillion?directory=3&day=${easternDateKey(Date.now())}`,{headers}),
      ]);
      if(!mounted.current)return;
      if (players) {
        if (!players.ok) throw Error((await players.json()).error);
        if(res.ok && players.headers.get("X-Krillion-Board-Checksum")!==(await res.clone().json()).boardChecksum)throw Error("The board changed. Reconnect to reload the player list.");
        setDirectory(await players.json());
      }
      if(res.status===409){
        practiceMode.current=false;
        sessionStorage.removeItem("diamond-krillion-practice");
        setEnding(null);
        setImmersive(false);
        documentDay.current=null;
        const fresh=await fetch("/api/mlb-krillion",{headers,cache:"no-store"});
        if(!fresh.ok)throw Error();
        const state=await fresh.json();
        documentDay.current=state.day;
        offset.current=state.now-performance.now();
        setFlight(state);return;
      }
      if (!res.ok) throw Error((await res.json()).error);
      const state = await res.json();
      offset.current = state.now - receivedAt;
      if (!action && state.results.length===7) setEnding("results");
      documentDay.current=state.day;
      if(state.pickRejected && !window.matchMedia("(prefers-reduced-motion: reduce)").matches){
        pickerRef.current?.querySelector("input")?.closest(".MuiOutlinedInput-root")?.animate(
          [0,-4,3,-2,1,0].map(x=>({transform:`translateX(${x}px)`})),
          {duration:260,easing:"ease-in-out"}
        );
      }
      setFlight(state);
      if(action?.type==="retry"){
        practiceMode.current=true;
        sessionStorage.setItem("diamond-krillion-practice",state.day);
        setResume(previous=>({revision:previous.revision+1,round:0}));
        setTelemetry({km:0,mph:0,round:0});
        setCopied(false);
        setShareFallback("");
        setEnding(null);
        setImmersive(true);
      }
      if(action?.type==="reset" && !state.started){
        practiceMode.current=false;
        sessionStorage.removeItem("diamond-krillion-practice");
        setImmersive(false);
        setResume(previous=>({revision:previous.revision+1,round:0}));
        setTelemetry({km:0,mph:0,round:0});
        setEnding(null);
        setCopied(false);
        setShareFallback("");
      }

    } catch (error) {
      setError(error.message || "Flight connection interrupted. Reconnect to resume.");
    } finally {
      setOpeningRound(null);
      lock.current = false;
      setBusy(false);
    }
  }, [dbUser?.id]);
  useEffect(() => {
    if(!identityLoading){
      practiceMode.current=sessionStorage.getItem("diamond-krillion-practice")===easternDateKey(Date.now());
      request();
    }
  }, [request,identityLoading]);
  useEffect(()=>{
    if(!flight || busy || location.hash!=="#retry")return;
    history.replaceState(history.state,"",location.pathname+location.search);
    if(flight.results.length===7 && !flight.practice)request({type:"retry"});
  },[flight,busy,request]);
  const results = flight?.results || [],
    round = results.length,
    complete = round === 7,
    preview = openingRound===round ? flight?.questions?.[round] : null,
    prompt = preview ?? flight?.prompt,
    playing = !!(flight?.deadline || preview);
  useEffect(()=>{
    if(immersive && flight?.deadline && !busy)pickerRef.current?.querySelector("input")?.focus({preventScroll:true});
  },[immersive,flight?.deadline,busy]);
  const km = results.reduce((a, r) => a + r.km, 0),
    altitude = flightAltitude(results),
    layer = layerAt(km),
    latest = results.at(-1);
  const streak = results.reduce((count, pick) => pick.valid ? count + 1 : 0, 0);
  useEffect(() => {
    if (!flight?.deadline || busy || error) return;
    let timer;
    const tick=()=>{
      clearTimeout(timer);
      const left=flight.deadline-performance.now()-offset.current;
      if(left>0)timer=setTimeout(tick,Math.ceil(left));
      else if(!lock.current)request({type:"expire",round});
    };
    tick();
    document.addEventListener("visibilitychange",tick);
    return ()=>{clearTimeout(timer);document.removeEventListener("visibilitychange",tick);};
  }, [flight, busy, request, round, error]);
  const gameUrl = "https://www.diamondtrivia.app/mlb-krillion";
  const share = async () => {
    const text =
      (flight.practice ? "MLB Krillion practice · " : "MLB Krillion · ") +
      flight.day +
      "\n" +
      results
        .map(r => flightTier(r.rarity ?? r.km)[2])
        .join("") +
      "\n" +
      formatKm(km) +
      " km · " +
      results.filter((r) => r.valid).length +
      "/7 correct";
    setShareFallback("");
    setCopied(false);
    try {
      const result = await shareResult({game:"mlb-krillion", title:"MLB Krillion", text, gameUrl});
      setCopied(result === "copied");
    } catch {
      setShareFallback(text + "\n\n" + gameUrl);
    }
  };
  const shownGain = !latest || telemetry.round!==round ? 0 : telemetry.progress>=1 ? latest.km
    : Math.min(Math.max(0,latest.km-1),Math.max(0,Math.floor(telemetry.km)-altitude.start));
  const tier = latest?.multiplier
    ? (telemetry.round===round && telemetry.tier) || (latest.valid ? "Benchwarmer" : "Miss")
    : revealTier(latest?.rarity ?? 0, telemetry.round === round ? telemetry.progress ?? 0 : 0)[1];
  const ready = Boolean(flight && directory);

  const begin = !immersive || (!flight?.started && !preview);
  const actionStyle = {
    ...gameResultActionSx,
    "&.Mui-disabled": { color: "#e3e7e7", backgroundColor: "#31383d" },
    color: "#ffffff",
    backgroundColor: colors.primary,
    "&:hover": { backgroundColor: "#116144" },
  };
  return (
    <GameKeyboardScope>
      <div className={s.main} style={{ "--accent": colors.primary }}>
        <section
          ref={boardRef}
          className={s.world}
          data-first-reveal={!begin && !playing && round===1 || undefined}
          data-after-throw={round>0 || undefined}
          data-immersive={immersive}
          aria-label="MLB Krillion"
          data-phase={ending==="results"?"finished":begin ? "launch" : playing ? "pick" : "reveal"}
        >
          {ending!=="results" && <div className={s.scenery} aria-hidden="true"><FlightScene pickingOpening={!begin && playing && round===0} key={resume.revision} version={flight?.version} launchKm={latest?.launchKm} originKm={altitude.start} multiplier={latest?.multiplier} landing={Boolean(ending)} onCatch={caught} rarity={latest?.rarity ?? 0} gain={begin ? 0 : latest?.leg ?? 0} reportFrame={reportFrame} km={begin ? 0 : routePosition(altitude.end)} started={!begin && round > 0} streak={begin ? 0 : streak} round={begin ? 0 : round} /></div>}
          {!begin && !playing && round > resume.round && latest && !latest.valid && <div key={round} className={s.impact} aria-hidden="true" />}
          {process.env.NODE_ENV==="development" && flight && (
            <aside className={s.devAnswers} aria-label="Development answers">
              <strong>{flight.devAnswers ? "Dev answers · Round " + flight.devAnswers.round : "Dev controls"}</strong>
              {flight.devAnswers?.rows.map(({km,tier,player})=>(
                <div key={km}><span>{tier}</span>{player
                  ? <button type="button" disabled={busy || !immersive || !flight.deadline}
                      onClick={()=>request({type:"pick",round,id:player.id})}>{player.name}</button>
                  : <small>No qualifier</small>}</div>
              ))}
              <button type="button" disabled={busy || !!dbUser?.id || !flight.started} onClick={()=>request({type:"reset"})}>Reset flight</button>
            </aside>
          )}
          {ending!=="results" && <header className={s.hud}>
            {immersive && <button type="button" data-game-key="Escape" className={s.exit} onClick={leave}>Exit <GameKey label="Esc" /></button>}
            {!begin && !ending && <FlightScoreboard {...telemetry} mph={telemetry.round===round ? telemetry.mph : 0} {...{unit,results,playing}} />}

          </header>}
          {!ending && <><div
            className={begin?s.action:s.action+" "+s.roundPanel}
            key={begin ? "intro" : playing ? round : round-1}
          >
            {begin ? (
              <>
                <h1 className={s.intro}>MLB Krillion</h1>
                <h2 className={s.tagline}>The Daily MLB Deep-Cuts Game</h2>
                <p>Name the least recognizable player who fits each prompt.</p>
                <Button
                  variant="contained" disableRipple
                  className={s.launchButton}
                  data-ready={ready}
                  disabled={!ready || busy}
                  sx={actionStyle}
                  endIcon={<ArrowUpRight size={18} />}
                  data-game-default=""
                  data-game-key="Enter"
                  aria-keyshortcuts="Enter"
                  ref={launchRef}
                  onClick={complete ? caught : enter}
                >
                  {complete ? "View results" : flight?.started ? "Resume game" : "Start daily game"}
                  <GameKey label="Enter" />
                </Button>
                {process.env.NODE_ENV === "development" && flight?.started && (
                  <button className={s.restartLocal} disabled={busy} onClick={() => request({type:"reset"})}>Start over</button>
                )}
              </>
            ) : playing ? (
              <>
                <div className={s.promptBody}>
                <h2>{prompt.range ? prompt.text.replace(/\.$/,"")+" ("+prompt.range+")." : prompt.text}</h2>
                </div>
                <div className={s.picker} ref={pickerRef}>
                  <RoundClock roundMs={flight.roundMs} deadline={flight.deadline} offset={offset} remaining={preview ? null : flight.lastRemainingMs} />
                  <StrikeoutSearch
                    key={round}
                    minLetters={3}
                    players={directory || []}
                    onSelect={(p) =>
                      request({ type: "pick", round, id: p.id })
                    }
                    disabled={busy}
                    onInputChange={flight.pickRejected ? ()=>setFlight(current=>({...current,pickRejected:false})) : undefined}
                  />
                </div>
                {flight.pickRejected && <small className={s.rejectedPick} role="status">That player doesn’t fit. Try another.</small>}
              </>
            ) : (
              <div className={s.resultDock}>
                <div className={s.reveal} data-miss={!latest.valid} aria-live="polite">
                  <div className={s.answerHeader} style={{"--tier-color":tierColors[tier]}}>
                    <div className={s.answerIdentity}>
                      {latest.name && <h2>{latest.name}</h2>}
                      <span className={s.tier} data-tier={tier}>{tier}</span>
                    </div>
                  </div>
                  <dl className={s.evidence}>
                    {latest.valid && latest.season && <div><dt>{"Season"}</dt><dd>{latest.season}</dd></div>}
                    {latest.valid && <div><dt>{latest.statLabel}</dt><dd>{latest.statValue}</dd></div>}
                    <div><dt>Distance gained</dt><dd>+{latest.valid ? distance(shownGain,unit) : 0} {unit}</dd></div>
                  </dl>
                  {!latest.valid && latest.name && <p>{latest.reason}</p>}
                </div>
                <div className={s.roundFooter}>
                  {!complete && (
                    <Button
                      variant="contained"
                      disabled={busy}
                      sx={actionStyle}
                      data-game-key="Enter"
                      aria-keyshortcuts="Enter"
                      onClick={() => request({ type: "next", round })}
                    >
                      Play round {round + 1}
                      <GameKey label="Enter" />
                    </Button>
                  )}
                  {complete && (
                    <Button sx={actionStyle}
                      data-game-key="Enter"
                      aria-keyshortcuts="Enter"
                      onClick={() => setEnding("descent")}
                    >
                      View final result <GameKey label="Enter" />
                    </Button>
                  )}
                </div>
              </div>
            )}
            {error && (
              <p role="alert">
                {error}{" "}
                <button
                  data-game-key="r"
                  aria-keyshortcuts="R"
                  onClick={() => request()}
                >
                  Reconnect <GameKey label="R" />
                </button>
              </p>
            )}
          </div>
          {!begin && <FlightPassage height={latest && (telemetry.round!==round || !telemetry.pastMidpoint) ? altitude.start : altitude.end} />}
          </>}
          {ending==="results" && <FlightResults userID={dbUser?.id} flight={flight} km={km} layer={layer[1]} busy={busy} error={error} onRetry={()=>request({type:"retry"})} onOfficial={()=>{practiceMode.current=false;sessionStorage.removeItem("diamond-krillion-practice");request();}} onShare={share} copied={copied} shareFallback={shareFallback}/>}
        </section>
      </div>
    </GameKeyboardScope>
  );
}
