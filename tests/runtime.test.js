import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { Farm } from '../core/farm.js';
import { Simulation } from '../core/simulation.js';
import { createBudget, pixelRatio } from '../core/render-budget.js';
import { createTerrain, TURF_Y } from '../terrain.js';
import { farmConfig } from '../farm.config.js';

function fixture(t,moveCamera){
  const land={width:60,depth:80,flat:true};
  const terrain=createTerrain(land),scene=new T.Scene();
  scene.add(terrain.ground);
  const farm=new Farm({scene,terrain,land,moveCamera});
  t.after(()=>farm.dispose());
  return farm;
}

function track(){
  return {
    playing:false,speed:1,elapsed:0,halted:false,
    play(one){this.playing=true;this.one=one},
    tick(dt){this.elapsed+=dt*this.speed;if(this.one)this.playing=false},
    halt(){this.playing=false;this.halted=true},
    reset(){this.playing=this.halted=false;this.elapsed=0}
  };
}

test('A rotated site keeps camera focus, ports, walking surfaces and land bounds aligned',t=>{
  let view;
  const farm=fixture(t,(aim,eye,name)=>{view={aim,eye,name}});
  const events=[];
  const site=farm.mount({
    id:'site',at:{x:26,y:2,z:10,yaw:90},footprint:[12,8],
    create(ctx){
      ctx.on('land.resized',event=>events.push(event));
      ctx.port('out',{kind:'probe',direction:'out',at:[4,1,2]});
      return {
        ctx,
        blocked:(x,z)=>Math.hypot(x-4,z-2)<.2,
        floorAt:(x,z)=>Math.abs(x)<6&&Math.abs(z)<4?.5:undefined
      };
    }
  });
  const target=new T.Vector3(28,3,6);
  assert.ok(farm.port('site:out').position.distanceTo(target)<1e-9);
  site.ctx.focus([4,1,2],[2,2,-1],'focus');
  assert.equal(view.name,'focus');
  assert.ok(view.aim.distanceTo(target)<1e-9);
  assert.ok(view.eye.distanceTo(new T.Vector3(27,5,4))<1e-9);
  assert.equal(farm.floorAt(28,6),null);
  assert.equal(farm.floorAt(26,10),2.5);
  assert.equal(farm.floorAt(0,0),TURF_Y);
  assert.equal(farm.floorAt(31,0),null);
  assert.throws(()=>farm.resize({width:59}),RangeError);
  assert.equal(farm.land.width,60);
  assert.equal(events.length,0);
  assert.throws(()=>farm.mount({id:'outside',at:{x:29},footprint:[4,2],create(){}}),RangeError);
  farm.resize({width:100});
  assert.equal(site.ctx.land.width,100);
  assert.equal(farm.floorAt(31,0),TURF_Y);
  assert.deepEqual(events,[{source:'farm',topic:'land.resized',time:0,data:farm.land}]);
  assert.deepEqual(farm.ids,['site']);
});

test('Links validate direction and kind, honor refusals and detach when an endpoint leaves',t=>{
  const farm=fixture(t),received=[];
  const at=[0,0,0];
  const a=farm.mount({id:'a',create(ctx){
    ctx.port('out',{at,kind:'probe',direction:'out'});
    return ctx;
  }});
  const spec={id:'b',create(ctx){
    ctx.port('in',{at,kind:'probe',direction:'in',receive:(data,from)=>{
      if(!data.ok)return false;
      received.push({data,from});
    }});
    ctx.port('wrong',{at,kind:'other',direction:'in',receive(){}});
  }};
  farm.mount(spec);
  const send=()=>a.send('out',{ok:true});
  assert.equal(send(),false);
  assert.throws(()=>farm.connect('b:in','a:out'),/Incompatible/);
  assert.throws(()=>farm.connect('a:out','b:wrong'),/Incompatible/);
  const unlink=farm.connect('a:out','b:in');
  assert.throws(()=>farm.connect('a:out','b:in'),/already connected/);
  assert.equal(a.send('out',{ok:false}),false);
  assert.equal(send(),true);
  farm.simulation.stop();
  assert.equal(send(),false);
  assert.deepEqual(received,[{data:{ok:true},from:'a:out'}]);
  farm.simulation.reset();
  farm.unmount('b');
  farm.mount(spec);
  assert.equal(send(),false);
  const unlinkNew=farm.connect('a:out','b:in');
  unlink();
  assert.equal(send(),true);
  unlinkNew();
  assert.equal(send(),false);
});

test('Each module owns its subscription even when both use the same listener',t=>{
  const farm=fixture(t),events=[];
  const listen=event=>events.push(event);
  const create=ctx=>{ctx.on('sample',listen);return ctx};
  const a=farm.mount({id:'a',create}), b=farm.mount({id:'b',create});
  const id=b.track('clock',track());
  farm.simulation.play(id);
  farm.advance(.1);
  a.emit('sample',3);
  assert.equal(events.length,2);
  farm.unmount('a');
  b.emit('sample',4);
  assert.deepEqual(events.at(-1),{source:'b',topic:'sample',time:.1,data:4});
  assert.throws(()=>a.emit('sample',5),/mounted/);
});

test('A failed mount releases partial registrations and permits a clean retry',t=>{
  const farm=fixture(t),order=[];
  const spec={id:'probe',create(ctx,{fail}){
    ctx.track('run',track());
    const hw=ctx.device('reader');
    ctx.selectable(ctx.root,()=>{});
    ctx.port('out',{kind:'probe',direction:'out',at:[0,0,0]});
    ctx.cleanup(()=>order.push(1));
    ctx.cleanup(()=>order.push(2));
    if(fail)throw new Error('fixture failure');
    return {hw,dispose:()=>order.push(3)};
  }};
  assert.throws(()=>farm.mount({...spec,options:{fail:true}}),/fixture failure/);
  assert.deepEqual(order,[2,1]);
  assert.deepEqual(farm.ids,[]);
  assert.deepEqual(farm.picks,[]);
  assert.deepEqual(farm.ports,[]);
  assert.equal(farm.scene.children.length,1);
  assert.throws(()=>farm.simulation.track('probe:run'),/Unknown/);
  const instance=farm.mount(spec);
  assert.equal(farm.get('probe'),instance);
  assert.throws(()=>farm.mount(spec),/duplicate/);
  assert.equal(farm.unmount('probe'),true);
  assert.equal(farm.unmount('probe'),false);
  assert.throws(()=>instance.hw.position.read(0,0),/closed/);
  assert.deepEqual(order,[2,1,3,2,1]);
  farm.dispose();
  assert.equal(farm.scene.children.length,0);
  assert.throws(()=>farm.mount(spec),/disposed/);
});

test('Model instances animate separately and GPU resources survive until the last owner leaves',t=>{
  const farm=fixture(t);
  const geometry=new T.BoxGeometry(),map=new T.Texture(),material=new T.MeshBasicMaterial({map});
  const releases=[geometry,material,map].map(resource=>{
    let count=0;
    resource.addEventListener('dispose',()=>count++);
    return ()=>count;
  });
  const remove=farm.models.register('probe',({offset})=>{
    const root=new T.Mesh(geometry,material);
    root.position.x=offset;
    return {root,animate:dt=>root.rotation.y+=dt};
  });
  assert.throws(()=>farm.models.register('probe',()=>{}),/duplicate/);
  const create=(ctx,options)=>{
    const model=ctx.models.create('probe',options);
    ctx.root.add(model.root);
    return model;
  };
  const a=farm.mount({id:'a',create,options:{offset:1}});
  const b=farm.mount({id:'b',create,options:{offset:2}});
  a.animate(.2);
  assert.equal(b.root.position.x,2);
  assert.equal(b.root.rotation.y,0);
  farm.models.register('invalid',()=>a);
  assert.throws(()=>farm.models.create('invalid'),/detached/);
  remove();
  assert.throws(()=>farm.models.create('probe'),/Unknown/);
  farm.unmount('a');
  assert.deepEqual(releases.map(count=>count()),[0,0,0]);
  farm.unmount('b');
  assert.deepEqual(releases.map(count=>count()),[1,1,1]);
});

test('Distant modules retain simulation updates while presentation and picking are culled',t=>{
  const farm=fixture(t),camera=new T.PerspectiveCamera(),child=new T.Group();
  let picks=0;
  const updates=[],frames=[];
  const id=farm.mount({id:'probe',drawDistance:5,create(ctx){
    ctx.root.add(child);
    ctx.selectable(ctx.root,()=>picks++);
    return {run:ctx.track('run',track()),update:(dt,time)=>updates.push([dt,time]),present:dt=>frames.push(dt)};
  }}).run;
  farm.simulation.play(id);
  camera.position.x=10;
  farm.advance(.1);
  farm.present(.1,camera);
  assert.equal(farm.pick([{object:child}]),false);
  assert.deepEqual(updates,[[.1,.1]]);
  assert.deepEqual(frames,[]);
  camera.position.x=1;
  farm.present(.1,camera);
  assert.equal(farm.pick([{object:child}]),true);
  assert.equal(picks,1);
  farm.simulation.stop();
  farm.advance(.1);
  farm.present(.1,camera);
  assert.deepEqual(updates,[[.1,.1]]);
  assert.deepEqual(frames,[.1,0]);
});

test('Independent tracks use one bounded clock with pause, step, restart and emergency stop',()=>{
  const sim=new Simulation(),a=track(),b=track();
  sim.add('a',a);
  sim.add('b',b);
  assert.throws(()=>sim.rate('a',0),RangeError);
  sim.rate('a',2);
  sim.play('a');
  sim.play('b',true);
  sim.advance(.1);
  assert.equal(a.elapsed,.2);
  assert.equal(b.elapsed,.1);
  assert.equal(b.playing,false);
  assert.equal(sim.advance(2,true),0);
  assert.equal(sim.advance(2),.15);
  assert.equal(sim.time,.25);
  assert.equal(a.elapsed,.5);
  assert.equal(b.elapsed,.1);
  sim.play('b');
  sim.pause('a');
  sim.advance(.1);
  assert.equal(a.elapsed,.5);
  assert.equal(b.elapsed,.2);
  sim.pauseAll();
  assert.equal(sim.advance(.1),0);
  sim.restart('a');
  assert.equal(a.elapsed,0);
  sim.play('a');
  sim.stop();
  const c=track();
  sim.add('c',c);
  sim.play('a');
  sim.restart('b');
  assert.equal(sim.advance(.1),0);
  assert.ok([a,b,c].every(r=>r.halted&&!r.playing));
  assert.equal(b.elapsed,.2);
  sim.reset();
  assert.ok([a,b,c].every(r=>!r.halted&&!r.playing&&r.elapsed===0));
  sim.play('c');
  assert.equal(sim.advance(.1),.1);
});

test('Retina pixel limits, frame pacing and shadow caching respond to motion and invalidation',()=>{
  const settings=farmConfig.rendering,budget=createBudget(settings);
  assert.equal(pixelRatio(settings,800,600,1),1);
  assert.equal(pixelRatio(settings,800,600,2),settings.pixelRatioLimit);
  assert.ok(pixelRatio(settings,2560,1600,2)**2*2560*1600<=settings.pixelBudget+.001);
  assert.ok(budget.frame(0,false,false)>0);
  assert.equal(budget.frame(20,false,false),0);
  assert.equal(budget.frame(20,true,false),.02);
  assert.equal(budget.frame(70,true,true),0);
  assert.equal(budget.frame(5000,true,false),.15);
  assert.equal(budget.shadow(0,false,1,false),true);
  assert.equal(budget.shadow(60,false,1,false),false);
  assert.equal(budget.shadow(60,true,1,false),true);
  assert.equal(budget.shadow(61,true,2,false),true);
  assert.equal(budget.shadow(1000,false,2,true),false);
  assert.equal(budget.shadow(1001,false,3,true),true);
  budget.resume();
  assert.ok(budget.frame(5001,false,false)>0);
  assert.equal(budget.shadow(1002,false,3,false),true);
});

test('A broken module disposer cannot strand peers, subscriptions or terrain resources',t=>{
  const farm=fixture(t);
  const session=farm.mount({id:'peer',create:ctx=>ctx.device('station')});
  farm.mount({id:'broken',create(ctx){
    ctx.cleanup(()=>{throw new Error('fixture failure')});
    ctx.selectable(ctx.root,()=>{});
  }});
  assert.throws(()=>farm.dispose(),AggregateError);
  assert.throws(()=>session.position.read(1,0),/closed/);
  assert.deepEqual(farm.ids,[]);
  assert.deepEqual(farm.picks,[]);
  assert.equal(farm.scene.children.length,0);
});
