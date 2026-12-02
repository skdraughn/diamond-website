// Color the lettering masks once per ink color, including neutral ruler ink.
const names = ["Benchwarmer","Role player","Starter","Pro Bowler","All-Pro","MVP","Hall of Famer","Troposphere","Stratosphere","Mesosphere","Thermosphere","Exosphere"];
const images=new Map();
const masks=new Map();
export function crossingArt(label,color){
  if(!names.includes(label))return null;
  if(!images.has(label)){
    const image=new Image();
    image.src="/orbit/crossings/"+label.toLowerCase().replaceAll(" ","-")+".webp";
    images.set(label,image);
  }
  const img=images.get(label);
  if(!img.naturalWidth)return null;
  const key=label+color;
  if(!masks.has(key)){
    const mask=document.createElement("canvas");
    mask.width=img.naturalWidth;mask.height=img.naturalHeight;
    const ctx=mask.getContext("2d");ctx.drawImage(img,0,0);
    ctx.globalCompositeOperation="source-in";ctx.fillStyle=color;ctx.fillRect(0,0,mask.width,mask.height);
    masks.set(key,mask);
  }
  return masks.get(key);
}
export function preloadCrossings(){
  for(const label of names)crossingArt(label,"white");
}
