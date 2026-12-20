// Optional, for a clean local reference copy of version 1.0. Never runs in the app.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
module.exports=async function compare(page,url,baseline){
 const fs=require('node:fs');
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'kenza-upgrade-'));
 const copy=path.join(dir,'Kenza Farm.html'),sourceUrl=pathToFileURL(copy).href;
 fs.copyFileSync(path.resolve(baseline||'Kenza Farm/Kenza Farm.html'),copy);
 await page.addInitScript(()=>{
   let pass='scene';
   const p=WebGL2RenderingContext.prototype;
   for(const key of ['viewport','clear','drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
     const original=p[key];
     p[key]=function(...args){
       if(key==='viewport'){
         const [,,w,h]=args;
         pass=w===3072&&h===3072?'shadows':w===360&&h===240?'previews':'scene';
       }else if(window.counts){
         if(key==='clear')window.counts[pass]++;
         else window.counts.draws++;
       }
       return original.apply(this,args);
     };
   }
 });
 async function measure(source,name){
   await page.goto(source);
   await page.locator('#loading').waitFor({state:'hidden'});
   await page.evaluate(()=>document.fonts.ready);
   await page.waitForTimeout(1600);
   const layout=await page.evaluate(()=>({
     text:document.body.innerText,
     bounds:['scene','player','sidebar','mast','species','views'].map(id=>document.getElementById(id).getBoundingClientRect().toJSON())
   }));
   const image=await page.screenshot({path:path.join(process.env.KENZA_SCREENSHOTS||require('node:os').tmpdir(),'kenza-'+name+'.png')});
   const stats=await page.evaluate(async()=>{
     const start=performance.now();
     window.counts={shadows:0,scene:0,previews:0,draws:0};
     await new Promise(resolve=>setTimeout(resolve,4000));
     const time=(performance.now()-start)/1000;
     const stats=Object.fromEntries(Object.entries(window.counts).map(([k,n])=>[k,Math.round(n/time*10)/10]));
     window.counts=null;
     return stats;
   });
   console.log(name,'paused, per second',stats);
   return {layout,image:'data:image/png;base64,'+image.toString('base64'),stats};
 }
 const before=await measure(sourceUrl,'before');
 // Exercise an upgrade using a disposable browser context. This never reads the operator's profile.
 const detail=()=>page.locator('[data-act="detail"]').first().click();
 const photos=()=>page.locator('#dialog .shot img').evaluateAll(els=>els.map(el=>el.src));
 const note='Version 1.0 training record test';
 await detail();
 const oldPhotos=await photos();
 assert.equal(oldPhotos.length,3);
 await page.locator('[data-act="care"]').first().click();
 await page.locator('#careform [name=note]').fill(note);
 await page.locator('#careform button').click();
 await page.getByText(note).first().waitFor();
 const durable=()=>page.evaluate(expected=>new Promise((resolve,reject)=>{
    const request=indexedDB.open('kenza.training.v1',1);
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result;
      const read=db.transaction('records').objectStore('records').getAll();
      read.onerror=()=>reject(read.error);
      read.onsuccess=()=>{
        resolve(read.result.some(r=>r.care.some(e=>e.note===expected)));
        db.close();
      };
    };
 }),note);
 assert.ok(await durable(),'Original version did not persist the fixture');
 await page.goto('about:blank');
 fs.copyFileSync(require('node:url').fileURLToPath(url),copy);
 const after=await measure(sourceUrl,'updated');
 assert.ok(await durable(),'Stored observation missing after in-place upgrade');
 await detail();
 await page.getByText(note).first().waitFor({timeout:4000});
 assert.ok(JSON.stringify(await photos())===JSON.stringify(oldPhotos),'Original photo set changed');
 console.log('Original training record and three photographs carried over');
 assert.deepEqual(after.layout,before.layout);
 const diff=await page.evaluate(async sources=>{
    const [a,b]=await Promise.all(sources.map(async src=>{
      const img=new Image();img.src=src;await img.decode();
      const canvas=document.createElement('canvas');
      canvas.width=img.width;canvas.height=img.height;
      const ctx=canvas.getContext('2d');
      ctx.drawImage(img,0,0);
      return ctx.getImageData(0,0,img.width,img.height).data;
    }));
    let changed=0,total=0;
    for(let i=0;i<a.length;i+=4){
      const sum=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);
      total+=sum;if(sum>60)changed++;
    }
    return {changedPercent:changed*400/a.length,meanChannelError:total*4/(3*a.length)};
 },[before.image,after.image]);
 console.log('Identical opening text and control bounds. Screen difference (RGB tolerance 20)',diff);
 assert.ok(diff.changedPercent<2&&diff.meanChannelError<2,'Review changed scene');
};
