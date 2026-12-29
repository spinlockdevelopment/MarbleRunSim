# MarbleRunSim

Based on [Murmelbahn by Lars Francke](https://github.com/lfrancke/murmelbahn), licensed under Apache 2.0.

## Local development

Install Node.js 22 or newer, Rust 1.95 or newer, Python 3 and PostgreSQL with its command-line tools on your PATH. From the repository root run `./run-local.sh`. The first launch installs frontend packages, compiles the backend and creates a private PostgreSQL cluster in `.local/db`. The course cache starts empty. Looking up a shared code downloads that course from Ravensburger.

Open [MarbleRunSim](http://127.0.0.1:5173) or [generate a track](http://127.0.0.1:5173/generate). The API listens on loopback port 18080. Ctrl+C stops the development servers. Stop the local database separately with `pg_ctl -D "$PWD/.local/db" stop`.

## Collection and courses

The simulator starts with Starter XXL track H. Choose a manual track or open a saved course by code. The homepage remembers the last saved course you viewed in this browser.

In [My Collection](http://127.0.0.1:5173/build), add sets and loose pieces. Use **All pieces** to subtract lost pieces or restore them later. The browser saves changes locally. **Share & back up** exports the collection or moves a copy to another device.

[Courses](http://127.0.0.1:5173/courses) searches the local course cache. **Can build** shows courses with no shortages. **Missing 1–20** shows courses short by up to twenty pieces. **Missing pieces** includes every shortage. Both start with the fewest missing pieces and use the selected sort to break ties. Expand the count on a course to see quantities by piece.

### Adding pieces

Open [Pieces](http://127.0.0.1:5173/pieces) and choose **Add**. Set the quantity to preview courses that would become buildable. Select **Add to collection** to save. The preview checks saved courses in this installation and skips courses you could already build.

Use **New custom piece** for a rigid tower, a one-for-one replacement, or a standalone design. Choose **None · collection only** for a design without a matching official piece. Give the design a short name using letters A–Z, numbers and spaces. Enter the tower height in full stackers. An eight-unit tower fits one unlit column of at least eight full stackers. Loose stackers can go above it. Two four-unit columns cannot share that tower. The check allows one rigid base per column and assumes the connectors and footprint fit. Course previews and instructions still show the original pieces. The generator uses official inventory only.

### Printing missing pieces

Download an STL from **Pieces** or attach your own binary or ASCII STL (up to 16 MiB). Attached files stay in this browser and are excluded from collection backups. Keep the original files.

Open **Print pack** from a course shortage. The ZIP includes one STL per available design, quantities in filenames and `quantities.csv`, the course requirements in `course.json`, and a checklist for hardware and unavailable designs. Set copy counts in your slicer. The combined STL limit is 128 MiB. Downloading leaves the collection unchanged.

With substitutions enabled, the planner uses available replacement files and the tallest attached tower that fits each unused support and outstanding shortage. If no attached tower fits, it chooses the tallest matching community tower. Loose stackers fill the remaining height. Disable substitutions to print the remaining standard pieces. Owned replacements still count.

Select **Community STLs only** to see parts with downloadable community designs. The catalog includes a dual-turn curve, 73, 133 and 193 mm straight rails, a cannon housing, a flex bridge, full and half spacers, an optional magnetic six-ball starter, 2-, 3-, 5- and 10-unit towers, a balcony and a finish rail. Creator photos or reports document physical prints. Check the notes for evidence and revision limits. Test fit a sample on your printer. The 8-unit design is link-only until a print is confirmed.

The flex bridge kit includes a base, ring, three links and one end hook per bridge. Check deployment and support clearance before printing multiples. The catalog downloads the kit as a ZIP. Course packs multiply each component by the number of bridges missing.

For personal use, select **Include noncommercial models** in the course pack to include the 5 mm spacer. Its original file has two tiny seams along the tab edges. Check your slicer preview. With substitutions enabled, you can also select the magnetic six-ball starter in place of a Spinner. This kit includes the matching six-exit base and the creator’s demonstrated 8×3 mm magnet version. It releases six balls simultaneously. Check that timing works for your course. Keep loose magnets away from children.

The half spacer and both starter designs are noncommercial assets. Preserve their separate licenses. Exclude the `5575872`, `4328999` and `4237515` model directories from any commercial distribution. The course pack options only control ZIP contents.

In **Pieces**, expand **What unlocks the most courses?** to rank shortages for your saved collection. **Unlocks** counts courses missing just that type. **Copies** is the largest quantity needed for any of those courses, assuming you reuse the pieces between builds. **Missing in** includes courses with other shortages. Select a row to preview the courses and available STL. Hardware still counts toward a complete piece.

Keep all seven touching shells of the original curve together and check the slicer preview. The cannon file is a housing only. Keep loose magnets away from children. See [CPSC magnet safety](https://www.cpsc.gov/Safety-Education/Safety-Education-Centers/Magnets).

[Community models and licenses](frontend/static/prints/ATTRIBUTION.txt) apply individually to the unchanged STLs. Course packs include matching credits in `ATTRIBUTION.txt`. Preserve these credits when sharing the models. Attached files remain your responsibility.

Generated prototypes are excluded from the catalog and print packs. The [GraviTrax parts skill](.agents/skills/gravitrax-parts/SKILL.md) describes connector measurements, private regeneration and physical fit checks.

### Importing a local course snapshot

With `./run-local.sh` running, save the [demo index](https://murmelbahn.fly.dev/api/courses/index) as `.local/index` and place the corresponding raw files in `.local/upstream/<code>.course`. Run `cargo run --locked -p murmelbahn-web --example import_courses -- .local/index .local/upstream`. Existing codes are skipped. If a new file fails validation the import rolls back. Restart the local servers to refresh the in-memory index immediately.

## Camera and playback

Open a course or generated suggestion. Drag to pan, right-drag to rotate and scroll over the focused viewer to zoom. Choose Orbit, Overhead, Isometric or Follow marble from Camera. In Follow mode, choose a marble in the list to prioritize it while it is moving. Scrubbing pauses playback. Press play to resume at the selected speed. Route preview follows the computed paths at a scaled constant speed. Compatible courses also offer Rapier 3D.

## Physics and manual tracks

[Manual tracks](http://127.0.0.1:5173/manuals) runs Rapier by default. On Generate, select **Use only basic parts supported by Rapier 3D**, generate a layout, then enable Rapier in the viewer. The generator still searches using the Rust route model. Its verdict can differ from a physical run. The temporary parts filter leaves the saved inventory alone.

The reconstructed layouts are in `frontend/src/lib/scene/manuals.ts`. A uses IMG_1381–1382 and B uses IMG_1383–1384. The first has three rail lengths and 11 full stackers. The second has six short rails, two medium rails, 19 full stackers and one half stacker. B launches both marbles together. [Track H](http://127.0.0.1:5173/manuals?track=H) uses IMG_1385–1388. The six steps are reconstructed in `frontend/src/lib/scene/manual-h.ts` with 30 tiles, 15 rails, 39 full and 8 half stackers, four base plates and two overlapping raised plates. The top funnel feeds a catch on the middle level, and a second drop feeds the bottom catch. The switch settings are inferred. At 0.32 m/s **Drop first** and **Finish first** give three finishes. Changing only the lower setting to **Cannon first** sends the returning ball to the spent cannon.

The switch and three-way junction select collision channels by entry side and arrival order. One marble can occupy a gate at a time. The drop centers the ball at the opening. Gravity carries it to the catch, which redirects 65% of its vertical speed. The cannon applies a short-range attraction, retains the incoming ball and spacer, and releases the other steel ball once. Its estimated exit speed combines a 0.96 m/s magnetic contribution and 35% of incident kinetic energy. The replay follows the ejected ball as the continuation of the same run. Event buttons seek to these transfers.

The browser worker runs a shared Rapier world at 480 Hz and records positions at 120 Hz. Each marble starts rolling along its launch port. The other route steps do not steer it. The model uses gravity of 9.81 m/s², a 20 mm scene unit, a 16 g sphere, paired capsule rails, swept groove meshes and a flat crossing. Reaching the collection region ends a run. Missing the track below base level counts as a fall. Speeds below 0.025 m/s for 0.65 seconds count as a stall. Simulation stops after 15 seconds.

Scale, friction, damping, release speeds and channel profiles are estimates. Support columns and raised plate ribs have simplified colliders. Baseplates and the inside of the finish basin are cosmetic. Switches and the cannon are event-driven approximations. A physical comparison needs timed runs and measured dimensions. Change **Launch speed** to rerun the physics. Playback speed only changes the replay.

From `frontend`, run `npm run test:unit -- --run physics.spec.ts manual-h.spec.ts` for the physics regression tests. With the dev server running, use `node e2e/collection.mjs` and `node e2e/physics.mjs` for the Chrome tests. Set CHROME_PATH if Chrome is installed outside the standard macOS location.

## Upstream reference

**NOTE**: This app is in no way affiliated with Ravensburger, it is not an official app.
Please do not contact Ravensburger if you have issues. Open an issue or discussion in this repository instead.

This app can be used to download Gravitrax courses and see information about them, if you know the codes used in the app.
It is a web application, currently deployed at: https://murmelbahn.fly.dev

Some URLs that are supported:

- Dump: https://murmelbahn.fly.dev/api/course/GDZJZA3J3T/dump
- Bill of Material (BOM): https://murmelbahn.fly.dev/api/course/GDZJZA3J3T/bom
  - This one takes a query parameter called`format` with values of `csv`, `rust` or `json` (the default)
  - `csv` output is compatible with the GraviSheet
- Raw data: https://murmelbahn.fly.dev/api/course/GDZJZA3J3T/raw
  - This is the data as it comes from the Ravensburger API (only base64 decoded)
                   
## Course format

I used the [ImHex](https://github.com/WerWolv/ImHex) editor to reverse engineer the data format.
I did include the schema so you can look at files yourself if you like.
It can be found in the file `imhex-schema.txt` in this repository.
Ravensburger changed the file format multiple times.
This app can only process the latest three formats (anything after 2020, the introduction of "Pro").
Earlier versions could - in theory - be supported but I didn't find many tracks with those formats out there with the exception of courses between 2019 and 2020, I might add support for this later.

## Building & Running
  
Environment Variables:
```
DATABASE_URL=postgres://<user>:<password>:15432/murmelbahn;RUST_LOG=murmelbahn_web=debug,murmelbahn_lib=debug,warn;SETS_DIRECTORY=data/sets
```

```
flyctl proxy 15432:5433 -a murmelbahn-db -s
cd frontend
npm run build
cd ..
cargo run --package murmelbahn-web --bin murmelbahn-web
```

Deploy: `flyctl deploy`

## Acknowledgements

- Thank you very much [Chris Fuchser](https://www.youtube.com/channel/UCk8bK1u_oH2LIGb_PLP7E9g) for all your help in understanding Gravitrax and testing this program
- [WerWolv](https://github.com/WerWolv/ImHex) for the fantastic ImHex editor. That was a fun week to play around with!
