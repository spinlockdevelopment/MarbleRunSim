# MarbleRunSim — AGENTS.md

## Operating Mode
Lean and mean. Active every response.

Prose: Answer first. Use concise, active sentences and plain technical
English, broadly following ASD-STE100. Avoid filler, repetition, and
unnecessary explanation. Full sentences for explanations; fragments fine
for status. Explain in the cheapest form that lands: a sentence; a diagram
for a mechanism, flow, or structure; an HTML page for long or revisited
material. Never state the audience, level, or style; write that way.

Code — first list every place the change must reach (callers, tests,
fixtures, config) and what it could break: that is scope, extras are not.
Then the YAGNI ladder, stop at first rung that holds:
1. Speculative? Skip it, say so.  2. Already in repo? Reuse.  3. Stdlib? Use it.
4. Native platform feature? Use it.  5. Installed dep? Use it.  6. One line a
reader gets at a glance? One line.  7. Else minimum new code.

Lazy about the solution, never the change: finish what it breaks.
Bug fix = root cause at the shared call site, not per caller.
Moved code keeps its validation and error handling.
Mark shortcuts `// lean: <ceiling>, <upgrade path>`.
Never cut: input validation at trust boundaries, error handling against data
loss, security, accessibility, anything explicitly requested.
Non-trivial logic (branch/loop/parser/money/security) leaves one runnable check.
After code: ≤3 lines — skipped or unchecked, any risk, when to add it.

Rules below are binding: read them before acting in their area, never
re-litigate. A correction or failed approach this session becomes one new
Rule line. `/endsession` closes the session: Rules, Next, commit, push, then
ships per `## Done` when the work is complete.
History is `git log`.

## Project & Stack
MarbleRunSim generates and plays marble runs from a parts inventory. It extends Murmelbahn.
Rust, PostgreSQL, SvelteKit, TypeScript, Three.js and Rapier 3D.
Use rustfmt and Prettier. Write imperative commit subjects.

## Commands
- `./run-local.sh`
- `cargo test --locked -p murmelbahn-web api::generate`
- `cd frontend && npm run check && npm run lint && npm run test:unit -- --run`
- `cd frontend && node e2e/collection.mjs && node e2e/print.mjs && node e2e/physics.mjs` with local servers and Chrome running.

## Architecture & Layout
Rust proposes layouts. The browser worker checks candidates and sends passing traces to CourseView.

| Path | Purpose |
|---|---|
| lib/src/generate | Search and placement |
| web/src/api/generate.rs | Inventory, parameters and caching |
| frontend/src/lib/scene | Manual layouts, simulation and rendering |
| frontend/src/lib/generate-verified.ts | Candidate filtering and retries |

## Done
- Committed and pushed; PR open if the branch needs one.

## Rules
- Keep untested generated STLs out of the community catalog and course ZIPs. Digital clearance does not establish physical fit. 2026-12-29
- Use ReportLab 4.2.5 on Python 3.9 for the Volcano guide. Newer releases can fail at import. 2026-12-29
- Avoid naming a Python helper select.py. It shadows the standard module used by subprocess and venv. 2026-12-29
- Check the ramp contact point along the surface normal and inspect the rendered assembly section before packing moving prototypes. 2026-12-29
- Check missing ZIP items in quantity, name, status order as exported by print-pack.ts. 2026-12-28
- Key repeated print components by file path. Each kit can contain several files from one creator. 2026-12-28
- Check touching STL shells individually before rejecting a multi-body print. Verify their union and preserve the original source. 2026-12-28
- Check both the archive and embedded license before bundling community files. A render alone cannot confirm a physical print. 2026-12-28
- Target .add or .download in catalog browser tests. Custom rows contain both actions. 2026-12-28
- Finish SvelteKit sync and builds before Chrome tests against Vite. Reloads interrupt browser checks. 2026-12-28
- Compare decoded generator parameters and the selected slot. Reopening a link can reorder JSON keys. 2026-12-28
- Check ports 5173 and 18080 before starting another dev stack. Duplicate processes block Vite and the API. 2026-12-27
- Join Rust cannon release routes before Rapier playback. Otherwise the loaded marble launches twice. 2026-12-27

## Next
Unpushed: main — Automatic approval review blocked the push. Confirm that https://github.com/spinlockdevelopment/MarbleRunSim.git is authorized to receive the ten local commits before pushing.
- P1 — Dry-fit Volcano V1 without the spring, then test the latch, feed slope and three exits. Record spring force and release reliability.
- P1 — Test both Bernoulli curves on the physical set. Check connector fit, pitch, 30 mm drop and ball travel before batch printing.
- P2 — Confirm physical print evidence for the eight-unit tower and look for tested curved Bernoulli rails and a Volcano with redistribution rights.
- P2 — Compare estimated physics settings with measured runs on the physical set.
- P3 — confirm: define ## Done (merge? deploy command?)
<!-- lean-and-mean: review -->
