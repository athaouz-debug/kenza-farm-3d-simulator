// One scheduling point for all independently timed operations. A track owns
// its step semantics (including interlocks) and applies its own rate exactly once.
export class Simulation {
  #tracks = new Map();
  #stopped = false;
  time = 0;
  get stopped(){ return this.#stopped }
  get active(){
    if(this.stopped) return false;
    for(const track of this.#tracks.values()) if(track.playing) return true;
    return false;
  }
  add(id, track){
    if(this.#tracks.has(id)) throw new Error('Duplicate track: '+id);
    for(const key of ['play','tick','halt','reset']){
      if(typeof track[key]!=='function') throw new TypeError('Missing track method '+key);
    }
    if(this.stopped) track.halt();
    this.#tracks.set(id,track);
    return () => { if(this.#tracks.get(id)===track) this.#tracks.delete(id) };
  }
  track(id){
    const track=this.#tracks.get(id);
    if(!track) throw new Error('Unknown track: '+id);
    return track;
  }
  play(id,oneStep=false){ if(!this.stopped) this.track(id).play(oneStep) }
  pause(id){ this.track(id).playing=false }
  pauseAll(){ for(const track of this.#tracks.values()) track.playing=false }
  rate(id,value){
    if(!Number.isFinite(value)||value<=0) throw new RangeError('Invalid playback speed');
    this.track(id).speed=value;
  }
  restart(id,...args){ if(!this.stopped) this.track(id).reset(...args) }
  stop(){
    this.#stopped=true;
    for(const track of this.#tracks.values()) track.halt();
  }
  reset(){
    for(const track of this.#tracks.values()) track.reset();
    this.#stopped=false;
  }
  advance(seconds,blocked=false){
    if(blocked||!this.active||!Number.isFinite(seconds)||seconds<=0) return 0;
    const dt=Math.min(.15,seconds);
    this.time+=dt;
    for(const track of this.#tracks.values()){
      if(this.stopped) break;
      if(track.playing) track.tick(dt);
    }
    return dt;
  }
}
