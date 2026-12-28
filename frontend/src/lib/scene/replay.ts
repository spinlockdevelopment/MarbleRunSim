import type { Vec3 } from './geometry';
import type { SceneResponse } from './types';
export type Result = 'finished' | 'fell' | 'stalled' | 'timeout' | 'spent';
export interface Trace {
  events: {
    kind: 'merge' | 'switch' | 'drop' | 'catch' | 'cannon' | 'spent';
    time: number;
    tile: number;
    side?: number;
  }[];
  positions: Vec3[];
  result: Result;
  seconds: number;
  peak: number;
}

export const physicsKinds = [
  'Starter',
  'Curve',
  'Cross',
  'GoalBasin',
  'GoalRail',
  'SwitchLeft',
  'SwitchRight',
  'TwoWay',
  'Threeway',
  'Drop',
  'Catch',
  'Spiral',
  'Cannon'
];
export function compatible({ scene, marbles }: SceneResponse) {
  return (
    marbles.length > 0 &&
    marbles.length <= 12 &&
    scene.tiles.length <= 250 &&
    scene.tiles.every((t) => physicsKinds.includes(t.kind)) &&
    scene.rails.every((r) => r.kind === 'Straight' && r.ends.every((e) => e.point)) &&
    marbles.every(
      (m, i) =>
        scene.tiles[m.start]?.kind === 'Starter' &&
        m.run.steps[0]?.left != null &&
        m.run.released_by == null &&
        !marbles
          .slice(0, i)
          .some(
            (other) => other.start === m.start && other.run.steps[0]?.left === m.run.steps[0].left
          )
    )
  );
}

// A one-off inventory for the generator. Preserve the user's saved set counts.
const supportedParts = new Set([
  'BaseLayer',
  'Cannon',
  'TwoWay',
  'ThreeWay',
  'SwitchInsert',
  'LargeClearLayer',
  'TwoEntranceFunnel',
  'Drop',
  'Catch',
  'BasicOpen',
  'Stacker',
  'StackerSmall',
  'Starter',
  'GoalBasin',
  'BasicClosed',
  'StraightSmall',
  'StraightMedium',
  'StraightLarge',
  'Curve',
  'Cross',
  'MarbleRed',
  'MarbleGreen',
  'MarbleBlue',
  'MarbleSilver'
]);
export function physicsStock(have: Record<string, number>) {
  return {
    sets: {},
    corrections: Object.fromEntries(
      Object.entries(have).filter(([part, n]) => n > 0 && supportedParts.has(part))
    )
  };
}
