import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, writeFile, rm, rename } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import sharp from 'sharp';

const version = JSON.parse(await readFile('package.json')).version;
const prefix = resolve('dist/seven-translate-' + version);
const demo = await readFile('scripts/article.html', 'utf8');
const promo = await readFile('scripts/promo.html', 'utf8');
const text = [
  '湖上的最后一抹光',
  '我们到湖边时，太阳刚好滑到山脊背后。一线金光依然连着两岸。',
  '有那么几分钟，水面比天空还亮。我放下相机，看着光在湖面上缓缓移动。',
  '等我再拿起相机，金光已散。一叶独木舟在一片蔚蓝中划出一道细细的白线。',
];
const summary =
  '作者记录了日落时湖面上短短几分钟的光影变化。\n\n起初，一线金光连着两岸。随后水面亮过天空。暮色渐深，湖面上只剩独木舟划出的白线。';
const question = '文中两次写到“线”，有什么呼应？';
const reply =
  '开头的金线是落日的倒影，结尾的白线是独木舟的尾迹。两条线一静一动，让人从同一片湖面上看见时间流过。';
const articleUrl = 'https://northlight.example/journal/last-light';
const pairs = new Map();
const service = createServer(async (req, res) => {
  if (req.url !== '/v1/chat/completions' || req.method !== 'POST') return res.writeHead(404).end();
  let body = '';
  for await (const chunk of req) body += chunk;
  const input = JSON.parse(JSON.parse(body).messages[1].content);
  const content = input.items
    ? JSON.stringify({ translations: input.items.map((item) => pairs.get(item)) })
    : input.question
      ? reply
      : summary;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ choices: [{ message: { content } }] }));
});
const root = await mkdtemp(join(tmpdir(), 'seven-store-'));
const full = { width: 1280, height: 800 };
const image = (png, style = '') =>
  '<img style="display:block;' +
  style +
  '" src="data:image/png;base64,' +
  png.toString('base64') +
  '">';
let browser;
try {
  // Use the release files. Preauthorize the two fixtures in the temporary profile.
  execFileSync('unzip', ['-q', prefix + '.zip', '-d', root]);
  const manifestPath = join(root, 'manifest.json');
  const manifest = JSON.parse(await readFile(manifestPath));
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.version, version);
  manifest.host_permissions = ['http://127.0.0.1/*', 'https://northlight.example/*'];
  await writeFile(manifestPath, JSON.stringify(manifest));
  await new Promise((done, fail) => service.once('error', fail).listen(0, '127.0.0.1', done));
  browser = await chromium.launchPersistentContext('', {
    headless: true,
    channel: 'chromium',
    viewport: full,
    reducedMotion: 'reduce',
    args: ['--disable-extensions-except=' + root, '--load-extension=' + root],
  });
  browser.setDefaultTimeout(8500);
  const sw = browser.serviceWorkers()[0] || (await browser.waitForEvent('serviceworker'));
  const base = sw.url().split('/worker.js')[0];
  await sw.evaluate(
    (port) =>
      chrome.storage.local.set({
        connections: [
          {
            base: 'http://127.0.0.1:' + port + '/v1',
            model: 'local-demo',
            name: '本机示例模型',
            id: 'local',
            provider: 'custom',
            enabled: true,
            anonymous: true,
          },
        ],
      }),
    service.address().port,
  );
  const stage = browser.pages()[0],
    popup = await browser.newPage(),
    panel = await browser.newPage(),
    article = await browser.newPage();
  const render = async (body, path) => {
    await stage.setContent(
      '<!doctype html><style>body{display:flex;margin:0;overflow:hidden}</style>' + body,
    );
    await stage.evaluate(() => Promise.all([...document.images].map((el) => el.decode())));
    await stage.screenshot({ path: 'store/' + path + '.png' });
  };
  await article.route('**/*', (route) =>
    route.request().url() === articleUrl
      ? route.fulfill({ contentType: 'text/html; charset=utf-8', body: demo })
      : route.abort(),
  );
  await article.goto(articleUrl);
  const sections = await article.locator('article h1, article p').allTextContents();
  assert.equal(sections.length, text.length);
  sections.forEach((en, i) => pairs.set(en.replace(/\s+/g, ' ').trim(), text[i]));
  const dock = article.locator('seven-dock');
  await dock.waitFor();
  await popup.goto(base + '/popup.html');
  await popup.getByText('northlight.example').waitFor();
  const card = await popup.locator('body').screenshot();
  await render(
    image(await article.screenshot()) +
      image(
        card,
        'position:fixed;right:24px;top:16px;border-radius:14px;box-shadow:0 4px 30px #10203838,0 1px 3px #10203840',
      ),
    'popup',
  );
  await dock.hover();
  const translate = dock.getByRole('button', { name: '一键翻译' });
  await translate.waitFor();
  await article.screenshot({ path: 'store/dock.png' });
  await translate.click();
  await article.getByText(text[2], { exact: true }).waitFor();
  await dock.locator('[aria-description="双语阅读"]').waitFor();
  await article.mouse.move(40, 550);
  await dock.hover();
  await dock.getByRole('button', { name: '设置' }).waitFor();
  await article.screenshot({ path: 'store/bilingual.png' });
  await article.mouse.move(100, 300);
  await article.setViewportSize({ width: 879, height: 800 });
  await panel.setViewportSize({ width: 400, height: 800 });
  await article.bringToFront();
  await panel.goto(base + '/panel.html');
  await panel.getByText('northlight.example').waitFor();
  await panel.getByRole('button', { name: '总结本页' }).click();
  await panel.getByText(summary).waitFor();
  await panel.getByRole('textbox').fill(question);
  await panel.getByRole('textbox').press('Enter');
  await panel.getByText(reply).waitFor();
  await dock.getByRole('button', { name: '设置' }).waitFor({ state: 'hidden' });
  await render(
    image(await article.screenshot()) +
      image(await panel.screenshot(), 'border-left:1px solid #ced6e3'),
    'ai-reading',
  );
  const mark = await readFile(join(root, 'assets/mark.svg'), 'utf8');
  await stage.setContent(promo.replace('<!-- seven-mark -->', mark));
  for (const [name, width, height] of [
    ['small', 440, 280],
    ['marquee', 1400, 560],
  ]) {
    await stage.setViewportSize({ width, height });
    await stage.screenshot({ path: 'store/promo-' + name + '.png' });
  }
  console.log(
    'PASS · original demo, popup, translations, dock, reading panel and promotional artwork',
  );
} finally {
  await browser?.close();
  service.close();
  await rm(root, { recursive: true, force: true });
}

const screenshots = ['bilingual', 'ai-reading', 'popup', 'reading', 'setup'];
const images = [
  ...screenshots.map((name) => [name, 1280, 800]),
  ['promo-small', 440, 280],
  ['promo-marquee', 1400, 560],
  ['icon-128', 128, 128],
];
for (const [name, width, height] of images) {
  const info = await sharp('store/' + name + '.png').metadata();
  assert.deepEqual(
    [info.format, info.width, info.height, info.hasAlpha],
    ['png', width, height, name === 'icon-128'],
    name,
  );
}
const files = [...images.map(([name]) => name + '.png'), 'README.md', 'privacy.html'];
const policy = await readFile('store/privacy.html', 'utf8');
assert.ok(policy.includes('版本 ' + version) && policy.includes('data:image/svg+xml;base64,'));
assert.doesNotMatch(policy, /<script|<link[^>]*href="(?!data:)/);
const target = prefix + '-store-kit.zip';
const temp = target + '.' + process.pid + '.zip';
execFileSync('zip', ['-X', '-q', temp, ...files], { cwd: 'store' });
execFileSync('unzip', ['-t', temp]);
assert.deepEqual(
  execFileSync('unzip', ['-Z1', temp], { encoding: 'utf8' }).trim().split('\n').sort(),
  files.sort(),
);
await rename(temp, target);
console.log(
  'PASS · verified image formats, dimensions, policy and ' + files.length + ' files · ' + target,
);
