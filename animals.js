// Kenza Farm • articulated animals. Metres, +Y up, −X forward, +Z on the animal's left.
import * as THREE from 'three';

const { sin, cos, PI, abs, max, min, hypot, acos, atan2, exp } = Math;
const V = (x,y,z) => new THREE.Vector3(x,y,z);
const color = hex => new THREE.Color(hex);
const clamp = x => min(1,max(0,x));
const fade = (x,a,b) => { x=clamp((x-a)/(b-a)); return x*x*(3-2*x); };
const mix = (a,b,t) => a.clone().lerp(b,clamp(t));
const X = V(1,0,0), Z = V(0,0,1), DOWN = V(0,-1,0);

// A single repeatable, locally generated coat map for each hair type. The ridges
// are much shorter and curlier in the fleece. Vertex colours provide markings.
const coats = new Map();
function coat(fleece) {
  if(coats.has(fleece)) return coats.get(fleece);
  const n=256, data=new Uint8Array(n*n*4);
  let seed=6781;
  const rand=()=>((seed=Math.imul(16807,seed)>>>0)/4294967296);
  const noise = Float32Array.from({length:n*n},()=>rand()-.5);
  const read=(x,y)=>noise[(y&255)*256+(x&255)];
  for(let y=0; y<n; ++y) for(let x=0; x<n; ++x) {
    const i=4*(y*n+x);
    let sum=0;
    if(fleece) {
      for(let t=0; t<8; ++t) {
        const a=t*PI/4+sin(.12*x)*cos(.09*y);
        sum+=read(x+Math.round(2*cos(a)),y+Math.round(2*sin(a)));
      }
    } else {
      for(let t=-5; t<6; ++t) sum+=read(x+t,y+Math.round(t*.21));
    }
    data[i]=data[i+1]=data[i+2]=min(255,max(90,223+sum*16+read(x,y)*27));
    data[i+3]=255;
  }
  const map=new THREE.DataTexture(data,n,n);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.generateMipmaps=true;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.magFilter=THREE.LinearFilter;
  map.anisotropy=4;
  map.needsUpdate=true;
  const material=new THREE.MeshStandardMaterial({map,vertexColors:true,roughness:.85,metalness:0});
  coats.set(fleece,material);
  return material;
}

// Generalized cross sections with independently variable radii. All anatomical
// parts use the same indexed mesh, vertex colours, UVs and skeletal weights.
function sculpt(high,conform) {
  const position=[], rgb=[], uv=[], index=[], joints=[], weights=[];
  function put(p,c,skin) {
    const pos=conform(p.clone());
    position.push(pos.x,pos.y,pos.z);
    rgb.push(c.r*1.13,c.g*1.13,c.b*1.13);
    uv.push((p.x+p.z*.67)*2.1,(p.y+p.z*.36)*2.1);
    const w=typeof skin==='function'?skin(p):skin;
    if(typeof w==='number') {
      joints.push(w,0,0,0);
      weights.push(1,0,0,0);
    } else {
      joints.push(w[0],w[1],0,0);
      weights.push(1-w[2],w[2],0,0);
    }
  }
  // Each profile row stores center xyz and two local radii. Rings use a
  // parallel-transport frame unless a fixed cross-sectional axis is specified.
  function sweep(rows, paint, skin, sides=10, steps=2, axis=null, alter=null, guide=null) {
    sides=high?sides:max(5,Math.ceil(sides*.6));
    steps=high?steps:max(1,Math.floor(steps*.65));
    const base=position.length/3, count=(rows.length-1)*steps;
    let ref=guide;
    const row=i=>rows[min(rows.length-1,max(0,i))];
    for(let k=0;k<=count;k++) {
      const i=Math.floor(k/steps), t=k/steps-i, f=k/count;
      const [a,b,c,d]=[row(i-1),row(i),row(i+1),row(i+2)];
      const at=j=>b[j]+.5*t*(c[j]-a[j]+t*(2*a[j]-5*b[j]+4*c[j]-d[j]+t*(3*b[j]-a[j]-3*c[j]+d[j])));
      const center=V(at(0),at(1),at(2));
      const dir=axis || V(c[0]-a[0],c[1]-a[1],c[2]-a[2]).normalize();
      const main=ref || (Math.abs(dir.z)<.85?Z:X);
      const u=main.clone().cross(dir).normalize();
      const v=dir.clone().cross(u);
      ref=v;
      u.multiplyScalar(max(.00001,at(3)));
      v.multiplyScalar(max(.00001,at(4)));
      for(let j=0;j<sides;j++) {
        const rad=2*PI*j/sides, h=cos(rad), s=sin(rad);
        const p=center.clone().addScaledVector(u,h).addScaledVector(v,s);
        if(alter) alter(p,h,s,f,center);
        put(p,typeof paint==='function'?paint(p,h,s,f):paint,skin);
        if(k<count) {
          const m=base+k*sides, ai=m+j, bi=m+(j+1)%sides;
          index.push(ai,bi,ai+sides,ai+sides,bi,bi+sides);
        }
      }
    }
    for(let j=1;j<sides-1;j++) {
      const end=base+count*sides;
      index.push(base,base+j+1,base+j,end,end+j,end+j+1);
    }
  }
  function oval(x,y,z,w,h,d,c,skin,tilt=0,n=12,yaw=0) {
    const rows=[], seg=high?8:5;
    for(let k=0;k<=seg;k++) {
      const a=PI*(k/seg-.5)*.985;
      rows.push([x+w*sin(a),y,z,h*cos(a),d*cos(a)]);
    }
    const rotate=(p)=>{
      const a=p.x-x,b=p.y-y,r=p.z-z;
      const u=a*cos(tilt)-b*sin(tilt);
      p.x=x+u*cos(yaw)+r*sin(yaw);
      p.y=y+b*cos(tilt)+a*sin(tilt);
      p.z=z+r*cos(yaw)-u*sin(yaw);
    };
    sweep(rows,c,skin,n,1,X,tilt||yaw?rotate:null);
  }
  function finish() {
    const g=new THREE.BufferGeometry();
    for(const [id,data,n] of [['position',position,3],['color',rgb,3],['uv',uv,2],['skinWeight',weights,4]])
      g.setAttribute(id,new THREE.Float32BufferAttribute(data,n));
    g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(joints,4));
    g.setIndex(index);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
  return {sweep,oval,finish};
}

const stock={
  cattle:[0xa65028,0x72351e,0x372d2a,0xc48754,0x994223,0xd2b58a,0x854633],
  sheep:[0xe6d9bf,0xe9ddc9,0xceaa78,0x776051,0xf0e5d3,0xc7bda7,0x944c29],
  goat:[0xb47942,0xe9dcc1,0x5d4337,0x342d27,0x975633,0xd9b58b,0xb6895c]
};
const black=color(0x171414), horn=color(0xe1c694), hoof=color(0x382e27), white=color(0xfff4de);
const jawAxis=V(-.68,-.733,0).normalize();
const phase2=PI*2;

/** Returns a Three.js group and an absolute-time animation function.
 * Every animal, including its eyes, hooves and RFID ear tag, uses one draw call.
 * Variants 1-6 use fewer polygons for the surrounding herd.
 */
export function createAnimal(species,variant=0) {
  if(!Object.hasOwn(stock,species)) throw new Error('Unknown livestock species');
  const cattle=species==='cattle', sheep=species==='sheep', goat=species==='goat';
  const high=variant===0, id=Math.abs(Math.floor(variant))%7;
  // Distinct conformation for each species, including the rig attachment
  // points. A goat carries its head higher and has a finer muzzle than a cow.
  function conform(p) {
    if(!cattle) {
      const skull=fade(p.x,-.55,-.98), muzzle=fade(p.x,-1.075,-1.38);
      p.y+=skull*(goat?.074:.048)+muzzle*.04;
      p.x+=muzzle*(goat?.061:.046);
      p.z*=1-muzzle*(goat?.35:.24);
      if(goat) p.y-=.044*fade(p.y,.9,1.3)*(1-skull)*fade(p.x,.85,-.38);
    }
    return p;
  }
  const {sweep,oval,finish}=sculpt(high,conform);
  const base=color(stock[species][id]);
  const dark=goat || (sheep && [0,2,5].includes(id)) ? color(0x33251f) : base.clone().multiplyScalar(.43);
  const light=mix(base,color(0xf3d59c),cattle?.19:.38);
  const blaze=color(cattle?0xefd2aa:0xffedca);
  const nose=color(cattle?0x4a3630:0x372b25);
  const face=sheep?dark:base;
  const root=new THREE.Group();
  root.name='Kenza • '+species+' '+variant;
  const bones=[], origins=[];
  function joint(label,parent,x,y,z) {
    const b=new THREE.Bone(), v=conform(V(x,y,z));
    b.name=label;
    b.position.copy(v);
    if(parent!=null) { b.position.sub(origins[parent]); bones[parent].add(b); }
    origins.push(v);
    return bones.push(b)-1;
  }
  const body=joint('Trunk',null,.23,.86,0);
  const poll=joint('Neck',body,-.51,1.16,0);
  const head=joint('Head',poll,-.91,1.30,0);
  const skinNeck=p=>p.x<-.783?[poll,head,fade(p.x,-.785,-.982)]:[body,poll,fade(p.x,-.42,-.78)];
  const waves=p=>sin(59*p.x+33*p.z)*cos(54*p.y-28*p.z)+.52*cos(96*p.x-62*p.y)*sin(89*p.z);
  const coatShape=(p,h,s,f,o)=>{
    const fluff=sheep?.032*waves(p):0;
    p.y=o.y+(p.y-o.y)*(1+fluff)+(h>0?.012*Math.pow(h,12):0);
    const x=p.x;
    const muscle=.08*exp(-((x+.406)**2)/.012)+.078*exp(-((x-.68)**2)/.011);
    p.z*=1+muscle+.067*(1-s*s)+fluff;
    // Narrow dewlap and a slightly pinched flank between ribs and pelvis.
    p.y-=(cattle?.077:.017)*exp(-((x+.688)**2)/.018)*Math.pow(max(0,-h),17);
    p.z*=1-.13*exp(-((x-.521)**2)/.014)*max(0,h+.18);
  };
  const pigment=(p,h,s)=>{
    let c=mix(base,light,.44*fade(h,.84,-.83));
    c.lerp(dark, .19*fade(p.x,-.29,-.56)+.24*fade(h,-.43,-1));
    if(goat) {
      c.lerp(blaze,.89*fade(h,-.42,-.83));
      c.lerp(dark,.93*fade(h,.90,.994)+.06);
    }
    if(sheep) c.lerp(dark,.86*fade(p.x,-.66,-1.04));
    if(id===5 || (sheep&&id===4)) {
      const patch=sin(6*p.x+1.6*p.y+.3*sin(11*p.y))+sin(9*p.y+6*p.z)+.15*cos(17*p.x);
      c.lerp(id===5?dark:color(0x704934),fade(patch,.66,.96));
    }
    const fur=1+.052*sin(10*p.x+5*p.z)*cos(7*p.y)+.038*waves(p);
    return c.multiplyScalar(fur+(sheep?.087*waves(p):0));
  };
  // The continuous profile runs from the poll to the tail root. Shoulder,
  // rib cage, loin and pelvis each have a different girth and depth.
  const bulk=sheep?.042:goat?-.034:0;
  const profile=[
    [-.98,1.352,1.156,.093],[-.888,1.391,1.021,.135],
    [-.761,1.385,.882,.161],[-.642,1.361,.739,.202],
    [-.565,1.363,.583,.246],[-.464,1.367,.546,.294],
    [-.337,1.365,.541,.303],[-.198,1.318,.527,.306],
    [.055,1.304,.48,.352],[.297,1.310,.461,.359],
    [.472,1.326,.490,.331],[.622,1.346,.552,.302],
    [.772,1.341,.568,.298],[.925,1.308,.603,.276],
    [1.013,1.245,.710,.222],[1.056,1.153,.821,.142],[1.074,1.056,.931,.061]
  ].map(([x,top,low,w])=>{
    const t=bulk*fade(x,-.86,-.53);
    if(goat && x<-.4) low+=.072*fade(x,-.4,-.74);
    return [x,(top+low)/2,0,(top-low)/2+t,w+t];
  });
  sweep(profile,pigment,skinNeck,sheep?42:32,sheep?5:3,X,coatShape);
  if(cattle) {
    const udder=mix(base,color(0xefb89a),.58);
    oval(.624,.537,0,.184,.122,.145,udder,body,0,14);
    for(const z of [-.061,.061]) for(const x of [.55,.676])
      oval(x,.414,z,.018,.042,.017,udder,body,-.18,7);
  }

  const legs=[];
  for(const rear of [false,true]) for(const side of [-1,1]) {
    const lateral=side*(cattle?.208:sheep?.193:.173);
    const hx=rear?.686:-.4, hy=rear?1.003:.969;
    const kx=rear?.91:-.471, ky=rear?.458:.41;
    const ax=rear?.843:-.433, ay=.147;
    const thigh=joint(rear?'Hip':'Shoulder',body,hx,hy,lateral);
    const knee=joint(rear?'Hock':'Carpus',thigh,kx,ky,lateral);
    const ankle=joint('Fetlock',knee,ax,ay,lateral);
    const legSkin=p=>p.y>.79?[thigh,body,fade(p.y,.793,1.08)]:
      p.y>ky-.106?[thigh,knee,fade(p.y,ky+.115,ky-.10)]:[knee,ankle,fade(p.y,.207,.108)];
    const legCoat=(p,h,s)=>{
      const t=sheep?.72:goat?.51:.33;
      const c=mix(base,dark,fade(p.y,t+.077,t-.094));
      c.lerp(light,.17*fade(p.y,.9,.6)*fade(p.y,.33,.57));
      c.lerp(dark,.28*max(-s*side,0));
      if(id===1 || goat && !rear) c.lerp(blaze,.85*fade(p.y,.24,.13));
      return c.multiplyScalar(.94+.047*waves(p));
    };
    const shape=rear?[
      [.727,1.197,.102,.074],[.742,1.053,.213,.131],[.758,.882,.251,.143],
      [.745,.71,.218,.132],[.768,.595,.158,.104],[.848,.513,.099,.067],
      [.91,.461,.08,.056],[.905,.402,.057,.048],[.874,.295,.041,.036],
      [.846,.192,.044,.036],[.843,.148,.055,.046],[.824,.104,.047,.044],[.816,.071,.048,.045]
    ]:[
      [-.39,1.19,.084,.048],[-.38,1.053,.159,.104],[-.357,.905,.172,.112],
      [-.34,.751,.142,.105],[-.383,.624,.108,.081],[-.444,.503,.069,.061],
      [-.468,.427,.06,.057],[-.463,.372,.053,.045],[-.441,.268,.039,.035],
      [-.433,.188,.04,.036],[-.434,.15,.049,.047],[-.446,.102,.047,.045],[-.453,.072,.048,.044]
    ];
    sweep(shape.map(([x,y,dx,dz])=>{
      const w=cattle?1:.82+.26*fade(y,.37,.72);
      return [x,y,lateral,dx*w,dz*w];
    }),legCoat,legSkin,16,2,DOWN);
    // Paired weight-bearing claws and raised dewclaws.
    for(const sign of [-1,1]) {
      const z=lateral+sign*(cattle?.027:.022);
      sweep([[ax-.024,.099,z,.043,.019],[ax-.037,.072,z,.067,.026],
        [ax-.053,.023,z,.085,.028],[ax-.055,.004,z,.083,.027],
        [ax-.056,.001,z,.075,.023]],(p,h,s,t)=>mix(hoof,black,t*.76),ankle,10,1,DOWN);
      if(high) oval(ax+.035,.112,z,.014,.024,.012,hoof,ankle,.44,6);
    }
    const a=atan2(ky-hy,kx-hx), b=atan2(ay-ky,ax-kx);
    legs.push({thigh,knee,ankle,hx,hy,ax,ay,side,
      a,b,l1:hypot(kx-hx,ky-hy),l2:hypot(ax-kx,ay-ky),rear,
      offset:(rear?0:.23)+(side===1?0:.5)});
  }

  const faceColor=(p,h,s,f)=>{
    const c=mix(face,light,.19*fade(h,.12,-1));
    c.lerp(dark,.63*fade(h,-.86,.7));
    c.lerp(blaze,fade(f,.58,.845)*(cattle?.88:.64));
    if(goat) c.lerp(dark,.95*fade(h,-.60,-.99));
    if(goat||sheep||id===1) c.lerp(blaze,fade(abs(s),sheep?.27:.39,.11)*fade(h,-.72,-1));
    if(sheep) c.lerp(base,fade(f,.278,.118)*fade(h,.22,-.76));
    return c;
  };
  sweep([
    [-.873,1.351,0,.06,.091],[-.956,1.345,0,.155,.145],
    [-1.012,1.284,0,.194,.168],[-1.059,1.229,0,.193,.158],
    [-1.111,1.169,0,.168,.13],[-1.17,1.108,0,.137,.106],
    [-1.225,1.058,0,.119,.105],[-1.264,1.024,0,.113,.126],
    [-1.316,1.001,0,.083,.115],[-1.347,.985,0,.041,.082]
  ],faceColor,head,32,3,jawAxis);
  // Soft textured muzzle, upper lip, nostrils and jaw.
  oval(-1.326,1.03,0,.087,.058,.127,nose,head,.67,24);
  oval(-1.282,.969,0,.079,.043,.109,mix(blaze,dark,.24),head,.44,16);
  const lip=[];
  for(let i=0;i<=10;i++){
    const a=PI*(i/10-.5);
    lip.push([-1.372+.108*(1-cos(a)),.967+.032*(1-cos(a)),.12*sin(a),.0055,.004]);
  }
  sweep(lip,black,head,7,1);
  const ears=[];
  const lids=joint('Eyelids',head,-1.091,1.31,0);
  let tag;
  for(const s of [-1,1]) {
    oval(-1.372,1.045,s*.074,.019,.017,.034,black,head,.83,12,s*.49);
    // Lids, dark iris, pupil, and a tiny corneal reflection.
    oval(-1.081,1.313,s*.142,.062,.043,.029,mix(face,dark,.69),head,.18,16,s*-.39);
    oval(-1.091,1.309,s*.157,.041,.029,.023,color(0x301d0f),lids,.18,16,s*-.43);
    oval(-1.101,1.31,s*.169,.027,.016,.012,black,lids,.12,12,s*-.4);
    oval(-1.107,1.322,s*.178,.008,.006,.004,white,lids,0,7);
    const brow=[];
    for(let k=0;k<=8;k++) {
      const a=k*PI/8;
      brow.push([-1.089-.046*cos(a),1.309+.03*sin(a)-.012*cos(a),
        s*(.16+.016*sin(a)-.018*cos(a)),.006+.004*sin(a),.008]);
    }
    sweep(brow,mix(dark,black,.6),lids,7,1);
    if(!sheep) {
      const hornRows=goat?[
        [-.98,1.402,.086,.051],[-.973,1.455,.108,.054],[-.922,1.513,.13,.045],
        [-.839,1.566,.154,.033],[-.74,1.605,.18,.02],[-.642,1.637,.224,.001]
      ]:[
        [-.972,1.391,.107,.054],[-.975,1.428,.151,.056],[-.984,1.459,.212,.046],
        [-1.012,1.493,.268,.034],[-1.052,1.548,.298,.021],[-1.093,1.614,.297,.001]
      ];
      sweep(hornRows.map(([x,y,z,r])=>[x,y,s*z,r,r*.93]),
        (p,h,w,f)=>mix(goat?hoof:horn,black,.73*fade(f,.5,.98)+.34*fade(f,.5,.12)),head,14,3);
    }
    const ear=joint('Ear',head,-.95,1.361,s*.135);
    ears.push(ear);
    const droop=cattle?.02:sheep?.119:.065;
    const earProfile=[
      [-.957,1.357,.106,.023,.048],[-.956,1.362,.165,.018,.039],
      [-.942,1.37,.229,.025,.063],[-.935,1.372-droop*.45,.306,.021,.065],
      [-.943,1.37-droop*.86,.367,.014,.039],[-.965,1.38-droop,.409,.002,.004]
    ];
    sweep(earProfile.map(([x,y,z,w,h])=>[x,y,s*z,w,h]),(p,h,t,f)=>{
      const inside=fade(-h*s,.1,.66)*fade(f,.19,.45)*fade(f,.97,.77);
      const c=mix(face,dark,fade(f,.56,.97));
      return c.lerp(color(cattle?0xcd8368:0xb07868),inside*.84);
    },ear,18,3,V(0,0,s),(p,h,t,f)=>{
      p.x+=t*.025+Math.pow(max(0,-h*s),2)*.018;
    },V(0,1,0));
    if(s===(cattle?1:-1)) {
      tag=joint('RFID',ear,-.961,1.35-droop*.52,s*.279);
      const x=-.968,y=1.35-droop*.52,z=s*.279;
      sweep([[x,y+.015,z,.005,.015],[x,y-.021,z,.006,.016],[x,y-.039,z,.006,.039],
        [x,y-.091,z,.006,.039],[x,y-.1,z,.006,.032]],color(0xffbd16),tag,8,1,DOWN);
      oval(x-.008,y,z,.005,.011,.011,black,tag,0,9);
      if(high) for(let j=-3;j<=3;j++)
        oval(x-.006,y-.066,z+j*.007,.0025,.013,j%2?.002:.001,black,tag,0,6);
    }
  }
  if(goat) {
    sweep([[-1.191,1.027,0,.043,.041],[-1.221,.975,0,.05,.057],
      [-1.234,.9,0,.042,.039],[-1.189,.756,0,.005,.005]],dark,head,14,2,DOWN);
  }
  const tail=joint('Tail',body,.997,1.208,0);
  const tuft=joint('Switch',tail,1.104,.668,0);
  if(cattle) {
    const tailSkin=p=>[tail,tuft,fade(p.y,.725,.61)];
    sweep([[.955,1.247,0,.05,.05],[1.058,1.173,0,.047,.043],
      [1.094,1.007,0,.032,.032],[1.102,.667,0,.024,.023],
      [1.076,.512,0,.029,.027]],base,tailSkin,12,3);
    sweep([[1.092,.61,0,.023,.023],[1.075,.527,0,.041,.039],
      [1.048,.428,0,.05,.049],[1.044,.31,0,.039,.031],
      [1.075,.213,0,.006,.003]],(p,h,s,f)=>mix(dark,black,.3+f*.56),tuft,12,3);
  } else if(sheep) {
    sweep([[.956,1.241,0,.073,.072],[1.06,1.164,0,.066,.066],[1.093,.982,0,.062,.06],
      [1.09,.802,0,.044,.043],[1.061,.7,0,.015,.013]],base,tail,12,3);
  } else {
    sweep([[.933,1.206,0,.092,.066],[1.032,1.263,0,.066,.081],
      [1.11,1.342,0,.062,.074],[1.144,1.46,0,.009,.01]],(p,h,s,t)=>mix(light,dark,t),tail,13,2);
  }

  const mesh=new THREE.SkinnedMesh(finish(),coat(sheep));
  mesh.add(bones[body]);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.castShadow=mesh.receiveShadow=true;
  mesh.boundingSphere=new THREE.Sphere(V(0,.8,0),1.96);
  mesh.name='Livestock • '+species;
  if(!cattle) mesh.scale.set(.466,.546,.5);
  root.add(mesh);

  function animate(time,walking=0,tagged=true,travelMetres) {
    const t=time+variant*1.731+(cattle?0:goat?.415:.817);
    const gait=travelMetres===undefined?t*(cattle?1.12:1.92):travelMetres/(cattle?.81:.377);
    const move=clamp(walking);
    const lift=move*(-.027+.017*cos(2*phase2*gait));
    bones[body].position.y=.86+lift;
    bones[body].scale.z=1+.008*sin(t*2.48);
    bones[poll].rotation.z=.015*sin(t*1.8)+.026*cos(phase2*gait)*move;
    bones[head].rotation.z=.025*sin(t*1.39)+.026*sin(t*.72);
    bones[head].rotation.y=.064*sin(t*1.47)+.025*sin(t*.73);
    bones[lids].scale.y=1-.98*Math.pow(max(0,cos(1.57*t-2.81)),185);
    for(let i=0;i<2;i++) {
      const flick=Math.pow(max(0,cos(.96*t+i*1.13)),20);
      bones[ears[i]].rotation.x=(i?1:-1)*(.31*flick+.064*cos(2.73*t+i));
      bones[ears[i]].rotation.y=(i?1:-1)*.14*flick;
    }
    bones[tag].scale.setScalar(tagged?1:.0001);
    bones[tag].rotation.y=.38+.085*sin(t*3.1);
    bones[tail].rotation.x=(goat?.73:.45)*sin(3*t)*(.28+.72*Math.pow(cos(.79*t),6));
    bones[tuft].rotation.x=.19*sin(3*t-.86);
    // Solve each two-link limb against a stance/swing trajectory. Opposite
    // sides are out of phase and the forefeet follow the hindfeet.
    for(const leg of legs) {
      const {thigh,knee,ankle,hx,hy,ax,ay,a,b,l1,l2,rear,offset,side}=leg;
      const f=(gait+offset)%1, swing=clamp((f-.59)/.41);
      const reach=f<.59?2*f/.59-1:cos(swing*PI);
      const stagger=side*(rear?.067:-.064)*(1-move)*cos(variant*1.84);
      const dx=ax-hx+stagger+reach*(rear?.255:.226)*move;
      const dy=ay-hy-lift+(.125*sin(PI*swing))*move;
      const bend=(rear?-1:1)*acos(max(-1,min(1,(dx*dx+dy*dy-l1*l1-l2*l2)/(2*l1*l2))));
      const angle=atan2(dy,dx)-atan2(l2*sin(bend),l1+l2*cos(bend));
      bones[thigh].rotation.z=angle-a;
      bones[knee].rotation.z=bend-b+a;
      bones[ankle].rotation.z=b-angle-bend+.36*move*sin(PI*swing);
    }
  }
  animate(0);
  return {root,animate,earTag:bones[tag]};
}
