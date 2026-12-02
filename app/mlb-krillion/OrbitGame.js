"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {flushSync} from "react-dom";
import {easternDateKey} from "../lib/dailyClock/core";
import {invalidateLeaderboardCache} from "../leaderboards/service";
import {fetchAuthSession} from "aws-amplify/auth";
import { Button } from "@mui/material";
import { ArrowUpRight } from "lucide-react";

import GameKeyboardScope, { GameKey } from "../components/GameKeyboardScope";
import {buildPlayerSearchIndex} from "../components/playerSearchIndex";
import useTriviaPlayers from "../hooks/useTriviaPlayers";
import {pickerDirectory} from "./playerIdentity";
import PlayerSearch from "../components/PlayerSearch";
import {rememberFlight} from "./flightStats";
import {useAuthContext} from "../contexts/AuthContext";
import FlightResults from "./FlightResults";
import { gameResultActionSx } from "../components/gameResultActions";
import { colors } from "../theme/colors";
import FlightPlayerCard from "./FlightPlayerCard";

import PortraitArtwork from "../../media/PortraitArtwork";
import { canonicalPortrait } from "../../media/contract.mjs";
import { flightAltitude, formatKm, routePosition } from "./routeScale";
import { flightTier, revealTier, tierColors } from "./rarity";
import { flightAdSelector, watchFlightAds } from "./flightAdLayout";
import FlightScene from "./FlightScene";
import { FlightScoreboard, FlightPassage, distance } from "./FlightHud";
import { layerAt } from "./layers";
import s from "./orbit.module.css";

const suggestionPortrait = player => canonicalPortrait(player.gridironId,96)?.src || "/player-headshot-placeholder.webp";

function portraitFallback(event) {
  const image = event.currentTarget;
  image.removeAttribute("srcset");
  if (!image.src.endsWith("/player-headshot-placeholder.webp")) image.src = "/player-headshot-placeholder.webp";
}

function RoundClock({deadline, offset, remaining, roundMs}) {
  const [now,setNow]=useState(()=>Date.now()+offset.current);
  useEffect(()=>{
    if(!deadline)return;
    const timer=setInterval(()=>setNow(Date.now()+offset.current),100);
    return ()=>clearInterval(timer);
  },[deadline,offset]);
  const left=deadline ? Math.max(0,deadline-now) : remaining;
  const seconds=left==null ? "–" : Math.ceil(left/1000);
  return <div className={s.roundClock} role="timer" aria-label={deadline ? seconds+" seconds remaining" : "Timer stopped"} data-urgent={!!deadline && left<5000}>
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="18"/>
      <circle cx="20" cy="20" r="18" pathLength="100" strokeDasharray="100" strokeDashoffset={100*(1-Math.min(1,left/roundMs))}/>
    </svg>
    <b key={seconds}>{seconds}</b>
  </div>;
}

export default function OrbitGame(){
  const {dbUser,loading}=useAuthContext();
  return <FlightSession key={dbUser?.id??"guest"} dbUser={dbUser} identityLoading={loading}/>;
}

function FlightSession({dbUser,identityLoading}) {
  const [flight, setFlight] = useState(null),
    [busy, setBusy] = useState(false),
    [openingRound, setOpeningRound] = useState(null),
    [error, setError] = useState("");
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);
  useEffect(()=>{
    if(identityLoading)return;
    if(rememberFlight(localStorage,flight,dbUser?.id)){
      window.dispatchEvent(new Event("gridiron-stats-updated"));
    }
  },[flight,dbUser?.id,identityLoading]);
  const [boardPlayers, setDirectory] = useState(null),
    [copied, setCopied] = useState(false),
    [shareFallback, setShareFallback] = useState("");
  const {basicPlayers}=useTriviaPlayers({includeVerbose:false});
  const directory=useMemo(()=>boardPlayers && pickerDirectory(boardPlayers,basicPlayers),[boardPlayers,basicPlayers]);
  const searchIndex=useMemo(()=>directory && buildPlayerSearchIndex(directory),[directory]);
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
  const reportFrame = useCallback((view, crossed) => {
    const update=()=>setTelemetry({released:view.released,tier:view.tier, camera:view.camera, round:view.round, settled:view.settled, progress:view.progress, pastMidpoint:view.pastMidpoint, km: view.altitude, mph: view.mph });
    if(crossed)flushSync(update);
    else update();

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
        const token=(await fetchAuthSession()).tokens?.idToken;
        if(!token)throw Error("Sign in again to resume your flight.");
        headers.Authorization=token.toString();
      }
      const [res, players] = await Promise.all([
        fetch(
          (action?.type==="retry" || practiceMode.current) ? "/api/orbit?mode=practice" : "/api/orbit",
          action
            ? {
                method: "POST",
                headers,
                body: JSON.stringify({...action,day:documentDay.current}),
              }
            : { cache: "no-store",headers },
        ),
        action ? null : fetch(`/api/orbit?directory=3&day=${easternDateKey(Date.now())}`),
      ]);
      if(!mounted.current)return;
      if (players) {
        if (!players.ok) throw Error();
        setDirectory(await players.json());
      }
      if(res.status===409){
        practiceMode.current=false;
        setEnding(null);
        setImmersive(false);
        documentDay.current=null;
        const fresh=await fetch("/api/orbit",{headers,cache:"no-store"});
        if(!fresh.ok)throw Error();
        const state=await fresh.json();
        documentDay.current=state.day;
        offset.current=state.now-Date.now();
        setFlight(state);return;
      }
      if (!res.ok) throw Error();
      const state = await res.json();
      offset.current = state.now - Date.now();
      if(state.results.length===7 && dbUser?.id && !state.practice){
        invalidateLeaderboardCache();
      }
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
        setResume(previous=>({revision:previous.revision+1,round:0}));
        setTelemetry({km:0,mph:0,round:0});
        setCopied(false);
        setShareFallback("");
        setEnding(null);
        setImmersive(true);
      }
      if(action?.type==="reset" && !state.started){
        setEnding(null);
        setCopied(false);
        setShareFallback("");
      }

    } catch {
      setError("Flight connection interrupted. Reconnect to resume.");
    } finally {
      setOpeningRound(null);
      lock.current = false;
      setBusy(false);
    }
  }, [dbUser?.id]);
  useEffect(() => {
    if(!identityLoading)request();
  }, [request,identityLoading]);
  const results = flight?.results || [],
    round = results.length,
    complete = round === 7,
    preview = openingRound===round ? flight?.questions?.[round] : null,
    prompt = preview ?? flight?.prompt,
    playing = !!(flight?.deadline || preview);
  const km = results.reduce((a, r) => a + r.km, 0),
    altitude = flightAltitude(results),
    layer = layerAt(km),
    latest = results.at(-1);
  const streak = results.reduce((count, pick) => pick.valid ? count + 1 : 0, 0);
  useEffect(() => {
    if (!flight?.deadline) return;

    const tick = () => {
      const now = Date.now() + offset.current;
      if (now >= flight.deadline && !lock.current && !error)
        request({ type: "expire", round });
    };
    const t = setInterval(tick, 100);
    return () => clearInterval(t);
  }, [flight?.deadline, request, round, error]);
  const share = async () => {
    const text =
      (flight.practice ? "Grillion practice · " : "Grillion · ") +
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
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setShareFallback(text);
    }
  };
  const answerPlayer = useMemo(()=>directory?.find(p=>p.id===latest?.id),[directory,latest?.id]);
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
    color: "#091a28",
    backgroundColor: colors.primary,
    "&:hover": { backgroundColor: "#83cdff" },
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
          aria-label="Grillion"
          data-phase={ending==="results"?"finished":begin ? "launch" : playing ? "pick" : "reveal"}
        >
          {ending!=="results" && <div className={s.scenery} aria-hidden="true"><FlightScene pickingOpening={!begin && playing && round===0} key={resume.revision} version={flight?.version} launchKm={latest?.launchKm} originKm={altitude.start} multiplier={latest?.multiplier} landing={Boolean(ending)} onCatch={caught} rarity={latest?.rarity ?? 0} gain={begin ? 0 : latest?.leg ?? 0} reportFrame={reportFrame} km={begin ? 0 : routePosition(altitude.end)} started={!begin && round > 0} streak={begin ? 0 : streak} round={begin ? 0 : round} /></div>}
          {!begin && !playing && round > resume.round && latest && !latest.valid && <div key={round} className={s.impact} aria-hidden="true" />}
          {immersive && <div className="gridiron-small-sidebar" />}
          {!ending && !begin && !playing && (round===resume.round || (telemetry.round===round && telemetry.released)) && answerPlayer?.gridironId && <FlightPlayerCard key={answerPlayer.id} player={answerPlayer} />}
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
                <h1 className={s.intro}>Grillion</h1>
                <h2 className={s.tagline}>The Daily NFL Deep-Cuts Game</h2>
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
                  <PlayerSearch
                    key={round}
                    triviaPlayers={directory || []}
                    searchIndex={searchIndex}
                    getPortraitSrc={suggestionPortrait}
                    handleSelectPlayer={(p) =>
                      request({ type: "pick", round, id: p.id })
                    }
                    minQueryLength={3}
                    guesses={undefined}
                    selectionPending={busy}
                    bottomMargin={0}
                    keyboardFocusControls
                    showSelectionHint
                    onInputChange={flight.pickRejected ? ()=>setFlight(current=>({...current,pickRejected:false})) : undefined}
                    accentColor={flight.pickRejected ? "#ff808a" : colors.primary}
                  />
                </div>
                {flight.pickRejected && <small className={s.rejectedPick} role="status">That player doesn’t fit. Try another.</small>}
              </>
            ) : (
              <div className={s.resultDock}>
                <div className={s.reveal} data-miss={!latest.valid} aria-live="polite">
                  <div className={s.answerHeader} style={{"--tier-color":tierColors[tier]}}>
                    {latest.name && <div className={s.answerPortrait}>
                      <PortraitArtwork key={latest.id} portrait={canonicalPortrait(answerPlayer?.gridironId,192) ?? {src:"/player-headshot-placeholder.webp"}} size={76} sizes="(max-height: 600px) 70px, 106px" fill onError={portraitFallback}/>
                    </div>}
                    <div className={s.answerIdentity}>
                      {latest.name && <h2>{latest.name}</h2>}
                      <span className={s.tier} data-tier={tier}>{tier}</span>
                    </div>
                  </div>
                  <dl className={s.evidence}>
                    {latest.valid && latest.season && <div><dt>{latest.statLabel==="Super Bowl receptions"?"Super Bowl year":"Season"}</dt><dd>{latest.season}</dd></div>}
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
          {ending==="results" && <FlightResults userID={dbUser?.id} flight={flight} km={km} layer={layer[1]} busy={busy} error={error} onRetry={()=>request({type:"retry"})} onShare={share} copied={copied} shareFallback={shareFallback}/>}
        </section>
      </div>
    </GameKeyboardScope>
  );
}
