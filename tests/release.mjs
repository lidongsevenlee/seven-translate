import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const version = JSON.parse(await readFile('package.json')).version;
const root = await mkdtemp(join(tmpdir(), 'seven-release-'));
execFileSync('unzip', ['-q', 'dist/seven-translate-' + version + '.zip', '-d', root]);
const browser = await chromium.launchPersistentContext('', {
  channel: 'chromium',
  headless: true,
  viewport: { width: 1280, height: 800 },
  args: ['--load-extension=' + root, '--disable-extensions-except=' + root],
});
try {
  browser.setDefaultTimeout(7000);
  const sw = browser.serviceWorkers()[0] || (await browser.waitForEvent('serviceworker'));
  const base = sw.url().split('/worker.js')[0];
  const info = await sw.evaluate(async () => ({
    permissions: await chrome.permissions.getAll(),
    version: chrome.runtime.getManifest().version,
  }));
  assert.deepEqual(info.permissions.origins.sort(), ['http://*/*', 'https://*/*']);
  assert.equal(info.version, version);
  const ui = browser.pages()[0];
  const site = await browser.newPage();
  await site.route('**/*', (route) =>
    route.fulfill({
      contentType: 'text/html',
      headers: {
        'Content-Security-Policy':
          "script-src 'none'; style-src 'none'; require-trusted-types-for 'script'",
      },
      body: route.request().url().endsWith('child')
        ? '<p>Inside a frame</p>'
        : '<p>An article for the reader.</p><iframe src="/child"></iframe>',
    }),
  );
  await site.goto('http://page.seven.invalid/read');
  const dock = site.locator('seven-dock');
  await dock.waitFor();
  const mark = (await readFile(join(root, 'assets/mark.svg'), 'utf8')).trim();
  for (const color of ['#293c59', '#101829', '#65f2d0']) {
    assert.ok(mark.toLowerCase().includes(color), 'Ink and mint logo color ' + color);
  }
  assert.equal((mark.match(/stroke="#65f2d0"/g) || []).length, 2, 'Mint crossbar and A');
  const drawn = await dock
    .getByRole('button', { name: 'Seven Translate', exact: true })
    .locator('svg')
    .first()
    .evaluate((svg) => svg.outerHTML);
  assert.equal(drawn, mark, 'The on-page button and extension must render the same artwork');
  const hub = dock.getByRole('button', { name: 'Seven Translate', exact: true });
  assert.equal(await hub.evaluate((el) => getComputedStyle(el).borderRadius), '50%');
  assert.equal(await hub.locator('svg.track circle').count(), 2, 'Circular loading ring');
  const sharp = createRequire(import.meta.url)('sharp');
  for (const size of [16, 32, 48, 128]) {
    const artSize = size === 128 ? 112 : size;
    const expected = await sharp(Buffer.from(mark), { density: 288 })
      .resize(artSize, artSize)
      .png()
      .toBuffer();
    const png = await readFile(join(root, 'assets', size + '.png'));
    const alpha = await sharp(png).extractChannel('alpha').raw().toBuffer();
    const offset = Math.floor(size / 9);
    assert.equal(alpha[offset * size + offset], 0, 'Transparent corners of the circular mark');
    assert.equal(alpha[(size / 2) * size + size / 2], 255);
    if (size === 128) {
      assert.ok(png.equals(await readFile('store/icon-128.png')));
      const bounds = await sharp(png).trim({ threshold: 1 }).toBuffer({ resolveWithObject: true });
      assert.equal(bounds.info.width, 112, 'Chrome Web Store circular artwork width');
      assert.equal(bounds.info.height, 112, 'Chrome Web Store circular artwork height');
      const circle = await sharp(png)
        .extract({ left: 8, top: 8, width: 112, height: 112 })
        .raw()
        .toBuffer();
      assert.ok(circle.equals(await sharp(expected).raw().toBuffer()), 'Centered store artwork');
    } else {
      assert.ok(png.equals(expected), 'Unexpected toolbar image at ' + size);
    }
  }
  console.log('PASS · dock SVG and all four toolbar sizes match the packaged brand');
  assert.equal(await site.frameLocator('iframe').locator('seven-dock').count(), 0);
  await site.evaluate(() => document.documentElement.requestFullscreen());
  assert.ok(await site.evaluate(() => document.fullscreenElement === document.documentElement));
  assert.ok(await dock.isVisible(), 'Fullscreen reading keeps the dock visible');
  await site.evaluate(() => document.exitFullscreen());
  await site.emulateMedia({ media: 'print' });
  await dock.waitFor({ state: 'hidden' });
  await site.emulateMedia({ media: 'screen' });
  await site.setViewportSize({ width: 320, height: 320 });
  for (const end of [1, 319]) {
    await dock.hover();
    await site.mouse.down();
    await site.mouse.move(230, end, { steps: 6 });
    await site.mouse.up();
    const box = await dock.boundingBox();
    assert.ok(end === 1 ? box.y < 100 : box.y > 180, 'Dock follows the drag on a strict CSP page');
    await dock.hover();
    await dock.getByRole('button', { name: '设置' }).hover();
    for (const button of await dock.getByRole('button').all()) {
      const { y, height } = await button.boundingBox();
      assert.ok(y >= 0 && y + height <= 320, 'The menu fits at both drag limits');
    }
  }
  await site.setViewportSize({ width: 320, height: 180 });
  await dock.hover();
  await dock.getByRole('button', { name: '设置' }).hover();
  for (const button of await dock.getByRole('button').all()) {
    const { x, y, width, height } = await button.boundingBox();
    assert.ok(x >= 0 && y >= 0 && x + width <= 320 && y + height <= 180);
  }
  const background = (button) => button.evaluate((el) => getComputedStyle(el).backgroundImage);
  const ink = await background(dock.getByRole('button', { name: '一键翻译' }));
  assert.ok(
    ink.includes('rgb(41, 60, 89)') && ink.includes('rgb(16, 24, 41)'),
    'Ink gradient in the floating action',
  );
  assert.equal(
    await dock
      .getByRole('button', { name: '一键翻译' })
      .evaluate((el) => getComputedStyle(el).color),
    'rgb(101, 242, 208)',
  );
  const setup = browser.waitForEvent('page');
  await dock.getByRole('button', { name: '一键翻译' }).click();
  const onboarding = await setup;
  await onboarding.getByText('等待连接').waitFor();
  await onboarding.close();
  await site.close();
  await ui.goto(base + '/popup.html');
  assert.equal(await background(ui.locator('#translate')), ink);
  const target = browser.waitForEvent('page');
  await ui.getByRole('button', { name: '连接 AI 服务', exact: true }).first().click();
  const options = await target;
  await options.getByText('等待连接').waitFor();
  assert.equal(await background(options.locator('#saveService')), ink);
  const panel = await browser.newPage();
  await panel.goto(base + '/panel.html');
  assert.equal(await background(panel.locator('#summarize')), ink);
  assert.equal(await background(panel.locator('#send')), ink);
  await panel.close();
  console.log(
    'PASS · ink and mint logo and matching actions in the dock, popup, settings and AI panel',
  );
  for (const view of [options, ui]) {
    assert.equal(await view.title(), 'Seven Translate');
    assert.equal(await view.locator('header .brand').innerText(), 'Seven Translate');
    const logo = view.locator('header .brand img');
    await logo.evaluate((img) => img.decode());
    assert.equal(await logo.getAttribute('src'), 'assets/mark.svg');
    assert.equal(
      await view.locator('link[rel="icon"]').getAttribute('href'),
      'assets/mark.svg?ink',
    );
  }
  assert.equal(await sw.evaluate(() => chrome.runtime.getManifest().name), 'Seven Translate');
  assert.equal(await sw.evaluate(() => chrome.action.getTitle({})), 'Seven Translate');
  console.log('PASS · Seven Translate tab titles, favicons, headers and extension name');
  await options.screenshot({ path: 'store/setup.png' });
  assert.equal(await options.evaluate(() => scrollY), 0);
  await options.getByRole('link', { name: '阅读偏好' }).click();
  await options.getByText('阅读预览').waitFor();
  await options.screenshot({ path: 'store/reading.png' });
  await options.getByRole('link', { name: '数据与隐私' }).click();
  const policy = browser.waitForEvent('page');
  await options.getByRole('link', { name: /阅读完整隐私政策/ }).click();
  await (await policy).getByRole('heading', { name: '隐私政策', exact: true }).waitFor();
  console.log(
    'PASS · loaded ZIP ' +
      version +
      ', web-only dock, fullscreen, strict CSP, small viewport, print, onboarding, preferences and privacy page',
  );
} finally {
  await browser.close();
}
