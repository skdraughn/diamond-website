import {drawPressureCels,drawBurstCels} from "./flightCels";
import {compactNumber} from "./routeScale";

const speedFormat = new Intl.NumberFormat("en-US");
export function drawSpeed(c,x,y,mph,mobile,callout) {
  c.save();
  c.font = `700 ${mobile ? 12 : 15}px ui-monospace, monospace`;
  c.shadowColor = "#071327";
  c.shadowBlur = 4;
  c.fillStyle = "#fff";
  const value = mph>=1e6 ? compactNumber.format(mph) : speedFormat.format(mph);
  const label=value+" MPH";
  const widthScale=.86;
  c.fillText(label,Math.round(x),Math.round(y),c.measureText(label).width*widthScale);
  if(callout) {
    c.font="italic 750 "+(mobile?11:14)+"px system-ui";
    const textWidth=c.measureText(callout).width*widthScale;
    const width=textWidth+10;
    const left=Math.max(4,Math.min(x,c.canvas.clientWidth-width-4));
    c.fillStyle="#102b42"; c.fillRect(left,y+6,width,22);
    c.fillStyle="#b4efff"; c.fillText(callout,left+5,y+21,textWidth);
  }
  c.restore();
}

// A thin, translucent compression sheath attaches to the nose near Mach 1.
// A detached pressure front travels down the wake once on the crossing.
export function drawCompression(c,size,mach,air,boomAge,time,boomStrength=1,tint) {
  if (air<.02) return;
  c.save();
  drawPressureCels(c,size,mach,air,time,tint);
  if(boomAge>=0 && boomAge<.48){
    const u=boomAge/.48,spread=size*(.42+3.7*u),wake=size*(.1+2.9*u);
    c.globalAlpha=Math.min(1,(1-u)**1.6*Math.sqrt(air)*boomStrength);
    c.lineWidth=1+2.4*(1-u)*boomStrength;
    c.strokeStyle=tint ?? "#c4e6f0"; c.beginPath();
    c.moveTo(-spread,wake+size*.43);
    c.bezierCurveTo(-spread*.43,wake-size*.12,spread*.43,wake-size*.12,spread,wake+size*.43);
    c.stroke();
  }
  c.restore();
}

// The pressure flash stays at the release point as the ball pulls away.
export function drawLaunchBurst(c,x,y,size,age,tint){
  const u=age/.32;
  if(u<0 || u>=1)return;
  c.save();c.translate(x,y);c.globalAlpha=(1-u)**1.3;
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6+.09*Math.sin(i*7), inner=size*(.28+1.2*u);
    const outer=inner+size*(.24+.45*(i%3===0))*(1-u);
    c.fillStyle=tint ? (i%4===0?"#fff":tint) : (i%3===0?"#ffde83":"#f1fbff");
    c.beginPath();c.moveTo(Math.cos(a-.09)*inner,Math.sin(a-.09)*inner);
    c.lineTo(Math.cos(a)*outer,Math.sin(a)*outer);
    c.lineTo(Math.cos(a+.09)*inner,Math.sin(a+.09)*inner);c.fill();
  }
  c.restore();
}

export const drawBreakthrough=drawBurstCels;
