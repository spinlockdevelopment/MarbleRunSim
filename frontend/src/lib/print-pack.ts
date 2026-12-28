import { applyCustom, customKey, parseCustom } from './custom';
import { partLabel, type CourseCheck, type Parts } from './inventory';
import { prototypes } from './print-parts';
import { readModel } from './print-files';

export function builtIn(id: string) {
  return prototypes.includes(id) || !!parseCustom(id)?.height;
}
export function hardware(id: string) {
  const part = parseCustom(id)?.target ?? id;
  if (
    /Cannon|Scoop|Hammer|Catapult|Flip|Trampoline|Zipline|Lift|Jumper|Switch|Starter|Spinner|Mixer|Carousel|Launcher|Cascade|Bridge|TipTube|Dipper|Turntable/.test(
      part
    )
  )
    return 'Mechanism or hardware required';
  if (
    /Electric|Power|Light|Sound|Controller|Trigger|Connect|Battery|Motor|LED|Bluetooth/.test(part)
  )
    return 'Check electrical components';
  if (/Marble|Ball/.test(part)) return 'Use a physical ball';
  return '';
}
export type Job = {
  id: string;
  count: number;
  replaces: string;
  source: 'local' | 'prototype' | 'unavailable';
};
export function printPlan(check: CourseCheck, have: Parts, files: string[], useCustom: boolean) {
  const jobs: Job[] = [];
  const columns = [...(check.course.stack_columns ?? [])];
  if (useCustom) applyCustom({ ...have }, check.course, columns);
  const custom = files.filter((k) => parseCustom(k));
  const towers = custom
    .map((id) => ({ id, height: parseCustom(id)!.height }))
    .filter((tower) => tower.height)
    .sort((a, b) => b.height - a.height);
  function add(id: string, count: number, replaces = '') {
    const source = files.includes(id) ? 'local' : builtIn(id) ? 'prototype' : 'unavailable';
    const existing = jobs.find((j) => j.id === id);
    if (existing) existing.count += count;
    else jobs.push({ id, count, replaces, source });
  }
  for (const [part, n] of check.missing) {
    let left = n;
    if (useCustom && part === 'Stacker') {
      for (const h of columns.sort((a, b) => b - a)) {
        if (left < 2) break;
        const size = Math.min(h, left, 999);
        if (size < 2) continue;
        const tower = towers.find((t) => t.height <= size);
        add(tower?.id ?? customKey('Low filament tower', String(size))!, 1, part);
        left -= tower?.height ?? size;
      }
    }
    if (!left) continue;
    const replacement =
      useCustom && !files.includes(part) && custom.find((k) => parseCustom(k)?.target === part);
    if (replacement) add(replacement, left, part);
    else add(part, left);
  }
  return jobs;
}
export async function modelBytes(id: string, local: boolean) {
  if (local) return readModel(id);
  return (await import('./print-model')).prototypeSTL(id);
}
export async function packBytes(check: CourseCheck, jobs: Job[], get = modelBytes) {
  const { zipSync, strToU8 } = await import('fflate');
  const output: Record<string, Uint8Array> = {};
  const rows = [['Piece', 'Quantity', 'Source', 'Replaces', 'STL', 'Hardware']];
  let bytes = 0;
  for (const job of jobs) {
    let path = '';
    if (job.source !== 'unavailable') {
      path = 'STL/' + job.count + 'x-' + job.id.replace(/[^A-Za-z0-9_-]/g, '_') + '.stl';
      const data = await get(job.id, job.source === 'local');
      bytes += data.length;
      if (bytes > 128 * 1024 * 1024) throw Error('Pack too large');
      output[path] = data;
    }
    rows.push([
      partLabel(job.id),
      String(job.count),
      job.source,
      job.replaces,
      path,
      hardware(job.id)
    ]);
  }
  const csv = (s: string) =>
    '"' + (/^[=+@\-\t\r]/.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"';
  output['quantities.csv'] = strToU8(rows.map((row) => row.map(csv).join(',')).join('\r\n'));
  output['course.json'] = strToU8(
    JSON.stringify(
      {
        code: check.course.code,
        title: check.course.title,
        originalShortage: check.missing,
        ownedCustomUsed: check.custom,
        substitutions: check.swaps,
        printPlan: jobs
      },
      null,
      2
    )
  );
  output['README.txt'] = strToU8(
    [
      check.course.title + ' (' + check.course.code + ')',
      'One STL per design. Set copies in the slicer using quantities.csv. Empty filenames need a model or a sourced part.',
      'Built-in prototypes are in millimetres. Test fit one before printing a batch. Pitch 10 mm per full stacker. Allow for connector fit, clips, rail ends, board joins, mechanisms and hardware. Local STLs are supplied by you.',
      'Rigid towers replace one matching support each. Use loose stackers above them. No inventory changes have been made.',
      ...jobs
        .filter((j) => j.source === 'unavailable' || hardware(j.id))
        .map(
          (j) =>
            j.count +
            ' x ' +
            partLabel(j.id) +
            ' ' +
            (j.source === 'unavailable' ? 'NO STL ' : '') +
            hardware(j.id)
        )
    ].join('\n')
  );
  return zipSync(output, { level: 1 });
}
