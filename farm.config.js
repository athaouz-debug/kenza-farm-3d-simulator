// All lengths are conceptual metres. X and Z are the ground plane, Y is up.
// This is the rendering envelope, not a measurement of the Kenza Farm property.
export const farmConfig = {
  land: {width:440, depth:440, flat:false},
  center: {x:0,y:0,z:0,yaw:0,backdrop:true},
  // Optional named factories provided at build time. Only training input is accepted.
  models: {},
  providers: {},
  stationProviders: {},
  rendering: {
    pixelRatioLimit:1.65, pixelBudget:3000000,
    activeFPS:55, idleFPS:20, shadowFPS:24, idleShadowFPS:6
  },
  // Add imported factories here. Each module mounts once into the same scene.
  modules: [],
  // Pairs of compatible output and input IDs, e.g. ['processing:A.paddock', 'destination:in'].
  links: []
};
