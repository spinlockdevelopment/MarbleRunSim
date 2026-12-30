import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  pipe: true,
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']
});
try {
  const p = await browser.newPage();
  const errors = [];
  p.on('pageerror', (e) => {
    console.log(e.message);
    errors.push(e.message);
  });
  p.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text());
  });
  const origin = process.env.ORIGIN ?? 'http://127.0.0.1:5173';
  const open = async (path) => {
    await p.goto(origin + path);
    await p.waitForSelector('.nav-toggle');
  };
  const fits = async () =>
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), p.url());
  await p.setViewport({ width: 390, height: 844 });
  await open('/courses');
  await p.waitForSelector('.shortage');
  assert.equal(await p.$$eval('.choices button', (buttons) => buttons.length), 4);
  await p.waitForSelector('.card a[href$="#print-pack"]');
  await fits();
  await open('/build');
  await p.select('.boxes select', 'starter_xxl');
  await p.click('.boxes .add-part button');
  await p.select('.corrections select', 'Cannon');
  await p.click('.corrections .add-part button');
  await p.waitForSelector('.big-number');
  await fits();
  await open('/build');
  assert.equal(await p.$eval('.boxes output', (el) => el.textContent), '1');
  assert.equal(await p.$eval('.corrections output', (el) => el.textContent), '+1');
  if (process.env.SCREEN_DIR)
    await p.screenshot({ path: process.env.SCREEN_DIR + '/collection.png' });
  const courses = [1, 3, 22, 23].map((n, i) => ({
    code: 'TEST' + i,
    title: 'Course ' + i,
    pieces: n,
    parts: { Cannon: n }
  }));
  await p.setRequestInterception(true);
  p.on('request', (request) => {
    if (request.url().includes('/course/TEST')) return request.respond({ status: 204 });
    if (request.url().endsWith('/api/courses/index'))
      return request.respond({
        contentType: 'application/json',
        body: JSON.stringify({ courses, version: 1 })
      });
    return request.continue();
  });
  await open('/courses?mine=almost');
  await p.waitForSelector('.shortage');
  await fits();
  const titles = () => p.$$eval('.cards .title', (els) => els.map((el) => el.textContent.trim()));
  assert.deepEqual(await titles(), ['Course 1', 'Course 2']);
  await p.click('.shortage summary');
  assert.match(await p.$eval('.shortage li', (el) => el.textContent), /Cannon.*1/i);
  await p.click('.choices button:nth-child(4)');
  await p.waitForSelector('.card:nth-child(3) .shortage');
  assert.deepEqual(await titles(), ['Course 1', 'Course 2', 'Course 3']);
  await p.click('.choices button:nth-child(2)');
  await p.waitForSelector('.ready');
  assert.deepEqual(await titles(), ['Course 0']);
  await open('/pieces');
  await p.click('.register button[aria-label="Add Cannon"]');
  await p.waitForSelector('dialog section a');
  assert.match(await p.$eval('dialog section', (el) => el.textContent), /Course 1/);
  await p.click('dialog button[type=submit]');
  await p.waitForSelector('dialog [role=status]');
  await open('/courses?mine=buildable');
  await p.waitForSelector('.card:nth-child(2) .ready');
  assert.deepEqual(await titles(), ['Course 1', 'Course 0']);
  courses.pop();
  // Compare two equal totals with different support layouts.
  const stock = await p.evaluate(
    async () => (await (await fetch('/api/set/list')).json()).starter_xxl.content
  );
  for (const [i, columns] of [
    [3, [8]],
    [4, [4, 4]]
  ]) {
    courses.push({
      code: 'TEST' + i,
      title: 'Course ' + i,
      pieces: stock.Stacker + 8,
      parts: { Stacker: stock.Stacker + 8, StackerSmall: stock.StackerSmall },
      stack_columns: columns
    });
  }
  await open('/pieces');
  await p.click('.custom-row .add');
  await p.waitForSelector('dialog section a');
  assert.deepEqual(
    await p.$$eval('dialog section a', (els) => els.map((el) => el.getAttribute('href'))),
    ['/course/TEST3']
  );
  await p.click('dialog button[type=submit]');
  await p.waitForSelector('dialog [role=status]');
  await open('/courses?mine=buildable');
  await p.waitForSelector('.card:nth-child(3) .ready');
  assert.deepEqual(await titles(), ['Course 3', 'Course 1', 'Course 0']);
  await open('/');
  await p.waitForFunction(() => document.querySelector('.timeline')?.valueAsNumber > 0, {
    timeout: 60000
  });
  assert.match(await p.$eval('[data-physics]', (el) => el.textContent), /3\/3/);
  await fits();
  if (process.env.SCREEN_DIR) await p.screenshot({ path: process.env.SCREEN_DIR + '/mobile.png' });
  await p.setViewport({ width: 1350, height: 900 });
  await fits();
  if (process.env.SCREEN_DIR) await p.screenshot({ path: process.env.SCREEN_DIR + '/desktop.png' });
  assert.equal(await p.$eval('aside .stock', (el) => el.textContent), '247 pieces');
  await p.click('aside input[type=checkbox]');
  const requested = p.waitForRequest((r) => r.url().endsWith('/api/generate'));
  await p.click('aside button.primary');
  const params = JSON.parse((await requested).postData());
  assert.equal(params.overlap, true);
  assert.equal(params.inventory.corrections.Cannon, 3);
  assert.ok(!Object.keys(params.inventory.corrections).some((k) => k.startsWith('Custom_')));
  assert.deepEqual(errors, []);
  console.log('Collection, filters and simulator verified');
} finally {
  await browser.close();
}
