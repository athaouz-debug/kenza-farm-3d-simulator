import * as THREE from 'three';

// Conceptual equipment geometry, in metres. No actuator or hardware I/O.
const v = (x, y, z) => new THREE.Vector3(x, y, z);
const up = v(0, 1, 0);
const sides = [-1, 1];
const colors = {
  green: 0x12833e, lit: 0x269649, forest: 0x075530, shade: 0x063e27,
  gold: 0xffb71c, highlight: 0xffd440, orange: 0xde7812,
  steel: 0xb9c4c4, brushed: 0xe2e8e5, iron: 0x647472,
  graphite: 0x29383a, rubber: 0x152126, black: 0x0b1317, white: 0xf4f6f0,
};
const C = colors;

// Batch all rigid hardware in each moving assembly into one vertex-colored draw.
function assembly(parent, name, material, extraLayer) {
  const pos = [], norm = [], rgb = [], indices = [];
  const color = new THREE.Color();
  const p = new THREE.Vector3(), n = new THREE.Vector3();
  const normalMatrix = new THREE.Matrix3();
  let base = new THREE.Matrix4();
  function frame(origin, quat) {
    base = new THREE.Matrix4().compose(origin, quat, v(1, 1, 1));
  }
  function add(geo, paint, origin, scale, quat = new THREE.Quaternion()) {
    const m = new THREE.Matrix4().compose(origin, quat, scale).premultiply(base);
    normalMatrix.getNormalMatrix(m);
    const start = pos.length / 3;
    const {position, normal} = geo.attributes;
    color.set(paint);
    for (let i = 0; i < position.count; ++i) {
      p.fromBufferAttribute(position, i).applyMatrix4(m);
      n.fromBufferAttribute(normal, i).applyNormalMatrix(normalMatrix);
      pos.push(p.x, p.y, p.z);
      norm.push(n.x, n.y, n.z);
      rgb.push(color.r, color.g, color.b);
    }
    if (geo.index) {
      for (let i = 0; i < geo.index.count; i++) indices.push(start + geo.index.getX(i));
    } else {
      for (let i = 0; i < position.count; i++) indices.push(start + i);
    }
  }
  const cube = new THREE.BoxGeometry();
  const round = new THREE.CylinderGeometry(1, 1, 1, 12);
  const hex = new THREE.CylinderGeometry(1, 1, 1, 6);
  function box(col, x, y, z, dx, dy, dz, rx = 0, ry = 0, rz = 0) {
    add(cube, col, v(x, y, z), v(dx, dy, dz),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)));
  }
  function rod(col, from, to, radius, bolt = false) {
    const a = v(...from), b = v(...to), d = b.clone().sub(a);
    const len = d.length();
    if (len < 0.0001) return;
    add(bolt ? hex : round, col, a.lerp(b, .5), v(radius, len, radius),
        new THREE.Quaternion().setFromUnitVectors(up, d.normalize()));
  }
  function hose(col, path, radius) {
    const curve = new THREE.CatmullRomCurve3(path.map(pt => v(...pt)));
    const pipe = new THREE.TubeGeometry(curve, path.length * 3, radius, 6, false);
    add(pipe, col, v(0, 0, 0), v(1, 1, 1));
    pipe.dispose();
  }
  function build() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
    geo.setIndex(indices);
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    if (extraLayer !== undefined) {
      mesh.layers.set(1);
      mesh.layers.enable(extraLayer);
    }
    parent.add(mesh);
    cube.dispose(); round.dispose(); hex.dispose();
    return mesh;
  }
  return {box, rod, hose, frame, build};
}

function lcd(parent, x, y, z, w, h, quat) {
  if (typeof document === 'undefined') return () => {};
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 224;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({
    map: tex, toneMapped: false,
  }));
  screen.name = 'Simulated scale LCD';
  screen.quaternion.copy(quat);
  screen.position.set(0, 0, .068).applyQuaternion(quat).add(v(x, y, z));
  parent.add(screen);
  let last;
  return (kg, stable, cattle) => {
    const readout = Math.max(0, Number(kg) || 0).toFixed(cattle ? 1 : 2);
    const key = readout + (stable ? 's' : '');
    if (last === key) return;
    last = key;
    ctx.fillStyle = '#08181e';
    ctx.fillRect(0, 0, 512, 224);
    ctx.fillStyle = '#9eb6c0';
    ctx.textAlign = 'left';
    ctx.font = 'bold 25px sans-serif';
    ctx.fillText(cattle ? 'A   /   SIM' : 'B   /   SIM', 19, 40);
    ctx.textAlign = 'right';
    ctx.fillStyle = stable ? '#68f3a2' : '#62c9ea';
    ctx.fillText(stable ? 'STABLE' : 'LIVE', 489, 40);
    ctx.fillRect(20, 56, 472, 2);
    ctx.fillStyle = '#6de5ff';
    ctx.font = 'bold 120px monospace';
    ctx.fillText(readout, 399, 180, 385);
    ctx.font = 'bold 51px sans-serif';
    ctx.fillText('kg', 485, 180);
    tex.needsUpdate = true;
  };
}

function coverageVolume(camera, depth, material, lines) {
  const y = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * depth;
  const x = y * camera.aspect;
  const verts = [0, 0, -.015, x, y, -depth, -x, y, -depth, -x, -y, -depth, x, -y, -depth];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 1]);
  const mesh = new THREE.Mesh(g, material);
  const wire = new THREE.LineSegments(new THREE.EdgesGeometry(g), lines);
  for (const o of [mesh, wire]) {
    o.raycast = () => {};
    o.layers.set(1);
    o.renderOrder = 3;
    camera.add(o);
  }
  return [mesh, wire];
}

export function createStation(species) {
  const cattle = species === 'cattle';
  const L = cattle ? 1.65 : 1.05;
  const W = cattle ? .55 : .32;
  const H = cattle ? 2.08 : 1.49;
  const S = cattle ? 1 : .76;
  const root = new THREE.Group();
  root.name = cattle ? 'Lane A • Cattle' : 'Lane B • Small ruminants';
  const parts = {};
  for (const key of ['chute','scale','rfid','camera','entry','exit']) {
    const part = new THREE.Group();
    part.name = key;
    parts[key] = part;
    root.add(part);
  }
  const steel = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .41, metalness: .29,
  });
  const cast = (parent, name, layer) => assembly(parent, name, steel, layer);
  const frame = cast(parts.chute, 'Portal frame and hydraulic circuit');
  const scale = cast(parts.scale, 'Load deck and indicator');
  const reader = cast(parts.rfid, 'RFID loop and reader');
  const outer = W + .092 * S;
  const pillarX = L - .085 * S;

  // Deck, non-slip tread, recessed cells and bolted feet.
  scale.box(C.iron, 0, .024, 0, 2 * L, .048, 2 * W + .15 * S);
  scale.box(C.rubber, 0, .048, 0, L*2, .011, 2*W);
  const nTread = cattle ? 36 : 27;
  for (let i=0; i<nTread; i++) {
    scale.box(C.graphite, (i+.5)*2*L/nTread-L, .054, 0, .022*S, .002, 2*W-.032);
  }
  for (const s of sides) {
    scale.box(C.gold, 0, .052, s*(W+.014), 2*L, .009, .029);
    frame.box(C.forest, 0, .115*S, s*outer, L*2, .136*S, .109*S);
    frame.box(C.green, 0, .176*S, s*outer, L*2+.015, .034*S, .136*S);
    frame.box(C.green, 0, H-.079*S, s*outer, L*2, .144*S, .112*S);
    frame.box(C.lit, 0, H-.009*S, s*outer, L*2, .028*S, .141*S);
    frame.rod(C.steel, [-L,H-.19*S,s*outer], [L,H-.19*S,s*outer], .022*S);
    for (const e of sides) {
      const x = pillarX*e, z = outer*s;
      scale.box(C.iron, x, .015, z, .34*S, .03, .33*S);
      scale.box(C.graphite, x, .05, z, .184*S, .055, .173*S);
      scale.box(C.steel, x, .082, z, .209*S, .022, .216*S);
      for (const a of sides) {
        scale.rod(C.steel, [x+a*.124*S,.03,z+s*.119*S], [x+a*.124*S,.057,z+s*.119*S], .019*S, true);
      }
      frame.box(C.green, x, (H+.062)/2, z, .137*S, H-.063, .133*S);
      frame.box(C.forest, x, .183*S, z, .17*S, .165*S, .171*S);
      frame.box(C.forest, x, H-.12*S, z, .167*S, .28*S, .177*S);
      frame.box(C.steel, x, H+.029*S, z, .153*S, .02*S, .159*S);
      for (const y of [.215*S,H-.07*S,H-.181*S]) {
        frame.rod(C.brushed,[x,y,z+s*.08*S],[x,y,z+s*.113*S],.024*S,true);
      }
      // Upper guide carriage, actuator, ram and pressure line.
      const ax = e*(L-.45*S);
      if (s===1) {
        frame.box(C.forest, ax,H+.007*S,0,.131*S,.097*S,2*outer+.2*S);
        frame.box(C.lit, ax,H+.061*S,0,.145*S,.026*S,2*outer+.22*S);
      }
      frame.rod(C.gold,[ax,H+.135*S,s*.024*S], [ax,H+.135*S,s*outer*.65],.05*S);
      frame.rod(C.graphite,[ax,H+.135*S,s*outer*.58], [ax,H+.135*S,s*outer*.65],.056*S);
      frame.hose(C.rubber,[[ax,H+.143*S,s*.095*S],[ax-e*.124*S,H+.208*S,s*.126*S],
        [ax-e*.186*S,H+.128*S,s*outer*.68],[ax-e*.186*S,H+.04*S,s*outer]],.014*S);
    }
  }
  frame.rod(C.iron, [-(L-.45*S),H+.072*S,0], [L-.45*S,H+.072*S,0], .044*S);
  frame.rod(C.gold, [-.31*S,H+.072*S,0], [.31*S,H+.072*S,0], .056*S);
  for (const d of sides) {
    frame.box(C.forest, d*pillarX, H-.012*S,0,.138*S,.148*S,2*outer);
    frame.box(C.green, d*pillarX, H+.048*S,0,.157*S,.056*S,2*outer+.05*S);
  }
  frame.build();
  // A local control pendant faces the protected worker aisle.
  const aisle = cattle ? 1 : -1;
  const controls = cast(parts.chute, 'Operator controls', aisle===1 ? 2 : 3);
  const controlY = cattle ? 1.32 : 1.06;
  controls.frame(v(.25*S, controlY, aisle*(outer+.126*S)),
    new THREE.Quaternion().setFromAxisAngle(up, aisle===1 ? 0 : Math.PI));
  controls.box(C.iron,0,(H-controlY)*.5,-.054*S,.053*S,H-controlY,.055*S);
  controls.box(C.graphite,0,0,0,.268*S,.372*S,.149*S);
  controls.box(C.gold,0,0,.066*S,.246*S,.35*S,.035*S);
  controls.box(C.white,0,.115*S,.087*S,.196*S,.052*S,.008*S);
  controls.rod(C.graphite,[0,.01*S,.081*S],[0,.01*S,.12*S],.059*S);
  controls.rod(0xd42320,[0,.01*S,.12*S],[0,.01*S,.153*S],.071*S);
  for(const d of sides) {
    controls.rod(C.iron,[d*.061*S,-.112*S,.08*S],[d*.061*S,-.112*S,.10*S],.037*S);
    controls.rod(d===1?C.green:C.black,[d*.061*S,-.112*S,.10*S],[d*.061*S,-.112*S,.119*S],.027*S);
  }
  controls.build();

  // Animated panels. The nearer panel is cut away only for its own photo.
  const jaws = [];
  const belt = cattle ? .57 : .32;
  const rail = cattle ? 1.15 : .65;
  const access = L-.23*S;
  for (const s of sides) {
    const panel = cast(parts.chute, s===1 ? 'Left restraint' : 'Right restraint', s===1 ? 2 : 3);
    panel.box(C.green, 0, belt*.62+.04, 0, 2*access, belt*.76-.08, .058*S);
    panel.box(C.forest, 0, belt*.29+.055, s*.033*S, 2*access,.063*S,.04*S);
    panel.box(C.lit, 0, belt, s*.014*S, 2*access, .069*S, .103*S);
    for (const e of sides) {
      panel.box(C.forest,e*access*.49, belt*.655+.051, s*.032*S, access*.86,belt*.35,.016*S);
      panel.box(C.green,e*access*.49, belt*.655+.051, s*.045*S,access*.81,belt*.26,.023*S);
      const ax = e*(L-.45*S);
      panel.box(C.green,ax,(H+.17*S)/2,0,.09*S,H-.2*S,.081*S);
      panel.box(C.forest,ax,H-.235*S,0,.128*S,.197*S,.098*S);
      panel.rod(C.steel,[ax,H-.228*S,0],[ax,H-.228*S,s*.075*S],.036*S,true);
      panel.box(C.forest,ax,H+.079*S,0,.19*S,.044*S,.11*S);
      panel.box(C.lit,ax,H+.123*S,s*.017*S,.111*S,.123*S,.071*S);
      panel.rod(C.brushed,[ax,H+.135*S,-s*.222*S],[ax,H+.135*S,0],.026*S);
      panel.rod(C.steel,[ax-.067*S,H+.135*S,s*.015*S],[ax+.067*S,H+.135*S,s*.015*S],.023*S,true);
      panel.rod(C.green,[e*access,belt,0],[e*access,rail+.24*S,0],.037*S);
      for (const t of [.12,.86]) {
        const x = e*access*t;
        panel.rod(C.steel,[x,belt*.655+.051,s*.047*S],[x,belt*.655+.051,s*.073*S],.016*S,true);
      }
    }
    // Padded inner contact rails and a clear veterinary access bay.
    for (const y of [belt+.075*S,rail]) {
      panel.rod(C.green,[-access,y,0],[access,y,0],.044*S);
      panel.rod(C.graphite,[-access*.57,y,-s*.011*S],[access*.58,y,-s*.011*S],.051*S);
    }
    panel.rod(C.green,[-access,rail+.24*S,0],[access,rail+.24*S,0],.036*S);
    for (const x of [0,access*.39]) {
      panel.rod(C.green,[x,belt,s*.023*S],[x,rail+.24*S,s*.023*S],.033*S);
    }
    // Bent grab rail, retaining pin and linkage.
    const hx = access*.54, hy=rail+.20*S;
    panel.hose(C.highlight,[[hx-.25*S,hy,0],[hx-.25*S,hy+.153*S,s*.08*S],
      [hx-.193*S,hy+.207*S,s*.11*S],[hx+.19*S,hy+.207*S,s*.11*S],
      [hx+.25*S,hy+.153*S,s*.08*S],[hx+.25*S,hy,0]],.024*S);
    panel.rod(C.graphite,[hx-.108*S,hy+.217*S,s*.111*S],[hx+.108*S,hy+.217*S,s*.111*S],.03*S);
    jaws.push({s,mesh:panel.build()});
  }

  // Split sliding leaves, with an unobstructed central path at full travel.
  const leaves = [];
  for (const e of sides) {
    const part = e===1 ? parts.entry : parts.exit;
    const x = e*(L+.022*S);
    const guide = cast(part, 'Sliding gate rail');
    const reach = W*2+.137*S;
    guide.box(C.green,x,H-.068*S,0,.158*S,.156*S,reach*2);
    guide.box(C.forest,x,H-.146*S,0,.146*S,.034*S,reach*2);
    guide.box(C.steel,x+e*.082*S,H-.076*S,0,.012*S,.039*S,reach*2);
    for (const s of sides) {
      guide.box(C.gold,x,H-.077*S,s*reach,.176*S,.192*S,.068*S);
      guide.rod(C.steel,[x,H-.077*S,s*reach],[x+e*.102*S,H-.077*S,s*reach],.03*S,true);
      const leaf = cast(part, 'Sliding leaf', e===-1 ? 4 : undefined);
      const z = s*(W*.5+.005);
      const h = H-.273*S;
      leaf.box(C.forest,x,.166*S,z,.078*S,.123*S,W);
      leaf.box(C.green,x,h,z,.082*S,.079*S,W);
      leaf.box(C.green,x,belt*.515+.093,z,.041*S,belt*.72,W-.035*S);
      leaf.box(C.lit,x,belt*.87+.093,z,.071*S,.048*S,W);
      leaf.box(C.green,x,h*.68,z,.062*S,.062*S,W);
      for (const t of [.06,.94]) {
        leaf.box(t<.5?C.gold:C.green,x,h*.5+.062*S,s*W*t,.074*S,h-.048*S,.06*S);
      }
      for (const t of [.36,.67]) {
        leaf.rod(C.green,[x,belt*.79,s*W*t],[x,h,s*W*t],.022*S);
      }
      for (const t of [.21,.79]) {
        const zz=s*W*t;
        leaf.box(C.iron,x,H-.204*S,zz,.039*S,.163*S,.055*S);
        leaf.rod(C.graphite,[x,H-.167*S,zz],[x+e*.094*S,H-.167*S,zz],.059*S);
        leaf.rod(C.steel,[x+e*.092*S,H-.167*S,zz],[x+e*.103*S,H-.167*S,zz],.029*S,true);
      }
      leaves.push({s,e,mesh:leaf.build()});
    }
    guide.build();
  }

  // Local operator readout. It is deliberately separate from the gate travel.
  const screenX = L*.66, screenZ = cattle ? 1.17 : .90;
  const screenY = cattle ? 1.49 : 1.25;
  const screenWidth = cattle ? .79 : .67;
  const screenHeight = screenWidth * 224/512;
  const displayQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-.19, -.18, 0,'YXZ'));
  scale.box(C.iron,screenX,.026,screenZ,.335,.052,.29);
  for (const a of sides) for (const b of sides) {
    const px=screenX+.125*a, pz=screenZ+.1*b;
    scale.rod(C.steel,[px,.05,pz],[px,.076,pz],.018,true);
  }
  scale.rod(C.forest,[screenX,.05,screenZ],[screenX,.21,screenZ],.096);
  scale.rod(C.steel,[screenX,.21,screenZ],[screenX,screenY,screenZ],.045);
  scale.rod(C.iron,[screenX,screenY-.34,screenZ],[screenX,screenY-.12,screenZ],.06);
  scale.hose(C.rubber,[[screenX-.037,.098,screenZ],[screenX-.116,.041,screenZ-.064],
    [screenX-.11,.034,outer+.16],[screenX-.04,.09,outer+.03]],.016);
  scale.frame(v(screenX,screenY,screenZ),displayQuat);
  scale.box(C.iron,0,0,-.032,screenWidth+.126,screenHeight+.143,.157);
  scale.box(C.graphite,0,0,.026,screenWidth+.109,screenHeight+.119,.076);
  scale.box(C.black,0,0,.061,screenWidth+.022,screenHeight+.025,.011);
  scale.box(C.steel,0,screenHeight*.5+.066,.042,screenWidth+.151,.025,.219);
  for (let i=0;i<4;i++) {
    scale.box([C.steel,C.gold,C.orange,C.green][i],screenWidth*.20+i*.049,-screenHeight*.5-.033,.066,.036,.019,.01);
  }
  scale.build();
  const drawWeight = lcd(parts.scale,screenX,screenY,screenZ,screenWidth,screenHeight,displayQuat);

  // Radio reader mounted at the outside of the entry portal.
  const tagX = L-.3*S, tagY = cattle ? 1.33 : .77, tagZ = outer+.035;
  reader.box(C.graphite,tagX,tagY,tagZ,.297*S,.522*S,.097*S);
  reader.box(C.gold,tagX,tagY,tagZ+.045*S,.277*S,.486*S,.055*S);
  reader.box(C.black,tagX,tagY+.022*S,tagZ+.081*S,.229*S,.38*S,.024*S);
  reader.box(C.iron,tagX,tagY-.29*S,tagZ,.14*S,.115*S,.115*S);
  reader.hose(C.black,[[tagX,tagY-.326*S,tagZ],[tagX,tagY-.439*S,tagZ+.04],
    [tagX+.14*S,tagY-.463*S,tagZ+.031],[pillarX,tagY-.31*S,tagZ]],.019*S);
  for (let i=1;i<=3;i++) {
    const arc = [];
    for(let j=-4;j<=4;j++) {
      const a=j*.224;
      arc.push([tagX+S*(Math.cos(a)*.045*i-.06),tagY+S*(Math.sin(a)*.045*i+.045),tagZ+.096*S]);
    }
    reader.hose(C.brushed,arc,.007*S);
  }
  reader.build();
  const led = new THREE.Mesh(new THREE.BoxGeometry(.158*S,.032*S,.015*S),
    new THREE.MeshBasicMaterial({color: C.gold, toneMapped: false}));
  led.name='Reader status';
  led.position.set(tagX,tagY-.129*S,tagZ+.101*S);
  parts.rfid.add(led);

  // A short-range antenna sits at tag height opposite the access bay.
  const coil = cast(parts.rfid,'Ear-level antenna',aisle===1 ? 3 : 2);
  const coilX = cattle ? -.96 : -.43, coilZ = -aisle*(outer+.065*S);
  coil.frame(v(coilX,tagY,coilZ),new THREE.Quaternion());
  coil.box(C.forest,0,(H-tagY)*.5,0,.057*S,H-tagY,.046*S);
  coil.box(C.graphite,0,0,0,.22*S,.36*S,.049*S);
  coil.box(C.iron,0,0,-aisle*.024*S,.19*S,.325*S,.012*S);
  for(const d of sides) {
    coil.box(C.gold,d*.078*S,0,-aisle*.033*S,.011*S,.277*S,.009*S);
    coil.box(C.gold,0,d*.137*S,-aisle*.033*S,.155*S,.011*S,.009*S);
  }
  coil.hose(C.rubber,[[.036*S,.16*S,0],[.056*S,.278*S,-aisle*.011*S],
    [.035*S,H-tagY-.122*S,0],[0,H-tagY-.048*S,aisle*.04*S]],.011*S);
  coil.build();

  // Cameras share the exact pose of the lens model, including the downward pitch.
  const cameras = [], frusta = [];
  const cone = new THREE.MeshBasicMaterial({
    color: 0x35ede1, transparent: true, opacity: .089, depthWrite: false, side: THREE.DoubleSide,
  });
  const edge = new THREE.LineBasicMaterial({
    color: 0x50fff3, transparent: true, opacity: .63, depthWrite: false,
  });
  const housings = cast(parts.camera,'Fixed IP cameras and mounting columns');
  const strobes = [];
  const strobe = new THREE.MeshBasicMaterial({color:0xfffcdf, toneMapped:false});
  // Front portrait frames the ears, eyes and muzzle. Both side lenses
  // cover the entire animal, from horns to hooves.
  const poses = [
    [v(cattle ? -3.22 : -2.14, cattle ? 2.07 : 1.54, 0), v(cattle ? -.92 : -.44, cattle ? 1.27 : .79, 0), cattle ? 23.5 : 20.5],
    ...[1,-1].map(s => [v(cattle ? .13 : .10, cattle ? 1.38 : .93, s*(cattle ? 1.975 : 1.76)),
        v(cattle ? -.08 : -.04, cattle ? .81 : .465, 0), cattle ? 54 : 35])
  ];
  poses.forEach(([eye, target, fov], i) => {
    const cam = new THREE.PerspectiveCamera(fov,1.5,.045,90);
    cam.name = ['Front', 'Left', 'Right'][i];
    cam.position.copy(eye);
    cam.lookAt(target);
    // Layer 0 is the ordinary scene. Exclude only the foreground barrier.
    cam.layers.enable(i===1 ? 3 : 2);
    cam.layers.enable(i===0 ? 3 : 4);
    parts.camera.add(cam);
    cameras.push(cam);
    frusta.push(...coverageVolume(cam,eye.distanceTo(target),cone,edge));

    const base = v(0,.018,.195).applyQuaternion(cam.quaternion).add(eye);
    const poleZ = i===0 ? -(W+.32) : base.z;
    const top = base.y+(i===0?.245:0);
    housings.box(C.iron,base.x,.024,poleZ,.251,.048,.251);
    for (const a of sides) for (const b of sides) {
      const x = base.x+.091*a, z=poleZ+.091*b;
      housings.rod(C.brushed,[x,.042,z],[x,.071,z],.014,true);
    }
    housings.rod(C.forest,[base.x,.049,poleZ],[base.x,.177,poleZ],.077);
    housings.rod(C.steel,[base.x,.139,poleZ],[base.x,top,poleZ],.041);
    housings.rod(C.iron,[base.x,top-.124,poleZ],[base.x,top+.012,poleZ],.052);
    if(i===0) {
      housings.box(C.steel,base.x,top,poleZ*.5,.073,.073,Math.abs(poleZ)+.087);
      housings.rod(C.iron,[base.x,top-.325,poleZ],[base.x,top,poleZ+.344],.024);
      housings.rod(C.iron,[base.x,top,0],[base.x,base.y,0],.035);
    }
    housings.box(C.white,base.x,top-.254,poleZ+.048,.136,.17,.075);
    housings.box(C.iron,base.x,top-.255,poleZ+.088,.113,.131,.007);
    housings.frame(eye,cam.quaternion);
    housings.box(C.white,0,0,.151,.183,.157,.285);
    housings.box(C.brushed,0,.085,.121,.217,.032,.349);
    for (const s of sides) housings.box(C.steel,.099*s,.058,.122,.017,.059,.347);
    housings.box(C.graphite,0,0,.013,.168,.145,.023);
    housings.rod(C.black,[0,0,.018],[0,0,.003],.057);
    housings.rod(0x254251,[0,0,.004],[0,0,.001],.037);
    housings.rod(C.brushed,[-.012,.012,.002],[-.012,.012,0],.009);
    housings.rod(C.lit,[.062,.049,.002],[.062,.049,0],.009);
    housings.frame(v(0,0,0),new THREE.Quaternion());
    const flash = new THREE.Mesh(new THREE.SphereGeometry(.095,10,6),strobe);
    flash.position.copy(eye);
    flash.layers.set(1);
    flash.raycast = () => {};
    parts.camera.add(flash);
    strobes.push(flash);
  });
  housings.build();

  const clamp = (n, lo=0, hi=1) => Math.max(lo, Math.min(hi, n));
  function update({secured=0, entryOpen=0, exitOpen=0, weight=0, identified=false,
      coverage=false, flashing=false, stable=false, width=W*2}={}) {
    const padLimit = cattle ? .445 : .254;
    const atRest = clamp(width/2+.045*S,padLimit+.043*S,W+.045*S);
    const opening = THREE.MathUtils.lerp(atRest,padLimit,clamp(secured));
    for (const {s,mesh} of jaws) mesh.position.z = s*opening;
    for (const {s,e,mesh} of leaves) {
      mesh.position.z = s*(W+.063*S)*clamp(e===1 ? entryOpen : exitOpen);
    }
    for (const o of frusta) o.visible = !!coverage;
    for (const o of strobes) o.visible = !!flashing;
    cone.opacity = flashing ? .22 : .089;
    led.material.color.setHex(identified ? 0x5ff598 : C.gold);
    drawWeight(weight,stable,cattle);
  }
  update();
  return {root,parts,cameras,update};
}
