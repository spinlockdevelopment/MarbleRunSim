import { test, expect } from 'vitest';
import { manual } from './manuals';
import { simulate, fps } from './physics';
import { MARBLE_RADIUS, cellCentre } from './geometry';
import { compatible } from './replay';

test('XXL A and B agree with the printed inventories', () => {
  const a = manual('A').scene,
    b = manual('B').scene;
  expect(a.rails.map((r) => r.length)).toEqual(['Short', 'Medium', 'Long']);
  expect(a.tiles.reduce((s, t) => s + t.stackers, 0)).toBe(22);
  expect(b.tiles.reduce((s, t) => s + t.stackers, 0)).toBe(39);
  expect(b.tiles.filter((t) => t.kind === 'Curve')).toHaveLength(9);
  expect(b.rails.filter((r) => r.length === 'Short')).toHaveLength(6);
  expect(b.rails.filter((r) => r.length === 'Medium')).toHaveLength(2);
});
for (const id of ['A', 'B', 'H'] as const)
  test('gravity run ' + id, async () => {
    const course = manual(id);
    const traces = await simulate(course);
    expect(traces).toHaveLength(id === 'B' ? 2 : id === 'H' ? 3 : 1);
    if (id === 'H') {
      const events = traces.flatMap((t) => t.events).sort((a, b) => a.time - b.time);
      expect(events.filter((e) => e.kind === 'drop')).toHaveLength(3);
      expect(events.filter((e) => e.kind === 'catch')).toHaveLength(3);
      expect(events.filter((e) => e.kind === 'cannon')).toHaveLength(1);
      const firing = traces.find((t) => t.events.some((e) => e.kind === 'cannon'))!;
      expect(firing.events.map((e) => e.kind)).toEqual([
        'drop',
        'catch',
        'switch',
        'merge',
        'switch',
        'cannon',
        'merge',
        'switch'
      ]);
      const lower = events.filter(
        (e) => e.kind === 'switch' && course.scene.tiles[e.tile].level === 0
      );
      expect(lower.map((e) => e.side)).toEqual([1, 5, 1]);
      for (const trace of traces) {
        for (const e of trace.events.filter((e) => e.kind === 'drop')) {
          const landing = trace.events.find((a) => a.kind === 'catch' && a.time > e.time)!;
          expect(course.scene.tiles[e.tile].cell).toEqual(course.scene.tiles[landing.tile].cell);
          expect(landing.time - e.time).toBeGreaterThan(0.06);
        }
      }
    }
    for (const t of traces) {
      expect(t.result).toBe('finished');
      expect(t.seconds).toBeGreaterThan(1);
      expect(t.positions.length).toBe(Math.round(t.seconds * fps) + 1);
      expect(t.peak).toBeGreaterThan(0.32);
      if (id === 'B') {
        const [cx, cz] = cellCentre(course.scene.tiles[3].cell);
        expect(t.positions.some(([x, , z]) => Math.hypot(x - cx, z - cz) < 0.3)).toBe(true);
      }
    }
  });
test('removing a rail results in a genuine fall even with the same intended route', async () => {
  const course = manual('A');
  course.scene.rails.shift();
  expect((await simulate(course))[0].result).toBe('fell');
});
test('a stationary marble stalls and a fast launch can derail', async () => {
  expect((await simulate(manual('A'), 0))[0].result).toBe('stalled');
  expect((await simulate(manual('B'), 1.28))[0].result).toBe('fell');
});
test('two opposing marbles collide on one level rail', async () => {
  const data = manual('A');
  const a = data.scene.tiles[1],
    b = data.scene.tiles[2];
  a.kind = b.kind = 'Starter';
  data.scene.tiles = [a, b];
  data.scene.rails = [data.scene.rails[1]];
  data.marbles = [0, 1].map((start) => ({
    start,
    run: { outcome: 'Rest', steps: [{ tile: start, entered: null, left: start === 0 ? 0 : 3 }] }
  }));
  const [one, two] = await simulate(data);
  const distances = one.positions
    .slice(0, two.positions.length)
    .map((p, i) => p[2] - two.positions[i][2]);
  expect(Math.min(...distances)).toBeCloseTo(2 * MARBLE_RADIUS, 1);
  expect(distances.at(-1)).toBeGreaterThan(Math.min(...distances));
});
test('unsupported mechanisms stay on the route player', () => {
  const data = manual('A');
  data.scene.tiles[1].kind = 'Hammer';
  expect(compatible(data)).toBe(false);
});
