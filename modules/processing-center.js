import {permitsMove} from '../gate-motion.js';
import * as T from 'three';
import { V,PI,createSite,contact } from '../landscape.js';
import { createLane } from '../lanes.js';
import { species, Run } from '../processing.js';
import { processingLinks } from './processing-links.js';

const clamp=n=>Math.max(0,Math.min(1,n));
const smooth=x=>{const t=clamp(x);return t*t*(3-2*t)};

// The processing center is one module. Its meshes, cameras, animation paths,
// navigation exclusions and overlay anchors all live in its local frame.
export function createProcessingCenter(ctx,{views,onSelect,readCamera,db,notify,pause,backdrop,providers={}}){
 const scene=ctx.root;
 createSite(scene,backdrop);
 let selectedB=1,selected=0;
 const vet=ctx.models.create('equipment.workstation');scene.add(vet.root);
 function applyRoof(){vet.roof.visible=views.roof;ctx.invalidate()}
 applyRoof();
 const lanes=[createLane(scene,false),createLane(scene,true)];
 const mark=(obj,i,key)=>ctx.selectable(obj,()=>onSelect(i<0?selected:i?selectedB:0,key));
 mark(vet.root,-1,'vet');
 lanes.forEach((l,i)=>{
    for(const [key,part] of Object.entries(l.parts))mark(part,i,key);
 });
 function animal(i,v){
   const a=ctx.models.create('animal.'+species[i],{variant:v});
   scene.add(a.root);
   a.shade=contact(a.root,0,0,i?1.62:3.14,i?.74:1.3,.69);
   return a;
 }
 const queue=lanes.map((l,j)=>l.herds.map(([x,z,yaw],k)=>{
    const a=animal(j===1&&k%2===1?2:j,1+k);
    a.root.position.set(x,0,z*(j?1:-1));a.root.rotation.y=yaw*(j?1:-1);
    return a;
 }));
 const stations=species.map((name,i)=>{
    const j=i?1:0,station=ctx.models.create('station.'+name);
    station.root.position.z=lanes[j].z;scene.add(station.root);
    for(const [key,part] of Object.entries(station.parts))mark(part,j,key);
    const a=animal(i,0);mark(a.root,j,'animal');
    return {...station,animal:a,dist:0,last:null,time:0};
 });
 const workers=[0,1].map(i=>{
    const worker=ctx.models.create('staff.worker',{variant:i});
    scene.add(worker.root);contact(worker.root,0,0,.92,.68,.72);
    worker.root.traverse(o=>o.layers.set(1));mark(worker.root,i,'worker');return worker;
 });
 const operators=lanes.map((lane,j)=>{
   const worker=ctx.models.create('staff.worker',{variant:j});
   scene.add(worker.root);
   worker.root.position.set(5.8,0,j?2.13:-2.13);
   worker.root.rotation.y=j?PI:0;
   worker.root.traverse(o=>o.layers.set(1));
   contact(worker.root,0,0,.92,.68,.72);mark(worker.root,j,'operator');
   return worker;
 });
 const frames=[0,1,2].map(()=>{const c=document.createElement('canvas');c.width=360;c.height=240;return c});
 const w=360,h=240,rt=new T.WebGLRenderTarget(w,h,{samples:2});
 rt.texture.colorSpace=T.SRGBColorSpace;
 const pixels=new Uint8Array(w*h*4),rgba=new ImageData(w,h);
 function feed(i,view){
   const cam=stations[i].cameras[view];
   readCamera(cam,rt,pixels);
   for(let y=0;y<h;y++)rgba.data.set(pixels.subarray(y*w*4,(y+1)*w*4),(h-y-1)*w*4);
   frames[view].getContext('2d').putImageData(rgba,0,0);return frames[view];
 }
 function snapshot(i){
    const station=stations[i],a=station.animal.root;
    const original=[a.position.clone(),a.rotation.clone(),a.visible,station.root.visible,a.scale.clone()];
    const alt=stations[i===1?2:1];
    const restore=[alt.root.visible,alt.animal.root.visible];
    try{
      a.position.set(0,.055,i?3.25:-3.25);a.rotation.y=0;a.visible=station.root.visible=true;
      if(i)alt.root.visible=alt.animal.root.visible=false;
      a.scale.setScalar(.975);station.animal.animate(2.22,0,true);
      return [0,1,2].map(v=>feed(i,v).toDataURL('image/jpeg',.87));
    }finally{
      a.scale.copy(original[4]);a.position.copy(original[0]);a.rotation.copy(original[1]);
      a.visible=original[2];station.root.visible=original[3];
      alt.root.visible=restore[0];alt.animal.root.visible=restore[1];
    }
 }

 ctx.cleanup(()=>rt.dispose());
 let report;
 const runs=species.map((kind,i)=>{
   const hw=ctx.device(kind,{provider:providers[kind],small:i!==0,render:view=>feed(i,view)});
   const run=new Run(i,hw,db,notify,(...args)=>report(...args));
   const {sample}=lanes[i?1:0];
   run.gateClear=(step,from,to)=>{
     if(step>2&&step!==10)return true;
     return permitsMove(i!==0,step,sample(step,from,run.isolate),sample(step,to,run.isolate));
   };
   return run;
 });
 const tracks=runs.map((run,i)=>ctx.track(species[i],run));
 report=processingLinks(ctx,runs,db);
 function select(i){
   if(i&&i!==selectedB){pause(tracks[selectedB]);selectedB=i}
   selected=i;
   ctx.invalidate();
 }
 function present(dt){
   const bIndex=selectedB;
   for(let i=1;i<=2;i++)stations[i].root.visible=stations[i].animal.root.visible=i===bIndex;
   for(const i of [0,bIndex]){
     const j=i?1:0, lane=lanes[j],station=stations[i],r=runs[i],step=r.step,t=r.fraction,sgn=j?1:-1;
     const pose=lane.sample(step,t,r.isolate),animT=pose.u;
     const a=station.animal;
     const ground=Math.min(smooth((i?1.3:1.98)-Math.abs(pose.x)),1);
     a.root.position.set(pose.x,.055*ground,pose.z);a.root.rotation.y=pose.yaw;
     if(station.last){
       const d=station.last.distanceTo(a.root.position);
       if(d<1)station.dist+=d;
     }
     (station.last??=new T.Vector3()).copy(a.root.position);
     if(!r.stopped)station.time+=dt*(r.playing?r.speed:1);
     const isMoving=r.playing&&(step<3||step===10)&&animT>0&&animT<1;
     const changingTag=step===8&&r.action==='tag'&&r.elapsed%2.5<1.23;
     a.animate(station.time,isMoving?Math.min(1,(step===0?animT:1)*10,(step===10||step===2?(1-animT):1)*12):0,!changingTag,station.dist);
     const secured=step<4?0:step===4?smooth(t*1.5):step<9?1:step===9?1-smooth(t*1.65):0;
     const {entry:entryOpen,exit:exitOpen}=pose;
     station.update({secured,entryOpen,exitOpen,weight:r.kg,stable:r.saved&&!r.position.empty,identified:!!r.tag&&!r.position.empty,flashing:r.flash>0,coverage:views.coverage,width:r.width});
     lane.update(pose,r.width);
     const operating=step===0||step===1||step===9||step===10||step===11;
     operators[j].animate(station.time,operating?'console':'idle',t,!!j);
     vet.setWeight?.(j?'B':'A',r.kg,r.record?.id||'—');
     const worker=workers[j];
     let action=step===8?r.action:step===4&&r.locked?'secure':step===9&&r.released?'release':'idle';
     const progress=step===8?(r.elapsed%2.5)/2.5:t;
     const approach=step<3?0:step===3?smooth(t):step<9?1:step===9?1-smooth((t-.4)/.6):0;
     const x=-.42-(action==='tag'&&!j?.4*Math.sin(progress*PI):0);
     worker.root.position.set(x-.88*(1-approach),0,lane.z-sgn*((j?.79:.9)+.27*(1-approach)));
     worker.root.rotation.y=j?PI:0;
     if(step===3||step===9&&t>.4)action='walk';
     worker.animate(station.time,action,progress,!!j);
     queue[j].forEach((other,k)=>{
       if(k===queue[j].length-1){
          other.root.visible=step!==0||t>.84;
          other.root.position.x=15.55+((step===0)?1.1*(1-smooth((t-.84)/.16)):0);
       }
       other.animate(station.time*.74+10.7*k,0,true);
     });
   }
 }
 function focus(key,i=selected){
    const z=i?3.25:-3.25,s=i?1:-1,mid=V(0,i?.64:1.14,z);
    const targets={
      arrival:[V(13.5,1,s*4),V(4.6,3.35,4.7)],backup:[V(5.29,1,s*(i?4.09:4.47)),V(-2,3.5,4.3)],
      operator:[V(5.8,1,s*2.2),V(-2.6,2.8,-s*3.6)],
      pen:[V(9.55,.44,s*4),V(-3.8,7.75,8.6)],sweep:[V(10,1,s*4),V(-5.7,4.8,6.8)],
      race:[V(4.95,.65,z+.74*s),V(-3.12,4.25,6.44)],
      sort:[V(-7.93,.4,z),V(-2.45,6.6,8.6)],safety:[V(-3.8,.59,s*4.35),V(-3.7,2.88,4.5)],
      vet:[V(0,1.15,0),V(-s*2.06,1.65,s*3.35)],roof:[V(0,1.65,0),V(-9,7,13)],
      worker:[V(-.46,i?.88:1.12,z-s*.62),V(-2.15,i?1.64:1.72,-s*2.07)],
      scale:[V(i?.69:1.09,i?1.25:1.49,z+(i?.90:1.17)),V(-.69,.56,i?2.15:1.08)],
      camera:[mid,V(-3.6,3.72,6.2)],rfid:[V(i?.82:1.35,i?.77:1.33,z+(i?.5:.76)),V(i?.88:1.15,.23,i?.93:1.04)],
      chute:[mid,(i?V(-2.95,1.34,3.85):V(-4.24,2.83,4.68))],
      animal:[stations[i].animal.root.position.clone().add(V(0,i?.6:1,0)),V(-3,2.05,4.5)]
    };
    const [aim,delta]=targets[key]||targets.chute;
    if(key==='roof'){views.roof=true;applyRoof()}
    else if(views.roof&&!['sort','sweep','pen'].includes(key)){views.roof=false;applyRoof()}
    ctx.focus(aim.toArray(),delta.toArray(),key);
 }
function anchors(){
 const index=selected,bIndex=selectedB;
 const {labels,dimensions,equipment}=views;const a=[];
 if(labels)for(const i of (index?[bIndex,0]:[0,bIndex])){
   const z=i?3.25:-3.25;
   a.push([i?1.3:-.7,i?1.48:2.28,z,'Lane '+(i?'B':'A')+' · '+(i?'Sheep & goats':'Cattle'),'pin-'+i,i===index?'current':'']);
 }
 if(equipment){
   for(const [x,y,z,text,id] of [[10,1.52,-4,'Cattle pen','pen'],[10,1.48,4,'Sweep gate','sweep'],[-8.45,1.7,-3.25,'Sorting gates','sort'],[-3.28,1.6,0,'Vet station','vet'],[4.9,1.08,4.2,'Curved passage','race'],[2.57,1.82,-3.48,'RFID reader','rfid'],[-3.3,1.8,3.4,'Front camera','camera']]){
    if(dimensions&&['pen','sweep'].includes(id))continue;
    a.push([x,y,z,text,'look-'+(z>0?1:0)+'-'+id,'part']);
   }
 }
 if(dimensions){
   a.push([10,1.42,-4,'Ø 7.44 m','look-0-pen','dim'],[10,1.08,4,'Ø 6.26 m','look-1-pen','dim'],[0,.16,8.3,'28.6 m slab','dimensions','dim'],[-12.8,1.1,0,'16.7 m','dimensions','dim']);
 }

 return a;
 }
 return {gateState:r=>lanes[r.i?1:0].sample(r.step,r.fraction,r.isolate),runs,tracks,select,feed,snapshot,present,focus,anchors,applyRoof,
    floorAt(x,z){if(Math.abs(z)<=8.3&&x>=-13.32&&x<=15.3)return 0},
    blocked(x,z){
      if(x< -13.32||x>16.3||Math.abs(z)>8.3)return false;
     const v=Math.abs(z);
     if(x>5&&x<6.56&&v>1.4&&v<2.97)return true;
     if(Math.abs(x)<3.83&&v<1.03)return true;
     if(Math.abs(Math.abs(x)-4.9)<.18&&v<1.26)return true;
     if(x< -3.65&&x> -12.82&&Math.abs(v-3.25)<Math.min(3.18,.78+(-x-3.65)*.68))return true;
     if(x>=-3.65&&x<7.25&&Math.abs(v-3.25-Math.max(0,x-3.36)*.55)<(z<0?.9:.7))return true;
     if(Math.hypot(x-10,v-4)<(z<0?3.94:3.35)||x>12&&Math.abs(v-4)<1.16)return true;
     if((x> -3.7&&x< -1.5||x>1.38&&x<3.6)&&Math.abs(v-5.21)<.18)return true;
      return false;
    }
 };
}
