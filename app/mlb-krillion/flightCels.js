// Rows are separate drawings. Times below are exposures in seconds.
const rows={bow:0,rings:1,slip:2,pressure:3,fracture:4,ring:5};
const tintedRows=new Map();
let sheet,bowStream;
export function preloadFlightCels(){
  if(!sheet && typeof Image!=="undefined"){
    sheet=new Image();
    sheet.src="/orbit/flight-effect-cels.webp";
    bowStream=new Image();bowStream.src="/orbit/bow-stream.webp";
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
    preloadFlightCels();
    if(bowStream?.naturalWidth){
      // Painted air travels along the football contour. Only the texture moves;
      // the split at the nose and the silhouette stay registered every frame.
      const index=Math.floor(time*48)%32,cell=bowStream.naturalWidth/8;
      const heavy=style==="bowBold",light=style==="bowLight";
      const strength=heavy?1.7:light?.58:1;
      const flowSpeed=heavy?1.78:light?.85:1.17;
      const height=size*1.24,width=height;
      ctx.save();
      // One continuous leading edge, drawn partly onto the leather. The sprite
      // is 72 × 120 with its origin at the centre of the ball.
      ctx.scale(size/120,size/120);
      ctx.beginPath();
      ctx.moveTo(-23,36);
      ctx.bezierCurveTo(-45,-1,-30,-39,-6,-55);
      ctx.quadraticCurveTo(0,-60,6,-55);
      ctx.bezierCurveTo(30,-39,45,-1,23,36);
      const film=ctx.createLinearGradient(0,-60,0,36);
      film.addColorStop(0,"rgba(237,252,255,.84)");
      film.addColorStop(.67,"rgba(213,240,251,.55)");
      film.addColorStop(1,"rgba(213,240,251,0)");
      ctx.globalAlpha*=Math.min(1,.49*strength);
      ctx.strokeStyle=film;ctx.lineWidth=heavy?9:light?3.8:5.7;ctx.lineCap="round";ctx.stroke();
      // A soft highlight travels down both sides of the fixed, joined bow.
      const current=ctx.createLinearGradient(0,-60,0,36);
      for(let j=0;j<=24;j++){
        const depth=j/24;
        const wave=(.5+.5*Math.cos(2*Math.PI*(depth*(heavy?1.65:1.18)-time*flowSpeed)))**3;
        current.addColorStop(depth,"rgba(236,251,255,"+(.96*wave*(1-depth)**.39)+")");
      }
      ctx.strokeStyle=current;ctx.lineWidth=heavy?6.3:light?2.8:4.25;ctx.stroke();ctx.restore();
      ctx.globalAlpha*=Math.min(.75,.21*strength);
      ctx.drawImage(bowStream,(index%8)*cell,(index>>3)*cell,cell,cell,
        -width/2,-size*.59,width,height);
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
