import { layerAt, flightMilestones } from "./layers";
import {formatKm,formatAltitude} from "./routeScale";
import {flightTier,tierColors} from "./rarity";
import s from "./orbit.module.css";

export const distance = (km, unit) => formatKm(unit === "mi" ? km / 1.609344 : km);
export function FlightScoreboard({km, mph, unit, results, playing}) {
  const meters = unit === "km" && km < 1;

  const location = km ? layerAt(km)[1] : "Field level";
  return <div className={s.flightStatus}><div className={s.scoreboard}>
    <div><small>{km>=384400 ? "Distance" : "Altitude"}</small><strong>{meters ? Math.round(km * 1000) : formatAltitude(unit==="km" ? km : km/1.609344)} <em>{meters ? "m" : unit}</em></strong></div>
    <div><small>Location</small><strong>{location}</strong></div>
    </div>
    <span className={s.speedReading}>Round speed: {mph} MPH</span>
    <ol className={s.stages} aria-label={results.length + " of 7 rounds completed"}>{Array.from({length:7},(_,i)=>{
      const state = results[i] ? results[i].valid ? "hit" : "miss" : playing && i === results.length ? "active" : "pending";
      const tier=results[i] && flightTier(results[i].rarity ?? results[i].km)[1];
      return <li key={i} style={tier ? {backgroundColor:tierColors[tier],borderColor:tierColors[tier]} : undefined} data-state={state} aria-label={'Round '+(i+1)+': '+(tier||state)}/>;
    })}</ol>
  </div>;
}
export function FlightPanel({className="",children}){
  return <div className={s.flightPanel+" "+className}>{children}</div>;
}

export function FlightPassage({height}) {
  const reached = flightMilestones.findLastIndex(([km]) => km <= height);
  const [km,title,description] = flightMilestones[Math.max(0,reached)];
  return <div data-flight-location="" className={s.passage} aria-live="polite"><FlightPanel key={km}>
    <b>{km ? formatKm(km)+" km · " : ""}{title}</b><span>{description}</span>
  </FlightPanel></div>;
}
