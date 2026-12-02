// A game itinerary with a solar flyby and an outward leg. Route units are
// compressed after the mesosphere so astronomical distances fit seven throws.
export const finishLine = 151;
const anchors = [[0,0],[50,50],[56,85],[60,100],[64,160],[70,400],[74,600],[81,384400],
  [96,150e6],[111,1.65e9],[123,4.8e9],[134,18.5e9],[144,300e9],[finishLine,15e12]];
export function routeDistance(position) {
  if (position <= 0) return Math.max(0,position);
  for (let i=1;i<anchors.length;i++) {
    const [end, b]=anchors[i];
    if (position>end) continue;
    const [start,a]=anchors[i-1], t=(position-start)/(end-start);
    return a>=600 ? a*(b/a)**t : a+(b-a)*t;
  }
  return anchors.at(-1)[1];
}
export const compactNumber = new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:1});
export const formatKm = km => km >= 10000 ? compactNumber.format(km) : Math.round(km).toLocaleString("en-US");

export function routePosition(km){
  if(km<=0)return 0;
  for(let i=1;i<anchors.length;i++){
    const [end,b]=anchors[i];if(km>b)continue;
    const [start,a]=anchors[i-1];
    const fraction=a>=600?Math.log(km/a)/Math.log(b/a):(km-a)/(b-a);
    return start+(end-start)*fraction;
  }
  return finishLine;
}

export function formatAltitude(value){
  if(value<99.95)return value.toFixed(1);
  if(value<9999.5)return String(Math.round(value));
  for(const [scale,suffix] of [[1e3,"k"],[1e6,"M"],[1e9,"B"],[1e12,"T"]]){
    const n=value/scale;
    if(n<999.5 || scale===1e12)return n.toFixed(n<99.95?1:0)+suffix;
  }
}


// Score is the distance earned on valid picks. Flight altitude also includes setbacks.
export function flightAltitude(results) {
  let start = 0, end = 0;
  for (const result of results) {
    start = end;
    end = result.valid ? start + result.km : Math.max(0, start - 1);
  }
  return {start, end};
}

export function missDescent(start, end, elapsed) {
  // Speed peaks a third of the way through, then tapers to zero.
  const t = Math.max(0, Math.min(1, elapsed / 1.65));
  return end + (start - end) * (1 - t) ** 3 * (1 + 3 * t);
}
