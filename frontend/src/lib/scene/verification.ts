import { localSide, layerCells } from './geometry';
import { compatible, type Trace } from './replay';
import type { SceneResponse, Scene } from './types';

// Rust emits a new route when a magnetic cannon releases a ball. Rapier
// keeps its own loaded bodies and hands off the incoming trace on impact.
export function physicsCourse(course: SceneResponse): SceneResponse | null {
  const { scene, marbles } = course;
  const tiles = scene.tiles.map((t) => ({ ...t }));
  const roots = marbles
    .filter((m) => m.run.released_by == null)
    .map((m) => ({ ...m, run: { ...m.run, steps: [...m.run.steps] } }));
  const chains = new Map<number, (typeof roots)[number]>();
  let index = 0;
  for (const [i, m] of marbles.entries()) {
    const by = m.run.released_by;
    if (by == null) {
      chains.set(i, roots[index++]);
      continue;
    }
    const parent = chains.get(by),
      tile = tiles[m.start];
    const last = parent?.run.steps.at(-1),
      out = m.run.steps[0]?.left;
    if (
      !parent ||
      !last ||
      last.tile !== m.start ||
      last.entered == null ||
      tile?.kind !== 'Cannon' ||
      out == null ||
      (last.entered + 3) % 6 !== out
    )
      return null;
    const entry = localSide(last.entered, tile.rotation);
    if (entry !== 0 && entry !== 3) return null;
    if (entry === 3) tile.rotation = (tile.rotation + 3) % 6;
    parent.run.steps.splice(-1, 1, { ...last, left: out }, ...m.run.steps.slice(1));
    parent.run.outcome = m.run.outcome;
    chains.set(i, parent);
  }
  const data = { ...course, scene: { ...scene, tiles }, marbles: roots };
  return compatible(data) ? data : null;
}

export function overlapping(scene: Scene) {
  const layers = scene.layers.filter(
    (l) => l.kind === 'LargeLayer' && scene.tiles.some((t) => t.holder === l.id)
  );
  const cells = layers.map(
    (l) =>
      new Set(
        layerCells(l.kind, l.cell, new Set()).cells.map(([x, y]) =>
          [x + l.cell[0], y + l.cell[1]].join(',')
        )
      )
  );
  return cells.some((a, i) =>
    cells.some(
      (b, j) => j > i && layers[i].upper !== layers[j].upper && [...a].some((c) => b.has(c))
    )
  );
}

export function passes(data: SceneResponse, traces: Trace[], overlap = false) {
  if (
    !traces.length ||
    traces.length !== data.marbles.length ||
    !traces.every((t) => t.result === 'finished')
  )
    return false;
  if (overlap && !overlapping(data.scene)) return false;
  const events = traces.flatMap((t) => t.events);
  return data.scene.tiles.every((t, i) => {
    const action = t.kind === 'Cannon' ? 'cannon' : t.kind.startsWith('Switch') ? 'switch' : null;
    return !action || events.some((e) => e.tile === i && e.kind === action);
  });
}
