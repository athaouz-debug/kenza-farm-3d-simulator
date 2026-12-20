import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {V,PI,landscape} from './landscape.js';
import {Farm} from './core/farm.js';
import {createBudget,pixelRatio} from './core/render-budget.js';

// One WebGL context, navigation controller and frame scheduler across all sites.
export function createWorld(canvas,onMode,config){
 const scene=new T.Scene();
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'default'});
 const camera=new T.PerspectiveCamera(36,1,.055,210);
 const controls=new OrbitControls(camera,canvas);
 const terrain=landscape(scene,renderer,config.land);
 const farm=new Farm({scene,terrain,land:config.land,moveCamera});
 const budget=createBudget(config.rendering);
 const ray=new T.Raycaster();
 const listeners=new AbortController();
 const views={mode:'orbit',roof:false,labels:true,equipment:false,coverage:false,dimensions:false,focus:null};
 const {x=0,y=0,z=0,yaw=0}=config.center;
 const origin=V(x,y,z);
 const rotation=new T.Quaternion().setFromAxisAngle(V(0,1,0),yaw*PI/180);
 const home=xyz=>V(...xyz).applyQuaternion(rotation).add(origin);
 const sun=terrain.sun,lightOffset=sun.position.clone().applyQuaternion(rotation);
 scene.add(sun.target);
 sun.target.position.copy(origin);
 sun.position.copy(origin).add(lightOffset);
 for(let i=1;i<=4;i++){
   camera.layers.enable(i);ray.layers.enable(i);sun.shadow.camera.layers.enable(i);
 }
 renderer.shadowMap.autoUpdate=false;
 controls.maxPolarAngle=PI*.489;controls.minDistance=1.1;
 controls.enableDamping=true;controls.dampingFactor=.13;controls.zoomSpeed=1.05;
 let target=null,walkYaw=0,walkPitch=-.1,keys={},drag,interactiveUntil=0;
 function updateViewRange(){
   const diagonal=Math.hypot(farm.land.width,farm.land.depth);
   controls.maxDistance=Math.max(75,diagonal*1.7);
   camera.far=Math.max(210,diagonal*3);
   camera.updateProjectionMatrix();
   if(views.mode==='walk'&&farm.floorAt(camera.position.x,camera.position.z)==null)mode('walk');
 }
 updateViewRange();
 farm.on('land.resized',updateViewRange);
 function fit(top){
   const dist=Math.max((top?24.5:22.4),(top?32.5:31.7)/camera.aspect)/.65;
   const aim=home([.45,.62,.54]);
   const direction=(top?V(0,1,.0001):V(-.49,.79,1)).normalize().applyQuaternion(rotation);
   return [aim,aim.clone().addScaledVector(direction,dist)];
 }
 function go(aim,pos,instant=false){
    if(instant){controls.target.copy(aim);camera.position.copy(pos);camera.lookAt(aim);controls.update();target=null}
    else target={aim,pos};
 }
 function moveCamera(aim,eye,name){
    if(views.mode!=='orbit')mode('orbit');
    views.focus=name;
    go(aim,eye);
    onMode(views);
 }
 function mode(m,instant=false){
   views.mode=m;views.focus=null;
   controls.enabled=m!=='walk';controls.enableRotate=m!=='top';
   if(m==='walk'){
     target=null;camera.position.copy(home([-4.21,1.61,-1.6]));
     walkYaw=-1.28+yaw*PI/180;walkPitch=-.1;
   }else go(...fit(m==='top'),instant);
   onMode(views);
 }
 function zoom(factor){
   target=null;
   if(views.mode==='walk')walk(0,factor<1?-.57:.57);
   else camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target);
 }
 function resize(){
   const w=canvas.clientWidth,h=canvas.clientHeight;
   if(w&&h){
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
    renderer.setDrawingBufferSize(w,h,pixelRatio(config.rendering,w,h,window.devicePixelRatio||1));
   }
 }
 resize();
 const observer=new ResizeObserver(resize);
 observer.observe(canvas);
 mode('orbit',true);
 function project(p){
   p.project(camera);
   return {x:(p.x+1)*.5*canvas.clientWidth,y:(1-p.y)*.5*canvas.clientHeight,inView:p.z<1&&p.z>0};
 }
 const start=new T.Vector3(),end=new T.Vector3();
 function walk(dx,dz){
   const p=camera.position;
   if(dx||dz){
     start.copy(p);
     camera.translateX(dx);camera.translateZ(dz);
     end.copy(p);p.copy(start);
     for(let n=0;n<6;n++){
       const xx=p.x+(end.x-start.x)/6,zz=p.z+(end.z-start.z)/6;
       if(farm.floorAt(xx,p.z)!=null)p.x=xx;
       if(farm.floorAt(p.x,zz)!=null)p.z=zz;
     }
   }
   const y=farm.floorAt(p.x,p.z);
   if(y!=null)p.y=y+1.61;
 }
 function readCamera(cam,rt,pixels){
   const previous=renderer.getRenderTarget(),shadows=renderer.shadowMap;
   const {autoUpdate,needsUpdate}=shadows;
   try{
     shadows.autoUpdate=shadows.needsUpdate=false;
     renderer.setRenderTarget(rt);
     renderer.render(scene,cam);
     renderer.readRenderTargetPixels(rt,0,0,rt.width,rt.height,pixels);
   }finally{
     renderer.setRenderTarget(previous);
     shadows.autoUpdate=autoUpdate;
     shadows.needsUpdate=needsUpdate;
   }
 }
 function render(dt,time=performance.now()){
   if(views.mode==='walk'){
     camera.rotation.set(walkPitch,walkYaw,0,'YXZ');
     const dx=+(keys.KeyD||keys.ArrowRight||false)- +(keys.KeyA||keys.ArrowLeft||false);
     const dz=+(keys.KeyS||keys.ArrowDown||false)- +(keys.KeyW||keys.ArrowUp||false);
     walk(dx*dt*3,dz*dt*3);
   }else{
     if(target){
       const t=1-Math.exp(-dt*9.7);controls.target.lerp(target.aim,t);camera.position.lerp(target.pos,t);
       if(camera.position.distanceTo(target.pos)<.025){camera.position.copy(target.pos);controls.target.copy(target.aim);target=null}
     }
     controls.update();
   }
   // Keep the same high-resolution shadow frustum near the subject, even on
   // expanded land. Never stretch a single shadow texture over the entire farm.
   const subject=views.mode==='walk'?camera.position:controls.target;
   if(sun.target.position.distanceToSquared(subject)>18**2){
     sun.target.position.copy(subject);
     sun.position.copy(subject).add(lightOffset);
     farm.revision++;
   }
   scene.fog.density=views.mode==='walk'?.008:Math.min(.008,.55/camera.position.distanceTo(subject));
   renderer.shadowMap.needsUpdate=budget.shadow(time,farm.simulation.active,farm.revision,farm.simulation.stopped);
   renderer.render(scene,camera);
 }
 function pick(e){
   const b=canvas.getBoundingClientRect();
   ray.setFromCamera(new T.Vector2(2*(e.clientX-b.left)/b.width-1,1-2*(e.clientY-b.top)/b.height),camera);
   farm.pick(ray.intersectObjects(farm.picks,true));
 }
 const listen=(node,type,fn)=>node.addEventListener(type,fn,{signal:listeners.signal});
 listen(canvas,'pointerdown',e=>{
   target=null;drag={x:e.clientX,y:e.clientY,a:walkYaw,p:walkPitch};
   if(views.mode==='walk')canvas.setPointerCapture(e.pointerId);
 });
 listen(canvas,'pointermove',e=>{
   if(drag&&views.mode==='walk'){
     walkYaw=drag.a-(e.clientX-drag.x)*.005;walkPitch=T.MathUtils.clamp(drag.p-(e.clientY-drag.y)*.005,-1.46,1.46);
   }
 });
 listen(canvas,'pointerup',e=>{
   if(drag&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<4&&e.button===0)pick(e);
   drag=null;interactiveUntil=performance.now()+550;
 });
 listen(canvas,'pointercancel',()=>drag=null);
 listen(canvas,'wheel',()=>{target=null;interactiveUntil=performance.now()+550});
 listen(window,'keydown',e=>{if(!document.querySelector('dialog[open]'))keys[e.code]=true});
 listen(window,'keyup',e=>keys[e.code]=false);
 listen(window,'blur',()=>keys={});
 listen(document,'visibilitychange',()=>{keys={};budget.resume()});
 function frame(time,modal){
   if(document.hidden)return 0;
   return budget.frame(time,farm.simulation.active||views.mode==='walk'||target||drag||time<interactiveUntil,modal);
 }
 function dispose(){
   listeners.abort();observer.disconnect();controls.dispose();
   try{farm.dispose()}finally{renderer.dispose()}
 }
 return {views,mode,zoom,render,frame,readCamera,project,keys:()=>keys,camera,farm,dispose};
}
