// Hold the camera at the last height as the ball loses spin and drops away.
export function drawLanding({c,w,h,age,time,startCamera,startBall,x,size,spin,rate,plate,shade,football,atmosphere,reduced}){
  const p=Math.min(1,age/(reduced?.2:1.65));
  atmosphere(c,w,h,startCamera,time);
  if(startCamera<1 && plate.width)c.drawImage(plate,0,h*startCamera,w,h);
  if(shade)c.drawImage(shade,0,0,w,h);
  if(football.naturalWidth){
    const coast=1-Math.exp(-age*5);
    const frame=Math.floor(((spin+rate*coast/5)%1)*32);
    c.save();
    c.translate(x,startBall+(reduced?0:h*.95*p**2.7));
    c.rotate(reduced?0:p*p*.85);
    c.drawImage(football,frame*72,0,72,120,-size*.3,-size*.5,size*.6,size);
    c.restore();
  }
  c.fillStyle="rgba(9,14,24,"+Math.min(1,Math.max(0,(p-.44)/.53))+")";c.fillRect(0,0,w,h);
  return p===1;
}
