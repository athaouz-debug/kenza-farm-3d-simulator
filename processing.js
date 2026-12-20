export const species=['cattle','sheep','goat'];
export const names=['Cattle','Sheep','Goats'];
export const steps=['Holding pen','Sweep gate','Chute entry','RFID identification','Worker restraint','Weighing','Photo capture','Profile update','Veterinary care','Worker release','Exit sorting','Station reset'];
export const actions=['inspect','examine','vaccinate','tag','medicate'];
export const procedures=['General inspection','Health examination','Vaccination','Ear-tag installation','Medication'];
const durations=[7.6,12.5,4.6,1.9,2.1,4.5,3,1.6,12.5,2.3,11,8.5];
export const day=86400000;
export const digits=i=>i===0?1:2;
export function demo(i){
 const now=Date.now();
 const record={id:['KF-0247','KF-0138','KF-0312'][i],species:i,tag:['384 000 184 0247','384 000 184 0138','384 000 184 0312'][i],breed:['N’Dama','Djallonké','West African Dwarf'][i],sex:['Female','Male','Female'][i],months:[38,19,22][i],weights:[],photos:[],care:[],status:'In herd'};
 const values=[[412,427.5,423.8,449,457.1,452,480,492,489.2,508.2],[31.6,32,32.6,32.4,34.6,35.9,36.1,37.1,38.3,39.25],[20.6,21,21.9,22.5,22.2,23,24.5,24.1,25.5,26.3]][i];
 record.weights=values.map((kg,j)=>({kg,time:now-(10-j)*30*day}));
 record.care=[{type:'Health examination',date:dateInput(now-30*day),note:'Routine check recorded in the training herd.'},{type:'Vaccination',date:dateInput(now-90*day),note:'Simulated immunization record.'}];
 return record;
}
export const dateInput=t=>new Date(t).toISOString().slice(0,10);
export function gain(r){
 if(!r?.weights.length)return {};
 const current=r.weights.at(-1), previous=r.weights.at(-2);
 if(!previous)return {current};
 const diff=current.kg-previous.kg,days=(current.time-previous.time)/day;
 return {current,previous,diff,daily:days>=1?diff/days:null,monthly:days>=1?diff*30/days:null};
}
export function saveWeight(r,kg,time){
 const entry={kg,time};
 if(r.weights.length&&dateInput(time)===dateInput(r.weights.at(-1).time))r.weights[r.weights.length-1]=entry;
 else r.weights.push(entry);
}
export function openStore(){
 return new Promise((resolve,reject)=>{
   const req=indexedDB.open('kenza.training.v1',1);
   req.onupgradeneeded=()=>req.result.createObjectStore('records',{keyPath:'tag'});
   req.onerror=()=>reject(req.error);
   req.onsuccess=()=>{
     const db=req.result;
     const read=db.transaction('records').objectStore('records').getAll();
     read.onerror=()=>reject(read.error);
     read.onsuccess=()=>resolve({records:read.result,put(r,onError){
       const tx=db.transaction('records','readwrite');tx.onerror=onError;tx.objectStore('records').put(r);
     }});
   }
 });
}
export class Run {
 constructor(i,devices,db,notify,emit=()=>{}){
   this.emit=emit;
   this.i=i;this.hw=devices;this.db=db;this.notify=notify;
   this.manual=false;this.speed=1;this.width=[1.1,.64,.64][i];this.plan=[...actions];this.counter=0;
   this.reset(i===2);
 }
 get duration(){return this.step===8?Math.max(1,this.plan.length*2.5):durations[this.step]}
 get fraction(){return Math.min(1,this.elapsed/this.duration)}
 get position(){return this.hw.position.read(this.step,this.fraction)}
 get active(){return this.step>=5&&this.step<=8||this.step===9&&this.elapsed===0}
 get route(){return this.isolate?'Isolation':'Paddock'}
 get action(){return this.plan[Math.min(this.plan.length-1,Math.floor(this.elapsed/2.5))]||'inspect'}
 get kg(){return this.step>=10&&this.position.empty?0:this.hw.scale.kg}
 get waiting(){
   if(this.stopped)return 'stop';
   if(this.done)return 'done';
   if(this.tag&&!this.record)return 'register';
   if(this.step===4&&!this.locked)return 'secure';
   if(this.step>=6&&this.step<=9&&this.shots.some(f=>f?.blurry))return 'retake';
   if(this.step===9&&!this.released)return 'release';
   if(this.manual){
     if(this.step===0&&!this.intake)return 'intake';
     if(this.step===1&&!this.sweeping)return 'sweep';
     if(this.step===2&&!this.entry)return 'entry';
     if(this.step===6&&this.shots.some(f=>!f))return 'capture';
   }
   return '';
 }
 reset(fresh=false){
   this.tagNumber=demo(this.i).tag;this.load=[524.8,41.75,28.35][this.i];
   if(fresh){
     if(this.i!==2||this.db.get(this.tagNumber)){
       for(let n=0;n<1000;n++){
         this.tagNumber='384 000 '+String(Date.now()+this.counter++).slice(-7).replace(/^(...)/,'$1 ');
         if(!this.db.get(this.tagNumber))break;
         if(n===999)throw new Error('RFID simulator cannot allocate a unique tag');
       }
     }
   }
   Object.assign(this,{elapsed:0,step:0,done:false,tag:null,record:null,playing:false,stopped:false,one:false,locked:false,released:false,sweeping:false,entry:false,intake:false,shots:[null,null,null],isolate:false,flash:0,sampleTime:0,saved:false,incoming:false});
   this.hw.scale.reset();
 }
 // A pre-positioned training snapshot. Starting a new run always clears approvals.
 preview(){
   this.step=5;this.elapsed=3.7;this.locked=true;this.previewing=true;
   try{
     this.identify();
     if(!this.record){this.reset();return}
     this.weigh();
   }finally{this.previewing=false}
 }
 identify(){
   const hit=this.hw.rfid.read(this.tagNumber,this.position);
   if(!hit)return;
   this.tag=hit.tag;this.record=this.db.get(this.tag);
   if(this.record){this.record.status='Identified';this.db.save(this.record)}
   if(!this.previewing)this.emit(this,'rfid.scanned',{registered:!!this.record});
 }
 register(data){
   if(!this.tag||this.record)return;
   this.record={...data,tag:this.tag,species:this.i,weights:[],care:[],photos:[],status:'Registered'};
   this.db.save(this.record);
 }
 weigh(){
   while(this.sampleTime<=this.elapsed&&!this.hw.scale.stable){
    this.hw.scale.sample(this.load,this.sampleTime);this.sampleTime+=.10;
   }
   if(this.hw.scale.stable&&!this.saved){
     saveWeight(this.record,this.hw.scale.kg,Date.now());this.saved=true;this.record.status='Weighed';this.db.save(this.record);
     if(!this.previewing)this.emit(this,'weight.recorded',{kg:this.hw.scale.kg});
   }
 }
 capture(index,blur=false){
   if(!this.active||!this.locked||!this.saved||!this.position.onPlatform||!this.record||this.released||this.stopped)return false;
   const photo=this.hw.cameras.capture(index,blur);
   if(!photo)return false;
   Object.assign(photo,{id:this.record.id,tag:this.tag,kg:this.hw.scale.kg});
   this.shots[index]=photo;this.flash=.22;
   if(!photo.blurry){
     this.record.photos.unshift(photo);this.db.save(this.record);
     this.emit(this,'photo.saved',{view:index,kg:photo.kg,time:photo.time});
   }
   return photo;
 }
 approve(key){
   if(this.waiting!==key||this.stopped)return false;
   if(key==='secure'&&this.position.onPlatform&&this.record&&this.elapsed===0)this.locked=true;
   else if(key==='release'&&this.position.workerClear&&this.locked&&this.saved&&this.shots.every(f=>f&&!f.blurry))this.released=true;
   else if(key==='sweep')this.sweeping=true;
   else if(key==='intake')this.intake=true;
   else if(key==='entry')this.entry=true;
   else return false;
   return true;
 }
 play(one=false){
   if(this.waiting){this.notify(this,this.waiting);return}
   this.one=one;this.playing=true;
 }
 halt(){this.stopped=true;this.playing=false}
 tick(dt){
   if(!this.playing||this.stopped||this.done||!Number.isFinite(dt)||dt<=0)return;
   if(this.waiting){this.playing=false;this.notify(this,this.waiting);return}
   const next=Math.min(this.duration,this.elapsed+dt*this.speed);
   if(this.gateClear&&!this.gateClear(this.step,this.fraction,next/this.duration)){
     this.playing=false;this.notify(this,'gate-blocked');return;
   }
   this.elapsed=next;
   this.flash=Math.max(0,this.flash-dt);
   const t=this.fraction;
   if(this.step===3&&!this.tag&&t>=.3)this.identify();
   if(this.step===5)this.weigh();
   if(this.step===6&&!this.manual)for(let i=0;i<3;i++)if(t>=.16+i*.27&&!this.shots[i])this.capture(i);
   if(this.waiting){this.playing=false;this.notify(this,this.waiting);return}
   if(t<1)return;
   if(this.step===3&&!this.tag){this.playing=false;this.notify(this,'no-tag');return}
   if(this.step===6&&this.shots.some(f=>!f)){this.playing=false;this.notify(this,'no-frame');return}
   if(this.step===5&&!this.saved){this.playing=false;this.notify(this,'unstable');return}
   if(this.step===7){this.record.status='Profile updated';this.db.save(this.record)}
   if(this.step===8){
    this.record.status='Care complete';
    this.record.care.unshift({type:'Training session',vaccination:this.plan.includes('vaccinate'),date:dateInput(Date.now()),note:this.plan.map(a=>procedures[actions.indexOf(a)]).join(', ')+'. Simulated procedures only.'});this.db.save(this.record);
   }
   if(this.step===10){
     this.record.status=this.route;this.db.save(this.record);
     this.emit(this,'animal.sorted',{route:this.route,kg:this.hw.scale.kg});
   }
   if(this.step===11){this.done=true;this.playing=false;this.notify(this,'done');return}
   this.step++;this.elapsed=0;
   if(this.one||this.manual||this.waiting)this.playing=false;
   if(this.waiting)this.notify(this,this.waiting);
 }
}
