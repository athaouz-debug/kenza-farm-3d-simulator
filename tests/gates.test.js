import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createMotion,home,teeth,permitsMove} from '../gate-motion.js';

// Project a chain of clearance circles along the articulated animal's spine.
// The forward envelope includes the muzzle, the rear includes the tail.
function envelope(p,small){
 const size=small?.5:1;
 return [[-1,.24],[-.76,.34],[-.47,.39],[0,.39],[.42,.38],[.77,.32],[1.04,.27],[1.31,.19]].map(([d,r])=>
   [p.x-size*d*Math.cos(p.yaw),p.z+size*d*Math.sin(p.yaw),size*r]);
}
function clearance(points,x,z,dx,dz){
 let min=Infinity;
 for(const [a,b,r] of points){
   const t=Math.max(0,Math.min(1,((a-x)*dx+(b-z)*dz)/(dx*dx+dz*dz)));
   min=Math.min(min,Math.hypot(a-x-t*dx,b-z-t*dz)-r);
 }
 return min;
}
for(const small of [false,true])for(const isolation of [false,true]){
 test((small?'Small stock':'Cattle')+' clear every moving leaf toward '+(isolation?'quarantine':'paddock'),()=>{
   const motion=createMotion(small),s=small?1:-1,R=small?3.13:3.72;
   const gap=small?.24:.267,half=small?.32:.55;
   let angle=home,ratchet=0,previous=Infinity;
   for(let step=0;step<12;step++)for(let k=0;k<=500;k++){
     const p=motion.sample(step,k/500,isolation),pts=envelope(p,small);
     function gate(name,x,z,dx,dz){
       const d=clearance(pts,x,z*s,dx,dz*s);
       assert.ok(d>.035,name+' at step '+step+' tick '+k+' clearance '+d);
     }
     if(step<11){
       assert.ok(p.angle+1e-8>=angle&&p.locked>=ratchet);
       angle=p.angle;ratchet=p.locked;
     }
     if(step===1&&p.x<6){
       assert.ok(p.x<=previous+1e-6);
       previous=p.x;
     }
     if(!step||step===1)gate('sweep',10,4,(R-.14)*Math.cos(p.angle),(R-.14)*Math.sin(p.angle));
     if(p.inlet<1)gate('intake',10+R*Math.cos(gap),4-R*Math.sin(gap),0,2*R*Math.sin(gap));
     if(p.anti<1)gate('anti-backup',5.29+.61*(half+.05),(small?4.09:4.47)-.79*(half+.05),-1.22*(half+.05),1.58*(half+.05));
     if(p.entry<1)gate('inlet',small?1.067:1.672,3.25-half,0,2*half);
     if(p.exit<1)gate('outlet',small?-1.067:-1.672,3.25-half,0,2*half);
     const turn=p.fork*(small?.16:.245);
     gate('diverter',-6.65,3.25,2.8*Math.cos(turn),-2.8*Math.sin(turn));
     for(const i of [0,1])if(p.bay<1||i!==p.route)gate('bay',-8.52,3.25,0,i?-3:3);
   }
   assert.equal(ratchet,teeth);
   assert.equal(motion.sample(11,1).angle,home);
 });
}

for(const small of [false,true])test('Waiting stock stays outside the entire sweep arc, small='+small,()=>{
 const m=createMotion(small),s=small?1:-1,R=small?3.13:3.72;
 for(const [x,z,yaw] of m.herds.slice(0,-1)){
   const points=envelope({x,z:z*s,yaw:yaw*s},small);
   for(let i=0;i<=500;i++){
     const {angle}=m.sample(1,i/500);
     const d=clearance(points,10,4*s,(R-.14)*Math.cos(angle),(R-.14)*s*Math.sin(angle));
     assert.ok(d>.08,'x='+x+' clearance '+d);
   }
 }
});

for(const small of [false,true])test('Interlocks block faults and allow all playback rates, small='+small,()=>{
 const {sample}=createMotion(small);
 for(const [step,u,gate] of [[0,.43,'inlet'],[1,.69,'anti'],[2,.6,'entry'],[10,.17,'exit'],[10,.67,'bay']]){
   const pose=sample(step,u);
   assert.equal(permitsMove(small,step,sample(step,u-.02),{...pose,[gate]:.98}),false,gate);
 }
 assert.equal(permitsMove(small,1,sample(1,.94),sample(1,.72)),false);
 assert.equal(permitsMove(small,1,sample(1,.4),sample(1,.34)),false);
 assert.equal(permitsMove(small,10,sample(10,.2),sample(10,.21,true)),false);
 for(const step of [0,1,2,10])for(const n of [9,13,20,90,600])for(let k=1;k<=n;k++){
   assert.ok(permitsMove(small,step,sample(step,(k-1)/n),sample(step,k/n)),step+' at '+k+'/'+n);
 }
});
