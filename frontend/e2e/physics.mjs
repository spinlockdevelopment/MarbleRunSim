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
  for (const id of ['B', 'A', 'H']) {
    await p.setViewport({ width: id === 'H' ? 390 : 1200, height: 900 });
    await p.goto((process.env.ORIGIN ?? 'http://127.0.0.1:5173') + '/manuals?track=' + id);
    await p.waitForSelector('.timeline', { timeout: 20000 });
    await p.waitForFunction(() => document.querySelector('.timeline')?.valueAsNumber > 30);
    const result = await p.$eval('[data-physics]', (el) => el.textContent);
    console.log(id, result);
    assert.ok(result.includes(id === 'B' ? '2/2' : id === 'H' ? '3/3' : '1/1'));
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    if (process.env.SCREEN_DIR)
      await p.screenshot({
        path: process.env.SCREEN_DIR + '/physics-' + id + '.png',
        fullPage: true
      });
    if (id === 'H') {
      const firing = await p.$$('.events button');
      const button = await Promise.all(firing.map((el) => el.evaluate((b) => b.textContent)));
      await firing[button.findIndex((x) => x.includes('cannon'))].click();
      assert.ok(await p.$eval('.timeline', (e) => e.valueAsNumber > 500));
      await p.select('.switches label:last-child select', 'true');
      await p.waitForFunction(() =>
        document.querySelector('[data-physics]')?.textContent.includes('2/3')
      );
      assert.ok(await p.$eval('.marbles', (el) => el.textContent.includes('spent cannon')));
      console.log('Cannon handoff and alternate gate verified');
    }
    if (id === 'B') {
      await p.select('.physics select', '0');
      await p.waitForFunction(() =>
        document.querySelector('[data-physics]')?.textContent.includes('0/2')
      );
      console.log('Zero launch stalls');
    }
  }
  const sample = await p.$eval('a[href*="/generate?p="]', (a) => a.href);
  await p.goto(sample);
  await p.waitForSelector('[data-verified]', { timeout: 60000 });
  await p.waitForSelector('[data-physics]');
  console.log('Generated XXL', await p.$eval('[data-physics]', (el) => el.textContent));
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
