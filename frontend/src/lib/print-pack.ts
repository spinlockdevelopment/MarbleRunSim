import { applyCustom, parseCustom } from './custom';
import { partLabel, type CourseCheck, type Parts } from './inventory';
import { community, communityTowers } from './community';
import { readModel, validateSTL } from './print-files';

export function hardware(id: string) {
  const part = parseCustom(id)?.target ?? id;
  if (part === 'Spinner')
    return 'Check release timing and hardware. Keep loose magnets away from children.';
  if (part === 'Bridge') return 'Assembly required. Check span and deployment.';
  if (part === 'Cannon')
    return 'Housing only. Magnet required. Keep loose magnets away from children.';
  if (
    /Volcano|Scoop|Hammer|Catapult|Flip|Trampoline|Zipline|Lift|Jumper|Switch|Starter|Spinner|Mixer|Carousel|Launcher|Cascade|Bridge|TipTube|Dipper|Turntable/.test(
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
  source: 'local' | 'community' | 'unavailable';
};
export function printPlan(
  check: CourseCheck,
  have: Parts,
  files: string[],
  useCustom: boolean,
  noncommercial = false,
  magneticStarter = false
) {
  const jobs: Job[] = [];
  const columns = [...(check.course.stack_columns ?? [])];
  if (useCustom) applyCustom({ ...have }, check.course, columns);
  const custom = files.filter((k) => parseCustom(k));
  const towers = [...new Set([...custom, ...communityTowers])]
    .map((id) => ({ id, height: parseCustom(id)!.height }))
    .filter((tower) => tower.height)
    .sort(
      (a, b) => Number(files.includes(b.id)) - Number(files.includes(a.id)) || b.height - a.height
    );
  function add(id: string, count: number, replaces = '') {
    const model = community.get(id);
    const allowed =
      model &&
      (!model.noncommercial || noncommercial) &&
      (id !== 'Spinner' || (useCustom && magneticStarter));
    const source = files.includes(id) ? 'local' : allowed ? 'community' : 'unavailable';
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
        if (!tower) continue;
        add(tower.id, 1, part);
        left -= tower.height;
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
export async function modelBytes(id: string, local: boolean, component = 0) {
  if (local) return readModel(id);
  const model = community.get(id)?.components[component];
  if (!model) throw Error('No approved STL');
  const response = await fetch(model.file);
  if (!response.ok) throw Error('STL unavailable');
  const bytes = new Uint8Array(await response.arrayBuffer());
  validateSTL(bytes);
  return bytes;
}
export async function packBytes(check: CourseCheck | null, jobs: Job[], get = modelBytes) {
  const { zipSync, strToU8 } = await import('fflate');
  const output: Record<string, Uint8Array> = {};
  const rows = [['Piece', 'Quantity', 'Source', 'Replaces', 'STL', 'Hardware']];
  const credits: string[] = [];
  let bytes = 0;
  for (const job of jobs) {
    const models = job.source === 'community' ? community.get(job.id)!.components : [null];
    for (const [i, m] of models.entries()) {
      let path = '';
      const count = job.count * (m?.copies ?? 1);
      const stem = job.id.replace(/[^A-Za-z0-9_-]/g, '_');
      const original = m?.file.split('/').pop();
      const name = models.length > 1 ? stem + '-' + original : stem + '.stl';
      if (job.source !== 'unavailable') {
        path = 'STL/' + count + 'x-' + name;
        const data = await get(job.id, job.source === 'local', i);
        bytes += data.length;
        if (bytes > 128 * 1024 * 1024) throw Error('Pack too large');
        output[path] = data;
        if (m)
          credits.push(
            [
              path,
              m.title + ' — ' + m.author,
              m.source,
              m.archive,
              m.license + ' ' + m.terms,
              'Unmodified STL ' + original,
              m.notes
            ].join('\n')
          );
      }
      rows.push([
        partLabel(job.id) + (models.length > 1 ? ' / ' + original : ''),
        String(count),
        job.source,
        job.replaces,
        path,
        hardware(job.id)
      ]);
    }
  }
  if (credits.length) output['ATTRIBUTION.txt'] = strToU8(credits.join('\n\n'));
  const csv = (s: string) =>
    '"' + (/^[=+@\-\t\r]/.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"';
  output['quantities.csv'] = strToU8(rows.map((row) => row.map(csv).join(',')).join('\r\n'));
  if (check)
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
      check ? check.course.title + ' (' + check.course.code + ')' : partLabel(jobs[0].id),
      ...(jobs.some((j) => j.source === 'community' && community.get(j.id)?.noncommercial)
        ? ['Contains noncommercial designs. See ATTRIBUTION.txt for individual terms.']
        : []),
      ...jobs
        .filter((j) => j.source === 'community' && community.get(j.id)!.components.length > 1)
        .map(
          (j) => j.count + ' × ' + community.get(j.id)!.title + ' — ' + community.get(j.id)!.notes
        ),
      'One STL per design. Set copies in the slicer using quantities.csv. Empty filenames need a model or a sourced part.',
      'See ATTRIBUTION.txt for community sources, licenses and printing notes. Check fit and hardware before batch printing. Local STLs are supplied by you.',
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
