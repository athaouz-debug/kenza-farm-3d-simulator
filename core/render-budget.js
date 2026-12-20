// Keep a single canvas. Do not multiply the full CSS area by native Retina DPR
// without a ceiling. A stationary view can reuse its last sun depth texture.
export function pixelRatio(settings,w,h,nativeDPR){
  return Math.min(nativeDPR,settings.pixelRatioLimit,Math.sqrt(settings.pixelBudget/(w*h)));
}
export function createBudget(settings){
  let last=-Infinity, lastShadow=-Infinity, lastRevision=-1;
  return {
    frame(time,moving,modal){
      const rate=modal?12:moving?settings.activeFPS:settings.idleFPS;
      if(time-last<1000/rate-.5)return 0;
      const delta=Number.isFinite(last)?Math.min(.15,(time-last)/1000):1/60;
      last=time;
      return delta;
    },
    shadow(time,active,revision,stopped){
      const rate=active?settings.shadowFPS:settings.idleShadowFPS;
      if(lastRevision===revision&&(stopped||time-lastShadow<1000/rate-.5))return false;
      lastRevision=revision;
      lastShadow=time;
      return true;
    },
    resume(){ last=lastShadow=-Infinity }
  };
}
