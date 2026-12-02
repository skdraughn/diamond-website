// Cache stellar cores and their luminous falloff. Faint stars get almost no halo.
const hash=n=>{const value=Math.sin(n*12.9898+19.31)*43758.5453;return value-Math.floor(value);};
const brushes=[];
function starBrush(index){
  if(brushes[index])return brushes[index];
  const tile=document.createElement("canvas");tile.width=tile.height=48;
  const c=tile.getContext("2d"),color=["172,202,255","234,240,255","255,215,174"][index];
  const glow=c.createRadialGradient(24,24,0,24,24,24);
  for(const [stop,alpha] of [[0,1],[.10,1],[.18,.73],[.29,.28],[.54,.075],[1,0]]){
    glow.addColorStop(stop,`rgba(${color},${alpha})`);
  }
  c.fillStyle=glow;c.fillRect(0,0,48,48);
  c.fillStyle="#fff";c.beginPath();c.arc(24,24,2,0,2*Math.PI);c.fill();
  return brushes[index]=tile;
}
// Only two rows per depth are visible. Their stars move, but their seeds never change.
const starRows=Array.from({length:3},()=>[]);
function starsInRow(layer,row){
  const rows=starRows[layer],slot=row&1;
  if(rows[slot]?.row!==row){
    const stars=Array.from({length:50},(_,i)=>{
      const seed=row*149+i+layer*517;
      return {seed,offset:hash(seed+123),lum:hash(seed+613)**4,phase:hash(seed+753),xFraction:hash(seed+339)};
    });
    rows[slot]={row,stars};
  }
  return rows[slot].stars;
}
export function drawStars(ctx,w,h,travel,time,strength){
  if(strength<=0)return;
  const drift=travel*.038;
  ctx.save();
  for(let layer=0;layer<3;layer++){
    const depthTravel=drift*(1+layer*3)+time*(.002+layer*.0035);
    for(let row=Math.floor(depthTravel)-1;row<=Math.floor(depthTravel);row++){
    for(const {seed,offset,lum,phase,xFraction} of starsInRow(layer,row)){
      const y=(depthTravel-row-offset)*h;
      if(y<0||y>h)continue;
      const x=xFraction*w;
      const shimmer=.5*Math.sin(time*(.61+phase)+seed)+.5*Math.sin(time*.37+phase*70);
      const glints=lum>.88;
      const pulse=glints ? ((1+Math.sin(time*(1.7+phase*.8)+seed))*.5)**4 : 0;
      const diameter=(3+12*lum+8*pulse)*Math.max(.82,Math.min(1.4,w/1200));
      ctx.globalAlpha=strength*(.40+.59*lum)*(glints ? .43+.57*pulse : 1-.08*(1-shimmer));
      ctx.drawImage(starBrush(phase<.20?0:phase>.85?2:1),x-diameter/2,y-diameter/2,diameter,diameter);
      if(glints){
        // Occasional fine glints confined to the brightest point sources.
        const ray=diameter*(.15+.39*pulse);
        ctx.fillStyle="#dcecff";ctx.globalAlpha*=.65;
        ctx.beginPath();ctx.moveTo(x,y-ray);ctx.lineTo(x+.42,y-.42);ctx.lineTo(x+ray,y);
        ctx.lineTo(x+.42,y+.42);ctx.lineTo(x,y+ray);ctx.lineTo(x-.42,y+.42);
        ctx.lineTo(x-ray,y);ctx.lineTo(x-.42,y-.42);ctx.closePath();ctx.fill();
      }
    }
  }
  }
  ctx.restore();
}

// Move the complete translucent painting so fractional strip edges never
// introduce seams across the red glow.
export function drawAuroralFolds(ctx,image,x,y,width,height,time,curtain){
  ctx.save();
  ctx.globalCompositeOperation="screen";
  ctx.globalAlpha=curtain.opacity;
  ctx.translate(x+width*.5,y+height*.5);
  ctx.rotate(.012*Math.sin(time*.25));
  ctx.drawImage(image,-width*.5,-height*.5+height*.018*Math.sin(time*.34),width,height);
  ctx.restore();
}

// Original panoramic northern lights. Paint the layered rays once and move
// the panorama gently while the camera crosses its altitude band.
let northernLights, paintedRays=0;
const rayCount=1800;
function paintRays(count){
  if(!northernLights){
    northernLights=document.createElement("canvas");
    northernLights.width=1200;northernLights.height=720;
  }
  const tile=northernLights,g=tile.getContext("2d");
  const end=Math.min(paintedRays+count,rayCount);
  for(;paintedRays<end;paintedRays++){
    const layer=Math.floor(paintedRays/600),x=(paintedRays%600)*2;
    const u=x/tile.width,phase=layer*.58;
    const fold=Math.sin(u*5.8+phase)+.38*Math.sin(u*10.4-phase);
    const hem=390+fold*115+layer*42;
    const height=240+70*Math.cos(u*8+phase);
    const glow=g.createLinearGradient(0,hem-height,0,hem+52);
    glow.addColorStop(0,"rgba(139,86,225,0)");
    glow.addColorStop(.23,"rgba(143,97,215,.12)");
    glow.addColorStop(.53,"rgba(53,167,186,.26)");
    glow.addColorStop(.83,"rgba(53,224,165,.48)");
    glow.addColorStop(.93,"rgba(129,255,189,.59)");
    glow.addColorStop(1,"rgba(90,232,179,0)");
    g.fillStyle=glow;
    g.globalAlpha=.66+.25*Math.sin(u*73+phase)**2+.09*Math.cos(u*255+phase);
    g.fillRect(x,hem-height,2,height+52);
  }
}

// Paint small batches before the first aurora crossing. A direct resume into
// the aurora finishes any outstanding rays before drawing its first frame.
export function warmNorthernLights(){
  let handle;
  const schedule=window.requestIdleCallback?.bind(window) ?? (fn=>setTimeout(fn,32));
  const cancel=window.cancelIdleCallback?.bind(window) ?? clearTimeout;
  function next(){
    if(paintedRays>=rayCount)return;
    handle=schedule(()=>{
      paintRays(40);
      next();
    });
  }
  next();
  return ()=>{if(handle!==undefined)cancel(handle);};
}
export function drawNorthernLights(c,w,h,progress,time){
  if(progress<=0 || progress>=1)return;
  if(paintedRays<rayCount)paintRays(rayCount);
  c.save();
  c.globalAlpha=Math.min(1,progress*9,(1-progress)*8);
  c.drawImage(northernLights,w*(-.16+.015*Math.sin(time*.19)),h*(-.62+progress*.75+.017*Math.sin(time*.26)),w*1.32,h*1.75);
  c.restore();
}
