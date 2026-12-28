import { describe, it, expect } from 'vitest';
import { customKey, DEFAULT_TOWER, parseCustom } from './custom';
import { checkCourse, unlockedCourses, emptyInventory } from './inventory';
import { inventoryFromHash, inventoryHash } from './share-inventory';
import { paramsFromInventory } from './generator';
const course = {
  code: 'A',
  title: 'Tall',
  pieces: 10,
  parts: { Stacker: 10 },
  stack_columns: [10]
};
const tower = DEFAULT_TOWER;
describe('custom pieces', () => {
  it('fills only one continuous support, with loose stackers on top', () => {
    const stock = { [tower]: 1, Stacker: 2 };
    expect(checkCourse(stock, course).missingTotal).toBe(0);
    expect(checkCourse(stock, { ...course, stack_columns: [5, 5] }).missingTotal).toBe(8);
    expect(checkCourse(stock, { ...course, stack_columns: undefined }).missingTotal).toBe(8);
    expect(checkCourse({ [tower]: 2 }, course).missingTotal).toBe(2);
    expect(stock.Stacker).toBe(2);
  });
  it('keeps different towers separate and preserves half-height and lit requirements', () => {
    const four = customKey('Light print', '4')!;
    const c = {
      ...course,
      parts: { Stacker: 12, StackerSmall: 1, LightStacker: 1 },
      stack_columns: [8, 4]
    };
    const check = checkCourse({ [four]: 3, [tower]: 1 }, c);
    expect(check.custom).toEqual({ [four]: 1, [tower]: 1 });
    expect(check.missingTotal).toBe(2);
  });
  it('frees loose stackers without replacing a light column directly', () => {
    const c = { ...course, parts: { Stacker: 8, LightStacker: 1 }, stack_columns: [8] };
    expect(checkCourse({ Stacker: 8, [tower]: 1 }, c).missingTotal).toBe(0);
    expect(checkCourse({ [tower]: 1 }, c).missingTotal).toBe(1);
  });
  it('previews only newly buildable courses and honors quantities', () => {
    const stock = { Cannon: 1 };
    const small = { ...course, parts: { Cannon: 1 } };
    const large = { ...course, parts: { Cannon: 3 } };
    expect(unlockedCourses(stock, [small, large], 'Cannon', 1)).toEqual([]);
    expect(unlockedCourses(stock, [small, large], 'Cannon', 2)).toEqual([large]);
    expect(unlockedCourses(stock, [large], customKey('Print', 'Cannon')!, 2)).toEqual([large]);
    expect(unlockedCourses(stock, [course], tower, 1)).toEqual([]);
    expect(unlockedCourses({ Stacker: 2 }, [course], tower, 1)).toEqual([course]);
    expect(unlockedCourses({ Stacker: 2 }, [{ ...course, unknown: 1 }], tower, 1)).toEqual([]);
  });
  it('stores standalone designs without granting a substitute', () => {
    const part = customKey('My bridge', 'Standalone')!;
    const inv = { ...emptyInventory(), corrections: { [part]: 3 } };
    expect(inventoryFromHash(inventoryHash(inv))).toEqual(inv);
    expect(unlockedCourses({}, [course], part, 1)).toEqual([]);
  });
  it('round trips in shared collections without sending custom IDs to the generator', () => {
    const inv = { ...emptyInventory(), corrections: { [tower]: 2, Curve: 3 } };
    expect(inventoryFromHash(inventoryHash(inv))).toEqual(inv);
    expect(paramsFromInventory(inv, [], 'small', 1).inventory.corrections).toEqual({ Curve: 3 });
    expect(customKey('Low filament tower', '8')).toBe(tower);
    for (const target of ['0', '1', '2.5', '1000', '-4'])
      expect(customKey('Print', target)).toBeNull();
    expect(parseCustom('Custom_8_')).toBeNull();
  });
});
