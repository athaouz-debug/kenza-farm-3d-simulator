import {species} from '../processing.js';

// A handoff carries a record identity, never a Three.js object, image or actuator command.
// An incoming tag can queue a new run only when the corresponding lane is clear.
export function processingLinks(ctx, runs, records){
  for(const [lane,sign] of [['A',-1],['B',1]]){
    ctx.port(lane+'.intake',{
      kind:'livestock', direction:'in', at:[15.55,0,sign*4],
      receive(animal){
        const {tag,species:kind}=animal??{};
        if(typeof tag!=='string')return false;
        const i=species.indexOf(kind), record=records.get(tag);
        if(!record||record.species!==i||i<0||(lane==='A')!==(i===0))return false;
        if(runs.some(r=>(r.i===0)===(i===0) && (r.stopped||r.playing||(!r.done&&(r.step!==0||r.elapsed!==0||r.incoming)))))return false;
        const run=runs[i];
        run.reset();
        run.tagNumber=tag;
        run.load=record.weights.at(-1)?.kg??run.load;
        run.incoming=true;
        ctx.emit('animal.queued',{lane,species:kind,tag});
        return true;
      }
    });
    for(const route of ['paddock','isolation']){
      const z=sign*(3.25+(route==='paddock'?1.58:-1.58));
      ctx.port(lane+'.'+route,{kind:'livestock',direction:'out',at:[-11,0,z]});
    }
  }
  return (run,topic,detail={})=>{
    const lane=run.i===0?'A':'B';
    const data=Object.freeze({lane,species:species[run.i],id:run.record?.id,tag:run.tag,...detail});
    ctx.emit(topic,data);
    if(topic==='animal.sorted'){
      const outlet=lane+'.'+data.route.toLowerCase();
      const accepted=ctx.send(outlet,data);
      ctx.emit('animal.handoff',Object.freeze({...data,outlet,accepted}));
    }
  };
}
