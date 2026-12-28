import { expect, test } from 'vitest';
import { manual } from './manuals';
import { simulate } from './physics';

test('H inventories match the six construction steps', () => {
  const { scene: s } = manual('H');
  expect(s.tiles).toHaveLength(30);
  expect(s.tiles.filter((t) => t.kind === 'Curve')).toHaveLength(19);
  expect(s.layers.filter((l) => l.kind === 'LargeLayer').map((l) => l.upper)).toEqual([7, 14]);
  const stacks = [...s.tiles.map((t) => t.stackers), ...s.pillars.map((p) => p.upper - p.lower)];
  expect(stacks.reduce((a, b) => a + Math.floor(b / 2), 0)).toBe(21 + 11 + 7);
  expect(stacks.filter((n) => n % 2)).toHaveLength(3 + 2 + 3);
  expect(
    ['Short', 'Medium', 'Long'].map((size) => s.rails.filter((r) => r.length === size).length)
  ).toEqual([9, 3, 3]);
});
test('the return loop cannot fire a spent cannon again', async () => {
  const traces = await simulate(manual('H', { lowerToCannon: true }));
  expect(traces.flatMap((t) => t.events).filter((e) => e.kind === 'cannon')).toHaveLength(1);
  expect(traces.filter((t) => t.result === 'spent')).toHaveLength(1);
  expect(traces.filter((t) => t.result === 'finished')).toHaveLength(2);
});
test('no motion leaves both switches and the cannon untouched', async () => {
  const traces = await simulate(manual('H'), 0);
  expect(traces.every((t) => t.result === 'stalled' && !t.events.length)).toBe(true);
});
