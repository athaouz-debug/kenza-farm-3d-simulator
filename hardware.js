// Read-only device boundary. There are deliberately no actuator or network commands.
// A future adapter can supply synchronous snapshots from an asynchronous telemetry cache.
// Transport, authentication, device-specific validation and live source UI belong in a separate integration.
export class SimulatedRFID {
  read(tag, position){return position.onPlatform ? {tag,time:Date.now(),source:'simulation'} : null}
}
export class SimulatedPosition {
  read(step,fraction){
    const onPlatform=step>=3 && step<=9 || step===2&&fraction>=.999;
    return {onPlatform, empty:step<2||step===10&&fraction>.34||step===11,workerClear:step===9&&fraction===0,source:'simulation'};
  }
}
export class SimulatedScale {
  constructor(small){
    this.small=small; this.gain=1;this.zero=0; this.bias=small?.04:.20;
    this.tare(true);this.reset();
  }
  reset(){this.samples=[];this.stable=false;this.kg=0}
  tare(empty){
    if(!empty)throw new Error('Clear the platform before tare.');
    this.zero=this.bias;this.reset();
  }
  calibrate(knownKg,empty){
    if(!empty||!Number.isFinite(knownKg)||knownKg<=0||knownKg>(this.small?300:1500))throw new Error('Use an empty platform and a valid simulated reference mass.');
    const referenceRaw=this.bias+knownKg*1.001;
    this.gain=knownKg/(referenceRaw-this.zero);this.reference=knownKg;this.reset();
  }
  sample(load,elapsed){
    const jitter=(this.small?.44:3.75)*Math.max(0,1-elapsed/2.25)*Math.sin(18*elapsed+1.31);
    this.kg=Math.max(0,+(((load*1.001+jitter+this.bias-this.zero)*this.gain).toFixed(this.small?2:1)));
    const r=this.samples;r.push(this.kg);if(r.length>10)r.shift();
    this.stable=r.length===10&&Math.max(...r)-Math.min(...r)<=(this.small?.02:.15)&&this.kg>0;
    return {kg:this.kg,stable:this.stable,source:'simulation'};
  }
}
export class SimulatedCameras {
  constructor(render){this.render=render}
  capture(view,injectBlur=false){
    const frame=this.render?.(view);
    if(!frame)return null;
    const out=document.createElement('canvas');out.width=frame.width;out.height=frame.height;
    const ctx=out.getContext('2d',{willReadFrequently:true});
    if(injectBlur)ctx.filter='blur(5px)';
    ctx.drawImage(frame,0,0);ctx.filter='none';
    const score=sharpness(ctx.getImageData(0,0,out.width,out.height));
    return {image:out.toDataURL('image/jpeg',.88),view,time:Date.now(),score,blurry:score<24,source:'simulation'};
  }
}
// Laplacian variance in the central crop, excluding frame edges.
export function sharpness({data,width:w,height:h}){
 let n=0,mean=0,squares=0;
 function lum(i){return data[i]*.3+data[i+1]*.59+data[i+2]*.11}
 for(let y=Math.floor(h*.16);y<h*.84;y+=2)for(let x=Math.floor(w*.18);x<w*.82;x+=2){
  const i=(y*w+x)*4,L=lum(i-4)+lum(i+4)+lum(i-w*4)+lum(i+w*4)-4*lum(i);
  mean+=L;squares+=L*L;n++;
 }
 return Math.round(squares/n-(mean/n)**2);
}
export function devices(small,render){
 const scale=new SimulatedScale(small);scale.calibrate(small?20:100,true);
 return {source:'simulation',rfid:new SimulatedRFID(),scale,position:new SimulatedPosition(),cameras:new SimulatedCameras(render)};
}

// Run consumes this small set of sensor ports. Do not forward arbitrary provider
// methods or allow an unlabelled/physical sample to enter the training database.
function trainingPorts(raw,isOpen,small){
  const requireSimulated=value=>{
    if(value?.source!=='simulation')throw new TypeError('Expected an explicitly simulated device or sample.');
  };
  requireSimulated(raw);
  for(const [key,methods] of Object.entries({rfid:['read'],position:['read'],cameras:['capture'],scale:['sample','reset','tare','calibrate']})){
    if(methods.some(m=>typeof raw[key]?.[m]!=='function'))throw new TypeError('Invalid device port: '+key);
  }
  const live=()=>{
    if(!isOpen())throw new Error('Device session is closed.');
    requireSimulated(raw);
  };
  const timeOK=t=>Number.isSafeInteger(t)&&t>=0;
  const maxKg=small?300:1500;
  const validMass=kg=>Number.isFinite(kg)&&kg>0&&kg<=maxKg;
  let kg=0,stable=false;
  const clear=()=>{kg=0;stable=false};
  return Object.freeze({
    source:raw.source,
    position:{read(step,fraction){
      live();
      const state=raw.position.read(step,fraction);
      requireSimulated(state);
      const {source,onPlatform,empty,workerClear}=state;
      if(typeof onPlatform!=='boolean'||typeof empty!=='boolean'||typeof workerClear!=='boolean'||(empty&&onPlatform))
        throw new TypeError('Invalid position sample.');
      return {source,onPlatform,empty,workerClear};
    }},
    rfid:{read(tag,position){
      live();
      requireSimulated(position);
      if(position.onPlatform!==true||position.empty!==false)return null;
      const hit=raw.rfid.read(tag,position);
      if(hit===null)return null;
      requireSimulated(hit);
      if(typeof hit.tag!=='string'||!/^[A-Za-z0-9][A-Za-z0-9 .:_-]{0,95}$/.test(hit.tag)||!timeOK(hit.time))
        throw new TypeError('Invalid RFID sample.');
      return {source:hit.source,tag:hit.tag,time:hit.time};
    }},
    scale:{
      get kg(){return isOpen()?kg:0},
      get stable(){return isOpen()&&stable},
      get reference(){live();return raw.scale.reference},
      reset(){clear();live();raw.scale.reset()},
      tare(empty){
        live();
        if(empty!==true)throw new Error('Clear the platform before tare.');
        clear();raw.scale.tare(true);
      },
      calibrate(mass,empty){
        live();
        if(empty!==true||!validMass(mass))throw new Error('Invalid reference mass or occupied platform.');
        clear();raw.scale.calibrate(mass,true);
      },
      sample(load,elapsed){
        clear();live();
        const sample=raw.scale.sample(load,elapsed);
        requireSimulated(sample);
        if(typeof sample.stable!=='boolean'||(!validMass(sample.kg)&&!(sample.kg===0&&!sample.stable)))
          throw new TypeError('Invalid scale sample.');
        kg=sample.kg;stable=sample.stable;
        return {source:sample.source,kg,stable};
      }
    },
    cameras:{capture(view,blur){
      live();
      if(!Number.isInteger(view)||view<0||view>2)throw new RangeError('Unknown camera view.');
      const shot=raw.cameras.capture(view,blur);
      if(shot===null)return null;
      requireSimulated(shot);
      const {source,time,score,blurry,image}=shot;
      if(shot.view!==view||!timeOK(time)||!Number.isFinite(score)||score<0||typeof blurry!=='boolean'||
        typeof image!=='string'||!/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(image))
        throw new TypeError('Invalid camera sample.');
      return {source,time,score,blurry:blurry||score<24,image,view};
    }}
  });
}

// Sessions belong to facilities, not to the renderer. Unregistering a provider
// releases its own sessions without disturbing the other facilities.
export function createDeviceHub(){
  const factories=new Map([['simulation',({small,render})=>devices(small,render)]]);
  const sessions=new Map();
  let disposed=false;
  const check=name=>{
    if(disposed)throw new Error('Device hub is disposed.');
    if(typeof name!=='string'||!name.trim())throw new TypeError('A device ID or provider name is required.');
  };
  function close(id){
    const session=sessions.get(id);
    if(!session)return;
    sessions.delete(id);
    session.raw.dispose?.();
  }
  function release(provider){
    const errors=[];
    for(const [id,s] of [...sessions]){
      if(provider!==undefined&&s.provider!==provider)continue;
      try{close(id)}catch(error){errors.push(error)}
    }
    if(errors.length)throw new AggregateError(errors,'Device cleanup failed.');
  }
  return {
    register(name,factory){
      check(name);
      if(factories.has(name)||typeof factory!=='function')throw new TypeError('Duplicate or invalid device provider.');
      factories.set(name,factory);
      let registered=true;
      return ()=>{
        if(!registered)return;
        registered=false;factories.delete(name);release(name);
      };
    },
    open({id,small=false,render,provider='simulation'}){
      check(id);
      if(sessions.has(id))throw new Error('Device session already open: '+id);
      if(!factories.has(provider))throw new Error('Unknown device provider: '+provider);
      if(typeof small!=='boolean'||(render!==undefined&&typeof render!=='function'))throw new TypeError('Invalid device options.');
      const raw=factories.get(provider)({id,small,render,provider});
      const session={provider,raw};
      try{
        const ports=trainingPorts(raw,()=>sessions.get(id)===session,small);
        sessions.set(id,session);
        return ports;
      }catch(error){
        if(typeof raw?.dispose==='function')raw.dispose();
        throw error;
      }
    },
    close,
    dispose(){disposed=true;factories.clear();release()}
  };
}
