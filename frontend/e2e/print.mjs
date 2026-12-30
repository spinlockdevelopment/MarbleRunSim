import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { unzipSync, strFromU8 } from 'fflate';
import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  pipe: true,
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']
});
const dir = await mkdtemp(join(tmpdir(), 'mrs-print-'));
async function downloaded(name) {
  for (let i = 0; i < 200; i++) {
    try {
      return await readFile(join(dir, name));
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
    await delay(150);
  }
  throw Error('Missing ' + name);
}
try {
  const context = await browser.createBrowserContext({
    downloadBehavior: { policy: 'allow', downloadPath: dir }
  });
  const p = await context.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const origin = process.env.ORIGIN ?? 'http://127.0.0.1:5173';
  await p.setViewport({ width: 390, height: 844 });
  await p.goto(origin + '/pieces');
  await p.waitForSelector('.nav-toggle');
  const fits = async () =>
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), p.url());
  await fits();
  assert.equal(await p.$('[data-part^="Custom_8_"] .download'), null);
  await p.click('.community-filter input');
  await p.waitForSelector('[data-part^="Custom_8_"]', { hidden: true });
  assert.equal(await p.$$eval('.custom-row .download', (els) => els.length), 4);
  await p.click('[data-part^="Custom_2_"] .download');
  const tower = await downloaded('Custom_2_Low_filament_tower.stl');
  assert.equal(tower.length, 84 + 50 * tower.readUInt32LE(80));
  await p.click('[data-part^="Custom_2_"] .attach summary');
  await (
    await p.$('[data-part^="Custom_2_"] input[type=file]')
  ).uploadFile(join(dir, 'Custom_2_Low_filament_tower.stl'));
  await p.waitForFunction(() =>
    document.querySelector('[data-part^="Custom_2_"] .download')?.textContent.includes('My file')
  );
  await p.goto(origin + '/course/EGIUAEOZS6#print-pack');
  await p.waitForSelector('.pack[open] button.primary:enabled');
  await fits();
  await p.click('.pack button.primary');
  const zip = unzipSync(await downloaded('EGIUAEOZS6-print.zip'));
  const manifest = JSON.parse(strFromU8(zip['course.json']));
  assert.ok(manifest.printPlan.some((j) => j.replaces === 'Stacker'));
  assert.ok(manifest.printPlan.some((j) => j.id === 'Starter' && j.source === 'unavailable'));
  for (const name of [
    '53x-Curve',
    '17x-StraightSmall',
    '9x-StraightMedium',
    '1x-StraightLarge',
    '1x-Cannon'
  ])
    assert.ok(zip['STL/' + name + '.stl'], name);
  assert.ok(strFromU8(zip['ATTRIBUTION.txt']).includes('CC BY 3.0'));
  assert.ok(strFromU8(zip['README.txt']).includes('Magnet required'));
  assert.ok(strFromU8(zip['ATTRIBUTION.txt']).includes('Bas van Ditzhuijzen'));
  assert.ok(zip['STL/1x-GoalRail.stl']);
  assert.ok(strFromU8(zip['quantities.csv']).includes('Cannon'));
  assert.equal(await p.evaluate(() => localStorage.getItem('murmelbahn.inventory')), null);
  await rm(join(dir, 'EGIUAEOZS6-print.zip'));
  await p.evaluate(async () => {
    const index = await (await fetch('/api/courses/index')).json();
    const corrections = index.courses.find((c) => c.code === 'EGIUAEOZS6').parts;
    corrections.Stacker--;
    localStorage.setItem(
      'murmelbahn.inventory',
      JSON.stringify({ version: 1, sets: {}, corrections })
    );
  });
  await p.goto(origin + '/courses?mine=almost&q=EGIUAEOZS6');
  const link = await p.waitForSelector('a[href$="EGIUAEOZS6#print-pack"]');
  await link.click();
  await p.waitForSelector('.pack[open] button.primary:enabled');
  await p.click('.pack button.primary');
  const partial = unzipSync(await downloaded('EGIUAEOZS6-print.zip'));
  assert.deepEqual(
    Object.keys(partial).filter((name) => name.endsWith('.stl')),
    ['STL/1x-Stacker.stl']
  );
  await p.goto(origin + '/pieces');
  await p.waitForSelector('.priorities');
  await p.waitForSelector('.print-first [data-part="Stacker"]');
  const suggestions = await p.$$eval('.print-first li', (items) =>
    items.map((item) => Number(item.textContent.split('—')[1].trim().split(/\s/)[0]))
  );
  assert.ok(suggestions.length <= 3 && suggestions.every((n) => n > 0));
  assert.deepEqual(
    suggestions,
    [...suggestions].sort((a, b) => b - a)
  );
  await p.click('.priorities summary');
  await fits();
  await p.click('.priorities [data-part="Stacker"] button');
  await p.waitForSelector('dialog section a[href$="EGIUAEOZS6"]');
  assert.equal(await p.$eval('dialog input[name=quantity]', (el) => el.value), '1');
  await p.waitForSelector('dialog .download');
  await p.evaluate(() => localStorage.removeItem('murmelbahn.inventory'));
  await p.goto(origin + '/pieces');
  await p.waitForSelector('.nav-toggle');
  await p.click('.download[aria-label="ZIP · Bridge"]');
  const bridge = unzipSync(await downloaded('Bridge-kit.zip'));
  assert.ok(bridge['STL/3x-Bridge-Elemento_ponte_1-3.stl']);
  assert.equal(Object.keys(bridge).filter((x) => x.endsWith('.stl')).length, 4);
  await p.goto(origin + '/course/A3L49T2JQ4#print-pack');
  await p.waitForSelector('.pack[open] button.primary:enabled');
  await p.click('.pack label:nth-of-type(2) input');
  await p.waitForSelector('.pack label:nth-of-type(3) input');
  await p.click('.pack label:nth-of-type(3) input');
  await fits();
  await p.click('.pack button.primary');
  const full = unzipSync(await downloaded('A3L49T2JQ4-print.zip'));
  assert.ok(full['STL/9x-Bridge-Elemento_ponte_1-3.stl']);
  assert.ok(full['STL/25x-StackerSmall.stl']);
  assert.ok(full['STL/1x-Spinner-base_element_v30.stl']);
  assert.match(strFromU8(full['README.txt']), /2 x Volcano NO STL/);
  assert.deepEqual(errors, []);
  console.log('Tower download, local override and course ZIP verified', Object.keys(zip).length);
} finally {
  await browser.close();
  await rm(dir, { recursive: true, force: true });
}
