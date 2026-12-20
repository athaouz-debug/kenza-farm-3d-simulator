// Browser-only integration fixture. This file has no import path from app.js.
import {startFarm} from '../bootstrap.js';
import {farmConfig} from '../farm.config.js';
import {demo} from '../processing.js';
import {devices} from '../hardware.js';

function check(condition,message){
  if(!condition)throw new Error(message);
}
const near=(a,b)=>Math.abs(a-b)<1e-5;

window.testScene=()=>{
  const cow=demo(0),sheep=demo(1),goat=demo(2);
  cow.tag='TEST-042';
  const records=new Map([cow,sheep,goat].map(record=>[record.tag,record]));
  const db={get:tag=>records.get(tag),save:r=>records.set(r.tag,r)};
  const events=[],delivered=[],closed=[];
  // Probe only. No new farm facility, models, UI, timers or user data.
  const probe={id:'probe',at:{x:160,z:60},drawDistance:15,create(ctx){
    const animal=ctx.models.create('animal.goat',{variant:2});
    ctx.root.add(animal.root);
    for(const topic of ['animal.queued','rfid.scanned','weight.recorded','photo.saved','animal.sorted','animal.handoff']){
      ctx.on(topic,event=>events.push(event));
    }
    for(const lane of ['A','B'])ctx.port(lane,{at:[0,0,0],direction:'out',kind:'livestock'});
    ctx.port('in',{at:[0,0,0],direction:'in',kind:'livestock',receive:(data,from)=>delivered.push({data,from})});
    return {send:ctx.send,root:ctx.root,present:dt=>animal.animate(dt,0,true)};
  }};
  const {world,center}=startFarm({
    canvas:document.querySelector('canvas'),onMode(){},onSelect(){},notify(){},db
  },{
    ...farmConfig,land:{width:800,depth:1200,flat:true},
    center:{x:40,z:12,yaw:90,backdrop:false},modules:[probe],
    providers:{fixture:({small,render,id})=>({...devices(small,render),dispose:()=>closed.push(id)})},
    stationProviders:{cattle:'fixture'},
    links:[['processing:A.paddock','probe:in'],['probe:A','processing:A.intake'],['probe:B','processing:B.intake']]
  });
  const {farm,camera}=world,sim=farm.simulation,fixture=farm.get('probe');
  const [a,b]=center.runs;
  const [idA,idB]=center.tracks;
  const refresh=()=>{farm.present(.05,camera);world.render(.05)};
  try{
    check(farm.ids.join()==='processing,probe','Unexpected modules');
    const p=farm.port('processing:A.paddock').position;
    check(near(p.x,35.17)&&near(p.y,0)&&near(p.z,23),'Exit moved out of alignment');
    check(farm.floorAt(40,12)===null,'Workstation walk mask missing');
    check(farm.floorAt(38.4,16.21)===0,'Missing aisle');
    world.mode('walk');refresh();
    check(near(camera.position.x,38.4)&&near(camera.position.z,16.21)&&near(camera.position.y,1.61),'Walk spawn drift');
    check(!fixture.root.visible,'Distant fixture should be hidden');
    camera.position.set(160,2,60);refresh();
    check(fixture.root.visible&&near(camera.position.y,1.45),'Terrain walk or distance culling failed');
    farm.resize({width:1600,depth:2000});
    check(near(farm.floorAt(750,200),-.16),'Expansion failed');
    camera.position.set(750,2,200);
    farm.resize({width:800,depth:1200});
    check(near(camera.position.x,38.4),'Walkthrough stranded after resize');
    world.mode('orbit',true);refresh();
    check(!fixture.send('A',{tag:sheep.tag,species:'sheep'}),'Wrong species accepted');
    check(!fixture.send('A',{tag:'unknown',species:'cattle'}),'Unknown transfer accepted');
    const payload={tag:cow.tag,species:'cattle'};
    check(fixture.send('A',payload)&&!fixture.send('A',payload),'Duplicate intake accepted');
    check(fixture.send('B',{tag:sheep.tag,species:'sheep'}),'Lane B blocked by lane A');
    check(!fixture.send('B',{tag:goat.tag,species:'goat'}),'Lane B double-booked');
    check(!sim.active,'Intake activated equipment');
    sim.play(idA);sim.play(idB);farm.advance(.1);
    check(near(a.elapsed,.1)&&near(b.elapsed,.1),'Concurrent lanes did not advance');
    farm.advance(.1,true);
    check(near(a.elapsed,.1)&&near(b.elapsed,.1),'Dialog did not pause the farm');
    center.select(2);
    check(a.playing&&!b.playing,'Switching Lane B interrupted A');
    center.select(0);
    const advance=()=>{
      sim.play(idA);
      for(let n=0;n<900&&a.playing;n++){
        const step=a.step;
        farm.advance(.1);
        if(a.step!==step)refresh();
      }
      check(!a.playing,'Processing timed out');
    };
    advance();
    check(a.record===cow&&a.waiting==='secure'&&!a.locked,'Bypassed identification or approval');
    check(a.approve('secure'),'Cannot approve simulated restraint');
    advance();
    check(a.waiting==='release'&&!delivered.length,'Premature handoff or failed camera capture');
    check(a.saved&&a.shots.every(shot=>shot?.tag===cow.tag&&!shot.blurry),'Missing or misaligned camera');
    check(new Set(a.shots.map(shot=>shot.image)).size===3,'Camera views are duplicates');
    check(a.approve('release'),'Cannot approve simulated release');
    advance();
    check(a.done&&delivered.length===1&&delivered[0].from==='processing:A.paddock','Wrong output');
    check(delivered[0].data.tag===cow.tag&&delivered[0].data.kg===a.hw.scale.kg,'Wrong animal at exit');
    check(events.filter(e=>e.data.tag===cow.tag).map(e=>e.topic).join()===
      'animal.queued,rfid.scanned,weight.recorded,photo.saved,photo.saved,photo.saved,animal.sorted,animal.handoff','Unexpected events');
    check(events.at(-1).data.accepted===true,'Destination did not confirm delivery');
    farm.unmount('probe');
    check(farm.ids.length===1&&farm.ports.length===6,'Incomplete unmount');
    refresh();
    return {views:a.shots.length,delivered:delivered.length,events:events.length};
  }finally{
    world.dispose();
    check(closed.join()==='processing:cattle','Training provider was not released');
  }
};
