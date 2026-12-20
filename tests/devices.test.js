import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createDeviceHub, devices} from '../hardware.js';

const source = 'simulation';
const occupied = {source, onPlatform:true, empty:false, workerClear:false};
const tag = '384 000 184 0247';
const shot = {source, view:1, time:1234, score:75, blurry:false, image:'data:image/jpeg;base64,/9j/2Q=='};

// Exercise alternate providers through the same boundary as a processing run.
function fixture(t, small=false) {
  const hub = createDeviceHub();
  t.after(() => hub.dispose());
  const raw = devices(small);
  hub.register('fixture', () => raw);
  const ports = hub.open({id:'test', provider:'fixture', small});
  return {raw, ports};
}

test('Default lane sessions have independent readings, calibration and lifetimes', () => {
  const hub = createDeviceHub();
  const a = hub.open({id:'A'}), b = hub.open({id:'B', small:true});
  assert.equal(a.source, source);
  assert.equal(a.rfid.read(tag, a.position.read(1,0)), null);
  assert.equal(a.rfid.read(tag, a.position.read(3,0)).tag, tag);
  assert.equal(a.scale.reference, 100);
  assert.equal(b.scale.reference, 20);
  for(let i=0; i<10; i++) {
    a.scale.sample(524.8,3);
    b.scale.sample(41.75,3);
  }
  assert.deepEqual([a.scale.kg,a.scale.stable,b.scale.kg,b.scale.stable],[524.8,true,41.75,true]);
  assert.throws(() => b.scale.calibrate(301,true));
  assert.throws(() => b.scale.calibrate(15,false));
  assert.throws(() => b.scale.tare(false));
  b.scale.calibrate(15,true);
  assert.deepEqual([b.scale.kg,b.scale.stable,b.scale.reference],[0,false,15]);
  assert.equal(a.scale.kg,524.8);
  hub.close('A');
  assert.deepEqual([a.scale.kg,a.scale.stable],[0,false]);
  assert.throws(() => a.position.read(3,0),/closed/);
  const replacement = hub.open({id:'A'});
  assert.throws(() => a.scale.reset(),/closed/);
  assert.equal(replacement.scale.reference,100);
  hub.dispose();
  assert.throws(() => b.scale.tare(true),/closed/);
  assert.throws(() => hub.open({id:'C'}),/disposed/);
});

test('Unregistering a provider releases only its sessions, each exactly once', () => {
  const hub = createDeviceHub(), released = [];
  const remove = hub.register('mock', ({id,provider,small,render}) => {
    assert.equal(provider,'mock');
    return {...devices(small,render), dispose:()=>released.push(id), actuator:()=>assert.fail()};
  });
  const other = hub.open({id:'other'});
  const a = hub.open({id:'A',provider:'mock',small:true});
  const b = hub.open({id:'B',provider:'mock'});
  assert.equal(a.scale.reference,20);
  assert.equal(a.actuator,undefined);
  assert.throws(() => hub.register('mock',()=>{}),/Duplicate/);
  assert.throws(() => hub.open({id:'A'}),/already open/);
  hub.close('A');
  remove();
  remove();
  assert.throws(() => b.cameras.capture(1),/closed/);
  assert.throws(() => hub.open({id:'B',provider:'mock'}),/Unknown/);
  assert.equal(other.position.read(0,0).empty,true);
  hub.dispose();
  assert.deepEqual(released,['A','B']);
});

test('Providers with missing ports or a non-simulation source are released before use', () => {
  const hub = createDeviceHub();
  let released = 0;
  for(const bad of [{source:undefined},{source:'live'},{position:null},{rfid:{}},{cameras:{}},{scale:{sample(){}}}]) {
    const unregister = hub.register('bad',()=>({...devices(false),...bad,dispose(){released++}}));
    assert.throws(() => hub.open({id:'station',provider:'bad'}),TypeError);
    unregister();
  }
  assert.equal(released,6);
  assert.equal(hub.open({id:'station'}).source,source);
  hub.dispose();
});

test('Only consistent, explicitly simulated occupancy and tag samples are accepted', t => {
  const {ports,raw}=fixture(t);
  for(const invalid of [{empty:true},{onPlatform:1},{workerClear:null},{source:'live'}]) {
    raw.position.read=()=>({...occupied,...invalid});
    assert.throws(()=>ports.position.read(3,0),TypeError);
  }
  raw.rfid.read=()=>null;
  assert.equal(ports.rfid.read(tag,occupied),null);
  assert.throws(()=>ports.rfid.read(tag,{...occupied,source:'live'}),TypeError);
  for(const invalid of [{tag:''},{tag:'<tag>'},{tag:42},{time:-1},{source:undefined}]) {
    raw.rfid.read=()=>({tag,time:123,source,...invalid});
    assert.throws(()=>ports.rfid.read(tag,occupied),TypeError);
  }
  raw.source='live';
  assert.throws(()=>ports.scale.reset(),TypeError);
});

test('Invalid scale samples invalidate any previous stable result', t => {
  const {ports,raw}=fixture(t,true);
  const good={source,kg:28.35,stable:true};
  for(const invalid of [{kg:0},{kg:-1},{kg:NaN},{kg:301},{stable:1},{source:'physical'}]) {
    raw.scale.sample=()=>good;
    assert.deepEqual(ports.scale.sample(),good);
    raw.scale.sample=()=>({...good,...invalid});
    assert.throws(()=>ports.scale.sample(),TypeError);
    assert.deepEqual([ports.scale.kg,ports.scale.stable],[0,false]);
  }
});

test('Camera validation binds the requested view to a local image and retains blur flags', t => {
  const {ports,raw}=fixture(t);
  raw.cameras.capture=()=>null;
  assert.equal(ports.cameras.capture(1),null);
  raw.cameras.capture=()=>shot;
  assert.deepEqual(ports.cameras.capture(1),shot);
  assert.throws(()=>ports.cameras.capture(3),RangeError);
  for(const flagged of [{score:1},{blurry:true}]) {
    raw.cameras.capture=()=>({...shot,...flagged});
    assert.equal(ports.cameras.capture(1).blurry,true);
  }
  for(const invalid of [{view:2},{time:NaN},{score:-1},{image:'https://example.invalid/cam.jpg'},{blurry:0},{source:'ip-camera'}]) {
    raw.cameras.capture=()=>({...shot,...invalid});
    assert.throws(()=>ports.cameras.capture(1),TypeError);
  }
});
