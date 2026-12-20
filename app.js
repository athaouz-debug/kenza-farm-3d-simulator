import {startFarm} from './bootstrap.js';
import {actions,procedures,steps,names,demo,dateInput,digits,openStore,gain} from './processing.js';
import {icon as I,silhouettes} from './icons.js';
import {$,shell,updateSide,updatePlayer,updateReading,fmt,signed,date,escape,age,btn,ib,primary,row,line,note,lane,notice,equip,gateText,chart,metrics,cameras} from './ui.js';
let world,center,farm,simulation,all=[],index=0,bIndex=1,db,store,selectedRecord,cam=0,storageOK=true;
let frameId,lastFeed=0,feedIndex=0,sideKey='',readKey='',playerKey='',pop='',lastToast,inspectLane=0,pins=[];
const records=new Map(),dialog=$('dialog'),popup=$('popup');
const current=()=>all[index];
const track=()=>center.tracks[index];
const secondary=(key,text,dis=false)=>btn(key,text,text,'secondary',dis);
const buttons=(...items)=>'<div class="buttons">'+items.join('')+'</div>';
const input=(label,name,value='',params='')=>`<label>${label}<input name="${name}" value="${escape(value)}" ${params}></label>`;
const option=(label,val,selected)=>`<option value="${val}" ${selected?'selected':''}>${label}</option>`;
const select=(label,name,opts,choice)=>`<label>${label}<select name="${name}">${opts.map((o,i)=>option(o,i,choice===i)).join('')}</select></label>`;
const submit=label=>`<button class="primary" type="submit">${I('Save',16)}${label}</button>`;
function toast(text){
 clearTimeout(lastToast);$('toast').hidden=false;$('toast').textContent=text;
 lastToast=setTimeout(()=>$('toast').hidden=true,3200);
}
function closePop(){popup.hidden=true;pop=''}
function modal(title,content,wide=false){
 closePop();$('toast').hidden=true;
 dialog.className=wide?'wide':'';
 dialog.innerHTML=`<div class="modalhead headrow"><h1 id="title">${title}</h1>${ib('close','Close','X', '',21)}</div><div class="modalbody">${content}</div>`;
 if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
}
function close(){dialog.close();dialog.innerHTML=''}
function notify(run,kind){
 if(run!==current())return;
 if(kind==='register'&&!dialog.open)registration();
 if(kind==='gate-blocked')toast('Movement paused. Gate clearance is blocked.');
 if(kind==='no-tag')toast('No tag detected. Advance again to retry the reader.');
 if(kind==='no-frame')toast('Camera frame unavailable. Advance again to retry.');
 if(kind==='unstable')toast('The reading is unstable. Advance again to resample.');
 if(kind==='done')toast('Station clear. '+run.record.id+' reached '+run.route.toLowerCase()+'.');
}
function refresh(force=false){
 const r=current(),record=r.record;
 const key=[index,r.step,record?.id,r.saved,r.isolate,r.manual,record?.photos.length,r.tag].join('/');
 if(force||sideKey!==key){sideKey=key;updateSide(r);readKey=''}
 const reading=[key,r.kg,r.position.empty,...r.shots.map(f=>f?.time)].join('.');
 if(force||readKey!==reading){readKey=reading;updateReading(r)}
 const p=[index,r.step,r.waiting,r.playing,r.manual,r.speed,r.isolate,r.action,r.stopped].join('.');
 if(force||playerKey!==p){playerKey=p;updatePlayer(r)}
}
function feeds(allNow=false){
 for(let k=0;k<(allNow?3:1);k++){
   const n=feedIndex++%3,frame=center.feed(index,n);
   $('cam'+n).getContext('2d').drawImage(frame,0,0);
   if(cam===n&&$('bigFeed'))$('bigFeed').getContext('2d').drawImage(frame,0,0);
 }
}
function loop(time){
 const delta=world.frame(time,dialog.open);
 if(delta){
   farm.advance(delta,dialog.open);
   farm.present(delta,world.camera);
   world.render(delta,time);
   placePins();refresh();
   const big=$('bigFeed');
   if(big && time-lastFeed>90){
     big.getContext('2d').drawImage(center.feed(index,cam),0,0);
     lastFeed=time;
   }else if(!dialog.open&&!document.body.classList.contains('expanded')&&time-lastFeed>(current().playing?110:270)){
     lastFeed=time;feeds();
   }
 }
 frameId=requestAnimationFrame(loop);
}
function syncView(v){
 document.querySelectorAll('#views button').forEach(el=>el.classList.toggle('active',el.dataset.act==='view-'+v.mode));
 $('walk').innerHTML=v.mode==='walk'?['A','W','S','D'].map(key=>btn('walk-'+key,'Move '+key,key,'iconbtn glass')).join('')+'<span class="glass">WASD to walk · Drag to look</span>':'';
}
function drawPins(){
 const {dimensions}=world.views;
 const a=center.anchors();
 $('pins').innerHTML=a.map(([x,y,z,label,act,cls])=>btn(act,label,(cls==='current'?'<i class="dot"></i>':'')+label,'pin '+cls)).join('')+(dimensions?'<div class="dimensionNote">'+notice+'</div>':'');
 pins=a.map(([x,y,z],j)=>({el:$('pins').children[j],x,y,z}));
}
function placePins(){
 const w=$('viewport').clientWidth,h=$('viewport').clientHeight,shown=[];
 for(const {el,x,y,z} of pins){
   const p=world.project(farm.worldPoint('processing',[x,y,z])), hide=world.views.mode==='walk'||!p.inView||p.x<48||p.x>w-48||p.y<102||p.y>h-91||world.views.focus&&world.views.focus!=='roof';
   const item={x:p.x,y:p.y,w:el.textContent.length*3.4+12};
   el.hidden=!!hide||shown.some(q=>Math.abs(q.x-item.x)<q.w+item.w&&Math.abs(q.y-item.y)<36);
   if(!el.hidden)shown.push(item);
   el.style.left=p.x+'px';el.style.top=p.y-27+'px';
 }
}
function choose(i){
 center.select(i);if(i)bIndex=i;
 index=i;
 document.querySelectorAll('.species').forEach((el,j)=>{el.classList.toggle('active',i===j);el.setAttribute('aria-pressed',String(i===j))});
 drawPins();refresh(true);farm.present(0,world.camera);feeds(true);
 if(world.views.focus)world.mode('orbit');
 if(current().waiting==='register')registration();
}
function menu(key,content,ref){
 if(pop===key){closePop();return}
 pop=key;popup.hidden=false;popup.innerHTML=content;
 const rect=ref.getBoundingClientRect(),parent=$('viewport').getBoundingClientRect();
 const above=rect.top-parent.top>parent.height/2;
 popup.style.top=above?'auto':rect.bottom-parent.top+10+'px';
 popup.style.bottom=above?parent.bottom-rect.top+12+'px':'auto';
 popup.style.left=Math.min(parent.width-popup.offsetWidth-13,Math.max(13,rect.right-parent.left-popup.offsetWidth))+'px';
}
function layers(el){
 const v=world.views;
 menu('layers','<h3>Scene layers</h3>'+[['roof','Protective roof','House'],['labels','Lane labels','Tag'],['equipment','Equipment labels','ScanSearch'],['coverage','Camera coverage','Cctv'],['dimensions','Conceptual dimensions','Ruler']].map(([key,name,s])=>btn('layer-'+key,name,I(s,16)+'<span class="grow">'+name+'</span>'+I(v[key]?'CircleCheck':'EyeOff',16),v[key]?'sel':'')).join(''),el);
}
function hardware(){
 modal('Simulated hardware',note('No physical devices are connected. All animal data, sensor readings, gate movements and images are generated locally.','warn')+
 ['RFID reader','Weighing platform','Three station cameras','Position sensors'].map(k=>line(k,'Simulated')).join('')+
 line('Record storage',storageOK?'Local browser database':'This session only')+line('Network access','Disabled')+note('The application has no physical control outputs. Hardware adapters would require independent commissioning and safety validation.'));
}
function help(){
 modal('Operating the simulator',note('The opening view is a paused cattle weighing example. Choose Restart to begin at the holding pen or Play to continue.')+
 row('restart','RotateCcw','Restart from arrival','Follow the selected animal through all 12 steps.')+
 row('timeline','ListChecks','Processing steps','Use Step forward to play one stage at a time.')+
 row('new','Radio','Try an unregistered animal','A new tag opens a registration form at the reader.')+
 '<h3>Moving around</h3>'+note('Drag to orbit, scroll to zoom and right-drag to pan. Use the view icons for a plan view or walkthrough. Walk with W, A, S, D or the arrow keys. Click a machine to inspect it. Press Home to return to the overview.')+
 '<h3>Worker supervision</h3>'+note('Both modes wait for restraint and release approval. Manual mode pauses after each stage and waits for gate and camera commands. Space toggles playback, the right arrow advances one stage in orbit view and the red stop freezes both lanes. Dialogs pause the workflow.')+
 note('Cattle and small stock have independent runs. Switching between sheep and goats pauses the previous Lane B animal. The first goat has an unregistered tag. Use Next animal to enter another tag.')+
 note('This is a planning simulation with simplified motions and camera cutaways. It cannot validate real clearances, handling procedures, medical care or interlocks. '+notice,'warn')+secondary('hardware','Hardware status'),true);
}
function timeline(){
 const r=current();
 modal('Processing sequence',`<div class="timeline">${steps.map((s,i)=>btn('follow-'+i,s,`<b>${String(i+1).padStart(2,'0')}</b>${s}${I(i<r.step||r.done?'CircleCheck':i===r.step?'Play':'Eye',16)}`,r.step===i?'sel':'')).join('')}</div>`+
 note('Select a stage to inspect its location. Playback follows the sequence and waits for both worker approvals.')+buttons(secondary('restart','Restart'),primary('step','Advance one step','StepForward')));
}
function equipment(){
 modal('Equipment · Lane '+lane(index),note('Choose a component to move the 3D camera to it. Select an object in the scene to inspect it directly.')+
 Object.entries(equip).map(([key,[title,icon,detail,a,b]])=>row('inspect-'+key,icon,title,index?b:a)).join('')+note(notice,'warn'));
}
function inspect(i,key){
 key=({inner:'race',paddock:'sort',isolation:'sort',fork:'sort',exit:'chute',entry:'chute',animal:'chute'})[key]||key;
 if(!equip[key])return;
 close();closePop();inspectLane=i;center.focus(key,i);
 const [name,sym,desc,a,b]=equip[key];
 const link=({scale:'calibrate',rfid:'hardware',camera:'photo',vet:'vet',worker:'vet',safety:'dimensions',roof:'dimensions'})[key]||'gates';
 const title=({calibrate:'Scale controls',hardware:'Hardware',photo:'Camera controls',vet:'Care controls',dimensions:'Dimensions',gates:'Gate controls'})[link];
 const panel=document.createElement('div');panel.id='inspection';panel.className='glass';
 $('inspection')?.remove();
 panel.innerHTML=`<div class="headrow"><h3>${name}</h3>${ib('dismiss','Close inspection','X', '',16)}</div>${note(desc)}<strong>${i?b:a}</strong>${note(notice)}${btn('control-'+link,title,title+I('ChevronRight',15),'text')}`;
 $('viewport').append(panel);
}
function registration(){
 const r=current();if(!r.tag||r.record)return;
 let id=r.tag.slice(-4);
 if([...records.values()].some(p=>p.id==='KF-'+id))id=r.tag.slice(-8).replace(' ','');
 modal('Register animal',note('Unknown tag detected. Confirm the simulated animal’s details to continue.','warn')+
 `<form id="register">${input('RFID tag','tag',r.tag,'readonly')}${input('Animal ID','id','KF-'+id,'required minlength="2" maxlength="24"')}${input('Species','species',names[index],'readonly')}${input('Breed','breed',demo(index).breed,'required maxlength="50"')}<div class="fields">${select('Sex','sex',['Female','Male'],index===1?1:0)}${input('Age in months','months',demo(index).months,'type="number" min="1" max="480" required')}</div>${buttons(submit('Register and continue'))}</form>`);
}
function recordsList(){
 const list=[...records.values()];
 const ongoing=all.filter(r=>r.record&&!r.done);
 modal('Animal records',note('Training records are stored in this browser. '+(storageOK?'':'Local storage unavailable. Changes last for this session only.'),'box')+
 list.map(p=>row('record-'+p.tag.replaceAll(' ',''),'Tag',escape(p.id),names[p.species]+' · '+escape(p.breed)+' · '+(ongoing.find(r=>r.tag===p.tag)?steps[ongoing.find(r=>r.tag===p.tag).step]:p.status),`<span class="muted">${p.weights.length?p.weights.at(-1).kg+' kg':'—'}</span>`+I('ChevronRight',16))).join('')+
 buttons(secondary('new','Process a new tag')));
}
function photoTiles(r,full=false){
 const views=[0,1,2].map(j=>r.photos.find(f=>f.view===j)).filter(Boolean);
 const gallery=photos=>photos.length?`<div class="gallery">${photos.map(p=>btn('image-'+r.photos.indexOf(p),cameras[p.view],`<img alt="${cameras[p.view]}" src="${p.image}"><b>${cameras[p.view]} · ${p.kg} kg</b><small>${date(p.time)}</small>`,'shot')).join('')}</div>`:note('No photographs recorded yet.');
 return gallery(views)+(full?'<h3>Earlier photographs</h3>'+gallery(r.photos.filter(f=>!views.includes(f))):'');
}
function record(p){
 if(!p)return recordsList();selectedRecord=p;
 const {current:c,previous,diff}=gain(p);
 const running=all.find(r=>r.tag===p.tag&&!r.done);
 modal(escape(p.id),`<div class="headrow"><h2>${names[p.species]} · ${escape(p.breed)}</h2><span class="chip">${running?steps[running.step]:p.status}</span></div>`+
 line('RFID',p.tag)+line('Sex and age',p.sex+' · '+age(p))+line('Last recorded weight',c?c.kg+' kg':'—')+
 line('Change since previous',previous?signed(diff,digits(p.species))+' kg':'—')+metrics(p)+buttons(secondary('recordgrowth','Weight history'),secondary('rerun','Process this animal'))+
 '<h3>Latest photographs</h3>'+photoTiles(p)+secondary('gallery','Photo history')+
 '<div class="headrow sub"><h3>Medical records</h3>'+btn('care','New care entry',I('Plus',15)+' Add record','text')+'</div>'+
 (p.care.length?p.care.map(c=>`<div class="listitem"><div class="headrow"><b>${escape(c.type)}</b><small>${date(c.date)}</small></div>${c.drug?note(escape(c.drug)+(c.dose?' · '+escape(c.dose):'')):c.dose?note(escape(c.dose)):''}${c.note?note(escape(c.note)):''}${c.next?'<small>Appointment · '+date(c.next)+'</small>':''}</div>`).join(''):note('No treatments or observations recorded.'))+
 '<h3>Vaccination history</h3>'+ (p.care.filter(c=>c.type==='Vaccination'||c.vaccination).map(c=>line(date(c.date),escape(c.drug)||'Simulated vaccination')).join('')||note('No vaccination dates recorded.'))+buttons(secondary('records','All records'),primary('care','Add care entry','ClipboardPlus')),true);
}
function growth(p){
 if(!p)return;selectedRecord=p;
 modal('Weight history · '+escape(p.id),chart(p,true)+metrics(p)+note('Daily gain uses the time between the two latest weighing days. The 30-day figure is the daily rate multiplied by 30. A same-day reweigh replaces that day’s value.')+
 p.weights.slice().reverse().map(({kg,time})=>line(date(time),fmt(kg,digits(p.species))+' kg')).join('')+buttons(secondary('backrecord','Back to profile')),true);
}
function gallery(){
 modal('Photo history · '+escape(selectedRecord.id),'<h3>Latest views</h3>'+photoTiles(selectedRecord,true)+buttons(secondary('backrecord','Back to profile')),true);
}
function care(){
 modal('Care entry · '+escape(selectedRecord.id),`<form id="careform">
 ${select('Procedure','type',[...procedures,'Treatment','Observation'],1)}
 ${input('Date of care or vaccination','date',dateInput(Date.now()),'type="date" required')}
 ${input('Treatment or medication','drug','','maxlength="130"')}
 ${input('Dosage with units','dose','','maxlength="70"')}
 <label>Observations<textarea name="note" maxlength="1000"></textarea></label>
 ${input('Follow-up appointment','next','','type="date" min="'+dateInput(Date.now())+'"')}
 ${buttons(submit('Save to profile'))}</form>`);
}
function vet(){
 const r=current();
 modal('Veterinary care',line('Patient',r.record?escape(r.record.id):'Awaiting identification')+
 '<h3>Procedures for step 9</h3>'+note('Select the activities for the simulated worker. A completed sequence adds a training entry to the animal record.')+
 actions.map((a,j)=>`<label class="switchrow">${procedures[j]}<input type="checkbox" data-procedure="${a}" ${r.plan.includes(a)?'checked':''} ${r.step>=8?'disabled':''}></label>`).join('')+
 buttons(secondary('inspect-worker','View worker'),primary('close','Done'))+
 (r.record?row('newcare','ClipboardPlus','Record treatment','Dosage, observations and appointments.')+row('detail','BookOpen','Medical history'):note('Manual treatment records become available after RFID identification.')));
}
function scale(message=''){
 const r=current(),empty=r.position.empty,device=r.hw.scale;
 modal('Scale controls · Lane '+lane(index),line('Live weight',fmt(r.kg,digits(index))+' kg')+line('Platform',empty?'Clear':'Occupied')+
 line('Last simulated reference',device.reference+' kg')+note(message||(!empty?'Tare and calibration are locked while the platform is occupied. Restart at arrival to clear the platform.':'Use a reference mass to recalibrate the simulated load cell.'),message?'success':empty?'box':'warn')+
 `<form id="calibrate">${input('Simulated reference mass in kg','mass',device.reference,'type="number" step="0.01" min="0.01" max="'+(index?300:1500)+'" required '+(empty?'':'disabled'))}
 ${buttons(secondary('tare','Tare',!empty),btn('calibration','Calibrate','Calibrate','primary',!empty))}</form>`+
 row('inspect-scale','Scale','Inspect platform')+(!empty?row('restart','RotateCcw','Restart from arrival'):''));
}
function routeButtons(r){
 return '<h3>Exit destination</h3>'+buttons(...['Paddock','Isolation'].map((name,i)=>btn('route-'+i,name,(r.isolate===!!i?I('Check',16):'')+name,r.isolate===!!i?'primary':'secondary',r.released||r.stopped)));
}
function gates(message=''){
 const r=current(),stage=['intake','sweep','entry','secure','release'],waiting=r.waiting;
 const command=stage.includes(waiting)?buttons(primary('approve',gateText[waiting],'ShieldCheck')):'';
 const g=center.gateState(r),state=v=>v===0?'Closed':v===1?'Open':Math.round(v*100)+'% open';
 const canAdjust=r.step===0&&!r.stopped;
 modal('Gate controls · Lane '+lane(index),line('Control mode',r.manual?'Manual':'Automatic')+
 line('Pen entrance',state(g.inlet))+
 line('Sweep ratchet',r.step===11&&g.pawl?'Resetting':g.locked+' / 12 teeth · '+(r.step===1&&r.playing&&g.locked<12?'Advancing':'Locked'))+
 line('Anti-backup gate',g.anti===0?'Latched':state(g.anti))+
 line('Chute inlet',state(g.entry))+line('Restraint',r.locked&&!r.released?'Secured':'Open')+
 line('Outlet',state(g.exit))+line('Sorting gate',state(g.bay)+' · '+(r.isolate?'Quarantine':'Paddock'))+
 routeButtons(r)+
 (command||note('Restraint and release are available only at the supervised steps. Manual mode adds gate commands at steps 1–3.'))+
 `<label>Passage clearance · conceptual <output id="clearance">${fmt(r.width,2)} m</output><input type="range" name="clearance" value="${r.width}" min="${index?.54:.96}" max="${index?.64:1.10}" step="0.01" ${canAdjust?'':'disabled'}></label>`+
 note((canAdjust?'':'Adjustment is available at arrival. ')+notice,'box')+
 buttons(secondary('togglemanual',r.manual?'Use automatic':'Use manual'),secondary('inspect-sort','Inspect gates')));
}
function approval(){
 const r=current(),key=r.waiting;
 if(!key)return;
 if(key==='register')return registration();
 if(key==='capture'||key==='retake')return cameraDialog(Math.max(0,r.shots.findIndex(f=>!f||f.blurry)));
 if(key==='stop'){
   modal('Emergency stop',note('All simulated movement is stopped. Reset clears both lanes’ approvals and returns all animals to arrival. Previously saved records are kept.','warn')+buttons(primary('resetstop','Reset both lanes','RotateCcw')));return;
 }
 if(key==='done'){start(true);return}
 if(key==='secure'||key==='release'){
   const release=key==='release';
   modal(gateText[key],note('Worker supervision required for '+escape(r.record.id)+'.','box')+
   line('Position sensor',r.position.onPlatform?'Animal positioned':'Blocked')+line('RFID confirmed',r.tag)+line('Inlet gate','Closed')+
   (release?line('Capture check',r.shots.every(p=>p&&!p.blurry)?'Three accepted':'Retake required')+routeButtons(r):line('Outlet gate','Closed'))+
   `<form id="confirm"><label class="switchrow"><span>${release?'I confirm the worker is clear and the selected route is ready.':'I confirm the animal is positioned and the worker is ready.'}</span><input type="checkbox" name="ready" required></label>${buttons(submit(gateText[key]))}</form>`);
   return;
 }
 if(r.approve(key)){close();simulation.play(track(),true)}
}
function cameraDialog(j,message=''){
 cam=j;const r=current(),photo=r.shots[j];
 const permitted=r.saved&&r.active&&!r.released&&!r.stopped;
 modal('Station cameras',buttons(...cameras.map((name,i)=>btn('camera-'+i,name,(r.shots[i]&&!r.shots[i].blurry?I('Check',15):'')+name,i===j?'primary':'secondary')))+
 `<canvas id="bigFeed" class="largeframe" width="360" height="240"></canvas>`+
 (message?note(message,photo?.blurry?'warn':'success'):'')+
 line('View',cameras[j]+' · simulated')+line('Focus check',photo?(photo.blurry?'Blur detected':'Clear')+' · '+photo.score:'Awaiting capture')+
 (photo?line('Capture',date(photo.time,true)+' · '+photo.kg+' kg'):'')+
 buttons(btn('captureone',photo?'Retake':'Capture',I('Camera',16)+(photo?'Retake':'Capture'),'primary',!permitted),secondary('captureall','Capture all three',!permitted),secondary('blur','Test blur',!permitted))+
 (photo?.blurry?'<img class="largeframe" src="'+photo.image+'" alt="Rejected blurred frame">':'')+
 (permitted?'':note('Capture requires a registered animal, a supervised restraint and a stable weight.','warn'))+
 note('These simulated views hide the near rails and worker. Physical camera coverage and lighting need verification. The focus check compares local image contrast against a demonstration threshold.')+
 (r.shots.every(p=>p&&!p.blurry)&&r.step===6?buttons(primary('continue','Continue processing','Play')):''));
 $('bigFeed').getContext('2d').drawImage($('cam'+j),0,0);
}
function capture(allViews,blur=false){
 const r=current(),views=allViews?[0,1,2]:[cam];let firstBad;
 for(const j of views){const frame=r.capture(j,blur);if(!frame)return;if(frame.blurry)firstBad??=j}
 r.flash=0;
 cameraDialog(firstBad??cam,firstBad!=null?'Blur detected. This shot was rejected. Retake it before continuing.':'Saved with ID, weight and timestamp.');
}
function start(fresh=false){
 close();const r=current();if(r.stopped)return approval();
 simulation.restart(track(),fresh);world.mode('orbit');$('inspection')?.remove();refresh(true);
 toast(fresh?'Unregistered tag queued. Press Play to begin.':'Ready at the holding pen. Press Play to begin.');
}
function reprocess(){
 const p=selectedRecord,r=all[p.species];
 if(r.stopped){close();return approval()}
 close();
 simulation.restart(center.tracks[p.species]);
 r.tagNumber=p.tag;
 r.load=p.weights.at(-1)?.kg??r.load;
 choose(p.species);world.mode('orbit');$('inspection')?.remove();
 toast(p.id+' queued at arrival. Press Play for a new RFID scan.');
}
function play(one){
 close();const r=current();
 if(r.waiting)return approval();
 if(r.playing&&!one)simulation.pause(track());else simulation.play(track(),one);
 refresh();
}
function stop(){
 close();closePop();simulation.stop();refresh(true);
}
function toggleManual(){
 const r=current();r.manual=!r.manual;simulation.pause(track());close();refresh(true);
 toast(r.manual?'Manual mode · Each stage waits for your command.':'Automatic mode · Worker approvals still required.');
}
function route(i){
 const r=current();if(r.stopped||r.released)return;r.isolate=!!i;refresh(true);
 if($('confirm'))approval();else gates();
}
function toggleSize(){
 document.body.classList.toggle('expanded');const expanded=document.body.classList.contains('expanded');
 const b=document.querySelector('[data-act=expand]');b.innerHTML=I(expanded?'Minimize':'Maximize');b.title=expanded?'Restore dashboard':'Expand viewport';b.setAttribute('aria-label',b.title);
 requestAnimationFrame(()=>world.mode('orbit',true));
}
function saveError(){
 storageOK=false;toast('Storage unavailable. Records remain in memory for this session.');
}
document.addEventListener('submit',e=>{
 e.preventDefault();const f=e.target,d=Object.fromEntries(new FormData(f)),r=current();
 if(f.getAttribute('id')==='register'){
   const id=d.id.trim();if(!id||[...records.values()].some(p=>p.id.toLowerCase()===id.toLowerCase())){
     f.elements.namedItem("id").setCustomValidity('Enter a unique animal ID.');f.elements.namedItem("id").reportValidity();return
   }
   if(!d.breed.trim()){f.elements.breed.setCustomValidity('Enter a breed.');f.elements.breed.reportValidity();return}
   r.register({id,sex:['Female','Male'][+d.sex],breed:d.breed.trim(),months:+d.months});close();simulation.play(track(),r.one);toast('Animal registered.');
 }else if(f.getAttribute('id')==='careform'){
   selectedRecord.care.unshift({...d,type:[...procedures,'Treatment','Observation'][+d.type]});db.save(selectedRecord);record(selectedRecord);
 }else if(f.getAttribute('id')==='confirm'&&d.ready){
   const key=r.waiting;
   if(!r.approve(key)){close();toast('Approval blocked. Check the sensor and captures.');return}
   close();simulation.play(track(),r.one);
 }else if(f.getAttribute('id')==='calibrate'){
   r.hw.scale.calibrate(+d.mass,r.position.empty);scale('Calibration complete using '+d.mass+' kg.');
 }
 refresh(true);
});
document.addEventListener('input',e=>{
 e.target.setCustomValidity?.('');
 if(e.target.name==='clearance'&&current().step===0){current().width=+e.target.value;$('clearance').textContent=fmt(current().width,2)+' m'}
});
document.addEventListener('change',e=>{
 const a=e.target.dataset.procedure;if(!a)return;
 const r=current(),checked=Array.from(dialog.querySelectorAll('[data-procedure]:checked')).map(c=>c.dataset.procedure);
 if(checked.length)r.plan=checked;else e.target.checked=true;
});
document.addEventListener('keydown',e=>{
 if(!all.length||dialog.open||e.target.matches('input,select,textarea'))return;
 if(e.key==='Escape'){if(pop)closePop();else if(document.body.classList.contains('expanded'))toggleSize();else{$('inspection')?.remove();world.mode('orbit')}}
 if(e.code==='Space'&&!e.repeat){e.preventDefault();play(false)}
 if(e.code==='ArrowRight'&&world.views.mode!=='walk'&&!e.repeat){e.preventDefault();play(true)}
 if(e.key==='Home'){$('inspection')?.remove();world.mode('orbit')}
 if(e.key==='!')stop();
});
document.addEventListener('pointerdown',e=>{
 const a=e.target.closest('[data-act]')?.dataset.act;
 if(a?.startsWith('walk-')){world.keys()['Key'+a.slice(-1)]=true;e.target.setPointerCapture(e.pointerId)}
});
for(const k of ['pointerup','pointercancel'])document.addEventListener(k,e=>{
 const a=e.target.closest('[data-act]')?.dataset.act;if(a?.startsWith('walk-'))world.keys()['Key'+a.slice(-1)]=false;
});
dialog.addEventListener('click',e=>{if(e.target===dialog){const b=dialog.getBoundingClientRect();if(e.clientX<b.x||e.clientX>b.right||e.clientY<b.y||e.clientY>b.bottom)close()}});
dialog.addEventListener('cancel',()=>{dialog.innerHTML=''});
document.addEventListener('click',e=>{
 const el=e.target.closest('button[data-act]'),act=el?.dataset.act;
 if(!all.length)return;
 if(!el){if(!popup.contains(e.target))closePop();return}
 const r=current(),[k,a,b]=act.split('-');
 if(!['layers','speed','mode'].includes(act))closePop();
 if(['view','species','fit','home','pin','follow'].includes(k))$('inspection')?.remove();
 if(k==='species'){choose(+a);return}
 if(k==='view'){world.mode(a);return}
 if(k==='pin'){choose(+a);center.focus('chute',+a);return}
 if(k==='look')return inspect(+a?bIndex:0,b);
 if(k==='layer'){
    world.views[a]=!world.views[a];center.applyRoof();drawPins();layers(document.querySelector('[data-act=layers]'));return;
 }
 if(k==='rate'){simulation.rate(track(),+a);refresh();return}
 if(k==='follow'){close();center.focus(['pen','sweep','chute','rfid','worker','scale','camera','vet','worker','chute','sort','pen'][+a]);return}
 if(k==='inspect')return inspect(index,a);
 if(k==='control'){if(index!==inspectLane)choose(inspectLane);$('inspection')?.remove();return ({vet,gates,hardware,calibrate:scale,photo:()=>cameraDialog(0),dimensions:()=>{world.mode('top');world.views.dimensions=true;drawPins()}})[a]()}
 if(k==='camera')return cameraDialog(+a);
 if(k==='route')return route(+a);
 if(k==='record')return record([...records.values()].find(p=>p.tag.replaceAll(' ','')===a));
 if(k==='image'){
   const p=selectedRecord.photos[+a];return modal(cameras[p.view]+' camera',`<img class="largeframe" src="${p.image}" alt="Saved station view">`+line('Animal',escape(p.id))+line('Time in Côte d’Ivoire',date(p.time,true))+line('Weight',p.kg+' kg')+note(p.sample?'Historical training image.':'Simulated exposure.')+buttons(secondary('gallery','Photo history')));
 }
 const handlers={
   close,home:()=>{close();world.mode('orbit')},hardware,help,records:recordsList,equipment,layers:()=>layers(el),
   expand:toggleSize,plus:()=>world.zoom(.79),minus:()=>world.zoom(1.24),fit:()=>world.mode('orbit'),
   play:()=>play(false),step:()=>play(true),restart:()=>start(false),new:()=>start(true),approve:approval,stop,timeline,
   mode:()=>menu('mode',['Automatic','Manual'].map((name,i)=>btn('switch-'+i,name,name+(r.manual===!!i?I('Check',14):''),r.manual===!!i?'sel':'')).join(''),el),
   speed:()=>menu('speed',[.5,1,1.5,2,4].map(n=>btn('rate-'+n,n+'×',n+'×'+(n===r.speed?I('Check',15):''),n===r.speed?'sel':'')).join(''),el),
   resetstop:()=>{simulation.reset();close();refresh(true);toast('Station reset. Both lanes are paused.')},
   togglemanual:toggleManual,detail:()=>record(r.record),queue:()=>modal('RFID reader',note('The incoming animal will be identified automatically at step 4.')+line('Lane',lane(index))+line('Current step',steps[r.step])+buttons(secondary('new','Queue a new tag'),primary('play','Play','Play'))),
   growth:()=>growth(r.record),recordgrowth:()=>growth(selectedRecord),gallery,backrecord:()=>record(selectedRecord),
   vet,care,rerun:reprocess,newcare:()=>{selectedRecord=r.record;care()},gates,
   dismiss:()=>{$('inspection')?.remove();world.mode('orbit')},
   dimensions:()=>{world.mode('top');world.views.dimensions=true;drawPins()},
   calibrate:()=>scale(),calibration:()=>$('calibrate').requestSubmit(),tare:()=>{r.hw.scale.tare(r.position.empty);scale('Tare complete. The empty platform reads zero.')},
   photo:()=>cameraDialog(0),captureone:()=>capture(false),captureall:()=>capture(true),blur:()=>capture(false,true),continue:()=>{close();simulation.play(track())}
 };
 if(k==='switch'){if(!!(+a)!==r.manual)toggleManual();return}
 handlers[act]?.();
});
async function init(){
 shell();
 try{store=await openStore();store.records.forEach(p=>records.set(p.tag,p))}catch{storageOK=false}
 db={get:tag=>records.get(tag),save:r=>{records.set(r.tag,r);if(storageOK)try{store.put(r,saveError)}catch{saveError()}}};

 for(let i=0;i<2;i++){const d=demo(i);if(!records.has(d.tag))records.set(d.tag,d)}
 ({world,center}=startFarm({canvas:$('scene'),onMode:syncView,onSelect:inspect,db,notify}));
 farm=world.farm;
 simulation=farm.simulation;
 all=center.runs;
 all[0].preview();
 farm.present(.01,world.camera);world.render(.01);
 for(let i=0;i<2;i++){
   const record=db.get(demo(i).tag);
   if(!record.photos.length){
     const prior=record.weights[i?record.weights.length-1:Math.max(0,record.weights.length-2)];
     record.photos=center.snapshot(i).map((image,view)=>({image,view,tag:record.tag,id:record.id,time:prior.time,kg:prior.kg,sample:true}));
     db.save(record);
   }
 }
 choose(0);$('loading').hidden=true;
 if(!storageOK)saveError();
 frameId=requestAnimationFrame(loop);
 window.addEventListener('pagehide',event=>{
   if(!event.persisted){cancelAnimationFrame(frameId);world.dispose()}
 });
}
init().catch(err=>{console.error(err);$('loading').innerHTML='<div>Unable to start the simulator. Open this file in a browser with WebGL 2 enabled.<br>'+escape(err.message)+'</div>'});
