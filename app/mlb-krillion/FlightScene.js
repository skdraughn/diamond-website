"use client";
import { useEffect, useLayoutEffect, useRef } from "react";
import styles from "./orbit.module.css";
import {drawRuler,rulerLeft,placeCaption} from "./flightRuler";
import {drawLanding} from "./landing";
import {missDescent,routeDistance,routePosition} from "./routeScale";
import {warmNorthernLights} from "./upperSky";
import {preloadFuel,warmHaloSheets,drawFuel,drawRingVariant} from "./fuelCels";
import {preloadFlightCels,burstDuration} from "./flightCels";
import { drawSpeed, drawCompression, drawLaunchBurst } from "./flightEffects";
import {paintGroundPlate} from "./groundPlate";
import { createAtmosphereTrack, sceneryOffset,fieldProjection,tapeInk } from "./ascentBackdrop";
import { followBall, flightBoostTier, flightMach, flightMph, throwMotion, lunarMotion, lunarKm, planTierFlight, sampleTierFlight,flightSeconds,destinationLineVisible } from "./verticalFlight";

import { defaultTrail,drawTrail,jetLength,trailOptions } from "./flameTrails";
import { tierMarkers,tierColors } from "./rarity";

import {crossingArt,preloadCrossings} from "./crossingArt";
import {layers} from "./layers";

export const flightDefaults = Object.freeze({spin:1, speed:1, flame:1, flow:1, boom:1, wobble:1});
const atmosphereNames=new Set(["Stratosphere","Mesosphere","Thermosphere","Exosphere"]);
const crossings=layers.filter(([,name])=>atmosphereNames.has(name)).map(([km,label])=>({
  at:1+sceneryOffset(km),label
}));

export default function FlightScene({ version=6, pickingOpening=false, originKm=0, launchKm=0, multiplier, km, started, streak, round, rarity, gain, reportFrame, inspect, landing=false,onCatch, tuning=flightDefaults }) {
  const inkRef=useRef(null);
  const atmosphereRef=useRef(null);
  const tuningRef=useRef(tuning);
  useLayoutEffect(()=>{tuningRef.current=tuning},[tuning]);
  const ref = useRef(null),
    state = useRef({ km, started, streak, round, rarity, gain,version,originKm,launchKm,multiplier,landing,onCatch });
  useLayoutEffect(() => {
    state.current = { km, started, streak, round, rarity, gain,version,originKm,launchKm,multiplier,landing,onCatch };
  }, [km, started, streak, round, rarity, gain,version,originKm,launchKm,multiplier,landing,onCatch]);
  useEffect(() => {
    const canvas = ref.current,
      c = canvas.getContext("2d");
    const overlay=inkRef.current, ink=overlay.getContext("2d");
    if (!c || !ink) return;
    const quarterback = new Image();
    quarterback.src = "/orbit/qb-poses-plain.webp";
    const lobSheet = new Image();
    lobSheet.src="/orbit/qb-throw-plain.webp";
    const settledQB = new Image();
    settledQB.src = "/orbit/qb-settled-plain.webp";
    const idleSheet = new Image();
    idleSheet.src = "/orbit/qb-idle-plain.webp";
    preloadCrossings();
    preloadFlightCels();preloadFuel();
    const stopWarming=warmHaloSheets(tierMarkers(100).map(([,name])=>tierColors[name]));
    const stopWarmingSky=warmNorthernLights();
    let lens;
    const project=x=>lens.project(x);
    const atmosphere = createAtmosphereTrack(project,x=>lens.invert(x),()=>lens);
    atmosphereRef.current=atmosphere;
    const drawAtmosphere=atmosphere.draw;
    const leather=new Image();leather.src="/orbit/football-leather.webp";
    const football = new Image();
    football.src = "/orbit/football-flight.webp";

    let landingAge=0, caught=false, lastBallY=0,lastBallX=0,lastSize=0;
    const stadium = new Image();
    stadium.src = "/orbit/field-sideline.webp";
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    let trail=defaultTrail;
    if (process.env.NODE_ENV==="development") {
      const preview=new URLSearchParams(window.location.search).get("previewTrail");
      trail=trailOptions.find(option=>option.id===preview) ?? defaultTrail;
    }
    let setbackFraming=0;
    let flameLength=0, previousFlame=0, cameraLead=0, heat=0, spinCycles=0,spinRate=0;
    const boundaryTimes=new Map();
    let lastTier=null,boostAt=0;
    let boundaryRound=-1, tierPlan=null, lastBoost=null, boostMs=-Infinity;
    const releaseFrame = .69;
    let id,
      last = 0,
      h = 0,
      w = 0,
      alt = state.current.km,
      flight = state.current.started ? 1 : 0,
      camera = null,
      legPeak = 0,
      speedMessage = "",
      messageUntil = 0,
      speedQueue = [],
      priorKm = state.current.km,
      ascentStart = alt,
      ascentTime = 0,
      ascentDuration = 0,
      peakMph = flightMph(routeDistance(alt)-state.current.originKm,routeDistance(alt)-state.current.originKm),
      previous = state.current.started,
      priorRound = state.current.round,
      lastScoredRound = priorRound,
      missAge = state.current.started && !state.current.streak ? 3 : 0,
      lastReading = null,
      previousMach = 0,
      boomRound = -1,
      boomTime = -Infinity,
      lastReport = 0,
      pickupAge = 2,
      dropping = false,
      landed = false,
      dropHeight = 0,
      dropVelocity = 0,
      tilt = 0,
      tiltVelocity = 0,
      active = true;
    // Composite the scenery shade once, then paint it before foreground flight artwork.
    const shade=document.createElement("canvas");
    shade.width=512;shade.height=256;
    const shadeInk=shade.getContext("2d");
    const shadeArt=new Image();
    function prepareShade(){
      shadeInk.clearRect(0,0,shade.width,shade.height);
      if(shadeArt.naturalWidth)shadeInk.drawImage(shadeArt,0,0,shade.width,shade.height);
      const wash=shadeInk.createLinearGradient(0,0,shade.width,0);
      wash.addColorStop(.1,"transparent");wash.addColorStop(.44,"rgba(8,18,31,.48)");
      wash.addColorStop(.61,"rgba(8,18,31,.43)");wash.addColorStop(.85,"transparent");
      shadeInk.fillStyle=wash;shadeInk.fillRect(0,0,shade.width,shade.height);
    }
    prepareShade();
    shadeArt.onload=prepareShade;
    shadeArt.src="/orbit/flight-shade.png";
    const groundPlate = document.createElement("canvas");
    groundPlate.width=0;groundPlate.height=0;
    const fieldLuma=null;
    function prepareGround() {
      if (!stadium.naturalWidth || !w || !h) return;
      if(groundPlate.width!==canvas.width || groundPlate.height!==canvas.height)
        paintGroundPlate(groundPlate, stadium, canvas.width, canvas.height);
    }



    const world=canvas.closest("[data-phase]");
    let panel, panelBounds, clearanceOffset=0, cardRight=0,cardTop=0,openingClear=false,hudBoxes=[];
    const captionRects=[];
    let layoutDirty=true, rulerCamera, rulerLens;
    const dirtyLayout=()=>{layoutDirty=true;};
    const hudObserver=new ResizeObserver(dirtyLayout);
    const observed=new Set();
    function measureLayout(){
      panel=world?.querySelector("."+styles.roundPanel);
      cardRight=panel ? panel.offsetLeft+panel.offsetWidth : 0;
      cardTop=panel?.offsetTop ?? 0;
      const header=world?.querySelector("header");
      const elements=[panel,world?.querySelector("."+styles.resultDock),...(header?.children ?? []),world?.querySelector("."+styles.playerRail),world?.querySelector("[data-flight-location]")].filter(Boolean);
      for(const el of observed)if(!elements.includes(el)){hudObserver.unobserve(el);observed.delete(el);}
      const bounds=canvas.getBoundingClientRect();
      panelBounds=null;
      hudBoxes=[];
      for(const el of elements){
        if(!observed.has(el)){observed.add(el);hudObserver.observe(el);}
        const r=el.getBoundingClientRect();
        if(!r.width || !r.height)continue;
        const box={left:r.left-bounds.left,right:r.right-bounds.left,top:r.top-bounds.top,bottom:r.bottom-bounds.top};
        hudBoxes.push(box);
        if(el===panel)panelBounds=box;
      }
      layoutDirty=false;
    }
    const layoutObserver=new MutationObserver(records=>{
      if(records.some(r=>r.target===world || r.target.tagName==="HEADER" || r.target.parentElement===world && r.type==="attributes"))dirtyLayout();
    });
    if(world)layoutObserver.observe(world,{subtree:true,childList:true,attributes:true,attributeFilter:["class","style","data-immersive","data-phase","data-after-throw","data-stacked-flight"]});
    window.addEventListener("scroll",dirtyLayout);
    function resize() {
      dirtyLayout();
      rulerCamera=undefined;
      // The drawing buffer follows layout size, independent of entrance effects.
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      const d = Math.min(devicePixelRatio, 2);
      if(canvas.width===Math.floor(w*d) && canvas.height===Math.floor(h*d))return;
      canvas.width = w * d;
      canvas.height = h * d;
      c.setTransform(d, 0, 0, d, 0, 0);
      overlay.width=canvas.width; overlay.height=canvas.height; ink.setTransform(d,0,0,d,0,0);

      c.imageSmoothingQuality = "high";
    }
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    function draw(ms) {
      const t = reduce.matches ? 0 : ms / 1000,
        dt = Math.max(0, Math.min(.04,(ms-last)/1000));
      const controls=tuningRef.current;
      last = ms;
      for(const rect of captionRects)ink.clearRect(rect.left,rect.top,rect.width,rect.height);
      captionRects.length=0;
      const { km: target, started: flying, streak: hits, round: resolved } = state.current;
      if (!w || !h || !stadium.naturalWidth || !idleSheet.naturalWidth){
        if(active)id=requestAnimationFrame(draw);return;
      }
      if(state.current.landing){
        if(caught){if(active)id=requestAnimationFrame(draw);return;}
        ink.clearRect(0,0,w,h);
        c.clearRect(0,0,w,h);
        rulerCamera=undefined;
        landingAge+=dt;
        if((camera??0)<1)prepareGround();
        const ended=drawLanding({c,w,h,age:landingAge,time:t,startCamera:camera??0,startBall:lastBallY,x:lastBallX,size:lastSize,spin:spinCycles,rate:spinRate,plate:groundPlate,shade,football,atmosphere:drawAtmosphere,reduced:reduce.matches});
        if(ended&&!caught){caught=true;state.current.onCatch?.();}
        if(active)id=requestAnimationFrame(draw);return;
      }
      landingAge=0;caught=false;
      if (flying && !previous) flight = 0;
      previous = flying;
      if (resolved > priorRound) {
        if (priorRound > 0 && dropping && dropHeight < .0002 && alt < .0001) {
          pickupAge = 0;
          flight = 0;
        }
        if (!hits) {
          landed = false;
          missAge = 0;
          dropping = false;
          dropHeight = .0015;
          dropVelocity = .0026;
          tilt = -.22;
          tiltVelocity = 1.8;
        }
      }
      pickupAge += dt;
      const lifting = pickupAge < .24;
      if (hits) { dropping = false; landed = false; }
      priorRound = resolved;
      const missed = flying && !hits;
      missAge = missed && !lifting ? missAge + dt : 0;
      if (missed && missAge > releaseFrame / 1.65 && alt < .002) {
        dropping = true;
        dropVelocity -= .00981 * dt;
        dropHeight += dropVelocity * dt;
        tilt += tiltVelocity * dt;
        if (dropHeight <= 0) {
          landed = true;
          dropHeight = 0;
          dropVelocity = Math.abs(dropVelocity) > .0007 ? -dropVelocity * .26 : 0;
          tiltVelocity += (18 * (Math.PI / 2 - tilt) - 8 * tiltVelocity) * dt;
        }
      }
      const beforeRelease=flight<releaseFrame;
      flight = flying && !lifting ? Math.min(1, flight + dt * 1.65) : 0;
      const physicalTarget = flying ? target : 0;
      // The atmosphere starts with an opaque full-frame sky.
      const mobile = w < 650;
      if(layoutDirty)measureLayout();
      const spriteH=.7*Math.min(h*.62,456);
      const gutter=mobile ? 4 : 16;
      const laneLeft=cardRight+gutter;
      const laneRight=w-gutter;
      const stacked=!!panel && laneRight-laneLeft<spriteH;
      if(world && world.hasAttribute("data-stacked-flight")!==stacked)
        world.toggleAttribute("data-stacked-flight",stacked);
      const footX=world?.dataset.immersive==="true" ? w/2 + spriteH*(.5-123/400) : w*.7;
      const groundFoot=h*(mobile ? .94 : .945);
      // The wrist opens at (131, 36) in the first empty-hand frame.
      const releaseY = groundFoot - spriteH * (1-32/400);
      const releaseX = footX + spriteH * (123/400-.5);


      // The camera, landmarks and instrument share one vertical projection.
      // At field level the frame covers meters; it zooms out during ascent.
      // The standing figure occupies 184 of the 200 sprite pixels and stands 1.90 m tall.
      const fieldSpan = .0019 * h / (spriteH * 184 / 200);
      const hand = (groundFoot - releaseY) / h * fieldSpan;
      if (!lens || lens.fieldSpan !== fieldSpan || lens.hand !== hand)
        lens = {...fieldProjection(fieldSpan, hand), fieldSpan, hand};
      const trackAt = route => lens.height(route > 0 ? routeDistance(route) : hand);
      if (target !== priorKm || resolved !== lastScoredRound) {
        if (!hits || alt===0) heat=0;
        const leg=routeDistance(target)-routeDistance(alt);
        legPeak=flightMph(leg,leg);
        peakMph=0; previousMach=0; speedQueue=[]; messageUntil=0; boomTime=-Infinity;
        ascentStart = alt;
        ascentTime = 0;
        const {originKm,rarity}=state.current;
        const markerKm=minimum=>originKm+minimum;
        const earnedTiers=tierMarkers(rarity);
        lastTier=earnedTiers.at(-1)?.[1];
        const screens=project(sceneryOffset(routeDistance(target)))-project(sceneryOffset(routeDistance(alt)));
        const planningDuration=1.6+Math.min(2.4,Math.sqrt(Math.max(0,screens))*.34);
        ascentDuration=flightSeconds(earnedTiers.length);
        tierPlan=null;lastBoost=null;boostMs=-Infinity;
        if(leg>0 && hits && state.current.multiplier){
          const start=trackAt(alt), end=1+project(sceneryOffset(routeDistance(target)));
          const markers=earnedTiers.map(([minimum,label])=>({
            at:1+project(sceneryOffset(markerKm(minimum))),label,
            km:markerKm(minimum),finalTier:label===lastTier
          })).filter(m=>m.km<=routeDistance(target)+.001 && m.at>start);
          if(markers.length){
            tierPlan=planTierFlight(start,end,markers,planningDuration,1+project(sceneryOffset(lunarKm)));
          }
        }
        lastScoredRound = resolved;
      }
      priorKm = target;

      // Interpolate the throw in world space. Directly easing kilometers
      // would cover the entire field in the first frame of a big gain.
      if (!missed && flying && ascentDuration && flight>=releaseFrame && !beforeRelease){
        ascentTime=Math.min(ascentDuration,ascentTime+dt*controls.speed);
      }
      const startTrack=trackAt(ascentStart), endTrack=trackAt(target);
      const moonTrack=1+project(sceneryOffset(lunarKm));
      const crossesMoon=startTrack<moonTrack && endTrack>moonTrack;
      const travelScreens=Math.max(0,endTrack-startTrack);
      const launchPower=Math.min(1,Math.sqrt(travelScreens/8))*(state.current.rarity>=20 ? 1 : .46);
      const motion=tierPlan ? sampleTierFlight(tierPlan,ascentTime*tierPlan.duration/ascentDuration) : crossesMoon ? lunarMotion(ascentTime,ascentDuration,(moonTrack-startTrack)/(endTrack-startTrack)) : throwMotion(ascentTime,ascentDuration);
      const boostTier=flightBoostTier(motion,lastTier);
      if(boostTier && boostTier!==lastBoost){
        previousFlame=flameLength;
        lastBoost=boostTier;
        boostMs=ms;
        boostAt=motion.tierAt;
      }
      const boostAge=(ms-boostMs)/1000;
      if(!tierPlan && !crossesMoon && ascentDuration && launchPower<1){
        const t=ascentTime/ascentDuration;
        const glide=t*t*(3-2*t);
        motion.distance=glide+(motion.distance-glide)*launchPower;
        motion.velocity=launchPower*motion.velocity+(1-launchPower)*4*t*(1-t);
      }
      if (missed) alt = reduce.matches ? target : missDescent(ascentStart, target, missAge);
      else if (!flying) alt = physicalTarget;
      else if (ascentDuration && flight >= releaseFrame && !beforeRelease) {
        const progress = ascentTime / ascentDuration;
        const start = trackAt(ascentStart), end = trackAt(target);
        const wanted = start+(end-start)*motion.distance;
        if (progress === 1) alt=target;
        else alt = routePosition(lens.altitude(wanted));
      }
      const airborne = missed ? Math.max(0, Math.min(1, (2.1 - missAge) / .9)) : 1;
      const toss = missed ? Math.sin(Math.PI * Math.min(1, Math.max(0, missAge - .32) / 1.3)) * .00085 : 0;
      const radius = (mobile ? 42 : 59) * .46;
      const pickup = Math.min(1, pickupAge / .24);
      const physicalHeight = lifting ? hand * pickup : !missed || target > 0 ? alt + hand
        : dropping ? alt + dropHeight : alt + hand * airborne + toss;
      const rising = flying && !lifting && flight >= releaseFrame;
      if (ascentDuration) peakMph=missed?0:Math.round(legPeak*(motion.displayPeak??motion.peak));
      const mach = rising && !missed ? flightMach(peakMph, routeDistance(physicalHeight)) : 0;
      const air = Math.exp(-routeDistance(physicalHeight) / 8.5);
      if (!missed && routeDistance(alt)<100) {
        for(const level of [1,2,3,5]) {
          if(previousMach<level && mach>=level) speedQueue.push(level===1 ? "Mach 1 · Sound barrier" : "Mach "+level);
        }
      }
      if(missed){speedQueue=[]; messageUntil=0;}
      if(ms>=messageUntil && speedQueue.length){
        speedMessage=speedQueue.shift();messageUntil=ms+2400;
      }
      if (!missed && routeDistance(alt)<100 && previousMach < 1 && mach >= 1 && boomRound !== resolved) {
        boomTime = ms;
        boomRound = resolved;

      }
      previousMach = mach;
      const boomAge = (ms - boomTime) / 1000;
      const heightOnTrack = trackAt(alt);
      const worldHeight = heightOnTrack + (physicalHeight-alt-hand)/fieldSpan;
      const kick=ascentDuration && !missed && !reduce.matches
        ? -Math.expm1(-ascentTime/.07)*Math.exp(-ascentTime/.36)*launchPower : 0;
      const targetLead=reduce.matches ? 0 : motion.cameraLead??0;
      cameraLead+=(targetLead-cameraLead)*(-Math.expm1(-dt*9));
      const trackingGap = (mobile ? .16 : .21)+.18*kick+cameraLead;
      camera = followBall(worldHeight, camera===null ? 0 : camera-clearanceOffset, trackingGap, dt, reduce.matches);
      // At cruising height, frame side-by-side flight just above screen center.
      // Translate the world and its ruler together; the altitude and velocity stay in world space.
      const targetScreenY=mobile ? .46 : .48;
      const framing=!panel ? 0 : (targetScreenY-releaseY/h+(mobile ? .16 : .21)+(reduce.matches?0:.105)+cameraLead);
      const frameShift=framing*Math.min(1,Math.max(0,worldHeight));
      // Let the ball slip a little below its usual framing as the ruler descends with it.
      const missProgress = missed && ascentStart > target ? (ascentStart - alt) / (ascentStart - target) : 0;
      const setback = missed && target > 0 ? .04 * missProgress : 0;
      setbackFraming = reduce.matches ? 0 : setback + (setbackFraming - setback) * Math.exp(-dt * 10);
      camera += frameShift + setbackFraming;
      let ground = groundFoot / h + camera;
      const moving=ascentTime<ascentDuration;
      // Wind down against the actual final movement, excluding the result dwell.
      const arrival=tierPlan ? tierPlan.legs.at(-1).endTime*ascentDuration/tierPlan.duration : ascentDuration;
      const coast=Math.max(0,Math.min(1,(arrival-ascentTime)/.42));
      const drive=coast*coast*(3-2*coast);
      const flightSpin=hits && state.current.rarity>=20 ? 8+Math.min(3,peakMph/650) : 3.4;
      const desiredSpin=.28+(flightSpin-.28)*drive;
      spinRate+=(desiredSpin-spinRate)*(1-Math.exp(-dt*6));
      if(!reduce.matches)spinCycles+=dt*controls.spin*spinRate;
      const spin=spinCycles*Math.PI*2;
      const missFlight=Math.max(0,missAge-releaseFrame/1.65);
      const wobble=missed && target === 0 && !reduce.matches ? .5*Math.sin(missFlight*14)*Math.exp(-missFlight*3)*controls.wobble : 0;
      let x = releaseX + wobble*spriteH*.038;
      const zoom = Math.min(1,Math.max(0,(heightOnTrack-.48)/.75));
      const handSize = spriteH * .141;
      let size = handSize * (1 + .36 * zoom*zoom*(3-2*zoom));
      let y = Math.min(ground*h - radius * (.65 + .35 * airborne), releaseY + (camera-worldHeight)*h);
      // Move the whole projection, including the wrist, scenery and ruler. Before
      // release the ball is painted into the QB sprite, so bound the entire pose.
      const held = !flying || lifting || flight < releaseFrame;
      const halfWidth = held ? spriteH/2 : size*.59;
      const top = held ? ground*h-spriteH : y-size*.59;
      const overlapsPanel = panelBounds && x+halfWidth>panelBounds.left && x-halfWidth<panelBounds.right;
      // The result panel's inner card enters 7px below its layout box.
      const entryTravel = world?.dataset.phase==="reveal" && !reduce.matches ? 7 : 0;
      const required = overlapsPanel ? Math.max(0,(panelBounds.bottom+entryTravel+12-top)/h) : 0;
      clearanceOffset = Math.max(required, reduce.matches ? 0 : clearanceOffset*Math.exp(-dt*12));
      camera += clearanceOffset;
      ground += clearanceOffset;
      y += clearanceOffset*h;
      if(!flying || resolved!==1) openingClear=false;
      else if(flight>=releaseFrame && panel && (y+size/2+8<cardTop || (missed && landed))) openingClear=true;
      if(world && world.hasAttribute("data-release-clear")!==openingClear)
        world.toggleAttribute("data-release-clear",openingClear);
      lastBallY=y;lastBallX=x;lastSize=size;
      // Anchor the ruler to the ball using the local world scale.
      const probe = Math.max(.00001, alt*.0001);
      const span = probe / Math.max(.000001,trackAt(alt+probe)-heightOnTrack);
      const rulerGround = y/h + physicalHeight/span;
      const rungLines=state.current.multiplier ? tierMarkers(state.current.rarity).map(([minimum,label])=>({
        label,at:trackAt(routePosition(state.current.originKm+minimum))
      })) : [];
      const crossedLine=at=>releaseY+(camera-at)*h >= y-.01;
      const tier=missed ? "Miss" : (rungLines.findLast(row=>crossedLine(row.at))?.label ?? "Benchwarmer");
      const tierChanged=flying && (lastReading?.tier!==tier || lastReading.round!==resolved);
      if (flying && (tierChanged || ms-lastReport >= 65)) {
        const reading = {released:rising && flight>=.85,tier,camera,fieldLuma,ground:rulerGround, round:resolved, settled:missed ? missAge>=2.1 : !moving, progress:ascentDuration ? motion.distance : 1, pastMidpoint:missed ? missProgress >= .5 || ascentStart === target : !ascentDuration || ascentTime>=ascentDuration/2, mph:peakMph, ball: flying && flight>=releaseFrame ? y/h : ground, span, altitude: flying && (flight >= releaseFrame || lifting) ? (alt>0 ? routeDistance(alt) : physicalHeight) : 0};
        if (tierChanged || !lastReading || (reading.progress===1 && lastReading.progress!==1) || Object.keys(reading).some(k=>Math.abs(reading[k]-lastReading[k])>.000001)) {
          reportFrame(reading,tierChanged);
          lastReading = reading;
        }
        lastReport = ms;
      } else if (!flying && (!lastReading || lastReading.ground !== ground || lastReading.altitude !== 0)) {
        lastReading = {fieldLuma,camera,ground, round:0, mph:0, ball:ground, span, altitude:0};
        reportFrame(lastReading);
      }
      const travel = camera;
      drawAtmosphere(c,w,h,travel,t,releaseY/h);
      if (travel < 1 && stadium.naturalWidth) {
        prepareGround();
        c.drawImage(groundPlate, 0, h*travel, w, h);
      }else if(groundPlate.width){
        groundPlate.width=0;groundPlate.height=0;
      }
      if(world?.dataset.immersive==="true")c.drawImage(shade,0,0,w,h);
      lastBallY=y;lastBallX=x;lastSize=size;
      const rulerY=km=>releaseY+(camera-lens.height(km))*h;
      const showRuler=state.current.round || world?.dataset.immersive==="true";
      if(showRuler ? rulerCamera!==camera || rulerLens!==lens : rulerCamera!==undefined){
        ink.clearRect(rulerLeft(w)-3,0,w-rulerLeft(w)+3,h);
        rulerCamera=showRuler ? camera : undefined;
        rulerLens=lens;
        if(showRuler){
          const kmAtY=pixel=>lens.altitude(camera+(releaseY-pixel)/h);
          drawRuler(ink,w,h,rulerY,kmAtY,lens.invert(camera));
        }
      }
      if(flying && hits && !lifting && flight>=releaseFrame ) {
        if(boundaryRound!==resolved){boundaryRound=resolved;boundaryTimes.clear();}
        const visible=[];
        const obstacles=[{left:x-size*.35-4,right:Math.min(w,x+size*.5+(mobile?108:136)),top:y-size/2-5,bottom:y+Math.max(size/2,36)+5}];
        obstacles.push(...hudBoxes);
        const collectLine=(at,label,kind)=>{
          const y=releaseY+(camera-at)*h;
          if(y < -h*.55 || y > h*1.55)return;
          const size=Math.max(12,kind==="tier" ? Math.min(25,w*.055) : Math.min(45,w*.064));
          visible.push({at,label,kind,y,size});
        };
        // Solve each group at its crossing altitude on every screen size.
        // Its labels then scroll rigidly with the line throughout the pass.
        const sizeForBall=size;
        const captionGroups=new Map();
        const hud=obstacles.slice(1);
        const paintedLines=[];
        const paintLine=({at,label,kind,y:lineY,size})=>{
          const crossed=crossedLine(at);
          if(crossed && !boundaryTimes.has(label)) boundaryTimes.set(label,ms);
          const age=ms-(boundaryTimes.get(label)??-Infinity);
          const onScreen=lineY>=0 && lineY<=h;
          c.save();
          const glow=crossed && age<1300;
          const accent=tierColors[label]??tapeInk(lens.invert(camera),lineY/h,fieldLuma);
          const rulerX=rulerLeft(w)-6;
          c.strokeStyle=accent;c.lineCap="round";c.lineWidth=glow?2.8:1.9;
          // A tier and a landmark can share an altitude. Draw its line once,
          // then place each caption against all previously placed text.
          if(onScreen && !paintedLines.some(y=>Math.abs(y-lineY)<.5)){
            c.setLineDash([.1,glow?7:8]);c.beginPath();c.moveTo(rulerX,lineY);c.lineTo(0,lineY);c.stroke();
            paintedLines.push(lineY);
          }
          const right=rulerX-16;
          const art=crossingArt(label,accent);
          c.font=`italic 800 ${size}px system-ui`;
          const measured=art ? null : c.measureText(label);
          const idealWidth=Math.min(right-10,w*(mobile ? .50 : .28),art ? size*art.width/art.height : measured.width+6);
          const leftLane=obstacles[0].left-12;
          const width=stacked && kind==="tier" && leftLane>=idealWidth*.7
            ? Math.min(idealWidth,leftLane) : idealWidth;
          const height=art ? width*art.height/art.width : size*1.2;
          const fit=(y,reserved)=>kind==="tier"
            ? placeCaption(width,height,right,y+6+height,h,reserved,y+6)
            : placeCaption(width,height,right,y-6,h,reserved);
          let box,opacity=1;
          const anchor=rungLines.reduce((best,row)=>Math.abs(row.at-at)<Math.abs(best-at) ? row.at : best,Infinity);
          const groupAt=Math.abs(anchor-at)*h<h*.55 ? anchor : at;
          const offset=(groupAt-at)*h;
          const restY=targetScreenY*h;
          if(!captionGroups.has(groupAt)){
            const ball=obstacles[0];
            captionGroups.set(groupAt,[...hud,{...ball,top:restY-sizeForBall/2-5,bottom:restY+Math.max(sizeForBall/2,36)+5},
              {left:0,right:rulerX,top:restY,bottom:restY}]);
          }
          const group=captionGroups.get(groupAt);
          const slot=fit(restY+offset,group);
          if(slot){
            group.push(slot);
            const shift=lineY-restY-offset;
            box={...slot,top:slot.top+shift,bottom:slot.bottom+shift};
            let clearance=Math.min(box.top,h-box.bottom);
            for(const r of obstacles)clearance=Math.min(clearance,Math.max(
              r.left-box.right,box.left-r.right,r.top-box.bottom,box.top-r.bottom));
            opacity=Math.min(1,Math.max(0,clearance/6));
          }
          if(box && onScreen && opacity>0){
            obstacles.push(box);
            ink.save();
            ink.globalAlpha=opacity;
            if(art)ink.drawImage(art,box.left,box.top,width,height);
            else{
              ink.font=c.font;ink.textAlign="left";ink.textBaseline="middle";ink.fillStyle=accent;
              ink.fillText(label,box.left+2,box.top+height/2,width-6);
            }
            ink.restore();
            // Include overhanging italic glyphs when the painted mask is still loading.
            const pad=art ? 2 : size*.35+2;
            captionRects.push({left:box.left-pad,top:box.top-pad,width:width+2*pad,height:height+2*pad});
          }
          c.restore();
        };
        for(const {at,label} of rungLines)collectLine(at,label,"tier");
        const restingLead=tierPlan ? sampleTierFlight(tierPlan,tierPlan.duration).cameraLead : 0;
        const restingCamera=followBall(endTrack,camera,(mobile ? .16 : .21)+(reduce.matches?0:restingLead),0,reduce.matches);
        const restingBallY=releaseY/h+restingCamera-endTrack+frameShift;
        for(const m of crossings){
          const at=1+project(m.at-1);
          if(destinationLineVisible(at,endTrack,restingBallY))collectLine(at,m.label,"layer");
        }
        for(const row of visible){
          obstacles.push({left:0,right:rulerLeft(w)-6,top:row.y,bottom:row.y});
        }
        visible.forEach(paintLine);
      }
      // Both feet share the same baseline in every cell. The separate ball
      // starts at the fingertips on the first empty-hand frame.
      const pose = lifting ? (pickupAge < .12 ? 2 : 3)
        : !flying ? 0 : flight < .24 ? 4 : flight < releaseFrame ? 5 : flight < .84 ? 6 : 7;
      const footY = groundFoot + camera * h;
      if (footY - spriteH < h && quarterback.naturalWidth) {
        c.save();
        c.translate(footX, footY);
        c.fillStyle="rgba(9,24,28,.28)";
        // The idle sheet has a transparent margin below the cleats.
        const shoes=!flying?[[.235,.946],[.725,.936]]:[[.22,.977],[.75,.966]];
        for(const [fx,fy] of shoes){
          c.beginPath();c.ellipse((fx-.5)*spriteH,(fy-1)*spriteH,spriteH*.069,spriteH*.012,0,0,2*Math.PI);c.fill();
        }
        if (missed && landed && !lifting && settledQB.naturalWidth) {
          c.drawImage(settledQB,-spriteH/2,-spriteH,spriteH,spriteH);
        } else if (!flying && idleSheet.naturalWidth) {
          const frame = reduce.matches ? 0 : Math.floor(t / .6) % 2;
          c.drawImage(idleSheet, frame*400,0,400,400,-spriteH/2,-spriteH,spriteH,spriteH);
        } else if (!lifting && lobSheet.naturalWidth) {
          const frame=flight<.18 ? 0 : flight<.36 ? 1 : flight<.57 ? 2 : flight<releaseFrame ? 3 : flight<.85 ? 4 : 5;
          c.drawImage(lobSheet,frame%3*400,Math.floor(frame/3)*400,400,400,-spriteH/2,-spriteH,spriteH,spriteH);
        } else {
          c.drawImage(quarterback, (pose%4)*400, Math.floor(pose/4)*400,400,400,
            -spriteH/2,-spriteH,spriteH,spriteH);
        }
        c.restore();
      }
      if (flight >= releaseFrame && !lifting) {
        if (football.naturalWidth) {
          const grounded=missed && dropping && dropHeight===0;
          const frame=grounded ? 2 : 16;

          if(!missed && ascentDuration && !reduce.matches){
            c.save();c.globalAlpha=launchPower;
            drawLaunchBurst(c,x,releaseY+(camera-trackAt(ascentStart))*h,size*(.45+.55*launchPower),ascentTime);
            if(boostAge<burstDuration){
              const tint=tierColors[lastBoost];
              drawLaunchBurst(c,x,releaseY+(camera-boostAt)*h,size,boostAge,tint);
              drawRingVariant(c,x,y,size,boostAge,"halo",tint);
            }
            c.restore();
          }
          c.save();
          c.translate(x, y);
          const activeTier=lastBoost;
          const tierInk=tierColors[activeTier];
          if (missed) {
            const dip = reduce.matches ? 0 : .16 * Math.sin(Math.PI * missProgress);
            c.rotate((dropping ? tilt : dip) + wobble * .58);
          }
          else if (trail.id !== "cinders") c.rotate(.12 * Math.cos(spin));
          const ignite=!missed && state.current.rarity >= 20;
          heat=ignite && drive>0 ? Math.min(drive,heat+dt*6) : 0;
          if(!reduce.matches && !missed && ascentDuration && Math.min(ascentTime,boostAge)<.22){
            c.save();c.globalAlpha=.76*launchPower*(1-Math.min(ascentTime,boostAge)/.22);c.fillStyle="#e5f8ff";
            for(const offset of [-.85,-.53,.55,.90]){
              const side=size*offset;c.beginPath();c.moveTo(side,size*.12);
              c.lineTo(side+2,size*1.8);c.lineTo(side,size*3.1);c.fill();
            }c.restore();
          }
          flameLength=jetLength(activeTier,boostAge,previousFlame);
          if(trail.id==="cinders")drawFuel(c,size,t,heat*controls.flame,["Starter","Pro Bowler","All-Pro","MVP","Hall of Famer"].indexOf(activeTier),boostAge);
          else drawTrail(c,size,t,heat*controls.flame,trail,tierInk,flameLength);
          if(!grounded && leather.naturalWidth)c.drawImage(leather,-size*.3,-size/2,size*.6,size);
          else c.drawImage(football, frame * 72, 0, 72, 120, -size * .3, -size / 2, size * .6, size);
          if (!missed && !reduce.matches) drawCompression(c,size,mach,air,boomAge,t*controls.flow,controls.boom,tierInk);
          // Project the laces and panel seams from continuous phase over the leather sprite.
          if (!grounded) {
            const laceFace=Math.cos(spin);
            if(laceFace>0){
              c.strokeStyle="rgba(255,228,192,"+Math.min(1,laceFace*3)+")";
              c.lineWidth=Math.max(.85,size*.018);c.lineCap="round";
              for(let i=-3;i<=3;i++){
                const y=i*.055*size;
                const x=Math.sin(spin)*size*(.27-.03*(i/3)**2);
                const halfWidth=.07*size*laceFace;
                c.beginPath();c.moveTo(x-halfWidth,y);c.quadraticCurveTo(x,y-size*.012,x+halfWidth,y);c.stroke();
              }
            }
            for(let panel=0;panel<4;panel++){
              const angle=spin+panel*Math.PI/2;
              const facing=Math.cos(angle);
              if(facing<=0)continue;
              const offset=Math.sin(angle)*size*.30;
              c.strokeStyle="rgba(69,37,25,"+(.60*facing)+")";
              c.lineWidth=Math.max(.8,size*.024);
              c.beginPath();c.moveTo(0,-size*.45);c.quadraticCurveTo(offset*1.8,0,0,size*.45);c.stroke();
            }
          }
          c.restore();
          if(!missed && ascentDuration && !reduce.matches && boostAge<burstDuration){
            c.save();c.globalAlpha=launchPower;
            drawRingVariant(c,x,y,size,boostAge,"halo",tierInk,true);
            c.restore();
          }
          if(flight<.85 && lobSheet.naturalWidth && !landed){
            // Pass the ball behind the open fingers, then let it clear the hand.
            const scale=spriteH/400;
            c.drawImage(lobSheet,512,426,41,43,footX-spriteH/2+112*scale,footY-spriteH+26*scale,41*scale,43*scale);
          }
          if (rising && !missed && peakMph>0) {
            drawSpeed(c,Math.min(w-(mobile?96:120),x+size*.5+8),Math.max(24,Math.min(h-20,y+4)),peakMph,mobile,motion.burst ? "Lunar gravity assist" : ms<messageUntil && routeDistance(alt)<100 ? speedMessage : "");
          }
        }
      }

      if(inspect && ms-lastReport<1) inspect({
        motion:!flying?"In hand":lifting?"Picking up":flight<releaseFrame?"Winding up":missed?(landed?"Grounded":dropping?"Falling / bouncing":"Miss wobble"):moving?"Ascending":"Coasting",
        heat:heat*controls.flame,mach,air,boom:boomAge<.48 && air>=.02 && !missed, km:routeDistance(alt)
      });
      if (active) id = requestAnimationFrame(draw);
    }
    let visible = true;
    function sync() {
      cancelAnimationFrame(id);
      last = performance.now();
      active = visible && !document.hidden;
      if (active) id = requestAnimationFrame(draw);
    }
    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    visibility.observe(canvas);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      atmosphereRef.current=null;
      shadeArt.onload=null;
      stopWarming();stopWarmingSky();
      hudObserver.disconnect();layoutObserver.disconnect();
      window.removeEventListener("scroll",dirtyLayout);
      visibility.disconnect();
      document.removeEventListener("visibilitychange", sync);
      active = false;
      cancelAnimationFrame(id);
      observer.disconnect();
    };
  }, [reportFrame, inspect]);
  useEffect(()=>{
    const canvas=ref.current;
    if(pickingOpening && canvas && !navigator.connection?.saveData)
      return atmosphereRef.current?.warmOpening(canvas.clientWidth,canvas.clientHeight);
  },[pickingOpening,reportFrame,inspect]);
  return (
    <><canvas
      ref={ref}
      aria-hidden="true"
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
    /><canvas ref={inkRef} aria-hidden="true" style={{position:"absolute",inset:0,width:"100%",height:"100%",zIndex:2,pointerEvents:"none"}}/></>
  );
}
