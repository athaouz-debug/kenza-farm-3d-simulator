// Run with node --test tests/workflow.test.js. The canvas backing pixels are
// deterministic test fixtures. No browser, external hardware or storage required.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Run, actions, day, demo, digits, gain, saveWeight, species, steps } from '../processing.js';
import { devices, sharpness, SimulatedScale } from '../hardware.js';

const width=64, height=48;
function pattern(flat) {
  const data=new Uint8ClampedArray(4*width*height);
  for(let i=0;i<width*height;i++) {
    const value=flat ? 128 : (i%width)%8<4 ? 225 : 25;
    data.set([value,value,value,255],i*4);
  }
  return {width,height,data};
}
const sharp=pattern(false), soft=pattern(true);

// Exercise SimulatedCameras.capture itself. Stand in only for the browser's
// canvas drawing and JPEG encoding, including a uniform low-detail input.
function installCanvas(t) {
  const previous=globalThis.document;
  t.after(()=>{if(previous===undefined) delete globalThis.document;else globalThis.document=previous});
  globalThis.document={createElement(name){
    assert.equal(name,'canvas');
    const ctx={
      drawImage(frame){this.pixels=this.filter==='blur(5px)'?soft:frame},
      getImageData(){return this.pixels}
    };
    return {getContext:()=>ctx,toDataURL:()=> 'data:image/jpeg;base64,TEST'};
  }};
}
function setup(t,i,{manual=false,fresh=false}={}) {
  installCanvas(t);
  const hw=devices(i!==0,()=>sharp);
  const registered=demo(i);
  const records=new Map([[registered.tag,registered]]);
  const events=[];
  const db={get:tag=>records.get(tag),save:r=>records.set(r.tag,r)};
  const run=new Run(i,hw,db,(_,event)=>events.push(event));
  run.reset(fresh);
  run.manual=manual;
  return {run,events,registered,records,hw};
}
function advance(run,one=false) {
  run.play(one);
  let remaining=1500;
  while(run.playing&&remaining-->0) run.tick(.1);
  assert.ok(remaining>0,'workflow should pause for an operator or finish');
  return run.waiting;
}

for(const [i,kind] of species.entries()) {
  test(kind+' • automatic operation, supervised restraint and release',t=>{
    const {run,events,registered,hw}=setup(t,i);
    const initialCount=registered.weights.length;
    assert.equal(run.capture(0),false);
    assert.equal(run.approve('secure'),false);
    assert.equal(run.approve('release'),false);
    assert.equal(advance(run),'secure');
    assert.equal(run.step,4);
    assert.equal(run.record,registered);
    assert.equal(run.tag,registered.tag);
    assert.equal(run.locked,false);
    assert.equal(run.capture(1),false);
    const read=hw.position.read.bind(hw.position);
    hw.position.read=(...args)=>({...read(...args),onPlatform:false});
    assert.equal(run.approve('secure'),false,'no restraint off the platform');
    hw.position.read=read;
    assert.equal(run.approve('secure'),true);
    assert.equal(advance(run,true),'');
    assert.equal(run.step,5);
    run.play();
    run.tick(1);
    assert.equal(run.saved,false);
    assert.equal(run.capture(2),false);
    assert.equal(registered.weights.length,initialCount);
    assert.equal(advance(run),'release');
    assert.equal(run.step,9);
    assert.equal(run.released,false);
    assert.equal(hw.scale.stable,true);
    assert.equal(registered.weights.length,initialCount+1);
    assert.equal(registered.weights.at(-1).kg,[524.8,41.75,28.35][i]);
    assert.equal(registered.photos.length,3);
    for(const [view,photo] of run.shots.entries()) {
      assert.equal(photo.view,view);
      assert.equal(photo.tag,run.tag);
      assert.equal(photo.id,registered.id);
      assert.equal(photo.kg,registered.weights.at(-1).kg);
      assert.ok(Number.isFinite(photo.time));
      assert.equal(photo.source,'simulation');
      assert.equal(photo.blurry,false);
    }
    assert.equal(registered.care[0].type,'Training session');
    assert.equal(registered.status,'Care complete');
    hw.position.read=(...args)=>({...read(...args),workerClear:false});
    assert.equal(run.approve('release'),false,'worker in path');
    hw.position.read=read;
    run.isolate=i===1;
    assert.equal(run.approve('release'),true);
    assert.equal(run.capture(0),false);
    assert.equal(advance(run),'done');
    assert.equal(run.step,steps.length-1);
    assert.equal(registered.status,i===1?'Isolation':'Paddock');
    assert.equal(run.position.empty,true);
    assert.equal(run.kg,0);
    assert.deepEqual(events,['secure','release','done']);
    run.reset();
    assert.equal(run.step,0);
    assert.equal(run.locked||run.released||run.saved||run.done,false);
    assert.equal(run.record,null);
    assert.ok(run.shots.every(f=>f===null));
  });
}

test('Unknown tag pauses once, keeps scanned identity and creates an empty profile',t=>{
  const {run,events,records,registered}=setup(t,2,{fresh:true});
  assert.equal(advance(run),'register');
  assert.equal(run.step,3);
  assert.equal(run.record,undefined);
  assert.equal(run.tag,run.tagNumber);
  assert.notEqual(run.tag,registered.tag);
  assert.deepEqual(events,['register']);
  assert.equal(run.approve('secure'),false);
  const data={id:'TEST-0313',tag:'incorrect',species:0,months:18,sex:'Female',breed:'West African Dwarf'};
  run.register(data);
  assert.equal(run.record.tag,run.tagNumber);
  assert.equal(run.record.species,2);
  assert.equal(run.record.id,data.id);
  assert.equal(run.record.weights.length,0);
  assert.equal(run.record.care.length,0);
  assert.equal(run.record.photos.length,0);
  assert.equal(records.get(run.tag),run.record);
  assert.equal(advance(run),'secure');
  assert.ok(run.approve('secure'));
  assert.equal(advance(run),'release');
  assert.equal(run.record.weights.length,1);
  assert.equal(gain(run.record).previous,undefined);
  assert.equal(registered.photos.length,0);
});

test('Manual gates and camera views require separate commands and each step pauses',t=>{
  const {run}=setup(t,1,{manual:true});
  for(const [i,key] of ['intake','sweep','entry'].entries()){
    assert.equal(run.step,i);
    assert.equal(run.waiting,key);
    assert.equal(run.approve('release'),false);
    assert.equal(run.approve(key),true);
    advance(run);
    assert.equal(run.step,i+1);
  }
  assert.equal(advance(run),'secure');
  assert.ok(run.approve('secure'));
  advance(run);
  assert.equal(run.step,5);
  assert.equal(advance(run),'capture');
  assert.equal(run.record.photos.length,0);
  assert.ok(run.capture(0));
  assert.ok(run.capture(1));
  assert.equal(run.waiting,'capture');
  assert.equal(run.capture(2,true).blurry,true);
  assert.equal(run.record.photos.length,2,'blurred image excluded from history');
  assert.equal(run.waiting,'retake');
  assert.ok(run.capture(2));
  assert.equal(run.record.photos.length,3);
  assert.equal(advance(run),'');
  assert.equal(run.step,7);
  advance(run);
  assert.equal(run.step,8);
  const observed=new Set();
  run.play();
  while(run.playing){observed.add(run.action);run.tick(.25)}
  assert.deepEqual([...observed],actions);
  assert.equal(run.waiting,'release');
  assert.ok(run.approve('release'));
  advance(run);
  assert.equal(run.step,10);
  advance(run);
  assert.equal(run.step,11);
  assert.equal(advance(run),'done');
});

test('Automatic capture pauses for low-detail images and resumes after retake',t=>{
  const {run,hw}=setup(t,0);
  assert.ok(sharpness(sharp)>24);
  assert.equal(sharpness(soft),0);
  hw.cameras.render=view=>view===1?soft:sharp;
  advance(run);
  assert.ok(run.approve('secure'));
  assert.equal(advance(run),'retake');
  assert.equal(run.record.photos.length,1);
  assert.equal(run.shots[1].blurry,true);
  assert.equal(run.approve('release'),false);
  hw.cameras.render=()=>sharp;
  assert.equal(run.capture(1).blurry,false);
  assert.equal(advance(run),'release');
  assert.deepEqual(run.record.photos.map(f=>f.view).sort(),[0,1,2]);
});

test('Emergency stop freezes motion, capture and approvals. Reset clears authorizations',t=>{
  const {run}=setup(t,0);
  advance(run);
  run.halt();
  assert.equal(run.approve('secure'),false);
  run.reset();
  advance(run);
  assert.ok(run.approve('secure'));
  advance(run,true);
  advance(run,true);
  assert.equal(run.step,6);
  run.play();
  run.tick(.1);
  run.halt();
  const elapsed=run.elapsed;
  run.tick(30);
  assert.equal(advance(run),'stop');
  assert.equal(run.elapsed,elapsed);
  assert.equal(run.capture(0),false);
  assert.equal(run.approve('release'),false);
  run.reset();
  assert.equal(run.waiting,'');
  assert.equal(run.locked,false);
  assert.equal(run.released,false);
  assert.equal(run.saved,false);
});

test('Unstable measurement blocks saving, photography and workflow advancement',t=>{
  const {run,registered}=setup(t,0);
  const count=registered.weights.length;
  run.load=0;
  advance(run);
  assert.ok(run.approve('secure'));
  advance(run);
  assert.equal(run.step,5);
  assert.equal(run.saved,false);
  assert.equal(run.capture(0),false);
  assert.equal(registered.weights.length,count);
});

test('RFID only reports a simulated read for an occupied station',()=>{
  const {position,rfid}=devices(false,()=>{});
  assert.equal(rfid.read('123',position.read(1,.8)),null);
  const hit=rfid.read('123',position.read(3,.5));
  assert.equal(hit.tag,'123');
  assert.equal(hit.source,'simulation');
  assert.equal(position.read(9,0).workerClear,true);
  assert.equal(position.read(8,.99).workerClear,false);
});

for(const small of [false,true]) {
  test((small?'Small-stock':'Cattle')+' scale • tare, calibration, precision and stable readings',()=>{
    const scale=new SimulatedScale(small);
    const kg=small?43.257:502.764;
    assert.throws(()=>scale.tare(false));
    assert.throws(()=>scale.calibrate(10,false));
    for(const invalid of [NaN,Infinity,0,-1,small?301:1501]) assert.throws(()=>scale.calibrate(invalid,true));
    scale.calibrate(small?20:100,true);
    for(let i=0;i<9;i++) assert.equal(scale.sample(kg,i*.1).stable,false);
    for(let i=9;i<=35;i++) scale.sample(kg,i*.1);
    assert.equal(scale.stable,true);
    assert.equal(scale.kg,+kg.toFixed(digits(small?1:0)));
    assert.equal(scale.sample(kg,3.6).source,'simulation');
    scale.tare(true);
    assert.equal(scale.stable,false);
    assert.equal(scale.kg,0);
    assert.equal(scale.samples.length,0);
  });
}

test('Weight history replaces same-day readings and normalizes gains over elapsed days',()=>{
  const record={weights:[]}, start=Date.UTC(2026,1,1);
  assert.deepEqual(gain(record),{});
  saveWeight(record,120,start);
  saveWeight(record,121,start+1000);
  assert.equal(record.weights.length,1);
  saveWeight(record,124,start+6*day+1000);
  const {diff,daily,monthly}=gain(record);
  assert.equal(diff,3);
  assert.equal(daily,.5);
  assert.equal(monthly,15);
  saveWeight(record,122,start+8*day+1000);
  assert.equal(gain(record).daily,-1);
});

test('Missing tag and missing frame pause safely and retry only the missing input',t=>{
  const {run,events,hw,registered}=setup(t,1);
  const original=hw.rfid.read;
  hw.rfid.read=()=>null;
  advance(run);
  assert.equal(events.at(-1),'no-tag');
  assert.equal(run.step,3);
  assert.equal(run.locked,false);
  assert.equal(run.record,null);
  hw.rfid.read=original;
  assert.equal(advance(run),'secure');
  assert.equal(run.approve('secure'),true);
  hw.cameras.render=i=>i===1?null:sharp;
  advance(run);
  assert.equal(events.at(-1),'no-frame');
  assert.equal(run.step,6);
  assert.equal(run.approve('release'),false);
  assert.equal(registered.photos.length,2);
  hw.cameras.render=()=>sharp;
  assert.equal(advance(run),'release');
  assert.deepEqual(registered.photos.map(photo=>photo.view).sort(),[0,1,2]);
});

test('A blocked gate freezes the run before movement and requires explicit resume',t=>{
  const {run,events}=setup(t,0);
  run.gateClear=()=>false;
  run.play();
  run.tick(.1);
  assert.equal(run.elapsed,0);
  assert.equal(run.playing,false);
  assert.equal(events.at(-1),'gate-blocked');
  run.gateClear=()=>true;
  run.tick(.1);
  assert.equal(run.elapsed,0);
  run.play();
  run.tick(.1);
  run.tick(-.1);
  assert.equal(run.elapsed,.1);
});
