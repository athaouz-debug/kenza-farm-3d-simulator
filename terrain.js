import * as T from 'three';

// Metres, with the world origin at the centre of the parcel. The slab surface
// is at y = 0. This is the elevation of the surrounding turf, below that slab.
export const TURF_Y = -.16;
const SIDE = 440, HALF = SIDE / 2, CELLS = 100, STEP = SIDE / CELLS;

export function normalizeLand(land = {}) {
  if (!land || typeof land !== 'object' || Array.isArray(land)) throw new TypeError('Expected land dimensions');
  const { width = SIDE, depth = SIDE, flat = false } = land;
  if (![width, depth].every(n => Number.isFinite(n) && n > 0 && Math.fround(n/2) > 0 && Number.isFinite(Math.fround(n)))) {
    throw new RangeError('Land width and depth must be positive finite metres');
  }
  if (typeof flat !== 'boolean') throw new TypeError('flat must be a boolean');
  return { width, depth, flat };
}

// Keep the existing field and its neighbouring trees identical across resizes
// and independent re-mounts. These were the first 101 × 101 vegetation samples.
let seed = 781;
const shades = Float64Array.from({length:(CELLS + 1)**2}, () => (seed=seed*16807 % 2147483647) / 2147483647);
export function siteRandom() {
  let n = seed;
  return () => (n=n*16807 % 2147483647) / 2147483647;
}

// Retain the exact central grid. Add progressively coarser peripheral strips
// as the land grows. Maximum cost is a single indexed 127 × 127 vertex mesh.
const baseAxis=Array.from({length:CELLS+1},(_,i)=>Math.fround(i*STEP-HALF));
function axis(span) {
  const edge = Math.fround(span/2), right = [];
  const center = baseAxis.filter(q=>Math.abs(q)<edge);
  for (let i=0; i<12; i++) {
    const point = Math.fround(HALF+STEP*2**i);
    if (point < edge) right.push(point);
  }
  right.push(edge);
  return [...right.map(x=>-x).reverse(), ...center, ...right];
}

function interval(values,n) {
  let lo=0,hi=values.length-1;
  while (hi-lo>1) {
    const mid=(lo+hi)>>1;
    if (values[mid]<=n) lo=mid;
    else hi=mid;
  }
  return lo;
}

const tex = (q,j)=>baseAxis[j]===q ? j/CELLS : .5+q/SIDE;

function makeGrid({width,depth,flat}) {
  const xs=axis(width), zs=axis(depth), stride=xs.length;
  const geometry=new T.PlaneGeometry(width,depth,stride-1,zs.length-1);
  const {position,uv}=geometry.attributes;
  const colors=new T.BufferAttribute(new Float32Array(position.count*3),3);
  for (let row=0;row<zs.length;row++) {
    const z=zs[row];
    for (let col=0;col<xs.length;col++) {
      const x=xs[col], i=row*stride+col;
      const ix=Math.round(x/STEP)+50, iz=Math.round(z/STEP)+50;
      const base=Math.max(Math.abs(x),Math.abs(z))<=HALF;
      const value=base ? shades[iz*101+ix] : ((Math.imul(ix,73856093)^Math.imul(iz,19349663))>>>0)/4294967296;
      const s=.68+.52*value;
      colors.setXYZ(i,s,1.18*s,.91*s);

      // Preserve the original backdrop. Outside the central field taper the
      // hills back down to the planning datum instead of growing them forever.
      const fade=Math.max(0,1-Math.max(0,Math.abs(x)-HALF,Math.abs(z)-HALF)/100);
      const h=flat?0:Math.max(Math.hypot(x,z)-28,0)*.12*Math.abs(Math.sin(x*.04)*Math.cos(z*.05))*fade;
      position.setXYZ(i,x,-z,h);
      // Keep the original UVs where possible, with world-anchored repeat outside.
      if (width!==SIDE || depth!==SIDE) {
        uv.setXY(i,tex(x,ix),1-tex(z,iz));
      }
    }
  }
  geometry.setAttribute('color',colors);

  function heightAt(x,z) {
    if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x)>width/2 || Math.abs(z)>depth/2) return null;
    if (flat) return TURF_Y;
    const col=interval(xs,x), row=interval(zs,z);
    const u=T.MathUtils.clamp((x-xs[col])/(xs[col+1]-xs[col]),0,1);
    const v=T.MathUtils.clamp((z-zs[row])/(zs[row+1]-zs[row]),0,1);
    const i=row*stride+col;
    const left=position.getZ(i+stride),right=position.getZ(i+1);
    // PlaneGeometry's diagonal runs from lower left to upper right. Match
    // those exact two triangles so a walker and a placed model share a floor.
    const elevation=u+v<=1
      ? (1-u-v)*position.getZ(i)+v*left+u*right
      : (u+v-1)*position.getZ(i+stride+1)+(1-u)*left+(1-v)*right;
    return TURF_Y+elevation;
  }
  return { geometry, heightAt };
}

export function createTerrain(land, map=null) {
  let size=normalizeLand(land), grid=makeGrid(size), disposed=false;
  const material=new T.MeshStandardMaterial({map,color:0x9cc673,roughness:1,vertexColors:true});
  const ground=new T.Mesh(grid.geometry,material);
  ground.rotation.x=-Math.PI/2;
  ground.position.y=TURF_Y;
  ground.receiveShadow=true;
  return {
    ground,
    heightAt:(x,z)=>grid.heightAt(x,z),
    resize(next) {
      if (disposed) throw new Error('Terrain has been disposed');
      const updated=normalizeLand({...size,...next});
      if (size.width===updated.width && size.depth===updated.depth && size.flat===updated.flat) return;
      const replacement=makeGrid(updated);
      ground.geometry=replacement.geometry;
      grid.geometry.dispose();
      size=updated; grid=replacement;
    },
    dispose() {
      if (disposed) return;
      disposed=true;
      ground.removeFromParent();
      grid.geometry.dispose();
      material.dispose();
    }
  };
}
