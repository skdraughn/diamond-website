// Rows are separate drawings. Times below are exposures in seconds.
const rows={bow:0,rings:1,slip:2,pressure:3,fracture:4,ring:5};
const tintedRows=new Map();
let sheet;
export function preloadFlightCels(){
  if(!sheet && typeof Image!=="undefined"){
    sheet=new Image();
    sheet.src="/orbit/flight-effect-cels.webp";
  }
  return sheet;
}
function drawCel(ctx,style,frame,x,y,width,tint){
  const source=preloadFlightCels();
  if(!source?.naturalWidth)return;
  const size=source.naturalWidth/6,row=rows[style];
  if(tint){
    const key=style+tint;
    let strip=tintedRows.get(key);
    if(!strip){
      strip=document.createElement("canvas");
      strip.height=128;strip.width=6*strip.height;
      const brush=strip.getContext("2d");
      brush.drawImage(source,0,row*size,source.naturalWidth,size,0,0,strip.width,strip.height);
      brush.globalCompositeOperation="source-atop";
      brush.fillStyle=tint;
      brush.globalAlpha=row<3?.18:.52;
      brush.fillRect(0,0,strip.width,strip.height);
      tintedRows.set(key,strip);
    }
    ctx.drawImage(strip,frame*strip.height,0,strip.height,strip.height,x,y,width,width);
  }else{
    ctx.drawImage(source,frame*size,row*size,size,size,x,y,width,width);
  }
}
const pressureExposures={
  rings:[0,1,2,3,3,4,5,5],
  slip:[0,1,2,3,4,5,1,0]
};
export function drawPressureCels(ctx,size,mach,air,time,tint,style=mach<.75?"bowLight":mach>=2?"bowBold":"bow"){
  if(air<.02 || mach<.025)return;
  const width=size*1.62;
  ctx.save();
  ctx.globalAlpha*=Math.min(.96,mach)*Math.sqrt(air);
  if(style.startsWith("bow")){
    // The baseball atlas has a 77 px painted radius on a 160 px working cell.
    // Keep the bow on its spherical rim as the seams rotate beneath it.
    const radius=size*77/160;
    const heavy=style==="bowBold", light=style==="bowLight";
    const thickness=size*(heavy?.065:light?.027:.043);
    const lower=radius*.58;
    const film=ctx.createLinearGradient(0,-radius,0,lower);
    film.addColorStop(0,"rgba(244,253,255,.9)");
    film.addColorStop(.58,"rgba(205,236,255,.65)");
    film.addColorStop(1,"rgba(205,236,255,0)");
    ctx.lineCap="round";ctx.strokeStyle=film;ctx.lineWidth=thickness;
    ctx.beginPath();ctx.arc(0,0,radius+thickness*.24,Math.PI*.80,Math.PI*2.20);ctx.stroke();
    const phase=((time*(heavy?2.4:1.7))%1+1)%1;
    ctx.globalAlpha*=.6*(1-phase);
    ctx.lineWidth=thickness*.65;
    for(const direction of [-1,1]){
      const angle=-Math.PI/2+direction*phase*1.85;
      ctx.beginPath();ctx.arc(0,0,radius+thickness*.65,angle-.17,angle+.17);ctx.stroke();
    }
  }else{
    const exposures=pressureExposures[style];
    drawCel(ctx,style,exposures[Math.floor(time*14)%exposures.length],-width/2,-size*.73,width,tint);
  }
  ctx.restore();
}
export const burstDuration=.36;
export function drawBurstCels(ctx,x,y,size,age,tint,style="ring"){
  if(age<0 || age>=burstDuration)return;
  // A one-frame contact and double exposure on the split give the eye a
  // silhouette to follow before the fragments evaporate at the crossing.
  const frame=age<.023?0:age<.062?1:age<.134?2:age<.214?3:age<.284?4:5;
  const width=size*(style==="ring"?2.55:4.4);
  if(style==="ring")y+=size*(.50+.52*age/burstDuration);
  drawCel(ctx,style,frame,x-width/2,y-width/2,width,tint);
}
