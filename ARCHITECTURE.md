# Kenza Farm · Expansion guide

**Version 1.2** keeps the processing center as the only installed facility. Open the supplied HTML as usual. This guide covers changes to the editable JavaScript. In the ZIP the source files are under `Source/`.

## Architecture review

The first version already separated animal meshes, machinery, staff and processing decisions. Its world controller also built every lane, owned each animal and camera, and knew the fixed walking limits. The dashboard created device sets, advanced individual runs and placed labels with absolute coordinates. Adding a second site would have spread its placement and timing across those files.

The new shared runtime owns placement, navigation, time, resource lifetime and connections. The processing center owns its layout, camera rigs, lane animations, inspection targets and walking restrictions. The existing dashboard remains specific to the center. The animal record database, artwork, interface styling, articulated models and 12-stage process carry forward.

| Change | Start here |
| --- | --- |
| Land size, facility placement, optional factories, connections and graphics limits | `farm.config.js` |
| App assembly, existing module and future modules | `bootstrap.js` |
| Scene, camera, first-person walking and shared WebGL renderer | `world.js`, `landscape.js`, `terrain.js` |
| Mount, unmount, positions, events, links, picking and collision queries | `core/farm.js` |
| Playback, model factories and graphics timing | `core/simulation.js`, `core/catalog.js`, `models.js`, `core/render-budget.js` |
| Processing facility, gate paths, sensors and transfer points | `modules/processing-center.js`, `modules/processing-links.js`, `lanes.js`, `hardware.js` |
| Workflow, supervised decisions, record history and storage | `processing.js` |
| Operator interface and one animation loop | `app.js`, `ui.js`, `ui.css`, `shell.html` |

## Set the land and locate a facility

One Three.js unit represents one conceptual metre. X and Z are horizontal. Y is elevation. The parcel is centered at the world origin. The default 440 × 440 m preserves the original scenery. Actual parcel measurements, elevations, orientation and site coordinates still need verification.

- Change `land.width` and `land.depth` in `farm.config.js` and rebuild for persistent defaults. At runtime, code holding the farm instance can call `farm.resize({width: 800, depth: 1200, flat: true})`. This leaves the module origins and animal records in place. Runtime layout changes last only for that session.
- `center` sets `x`, `y`, `z` and `yaw` in degrees around +Y. A positive 90° turn maps local +X to world −Z. For a new level plan, use `land.flat: true` and `center.backdrop: false`. The latter omits the decorative trees, pasture fences and edge shelter so future neighboring sites can occupy that space. The station canopy remains available.
- The original hills are decorative and can intersect a relocated building. Level turf sits 0.16 m below the slab surface. A facility sets its own foundation height. `ctx.heightAt(x,z)` samples terrain at world coordinates. `farm.floorAt(x,z)` also includes module floors and walk exclusions. A blocked or out-of-bounds point returns `null`.
- Declare a centered footprint as `[width, depth]`. Rotation is included in the parcel bounds check. The processing reservation is 34 × 24 m with the shelter or 34 × 18 m without it. Those are placement allowances. Decorative planting and fence lines can extend beyond them. The modeled slab remains 28.6 × 16.7 m. There is no automatic conflict check between sites. All dimensions are conceptual and require professional verification.

## Add a module

Write a synchronous factory under `modules/`. Import it into `farm.config.js` and add its specification to `modules`. Add any `links` after choosing unique IDs. Bootstrap mounts all modules into one scene before connecting them. `farm.mount(spec)` and `farm.unmount(id)` also work at runtime. Keep the `processing` module installed while using the current dashboard.

The following small diagnostic illustrates the contract. It is excluded from the application. A complete offline test with a movable second object lives in `tests/module-scene.js`.

```js
function createProbe(ctx) {
  const model = ctx.models.create('animal.goat', {variant: 2})
  ctx.root.add(model.root)
  ctx.selectable(model.root, () => ctx.focus([0, 0.5, 0], [2, 1, 3]))
  let time = 0
  return {
    present(dt) {
      time += dt
      model.animate(time, 0, true)
    }
  }
}

const probe = {
  id: 'probe', create: createProbe,
  at: {x: 65, z: 4, yaw: 90}, footprint: [3, 3], drawDistance: 150
}
```

- Attach geometry to `ctx.root` using local metre coordinates. `ctx.world([x,y,z])` resolves a world position. `ctx.focus(localAim, localOffset, name)` reuses the shared camera. `ctx.selectable(group, fn)` includes descendant meshes. Invisible objects are ignored.
- Return optional `blocked(x,z)` and `floorAt(x,z)` functions in local coordinates for the shared walker. Return `undefined` outside a local floor. The host adds the module elevation. Blocking takes precedence over any floor.
- Use `update(seconds, farmTime)` for shared simulation work while at least one track runs. It continues outside the view. Use `present(seconds)` for visible poses, lighting and idle motion only. It can run while playback is paused. Emergency stop supplies zero presentation time. Call `ctx.invalidate()` after changing static shadows or visibility.
- The catalog supplies `animal.cattle`, `animal.sheep`, `animal.goat`, the corresponding `station.*` rigs, `staff.worker` and `equipment.workstation`. Each factory returns a detached `root` with its own motion state. Animal animation accepts time, walking intensity, ear-tag visibility and optional travel distance. Station `update` accepts gate positions, restraint, weight, width and camera state. See `modules/processing-center.js` for the exact calls. New model factories go in `farmConfig.models`. Adding a model alone does not change the processing center's supported species.
- Register outside resources such as render targets and listeners with `ctx.cleanup(fn)`. On unmount the host calls optional `dispose()`, runs cleanups in reverse order and releases subscriptions, device sessions, tracks, connections and pick targets. Geometry, materials and textures still used by mounted scene objects are retained.

## Coordinate activity and handoffs

Register an operation with `ctx.track(name, track)`. The returned ID is scoped to the module, for example `processing:cattle`. Implement `play(oneStep)`, `tick(seconds)`, `halt()` and `reset()` with mutable `playing` and `speed`. The operation applies its speed once, owns its step boundaries and checks its own approvals. A halted track must remain inactive until reset.

The existing controls call `farm.simulation.play(id)`, `play(id, true)`, `pause(id)`, `rate(id, multiplier)` and `restart(id)`. The shared controls also support `pauseAll()`, `stop()` and `reset()`. Farm time counts unscaled active seconds. Dialogs and hidden tabs suspend workflow progression. Each increment is capped at 0.15 seconds. Cattle and small stock may run together. Selecting another small-stock species pauses the previous one.

Use `ctx.on(topic, listener)` and `ctx.emit(topic, data)` for notifications. Listeners receive `{topic, source, time, data}`. The source is the module ID and time is farm time. Stored photos and measurements retain their own timestamps. Use a connection for a directed transfer.

| Livestock ports | Direction and contract |
| --- | --- |
| `processing:A.intake`, `processing:B.intake` | Receive `{tag, species}`. Lane A takes `cattle` and Lane B takes `sheep` or `goat`. A transfer needs a matching registered profile and an available lane. It queues a paused run. |
| `processing:A.paddock`, `processing:B.paddock` | Send the animal identity, lane, species, route and kg after supervised release and sorting to the paddock. |
| `processing:A.isolation`, `processing:B.isolation` | Send the same fields after sorting to isolation. |

Declare `ctx.port('in', {kind: 'livestock', direction: 'in', at: [0,0,0], receive})` on the receiving side. For a sending port use `direction: 'out'`. `farm.port(id).position` exposes the transformed position. A link such as `['processing:A.paddock', 'probe:in']` requires a matching destination module and kind. Each outlet has at most one destination. `ctx.send(name, data)` is synchronous and returns false when disconnected, stopped or refused. Return false explicitly to decline a transfer. A connection passes data only. Physical paths, capacity reservations, retries and route animations belong to future modules.

The center emits `animal.queued`, `rfid.scanned`, `weight.recorded`, `photo.saved`, `animal.sorted` and `animal.handoff`. The handoff result includes `outlet` and `accepted`. An unconnected demonstration can still finish its existing local sorting animation. A receiving module should record arrival only upon acceptance. No connection can approve restraint or release.

## Gate motion

`gate-motion.js` samples the lane trajectory, ratchet, latches, diverter and leaves from the same stage and fraction. `permitsMove` checks the proposed frame before `Run.tick` commits the clock. `lanes.js` applies the transforms and `modules/processing-center.js` coordinates the station, operators, and animal gait. Gate state is local to the selected run, so switching species restores its current pose.

Run `node --test tests/gates.test.js` after editing paths or clearances. The tests sample each stage at 501 positions on both routes, using a chain of circles to approximate the head, torso and tail. They also check waiting stock, reversed travel, incomplete openings and route changes. These are scripted kinematic checks. They do not simulate contact forces or physical sensor feedback.

## Device and graphics boundaries

Only simulated inputs are enabled. `ctx.device(name, settings)` opens a scoped session. `farmConfig.providers` accepts named training factories and `stationProviders` maps species names to them. A factory receives `{id, small, render, provider}`. Supply `position.read`, `rfid.read`, `scale.sample/reset/tare/calibrate` and `cameras.capture` as defined in `hardware.js`. A missing tag or frame holds the workflow for a retry. The training boundary validates source labels and readings and rejects live inputs. The offline file blocks network connections. There are no actuator commands.

A real deployment would require a separately commissioned transport, authenticated device identity, timestamps and freshness checks, disconnect handling, separate storage, visibly distinct live status and independent equipment safeguards. Keep real machinery and the training database isolated.

One renderer serves all modules and camera captures. Existing repeated fencing and scenery use instancing. Use `drawDistance` for optional distant detail and keep essential process state in the scheduler. Land uses a single indexed mesh with at most 127 × 127 vertices, adding coarser outer strips as the parcel grows. The renderer caps pixel ratio at 1.65 and the main canvas at three million pixels. It reuses shadow maps, slows idle frames, skips hidden previews and renders just the selected preview in the camera dialog. Change the budgets in `farm.config.js`. Frame settings are ceilings and actual performance depends on the device and scene.

## Verification

Install the pinned dependencies and run `npm run build` and `npm test` in the source directory. The build produces `Kenza Farm.html` there. The delivered HTML runs without dependencies or a server. Keep the same browser profile and file location to continue using the existing `kenza.training.v1` IndexedDB records.

The optional browser tests need Playwright and installed Chrome. Each uses a temporary profile with networking disabled.

| Command | Coverage |
| --- | --- |
| `node tests/browser.cjs flow` | Three species, registration, approvals, captures, routing, care records, emergency stop, calibration and reload |
| `node tests/browser.cjs manual` | Twelve manual stages, first-person view, layers, labels and several display sizes |
| `node tests/browser.cjs views` and `node tests/browser.cjs inspect` | Roof, plan, photos, component focus and reprocessing |
| `node tests/browser.cjs modules` | Relocated center, changed land, model reuse, independent lanes, sensor provider, port transfer and teardown |
| `node tests/browser.cjs compare "/path/to/original/Kenza Farm.html"` | In-place upgrade of a temporary copy, care note and photo retention, opening layout, image comparison and paused WebGL workload |

## Automatic backups on the configured Mac

Kenza Farm Sync checks the original project directory once a minute while logged in and awake. It groups saves after 15 seconds of inactivity on changed files. It commits on main and pushes to the private athaouz-debug/kenza-farm-3d-simulator repository. It retries when offline and never force-pushes. If the remote branch changes independently, reconcile the histories before resuming. The helper waits during staging, merges and work on other branches.

Tracked project files and common new source, documentation and asset formats in the root, assets, modules, core and tests are eligible. Add other intended files with a manual Git commit. Keep credentials, private records and unrelated files outside this directory. Browser records, local archives and dependencies are excluded. Run the build after source changes to update the standalone HTML.

The per-user helper and its status.txt are in ~/Library/Application Support/KenzaFarmSync/. A file named paused in that folder pauses automatic backups until removed. The local helper, launch agent and repository-specific key stay on the Mac. Cloning this project does not install them.
