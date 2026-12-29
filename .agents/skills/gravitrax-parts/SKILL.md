---
name: gravitrax-parts
description: Measure community GraviTrax STLs, design compatible marble-run parts in MarbleRunSim, regenerate private prototypes, and check connector clearance, print evidence and licensing before catalog inclusion.
---

# GraviTrax parts

Run from MarbleRunSim. Use millimetres. Start with the closest physical interface and its source in `frontend/src/lib/community.ts`. Check the creator's photos, notes and file revision. Record which printer, material and orientation were actually tested. Never infer fit from render images, downloads or a successful mesh check.

## Reference profiles

- [Haukap 4713879](https://archive.org/details/thingiverse-4713879) reports original-piece fit on a CR-6 SE, printed top down at 0.2 mm layers and 50 mm/s. The standard file in `frontend/static/prints/4713879` has a 9.8 mm shoulder, 12.6 mm overall height and 2.8 mm tabs. Opposing outer tab faces span 29.50 mm. Socket flats near Z 1 and 2.8 span about 29.80 mm. This gives 0.30 mm **total** nominal clearance, 0.15 mm per side. The wider-top variant is different. Match the section through the straight walls, excluding fillets. For a regular hexagon pass half the flat-to-flat width to hex(). Test continuous plugs separately from flexible tabs.
- [Figo 4412568](https://archive.org/details/thingiverse-4412568) shows physical open-frame supports. Their STLs measure 32.7, 52.7 and 102.7 mm overall, with 2.7 mm projections and a nominal 10 mm rise per unit. Keep that pitch for tall supports. Do not compound a short single spacer's shoulder or scale the entire STL along Z. Vary only the body between end interfaces.
- [Schuster 4134467](https://archive.org/details/thingiverse-4134467) reports a different Ender 3 result with 29.78/29.80 mm connectors at 0.1 mm layers and 30% infill. Do not transfer this tight fit to a different print process.
- No qualified profile yet for half heights, board locks, insert seats, groove paths or rail clips. Measure a matching printed reference before claiming compatibility. Scene coordinates are for rendering.

## Generate and check

1. Preserve the source file and license. In `frontend/src/lib/print-model.ts` change only the mating sections supported by measurements. Register new prototype types in `print-parts.ts`. Add section measurements to `print.spec.ts`. Check the narrowest bore, support plane, lead-in, recess depth and interference along insertion. Use the mating part as the gauge.
2. Run `cd frontend && EXPORT_PROTOTYPES=1 npm run test:unit -- --run print.spec.ts`. This regenerates private binary STLs in `.local/prototypes` at the repo root. Inspect slicer cross sections and wall paths. Closed oriented triangles and positive volume alone cannot establish fit.
3. Print one sample. Fit to official parts above and below, rotate through all six orientations, remove repeatedly and inspect for damage. Compare five assembled rises against originals. Check ball travel, rail engagement and clearance under load where applicable. Record material, nozzle, layer, printer, measured deviations and test result with the revision. Change one clearance at a time.
4. Keep generated work private. Catalog entries require evidence of a real print, a matching functional part and redistribution terms covering the file and upstream remixes. Preserve attribution and license in course ZIPs. Run the catalog and print browser checks after changes.

## Curved Bernoulli test rails

Run `python3 .agents/skills/gravitrax-parts/scripts/bernoulli.py` from MarbleRunSim with NumPy, SciPy and trimesh 4.12.2. The script builds both small rails and a credited ZIP in `.local/prototypes`. It checks the source dimensions, exported solids and clearance for a 13 mm sphere. See [the fit procedure](scripts/fit-test.txt).

The [Reiff 73 mm rail](https://archive.org/details/thingiverse-4861645) has creator print photos. At 60 mm pitch the nominal insertion is 6.5 mm per end. Keep the first 11 mm rigid, including the shoulders. No extra clearance was applied. Printer and material are unknown. The 30 mm drop and handedness come from the two demo layouts in `data/piece_demos.json`. Until physical trials confirm them, keep these derived models out of the community catalog.

## Volcano V1

Run these commands at repo root in a Python environment with NumPy, trimesh 4, manifold3d 4, ReportLab and Pillow.

```sh
python3 -B .agents/skills/gravitrax-parts/scripts/volcano.py
python3 -B .agents/skills/gravitrax-parts/scripts/volcano_guide.py
```

The first command regenerates five solids in `.local/prototypes/Volcano-v1` and checks the latch, lift, stops, marble paths and four rail seats against Reiff 4861645. Run the second only after the checks pass. It renders the same geometry and packs the guide, preview and STLs. Keep drawing dimensions, printed grip and spring notes in sync with geometry changes.

The [original mechanism](https://www.coogelbahn.de/kugelbahnen/gravitrax/gravitrax-vulkan/) uses a push-down spring centre and impact trigger. V1 is an independent manual-reset design. The extra 20 mm of base height provides spring space. The spring specification and latch friction still need physical testing. Test unloaded travel first and record trigger force and feed drop with one and three marbles before changing spring rate. Do not assume a digital clearance check predicts release speed.
