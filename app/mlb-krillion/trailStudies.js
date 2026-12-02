// Original canvas studies. References are linked on each style's gallery card.
function rocketEmbers(c,t,tint) {
  // Both edges narrow toward a fixed center tip. Each ember stays inside
  // that envelope as it cools, so the grain reads as one continuous trail.
  const length=2.65;
  const radius=u=>.205*Math.pow(1-u,.82);
  c.beginPath();
  for(const side of [-1,1]){
    for(let j=0;j<=24;j++){
      const u=(side<0?j:24-j)/24;
      const x=side*radius(u)*(.88+.09*Math.sin(16*u-t*10+side));
      if(side===-1 && j===0)c.moveTo(x,0);else c.lineTo(x,u*length);
    }
  }
  c.closePath();c.fillStyle="#c04b32";c.fill();
  for(let i=0;i<38;i++){
    const age=(i/38+t*.79)%1;
    const width=radius(age);
    const x=width*.40*Math.sin(i*2.39996+age*4);
    const y=age*length, r=width*.58;
    c.fillStyle=age>.74?"#de7041":age>.48?"#ef7734":age>.18?"#ffa23a":"#ffe49d";
    c.beginPath();c.moveTo(x-r,y);c.lineTo(x-r*.36,y-r*.8);
    c.lineTo(x+r*.8,y-r*.52);c.lineTo(x+r,y+r*.6);
    c.lineTo(x+r*.12,y+Math.min(r*1.85,(1-age)*length));c.closePath();c.fill();
  }
  if(tint){
    c.save();c.strokeStyle=tint;c.lineCap="round";c.globalAlpha*=.9;
    for(let i=0;i<3;i++){
      const phase=(t*1.75+i/3)%1, side=i%2?-1:1;
      const at=.12+.70*phase, tip=at+.08;
      c.lineWidth=.030*(1-phase*.55);
      c.beginPath();c.moveTo(side*radius(at)*.72,at*length);
      c.quadraticCurveTo(side*radius(at)*.95,(at+.035)*length,side*radius(tip)*.68,tip*length);c.stroke();
    }
    c.restore();
  }
  c.fillStyle="#fff2c6";c.beginPath();c.moveTo(-.13,-.07);
  c.quadraticCurveTo(-.14,.22,.02,.51);c.quadraticCurveTo(.17,.18,.13,-.07);c.fill();
}

function slipstream(c,t) {
  // A narrow exhaust with bright compression cells carried inside a blue sheath.
  const pulse=.96+.04*Math.sin(t*18);
  c.scale(1,pulse);
  for(const [w,h,color] of [[.21,2.88,"#5665eb"],[.16,2.50,"#379fea"],[.11,1.82,"#89efff"]]){
    c.fillStyle=color;c.beginPath();c.moveTo(-w,-.08);
    c.bezierCurveTo(-w*.84,h*.23,-w*.22,h*.81,0,h);
    c.bezierCurveTo(w*.42,h*.76,w*.94,h*.21,w,-.08);c.fill();
  }
  for(let i=0;i<5;i++){
    const v=(i+t*2.5)%5/5, y=.06+2.12*v, width=.13*(1-v);
    c.fillStyle=`rgba(243,255,255,${.88*(1-v)})`;
    c.beginPath();c.moveTo(0,y);c.lineTo(width,y+.14);
    c.lineTo(0,y+.38);c.lineTo(-width,y+.14);c.closePath();c.fill();
  }
}

function rollingFlame(c,t) {
  // One continuous plume. Traveling lobes open and fold along both edges.
  for(const [reach,base,color] of [[2.58,.26,"#af3644"],[2.24,.22,"#fa6632"],[1.68,.17,"#ffb43a"],[.94,.11,"#fff4aa"]]){
    c.beginPath();
    for(const side of [-1,1]){
      for(let j=0;j<=44;j++){
        const u=(side<0?j:44-j)/44, y=reach*u;
        const drift=.17*u*Math.sin(y*3.4-t*7);
        const wave=.5+.5*Math.sin(y*9-t*14+side*1.9);
        const width=base*(1-u)**.56*(.60+.60*wave);
        const x=drift+side*width;
        if(side===-1 && j===0)c.moveTo(x,y);else c.lineTo(x,y);
      }
    }
    c.closePath();c.fillStyle=color;c.fill();
  }
}
export const trailStudies=[
  {id:"cinders",name:"Rocket cinders",paint:rocketEmbers,source:"Quake",url:"https://github.com/id-Software/Quake/blob/master/WinQuake/r_part.c"},
  {id:"jet-cells",name:"Pressure diamonds",paint:slipstream,source:"Rocket Exhaust Effect in 2D",url:"https://godotshaders.com/shader/rocket-exhaust-effect-in-2d/"},
  {id:"rolling",name:"Rolling flame",paint:rollingFlame,source:"THREE.Fire",url:"https://github.com/mattatz/THREE.Fire/blob/master/FireShader.js"},
];
