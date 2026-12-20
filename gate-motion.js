import {CatmullRomCurve3,Vector3} from 'three';

const V=(x,z)=>new Vector3(x,0,z);
const clamp=t=>Math.max(0,Math.min(1,t));
function ease(t,a,b){
  const u=clamp((t-a)/(b-a));
  return u*u*(3-2*u);
}
// Short acceleration and braking ramps with a constant-speed middle section.
function travel(t,start,end){
  const u=clamp((t-start)/(end-start)), r=.1;
  return (u<r?u*u/(2*r):u>1-r?1-r-(1-u)**2/(2*r):u-r/2)/(1-r);
}
export const teeth=12, home=-.37, pitch=2*Math.PI/30;
export function createMotion(small){
  const s=small?1:-1, z=3.25*s, R=small?3.13:3.72, cz=4*s;
  const polar=(angle,r=R)=>V(10+r*Math.cos(angle),cz+s*r*Math.sin(angle));
  const throat=Math.PI-.36;
  const race=[polar(throat),V(polar(throat).x-.87,polar(throat).z-.49*s),V(4.3,z+.35*s),V(3.45,z),V(small?1.05:1.65,z)];
  const curve=pts=>new CatmullRomCurve3(pts);
  const paths=[
    curve([V(15.55,cz),V(13.75,cz),polar(.08,R-1),polar(.48,R-1.16),polar(.91,R-1.04)]),
    curve([polar(.91,R-1.04),polar(1.35,R-.97),polar(1.91,R-.93),polar(2.38,R-.83),...race.slice(0,4)]),
    curve([race[3],V(1.6,z),V(0,z)]),
    ...[1,-1].map(dir=>curve([V(0,z),V(-3.7,z),V(-5.7,z+dir*.72*s),V(-7.8,z+dir*1.53*s),V(-11,z+dir*1.58*s)]))
  ];
  // Each opening precedes its permitted travel interval. Closing starts
  // only beyond the trailing clearance. No frame carries independent inertia.
  function sample(step,t,isolate=false){
    t=clamp(t);
    const route=isolate?1:0;
    const inlet=step===0?ease(t,0,.16)*(1-ease(t,.84,1)):0;
    const anti=step===1?ease(t,.24,.36)*(1-ease(t,.91,1)):0;
    const entry=step===2?ease(t,0,.19):step===3?1-ease(t,0,.42):0;
    const exit=step===9?ease(t,.52,.98):step===10?1-ease(t,.42,.53):0;
    const bay=step===10?ease(t,.32,.47)*(1-ease(t,.89,1)):0;
    const fork=(isolate?-1:1)*(step===9?ease(t,0,.45):step===10?1:step===11?1-ease(t,0,.65):0);
    const path=paths[step<3?step:step<10?2:3+route];
    const u=step===0?travel(t,.16,.84):step===1?travel(t,0,.91):step===2?travel(t,.19,1):step===10?travel(t,0,.89):1;
    const p=path.getPointAt(u),d=path.getTangentAt(u);
    let yaw=Math.atan2(d.z,-d.x);
    // Share a tangent at the two handoffs even when the operator pauses there.
    if(step===0)yaw+=(s*.73-yaw)*ease(u,.78,1);
    if(step===1)yaw=(s*.73+(yaw-s*.73)*ease(u,0,.1))*(1-ease(u,.87,1));
    // Forward teeth engage behind the animal. The pawl is lifted only
    // during empty-pen return, after the selected destination is latched.
    const angle=Math.atan2((p.z-cz)*s,p.x-10);
    const limit=p.x<7?teeth:Math.max(0,(angle-home-.85)/pitch);
    const clicks=step===0?0:step===1?Math.min(teeth*travel(t,.035,.78),limit):
      step===11?teeth*(1-ease(t,.12,.93)):teeth;
    const locked=Math.floor(clicks+1e-8);
    const pawl=step===11?ease(t,0,.12)*(1-ease(t,.93,1)):Math.sin(Math.PI*(clicks-locked))**2;
    return {x:p.x,z:p.z,yaw,u,inlet,anti,entry,exit,bay,route,fork,locked,pawl,
      angle:home+pitch*(locked+ease(clicks-locked,0,1))};
  }
 const herds=small?[[8.53,2.82,.38],[10.05,2.55,2.87],[11.38,2.58,3.14],[10.13,1.77,-2.88],[14.75,3.97,0]]:[[9,2.55,.31],[11.15,2.05,3.14],[10.18,1.27,3.17],[14.82,3.94,0]];
  return {sample,race,polar,throat,herds};
}

// Test the whole proposed movement, including a large frame at 4× speed.
// Forward travel is toward decreasing X through each gate. Entrance and
// discharge reserves include the nose, tail and a margin for the gate frame.
export function permitsMove(small,step,before,after){
  const nose=small?.85:1.62,tail=small?.75:1.4;
  function clear(x,opening){
    return after.x-nose>x || before.x+tail<x || opening===1;
  }
  const end=small?1.067:1.672;
  if(step===0)return clear(10+(small?3.13:3.72)*Math.cos(small?.24:.267),after.inlet);
  if(step===1){
    if(after.angle<before.angle-1e-7||after.locked<before.locked||after.inlet!==0)return false;
    if(before.x<7&&after.x>before.x+1e-7)return false;
    if(after.x>=7&&Math.atan2((after.z-(small?4:-4))*(small?1:-1),after.x-10)-after.angle<.72)return false;
    return clear(5.29,after.anti);
  }
  if(step===2)return after.anti===0&&after.x<=before.x+1e-7&&clear(end,after.entry);
  if(step===10)return after.route===before.route&&after.fork===(after.route?-1:1)&&
    clear(-end,after.exit)&&clear(-8.52,after.bay);
  return true;
}
