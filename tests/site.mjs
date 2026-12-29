import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { readFile, mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
await mkdir('.test-output', { recursive: true });
assert.ok((await readFile('docs/privacy.html')).equals(await readFile('store/privacy.html')));
assert.ok(
  (await readFile('docs/assets/mark.svg')).equals(await readFile('extension/assets/mark.svg')),
);
const browser = await chromium.launch({ headless: true, channel: 'chromium' });
const root = pathToFileURL('docs/index.html').href;
const errors = [];
try {
  for (const width of [1440, 390, 768, 320, 1024, 1280, 680, 1920]) {
    const page = await browser.newPage({
      viewport: { width, height: width <= 768 ? 844 : 960 },
      reducedMotion: 'reduce',
    });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.status() + ' ' + r.url());
    });
    page.setDefaultTimeout(4000);
    await page.goto(root, { waitUntil: 'load' });
    await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
    const shot = (name) =>
      page.screenshot({
        path: '.test-output/landing-' + width + name + '.png',
        fullPage: name === '-page',
      });
    await shot('');
    if ([1440, 390].includes(width)) await shot('-page');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    await page.getByRole('switch').click();
    assert.equal(await page.locator('.zh:visible').count(), 0);
    await page.getByRole('button', { name: '双语对照' }).click();
    assert.equal(await page.locator('.zh:visible').count(), 3);
    await page.getByRole('button', { name: '划词解释' }).click();
    await page.getByText('动词 · 掠过').waitFor();
    if ([1440, 390].includes(width)) await shot('-word');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'still', exact: true }).click();
    await page.getByText('形容词 · 静止的').waitFor();
    await page.getByRole('button', { name: '关闭释义' }).click();
    await page.getByRole('button', { name: 'AI 阅读', exact: true }).click();
    await page.getByText('文章摘要', { exact: true }).waitFor();
    await page.getByText('为什么说它衔着天空？', { exact: true }).click();
    await page.getByText(/写的是翠鸟/).waitFor();
    if ([1440, 390, 768].includes(width)) await shot('-ai');
    await page.getByRole('button', { name: '关闭 AI 阅读' }).click();
    await page.getByText('获取 Chrome 扩展', { exact: true }).click();
    await page.getByRole('dialog', { name: '安装 Seven Translate' }).waitFor();
    assert.match(
      await page.getByText('下载源码 ZIP').getAttribute('href'),
      /archive\/refs\/heads\/main.zip/,
    );
    await page.locator('#copy').click();
    await page
      .locator('#copy')
      .getByText(/已复制|请手动复制/)
      .waitFor();
    if (width === 390 || width === 1440) await shot('-install');
    await page.keyboard.press('Escape');
    await page.locator('summary').first().click();
    await page.getByText('查看安装步骤', { exact: true }).click();
    await page.getByRole('button', { name: '关闭安装指南' }).click();
    await page.locator('summary').last().click();
    await page.getByRole('link', { name: '阅读隐私政策' }).click();
    await page.getByRole('heading', { name: '隐私政策', exact: true }).waitFor();
    console.log('PASS', width);
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
