import {tapeInk} from "./ascentBackdrop.js";
import {flightMilestones} from "./layers.js";
const compact=new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:1});
// Both canvas layers use this gutter, including the space occupied by tick labels.
export const rulerLeft = width => width-42-8*Math.max(9,Math.min(15,width*.016));
// Choose ticks from each visible slice. A tier projection can change scale
// inside the viewport, so the scale at the ball cannot describe the whole tape.
export function visibleTicks(h,project,kmAtY){
  const ticks=new Map();
  const top=h*.06,bottom=h*.96;
  let high=kmAtY(top);
  for(let slice=1;slice<=8;slice++){
    const low=kmAtY(top+(bottom-top)*slice/8);
    const range=high-low;
    if(range>1e-9){
      const power=10**Math.floor(Math.log10(range));
      const step=Math.max(.001,([1,2,5,10].find(n=>n*power>=range)??10)*power);
      const minor=step/5;
      for(let i=Math.ceil(low/minor);i<=Math.floor(high/minor);i++){
        const value=Number((i*minor).toPrecision(12)),y=project(value);
        if(y>=top && y<=bottom)ticks.set(value,{value,y,major:i%5===0 || ticks.get(value)?.major});
      }
    }
    high=low;
  }
  return [...ticks.values()];
}
export function drawRuler(c,w,h,project,kmAtY,camera){
  const right=w-12;
  c.save();c.font=`600 ${Math.max(9,Math.min(15,w*.016))}px system-ui`;c.textAlign="right";
  const named=flightMilestones.map(([value])=>({value,y:project(value)})).filter(m=>m.y>h*.06&&m.y<h*.96);
  const tick=(value,y,major)=>{
    const ink=tapeInk(camera,y/h);c.fillStyle=ink;c.fillRect(right-(major?22:9),y,major?22:9,1);
    if(major)c.fillText(value<1?Math.round(value*1000)+" m":(value>=10000?compact.format(value):Number(value.toFixed(2)))+" km",right-26,y+4,right-26-rulerLeft(w));
  };
  const labels=[];
  for(const m of named){
    if(labels.some(y=>Math.abs(y-m.y)<16))continue;
    tick(m.value,m.y,true);labels.push(m.y);
  }
  for(const {value,y,major} of visibleTicks(h,project,kmAtY)){
    if(labels.some(other=>Math.abs(other-y)<2))continue;
    const label=major && labels.every(other=>Math.abs(other-y)>=16);
    tick(value,y,label);
    if(label)labels.push(y);
  }
  c.restore();
}

// Fit a crossing caption inside the canvas while keeping its altitude line fixed.
export function placeCaption(width,height,right,baseline,bottom,obstacles,minTop=0){
  const gap=6;
  const xs=[right,...obstacles.map(r=>r.left-gap)].filter(x=>x<=right && x-width>=gap);
  const ys=[baseline,...obstacles.flatMap(r=>[r.top-gap,r.bottom+gap+height]),height+gap,bottom-gap]
    .filter(y=>y<=bottom-gap && y-height>=Math.max(gap,minTop-1e-8))
    .sort((a,b)=>Math.abs(a-baseline)-Math.abs(b-baseline) || a-b);
  let best=null, cost=Infinity;
  for(const y of ys){
    for(const x of xs){
      const box={left:x-width,right:x,top:y-height,bottom:y};
      const distance=(right-x)*(minTop ? .08 : .6)+Math.abs(y-baseline);
      if(distance<cost && obstacles.every(r=>box.right<=r.left-gap || box.left>=r.right+gap ||
        box.bottom<=r.top-gap || box.top>=r.bottom+gap)){
        best=box;
        cost=distance;
      }
    }
  }
  return best;
}
