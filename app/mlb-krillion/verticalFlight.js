// All distances use viewport heights. The camera and the ball have independent
// positions, so resize/orientation changes preserve the trajectory.
export const launchRise = 1.15;
export const heightPerKm = 0.021;

export function followBall(
  height,
  camera,
  travelBeforeTracking,
  dt,
  reducedMotion,
) {
  const target = Math.max(0, height - travelBeforeTracking);
  if (reducedMotion) return target;
  // Ease into the follow zone spatially. The first derivative is zero
  // at its boundary, so camera velocity starts at zero on every launch.
  const takeUp = .105;
  return target + takeUp * Math.expm1(-target / takeUp);
}

// Accelerate over a simulated two-to-three-minute flight. Speed depends on
// physical distance traveled, independently of camera easing and frame rate.
// Approximate the local speed of sound from lower-atmosphere temperature.
export function flightMach(mph, altitudeKm) {
  const temperature = Math.max(216.65, 288.15 - 6.5 * altitudeKm);
  return mph * 0.44704 / Math.sqrt(1.4 * 287.05 * temperature);
}

export function flightMph(distanceKm, traveledKm) {
  if (distanceKm <= 0) return 0;
  const seconds = 120 + Math.min(60, 6 * Math.sqrt(distanceKm));
  return Math.round(2 * 2236.94 * Math.sqrt(distanceKm * Math.max(0, Math.min(traveledKm, distanceKm))) / seconds);
}

// Integrate one short acceleration pulse, then two drag terms. The displayed
// peak and the moving ball use the same time of maximum velocity.
export const impulseSeconds = .065;
export function throwMotion(seconds,duration){
  if(duration<=0)return {distance:1,velocity:0,peak:0};
  const attack=Math.min(impulseSeconds,duration/2);
  const coast=duration-attack;
  const elapsed=Math.max(0,Math.min(duration,seconds));
  const ramp=Math.min(1,elapsed/attack);
  const remaining=1-Math.max(0,elapsed-attack)/coast;
  const area=attack/2+coast*(.84/2.25+.16/10);
  const integrated=elapsed<attack ? elapsed*ramp/2 :
    attack/2+coast*(.84*(1-remaining**2.25)/2.25+.16*(1-remaining**10)/10);
  return {distance:Math.min(1,integrated/area),velocity:elapsed<attack?ramp:.84*remaining**1.25+.16*remaining**9,peak:ramp};
}
export function throwDistance(t){return throwMotion(t,1).distance;}

export const lunarKm=384400;

export function lunarMotion(seconds,duration,crossing){
  // Ease into closest approach, then reuse the launch impulse for departure.
  // Keep both phases inside the original throw duration and scored distance.
  const approachTime=duration*(.30+.40*crossing);
  if(seconds<approachTime){
    const inbound=throwMotion(seconds,approachTime);
    return {...inbound,distance:crossing*inbound.distance};
  }
  const age=seconds-approachTime;
  const outbound=throwMotion(age,duration-approachTime);
  return {...outbound,distance:crossing+(1-crossing)*outbound.distance,peak:1,
    burst:age<.45};
}

// Each additional tier gets time for a visible crossing. A single-tier
// throw goes directly into its landing approach.
export function flightSeconds(tierCount){
  return 2.15 + .70 * Math.max(0, Math.min(4, tierCount - 1));
}

// Crossing the last earned tier changes the result badge, even when a
// multiplier carries the ball farther. Only intermediate tiers power the trail.
export function flightBoostTier(motion, finalTier) {
  if (motion.distance >= 1 || motion.tierLabel === finalTier) return undefined;
  return motion.tierLabel;
}

// Only draw geographic lines that will be visible in the resting viewport.
export function destinationLineVisible(at,end,ballY){
  const lineY=ballY+end-at;
  return lineY>=0 && lineY<=1;
}

// Coordinates are screen heights on the same projection as the ball and ruler.
export function planTierFlight(start,end,markers,normalDuration,moon){
  const finalMarker=markers.find(m=>m.finalTier && m.at>start && m.at<end-1e-7);
  const stops=markers.filter(m=>m!==finalMarker && m.at>start && m.at<=end+1e-7)
    .map(m=>({...m,at:Math.min(end,m.at)}));
  if(moon>start && moon<end){
    const same=stops.find(m=>Math.abs(m.at-moon)<1e-7);
    if(same)same.moon=true;
    else stops.push({at:moon,moon:true});
  }
  stops.push({at:end});
  stops.sort((a,b)=>a.at-b.at);
  const legs=[];
  let from=start,time=0;
  for(const stop of stops){
    const length=stop.at-from;
    if(length<=0)continue;
    // Reserve real screen time for the last fraction of a viewport. A slowdown
    // proportional to total flight distance still rushes past on long throws.
    const approach=stop.at===end ? .52 : stop.label ? .34 : 0;
    const approachTravel=approach ? Math.min(.22,length*.32) : 0;
    const cruiseDuration=Math.max(legs.length ? .28 : .48,normalDuration*.80*length/(end-start)+Math.min(.17,length*.065));
    const duration=cruiseDuration+approach;
    legs.push({...stop,approach,approachTravel,from,to:stop.at,startTime:time,endTime:time+duration,duration,
      mean:(length-approachTravel)/cruiseDuration,attack:legs.length?Math.min(.048,cruiseDuration*.16):.14, recoil:legs.length && !legs.at(-1).finalTier ? Math.min(.16,cruiseDuration*.22) : 0,
      brake:Math.min(stop.label || stop.moon ? .27 : .32,cruiseDuration*.50)});
    time+=duration;
    from=stop.at;
  }
  // Share the physical speed at each boundary, even when the next tier is close.
  let entry=0;
  legs.forEach((leg,i)=>{
    leg.entry=entry;
    leg.exit=legs[i+1] ? .79*Math.min(leg.mean,legs[i+1].mean) : 0;
    if(leg.approach)leg.exit=Math.min(leg.exit,leg.approachTravel/leg.approach*.80);
    const ramps=(leg.attack+leg.brake)/2;
    // Pay for the short cannon impulse out of this leg's cruise distance.
    const extra=leg.recoil ? 1.35 : 0;
    const cruiseWeight=leg.duration-leg.approach-ramps+extra*(leg.attack+leg.recoil)/2;
    const remainingTravel=leg.to-leg.from-entry*leg.attack/2;
    leg.brakeExit=leg.exit;
    if(leg.approach){
      const requestedSpeed=2*leg.approachTravel/leg.approach-leg.exit;
      // At this limit cruise and brake-entry speeds are equal. Solve for it
      // using the whole leg's distance so reducing the approach cannot create a jump.
      const coastSpeed=(remainingTravel-leg.exit*leg.approach/2)/
        (cruiseWeight+(leg.brake+leg.approach)/2);
      leg.brakeExit=Math.min(requestedSpeed,coastSpeed);
      leg.approachTravel=(leg.brakeExit+leg.exit)*leg.approach/2;
    }
    leg.speed=(remainingTravel-leg.approachTravel-leg.brakeExit*leg.brake/2)/cruiseWeight;
    leg.launchSpeed=leg.speed*(1+extra);
    entry=leg.exit;
  });
  const impulses=1+legs.filter((l,i)=>l.label && !l.finalTier && i<legs.length-1).length;
  let impulse=0;
  legs.forEach((leg,i)=>{
    const fires=i===0 || (legs[i-1].label && !legs[i-1].finalTier);
    leg.peakFrom=impulse/impulses;
    if(fires)impulse++;
    leg.peakTo=impulse/impulses;
  });
  return {start,end,legs,finalMarker,duration:time+(legs.at(-1)?.label ? .33 : 0)};
}

// Smoothstep velocity integrated over time gives a continuous distance curve.
function ramp(time,duration,from,to){
  const u=time/duration;
  return {travel:from*time+(to-from)*duration*u**3*(1-u/2),
    speed:from+(to-from)*u*u*(3-2*u)};
}
export function sampleTierFlight(plan,time){
  const leg=plan.legs.find(l=>time<l.endTime);
  const crossed=plan.legs.findLast(l=>l.label && time>=l.endTime);
  const moon=plan.legs.find(l=>l.moon);
  const finalEvent={tierLabel:plan.finalMarker?.label,tierAt:plan.finalMarker?.at};
  const event=crossed ? {tierLabel:crossed.label,tierAt:crossed.to,tierAge:time-crossed.endTime} : {};
  // Let the ball lead the camera a little farther after each impulse.
  // Accumulate lead with distance, so camera catch-up cannot erase a crossing.
  const impulseRoom=Math.min(.045,.13/Math.max(1,plan.legs.length-1));
  if(!leg)return {distance:1,velocity:0,peak:1,cameraLead:.06+impulseRoom*(plan.legs.length-1),...(plan.finalMarker?finalEvent:event)};
  const age=Math.max(0,time-leg.startTime);
  const approachStart=leg.duration-leg.approach;
  const brakeStart=approachStart-leg.brake;
  let travel,speed;
  if(age<leg.attack){
    ({travel,speed}=ramp(age,leg.attack,leg.entry,leg.launchSpeed));
  }else if(age<leg.attack+leg.recoil){
    const coast=ramp(age-leg.attack,leg.recoil,leg.launchSpeed,leg.speed);
    travel=leg.attack*(leg.entry+leg.launchSpeed)/2+coast.travel;
    speed=coast.speed;
  }else if(age<brakeStart){
    travel=leg.attack*(leg.entry+leg.launchSpeed)/2+leg.recoil*(leg.launchSpeed+leg.speed)/2+
      (age-leg.attack-leg.recoil)*leg.speed;
    speed=leg.speed;
  }else if(leg.approach && age>=approachStart){
    const closing=ramp(age-approachStart,leg.approach,leg.brakeExit,leg.exit);
    travel=leg.to-leg.from-leg.approachTravel+closing.travel;
    speed=closing.speed;
  }else{
    const remaining=approachStart-age;
    const reverse=ramp(remaining,leg.brake,leg.brakeExit,leg.speed);
    travel=leg.to-leg.from-leg.approachTravel-reverse.travel;
    speed=reverse.speed;
  }
  const distance=(leg.from-plan.start+travel)/(plan.end-plan.start);
  const index=plan.legs.indexOf(leg);
  const push=Math.min(1,travel/Math.min(.65,(leg.to-leg.from)*.65));
  const cameraLead=.06*distance+(index?impulseRoom*(index-1+push*push*(3-2*push)):0);
  const rise=Math.min(1,age/Math.min(.20,leg.duration));
  const displayPeak=leg.peakFrom+(leg.peakTo-leg.peakFrom)*rise*rise*(3-2*rise);
  return {...(plan.finalMarker && leg.from+travel>=plan.finalMarker.at ? finalEvent : event),distance,cameraLead,displayPeak,
    velocity:speed/leg.speed,peak:leg.startTime>0 || age>=leg.attack ? 1 : speed/leg.speed,
    burst:!!moon && time>=moon.endTime && time<moon.endTime+.45};
}

// A throw has a local camera scale. Calibrate the early tiers in screen heights
// while retaining the world coordinates of every milestone and the scored km.
export function tierProjection(start,bench,role){
  if(!(start<bench && bench<role))return {project:x=>x,invert:x=>x};
  const first=start+3.33,second=first+10;
  function map(x,a,b,c,d){
    if(x<=start)return x;
    if(x<a)return start+(x-start)*(c-start)/(a-start);
    if(x<b)return c+(x-a)*(d-c)/(b-a);
    return d+(x-b);
  }
  return {project:x=>map(x,bench,role,first,second),invert:x=>map(x,first,second,bench,role)};
}
