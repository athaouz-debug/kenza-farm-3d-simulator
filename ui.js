import {icon,tree,silhouettes} from './icons.js';
import {names,steps,gain,dateInput,digits,procedures,actions} from './processing.js';
const I=icon;
export const $=id=>document.getElementById(id);
export const escape=value=>String(value??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export const fmt=(val,n=1)=>val==null?'—':val.toFixed(n);
export const signed=(v,n=1)=>v==null?'—':(v>0?'+':'')+fmt(v,n);
export const date=(t,clock=false)=>new Date(t).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',...clock?{hour:'2-digit',minute:'2-digit',second:'2-digit'}:{},timeZone:'Africa/Abidjan'});
export const cameras=['Front','Left','Right'];
export const age=r=>(r.months>=12?Math.floor(r.months/12)+' yr ':'')+(r.months%12!==0?r.months%12+' mo':'');
export const btn=(act,label,inner,cls='',disabled=false)=>`<button type="button" data-act="${act}" aria-label="${label}" title="${label}" class="${cls}" ${disabled?'disabled':''}>${inner}</button>`;
export const ib=(act,label,name,cls='',size=18)=>btn(act,label,I(name,size),'iconbtn '+cls);
export const primary=(act,text,symbol='')=>btn(act,text,(symbol?I(symbol,17):'')+text,'primary');
export const row=(name,symbol,text,desc='',right=I('ChevronRight',17),active=false)=>btn(name,text,`<span class="glyph">${I(symbol,19)}</span><span class="grow"><b>${text}</b>${desc?'<small>'+desc+'</small>':''}</span>${right}`,'row '+(active?'sel':''));
export const line=(title,val)=>`<div class="line"><span>${title}</span><strong>${val}</strong></div>`;
export const note=(str,cls='')=>`<p class="note ${cls}">${str}</p>`;
export const lane=i=>i?'B':'A';
export const notice='Conceptual dimensions only. Professional verification required before construction.';
export const equip={
  pen:['Circular holding pen','Fence','One-way entry into a rounded holding area. The center post carries a sweeping partition.','Ø 7.44 m','Ø 6.26 m'],
  arrival:['Independent entrance gate','Fence','A guided lift gate opens before intake and closes after the animal clears the threshold.','Lane A intake','Lane B intake'],
  backup:['Anti-backup gate','ShieldCheck','A one-way passage closes behind each animal. The latch stays engaged through weighing and release.','Cattle alley','Small-stock alley'],
  operator:['External gate controls','Settings2','A worker operates the gates from a protected position outside the animal path and sweep arc.','Lane A','Lane B'],
  sweep:['Rotating sweep gate','Rotate3d','A 12-step ratchet holds the sweep behind the animal. The catch lifts during empty reset. In manual mode, start the sweep at step 2.','3.58 m arm','2.99 m arm'],
  race:['Single-file passage','Waypoints','Curved, solid-sided race with an adjustable inner rail. Set the clearance while the race is empty.','0.96–1.10 m','0.54–0.64 m'],
  chute:['Restraint station','Columns3','Green sliding panels, protected operator controls and separate inlet and outlet gates. Restraint and release require worker approval.','3.30 m long','2.10 m long'],
  rfid:['RFID reader','Radio','The simulated antenna reads the incoming tag after the animal reaches the platform. An unknown tag opens registration.','1.33 m receiver','0.77 m receiver'],
  scale:['Digital platform','Scale','Load readings stabilize before the weight is saved. Zero and calibrate only when the platform is empty.','0.1 kg resolution','0.01 kg resolution'],
  camera:['Three fixed cameras','Cctv','One frontal and two side views. The preview hides foreground obstructions. Verify physical sightlines separately.','Three views','Three views'],
  vet:['Veterinary workstation','Stethoscope','Shared worktops, medical storage, sink, computer, electrical service and local network for both lanes.','7.35 × 1.64 m','7.35 × 1.64 m'],
  worker:['Worker position','UserRound','Select a care sequence before the examination. Tools and motions are simplified for the simulation.','Inside aisle','Inside aisle'],
  sort:['Exit sorting gates','Fence','The diverter sets before release. Only the selected paddock or quarantine (isolation) gate opens. Confirm the route before approving release.','Two exits','Two exits'],
  safety:['Safety barriers & exits','ShieldCheck','Personnel gaps beside the green safety rails, drainage grates and grooved concrete. The emergency stop freezes both simulated lanes.','Grooved slab','Grooved slab'],
  roof:['Protective canopy','House','Show the green corrugated roof over the central workstation and both restraint stations.','10.2 × 10.2 m','10.2 × 10.2 m']
};
export const gateText={secure:'Approve restraint',release:'Approve release',intake:'Open intake gate',sweep:'Start sweep gate',entry:'Open chute entry',capture:'Take photographs',retake:'Review blurred shot',register:'Register animal',stop:'Reset emergency stop',done:'Next animal'};
export function shell(){
 $('mast').innerHTML=`<div id="brand">${tree}<span>Kenza Farm</span></div><nav>
 ${btn('home','Simulation',I('Box',19)+'Simulation','nav active')}
 ${btn('records','Animal records',I('BookOpen',18)+'Animal records','nav')}
 ${btn('equipment','Equipment',I('Settings2',19)+'Equipment','nav')}</nav>
 <div class="sys">${btn('hardware','Hardware status','<i class="dot"></i><span>Simulated hardware</span>','hardware')}${ib('help','Help and keyboard controls','CircleHelp','',20)}</div>`;
 $('species').innerHTML=names.map((n,i)=>btn('species-'+i,n,silhouettes[i]+n,'species')).join('');
 $('views').innerHTML=`<div class="glass">${ib('view-orbit','3D orbit','Box')}${ib('view-top','Bird’s-eye view','Map')}${ib('view-walk','First-person walkthrough','PersonStanding','',20)}</div>`;
 $('display').innerHTML=btn('layers','Scene layers',I('Layers',18)+'<span>Layers</span>'+I('ChevronDown',14),'glass')+ib('expand','Expand viewport','Maximize','glass');
 $('zoom').innerHTML=`<div class="glass">${ib('plus','Zoom in','Plus', '',20)}${ib('minus','Zoom out','Minus','',20)}</div>${ib('fit','Reset view','Focus','glass',19)}`;
 $('player').innerHTML=`<div class="controls">${ib('restart','Restart from arrival','RotateCcw','',19)}${ib('play','Play','Play','play',21)}${ib('step','Advance one step','StepForward','',20)}</div>
 <button data-act="timeline" id="progress" title="View the 12 processing steps"><span id="steptext"></span><span id="track">${steps.map(()=>'<i></i>').join('')}</span></button>
 ${btn('speed','Animation speed','1×'+I('ChevronDown',14),'speed')}
 ${btn('mode','Processing mode',I('Settings2',17)+'Automatic','mode')}
 ${ib('stop','Emergency stop both lanes','OctagonX','emergency',21)}`;
 $('sidebar').innerHTML=`<div class="section headrow"><h1>Station monitor</h1><span class="lane" id="lane"></span></div>
 <div id="profile"></div><section id="weight"></section>
 <section id="cameraSection"><div class="headrow"><h2>Camera feeds</h2><span class="live"><i class="dot"></i>LIVE</span></div>
 <div class="thumbs">${cameras.map((v,j)=>btn('camera-'+j,v+' camera',`<canvas id="cam${j}" width="360" height="240"></canvas><span>${v}</span><i></i>`,'thumb')).join('')}</div>
 <div id="photostatus"></div></section>
 <div id="actions"></div><div class="bottomline">${I('MapPin',15)}Kenza Farm <span>·</span> Côte d’Ivoire</div>`;
}
export function chart(r,large=false){
  const weights=r?.weights||[];
  if(weights.length<2)return note('The next weighing day will start the growth chart.');
  const vals=weights.map(e=>e.kg);
  const min=Math.min(...vals),max=Math.max(...vals),h=large?132:58,w=large?510:276;
  const x=j=>6+j*(w-12)/(vals.length-1),y=v=>h-6-(v-min)/Math.max(.01,max-min)*(h-14);
  const pts=vals.map((v,j)=>[x(j),y(v)]);
  let path='M'+pts[0];
  pts.slice(1).forEach(([xx,yy],j)=>{
   const [px,py]=pts[j],d=(xx-px)*.36;path+=' C'+(px+d)+' '+py+' '+(xx-d)+' '+yy+' '+xx+' '+yy;
  });
  const grad=large?'full':'mini';
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-label="Weight history in kilograms" class="chart ${grad}">
  <defs><linearGradient x1="0" y1="0" x2="0" y2="1" id="${grad}"><stop stop-color="#46ae79" stop-opacity=".28"/><stop offset="1" stop-color="#46ae79" stop-opacity=".015"/></linearGradient></defs>
  ${[.18,.52,.86].map(k=>`<path stroke="#d6e4dc" stroke-dasharray="3 4" d="M0,${h*k}H${w}"/>`).join('')}
  <path d="${path} L${w-6} ${h} H6 Z" fill="url(#${grad})"/><path d="${path}" fill="none" stroke="#178256" stroke-width="2.25"/>
  ${pts.map(([xx,yy],j)=>`<circle cx="${xx}" cy="${yy}" r="${large||j===pts.length-1?4:2.1}" fill="#178256" stroke="white" stroke-width="${large||j===pts.length-1?1.4:0}"><title>${date(weights[j].time)} · ${vals[j]} kg</title></circle>`).join('')}</svg>`;
}
export function metrics(r){
 const g=gain(r),n=digits(r?.species);
 return `<div class="stats">${[['Previous',fmt(g.previous?.kg,n)],['Daily gain',signed(g.daily,2)],['30-day gain',signed(g.monthly,n)]].map(([label,v])=>`<div><small>${label}</small><b class="${v.startsWith('+')?'up':''}">${v}${v==='—'?'':'<em> kg</em>'}</b></div>`).join('')}</div>`;
}
export function profile(r){
 const image=r?.photos.find(p=>p.view===0)?.image;
 return btn(r?'detail':'queue',r?'View animal record':'Animal waiting for RFID scan',
 `<div class="portrait">${image?`<img src="${image}" alt="">`:I('ScanLine',26)}</div>
 <div class="grow"><div class="id">${r?escape(r.id):'Awaiting scan'}${r?I('BadgeCheck',18):''}</div>
 <div class="breed">${r?escape(r.breed)+' · '+r.sex+' · '+age(r):'RFID identification at step 4'}</div>
 <div class="rfid">${I('Radio',14)} ${r?r.tag:'Reader ready'}</div></div>${I('ChevronRight')}`,'profile');
}
export function updateSide(run){
 const {i,record:r}=run;
 $('lane').innerHTML='<i class="dot"></i> Lane '+lane(i);
 $('profile').innerHTML=profile(r);
 $('weight').innerHTML=`<div class="headrow"><h2>Live weight</h2>${ib('calibrate','Scale controls','SlidersHorizontal','',17)}</div>
 <div id="reading"><span id="kg"></span><span class="unit">kg</span><span class="badge" id="stable"></span></div>
 ${r?.weights.length>1?btn('growth','Open growth chart',chart(r),'chartBtn'):note('Weight history appears after identification.')}
 ${metrics(r)}`;
 $('actions').innerHTML=row('vet','Stethoscope','Veterinary care', '',I('ChevronRight',17))+row('gates','Fence','Gate controls','',`<span class="muted">${run.route}</span>${I('ChevronRight',17)}`);
}
export function updateReading(r){
 const steady=r.saved&&!r.position.empty;
 $('kg').textContent=fmt(r.kg,digits(r.i));
 $('stable').className='badge '+(steady?'good':'');
 $('stable').innerHTML=steady?I('CircleCheck',14)+'Stable':r.position.empty?'Empty':r.step===5?'Settling':'On platform';
 const n=r.shots.filter(f=>f&&!f.blurry).length;
 $('photostatus').innerHTML=`<span>${n?n+' of 3 saved':r.active?'Ready to capture':'Waiting for position'}</span>${btn('photo','Camera controls',I('Camera',15)+' Capture','text')}`;
 document.querySelectorAll('.thumb').forEach((el,j)=>el.classList.toggle('saved',!!r.shots[j]&&!r.shots[j].blurry));
}
export function updatePlayer(r){
 const waiting=r.waiting;
 const play=$('player').querySelector('[data-act="play"]');
 play.innerHTML=I(r.playing?'Pause':'Play',21);
 play.title=r.playing?'Pause':gateText[waiting]||'Play';play.setAttribute('aria-label',play.title);
 const set=(k,v)=>$('player').querySelector('[data-act="'+k+'"]').innerHTML=v;
 set('mode',I('Settings2',17)+'<span>'+(r.manual?'Manual':'Automatic')+'</span>'+I('ChevronDown',13));
 set('speed',r.speed+'×'+I('ChevronDown',14));
 $('steptext').innerHTML=`<small>Step ${r.step+1} of 12</small><b>${r.done?'Complete':r.step===8?procedures[actions.indexOf(r.action)]:steps[r.step]}</b>${I('ChevronUp',13)}`;
 $('track').querySelectorAll('i').forEach((el,j)=>el.className=j<=r.step?'on':'');
 const labels={register:'Unknown RFID tag',release:r.route+' selected',secure:'Animal positioned',stop:'Both lanes stopped',capture:'Manual photography',retake:'Focus check failed',intake:'Intake ready',sweep:'Animal in pen',entry:'Passage clear',done:r.route+' reached'};
 $('callout').innerHTML=waiting?`<div class="glass"><span>${I(waiting==='stop'?'OctagonX':'ShieldCheck',17)} ${labels[waiting]}</span>${primary('approve',gateText[waiting])}</div>`:'';
}
