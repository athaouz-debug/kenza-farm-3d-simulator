import {farmConfig} from './farm.config.js';
import {createWorld} from './world.js';
import {registerModels} from './models.js';
import {createProcessingCenter} from './modules/processing-center.js';

// Composition root. The dashboard binds to the existing center while the
// engine, asset catalog, land and scheduler are shared with future modules.
export function startFarm({canvas,onMode,onSelect,db,notify},config=farmConfig){
  const world=createWorld(canvas,onMode,config);
  const {farm,views,readCamera}=world;
  try{
    registerModels(farm.models);
    for(const [name,factory] of Object.entries(config.models??{}))farm.models.register(name,factory);
    for(const [name,factory] of Object.entries(config.providers??{}))farm.devices.register(name,factory);
    const center=farm.mount({
      id:'processing',create:createProcessingCenter,at:config.center,
      footprint:config.center.backdrop===false?[34,18]:[34,24],
      options:{views,readCamera,onSelect,db,notify,backdrop:config.center.backdrop,
        providers:config.stationProviders,pause:id=>farm.simulation.pause(id)}
    });
    for(const spec of config.modules)farm.mount(spec);
    for(const [from,to] of config.links)farm.connect(from,to);
    return {world,center};
  }catch(error){
    world.dispose();
    throw error;
  }
}
