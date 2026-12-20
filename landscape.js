import * as T from 'three';
import {createTerrain,siteRandom} from './terrain.js';
import pasture from './assets/pasture.jpg';
import concrete from './assets/slab.jpg';
export const V=(x,y,z)=>new T.Vector3(x,y,z);
export const PI=Math.PI;
export function canvasMap(w,h,fn){
  const c=document.createElement('canvas');c.width=w;c.height=h;
  fn(c.getContext('2d'),w,h);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
}
const shadow=canvasMap(128,128,ctx=>{
  const g=ctx.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'#251703bf');g.addColorStop(.5,'#2719046b');g.addColorStop(1,'#27190400');ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
});
export function contact(parent,x,z,w,d,opacity=.65,h=.012) {
  const plane=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map:shadow,transparent:true,opacity,depthWrite:false}));
  plane.position.set(x,h,z);plane.rotation.x=-PI/2;parent.add(plane);return plane;
}
export function mat(color, metalness=0, roughness=.76){return new T.MeshStandardMaterial({color,roughness,metalness})}
export const boxGeo=new T.BoxGeometry(), cylGeo=new T.CylinderGeometry(1,1,1,10);
export function mesh(root,g,m,p,s){
  const b=new T.Mesh(g,m); b.position.copy(p);b.scale.copy(s);b.castShadow=b.receiveShadow=true;root.add(b);return b;
}
export function box(root,m,x,y,z,w,h,d){return mesh(root,boxGeo,m,V(x,y,z),V(w,h,d))}
const up=V(0,1,0);
export function rod(root,m,a,b,r,geo=cylGeo){
 const ab=b.clone().sub(a);
 const piece=mesh(root,geo,m,a.clone().lerp(b,.5),V(r,ab.length(),r));piece.quaternion.setFromUnitVectors(up,ab.normalize());return piece;
}
// Combine repeated parts while retaining a distinct parent group for picking.
export function batch(parent){
 const parts=new Map();
 for(const item of parent.children.slice()){
  if(!item.isMesh || item.material.transparent)continue;
  const key=item.material.uuid+'-'+item.geometry.uuid+'-'+item.castShadow;
  if(!parts.has(key))parts.set(key,[]);
  parts.get(key).push(item);
 }
 for(const meshes of parts.values()){
  if(meshes.length<2)continue;const m=meshes[0];
  const inst=new T.InstancedMesh(m.geometry,m.material,meshes.length);
  inst.castShadow=m.castShadow;inst.receiveShadow=m.receiveShadow;
  meshes.forEach((obj,i)=>{obj.updateMatrix();inst.setMatrixAt(i,obj.matrix);parent.remove(obj)});
  parent.add(inst);
 }
 return parent;
}
function tile(url,x,y){
 const t=new T.TextureLoader().load(url);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(x,y);t.anisotropy=8;return t;
}
export function landscape(scene,renderer,land){
 const previous={environment:scene.environment,environmentIntensity:scene.environmentIntensity,background:scene.background,fog:scene.fog};
 const turf=tile(pasture,74,74);
 const terrain=createTerrain(land,turf);
 const env=canvasMap(512,256,(ctx,w,h)=>{
   let grad=ctx.createLinearGradient(0,0,0,h);
   for(const [n,c] of [[0,'#77a9ce'],[.42,'#d6eafd'],[.50,'#fffada'],[.52,'#6d7153'],[.56,'#88805f'],[.69,'#d7c9ac'],[1,'#b7ab94']])grad.addColorStop(n,c);
   ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);ctx.fillStyle='#ffffed';ctx.fillRect(280,60,80,55);
 });
 env.mapping=T.EquirectangularReflectionMapping;scene.environment=env;scene.environmentIntensity=.57;
 scene.background=env;scene.fog=new T.FogExp2(0xd7e0db,.008);
 const sky=new T.HemisphereLight(0xf0f7ff,0xe5cda7,.86);scene.add(sky);
 const sun=new T.DirectionalLight(0xfff1dd,2.86);sun.position.set(10,17,-9);sun.castShadow=true;
 Object.assign(sun.shadow.camera,{near:1,far:60,left:-21,right:21,top:19,bottom:-19});sun.shadow.camera.updateProjectionMatrix();
 sun.shadow.camera.layers.enable(1);sun.shadow.mapSize.set(3072,3072);sun.shadow.normalBias=.022;sun.shadow.bias=-.00013;
 sun.shadow.radius=2;scene.add(sun);
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 scene.add(terrain.ground);
 let disposed=false;
 return {
   ...terrain,sun,sky,
   dispose(){
     if(disposed)return;
     disposed=true;
     terrain.dispose();turf.dispose();
     sky.removeFromParent();sun.removeFromParent();sun.target.removeFromParent();sun.shadow.dispose();
     Object.assign(scene,previous);
     env.dispose();
   }
 };
}

// Site fixtures use module-local coordinates; land and lights are farm-wide.
export function createSite(scene,backdrop=true){
 const random=siteRandom();
 const pad=new T.Group();scene.add(pad);
 const dirt=mat(0x976e49);
 const slabMat=new T.MeshStandardMaterial({map:tile(concrete,5,3),roughness:.88,color:0xfffdf9});
 const border=mat(0xa09281),groove=mat(0x978b78), grate=mat(0x374044,.48),edge=mat(0x9eaaae,.52),paint=mat(0xffbf19),white=mat(0xfff8dd);
 box(pad,dirt,1,-.155,0,29.6,.045,17.65);
 box(pad,border,1,-.11,0,28.6,.2,16.7);
 const slab=new T.Mesh(new T.PlaneGeometry(28.6,16.7),slabMat);slab.rotation.x=-PI/2;slab.position.x=1;slab.receiveShadow=true;pad.add(slab);
 for(let q=-12;q<15;q+=3)box(pad,groove,q,-.001,0,.022,.004,16.7).castShadow=false;
 for(let q=-7.5;q<8;q+=3)box(pad,groove,1,-.001,q,28.6,.004,.018).castShadow=false;
 for(const s of [-1,1]){
   const z=s*5.6;
   box(pad,grate,-4.5,.001,z,16,.01,.2);
   for(let x=-12.48;x<3.5;x+=.062)box(pad,edge,x,.008,z,.029,.009,.19).castShadow=false;
   for(const dz of [-.11,.11])box(pad,edge,-4.5,.003,z+dz,16,.016,.025);
   for(const dz of [-1,1]){
     box(pad,paint,-.47,.004,s*3.25+dz*1.38,8.9,.007,.076).castShadow=false;
     for(let x=-3.7;x<3.7;x+=.55)box(pad,white,x,.004,s*3.25+dz*.8,.3,.008,.06).castShadow=false;
   }
   for(let x=-3.6;x<3.6;x+=.12)box(pad,groove,x,.002,s*3.25,.013,.006,1.25).castShadow=false;
   for(const x of [-4.2,3.36]) {
     const arrow=new T.Shape();
     arrow.moveTo(-.64,0);arrow.lineTo(-.08,.36);arrow.lineTo(-.08,.127);arrow.lineTo(.65,.127);arrow.lineTo(.65,-.127);arrow.lineTo(-.08,-.127);arrow.lineTo(-.08,-.36);arrow.closePath();
     const a=new T.Mesh(new T.ShapeGeometry(arrow),paint);a.rotation.x=-PI/2;a.position.set(x,.014,s*3.25);a.receiveShadow=true;pad.add(a);
   }
 }
 batch(pad);
 if(!backdrop)return;
 const nature=new T.Group();scene.add(nature);
 const wood=mat(0x6c543b),old=mat(0x93816b);
 for(const z of [-12,13,-29,34]){
   for(let i=-45;i<46;i+=3.2){
    box(nature,wood,i,.5,z,.14,1.46,.14);
    for(let y=.35;y<1.24;y+=.37)box(nature,old,i+1.60,y,z,3.2,.115,.055);
   }
 }
 for(const x of [-21,22])for(let i=-12;i<13;i+=2.5){
   box(nature,wood,x,.5,i,.14,1.46,.14);
   for(let y=.35;y<1.24;y+=.37)box(nature,old,x,y,i+1.25,.055,.115,2.5);
 }
 const leafTex=canvasMap(256,256,ctx=>{
  for(let i=0;i<350;i++){
   const a=random()*PI*2,r=Math.sqrt(random()),x=128+Math.cos(a)*r*108,y=128+Math.sin(a)*r*98;
   ctx.fillStyle='hsl('+(68+random()*24)+', '+(32+random()*18)+'%, '+(17+(256-y)*.113+random()*20)+'%)';
   ctx.beginPath();ctx.ellipse(x,y,6+random()*14,5+random()*4,a+random(),0,2*PI);ctx.fill();
  }
 });
 const plane=new T.PlaneGeometry(1,1);
 const foliage=[0x93b44a,0xadbc57,0x7da248].map(color=>new T.MeshLambertMaterial({color,map:leafTex,side:T.DoubleSide,alphaTest:.45}));
 const trunk=new T.CylinderGeometry(.58,1,1,7);
 function tree(x,z,h){
   const fork=V(x+.2,h*.44,z+.15);
   rod(nature,wood,V(x,-.2,z),fork,.054*h,trunk);
   const leaves=foliage[Math.floor(random()*3)];
   for(let i=0;i<9;i++){
     const a=i*2.4,r=h*(.14+random()*.36);
     const crown=V(x+Math.cos(a)*r,h*(1-r*.65/h+random()*.2),z+Math.sin(a)*r);
     const joint=fork.clone().lerp(crown,.53);joint.y-=.36;
     rod(nature,wood,fork,joint,.024*h,trunk);rod(nature,wood,joint,crown,.017*h,trunk);
     for(let j=0;j<13;j++){
       const p=crown.clone().add(V((random()-.5)*h*.4,(random()-.5)*h*.21,(random()-.5)*h*.33));
       const size=(.33+random()*.27)*h;
       const m=mesh(nature,plane,leaves,p,V(size,size*.77,1));
       m.rotation.set(random()*2-1,random()*6,random()*.7);
     }
   }
   if(Math.abs(x)+Math.abs(z)<39)contact(scene,x,z,1.35*h,h,.66,-.14);
 }
 for(const [x,z,h] of [[-13,-10.5,6.2],[-5,-18,7.7],[5.8,-12.5,5.6],[16,-9,6.6],[19,4,6.3],[15,11,4.2],[-17,8,5],[-15,-3,4.5],[-9,18.5,4]])tree(x,z,h);
 for(let i=0;i<50;i++){
  const a=2*PI*i/50,r=28+random()*25;tree(r*Math.cos(a),r*Math.sin(a),4+random()*7);
 }
 for(let i=0;i<290;i++){
   const x=random()*46-23,z=random()*27-13.5;
   if(x>-13.9&&x<16&&Math.abs(z)<9.2 || x>-11 && x<3.5 && z<0)continue;
   const h=.18+random()*.7;
   for(let j=0;j<4;j++){
     const m=mesh(nature,plane,foliage[i%3],V(x,h*.18-.18,z),V(h*1.6,h,1));m.rotation.set(-random(),random()*6,0);
   }
 }
 batch(nature);shadeShelter(scene);
}

// Open shade shelter at the pasture edge. The processing canopy is independent.
function shadeShelter(scene){
 const shed=new T.Group();
 shed.position.set(-3.9,0,-10.27);scene.add(shed);
 const green=mat(0x155e46,.28,.49),beam=mat(0x254a42,.45,.58),cream=mat(0xd6cdb4),edge=mat(0x498473,.44,.35),amber=mat(0xc28f47),sisal=mat(0x916a35);
 box(shed,cream,0,-.09,0,13.3,.19,3.33);
 box(shed,cream,-3.93,1.3,.25,4.73,2.67,1.95);
 for(let x=-6.22;x<-1.51;x+=.18)box(shed,cream,x,1.3,1.22,.026,2.61,.03);
 for(let i=0;i<4;i++){
    const x=-6.46+i*4.31;
    for(const s of [-1,1]){
       box(shed,beam,x,1.43,1.46*s,.143,2.86,.143);
       box(shed,cream,x,.16,1.46*s,.25,.32,.25);
       rod(shed,beam,V(x,2.08,1.46*s),V(x+(i<3?.61:-.61),2.61,1.46*s),.047);
    }
    box(shed,beam,x,2.57,0,.122,.19,3.2);
 }
 for(const s of [-1,1]){
    const pitch=s*.275;
    box(shed,beam,0,2.58,s*1.57,13.6,.2,.13);
    box(shed,green,0,2.928,s*.95,13.95,.115,2).rotation.x=pitch;
    for(let x=-6.92;x<6.96;x+=.202)box(shed,edge,x,3,s*.95,.041,.057,2.01).rotation.x=pitch;
    box(shed,green,0,2.636,s*1.92,14,.156,.072);
 }
 box(shed,beam,0,3.24,0,14,.097,.12);
 for(let i=0;i<4;i++)for(let j=0;j<(i<2?3:2);j++){
   const x=1.89+i*1.13,y=.26+j*.516;
   box(shed,amber,x,y,.01,1.096,.49,.69);
   for(const dx of [-.31,.31])box(shed,sisal,x+dx,y,.01,.023,.51,.703);
 }
 const sign=canvasMap(768,216,ctx=>{
    ctx.fillStyle='#eeecd8';ctx.fillRect(0,0,768,216);ctx.strokeStyle='#174d31';ctx.lineWidth=7;ctx.strokeRect(8,8,752,200);
    ctx.fillStyle='#174d31';ctx.textAlign='center';ctx.font='bold 87px Georgia';ctx.fillText('KENZA FARM',384,119);ctx.font='bold 29px Arial';ctx.fillText('L I V E S T O C K    O P E R A T I O N S',384,172);
 });
 box(shed,new T.MeshStandardMaterial({map:sign}),-4.19,1.54,1.27,3.72,1.046,.065);
 batch(shed);
 contact(scene,-3.9,-10.27,19.5,5.55,.82,.014);
}
