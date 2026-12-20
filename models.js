import {createAnimal} from './animals.js';
import {createWorker,createVet} from './vet.js';
import {createStation} from './station.js';
import {species} from './processing.js';

// The same factories are available to every site, in metre-scale local space.
// Each animal gets its own skeleton and each station gets its own camera rig.
export function registerModels(models){
  for(const kind of species){
    models.register('animal.'+kind,({variant=0})=>createAnimal(kind,variant));
    models.register('station.'+kind,()=>createStation(kind));
  }
  models.register('staff.worker',({variant=0})=>createWorker(variant));
  models.register('equipment.workstation',()=>createVet());
}
