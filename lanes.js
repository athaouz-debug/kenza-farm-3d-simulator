import {createMotion} from './gate-motion.js';
import * as T from 'three';
import {V,PI,box,rod,mat,mesh,cylGeo,batch,canvasMap,contact} from './landscape.js';
const steel=mat(0xb7c2c5,.62,.33),cap=mat(0xe5eceb,.56,.28),panel=mat(0x9da9af,.48,.46),dark=mat(0x485a5c,.49,.45),green=mat(0x136344,.52,.34),yellow=mat(0xf8bb1b,.37,.41);
export function createLane(scene,small){
 const s=small?1:-1, zLane=3.25*s, end=small?1.05:1.65, half=small?.32:.55;
 const cx=10, cz=4*s,R=small?3.13:3.72,H=small?1.14:1.62;
 const yaw=(a,b)=>-Math.atan2(b.z-a.z,b.x-a.x);
 function group(name,parent=scene){const g=new T.Group();g.name=name;parent.add(g);return g}
 const pen=group('pen'),race=group('race'),sort=group('sort'),safety=group('safety'), sweep=group('sweep'), fork=group('fork'),inner=group('inner');
 const {sample,herds,race:controls,polar,throat}=createMotion(small);
 const post=(g,p,h=H,m=steel,r=.059)=>{
   rod(g,m,p,p.clone().setY(h+.05),r);
   rod(g,cap,p.clone().setY(h+.05),p.clone().setY(h+.082),r*1.08);
   box(g,dark,p.x,.021,p.z,r*3,.042,r*3);
   for(const y of [.18,h-.15])rod(g,dark,p.clone().setY(y),p.clone().setY(y+.045),r*1.14);
 };
 function fill(g,a,b,y,h,depth,m){
   const c=a.clone().lerp(b,.5);
   const board=box(g,m,c.x,y,c.z,a.distanceTo(b),h,depth);
   board.rotation.y=yaw(a,b);
   return board;
 }
 function rails(g,a,b,solid=true,m=steel,h=H){
   if(solid){
    fill(g,a,b,h*.343,h*.58,.041,m===steel?panel:m);
    for(const y of [.07,.61,.81,1])rod(g,m,a.clone().setY(h*y),b.clone().setY(h*y),.036);
    fill(g,a,b,h*.32,.022,.054,m);
   } else for(const y of [.13,.35,.57,.79,1])rod(g,m,a.clone().setY(h*y),b.clone().setY(h*y),.033);
 }
 function line(g,a,b,solid=true,m=steel,h=H,count=Math.ceil(a.distanceTo(b)/1.85)){
   let p=a;
   for(let i=1;i<=count;i++){
     const q=a.clone().lerp(b,i/count);rails(g,p,q,solid,m,h);post(g,p,h,m);p=q;
   }
   post(g,p,h,m);
 }
 function sign(g,x,y,z,txt,bg='#145035',size=1.55){
   const texture=canvasMap(512,128,ctx=>{
     ctx.fillStyle=bg;ctx.fillRect(0,0,512,128);ctx.strokeStyle='#f6f7e6';ctx.lineWidth=4;ctx.strokeRect(7,7,498,114);
     ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 54px Arial';ctx.fillText(txt,256,67,464);
   });
   const plate=box(g,new T.MeshStandardMaterial({map:texture}),x,y,z,size,size*.25,.034);
   plate.castShadow=false;return plate;
 }
 const gap=small?.158:.19, intake=small?.24:.267;
 function ring(a,b){
   const n=Math.ceil((b-a)*R/1.38);
   for(let i=0;i<n;i++){
     const p=polar(a+(b-a)*i/n),q=polar(a+(b-a)*(i+1)/n);
     post(pen,p);rails(pen,p,q,true);
   }
   post(pen,polar(b));
 }
 ring(intake,throat-gap);ring(throat+gap,2*PI-intake);
 for(const side of [-1,1]){
   const p=polar(side*intake);
   line(pen,p,V(15.12,0,p.z));
 }
 const arrival=group('arrival');
 arrival.position.copy(polar(-intake));
 const opening=2*R*Math.sin(intake);
 line(arrival,V(0,0,0),V(0,0,opening*s),false,green,H,1);
 rod(arrival,yellow,V(0,H,0),V(0,.15,opening*s),.036);
 sweep.position.set(cx,0,cz);const L=R-.14;
 post(sweep,V(0,0,0),H+.22,green,.117);
 rails(sweep,V(0,0,0),V(L,0,0),true,green,H);
 post(sweep,V(L,0,0),H,green);
 for(let i=1;i<4;i++)post(sweep,V(L*i/4,0,0),H,green,.04);
 rod(sweep,yellow,V(.05,H+.075,0),V(L,H+.075,0),.045);
 rod(sweep,yellow,V(.07,H-.13,.07),V(L-.1,.13,.07),.03);
 rod(sweep,dark,V(L-.15,.1,-.08),V(L-.15,.1,.08),.099);
 // Indexed wheel fixed to the sweep hub, with a spring-loaded stop on the mast.
 const ratchet=group('ratchet',pen);
 ratchet.position.set(cx,H+.22,cz);
 rod(ratchet,dark,V(0,-.025,0),V(0,.045,0),.285,new T.CylinderGeometry(1,1,1,30));
 for(let i=0;i<30;i++){
   const a=i*PI/15;
   box(ratchet,yellow,.30*Math.cos(a),.01,.30*Math.sin(a),.075,.066,.039).rotation.y=-a;
 }
 const pawl=group('pawl',sweep);
 pawl.position.set(.51,H+.25,0);
 box(pawl,green,-.11,.025,0,.28,.066,.064);
 rod(sweep,steel,V(.51,H,0),V(.51,H+.34,0),.042);
 box(pawl,yellow,-.196,-.018,0,.045,.082,.039);
 // Counterbalanced vertical leaves stay inside their own guide tracks.
 function guides(g,a,b,lift){
   for(const v of [a,b])post(g,v,lift+H+.12,green,.047);
   fill(g,a,b,lift+H+.12,.106,.11,green);
   const mid=a.clone().lerp(b,.5);
   box(g,yellow,mid.x,lift+H+.12,mid.z,.19,.16,.16);
 }
 guides(pen,polar(-intake),polar(intake),H+.46);
 const backup=group('backup');
 const axis=V(5.29,0,s*(small?4.09:4.47));
 const side=V(-.61,0,s*.79).multiplyScalar(half+.05);
 const left=axis.clone().sub(side),right=axis.clone().add(side);
 guides(race,left,right,H+.46);
 rails(backup,left,right,false,green);
 fill(backup,left,right,H-.08,.086,.084,yellow);
 for(const pt of [left,right])rod(backup,green,pt.clone().setY(.16),pt.clone().setY(H),.037);
 const latch=group('catch',race);
 latch.position.copy(left).y=H+.04;
 box(latch,yellow,.067,0,0,.19,.057,.085);

 const raceCurve=new T.CatmullRomCurve3(controls);
 const wallSamples=Math.ceil(raceCurve.getLength()/.88);
 for(const dir of [-1,1]){
   const g=dir===1?race:inner;
   let last=polar(throat-gap*dir);post(g,last);
   for(let i=1;i<=wallSamples;i++){
     const u=i/wallSamples;
     const t=raceCurve.getTangentAt(u),p=raceCurve.getPointAt(u);
     p.addScaledVector(V(t.z,0,-t.x),s*dir*half);
     rails(g,last,p,true);post(g,p);last=p;
   }
 }
 const gates=[group('paddock'),group('isolation')];
 for(const dir of [-1,1]){
   const pt=(x,d)=>V(x,0,zLane+dir*d*s);
   line(sort,pt(-end,half),pt(-3.75,half),false);
   line(sort,pt(-3.75,half),pt(-7.6,3.02),true);
   line(sort,pt(-7.6,3.02),pt(-12.56,3.02),false);
   line(sort,pt(-12.56,3.02),pt(-12.56,0),false,green);
   const gate=gates[dir>0?0:1];
   guides(sort,pt(-8.52,0),pt(-8.52,3.02),H+.46);
   line(gate,pt(-8.52,.09),pt(-8.52,2.93),false,steel,H,2);
   fill(gate,pt(-8.52,.09),pt(-8.52,2.93),H-.1,.067,.06,yellow);
   sign(sort,-10.45,H-.37,pt(0,dir>0?3.02:0).z+.084,dir>0?'PADDOCK':'QUARANTINE',dir>0?'#135236':'#8b5923',1.85);
 }
 line(sort,V(-6.65,0,zLane),V(-12.56,0,zLane),false);
 fork.position.set(-6.65,0,zLane);
 line(fork,V(0,0,0),V(2.8,0,0),false,green,H,2);
 rod(fork,yellow,V(0,H+.05,0),V(2.8,H+.05,0),.037);
 rod(fork,yellow,V(0,.26,0),V(2.8,H-.12,0),.024);
 for(const x of [-4.9,4.85]){
    line(safety,V(x,0,s*.1),V(x,0,s*1.1),false,green,1.14);
    rod(safety,yellow,V(x,1.19,s*.1),V(x,1.19,s*1.1),.048);
    sign(safety,x,1,s*.58,'EXIT','#0b6740',.8).rotation.y=PI/2;
 }
 for(const x of [-3.5,1.58]){
   const a=V(x,0,5.21*s),b=V(x+1.8,0,s*5.21);
   line(safety,a,b,false,green,1.03,1);
   rod(safety,yellow,a.setY(1.05),b.setY(1.05),.047);
 }
 sign(safety,-2.59,.65,s*5.21+.07,small?'B   SHEEP / GOATS':'A   CATTLE','#155039',1.51);
 // Guarded control bay on the staff side of the alley.
 const desk=group('operator');
 for(const x of [5.12,6.46])line(desk,V(x,0,1.53*s),V(x,0,2.8*s),false,green,1,1);
 line(desk,V(5.12,0,2.8*s),V(6.46,0,2.8*s),false,green,1,1);
 box(desk,dark,5.8,1.07,2.65*s,.83,.18,.36);
 for(let i=0;i<4;i++){
   const x=5.53+i*.18;
   rod(desk,i===3?yellow:green,V(x,1.16,2.65*s),V(x,1.22,2.65*s),.052);
 }
 sign(desk,5.8,.77,2.86*s,small?'GATES B':'GATES A','#155039',1.02);
 for(const g of [pen,race,inner,safety,sweep,arrival,fork,sort,backup,desk,ratchet,...gates])batch(g);
 contact(scene,0,zLane,small?4.2:5.45,small?1.88:2.36,.69,.012);
 contact(scene,0,0,10.04,3.15,.57,.011);
 function update(state,width){
   sweep.rotation.y=-s*state.angle;
   pawl.rotation.z=-state.pawl*.55;
   arrival.position.y=state.inlet*(H+.46);
   backup.position.y=state.anti*(H+.46);
   latch.rotation.z=Math.min(1,state.anti*10)*1.35;
   fork.rotation.y=state.fork*s*(small?.16:.245);
   inner.position.z=s*(2*half-width);
   for(let i=0;i<2;i++)gates[i].position.y=state.route===i?state.bay*(H+.46):0;
 }
 return {sample,update,herds,parts:{pen,race,sort,safety,sweep,arrival,fork,inner,backup,operator:desk,paddock:gates[0],isolation:gates[1]},z:zLane};
}
