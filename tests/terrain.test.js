import * as T from 'three';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTerrain, siteRandom, normalizeLand, TURF_Y } from '../terrain.js';

test('Default pasture matches the existing vertex data and vegetation seed exactly', () => {
  const reference=new T.PlaneGeometry(440,440,100,100);
  const pos=reference.attributes.position,colors=[];
  let seed=781;
  const random=()=> (seed=seed*16807%2147483647)/2147483647;
  for (let i=0;i<pos.count;i++) {
    const x=pos.getX(i),z=pos.getY(i),s=.68+.52*random();
    colors.push(s,1.18*s,.91*s);
    pos.setZ(i,Math.max(Math.hypot(x,z)-28,0)*.12*Math.abs(Math.sin(x*.04)*Math.cos(z*.05)));
  }
  reference.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const terrain=createTerrain(), actual=terrain.ground.geometry;
  for (const key of ['color','position','uv','normal']) {
    assert.deepEqual(actual.attributes[key].array,reference.attributes[key].array,key);
  }
  assert.deepEqual(actual.index.array,reference.index.array);
  assert.equal(terrain.heightAt(0,0),TURF_Y);
  const a=siteRandom(),b=siteRandom();
  for (let k=0;k<40;k++) { const expected=random();assert.equal(a(),expected);assert.equal(b(),expected) }
  terrain.dispose();reference.dispose();
});

test('Expanding renders one bounded mesh with unchanged local relief, tones and UVs', () => {
  const terrain=createTerrain(), mesh=terrain.ground, old=mesh.geometry;
  const samples=[[17,2],[-137.88,192.1],[98,32]].map(([x,z])=>({x,z,h:terrain.heightAt(x,z)}));
  let releases=0;
  old.addEventListener('dispose',()=>releases++);
  terrain.resize({width:440,depth:440});
  assert.equal(mesh.geometry,old);
  terrain.resize({width:6000,depth:8100});
  assert.equal(terrain.ground,mesh);
  assert.equal(releases,1);
  assert.ok(mesh.geometry.attributes.position.count<=127**2);
  assert.equal(mesh.geometry.groups.length,0);
  assert.equal(terrain.heightAt(3000,4050),TURF_Y);
  assert.equal(terrain.heightAt(3000.01,0),null);
  for (const {x,z,h} of samples) assert.equal(terrain.heightAt(x,z),h);
  const attr=mesh.geometry.attributes;
  const shift=(mesh.geometry.parameters.widthSegments-100)/2;
  const rowShift=(mesh.geometry.parameters.heightSegments-100)/2;
  for (const i of [0,314,3356,5101,10200]) {
    const to=(Math.floor(i/101)+rowShift)*(mesh.geometry.parameters.widthSegments+1)+shift+(i%101);
    for (const key of ['position','color','uv']) {
      const len=attr[key].itemSize;
      assert.deepEqual(old.attributes[key].array.slice(i*len,(i+1)*len),attr[key].array.slice(to*len,(to+1)*len));
    }
  }
  terrain.resize({flat:true});
  assert.equal(terrain.heightAt(-137.88,192.1),TURF_Y);
  assert.equal(terrain.heightAt(3000,4050),TURF_Y);
  terrain.dispose();
});

test('Height samples hit the same triangles as a ray through a rectangular terrain', () => {
  const land={width:1084.35,depth:182.49};
  const terrain=createTerrain(land);
  terrain.ground.updateMatrixWorld(true);
  const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0);
  for (const [x,z] of [[-541.9,89.6],[.9,-12.7],[-103.66,.77],[-124.7,29.23],[253.1,-81.77],[300,40]]) {
    ray.set(new T.Vector3(x,100,z),down);
    const contact=ray.intersectObject(terrain.ground)[0];
    assert.ok(contact);
    assert.ok(Math.abs(terrain.heightAt(x,z)-contact.point.y)<1e-9);
  }
  assert.equal(terrain.heightAt(0,land.depth),null);
  terrain.dispose();
});

test('Invalid sizes are rejected atomically. Disposal is idempotent', () => {
  assert.deepEqual(normalizeLand(),{width:440,depth:440,flat:false});
  const terrain=createTerrain();
  const old=terrain.ground.geometry;
  for (const width of [NaN,-1,0,'100',null,Infinity]) assert.throws(()=>terrain.resize({width}));
  assert.throws(()=>terrain.resize({flat:1}));
  assert.equal(terrain.ground.geometry,old);
  const root=new T.Scene();root.add(terrain.ground);
  let released=0;old.addEventListener('dispose',()=>released++);
  terrain.dispose();terrain.dispose();
  assert.equal(released,1);assert.equal(root.children.length,0);
  assert.throws(()=>terrain.resize({width:900}));
});
