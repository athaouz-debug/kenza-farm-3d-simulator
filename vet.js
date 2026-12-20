import * as THREE from 'three';

// Static details are welded into material batches per rigid body. A worker's
// elbow, for example, moves as a joint without giving every seam a draw call.
const V = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
const UP = V(0,1,0);
const PI = Math.PI;
const materials = {
  solid: new THREE.MeshStandardMaterial({vertexColors:true,roughness:.78}),
  metal: new THREE.MeshStandardMaterial({vertexColors:true,roughness:.37,metalness:.46}),
  enamel: new THREE.MeshStandardMaterial({vertexColors:true,roughness:.45,metalness:.17}),
  luminous: new THREE.MeshBasicMaterial({vertexColors:true})
};
const unitBox = new THREE.BoxGeometry();
const unitSphere = new THREE.SphereGeometry(1,16,12);
const unitTube = new THREE.CylinderGeometry(1,1,1,12);
const unitLowSphere = new THREE.SphereGeometry(1,10,7);
function node(parent,name,x=0,y=0,z=0) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x,y,z);
  if (parent) parent.add(g);
  return g;
}
function shape(parent,finish='solid') {
  const v=[],n=[],c=[],ix=[];
  const mat = new THREE.Matrix4(), norm = new THREE.Matrix3(), p = V(), tint = new THREE.Color();
  function add(geo,x,y,z,w,h,d,col,rotation) {
    const q = rotation?.isQuaternion ? rotation : new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rotation || [])));
    mat.compose(V(x,y,z),q,V(w,h,d));
    norm.getNormalMatrix(mat);
    tint.set(col);
    const start = v.length/3;
    const {position,normal} = geo.attributes;
    for(let i=0;i<position.count;i++) {
      p.fromBufferAttribute(position,i).applyMatrix4(mat);
      v.push(p.x,p.y,p.z);
      p.fromBufferAttribute(normal,i).applyMatrix3(norm).normalize();
      n.push(p.x,p.y,p.z);
      c.push(tint.r,tint.g,tint.b);
    }
    if (geo.index) {
      for(const j of geo.index.array) ix.push(start+j);
    } else {
      for(let j=0;j<position.count;j++) ix.push(start+j);
    }
  }
  function bar(a,b,r,col,depth) {
    const start=V(...a), end=V(...b);
    const center=start.clone().lerp(end,.5);
    const vec=end.sub(start), l=vec.length();
    add(depth?unitBox:unitTube,center.x,center.y,center.z,r,l,depth||r,col,
      new THREE.Quaternion().setFromUnitVectors(UP,vec.normalize()));
  }
  function loft(rows,col,segments=18) {
    // A series of horizontal oval sections [y, half width, half depth, z, x].
    const points=[],triangles=[];
    for(let j=0;j<rows.length;j++) {
      const [y,w,d,z=0,x=0]=rows[j];
      for(let k=0;k<segments;k++){
        const theta=k*PI*2/segments, i=j*segments+k, next=j*segments+(k+1)%segments;
        points.push(x+w*Math.cos(theta),y,z+d*Math.sin(theta));
        if (j>0) triangles.push(i-segments,i,next,next,next-segments,i-segments);
      }
    }
    for(let k=1,t=(rows.length-1)*segments;k<segments-1;k++) triangles.push(0,k,k+1,t,t+k+1,t+k);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    g.setIndex(triangles);
    g.computeVertexNormals();
    add(g,0,0,0,1,1,1,col);
  }
  return {
    add,bar,loft,
    box:(...args)=>add(unitBox,...args),
    oval:(...args)=>add(unitSphere,...args),
    bead:(...args)=>add(unitLowSphere,...args),
    tube:(...args)=>add(unitTube,...args),
    done:()=>{
      if (!v.length) return;
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(v,3));
      geo.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));
      geo.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
      geo.setIndex(ix);
      const mesh=new THREE.Mesh(geo,materials[finish]);
      mesh.name = parent.name+' • '+finish;
      mesh.castShadow=mesh.receiveShadow=finish!=='luminous';
      parent.add(mesh);
      return mesh;
    }
  };
}

function placard(parent,x,y,z,w,h,angle,draw,lit=false) {
  if (typeof document==='undefined') return;
  const canvas=document.createElement('canvas');
  canvas.width=768;
  canvas.height=Math.round(768*h/w);
  const ctx=canvas.getContext('2d');
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  const material=lit?new THREE.MeshBasicMaterial({map}):new THREE.MeshStandardMaterial({map,roughness:.72});
  const panel=new THREE.Mesh(new THREE.PlaneGeometry(w,h),material);
  panel.position.set(x,y,z);
  panel.rotation.y=angle;
  parent.add(panel);
  function update(...params) {
    ctx.save();
    draw(ctx,canvas.width,canvas.height,...params);
    ctx.restore();
    map.needsUpdate=true;
  }
  update();
  return update;
}

function acacia(ctx,x,y,scale,color) {
  ctx.save(); ctx.translate(x,y);ctx.scale(scale,scale);
  ctx.fillStyle=color;
  ctx.beginPath();
  ctx.moveTo(-8,39);ctx.lineTo(-3,29);ctx.lineTo(-4,10);ctx.lineTo(-31,-9);
  ctx.lineTo(-26,-12);ctx.lineTo(-1,2);ctx.lineTo(13,-17);
  ctx.lineTo(15,-13);ctx.lineTo(5,4);ctx.lineTo(32,-9);
  ctx.lineTo(34,-5);ctx.lineTo(5,10);ctx.lineTo(5,30);ctx.lineTo(11,39);ctx.fill();
  for(const [u,v,r,s] of [[0,-21,35,15],[19,-19,24,12],[-34,-13,20,10],[34,-11,21,10],[-15,-11,15,13],[2,-10,20,7],[13,-29,14,9],[-16,-27,14,9],[0,39,33,2]]) {
    ctx.beginPath(); ctx.ellipse(u,v,r,s,0,0,PI*2); ctx.fill();
  }
  ctx.restore();
}
function brand(ctx,w,h) {
  ctx.fillStyle='#f8f6ea';ctx.fillRect(0,0,w,h);
  acacia(ctx,85,h*.48,Math.min(h/102,1.23),'#104d32');
  ctx.textBaseline='middle';
  ctx.fillStyle='#0c482e';ctx.font='bold '+Math.round(h*.52)+'px Georgia, serif';
  ctx.fillText('KENZA FARM',173,h*.389,w-196);
  ctx.fillStyle='#42614f';ctx.font='600 '+Math.round(h*.169)+'px Arial, sans-serif';
  ctx.fillText('L I V E S T O C K    •    V E T E R I N A R Y    S T A T I O N',176,h*.777,w-208);
}

const steel=0xb8c4c4, darkSteel=0x414d4c, graphite=0x243334, pale=0xe4e6df;
const frame=0x153e35, green=0x1b6248, trim=0x194c3e;
const safety=0xecad32,light=0xfff7dc;

function buildRoof(parent) {
  const roof=node(parent,'Protective canopy');
  const shell=node(roof,'Sheeting and gutters');
  const clad=shape(shell,'enamel'), rivets=shape(shell,'metal');
  const work=shape(roof,'metal'), paint=shape(roof,'enamel'), lights=shape(roof,'luminous');
  const eave=3.65, run=5.1, rise=1.13, pitch=Math.atan(rise/run);
  const slope=Math.hypot(rise,run), peak=eave+rise;
  const px=4.77,pz=4.71;
  for (const s of [-1,1]) {
    for(const k of [-1,1]){
      const x=s*px, z=k*pz;
      work.box(x,.025,z,.35,.05,.35,darkSteel);
      for(const dx of [-.126,.126])for(const dz of [-.126,.126])work.tube(x+dx,.068,z+dz,.018,.045,.018,steel);
      paint.box(x,1.79,z,.16,3.55,.16,frame);
      paint.box(x,.19,z,.185,.27,.185,graphite);
      for(let i=0;i<3;i++) paint.box(x,.45+.156*i,z,.163,.079,.163,safety);
      work.box(x,3.34,z,.171,.25,.171,darkSteel);
      for(const dir of [0,1]){
        paint.bar([x,2.69,z],[x-(1-dir)*s*.92,3.525,z-dir*k*.92],.104,frame,.104);
      }
      for(const t of [2.67,2.74,3.41]) {
        work.bar([x-.095,t,z],[x+.095,t,z],.018,steel);
        work.bar([x,t,z-.095],[x,t,z+.095],.018,steel);
      }
    }
    paint.box(0,3.525,s*pz,9.83,.172,.149,trim);
    // Folded sheet profile and raised ribs running from ridge to eaves.
    clad.box(0,eave+rise*.5,s*run*.5,2*run,.051,slope,green,[pitch*s,0,0]);
    for(let i=0;i<=40;i++) {
      const x=-5.078+i*10.156/40;
      clad.box(x,eave+rise*.5+.042,s*(run*.5+.009),.037,.047,slope,0x1c6249,[pitch*s,0,0]);
      if(i%2===0) for(const v of [.355,4.77]) {
        rivets.bead(x,peak-v*rise/run+.079,s*v,.012,.009,.012,steel);
      }
    }
    for(let p=0;p<6;p++){
      const z=.15+p*.935;
      clad.box(0,peak-z*rise/run-.087,s*z,10.115,.098,.071,trim,[pitch*s,0,0]);
    }
    // Deep green flashing, gutter and two downpipes.
    clad.box(0,eave-.053,s*run,10.28,.14,.06,trim);
    clad.box(0,eave-.09,s*5.164,10.28,.042,.113,0x12392f);
    clad.box(0,eave-.049,s*5.223,10.28,.116,.025,trim);
    const x=px-.034;
    clad.bar([x,eave-.11,s*5.156],[x,eave-.33,s*4.876],.049,trim);
    clad.tube(x,1.72,s*4.876,.049,3.30,.049,trim);
    for(const y of [.32,1.61,3.15])rivets.tube(x,y,s*4.876,.055,.058,.055,steel);
    clad.bar([x,.09,s*4.876],[x,.052,s*5.17],.048,trim);
    // Signage faces both ends so it reads correctly when orbiting.
    clad.box(5.035*s,3.99,0,.108,.714,3.69,frame);
    placard(shell,5.093*s,3.99,0,3.57,.624,s*PI/2,brand);
  }
  for(let x of [-px,0,px]){
    paint.box(x,3.523,0,.13,.139,9.547,frame);
    paint.box(x,4.067,0,.097,1,.091,trim);
    for(let s of [-1,1]){
      paint.bar([x,peak-.167,0],[x,eave-.103,s*4.91],.131,frame,.126);
      for(let i=0;i<3;i++) {
        const z=i*1.30;
        paint.bar([x,3.554,z*s],[x,peak-.186-(z+1.3)*rise/run,s*(z+1.3)],.071,trim,.071);
        const h=peak-.186-(z+1.3)*rise/run-3.54;
        paint.box(x,3.54+h*.5,s*(z+1.3),.065,h,.068,trim);
      }
      if(Math.abs(x)>1) clad.box(s*5.077,peak-rise*.5-.055,x<0?run*.5:-run*.5,.092,.16,slope,trim,[-Math.sign(x)*pitch,0,0]);
    }
  }
  clad.box(0,peak+.042,0,10.32,.116,.245,trim);
  for(let z of [-3.21,3.21]) paint.box(0,3.618,z,9.61,.069,.073,trim);
  for(let x of [-2.39,2.39]){
    for(let z of [-3.21,-1.17,1.17,3.21]){
      work.box(x,3.597,z,1.073,.027,.038,darkSteel);
      for(let d of [-.51,.51]) work.tube(x+d,3.492,z,.011,.214,.011,darkSteel);
      work.box(x,3.394,z,1.469,.076,.172,darkSteel);
      lights.box(x,3.34,z,1.393,.048,.136,light);
    }
    work.box(x,3.597,0,.033,.043,6.524,darkSteel);
  }
  work.done();paint.done();lights.done();
  clad.done();rivets.done();
  return {roof,cladding:[shell]};
}

function screen(lane) {
  return (ctx,w,h,kg,id)=>{
    const value = typeof kg === 'number' && kg > 0 ? kg.toFixed(lane==='A'?1:2)+' kg':'—';
    ctx.fillStyle='#eff4ee';ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#0a432f'; ctx.fillRect(0,0,w,79);
    acacia(ctx,48,40,.55,'#eef3df');
    ctx.fillStyle='#eff6ef';ctx.font='bold 31px Arial';ctx.fillText('KENZA FARM',90,51);
    ctx.textAlign='right';ctx.font='bold 22px Arial';ctx.fillText('SIMULATION   /   LANE '+lane,w-25,49);
    ctx.textAlign='left';
    ctx.fillStyle='#142d28';ctx.font='bold 46px Arial';ctx.fillText(id||'Awaiting RFID',33,155,380);
    ctx.font='24px Arial';ctx.fillStyle='#4c705d';
    ctx.fillText(lane==='A'?'Cattle':'Sheep & goats',36,194);
    ctx.fillStyle='#0e6142';ctx.textAlign='right';ctx.font='bold 53px Arial';ctx.fillText(value,w-28,165);
    ctx.textAlign='left';ctx.fillStyle='#fff';ctx.fillRect(23,230,w-46,182);
    ctx.fillStyle='#4c705d';ctx.font='bold 19px Arial';ctx.fillText('REFERENCE TREND',39,257);
    for(let i=0;i<4;i++) {ctx.fillStyle='#e5ebe8';ctx.fillRect(39,282+34*i,w-78,2);}
    ctx.beginPath();
    const data=lane==='A'?[3,12,10,23,30,32,43,50,48,62,80]:[4,9,19,30,29,38,49,40,61,70,79];
    for(let i=0;i<data.length;i++) ctx.lineTo(52+66*i,385-data[i]*1.2);
    ctx.strokeStyle='#197653';ctx.lineWidth=6;ctx.stroke();
    ctx.fillStyle='#197653';ctx.beginPath();ctx.arc(712,385-data[10]*1.2,9,0,2*PI);ctx.fill();
  };
}

function workface(parent,lane) {
  const base=node(parent,'Shared workstation • '+lane);
  if(lane==='A') base.rotation.y=PI;
  const body=shape(base,'enamel'),st=shape(base,'metal'),led=shape(base,'luminous');
  const white=0xe9e8de, shade=0xcad3cc, counter=0xb1bebb;
  const teal=0x426f65, black=0x182326, amber=0x995324;
  // Powder-coated, lockable storage below stainless work surfaces.
  body.box(0,.092,.337,7.05,.184,.566,graphite);
  body.box(0,.526,.373,7.23,.76,.638,darkSteel);
  for(let j=-4;j<=4;j++){
    const x=j*.80, drawers=j===-2||j===1||j===2;
    const shadeColor=j===-4?0xcfdbd7:j===-3||j===3?teal:white;
    const n=drawers?4:1, h=.745/n;
    for(let k=0;k<n;k++){
      const y=.148+(k+.5)*h;
      body.box(x,y,.714,.783,h-.012,.053,shadeColor);
      const handleY=y+h/2-.073;
      st.box(x,handleY,.768,.27,.02,.029,steel);
      for(let d of [-1,1])st.box(x+.116*d,handleY,.753,.035,.025,.026,steel);
      if(drawers){
        body.box(x-.253,y,.743,.117,.041,.008,0x839691);
        body.box(x-.253,y,.748,.104,.03,.004,0xf5eedb);
      }else{
        st.bar([x+.315,handleY,.733],[x+.315,handleY,.752],.018,steel);
        body.box(x+.315,handleY,.754,.003,.013,.003,graphite);
      }
    }
  }
  // Fridge, digital thermometer, and lower grille.
  body.box(-3.2,.792,.75,.334,.112,.025,black);
  led.box(-3.251,.798,.769,.155,.056,.012,0x53becc);
  for(let d=0;d<3;d++)body.box(-3.132+d*.031,.803,.769,.021,.027,.01,pale);
  for(let d=0;d<4;d++)body.box(-3.2,.204+d*.029,.742,.589,.013,.009,darkSteel);
  body.box(0,.917,.432,7.344,.034,.756,0x566964);
  st.box(-.892,.946,.431,5.565,.043,.773,counter);
  st.box(3.28,.946,.431,.791,.043,.773,counter);
  st.box(2.388,.946,.169,.997,.043,.238,counter);
  st.box(2.388,.946,.767,.997,.043,.103,counter);
  // Rounded sink lip, rail-mounted mixer and tap.
  st.box(2.385,.938,.505,.989,.025,.43,0x839292);
  for(let d of [-1,1]){
    st.box(2.385+d*.494,.961,.503,.031,.028,.444,steel);
    st.box(2.385,.961,.505+.219*d,1.006,.028,.031,steel);
  }
  st.tube(2.385,.953,.447,.055,.008,.055,0x425153);
  st.tube(2.385,1.125,.18,.031,.318,.031,steel);
  for(let i=0;i<10;i++){
    const arc=t=>[2.385,1.28+.117*Math.sin(t*PI/10),.305-.125*Math.cos(t*PI/10)];
    st.bar(arc(i),arc(i+1),.022,steel);
  }
  st.tube(2.385,1.244,.43,.024,.086,.024,steel);
  for (const d of [-1,1]){
    st.tube(2.385+d*.173,1.018,.18,.037,.106,.037,steel);
    body.tube(2.385+d*.173,1.081,.18,.042,.026,.042,d>0?0x2a77a3:0xa34838);
  }
  function vial(x,y,z,r,h,col,cap) {
    body.tube(x,y+h*.374,z,r,h*.746,r,col);
    body.bead(x,y+h*.732,z,r,h*.125,r,col);
    body.tube(x,y+h*.888,z,r*.505,h*.21,r*.505,col);
    body.tube(x,y+h*.94,z,r*.695,h*.127,r*.695,cap);
    body.tube(x,y+h*.426,z,r*1.015,h*.353,r*1.015,white);
    body.tube(x,y+h*.329,z,r*1.024,h*.053,r*1.024,cap);
  }
  // Sterile supplies and lockable upper medicine cabinet.
  body.box(-2.48,1.606,.212,2.24,.789,.335,trim);
  for(let k=0;k<2;k++){
    const x=-3.304+k*.567;
    body.box(x,1.617,.378,.552,.737,.053,white);
    st.box(x+(k===0?.211:-.211),1.62,.43,.024,.171,.037,steel);
  }
  body.box(-3.348,1.64,.408,.263,.263,.009,green);
  body.box(-3.348,1.64,.418,.194,.061,.013,white);
  body.box(-3.348,1.64,.418,.061,.194,.013,white);
  for(let k=0;k<2;k++){
    const y=1.237+k*.35;
    body.box(-1.902,y+.166,.386,1.018,.329,.038,0x38594e);
    st.box(-1.902,y,.48,1.031,.028,.201,steel);
    for(let i=0;i<7;i++){
      const x=-2.325+i*.14;
      if(k===1||i<4)vial(x,y+.012,.474,.052,(i%3===0?.23:.172),k?amber:0xe4d7b8,[0x317296,0xc15748,0x87a967][i%3]);
      else for(let j=0;j<3;j++) body.box(x,y+.055+j*.076,.464,.136,.072,.135,j===1?0xd49946:0x75adbe);
    }
  }
  // Cold box and sharps bin on the preparation end.
  body.box(-2.893,1.134,.448,.808,.325,.501,0x588aa0);
  body.box(-2.893,1.309,.448,.84,.067,.528,0xdde5dc);
  body.box(-2.893,1.155,.705,.159,.04,.017,white);
  body.box(-2.893,1.155,.705,.04,.159,.017,white);
  body.box(-1.917,1.119,.446,.235,.30,.194,safety);
  body.box(-1.917,1.285,.446,.251,.049,.212,0xbb4028);
  body.box(-1.917,1.309,.446,.091,.017,.079,black);
  body.box(-1.917,1.129,.545,.154,.085,.009,white);
  for(let i=0;i<3;i++)vial(-1.556+.155*i,.968,.486,.06,.249-.041*i,amber,i===2?0xd65947:0x5083a7);
  vial(1.635,.968,.331,.087,.307,0xc7d9ce,teal);
  st.box(1.637,1.303,.39,.038,.035,.168,white);
  // Double-sided computer and communication hub.
  st.box(0,.994,.323,.416,.039,.215,graphite);
  st.box(0,1.183,.299,.076,.401,.066,graphite);
  body.box(0,1.404,.348,.94,.577,.081,black);
  led.bead(.397,1.14,.392,.009,.006,.005,0x71df93);
  const update=placard(base,0,1.406,.391,.899,.517,0,screen(lane),true);
  body.box(0,.994,.651,.629,.037,.197,black);
  for(let i=0;i<5;i++)for(let j=0;j<17;j++){
    if(i===4&&Math.abs(j-8)<3)continue;
    body.box((j-8)*.036,1.018,.584+i*.033,.031,.017,.029,0x536062);
  }
  body.box(0,1.018,.716,.176,.017,.029,0x697573);
  body.box(.492,.972,.624,.236,.007,.248,0x536365);
  body.oval(.495,.985,.61,.046,.031,.075,black);
  body.box(.868,1.209,.348,.266,.479,.462,graphite);
  body.box(.868,1.209,.584,.225,.441,.019,0x152529);
  for(let i=0;i<9;i++)body.box(.868,1.045+.022*i,.595,.169,.007,.004,0x3b4c4a);
  led.box(.869,1.367,.598,.032,.013,.004,0x66d0c7);
  body.box(.868,1.487,.368,.389,.076,.279,white);
  for(let i=0;i<6;i++) led.box(.748+i*.037,1.482,.509,.021,.018,.005,0x70d491);
  for(const d of [-1,1])body.bar([.868+.135*d,1.5,.28],[.868+.221*d,1.814,.28],.012,graphite);
  st.box(1.247,1.402,.108,.057,.86,.057,steel);
  st.box(1.247,1.783,.115,.189,.172,.081,steel);
  for(let i=0;i<2;i++){
    body.box(1.21+i*.075,1.783,.157,.053,.049,.008,graphite);
    body.bar([1.21+i*.075,1.783,.165],[1.193+i*.075,1.66,.2],.009,0x31799a);
    body.bar([1.193+i*.075,1.66,.2],[.973,1.48-.04*i,.274],.009,0x31799a);
  }
  // Protected electrical cabinet and conduit.
  body.box(3.218,1.602,.205,.663,.731,.294,0xaebbb9);
  body.box(3.218,1.602,.359,.605,.672,.029,0xd1d6cf);
  st.box(3.456,1.61,.386,.024,.229,.03,darkSteel);
  st.box(3.256,1.086,.13,.043,.274,.037,steel);
  st.box(2.239,1.875,.112,1.81,.04,.035,steel);
  body.box(3.213,1.643,.375,.194,.201,.005,safety);
  body.box(3.198,1.679,.381,.028,.086,.008,graphite,[0,0,-.48]);
  body.box(3.229,1.605,.381,.028,.086,.008,graphite,[0,0,-.48]);
  body.box(3.213,1.642,.381,.081,.021,.008,graphite);
  for(let i=0;i<3;i++)body.box(3.072+.091*i,1.352,.386,.068,.048,.022,i?green:0xbb442c);
  body.box(0,1.978,.115,2.582,.461,.158,frame);
  placard(base,0,1.978,.196,2.496,.414,0,brand);
  body.done();st.done();led.done();
  let recent;
  return (kg,id)=>{
    const key=String(kg)+'_'+id;
    if(recent===key) return;
    recent=key;
    update?.(kg,id);
  };
}

export function createVet() {
  const root=node(null,'Veterinary workstation');
  const wall=shape(root,'enamel');
  wall.box(0,1.415,0,7.231,1.134,.14,0xc6d2ca);
  wall.box(0,1.992,0,7.271,.054,.183,frame);
  for(const d of [-1,1]){
    wall.box(d*3.62,1.42,0,.049,1.14,.202,trim);
    wall.box(d*3.64,.527,0,.053,.757,1.487,trim);
  }
  wall.done();
  const controls={A:workface(root,'A'),B:workface(root,'B')};
  return {root,...buildRoof(root),setWeight:(lane,kg,id)=>controls[lane]?.(kg,id)};
}

const blackBoot=0x1f302e, sole=0x101c1c, blue=0x349eb9, cuff=0x61bacd;
const smooth=(a,b,t)=>THREE.MathUtils.smoothstep(t,a,b);

function workerBody(root,jacket,placket,pants,skin,variant) {
  const spine=node(root,'Upper body'), shirt=shape(spine);
  shirt.loft([
    [.091,.163,.11],[.113,.17,.126],[.14,.159,.114],[.251,.161,.107],
    [.348,.176,.134,-.009],[.422,.192,.13,-.006],[.49,.206,.116,.011],
    [.523,.182,.1,.009],[.554,.121,.081],[.562,.063,.071]
  ],jacket);
  shirt.loft([[-.073,.101,.085,.019],[-.042,.154,.112,.018],[.012,.168,.131,.011],[.05,.167,.13,.004],[.102,.171,.121,.004]],pants);
  shirt.loft([[.069,.169,.13,.005],[.099,.17,.123,.004]],sole);
  shirt.box(0,.082,-.127,.052,.034,.012,steel);
  shirt.box(.171,.039,.003,.044,.109,.102,darkSteel);
  shirt.box(.174,.084,.002,.045,.035,.106,graphite);
  shirt.tube(0,.557,-.005,.066,.15,.064,skin);
  shirt.loft([[.522,.083,.083],[.558,.09,.083],[.576,.078,.079]],placket);
  for (const s of [-1,1]){
    shirt.box(.051*s,.515,-.084,.054,.079,.019,placket,[.48,0,.53*s]);
    shirt.box(.119*s,.39,-.11,.085,.081,.018,jacket,[0,-.41*s,0]);
    shirt.box(.119*s,.43,-.116,.09,.018,.023,placket,[0,-.41*s,0]);
    shirt.bead(.117*s,.428,-.129,.005,.005,.005,steel);
  }
  shirt.box(-.118,.377,-.128,.046,.01,.008,pale,[0,.41,0]);
  shirt.box(-.118,.377,-.128,.011,.043,.008,pale,[0,.41,0]);
  shirt.bar([0,.538,-.099],[0,.369,-.144],.023,placket,.008);
  for(let i=0;i<3;i++)shirt.bead(0,.47-i*.039,-.125-i*.011,.005,.006,.005,pale);
  shirt.bar([-.169,.422,.078],[-.088,.422,.118],.013,0xb0c6aa,.009);
  shirt.bar([.169,.422,.078],[.088,.422,.118],.013,0xb0c6aa,.009);
  shirt.box(0,.423,.121,.176,.012,.008,0xb0c6aa);
  shirt.box(0,.369,.123,.142,.057,.009,trim);
  placard(spine,0,.369,.129,.135,.044,0,(ctx,w,h)=>{
    ctx.fillStyle='#15422e';ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='bold 194px Arial';ctx.fillText('KENZA FARM',w*.5,h*.5,w*.96);
  });
  shirt.done();

  const head=node(spine,'Head',0,.603,-.014);
  const face=shape(head), hair=0x171814;
  face.loft([
    [-.035,.024,.037,-.062],[-.024,.051,.058,-.042],[.004,.069,.077,-.019],
    [.044,.08,.092,-.005],[.066,.081,.092,-.001],[.086,.08,.089,.003],
    [.106,.084,.095,.002],[.139,.081,.092,.006],[.165,.061,.072,.007],
    [.18,.034,.043,.009],[.183,.01,.015,.009]
  ],skin,24);
  for(const s of [-1,1]){
    face.oval(.078*s,.06,.002,.015,.028,.017,skin,[0,0,-.12*s]);
    face.bead(.087*s,.065,-.004,.006,.015,.01,0x583926);
    face.bead(.036*s,.075,-.081,.013,.0048,.005,0xd9c5a7,[0,-.33*s,0]);
    face.bead(.035*s,.075,-.085,.0049,.0047,.003,hair);
    face.bead(.035*s,.087,-.08,.023,.0048,.005,0x211a16,[0,-.4*s,-.09*s]);
    face.bead(.011*s,.044,-.098,.01,.007,.009,skin);
  }
  face.oval(0,.063,-.094,.011,.026,.012,skin,[.32,0,0]);
  face.bead(0,.044,-.106,.015,.011,.012,skin);
  face.bead(0,.02,-.1,.024,.004,.006,0x4e2822);
  face.bead(0,.015,-.098,.021,.005,.005,0x834535);
  face.oval(0,.099,.052,.079,.075,.056,hair);
  if(variant%2===1)face.oval(0,.067,.117,.063,.057,.057,hair);
  face.loft([[.101,.087,.105],[.124,.091,.108],[.149,.088,.102],[.178,.077,.085],[.197,.051,.061],[.206,.015,.017]],trim,24);
  face.loft([[.101,.09,.106],[.114,.091,.108]],0x103c2e);
  face.bead(0,.206,0,.012,.008,.012,frame);
  face.oval(0,.103,-.106,.094,.007,.074,trim,[.15,0,0]);
  face.bead(0,.147,-.105,.025,.017,.003,pale,[-.22,0,0]);
  face.bead(0,.149,-.109,.015,.007,.003,green,[-.22,0,0]);
  face.box(0,.139,-.11,.004,.011,.003,green);
  face.done();
  return {spine,head};
}

function limbSet(root,s,pants,jacket,placket,skin) {
  // Every long bone points along its own positive Y axis.
  const thigh=node(root,'Thigh'),shin=node(root,'Lower leg'),foot=node(root,'Boot');
  const upper=node(root,'Upper arm'),lower=node(root,'Forearm'),hand=node(root,'Glove');
  const thighDetail=shape(thigh),leg=shape(shin),boot=shape(foot);
  thighDetail.loft([[-.052,.064,.086],[0,.09,.109],[.117,.09,.098],[.284,.073,.072],[.362,.065,.065],[.407,.071,.072],[.441,.059,.057]],pants);
  thighDetail.oval(0,.424,0,.066,.064,.066,pants);
  thighDetail.box(.072*s,.22,0,.032,.14,.111,pants);
  thighDetail.box(.077*s,.167,0,.036,.037,.117,pants);
  thighDetail.done();
  leg.loft([[-.012,.062,.066],[.056,.065,.068],[.103,.076,.079],[.131,.071,.074],[.163,.074,.077],[.25,.062,.068]],pants);
  leg.loft([[.128,.075,.082],[.167,.076,.084],[.312,.065,.069],[.399,.061,.066],[.438,.059,.067]],blackBoot);
  leg.loft([[.122,.079,.084],[.142,.08,.086]],sole);
  leg.loft([[.162,.077,.085],[.174,.076,.085]],0xcfa856);
  leg.done();
  boot.loft([[0,.06,.135,-.056],[.024,.068,.141,-.056],[.035,.067,.141,-.056]],sole);
  boot.loft([[.03,.067,.14,-.056],[.054,.064,.136,-.056],[.073,.063,.121,-.044],[.097,.061,.087,-.017],[.133,.059,.067]],blackBoot);
  for(let k=0;k<9;k++)boot.box(0,.014,.051-.027*k,.123,.022,.009,0x262e2d);
  boot.done();
  const sleeve=shape(upper),arm=shape(lower),glove=shape(hand);
  sleeve.oval(0,.009,0,.077,.08,.08,jacket);
  sleeve.loft([[0,.078,.083],[.095,.08,.081],[.176,.076,.071],[.193,.077,.075]],jacket);
  sleeve.loft([[.173,.078,.077],[.196,.078,.076]],placket);
  sleeve.loft([[.19,.068,.068],[.233,.06,.061],[.293,.047,.05],[.326,.046,.048]],skin);
  sleeve.bead(0,.316,0,.049,.049,.049,skin);
  sleeve.done();
  arm.loft([[-.005,.046,.045],[.052,.055,.054],[.087,.055,.057],[.18,.043,.042],[.24,.032,.033],[.277,.03,.029]],skin);
  arm.loft([[.2,.043,.043],[.218,.044,.045],[.26,.038,.038],[.289,.033,.035]],blue);
  arm.loft([[.198,.045,.044],[.209,.045,.045]],cuff);
  arm.done();
  glove.oval(0,.027,0,.039,.062,.028,blue);
  for(let k=0;k<4;k++)glove.bead((k-1.5)*.018,.08-(k===3?.011:0),-.002,.011,.041-k*.002,.016,blue,[-.28,0,0]);
  glove.bead(-.03*s,.04,-.017,.015,.043,.016,blue,[-.47,0,.21*s]);
  glove.done();
  return {s,thigh,shin,foot,upper,lower,hand};
}

function instruments(root) {
  const tools={};
  function tool(key) {
    const part=node(root,key);
    tools[key]=part;
    return shape(part,'enamel');
  }
  // All working ends point down the local -Z axis.
  const vacc=tool('vaccinate');
  vacc.bar([0,0,.058],[0,0,-.124],.016,0xe0f5f3);
  vacc.bar([0,0,-.014],[0,0,-.108],.017,0x47bccc);
  for(let i=0;i<6;i++)vacc.bar([0,0,-.02-i*.014],[0,0,-.023-i*.014],.018,graphite);
  vacc.bar([0,0,-.124],[0,0,-.139],.011,steel);
  vacc.bar([0,0,-.14],[0,0,-.175],.002,steel);
  vacc.box(0,0,.052,.075,.016,.012,pale);
  vacc.done();
  const plunger=node(tools.vaccinate,'Plunger');
  const press=shape(plunger);
  press.bar([0,0,.025],[0,0,.113],.007,steel);
  press.bar([0,0,.116],[0,0,.127],.022,0x338b92);
  press.done();
  const applicator=tool('tag');
  const clamp=node(tools.tag,'Tag applicator hinge',0,0,-.078);
  const jaw=shape(clamp,'enamel');
  applicator.bar([0,-.029,.064],[0,0,-.078],.015,0xc73e2c);
  applicator.bar([0,0,-.078],[0,-.027,-.158],.014,0xd65731);
  applicator.box(0,-.021,-.152,.037,.03,.045,safety);
  applicator.bar([-.022,0,-.078],[.022,0,-.078],.014,steel);
  jaw.bar([0,.027,.144],[0,0,0],.015,0xc73e2c);
  jaw.bar([0,0,0],[0,.03,-.08],.013,0xd65731);
  jaw.box(0,.025,-.076,.034,.021,.033,steel);
  jaw.done();applicator.done();
  const exam=tool('examine');
  exam.bar([0,0,.025],[0,0,-.062],.023,darkSteel);
  exam.bar([0,0,-.057],[0,0,-.082],.043,steel);
  exam.bar([0,0,-.083],[0,0,-.089],.042,blackBoot);
  exam.done();
  const med=tool('medicate');
  med.box(0,-.017,0,.043,.092,.056,graphite);
  med.bar([0,.029,.056],[0,.029,-.106],.027,pale);
  med.bar([0,.029,-.106],[0,.029,-.174],.009,steel);
  med.bar([0,.029,-.174],[0,.009,-.206],.01,steel);
  med.tube(0,.089,-.042,.042,.084,.042,0xd3983d);
  med.tube(0,.092,-.042,.043,.047,.043,pale);
  med.tube(0,.137,-.042,.031,.017,.031,green);
  med.done();
  return {tools,plunger,clamp};
}

// Analytic two-link solver. A bend reference keeps elbows and knees on
// the correct side of the reach line as the handler moves or crouches.
function reach(a,target,pole,l1,l2,first,second) {
  const forward=target.clone().sub(a);
  const d=THREE.MathUtils.clamp(forward.length(),Math.abs(l1-l2)+.001,l1+l2-.001);
  forward.normalize();
  const along=(d*d+l1*l1-l2*l2)/(2*d);
  const arc=Math.sqrt(Math.max(0,l1*l1-along*along));
  const mid=a.clone().addScaledVector(forward,along).addScaledVector(pole.addScaledVector(forward,-pole.dot(forward)).normalize(),arc);
  const end=a.clone().addScaledVector(forward,d);
  first.position.copy(a);
  first.quaternion.setFromUnitVectors(UP,mid.clone().sub(a).normalize());
  second.position.copy(mid);
  second.quaternion.setFromUnitVectors(UP,end.clone().sub(mid).normalize());
  return end;
}

export function createWorker(variant=0) {
  const root=node(null,variant%2?'Small-stock handler':'Cattle handler');
  const jacket=variant%2?0xc9be95:0x1f734e;
  const placket=variant%2?0x386854:0x164535;
  const skin=variant%2?0x75452b:0x673c28;
  const pants=variant%2?0x344d42:0x84765c;
  const {spine,head}=workerBody(root,jacket,placket,pants,skin,variant);
  const sides=[-1,1].map(s=>limbSet(root,s,pants,jacket,placket,skin));
  const {tools,plunger,clamp}=instruments(root);
  function animate(time=0,action='idle',progress=0,small=false) {
    const t=THREE.MathUtils.clamp(progress,0,1), cycle=time*6.8+variant;
    const walking=action==='walk', controls=action==='secure'||action==='release';
    const operating=action!=='idle'&&!walking;
    const tag=action==='tag';
    const weight=operating?(controls?smooth(0,.17,t)*(1-smooth(.25,.4,t)):smooth(0,.34,t)*(1-smooth(.66,1,t))):0;
    const tool=tools[action], swipe=Math.sin((t-.3)*PI*4);
    const activeSide=(small?1:-1)*(controls?-1:1);
    const bend=small&&!controls&&action!=='console'?.267:0;
    const crouch=weight*(.021+bend);
    const lean=weight*(controls?.075:small?.597:.167);
    const swing=walking?Math.sin(cycle):0;
    const breath=Math.sin(time*2.41+variant);
    spine.position.set(.011*Math.sin(cycle*.23)+weight*activeSide*.024,
      .938-crouch-(walking?.027*Math.abs(swing):0),crouch*.55);
    spine.rotation.set(-.032-lean+breath*.009,
      -activeSide*weight*(controls?.39:.065)-swing*.119,-weight*.058*activeSide,'YXZ');
    head.rotation.set(-.13-weight*(small?.227:.071)+.034*breath,
      .082*Math.sin(1.19*time+variant)-weight*activeSide*(controls?.6:.116),.021*breath,'YXZ');
    for(const item of Object.values(tools))item.visible=item===tool&&weight>.055;
    plunger.position.z=-.046*smooth(.42,.65,t);
    clamp.rotation.x=-.355*smooth(.375,.475,t)*(1-smooth(.59,.71,t));
    for(const limb of sides) {
      const {s,thigh,shin,foot,upper,lower,hand}=limb;
      const heel=walking?Math.max(0,s*Math.cos(cycle)):0;
      foot.position.set(.121*s,.08*heel,-.041*s+.196*s*swing);
      foot.rotation.set(-.067*heel,-s*.119,0);
      const hip=spine.position.clone().add(V(.082*s,.012,0));
      const ankle=foot.position.clone().add(V(0,.099,0));
      reach(hip,ankle,V(.263*s,0,-1),.435,.429,thigh,shin);
      const shoulder=V(.187*s,.47,.013).applyQuaternion(spine.quaternion).add(spine.position);
      const primary=s===activeSide;
      const wrist=V(.258*s,.872-.014*breath,.018-.22*s*swing-.076-weight*.03);
      // Targets are relative to the aisle, clear of the support uprights.
      let goal;
      if(action==='console'){
        goal=V(s*.125,1.24,-.47);
      }else if(primary&&controls){
        goal=V(small?-.586:.67,small?.974:1.208,small?-.139:.087);
      }else if(!primary){
        goal=controls?V(s*.226,1.059,-.131):V(s*.195,small?.755:1.142,small?-.405:-.344);
      }else if(tag){
        goal=V(small?.022:-.54+.4*Math.sin(t*PI),small?.755:1.282,small?-.442:-.426);
      }else if(action==='examine'){
        goal=V(s*(.076+swipe*.076),small?.531:.981,small?-.449:-.397);
      }else if(action==='vaccinate'){
        goal=V(s*.113,small?.541:1.041,small?-.389:-.362);
      }else if(action==='medicate'){
        goal=V(s*(small?.149:.276),small?.539:1.066,small?-.413:-.445);
      }else{
        goal=V(s*(.103+.079*swipe),small?.738:1.254,small?-.456:-.407);
      }
      wrist.lerp(goal,weight);
      const actual=reach(shoulder,wrist,V(s*.625,-1,.42),.316,.273,upper,lower);
      hand.position.copy(actual);
      hand.rotation.set(-PI+.23+weight*(PI/2-.23),-weight*s*(controls?.97:.05),.067*s,'YXZ');
      if(primary&&tool){
        tool.position.set(0,.058,0).applyQuaternion(hand.quaternion).add(actual);
        tool.rotation.set((weight-1)*1.17+(tag&&!small?weight*.516:0),-s*(action==='medicate'?.266:.026),0,'YXZ');
      }
    }
  }
  animate();
  return {root,animate};
}
