const {chromium}=require(require.resolve('playwright',{paths:[process.cwd(),process.env.HOME+'/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/']}));
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 const page=await browser.newPage({viewport:{width:1440,height:900},offline:true});
 const errors=[];
 page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.log(m.type(),m.text().slice(0,380))});
 page.on('pageerror',err=>{errors.push(String(err)); console.log('page error',err.stack?.slice(0,750))});
 const url=require('node:url').pathToFileURL(require('node:path').resolve('Kenza Farm.html')).href;
 const act=async(key)=>page.locator('[data-act="'+key+'"]:visible').first().click({timeout:5000});
 const wait=async(ms)=>page.waitForTimeout(ms);
 const snap=async(name)=>{await page.screenshot({path:require('path').join(process.env.KENZA_SCREENSHOTS||require('os').tmpdir(),'kenza-'+name+'.png'),timeout:30000});};
 if(process.argv[2]==='engine'){console.log('WebGL 2 available:',await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2')));return}
 if(process.argv[2]==='modules'){
   const bin=require('node:fs').existsSync('node_modules/.bin/esbuild')?'node_modules/.bin/esbuild':'node_modules/esbuild/bin/esbuild';
   const content=require('node:child_process').execFileSync(bin,['tests/module-scene.js','--bundle','--loader:.jpg=dataurl','--target=es2021'],{encoding:'utf8',maxBuffer:12000000});
   await page.setContent('<canvas style="width:800px;height:600px"></canvas>');
   await page.addScriptTag({content});
   console.log('Test-only expansion scene passed',await page.evaluate(()=>window.testScene()));
   assert.deepEqual(errors,[]);
   return;
 }
 if(process.argv[2]==='compare'){
   await require('./compare.cjs')(page,url,process.argv[3]);
   assert.deepEqual(errors,[]);
   return;
 }
 await page.goto(url);await wait(2600);
 await snap('preview');
 console.log(await page.locator('body').innerText().then(x=>x.slice(0,530)));
 if(process.argv[2]==='gates'){
   for(const name of ['arrival','sweep','backup','operator','sort']){
     await act('equipment');await act('inspect-'+name);await wait(1100);
     await page.locator('#inspection').waitFor({state:'visible'});
     await snap('gate-'+name);await act('dismiss');
   }
   await act('restart');await act('gates');
   const panel=await page.locator('#dialog').innerText();
   for(const title of ['Pen entrance','Sweep ratchet','Anti-backup gate','Sorting gate'])assert.ok(panel.includes(title));
   await act('close');
   console.log('Gate inspection and status controls passed');
 }
 if(process.argv[2]==='views'){
 await act('layers');await act('layer-roof');await wait(1000);await snap('roof');
 await act('layer-roof');await act('view-top');await wait(1400);await snap('top');
 await act('pin-0');await wait(1600);await snap('chute');
 await act('photo');await wait(400);await act('captureall');await wait(200);await snap('photos');await act('close');
 await act('detail');await snap('details');await act('close');
 await act('fit');await page.setViewportSize({width:390,height:844});await wait(1300);await act('fit');await wait(1300);await snap('mobile');
 }

 if(['flow','goat'].includes(process.argv[2])){
   const waitFor=async(selector)=>page.locator(selector).first().waitFor({state:'visible',timeout:45000});
   const check=async(text)=>waitFor('text='+text);
   const fill=async(k,v)=>page.locator('#dialog [name='+k+']').fill(v);
   const approve=async(key)=>{
      await check(key);await act('approve');
      await page.locator('#confirm input').check();await page.locator('#confirm button').click();
   };
   if(process.argv[2]==='flow'){await act('photo');await act('blur');await check('Blur detected.');await act('captureone');await check('Saved with ID');await act('close');
   await act('stop');await act('approve');await act('resetstop');await act('calibrate');await act('tare');await act('calibration');await check('Calibration complete');await act('close');
   await act('mode');await act('switch-1');await act('approve');await check('Start sweep gate');await act('mode');await act('switch-0');
   }
   for(let i=process.argv[2]==='goat'?2:0;i<3;i++){
     await act('species-'+i);await act('speed');await act('rate-4');await act('play');
     if(i===2){
       await waitFor('#register');await snap('register');await fill('id','KF-GOAT');await page.locator('#register button[type=submit]').click();await wait(1100);await snap('registered');console.log('after reg',await page.locator('body').innerText())
     }
     await approve('Approve restraint');
     await check('Approve release');
     console.log('Release',i,await page.locator('#kg').textContent(),await page.locator('#photostatus').innerText());
     assert.ok((await page.locator('#photostatus').innerText()).includes('3 of 3 saved'));
     if(i===1){
       await act('gates');await act('route-1');await act('close');await snap('sheep');
     }
     await approve('Approve release');
     await check('Next animal');
     await act('detail');await check(i===1?'Isolation':'Paddock');await act('care');
     await fill('drug','Test treatment');await fill('note','Routine follow-up '+i);await fill('next','2030-01-01');
     await page.locator('#careform button').click();await check('Routine follow-up '+i);await act('close');
     console.log('completed cycle',i);
   }
   await page.reload();await wait(1700);await act('records');await check('KF-GOAT');
   await page.getByText('KF-GOAT').first().click();await check('Routine follow-up 2');
   console.log('Reload passed');
 }
 if(process.argv[2]==='inspect'){
   for(const key of ['rfid','scale','worker','vet']){
     await act('equipment');await act('inspect-'+key);await wait(1400);await snap('verify-'+key);await act('dismiss');
   }
   await act('records');await act('record-3840001840138');await act('rerun');
   assert.equal(await page.locator('#lane').innerText(),'Lane B');
   await act('speed');await act('rate-4');await act('play');
   await page.getByText('Approve restraint',{exact:true}).waitFor({timeout:30000});
   assert.ok((await page.locator('#profile').innerText()).includes('KF-0138'));
   console.log('Reprocess verified');
 }
 if(process.argv[2]==='manual'){
   const waitFor=async(key)=>page.getByText(key,{exact:true}).first().waitFor({state:'visible',timeout:18000});
   await act('view-walk');await page.keyboard.down('w');await wait(400);await page.keyboard.up('w');await snap('walk');
   await act('fit');await act('layers');await act('layer-equipment');await act('layer-coverage');await act('layer-dimensions');await act('layers');await wait(1200);await snap('labels');
   await act('equipment');await act('inspect-rfid');await wait(1200);await snap('rfid');await act('dismiss');
   await act('species-1');await act('mode');await act('switch-1');await act('speed');await act('rate-4');
   for(const action of ['Open intake gate','Start sweep gate','Open chute entry']){
      await waitFor(action);await act('approve');
   }
   await waitFor('RFID identification');await act('step');
   await waitFor('Approve restraint');await act('approve');await page.locator('#confirm input').check();await page.locator('#confirm button').click();
   await waitFor('Weighing');await act('step');await waitFor('Take photographs');await act('approve');
   await act('captureall');await act('continue');await waitFor('Profile update');await act('step');await waitFor('General inspection');
   await act('step');await waitFor('Approve release');await act('approve');await page.locator('#confirm input').check();await page.locator('#confirm button').click();
   await waitFor('Exit sorting');await act('step');await waitFor('Station reset');await act('step');await waitFor('Next animal');
   console.log('Manual 12-stage run passed');
   await act('species-0');await act('view-top');await wait(2000);await snap('plan');
   await page.setViewportSize({width:1280,height:720});await act('fit');await wait(1600);await snap('laptop');
   await page.setViewportSize({width:768,height:1024});await act('fit');await wait(1600);await snap('tablet');
 }
 assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.log(e);process.exitCode=1});
