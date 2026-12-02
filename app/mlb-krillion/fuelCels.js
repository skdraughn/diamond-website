let fuel, rings;
const haloSheets=new Map();
export const flameGrades=[
  {file:"ink-flare-short",height:1.9,width:1.15,frames:24},
  {file:"ink-flare-loop",height:3.15,width:1.35,frames:24},
  {file:"ink-flare-long-48",height:5,width:1.7,frames:48}
];
function loadSheet(name){
  const image=new Image();image.src="/orbit/"+name+".webp";return image;
}
export function preloadFuel(){
  if(!fuel){
    rings??=loadSheet("fuel-cels");
    fuel={loops:flameGrades.map(grade=>loadSheet(grade.file)),burst:loadSheet("ink-flare-ignition")};
  }
  return fuel;
}
function paintCel(c,image,index,size,width,height){
  if(!image.naturalWidth)return;
  const cell=image.naturalWidth/6;
  const plumeWidth=width*size*1.28;
  // Bury the painted root behind the ball, including the transparent cel margin.
  c.drawImage(image,(index%6)*cell,Math.floor(index/6)*cell,cell,cell,
    -plumeWidth/2,-size*.14,plumeWidth,height*size);
}
export function drawFuel(c,size,time,heat,rank,age){
  if(rank<0 || heat<=0)return;
  const {loops,burst}=preloadFuel();
  const level=rank===0?0:rank<=2?1:2;
  const grade=flameGrades[level];
  c.save();c.globalAlpha*=Math.min(1,heat);
  paintCel(c,loops[level],Math.floor(time*1.5*grade.frames)%grade.frames,size,grade.width,grade.height);
  // The expanding flash and separating tongues are painted into the frames.
  // Every exposure uses the same world-space rectangle.
  if(age>=0 && age<.42){
    const index=Math.min(11,Math.floor(age/.035));
    c.globalAlpha*=Math.min(1,(.42-age)/.07);
    paintCel(c,burst,index,size,1.45,grade.height+.65);
  }
  c.restore();
}

// Change only the chromatic paint. Match the source luminance at each pixel
// and fade the tint out at both ends of the value range to retain the rim light.
function haloSheet(tint,cell){
  if(haloSheets.has(tint))return haloSheets.get(tint);
  const strip=document.createElement("canvas");strip.width=cell*6;strip.height=cell;
  const g=strip.getContext("2d");
  g.drawImage(rings,0,3*cell,strip.width,cell,0,0,strip.width,cell);
  const pixels=g.getImageData(0,0,strip.width,cell),p=pixels.data;
  const rgb=[1,3,5].map(start=>parseInt(tint.slice(start,start+2),16));
  const luma=(r,g,b)=>.2126*r+.7152*g+.0722*b;
  const t=luma(...rgb);
  for(let i=0;i<p.length;i+=4){
    if(!p[i+3])continue;
    const y=luma(p[i],p[i+1],p[i+2]);
    const weight=Math.min(1,Math.max(0,(y-30)/45),Math.max(0,(251-y)/20));
    for(let j=0;j<3;j++){
      const value=y<=t?rgb[j]*y/t:rgb[j]+(255-rgb[j])*(y-t)/(255-t);
      p[i+j]+=(value-p[i+j])*weight;
    }
  }
  g.putImageData(pixels,0,0);haloSheets.set(tint,strip);return strip;
}

// Prepare one crossing per idle callback while the player reads the prompt.
export function warmHaloSheets(colors){
  const pending=colors.filter(color=>!haloSheets.has(color));
  let cancelled=false, handle;
  const schedule=window.requestIdleCallback?.bind(window) ?? (fn=>setTimeout(fn,80));
  const cancel=window.cancelIdleCallback?.bind(window) ?? clearTimeout;
  function next(){
    if(cancelled || !pending.length)return;
    handle=schedule(()=>{
      if(cancelled)return;
      haloSheet(pending.shift(),rings.naturalWidth/6);
      next();
    });
  }
  rings.decode().then(next,()=>{});
  return ()=>{cancelled=true;if(handle!==undefined)cancel(handle);};
}

export function drawRingVariant(c,x,y,size,age,style,tint,front=false){
  if(age<0 || age>=.36)return;
  rings??=loadSheet("fuel-cels");
  if(!rings.naturalWidth)return;
  const col=Math.min(5,Math.floor(age/.06)),w=size*(style==="halo"?3.1:2.65);
  const cell=rings.naturalWidth/6;
  const colored=style==="halo" && tint;
  const sheet=colored?haloSheet(tint,cell):rings;
  const row=colored?0:style==="halo"?3:4;
  if(style==="halo"){
    // Split the painted ellipse at its equator so the near lip passes over the baseball.
    const equator=[78,78,79,75,77,78][col]/160;
    const from=front?equator:0,portion=front?1-equator:equator;
    const centerY=y+size*(.09+age*.10);
    c.drawImage(sheet,col*cell,(row+from)*cell,cell,portion*cell,
      x-w/2,centerY+(from-equator)*w,w,portion*w);
  }else{
    c.drawImage(sheet,col*cell,row*cell,cell,cell,x-w/2,y+size*(.5+age*1.7)-w/2,w,w);
  }
}
