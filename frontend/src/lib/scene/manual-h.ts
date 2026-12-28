import { exitPoint, levelHeight, localSide, SIDE_OFFSETS } from './geometry';
import type { Scene, SceneResponse, MarbleStep, SceneRailEnd } from './types';

// IMG_1385–1388. Diagrams use staggered half rows, while Scene uses axial cells.
function cell(q: number, row: number): [number, number] {
  return [q, (18 - row - q) / 2];
}
export interface SwitchSettings {
  upperToMerge?: boolean;
  lowerToCannon?: boolean;
}
export function trackH(scene: Scene, settings: SwitchSettings): SceneResponse {
  scene.grooves = {
    ...scene.grooves,
    Spiral: [],
    Drop: [],
    Catch: [],
    Cannon: [],
    SwitchRight: [
      [0, 2],
      [0, 4]
    ],
    SwitchLeft: [
      [0, 2],
      [0, 4]
    ],
    Threeway: [
      [0, 3],
      [1, 3],
      [5, 3]
    ]
  };
  scene.exits = { ...scene.exits };
  for (const [kind, sides] of Object.entries({
    Spiral: [0, 3],
    Drop: [0],
    Catch: [0],
    Cannon: [0, 3],
    SwitchRight: [0, 2, 4],
    SwitchLeft: [0, 2, 4],
    Threeway: [0, 1, 3, 5]
  }))
    scene.exits[kind] = sides.map((side) => ({
      side,
      height: 0.27,
      railable: true,
      skytrax_rails: false
    }));
  // Support stacks from steps 1 and 3. Clear plates are one half stacker thick.
  for (const [x, r, lower, upper] of [
    [4, 2, 0, 13],
    [2, 8, 0, 13],
    [6, 4, 0, 6],
    [10, 4, 0, 6],
    [8, 10, 0, 6],
    [6, 8, 7, 13]
  ])
    scene.pillars.push({ cell: cell(x, r), lower, upper });
  scene.layers.push(
    { id: 5, kind: 'LargeLayer', cell: cell(8, 6), lower: 6, upper: 7 },
    { id: 6, kind: 'LargeLayer', cell: cell(4, 6), lower: 13, upper: 14 }
  );
  function tile(x: number, row: number, level: number, kind = 'Curve') {
    const base = level >= 14 && x <= 6 ? 14 : level >= 7 ? 7 : 0;
    return (
      scene.tiles.push({
        kind,
        cell: cell(x, row),
        level,
        stackers: level - base,
        holder: base === 14 ? 6 : base === 7 ? 5 : 1 + Number(x >= 6) + 2 * Number(row <= 8),
        rotation: 0,
        retainer: null
      }) - 1
    );
  }
  const start = tile(4, 6, 19, 'Starter'),
    funnel = tile(6, 6, 14, 'Spiral'),
    catch1 = tile(6, 6, 8, 'Catch');
  const fork = tile(8, 8, 7, settings.upperToMerge ? 'SwitchRight' : 'SwitchLeft'),
    drop = tile(8, 6, 7, 'Drop'),
    catch2 = tile(8, 6, 1, 'Catch');
  const merge = tile(8, 10, 7, 'Threeway'),
    split = tile(8, 16, 0, settings.lowerToCannon ? 'SwitchRight' : 'SwitchLeft'),
    goal = tile(9, 17, 0, 'GoalBasin');
  const cannon = tile(3, 13, 0, 'Cannon');
  // Connect the actual parts once. Ports on a switch and cannon are directional.
  const paths = [
    [
      start,
      tile(4, 10, 17),
      tile(2, 8, 16),
      tile(2, 6, 16),
      tile(5, 9, 14),
      tile(6, 8, 14),
      funnel
    ],
    [start, tile(3, 5, 19), tile(5, 3, 14), tile(6, 4, 14), funnel],
    [start, tile(8, 2, 16), tile(10, 4, 13), tile(10, 8, 9), merge],
    [catch1, fork, merge, split, goal],
    [fork, tile(9, 7, 7), tile(9, 5, 7), tile(8, 4, 7), drop],
    [catch2, tile(10, 8, 0), tile(10, 16, 0), goal],
    [split, tile(6, 18, 0), tile(5, 17, 0, 'Cross'), tile(2, 14, 0), cannon, tile(7, 9, 7), merge]
  ];
  const end = (i: number, side: number): SceneRailEnd => {
    const t = scene.tiles[i];
    return { cell: t.cell, side, point: exitPoint(t.cell, side, levelHeight(t.level) + 0.27) };
  };
  const steps = paths.map((path) => {
    const line: MarbleStep[] = path.map((tile) => ({ tile, entered: null, left: null }));
    for (let k = 1; k < line.length; k++) {
      const a = path[k - 1],
        b = path[k],
        [q, r] = scene.tiles[a].cell,
        [u, v] = scene.tiles[b].cell;
      const n = Math.max(Math.abs(u - q), Math.abs(v - r), Math.abs(u + v - q - r));
      const side = SIDE_OFFSETS.findIndex(([x, y]) => x * n === u - q && y * n === v - r);
      if (side < 0 || n > 4) throw Error('Misaligned H rail ' + a + ' ' + b);
      const other = (side + 3) % 6;
      line[k - 1].left = side;
      line[k].entered = other;
      if (n > 1)
        scene.rails.push({
          kind: 'Straight',
          length: n === 2 ? 'Short' : n === 3 ? 'Medium' : 'Long',
          ends: [end(a, side), end(b, other)]
        });
    }
    return line;
  });
  scene.tiles.forEach((t, i) => {
    const rotation = [0, 1, 2, 3, 4, 5].find((rot) =>
      steps
        .flat()
        .filter((s) => s.tile === i)
        .every((s) => {
          const ports = [s.entered, s.left]
            .filter((v): v is number => v !== null)
            .map((side) => localSide(side, rot));
          if (!ports.every((port) => scene.exits[t.kind].some((e) => e.side === port)))
            return false;
          if (i === fork || i === split) return s.entered === null || ports[0] === 0;
          if (i === merge) return s.left === null || ports.at(-1) === 3;
          if (i === cannon) return ports[0] === 0;
          return (
            ports.length === 1 ||
            scene.grooves[t.kind].some((pair) => ports.every((p) => pair.includes(p)))
          );
        })
    );
    if (rotation === undefined) throw Error('No H rotation ' + i + ' ' + t.kind);
    t.rotation = rotation;
  });
  // Only the initial directions are inputs to Rapier. The remaining routes
  // depend on arrival order, gate state and whether the cannon is armed.
  const marbles = steps.slice(0, 3).map((steps, sequence) => ({
    start,
    run: { steps, sequence, outcome: 'Unmodelled' as const }
  }));
  return { scene, marbles, code: 'Manual H', title: 'Starter Set XXL · H' };
}
