import scenerySizes from "./scenerySizes.js";
import {drawStars,drawAuroralFolds,drawNorthernLights} from "./upperSky.js";
// Heights are measured in screens so a phone and a laptop travel the same route.
const bands = [
  { top:12, screens:16 },
  { top:50, screens:18 },
  { top:85, screens:15 },
  { top:100, screens:12 },
  { top:160, screens:14 },
  { top:400, screens:16 },
  { top:700, screens:12 }, { top:2000, screens:5 }, { top:10000, screens:7 },
  { top:35786, screens:6 }, { top:36000, screens:1 }, { top:384400, screens:7 }, { top:406771, screens:2 }, { top:1.5e6, screens:3 }, { top:150e6, screens:5 },
  { top:1.65e9, screens:5 }, { top:4.8e9, screens:4 }, { top:18.5e9, screens:4 },
  { top:300e9, screens:4 }, { top:15e12, screens:6 },
];

export function sceneryOffset(km) {
  let bottom = 0, distance = 0;
  for (const band of bands) {
    const part = (km-bottom)/(band.top-bottom);
    distance += band.screens * Math.max(0,Math.min(1,part));
    if (km <= band.top) break;
    bottom = band.top;
  }
  return distance;
}

export function kmAtSceneryOffset(screens){
  let base=0;
  for(const band of bands){
    if(screens<=band.screens){
      const fraction=Math.max(0,screens/band.screens);
      return base+(band.top-base)*fraction;
    }
    screens-=band.screens;base=band.top;
  }
  return base;
}

// Ground-level pixels are calibrated to the quarterback. At ten meters the
// camera enters the atmospheric map, whose slope is constant within each band.
export function fieldProjection(fieldSpan, handKm) {
  const fieldTop = .01;
  const fieldEdge = (fieldTop - handKm) / fieldSpan;
  const shift = fieldEdge - 1 - sceneryOffset(fieldTop);
  return {
    project: offset => offset + shift,
    invert: position => position - shift,
    height: km => km <= fieldTop ? (km - handKm) / fieldSpan : 1 + shift + sceneryOffset(km),
    altitude: y => y <= fieldEdge ? Math.max(0, y * fieldSpan + handKm) : kmAtSceneryOffset(y - 1 - shift),
  };
}

const landmarks = [
  // km, art, horizontal position, width as a fraction of the screen, opacity
  [.32,"ember-balloon",.65,.074,.98], [.72,"teal-balloon",.85,.048,.91],
  [4.35,"pocket-prop",.21,.15,.97], [6.02,"regional-turboprop",.56,.18,.96],
  [10,"ink-airliner",.42,.22,1],
  [520,"survey-ink",.29,.13,.98], [20200,"navigation-ink",.87,.14,1],
  [26,"weather-balloon",.68,.092,1],
  [689,"saucer-ink",.20,.075,.85],[698,"saucer-ink",.78,.13,1],
  [700,"gridiron-mark",.94,.060,1],
  [400,"station-ink",.42,.18,1],
  [610,"satellite",.83,.10,1],
  [4.8e9,"flyby-kuiper",.52,.88,1],[18.5e9,"ascent-stars",.54,.86,1],
  [300e9,"flyby-oort",.52,.90,1],[15e12,"flyby-galaxy",.51,.91,1],
].map(([km,art,x,width,opacity])=>({at:.55+sceneryOffset(km),art,x,width,opacity}));
// Altitudes stage representative encounters, not live satellite positions.
const orbitPasses = [
  // km, sprite, entry bearing, apparent width, horizontal drift, tumble (rad/s)
  [325,"leo-cube",.26,.078,.025,0],
  [437,"leo-fragment",.19,.021,.026,-.51],
  [483,"leo-telescope",.68,.17,-.020,0],
  [695,"leo-imager",.35,.13,.017,0],
  [546,"meteoroid",.91,.014,-.088,.57],
  [660,"leo-fragment",.80,.043,-.032,.36],
  [365,"leo-stage",.25,.10,.021,-.10],
  [570,"leo-relay",.77,.12,-.018,0],
].map(([km,art,x,width,drift,tumble])=>({offset:sceneryOffset(km),art,x,width,drift,tumble}));

// One illustrated flight through broken summer weather. Each painting has a
// single world position. Distant formations cross the view more slowly and
// leave room for near cloud edges to pass in front of them.
const cloudPass=[
  // center altitude (km), painting, x, width, depth, opacity, bank angle
  [.48,"low-2-ink",.77,.23,.69,.70,-2],
  [1.64,"low-1-ink",.84,.19,.64,.67,-1],
  [2.05,"deck-top-ink",.26,1.06,.98,.95,-3],
  [2.86,"alto-rolls-ink",.85,.81,.77,.84,9],
  [3.60,"alto-cells-ink",.30,.97,.95,.93,5],
  [5.24,"alto-deck-ink",1.03,1.14,.83,.85,-9],
  [6.72,"cirrus-tufts-ink",.18,.58,.74,.84,4],
  [8.04,"cirrus-hooks-ink",.69,.77,.90,.94,7],
  [9.52,"ice-veil-ink",.09,1.18,.81,.65,5],
  [11.20,"cirrus-sheet-ink",.78,1.03,.91,.78,3],
  // One nearby ripple in front of the distant mesospheric ice sheet.
  [82.12,"noctilucent-ripples-ink",.79,.69,.94,.50,-5],
].map(([km,art,x,width,depth,opacity,angle])=>({
  offset:sceneryOffset(km),art,x,width,depth,opacity,angle:angle*Math.PI/180
})).sort((a,b)=>a.depth-b.depth);

// Distant bodies enter and leave through the same camera projection as aircraft.
const flybys=[
  [406771,"capsule",.33,.036],[450e6,"asteroid",.23,.042],[530e6,"asteroid",.77,.025],[150e6,"sun",.41,.095],[1.65e9,"saturn",.75,.055]
].map(([km,body,x,r])=>({at:.55+sceneryOffset(km),body,x,r}));

function drawSpaceBody(c,x,y,radius,body,rotation=0){
  c.save();c.translate(x,y);c.rotate(rotation);
  if(body==="capsule" || body==="asteroid"){
    c.scale(radius,radius);
    const outline=body==="capsule"?[[-.92,.45],[-.45,-.61],[-.29,-.83],[.24,-.83],[.92,.42],[.74,.6],[-.74,.6]]:
      [[-.96,-.2],[-.56,-.67],[.08,-.84],[.66,-.44],[1,.07],[.58,.53],[.11,.7],[-.56,.52]];
    c.fillStyle=body==="capsule"?"#c6d4db":"#95847c";c.strokeStyle="#26303b";c.lineWidth=.055;
    c.beginPath();for(const [px,py] of outline)c.lineTo(px,py);c.closePath();c.fill();c.stroke();
    if(body==="capsule"){
      c.fillStyle="#203b50";c.fillRect(-.40,-.39,.25,.23);c.fillRect(.05,-.39,.25,.23);
      c.fillStyle="#756355";c.fillRect(-.76,.39,1.52,.17);
    }else{
      c.fillStyle="#665d59";c.beginPath();c.moveTo(-.94,-.2);c.lineTo(-.15,.15);c.lineTo(.65,-.42);
      c.lineTo(.98,.07);c.lineTo(.55,.51);c.lineTo(.1,.68);c.lineTo(-.55,.50);c.fill();
    }
    c.restore();return;
  }
  if(body==="saturn"){
    c.rotate(-.28);c.strokeStyle="#ab9471";c.lineWidth=radius*.18;
    c.beginPath();c.ellipse(0,0,radius*1.9,radius*.39,0,0,Math.PI*2);c.stroke();
  }
  const face=c.createRadialGradient(-radius*.6,-radius*.45,0,0,0,radius*1.1);
  const colors=body==="sun"?["#fff3b6","#ffc157","#ed7839"]:["#f3d4a1","#ba9b76","#59493f"];
  colors.forEach((color,i)=>face.addColorStop(i/2,color));
  c.fillStyle=face;c.beginPath();c.arc(0,0,radius,0,Math.PI*2);c.fill();
  c.restore();
}
// Look past a distant folded curtain at its lower hem, then through its
// diffuse red upper reaches. Both layers stay anchored on the route.
const auroralCurtains=[
  {km:232,x:.76,depth:.095,width:1.62,opacity:.42,art:"auroral-red"},
];
const greenBottom=sceneryOffset(96),greenTop=sceneryOffset(215);
// Air molecules light the path behind an incoming meteoroid. Each lane has
// its own direction and cadence; the head travels with the luminous trail.
const meteorLanes=[
  {km:78.5,phase:1.7,period:9.8,left:false,center:.69},
  {km:94,phase:4.2,period:13.4,left:true,center:.31},
].map(lane=>({...lane,at:.55+sceneryOffset(lane.km)}));
function drawMeteor(c,w,h,y,time,lane){
  const age=(time+lane.phase)%lane.period;
  const u=age/1.12;
  if(u>=1)return;
  const dx=w*.32*(lane.left?-1:1),dy=h*.48;
  const x=w*lane.center+(u-.5)*dx,headY=y+(u-.5)*dy;
  const tail=Math.min(.29,u),tx=x-tail*dx,ty=headY-tail*dy;
  if(tail<=0)return;
  c.save();
  c.globalAlpha=Math.min(1,u*8,(1-u)*6);
  const streak=c.createLinearGradient(tx,ty,x,headY);
  streak.addColorStop(0,"#ff9b4100");streak.addColorStop(.74,"#ffb462aa");streak.addColorStop(1,"#fff1cf");
  c.strokeStyle=streak;c.lineWidth=Math.max(1.5,w*.0018);
  c.beginPath();c.moveTo(tx,ty);c.lineTo(x,headY);c.stroke();
  c.fillStyle="#fff3d6";c.beginPath();c.arc(x,headY,c.lineWidth*.9,0,2*Math.PI);c.fill();
  c.restore();
}

// Broad, optically thin aerosol layer. Model scattering toward one side
// of the view; its soft edges are fixed to the layer in world space.
function drawAerosol(c,w,h,camera,project){
  const bottom=(camera-.55-project(sceneryOffset(15)))*h;
  const top=(camera-.55-project(sceneryOffset(25)))*h;
  if(bottom<0 || top>h || bottom<=top)return;
  c.save();
  c.translate(.17*w,(bottom+top)/2);
  c.scale(w*.98,(bottom-top)/2);
  const glow=c.createRadialGradient(0,0,0,0,0,1);
  glow.addColorStop(0,"rgba(246,200,169,.16)");
  glow.addColorStop(.55,"rgba(225,193,183,.07)");
  glow.addColorStop(1,"rgba(225,193,183,0)");
  c.fillStyle=glow;c.fillRect(-1,-1,2,2);c.restore();
}

// Advect painted vapor along the aircraft's wake. The oldest wisps spread
// apart and lose contrast, leaving clear sky at the far end.
function drawAircraftWake(ctx,load,x,y,width,direction,slope,time,lanes){
  const vapor=load("exhaust-wisp-3");
  if(!vapor.naturalWidth)return;
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(direction,1);
  ctx.rotate(Math.atan(slope));
  for(let lane=0;lane<lanes;lane++){
    for(let i=0;i<12;i++){
      const t=(i+(time*3+lane*.42)%1)/12;
      const span=width*(.20+t*.28);
      ctx.globalAlpha=.64*(1-t)*Math.min(1,t*22);
      ctx.drawImage(vapor,t*width*1.22,-span*.035+lane*width*.035,span,span*(.06+t*.09));
    }
  }
  ctx.restore();
}

// Older exhaust has spread downwind. Gaps between the knots are clear sky.
const exhaustKnots = [
  // altitude, crosswind position, width, tilt, artwork, opacity
  [31, .21, .19, -.23, 3, .35],
  [35, .35, .12, -.56, 2, .44],
  [37, .40, .08, -.80, 3, .33],
  [43, .44, .15, -1.02, 1, .55],
  [46, .47, .09, -1.18, 3, .37],
  [51, .53, .12, -.74, 2, .57],
  [57, .62, .10, -1.03, 0, .67],
  [59, .64, .07, -1.17, 1, .53],
  [63, .66, .065, -1.33, 0, .63],
];

function drawExhaustWisp(ctx,load,art,x,y,span,angle,opacity){
  const img=load("exhaust-wisp-"+art);
  if(!img.naturalWidth)return;
  const height=span*img.naturalHeight/img.naturalWidth;
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(angle);
  ctx.globalAlpha=opacity;
  ctx.drawImage(img,-span/2,-height/2,span,height);
  ctx.restore();
}

function plumeDrift(time,km){
  const gust=time*.32+km*.27;
  return Math.sin(gust)*.012+Math.sin(gust*.57+km)*.005;
}

function drawLaunchTrail(ctx,w,h,worldY,time,load,launch){
  for(const [km,bearing,span,angle,art,opacity] of exhaustKnots){
    const y=worldY(km),width=Math.min(w,h*1.9)*span;
    if(y < -width || y > h+width)continue;
    const gust=time*.32+km*.27;
    drawExhaustWisp(ctx,load,art,w*(bearing+plumeDrift(time,km)),y+h*.005*Math.cos(gust),
      width,angle+.05*Math.sin(gust*.7),opacity);
  }
  // Start the pass as the newest exhaust knot enters the view. Position the
  // nozzle on the knot, then leave exhaust at earlier points on that path.
  const headY=worldY(63);
  if(launch.finished)return;
  if(launch.start===null && (headY<h*.46 || headY>h))return;
  const rocket=load("sounding-rocket");
  if(!rocket.naturalWidth)return;
  launch.start??=time;
  const age=Math.max(0,time-launch.start);
  const vx=w*.12,vy=-h*.055;
  const angle=Math.atan2(vx,-vy);
  const height=Math.min(h*.17,w*.19),width=height*rocket.naturalWidth/rocket.naturalHeight;
  const originX=w*(.66+plumeDrift(launch.start,63));
  const x=originX+vx*age,y=headY+vy*age;
  // Each puff stays at the point where it was emitted. It expands and
  // catches the crosswind there while the rocket climbs away from it.
  const interval=.14, lifetime=7;
  const exitAge=(w+height-originX)/vx;
  if(age>exitAge+lifetime){launch.finished=true;return;}
  const first=Math.max(0,Math.ceil((age-lifetime)/interval));
  const last=Math.floor(Math.min(age,exitAge)/interval);
  for(let i=first;i<=last;i++){
    const emitted=i*interval,elapsed=age-emitted;
    const spread=1-Math.exp(-elapsed*.72);
    const span=height*(.15+spread*(.44+.12*Math.sin(i*1.7)));
    const drift=w*spread*(.011*Math.sin(time*.32+emitted)+.005*Math.cos(emitted*2));
    const puffY=headY+vy*emitted+height*.05;
    if(puffY < -span || puffY > h+span)continue;
    drawExhaustWisp(ctx,load,i%4,originX+vx*emitted+drift,puffY,span,
      angle-Math.PI/2+spread*.53*Math.sin(i*.74),.78*(1-elapsed/lifetime));
  }
  if(age>exitAge || y < -height || y > h+height)return;
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(angle);
  ctx.drawImage(rocket,-width/2,-height,width,height);
  ctx.restore();
}

// Positions use the same vertical scale as the camera. The gradient and
// every landmark scroll together, including across the layer boundaries.
const atmosphereColors = [
  [0,"#a3d7f4"], [1,"#a1d2ec"], [6,"#79b0d3"], [12,"#5693bf"],
  [20,"#38649b"], [32,"#233e70"], [50,"#182846"], [75,"#111d35"], [85,"#112342"],
  [100,"#0d1834"], [160,"#0a122a"], [400,"#080e21"], [800,"#080b19"],
].map(([km,color])=>[sceneryOffset(km),color]);

// One continuous distant painting scrolls behind the independently placed flybys.
const cloudscapeTop = sceneryOffset(16);
const iceBottom=sceneryOffset(80), iceTop=sceneryOffset(85);
export const atmosphereEnd = sceneryOffset(800);
export function createAtmosphereTrack(project=x=>x,unproject=x=>x,projectionKey=()=>project) {
  let planeEntry=null,researchEntry=null;
  const aircraftEntries=new Map();
  const orbitEntries=new Map();
  const launch={start:null,finished:false};
  const art = new Map();
  let imageRevision=0;
  let pixelScale=1;
  const lastReady=new Map();
  function load(name,displayWidth) {
    const sizes=scenerySizes[name]?.sizes;
    const pixels=displayWidth*pixelScale;
    const size=sizes && displayWidth ? sizes.find(width=>width>=pixels) : null;
    const key=size ? name+"-"+size : name;
    if (!art.has(key)) {
      const img = new Image();
      if(name==="distant-cloudscape") img.onload=()=>{imageRevision++;};
      if(size)img.onerror=()=>{img.onerror=null;img.src="/orbit/"+name+".webp";};
      img.src = size ? "/orbit/sizes/"+key+".webp" : name==="gridiron-mark" ? "/gridiron-icon.png" : "/orbit/" + name + ".webp";
      art.set(key,img);
    }
    const img=art.get(key);
    if(!sizes)return img;
    if(img.naturalWidth){
      lastReady.set(name,img);
      return img;
    }
    const ready=lastReady.get(name);
    return ready && ready.naturalWidth>=Math.min(pixels,scenerySizes[name].width) ? ready : img;
  }

  function cloudWidth(cloud,w,h){
    const original=scenerySizes[cloud.art];
    return original ? Math.min(w*cloud.width,h*.95*original.width/original.height,original.width) : undefined;
  }
  function landmarkSprite(item,w){
    const spinning=item.art==="pocket-prop";
    return [spinning ? "pocket-prop-spin" : item.art,w*item.width*(spinning ? 8 : 1)];
  }
  function warmOpening(w,h){
    const limit=sceneryOffset(10);
    const queue=[
      ...cloudPass.filter(cloud=>cloud.offset<=limit).map(cloud=>({at:cloud.offset,args:[cloud.art,cloudWidth(cloud,w,h)]})),
      ...landmarks.filter(item=>item.at-.55<=limit).map(item=>({at:item.at-.55,args:landmarkSprite(item,w)})),
    ].sort((a,b)=>a.at-b.at);
    let cancelled=false,handle;
    const idle=window.requestIdleCallback?.bind(window) ?? (fn=>setTimeout(fn,80));
    const cancel=window.cancelIdleCallback?.bind(window) ?? clearTimeout;
    function schedule(){
      if(cancelled || !queue.length)return;
      handle=idle(()=>{
        if(cancelled)return;
        Promise.allSettled(queue.splice(0,2).map(({args})=>load(...args).decode())).then(schedule);
      });
    }
    schedule();
    return ()=>{cancelled=true;cancel(handle);};
  }

  const plate=document.createElement("canvas");
  const background=plate.getContext("2d");
  let lastCamera,lastWidth,lastHeight,lastProjection,paintedRevision,plateReady=false;
  function paintSky(ctx,w,h,camera,skyTravel){
    const sky=ctx.createLinearGradient(0,(camera+1)*h,0,(camera-project(atmosphereEnd))*h);
    for (const [at,color] of atmosphereColors) sky.addColorStop((project(at)+1)/(project(atmosphereEnd)+1),color);
    ctx.fillStyle=sky;
    ctx.fillRect(0,0,w,h);

    // A side-looking camera sees a longer sunlit air column toward the
    // horizon than toward the zenith. Let that contrast disappear in space.
    const thinning=Math.max(0,1-camera/(1+project(sceneryOffset(78))));
    if(thinning>0){
      const directional=ctx.createLinearGradient(w*.24,h,w*.65,-h*.14);
      directional.addColorStop(0,`rgba(238,212,192,${.29*thinning})`);
      directional.addColorStop(.49,"rgba(148,179,211,0)");
      directional.addColorStop(1,`rgba(14,37,86,${.27*thinning})`);
      ctx.fillStyle=directional;ctx.fillRect(0,0,w,h);
    }
    if(skyTravel<1){
      const painting=load("distant-cloudscape");
      if(painting.naturalWidth){
        const aspect=painting.naturalWidth/painting.naturalHeight;
        const width=Math.max(w,h*2.6*aspect);
        const height=width/aspect;
        const y=h-(1-skyTravel)*(height-h*.12);
        ctx.save();
        ctx.globalAlpha=.34;
        ctx.drawImage(painting,(w-width)/2,y,width,height);
        ctx.restore();
      }
    }
  }
  function draw(ctx,w,h,camera,time=0,releaseHeight=.65){
    // The field preview expands to the browser width on Start. Choose its play
    // resolution on the first request so the throw can reuse the same image.
    pixelScale=Math.max(1,ctx.canvas.width/w)*Math.max(1,window.innerWidth/w);
    const physicalOffset=unproject(Math.max(0,camera-1));
    const skyTravel=physicalOffset/cloudscapeTop;

    const still=camera===lastCamera && w===lastWidth && h===lastHeight &&
      projectionKey()===lastProjection && imageRevision===paintedRevision;
    if(still && background){
      if(!plateReady || plate.width!==ctx.canvas.width || plate.height!==ctx.canvas.height){
        if(plate.width!==ctx.canvas.width)plate.width=ctx.canvas.width;
        if(plate.height!==ctx.canvas.height)plate.height=ctx.canvas.height;
        background.setTransform(ctx.getTransform());
        background.imageSmoothingQuality=ctx.imageSmoothingQuality;
        paintSky(background,w,h,camera,skyTravel);
        plateReady=true;
      }
      // Composite on the original canvas so aurora screen-blending stays identical.
      ctx.save();ctx.resetTransform();ctx.drawImage(plate,0,0);ctx.restore();
    }else{
      paintSky(ctx,w,h,camera,skyTravel);
      plateReady=false;
    }
    lastCamera=camera;lastWidth=w;lastHeight=h;
    lastProjection=projectionKey();paintedRevision=imageRevision;
    drawStars(ctx,w,h,camera,time,Math.max(0,Math.min(1,(camera-project(sceneryOffset(75)))/12)));
    const iceTravel=(physicalOffset-iceBottom)/(iceTop-iceBottom);
    if(iceTravel>=0 && iceTravel<=1){
      const ice=load("distant-night-ice");
      if(ice.naturalWidth){
        const width=Math.max(w*1.12,h*1.65);
        const height=width*ice.naturalHeight/ice.naturalWidth;
        const y=-height+iceTravel*(h+height);
        ctx.save();
        ctx.globalAlpha=.36;
        ctx.drawImage(ice,(w-width)/2,y,width,height);
        ctx.restore();
      }
    }
    const lower=project(greenBottom),upper=project(greenTop);
    if(upper>lower)drawNorthernLights(ctx,w,h,(camera-lower)/(upper-lower),time);
    for(const curtain of auroralCurtains){
      const y=(releaseHeight+(camera-1-project(sceneryOffset(curtain.km)))*curtain.depth)*h;
      if(y < -h || y > 2*h)continue;
      const img=load(curtain.art);
      if(!img.naturalWidth)continue;
      const width=Math.max(w*curtain.width,h*1.8);
      const height=width*img.naturalHeight/img.naturalWidth;
      drawAuroralFolds(ctx,img,w*curtain.x-width/2,y-height/2,width,height,time,curtain);
    }
    const moonY=(releaseHeight+camera-1-project(sceneryOffset(384400)))*h;
    const radius=Math.min(w*.135,h*.19);
    if(moonY>-radius && moonY<h+radius){
      const moon=load("lunar-flyby");
      if(moon.naturalWidth)ctx.drawImage(moon,w*.42-radius,moonY-radius,radius*2,radius*2);
    }
    for(const pass of orbitPasses){
      const y=h*(releaseHeight+.76*(camera-1-project(pass.offset)));
      const width=Math.min(w,h*1.85)*pass.width;
      if(y < -width || y > h+width){orbitEntries.delete(pass);continue;}

      if(!orbitEntries.has(pass))orbitEntries.set(pass,time);
      const age=time-orbitEntries.get(pass);
      const x=w*(pass.x+age*pass.drift);
      if(x < -width || x > w+width)continue;
      if(pass.art==="meteoroid"){
        drawSpaceBody(ctx,x,y,width/2,"asteroid",age*pass.tumble);
        continue;
      }
      const img=load(pass.art);
      if(!img.naturalWidth)continue;
      const height=width*img.naturalHeight/img.naturalWidth;
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(age*pass.tumble);
      ctx.drawImage(img,-width/2,-height/2,width,height);
      ctx.restore();
    }
    for(const {at,body,x,r} of flybys){
      const y=(camera-.55-project(at-.55))*h,radius=Math.min(w,h)*r;
      if(y>=-radius*2 && y<=h+radius*2)drawSpaceBody(ctx,w*x,y,radius,body);
    }
    // Low-altitude flocks fly through the same world space as the throw.
    for(const km of [.16]){
      const y=(camera-.55-project(sceneryOffset(km)))*h;
      if(y < -h*.14 || y>1.1*h)continue;
      ctx.save();ctx.strokeStyle="#273d53";ctx.lineWidth=Math.max(1.4,w*.0018);ctx.lineCap="round";
      const x=(((time*.045+km*.4)%1)*1.5-.2)*w;
      for(let i=0;i<6;i++){
        const bx=x-i*w*.022, by=y+Math.abs(i-2)*h*.011+Math.sin(time*1.9+i)*3;
        const wing=Math.sin(time*7+i*.7)*5, size=Math.max(5,w*.007);
        ctx.beginPath();ctx.moveTo(bx-size,by-wing);ctx.quadraticCurveTo(bx-size*.35,by-2,bx,by+2);
        ctx.quadraticCurveTo(bx+size*.3,by-3,bx+size,by-wing);ctx.stroke();
      }ctx.restore();
    }
    drawAerosol(ctx,w,h,camera,project);
    // The launch is many kilometers off the flight path. Its trail spans
    // the skyline in perspective as the nearer landmarks pass.
    drawLaunchTrail(ctx,w,h,alt=>(releaseHeight+(camera-1-project(sceneryOffset(alt)))*.12)*h,time,load,launch);
    for(const cloud of cloudPass){
      const y=(releaseHeight+(camera-1-project(cloud.offset))*cloud.depth)*h;
      if(y < -.65*h || y > 1.65*h)continue;
      const original=scenerySizes[cloud.art];
      const requested=cloudWidth(cloud,w,h);
      const img=load(cloud.art,requested);
      if(!img.naturalWidth)continue;
      const width=requested ?? Math.min(w*cloud.width,h*.95*img.naturalWidth/img.naturalHeight,img.naturalWidth);
      const height=width*(original ? original.height/original.width : img.naturalHeight/img.naturalWidth);
      let x=w*(cloud.x+.006*Math.sin(time*.10+cloud.offset));
      // This particular deck has a cut edge on its left. Mirror it into
      // the right margin so the painting always continues out of frame.
      const mirrored=cloud.art==="alto-deck-ink";
      if(mirrored)x=Math.max(x,w-width/2*Math.cos(cloud.angle)+height/2*Math.abs(Math.sin(cloud.angle))+10);
      ctx.save();
      ctx.globalAlpha=cloud.opacity;ctx.translate(x,y);ctx.rotate(cloud.angle);
      if(mirrored)ctx.scale(-1,1);
      ctx.drawImage(img,-width/2,-height/2,width,height);ctx.restore();
    }
    const planeY=(releaseHeight+(camera-1-project(sceneryOffset(20)))*.78)*h;
    if(planeY<-.15*h || planeY>1.15*h)researchEntry=null;
    else{
      const img=load("research-er2",Math.min(w*.21,h*.4));
      if(img.naturalWidth){
        researchEntry??=time;
        const width=Math.min(w*.21,h*.4),height=width*img.naturalHeight/img.naturalWidth;
        const x=w*(.78-.095*(time-researchEntry));
        drawAircraftWake(ctx,load,x+width*.22,planeY,width,1,-.04,time,1);
        ctx.drawImage(img,x-width/2,planeY-height/2,width,height);
      }
    }
    for (const item of landmarks) {
      const summitMark=item.art==="gridiron-mark";
      const offset=camera-(summitMark ? .90 : .55)-project(item.at-.55);
      const isProp=item.art==="pocket-prop" || item.art==="regional-turboprop";
      if(isProp && (offset<-.25 || offset>1.25))aircraftEntries.delete(item.art);
      if(item.art==="ink-airliner"){
        if(offset<-.18 || offset>1.6)planeEntry=null;
        else if(planeEntry===null)planeEntry=time;
      }
      if (offset < -5 || offset > 2) continue;
      const spinning=item.art==="pocket-prop";
      const img=load(...landmarkSprite(item,w));
      if (!img.naturalWidth) continue;
      const frameWidth=img.naturalWidth/(spinning?8:1);
      const width=Math.min(w*item.width,frameWidth);
      const height=width*img.naturalHeight/frameWidth;
      let y=offset*h-height/2+(item.art==="weather-balloon" ? Math.sin(time*1.2)*Math.min(6,h*.007) : 0);
      const beamHeight=item.art==="saucer-ink" ? width*.56 : 0;
      if (item.art!=="ink-airliner" && (y>h || y+height+beamHeight<0)) continue;
      ctx.save();
      ctx.globalAlpha=item.opacity;
      let x=summitMark ? w-width/2-Math.min(78,Math.max(24,w*.06)) : w*item.x;
      if(isProp){
        if(!aircraftEntries.has(item.art))aircraftEntries.set(item.art,time);
        const travel=(time-aircraftEntries.get(item.art))*w*.095;
        x+=travel;y-=travel*.08;
      }else if(item.art==="ember-balloon" || item.art==="teal-balloon"){
        const phase=time*.18+item.x*12;
        x+=w*.016*Math.sin(phase);
        y+=height*.027*Math.sin(phase*1.4);
      }
      if(item.art==="ink-airliner"){
        // Move across its own lane even while the ball holds altitude.
        if(planeEntry===null){ctx.restore();continue;}
        const traveled=w*.32*(time-planeEntry);
        x=w*.16+traveled;
        // Tail to nose on the painted fuselage is about 17 degrees nose-up.
        y+=h*.13-traveled*.31;
        drawAircraftWake(ctx,load,x-width*.24,y+height*.59,width,-1,.31,time,2);
      }else if(item.art==="regional-turboprop"){
        drawAircraftWake(ctx,load,x-width*.17,y+height*.51,width,-1,.08,time,2);
      }else if(item.art==="saucer-ink"){
        x+=width*.22*Math.sin(time*.45+item.x*13);
        y+=height*.12*Math.cos(time*.6+item.x*13);
        const beam=load("saucer-beam-cels");
        if(beam.naturalWidth){
          const frameWidth=beam.naturalWidth/24;
          const frame=Math.floor(time*18+item.x*24)%24;
          ctx.drawImage(beam,frame*frameWidth,0,frameWidth,beam.naturalHeight,
            x-width*.42,y+height*.75,width*.84,beamHeight);
        }
      }
      if(spinning){
        const frame=Math.floor(time*24)%8;
        ctx.drawImage(img,frame*frameWidth,0,frameWidth,img.naturalHeight,x-width/2,y,width,height);
      }else ctx.drawImage(img,x-width/2,y,width,height);
      ctx.restore();
    }
    for (const lane of meteorLanes) {
      const offset=camera-.55-project(lane.at-.55);
      if (offset>-.35 && offset<1.35) drawMeteor(ctx,w,h,offset*h,time,lane);
    }
  }
  return {draw,warmOpening};
}

// Match the canvas gradient at the height of each individual ruler mark.
const skyLuma=atmosphereColors.map(([at,hex])=>[at,luminance(...hex.slice(1).match(/../g).map(v=>parseInt(v,16)))]);
export function luminance(r,g,b){
  const linear=n=>(n/255<=.04045?n/3294.6:((n/255+.055)/1.055)**2.4);
  return .2126*linear(r)+.7152*linear(g)+.0722*linear(b);
}
export function tapeInk(camera,screenY,field){
  const fieldY=screenY-camera;
  const at=camera-screenY;
  let lum=skyLuma[0][1];
  if(field && fieldY>=0) lum=field[Math.min(field.length-1,Math.floor(fieldY*field.length))];
  else for(let i=1;i<skyLuma.length;i++){
    const [lo,a]=skyLuma[i-1], [hi,b]=skyLuma[i];
    lum=a+(b-a)*Math.max(0,Math.min(1,(at-lo)/(hi-lo)));
    if(at<=hi)break;
  }
  if(camera<1)return "rgb(15 18 22)";
  // Pick the higher-contrast ink; middle grays disappear against blue skies.
  return lum >= .179 ? "#000" : "#fff";
}
