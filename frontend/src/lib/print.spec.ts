import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { community } from './community';
import { describe, expect, it } from 'vitest';
import { prototypeSTL } from './print-model';
import { prototypes } from './print-parts';
import { DEFAULT_TOWER } from './custom';
const root = new URL('../../../', import.meta.url).pathname;
function bundled(id: string, i = 0) {
  return new Uint8Array(
    readFileSync(root + 'frontend/static' + community.get(id)!.components[i].file)
  );
}
it('ships valid, credited community files only', () => {
  const notice = readFileSync(root + 'frontend/static/prints/ATTRIBUTION.txt', 'utf8');
  for (const [id, model] of community)
    for (const [i, m] of model.components.entries()) {
      for (const value of [m.file.slice('/prints/'.length), m.author, m.source, m.terms, m.archive])
        expect(notice).toContain(value);
      validateSTL(bundled(id, i));
      expect(m.terms).toContain('creativecommons.org');
    }
  expect(community.has(DEFAULT_TOWER)).toBe(false);
});
function section(b: Uint8Array, z: number) {
  const d = new DataView(b.buffer, b.byteOffset, b.length);
  const ys: number[] = [];
  for (let i = 96; i < b.length; i += 50) {
    for (let j = i; j < i + 36; j += 12)
      if (Math.abs(d.getFloat32(j + 8, true) - z) < 0.001) ys.push(d.getFloat32(j + 4, true));
  }
  return Math.max(...ys) - Math.min(...ys);
}
it('matches measured Haukap plug and socket flats', () => {
  const ref = bundled('Stacker');
  const proto = prototypeSTL('Stacker');
  expect(section(ref, 12.6)).toBeCloseTo(29.5);
  expect(section(proto, 0)).toBeCloseTo(section(ref, 12.6));
  expect(section(ref, 2.8)).toBeCloseTo(29.8, 1);
  expect(section(proto, 9.4)).toBeCloseTo(section(ref, 2.8), 1);
  expect(section(proto, 12.6)).toBeCloseTo(46);
  expect(section(prototypeSTL(DEFAULT_TOWER), 82.7)).toBeCloseTo(46);
});
describe('print solids', () => {
  for (const id of [...prototypes, DEFAULT_TOWER]) {
    it(id + ' is closed and oriented', () => {
      const file = prototypeSTL(id),
        v = new DataView(file.buffer);
      const edges = new Map<string, number>();
      let volume = 0;
      expect(file.length).toBe(84 + 50 * v.getUint32(80, true));
      for (let t = 84; t < file.length; t += 50) {
        const pts = Array.from({ length: 3 }, (_, j) =>
          Array.from({ length: 3 }, (_, k) => v.getFloat32(t + 12 + j * 12 + k * 4, true))
        );
        const [a, b, c] = pts;
        for (let k = 0; k < 3; k++) {
          const i = (k + 1) % 3,
            j = (k + 2) % 3;
          volume += (a[k] * (b[i] * c[j] - b[j] * c[i])) / 6;
          const key = pts[k] + '>' + pts[i];
          edges.set(key, (edges.get(key) ?? 0) + 1);
        }
      }
      expect(volume).toBeGreaterThan(0);
      let bad = 0;
      for (const [edge, n] of edges) {
        const [a, b] = edge.split('>');
        if (n !== 1 || a === b || edges.get(b + '>' + a) !== 1) bad++;
      }
      expect(bad).toBe(0);
      if (process.env.EXPORT_PROTOTYPES === '1') {
        const dir = root + '.local/prototypes/';
        mkdirSync(dir, { recursive: true });
        writeFileSync(dir + id + '.stl', file);
      }
    });
  }
});

import { unzipSync, strFromU8 } from 'fflate';
import { checkCourse } from './inventory';
import { packBytes, printPlan } from './print-pack';
import { validateSTL } from './print-files';
describe('print packs', () => {
  const course = {
    code: 'TEST',
    title: 'Example',
    pieces: 25,
    stack_columns: [8, 8, 4],
    parts: { Stacker: 20, Cannon: 1, Curve: 4 }
  };
  const have = { [DEFAULT_TOWER]: 1, Curve: 2 };
  const check = checkCourse(have, course);
  it('avoids owned columns and gives one STL per design, with counts and outstanding hardware', async () => {
    const jobs = printPlan(check, have, [], true);
    expect(jobs.map((j) => [j.id, j.count])).toEqual([
      ['Custom_5_Low_filament_tower', 1],
      ['Custom_3_Low_filament_tower', 1],
      ['Stacker', 4],
      ['Curve', 2],
      ['Cannon', 1]
    ]);
    const files = unzipSync(await packBytes(check, jobs, async (id) => bundled(id)));
    expect(Object.keys(files).filter((k) => k.endsWith('.stl'))).toHaveLength(5);
    validateSTL(files['STL/2x-Curve.stl']);
    expect(strFromU8(files['ATTRIBUTION.txt'])).toContain('Figo Smith');
    validateSTL(files['STL/4x-Stacker.stl']);
    expect(strFromU8(files['quantities.csv'])).toContain('"Cannon","1","community"');
    expect(strFromU8(files['README.txt'])).toContain('Magnet required');
    expect(JSON.parse(strFromU8(files['course.json'])).ownedCustomUsed).toEqual({
      [DEFAULT_TOWER]: 1
    });
  });
  it('uses local files including saved equivalents and can disable substitutions', async () => {
    const ids = ['Custom_Cannon_Print', 'Custom_4_Thin', 'Curve'];
    const jobs = printPlan(check, have, ids, true);
    expect(jobs[0]).toMatchObject({ id: 'Custom_4_Thin', count: 2 });
    expect(jobs[1]).toMatchObject({ id: 'Stacker', count: 4 });
    expect(jobs.filter((j) => j.source === 'local').map((j) => j.id)).toEqual([
      'Custom_4_Thin',
      'Curve',
      'Custom_Cannon_Print'
    ]);
    expect(printPlan(check, have, ids, false).map((j) => j.id)).toEqual([
      'Stacker',
      'Curve',
      'Cannon'
    ]);
    const plain = checkCourse({}, { ...course, stack_columns: undefined });
    expect(printPlan(plain, {}, [], true)[0].id).toBe('Stacker');
    expect(printPlan(checkCourse(course.parts, course), course.parts, [], true)).toEqual([]);
  });
  it('rejects corrupt input before storing it', () => {
    const file = prototypeSTL('Stacker');
    expect(() => validateSTL(file.slice(0, 100))).toThrow();
    new DataView(file.buffer).setFloat32(100, NaN, true);
    expect(() => validateSTL(file)).toThrow();
    expect(() => validateSTL(new TextEncoder().encode('solid empty\nendsolid'))).toThrow();
  });
});

it('expands bridge and starter kits, respects opt-ins and counts hardware separately', async () => {
  const check = checkCourse(
    {},
    {
      code: 'K',
      title: 'Kits',
      pieces: 10,
      parts: { Bridge: 2, Spinner: 1, StackerSmall: 5, Volcano: 1, BernoulliSmallLeft: 1 }
    }
  );
  const plan = (nc = false, starter = false, custom = true) =>
    printPlan(check, {}, [], custom, nc, starter);
  const included = (jobs: ReturnType<typeof plan>) =>
    jobs.filter((j) => j.source === 'community').map((j) => j.id);
  expect(included(plan())).toEqual(['Bridge']);
  expect(included(plan(true))).toEqual(['StackerSmall', 'Bridge']);
  expect(included(plan(true, true, false))).toEqual(['StackerSmall', 'Bridge']);
  expect(included(plan(true, true))).toEqual(['StackerSmall', 'Bridge', 'Spinner']);
  const files = unzipSync(
    await packBytes(check, plan(true, true), async (id, _, i) => bundled(id, i))
  );
  expect(Object.keys(files).filter((k) => k.endsWith('.stl'))).toHaveLength(9);
  validateSTL(files['STL/6x-Bridge-Elemento_ponte_1-3.stl']);
  validateSTL(files['STL/2x-Bridge-Elemento_aggancio_4.stl']);
  validateSTL(files['STL/1x-Spinner-base_element_v30.stl']);
  expect(strFromU8(files['ATTRIBUTION.txt'])).toContain('CC BY-NC-SA 4.0');
  expect(strFromU8(files['quantities.csv'])).toContain('"6","community"');
  expect(strFromU8(files['README.txt'])).toContain('noncommercial');
  const local = printPlan(check, {}, ['Bridge', 'Spinner'], true);
  expect(local.filter((j) => j.source === 'local')).toHaveLength(2);
});
