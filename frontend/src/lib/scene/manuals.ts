import { trackH, type SwitchSettings } from './manual-h';
import { exitPoint, levelHeight, localSide, SIDE_OFFSETS } from './geometry';
import type { Scene, SceneResponse, MarbleStep, SceneRailEnd } from './types';

// Coordinates are columns and half rows in the photographed diagrams.
// Heights count half stackers, so a grey full-height block contributes two.
type Piece = [number, number, number];
const layouts = {
  A: {
    pieces: [
      [2, 4, 10],
      [4, 6, 6],
      [4, 12, 6],
      [8, 8, 0],
      [9, 9, 0],
      [9, 11, 0]
    ],
    routes: [[0, 1, 2, 3, 4, 5]]
  },
  B: {
    pieces: [
      [6, 4, 9],
      [3, 7, 4],
      [3, 11, 4],
      [5, 9, 2],
      [6, 8, 2],
      [7, 9, 2],
      [7, 13, 0],
      [6, 14, 0],
      [5, 13, 0],
      [8, 6, 6],
      [8, 8, 6],
      [5, 5, 4]
    ],
    routes: [
      [0, 1, 2, 3, 4, 5, 6, 7, 8],
      [0, 9, 10, 11, 3, 8]
    ]
  }
} satisfies Record<string, { pieces: Piece[]; routes: number[][] }>;
export type Manual = keyof typeof layouts | 'H';
const grooves: Scene['grooves'] = {
  Curve: [
    [0, 2],
    [4, 5]
  ],
  Cross: [
    [0, 3],
    [1, 4]
  ],
  Starter: [],
  GoalBasin: []
};
const exits: Scene['exits'] = {};
for (const [kind, sides] of Object.entries({
  Curve: [0, 2, 4, 5],
  Cross: [0, 1, 3, 4],
  Starter: [0, 2, 4],
  GoalBasin: [0, 2, 4]
})) {
  exits[kind] = sides.map((side) => ({ side, height: 0.27, railable: true, skytrax_rails: false }));
}
export function manual(id: Manual, settings: SwitchSettings = {}): SceneResponse {
  const scene: Scene = {
    version: 11,
    tiles: [],
    rails: [],
    grooves,
    exits,
    connectors: [],
    walls: [],
    pillars: [],
    layers: [0, 1, 2, 3].map((i) => ({
      id: i + 1,
      kind: 'BaseLayerPiece',
      cell: [6 * (i % 2), 4 + 5 * Math.floor(i / 2) - 3 * (i % 2)],
      lower: -1,
      upper: 0
    }))
  };
  if (id === 'H') return trackH(scene, settings);
  const { pieces, routes } = layouts[id];
  const finish = routes[0].at(-1);
  scene.tiles = pieces.map(([q, row, level], i) => ({
    cell: [q, (18 - row - q) / 2],
    kind:
      i === 0 ? 'Starter' : i === finish ? 'GoalBasin' : id === 'B' && i === 3 ? 'Cross' : 'Curve',
    level,
    stackers: level,
    rotation: 0,
    holder: 1 + Number(q >= 6) + 2 * Number(row <= 8),
    retainer: null
  }));
  const end = (i: number, side: number): SceneRailEnd => ({
    cell: scene.tiles[i].cell,
    side,
    point: exitPoint(scene.tiles[i].cell, side, levelHeight(scene.tiles[i].level) + 0.27)
  });
  const marbles = routes.map((route, sequence) => {
    const steps: MarbleStep[] = route.map((tile) => ({ tile, entered: null, left: null }));
    for (let k = 1; k < route.length; k++) {
      const a = route[k - 1],
        b = route[k];
      const [q, r] = scene.tiles[a].cell,
        [x, y] = scene.tiles[b].cell;
      const n = Math.max(Math.abs(x - q), Math.abs(y - r), Math.abs(x + y - q - r));
      const side = SIDE_OFFSETS.findIndex(([u, v]) => u * n === x - q && v * n === y - r);
      if (side < 0 || n > 4) throw Error('Invalid manual connection');
      const opposite = (side + 3) % 6;
      steps[k - 1].left = side;
      steps[k].entered = opposite;
      if (n > 1)
        scene.rails.push({
          kind: 'Straight',
          length: n === 2 ? 'Short' : n === 3 ? 'Medium' : 'Long',
          ends: [end(a, side), end(b, opposite)]
        });
    }
    return { start: 0, run: { steps, sequence, outcome: 'Finished' as const } };
  });
  scene.tiles.forEach((t, i) => {
    const paths = marbles.flatMap((m) => m.run.steps.filter((s) => s.tile === i));
    const rotation = [0, 1, 2, 3, 4, 5].find((rot) =>
      paths.every(({ entered, left }) => {
        const ports = [entered, left]
          .filter((v): v is number => v !== null)
          .map((side) => localSide(side, rot));
        return ports.length === 1
          ? exits[t.kind].some((e) => e.side === ports[0])
          : grooves[t.kind].some((pair) => ports.every((x) => pair.includes(x)));
      })
    );
    if (rotation === undefined) throw Error('No rotation for ' + id + i);
    t.rotation = rotation;
  });
  return { scene, marbles, code: 'Manual ' + id, title: 'Starter Set XXL · ' + id };
}
