import { Group, Vector3 } from 'three';
import { ModelCatalog } from './catalog.js';
import { Simulation } from './simulation.js';
import { createDeviceHub } from '../hardware.js';
import { normalizeLand } from '../terrain.js';

const validId = id => typeof id==='string' && /^[a-zA-Z0-9_.-]+$/.test(id);
const local = new Vector3();
function point(value){
  if(!Array.isArray(value)||value.length!==3||!value.every(Number.isFinite))
    throw new TypeError('Expected a local [x, y, z] position in metres');
  return new Vector3(...value);
}
function fits(root, footprint, land){
  const [w,d]=footprint;
  for(const x of [-w/2,w/2]) for(const z of [-d/2,d/2]){
    const p=root.localToWorld(new Vector3(x,0,z));
    if(Math.abs(p.x)>land.width/2+1e-6||Math.abs(p.z)>land.depth/2+1e-6) return false;
  }
  return true;
}
function resources(root){
  const result=new Set();
  root.traverse(obj=>{
    if(obj.isInstancedMesh) result.add(obj);
    if(obj.geometry) result.add(obj.geometry);
    if(obj.skeleton) result.add(obj.skeleton);
    if(obj.material) for(const m of [].concat(obj.material)){
      for(const v of Object.values(m)) if(v?.isTexture) result.add(v);
      result.add(m);
    }
  });
  return result;
}

// Facilities own local coordinates. Only the host translates between sites.
// Subscription, picking, device and track registrations are scoped to mount lifetime.
export class Farm {
  #sites = new Map();
  #ports = new Map();
  #links = new Map();
  #listeners = new Map();
  #picks = new Map();
  #closed = false;
  simulation = new Simulation();
  devices = createDeviceHub();
  models = new ModelCatalog();
  revision = 0;
  constructor({scene,terrain,land,moveCamera=()=>{}}){
    this.scene=scene;
    this.terrain=terrain;
    this.land=Object.freeze(normalizeLand(land));
    this.moveCamera=moveCamera;
  }
  get ids(){return [...this.#sites.keys()]}
  get picks(){return [...this.#picks.keys()]}
  get ports(){return [...this.#ports.keys()]}
  get(id){
    const site=this.#sites.get(id);
    if(!site)throw new Error('Unknown module: '+id);
    return site.instance;
  }
  worldPoint(id,xyz){
    const site=this.#sites.get(id);
    if(!site)throw new Error('Unknown module: '+id);
    return site.root.localToWorld(point(xyz));
  }
  port(id){
    const port=this.#ports.get(id);
    if(!port)throw new Error('Unknown port: '+id);
    return {kind:port.kind,direction:port.direction,position:this.worldPoint(port.owner,port.at)};
  }
  connect(from,to){
    const a=this.port(from),b=this.port(to);
    if(a.direction!=='out'||b.direction!=='in'||a.kind!==b.kind)
      throw new Error('Incompatible port direction or kind');
    if(this.#links.has(from))throw new Error('Output already connected: '+from);
    // One destination per physical outlet. Use events for fan-out notifications.
    const link={to};
    this.#links.set(from,link);
    return ()=>{if(this.#links.get(from)===link)this.#links.delete(from)};
  }
  on(topic,fn){
    if(!topic||typeof fn!=='function')throw new TypeError('Expected a topic and listener');
    const list=this.#listeners.get(topic)??new Set();
    this.#listeners.set(topic,list);
    const listener=event=>fn(event);
    list.add(listener);
    return ()=>{list.delete(listener);if(!list.size&&this.#listeners.get(topic)===list)this.#listeners.delete(topic)};
  }
  #publish(topic,source,data){
    const listeners=this.#listeners.get(topic);
    if(!listeners)return;
    const event=Object.freeze({topic,source,time:this.simulation.time,data});
    for(const fn of [...listeners]) if(listeners.has(fn))fn(event);
  }
  resize(changes){
    const next=Object.freeze(normalizeLand({...this.land,...changes}));
    for(const site of this.#sites.values()){
      if(!fits(site.root,site.footprint,next)) throw new RangeError('Land would exclude '+site.root.name);
    }
    this.terrain.resize(next);
    this.land=next;
    this.revision++;
    this.#publish('land.resized','farm',next);
  }
  mount({id,create,at={},footprint=[0,0],options={},drawDistance=Infinity}){
    if(this.#closed)throw new Error('Farm is disposed');
    if(!validId(id)||this.#sites.has(id)||typeof create!=='function')throw new Error('Invalid or duplicate module: '+id);
    const {x=0,y=0,z=0,yaw=0}=at;
    if(![x,y,z,yaw].every(Number.isFinite)||!Array.isArray(footprint)||footprint.length!==2||
       !footprint.every(n=>Number.isFinite(n)&&n>=0)||typeof drawDistance!=='number'||!(drawDistance>0))
      throw new TypeError('Invalid module placement');
    const root=new Group();
    root.name=id;
    root.position.set(x,y,z);
    root.rotation.y=yaw*Math.PI/180;
    if(!fits(root,footprint,this.land))throw new RangeError('Outside farm boundary: '+id);
    const site={root,footprint:[...footprint],drawDistance,cleanup:[],instance:{}};
    this.#sites.set(id,site);
    this.scene.add(root);
    const check=()=>{if(this.#sites.get(id)!==site)throw new Error('Module is no longer mounted: '+id)};
    const own=fn=>{check();site.cleanup.push(fn);return fn};
    const key=name=>{
      check();
      if(!validId(name))throw new Error('Invalid local ID');
      return id+':'+name;
    };
    const host=this;
    const ctx={
      id,root,models:this.models,
      get land(){return host.land},
      world:xyz=>{check();return this.worldPoint(id,xyz)},
      heightAt:(x,z)=>this.terrain.heightAt(x,z),
      focus:(aim,offset,name=id)=>{
        const center=ctx.world(aim);
        const eye=root.localToWorld(point(aim).add(point(offset)));
        this.moveCamera(center,eye,name);
      },
      selectable:(object,fn)=>{
        check();
        if(!object?.isObject3D||typeof fn!=='function'||this.#picks.has(object)) throw new Error('Invalid pick target');
        this.#picks.set(object,fn);
        return own(()=>this.#picks.delete(object));
      },
      track:(name,track)=>{
        const trackId=key(name);
        own(this.simulation.add(trackId,track));
        return trackId;
      },
      device:(name,settings)=>{
        const deviceId=key(name);
        const session=this.devices.open({...settings,id:deviceId});
        own(()=>this.devices.close(deviceId));
        return session;
      },
      on:(topic,fn)=>{check();return own(this.on(topic,fn))},
      emit:(topic,data)=>{check();this.#publish(topic,id,data)},
      port:(name,{kind,at,direction,receive})=>{
        const portId=key(name);
        if(this.#ports.has(portId)||!validId(kind)||!['in','out'].includes(direction)||
           (direction==='in'&&typeof receive!=='function'))throw new Error('Invalid or duplicate port: '+portId);
        this.#ports.set(portId,{owner:id,kind,at:point(at).toArray(),direction,receive});
        return portId;
      },
      send:(name,data)=>{
        const from=key(name),source=this.#ports.get(from);
        if(source?.direction!=='out')throw new Error('Unknown outlet: '+from);
        const target=this.#ports.get(this.#links.get(from)?.to);
        if(!target||this.simulation.stopped)return false;
        return target.receive(data,from)!==false;
      },
      cleanup:own,
      invalidate:()=>{check();this.revision++}
    };
    try{
      site.instance=create(Object.freeze(ctx),options)??{};
      this.revision++;
      return site.instance;
    }catch(error){
      this.unmount(id);
      throw error;
    }
  }
  unmount(id){
    const site=this.#sites.get(id);
    if(!site)return false;
    this.#sites.delete(id);
    this.revision++;
    const errors=[];
    const clean=fn=>{try{fn()}catch(e){errors.push(e)}};
    clean(()=>site.instance.dispose?.());
    for(const fn of site.cleanup.reverse())clean(fn);
    for(const [key,p] of this.#ports)if(p.owner===id)this.#ports.delete(key);
    for(const [from,{to}] of this.#links)if(!this.#ports.has(from)||!this.#ports.has(to))this.#links.delete(from);
    site.root.removeFromParent();
    const retained=resources(this.scene);
    for(const resource of resources(site.root))if(!retained.has(resource))clean(()=>resource.dispose());
    site.root.clear();
    if(errors.length)throw new AggregateError(errors,'Module cleanup failed: '+id);
    return true;
  }
  pick(hits){
    for(const {object} of hits){
      let fn,visible=true;
      for(let obj=object;obj;obj=obj.parent){
        if(!obj.visible){visible=false;break}
        fn??=this.#picks.get(obj);
      }
      if(fn&&visible){fn();return true}
    }
    return false;
  }
  // Site collision masks work in their own frame. The host owns the land edge.
  floorAt(x,z){
    if(!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x)>this.land.width/2||Math.abs(z)>this.land.depth/2)return null;
    let floor;
    for(const {root,instance} of this.#sites.values()){
      if(!instance.blocked&&!instance.floorAt)continue;
      root.worldToLocal(local.set(x,0,z));
      if(instance.blocked?.(local.x,local.z))return null;
      const h=instance.floorAt?.(local.x,local.z);
      if(Number.isFinite(h))floor=Math.max(floor??-Infinity,h+root.position.y);
    }
    return floor??this.terrain.heightAt(x,z);
  }
  advance(dt,blocked=false){
    const elapsed=this.simulation.advance(dt,blocked);
    if(elapsed&&!this.simulation.stopped){
      for(const {instance} of this.#sites.values())instance.update?.(elapsed,this.simulation.time);
    }
  }
  present(dt,camera){
    const delta=this.simulation.stopped?0:dt;
    for(const {instance,root,drawDistance} of this.#sites.values()){
      if(camera&&drawDistance!==Infinity)root.visible=camera.position.distanceToSquared(root.position)<=drawDistance**2;
      if(root.visible)instance.present?.(delta);
    }
  }
  dispose(){
    if(this.#closed)return;
    this.#closed=true;
    const errors=[];
    const clean=fn=>{try{fn()}catch(e){errors.push(e)}};
    clean(()=>this.simulation.stop());
    for(const id of this.ids.reverse())clean(()=>this.unmount(id));
    clean(()=>this.devices.dispose());
    clean(()=>this.terrain.dispose());
    this.#listeners.clear();
    if(errors.length)throw new AggregateError(errors,'Farm cleanup failed');
  }
}
