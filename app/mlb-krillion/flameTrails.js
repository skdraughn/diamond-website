import {trailStudies} from "./trailStudies.js";
export const trailOptions = [
  {id:"comet",name:"Comet brush",colors:["#ae3527","#ff6632","#ffc252","#fff3ba"],length:2.3,width:.22,curl:.12,teeth:5},
  {id:"needle",name:"Torch needle",colors:["#784573","#f97138","#ffd45e","#fff8cd"],length:3.1,width:.14,curl:.035,teeth:2},
  {id:"flare",name:"Solar flare",colors:["#b82842","#ff5832","#ffa131","#fff495"],length:1.8,width:.3,curl:.21,teeth:8},
  {id:"ribbon",name:"Ember ribbon",colors:["#b53844","#fc673d","#ffae45","#fff1a4"],length:3,width:.19,curl:.29,teeth:3},
  {id:"plasma",name:"Blue afterburner",colors:["#4a52c4","#3888ee","#60def7","#ecffff"],length:2.55,width:.21,curl:.045,teeth:4},
  {id:"woodcut",name:"Ink streak",colors:["#43262e","#dc4926","#ff9637","#ffe7a6"],length:2.6,width:.24,curl:.09,teeth:10},
  ...trailStudies,
];
export const defaultTrail=trailOptions.find(option=>option.id==="cinders");
export const trailKey="grillion-trail-preview-v2";
const burningTiers=["Starter","Pro Bowler","All-Pro","MVP","Hall of Famer"];
export function jetLength(tier,age=Infinity,previous){
  const rank=burningTiers.indexOf(tier);
  if(rank<0)return 0;
  const settled=.55*1.2**rank;
  if(age>=.48)return settled;
  const from=previous ?? (rank===0?0:settled/1.2);
  const peak=Math.max(settled*1.75,from);
  const rising=age<.085;
  const t=rising?age/.085:(age-.085)/.395;
  const ease=t*t*(3-2*t);
  return rising?from+(peak-from)*ease:peak+(settled-peak)*ease;
}
export function drawTrail(c,size,time,heat,style,tint,lengthScale=1) {
  if (heat<=0 || lengthScale<=0) return;
  const {colors,length,width,curl,teeth,id}=style;
  c.save();
  c.translate(0,size*.38);
  c.scale(size*Math.sqrt(heat),size*heat*lengthScale);
  c.globalAlpha*=Math.min(1,heat*2);
  if(style.paint){style.paint(c,time,tint);c.restore();return;}
  for(let layer=0;layer<4;layer++){
    const extent=1-layer*.18;
    c.beginPath();
    for(const side of [-1,1]){
      for(let j=0;j<=32;j++){
        const u=(side<0?j:32-j)/32, v=u*extent;
        const flow=v*teeth-time*2.2;
        const tooth=1-Math.abs(2*(flow-Math.floor(flow))-1);
        const edge=id==="woodcut"?Math.floor(tooth*3)/3:tooth;
        const axis=curl*v*v*(Math.sin(v*9-time*10)+.3*Math.sin(v*18-time*13));
        const half=width*(1-layer*.15)*Math.pow(1-u,.72)*(.85+.35*edge);
        const x=axis+side*half, y=length*v*(1+.06*Math.sin(time*11));
        if(!j&&side===-1)c.moveTo(x,y);else c.lineTo(x,y);
      }
    }
    c.closePath();c.fillStyle=colors[layer];c.fill();
  }
  if(id==="plasma" || id==="woodcut"){
    c.fillStyle=id==="plasma"?"#fff9":"#52232c";
    for(let j=1;j<=4;j++){
      const v=((time*.9+j/4)%1);
      const x=curl*v*v*Math.sin(v*9-time*10),r=(1-v)*width*.5;
      c.beginPath();c.moveTo(x-r,length*v);c.lineTo(x,length*v-.08);
      c.lineTo(x+r,length*v);c.lineTo(x,length*v+.11);c.fill();
    }
  }
  c.restore();
}
