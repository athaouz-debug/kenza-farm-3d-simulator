# Kenza Farm · Smart Livestock Processing Center

## Open the simulator

Double-click **Kenza Farm.html** in a modern desktop browser with WebGL 2 enabled. The complete app, textures, typeface and Three.js renderer are embedded. It runs directly from disk, even without internet access. No installation, web server, account or Kenza Farm website is required.

**Keeping existing records** · Open the updated HTML at the same file path in the same browser profile you used previously. If you previously worked from a different extracted folder, back up its HTML first, then replace the HTML in that folder with the updated file and keep its filename. The ZIP carries the app and source code. Your personal training records remain in your browser.

The first view is a paused cattle example at **step 6 of 12**, with a supervised restraint already in place and a stable reading. Choose **Restart** (the circular arrow) to begin at the holding pen. **Play** continues the current run.

## Try a complete run

1. Choose Cattle, Sheep or Goats. Lane A handles cattle. Lane B handles one of the two smaller species at a time. Switching between sheep and goats pauses the previous Lane B run. The two lanes can progress independently.
2. Select the circular arrow, then Play. Choose 1× to change the speed. The triangular step button advances one stage at a time. Select the step name to inspect the sequence.
3. An existing tag opens the animal's profile in the monitor. A first-time goat opens a registration form. To try a new tag for any species, open Animal records and choose **Process a new tag**.
4. At step 5, select **Approve restraint**, review the simulated sensor state, check the worker confirmation and approve. The system waits until the simulated scale stabilizes. It associates each accepted frame with the animal, tag, timestamp, view and recorded weight.
5. Click a camera preview to capture or retake a photo. **Test blur** deliberately degrades a frame to exercise the image quality check. A rejected frame must be retaken. The previews use a cutaway to remove the nearest obstructing rails and worker. They do not establish physical camera sightlines.
6. Use **Veterinary care** before step 9 to choose procedures. During a run, click the current lane label to zoom into its chute. Use Equipment to inspect the worker. Add a treatment, dose, vaccination date, observations or follow-up to the record. The simulated care sequence adds a training entry. No clinical recommendations are provided.
7. Choose Paddock or Isolation in Gate controls or in the release dialog. Approve release after reviewing the worker and route confirmation. Watch the exit and reset. **Next animal** queues a new tag.
8. Select an ID under Animal records to review the latest images, photo archive, weights, changes and care history. Choose **Process this animal** to queue its tag for another scan.

### Controls

| Control | What it does |
| --- | --- |
| Mouse drag, wheel, right drag | Orbit, zoom and pan |
| Cube, map and person icons | Overview, bird’s-eye view and eye-level walkthrough |
| W A S D or arrows | Walk in first-person mode. Drag to look around |
| Layers | Protective canopy, equipment and lane labels, camera coverage and conceptual dimensions |
| Equipment or clicking a 3D component | Focus the view and open inspection details |
| Home | Return to the overview |
| Space | Play or pause |
| Right arrow in orbit view | Advance one stage |
| Automatic or Manual | Switch processing modes. Manual pauses after each stage and requires intake, sweep, inlet and capture commands |
| Red octagon or ! | Freeze both simulated lanes. Reset starts both from arrival and clears approvals |
| Scale sliders | Tare or apply a simulated calibration mass with an empty platform |
| Gate controls | Set the destination and, at arrival, adjust passage clearance |

Dialogs pause progression. The free camera is for inspection. Walkthrough boundaries approximate the circulation areas and do not certify worker clearances. Camera previews refresh at a lower frequency than the main scene.

## Data and interpretation

All examples, IDs, weights, staff, measurements, medical histories and images are fictional. Dates use Côte d’Ivoire time (UTC). The cattle and sheep start with sample records. The initial snapshot is a demonstration, and the program returns to it when reopened.

Animal data and accepted JPEG captures persist in the browser's IndexedDB storage when supported. Use the same file location and browser profile. Private browsing, moving the file or clearing browser data may make saved records unavailable. The Hardware status dialog indicates when storage is limited to memory. Playback position and temporary gate states are not saved.

Stable readings are recorded automatically. The latest reading on a given UTC day replaces the earlier reading for that day. The change in kilograms is divided by elapsed days to calculate daily gain. The 30-day estimate multiplies that rate by 30. A rate needs measurements at least a day apart. The focus check uses central-crop Laplacian variance, with a threshold tuned for these rendered frames.

## Planning limits

The attached illustration guided the arrangement. The model uses a **conceptual 28.6 × 16.7 m slab** to accommodate the modeled pens, working aisles and sorting bays. The canopy covers both stations and the central workstation. It starts hidden for visibility. The separate green shelter at the pasture edge stays visible.

**All dimensions and movements require professional verification.** This is an animated planning model. It does not validate structural design, footing, drainage capacity, electrical systems, camera positions, equipment fit, animal behavior, clinical technique, emergency egress, throughput or safety interlocks. Have qualified local engineers, equipment suppliers, a veterinarian and experienced livestock handlers review the design for the actual site, species and breeds in Côte d’Ivoire before construction.

The paths are scripted. Gates, worker actions, RFID reads, scale readings, position checks, emergency stops and photographs are simulations. There is no live connection to machinery or any farm management system. The software cannot physically restrain or release an animal.

## Gate operation · 1.2

Restart from arrival to see the complete sequence. Choose **Equipment** to inspect the entrance, ratchet sweep, anti-backup gate, guarded control position and sorting fork. **Gate controls** shows each leaf position and the engaged ratchet count. Use the existing **Isolation** option to send an animal to the quarantine bay.

Each lane has its own operator station outside the race. The entrance lifts first, the animal walks into the pen and the entrance closes. A twelve-step sweep follows with space behind the animal. The alley gate lifts ahead of the animal and latches behind it. After worker approval the sorting fork sets before the chute opens. Only the selected destination opens. Its gate closes behind the animal before the pawl lifts to reset the sweep.

The three species follow scripted paths. Interlocks check the next movement against gate travel and modeled body clearances. They pause a blocked run. These checks cover the simulation geometry and do not certify physical equipment or movements of free-roaming animals.

## Modular edition

The livestock processing center remains the only facility. Its controls, models, records and offline startup are unchanged. The shared 3D environment now supports adjustable land, module placement, model reuse, equipment animation and data transfers between future facilities. Land and module settings are editable in the source. The default landscape is illustrative and has no surveyed dimensions.

See the [expansion guide](ARCHITECTURE.md) for configuration, design decisions, adding a module, sensor interfaces and performance checks. In the distribution ZIP, editable files are in **Source**. The built HTML is ready to open.

To rebuild, run `npm install` and `npm run build` from the source directory. Installation needs the pinned packages. The build embeds the resources in a single HTML file and blocks network connections. Run `npm test` for the automated tests. Browser checks use Playwright with installed Chrome.

## Acknowledgements

The layout follows the supplied Kenza Farm illustration. The tree mark and livestock silhouettes are custom interpretations. The procedural animal meshes approximate the named breeds. The general layout also draws on Temple Grandin's [handling facility layouts](https://www.grandin.com/behaviour/facility/hand.facility.html) and [discussion of curved approaches](https://www.grandin.com/references/design.construction.facilities.handling.cattle.html).

The CC0 surfaces are [Leafy Grass](https://polyhaven.com/a/leafy_grass) by Charlotte Baglioni and [Concrete Floor](https://polyhaven.com/a/concrete_floor) by eye-candy.xyz, both via Poly Haven. Third-party licenses for Three.js, Inter and Lucide are included in the assets directory.
