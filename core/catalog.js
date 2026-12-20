// Factories return independent animation state. Static geometry and materials
// may be shared. No dependency here on livestock types or specific equipment.
export class ModelCatalog {
  #entries = new Map();
  register(id, factory){
    if(!id||this.#entries.has(id)||typeof factory!=='function') throw new Error('Invalid or duplicate model: '+id);
    this.#entries.set(id,factory);
    return ()=>{if(this.#entries.get(id)===factory)this.#entries.delete(id)};
  }
  create(id,options={}){
    const factory=this.#entries.get(id);
    if(!factory) throw new Error('Unknown model: '+id);
    const model=factory(options);
    if(!model?.root?.isObject3D||model.root.parent) throw new Error(id+' must provide a fresh, detached root');
    return model;
  }
}
