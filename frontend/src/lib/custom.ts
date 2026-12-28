import type { Parts, IndexedCourse } from './inventory';

// Numeric targets are rigid columns in full stacker units. Part IDs are
// user-confirmed one-for-one replacements. Names fit the inventory URL format.
export function customKey(name: string, target: string) {
  const label = name.trim().replace(/ +/g, '_');
  const key = 'Custom_' + target + '_' + label;
  if (!/^[A-Za-z0-9_]+$/.test(label) || key.length > 60 || !parseCustom(key)) return null;
  return key;
}

export function parseCustom(key: string) {
  const match = /^Custom_([A-Za-z][A-Za-z0-9]*|[1-9]\d*)_([A-Za-z0-9_]+)$/.exec(key);
  if (!match || key.length > 60) return null;
  const target = match[1];
  const height = Number(target);
  if (Number.isFinite(height) && (height < 2 || height > 999)) return null;
  return { name: match[2].replaceAll('_', ' '), target, height: height || 0 };
}

export const DEFAULT_TOWER = 'Custom_8_Low_filament_tower';

export function officialParts(parts: Parts) {
  return Object.fromEntries(Object.entries(parts).filter(([id]) => !id.startsWith('Custom_')));
}

export function applyCustom(
  stock: Parts,
  course: IndexedCourse,
  columns = [...(course.stack_columns ?? [])]
) {
  const towers: { height: number; count: number; id: string }[] = [];
  const used: Parts = {};
  for (const id of Object.keys(stock)) {
    if (!id.startsWith('Custom_') || !stock[id]) continue;
    const custom = parseCustom(id);
    if (!custom || custom.target === 'Standalone') continue;
    if (custom.height) towers.push({ id, height: custom.height, count: stock[id] });
    else if (Object.hasOwn(course.parts, custom.target)) {
      const part = custom.target;
      const n = Math.min(stock[id], course.parts[part] - (stock[part] ?? 0));
      if (n > 0) {
        stock[part] = (stock[part] ?? 0) + n;
        used[id] = n;
      }
    }
  }
  if (!towers.length || !course.stack_columns?.length) return used;
  // Tallest first, in the smallest column it fits. One rigid base per
  // ordinary column. Loose stackers fill any remaining height.
  columns.sort((a, b) => a - b);
  // Replacing a column can also free ordinary stackers to substitute for lit ones.
  const needed =
    (course.parts.Stacker ?? 0) +
    Math.max(0, (course.parts.LightStacker ?? 0) - (stock.LightStacker ?? 0));
  for (const tower of towers.sort((a, b) => b.height - a.height)) {
    while (tower.count > 0 && (stock.Stacker ?? 0) < needed) {
      const i = columns.findIndex((h) => h >= tower.height);
      if (i < 0) break;
      columns.splice(i, 1);
      stock.Stacker = (stock.Stacker ?? 0) + tower.height;
      used[tower.id] = (used[tower.id] ?? 0) + 1;
      tower.count--;
    }
  }
  return used;
}
