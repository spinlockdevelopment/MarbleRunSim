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
  const sample = new URL(await p.$eval('a[href*="/generate?p="]', (a) => a.href));
  const decode = (url) => JSON.parse(Buffer.from(url.searchParams.get('p'), 'base64url'));
  const params = decode(sample);
  assert.deepEqual(params.inventory.sets, { starter_xxl: 1 });
  assert.deepEqual(params.required, ['Cannon', 'SwitchLeft']);
  assert.equal(params.overlap, true);
  assert.equal(params.rapier, true);
  assert.equal(params.seed, 44);

  async function generate(url, passed) {
    await p.goto(url.href);
    await p.waitForSelector('[data-verified], .error[role=alert]', { timeout: 60000 });
    const error = await p.$eval('.error[role=alert]', (el) => el.textContent).catch(() => null);
    if (!passed) {
      assert.match(error, /No layout passed|Keine Bahn hat den Physiktest bestanden/);
      assert.equal(await p.$('[data-verified], [data-physics]'), null);
      return;
    }
    assert.equal(error, null);
    assert.ok(
      await p.$eval('[data-verified]', (el, count) => el.textContent.includes(count), passed)
    );
    await p.waitForSelector('[data-physics]');
    assert.match(await p.$eval('[data-physics]', (el) => el.textContent), /1\/1/);
    return new URL(p.url());
  }

  async function replay(link, passed, slot) {
    const reopened = await generate(link, passed);
    assert.deepEqual(decode(reopened), decode(link));
    assert.equal(reopened.searchParams.get('s'), slot);
  }

  const seed42 = new URL(sample);
  seed42.searchParams.set(
    'p',
    Buffer.from(JSON.stringify({ ...params, seed: 42 })).toString('base64url')
  );
  const response = p.waitForResponse((r) => r.url().endsWith('/api/generate'));
  const link42 = await generate(seed42, '1/3');
  const batch = await (await response).json();
  assert.equal(batch.seed, 42);
  assert.equal(link42.searchParams.get('s'), '2');
  await replay(link42, '1/3', '2');

  const link44 = await generate(sample, '3/3');
  assert.equal(link44.searchParams.has('s'), false);
  const tabs = await p.$$('.results [role=tab]');
  assert.equal(tabs.length, 3);
  await tabs[2].click();
  const third = new URL(p.url());
  assert.equal(third.searchParams.get('s'), '3');
  await replay(third, '3/3', '3');

  // Replay a real failing candidate until the last attempt. Rapier still runs on each batch.
  const attempts = [];
  let allowLast = true;
  await p.setRequestInterception(true);
  p.on('request', (request) => {
    if (!request.url().endsWith('/api/generate')) return request.continue();
    const { seed } = JSON.parse(request.postData());
    attempts.push(seed);
    if (allowLast && seed === 44) return request.continue();
    return request.respond({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ...batch, seed, courses: [batch.courses[0]] })
    });
  });
  const retry = await generate(seed42, '3/5');
  assert.deepEqual(attempts, [42, 43, 44]);
  assert.deepEqual(decode(retry), { ...params, v: batch.version });
  assert.equal(retry.searchParams.has('s'), false);
  attempts.length = 0;
  allowLast = false;
  await generate(seed42, null);
  assert.deepEqual(attempts, [42, 43, 44]);
  console.log('Starter XXL seeds 42 and 44, shared links, retries and rejection verified');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
