import {ordinal} from "./ordinal";
import {memo} from "react";
import {formatKm} from "./routeScale";
import s from "./orbit.module.css";

export default memo(function FlightPercentile({board,projection,estimated=true}){
  const me=board.find(row=>row.you);
  if(!me)return null;
  const scores=projection??board.map(row=>row.total).sort((a,b)=>a-b);
  if(!scores.length)return null;
  const below=scores.filter(v=>v<me.total).length;
  const raw=100*below/Math.max(1,scores.length);
  const rank=estimated?Math.round(raw/5)*5:Math.round(raw);
  // Anchor the compressed distance axis to a typical flight; one
  // solar-system outlier should not squeeze most players into a single pixel.
  const typical=Math.max(1,scores[Math.floor(scores.length/2)]);
  const max=Math.max(1,scores.at(-1),me.total);
  const extent=Math.log1p(max/typical);
  const scale=v=>Math.log1p(v/typical)/extent;
  const positions=scores.map(scale),count=120;
  const density=Array.from({length:count+1},(_,i)=>{
    const x=i/count;
    return positions.reduce((sum,v)=>sum+Math.exp(-.5*((x-v)/.035)**2)+Math.exp(-.5*((x+v)/.035)**2),0);
  });
  const peak=Math.max(...density),y=i=>116-density[i]/peak*95;
  const path=density.map((_,i)=>(i?'L':'M')+(8+i/count*584)+' '+y(i)).join(' ');
  const mark=8+584*scale(me.total);
  return <figure className={s.percentile}><figcaption style={{"--marker":mark/6+"%","--marker-x":mark/6+"cqw"}}><strong>{ordinal(rank)} Percentile</strong></figcaption>
    <svg viewBox="0 0 600 125" preserveAspectRatio="none" role="img" aria-label="Distribution of final heights with your flight marked">
      <path d={path+" L592 116 H8 Z"} fill="#254766"/><path d={path} fill="none" stroke="#76b6df" strokeWidth="2"/>
      <path d={`M${mark} 7 V116`} stroke="#fff" strokeWidth="2"/><circle cx={mark} cy="8" r="4" fill="#fff"/>
    </svg><div className={s.axis}>{[0,.5,1].map(x=><span key={x}>{formatKm(typical*Math.expm1(x*extent))} km</span>)}</div></figure>;
});
