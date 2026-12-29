import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

export async function checkDock(browser, worker, base, settings, calls, holdTranslation) {
  const before = calls.length;
  const reading = await browser.newPage();
  const page = await browser.newPage();
  const url = 'https://reader.seven.invalid/essay';
  const html = await readFile('tests/article.html', 'utf8');
  await page.route('**/*', (route) => route.fulfill({ contentType: 'text/html', body: html }));
  await page.goto(url);
  const dock = page.locator('seven-dock');
  const hub = dock.getByRole('button', { name: 'Seven Translate', exact: true });
  const action = (name) => dock.getByRole('button', { name, exact: true });
  const translate = action('一键翻译'),
    ai = action('AI 阅读'),
    options = action('设置');
  await hub.waitFor();
  assert.equal(await dock.count(), 1);
  assert.equal(await translate.isVisible(), false);
  const edge = page.viewportSize().width;
  const tucked = await hub.boundingBox();
  assert.ok(tucked.width < 44 && tucked.width === tucked.height, 'Compact circular hub');
  assert.equal(tucked.x + tucked.width / 2, edge, 'Half of the idle hub is offscreen');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), edge);
  await dock.evaluate((host) => {
    window.reveals = [];
    host.shadowRoot.addEventListener('transitionstart', (event) => {
      if (event.propertyName === 'transform' && event.target.matches('nav button')) {
        window.reveals.push(event.target.getAttribute('aria-label'));
      }
    });
  });
  await page.mouse.move(edge - 1, tucked.y + tucked.height / 2);
  await options.waitFor();
  const settle = () =>
    dock
      .locator('button')
      .evaluateAll((buttons) =>
        Promise.all(
          buttons.flatMap((b) => b.getAnimations().map((a) => a.finished.then(() => true))),
        ),
      );
  await settle();
  const [home, top, middle, bottom] = await Promise.all(
    [hub, ai, translate, options].map((b) => b.boundingBox()),
  );
  assert.ok(home.x > 1200 && home.x + home.width < edge && home.y > 325 && home.y < 450);
  assert.deepEqual(await page.evaluate(() => window.reveals), ['AI 阅读', '一键翻译', '设置']);
  for (const button of [ai, translate, options]) {
    assert.equal(await button.innerText(), '');
    assert.equal(await button.locator('svg').count(), 1);
    const { width, height } = await button.boundingBox();
    assert.equal(width, height);
    assert.equal(await button.evaluate((el) => getComputedStyle(el).borderRadius), '50%');
  }
  assert.ok(top.y + top.height < middle.y && middle.y + middle.height < bottom.y);
  assert.ok(
    middle.x + middle.width < top.x + top.width - 20 &&
      middle.x + middle.width < bottom.x + bottom.width - 20,
  );
  assert.ok(Math.abs(middle.y - home.y) < 5);
  await page.screenshot({ path: '.test-output/dock.png' });
  for (const box of [top, home, middle, home, bottom, home]) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 12 });
    assert.equal(await hub.getAttribute('aria-expanded'), 'true');
  }
  await translate.evaluate((button) => button.click());
  await page.mouse.move(500, 100);
  await translate.waitFor({ state: 'hidden' });
  await settle();
  assert.deepEqual(await hub.boundingBox(), tucked);
  assert.equal(calls.length, before);
  console.log(
    'PASS · half-hidden hub, counterclockwise icon sequence, pointer paths and idle privacy',
  );
  const busy = dock.locator('button[aria-busy="true"]');
  const complete = dock.locator('button[aria-description="双语阅读"]');
  const release = holdTranslation();
  try {
    await dock.hover();
    await translate.click();
    await busy.waitFor();
    assert.equal(await hub.getAttribute('aria-description'), '翻译中');
    assert.ok(
      await busy.evaluate((el) =>
        el
          .getAnimations({ subtree: true })
          .some((a) => a.effect.getTiming().iterations === Infinity),
      ),
      'Animated progress on the icon',
    );
    assert.equal(await page.locator('seven-status').count(), 0);
    await page.mouse.move(10, 10);
    await settle();
    assert.equal(await hub.getAttribute('aria-expanded'), 'false');
    assert.deepEqual(await busy.boundingBox(), home, 'Full hub remains visible during translation');
    await page.screenshot({ path: '.test-output/busy.png' });
  } finally {
    release();
  }
  await page.getByText('上次修订于三个月前。', { exact: true }).waitFor();
  await complete.waitFor();
  assert.equal(await hub.getAttribute('aria-busy'), 'false');
  assert.equal(await page.locator('seven-status').count(), 0);
  await settle();
  assert.deepEqual(await complete.boundingBox(), tucked, 'Hub tucks back after translation');
  console.log('PASS · full loading ring while busy, tucked completion badge');
  const pageId = await worker.evaluate(
    async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0].id,
  );
  const translated = await page.getByText('上次修订于三个月前。', { exact: true }).elementHandle();
  await settings.bringToFront();
  await settings.getByRole('link', { name: '阅读偏好' }).click();
  const showDock = settings.getByRole('checkbox', { name: /网页悬浮按钮/ });
  const save = settings.getByRole('button', { name: '保存偏好' });
  await showDock.uncheck();
  await save.click();
  await dock.waitFor({ state: 'detached' });
  const badge = async (text) => {
    let actual;
    for (let i = 0; i < 20; i++) {
      actual = await worker.evaluate((id) => chrome.action.getBadgeText({ tabId: id }), pageId);
      if (actual === text) return;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    assert.equal(actual, text);
  };
  await badge('✓');
  assert.equal(
    await translated.evaluate((el) => el.isConnected),
    true,
    'Hiding the icon should preserve existing translations',
  );
  await showDock.check();
  await save.click();
  await page.bringToFront();
  await dock.hover();
  await complete.waitFor();
  await badge('');
  const restore = action('恢复原文');
  assert.equal(await restore.innerText(), '');
  await restore.click();
  await dock.locator('button[aria-pressed="false"]').waitFor();
  assert.equal(await hub.getAttribute('aria-busy'), 'false');
  await page.getByText('上次修订于三个月前。', { exact: true }).waitFor({ state: 'detached' });
  const opened = worker.evaluate(
    () =>
      new Promise((resolve) => {
        const open = chrome.sidePanel.open;
        chrome.sidePanel.open = function (params) {
          chrome.sidePanel.open = open;
          const outcome = chrome.sidePanel.open(params);
          outcome.then(
            () => resolve(true),
            (e) => resolve(e.message),
          );
          return outcome;
        };
      }),
  );
  await dock.hover();
  await ai.click();
  assert.equal(await opened, true);
  await reading.goto(base + '/panel.html');
  await reading.locator('#title').getByText('The quiet work of attention').waitFor();
  await reading.getByRole('button', { name: '总结本页' }).click();
  await reading.getByText(/设计应当尊重读者/).waitFor();
  assert.doesNotMatch(calls.at(-1).input.text, /一键翻译|AI 阅读|Seven Translate|设置/);
  await reading.close();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await hub.focus();
  await hub.press('Enter');
  await translate.waitFor();
  assert.equal(await translate.evaluate((b) => b.getAnimations().length), 0);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');
  await translate.waitFor({ state: 'hidden' });
  await dock.hover();
  await options.click();
  await settings.waitForFunction(() => document.visibilityState === 'visible');
  await settings.getByRole('link', { name: '阅读偏好' }).click();
  await showDock.uncheck();
  await save.click();
  await dock.waitFor({ state: 'hidden' });
  await page.reload();
  await page.waitForLoadState('load');
  assert.equal(await dock.isVisible(), false);
  await showDock.check();
  await save.click();
  await hub.waitFor();
  await page.bringToFront();
  await page.evaluate(() => document.body.replaceChildren());
  await dock.hover();
  await translate.click();
  await dock.locator('button[aria-description="暂未识别到可翻译的段落"]').waitFor();
  assert.equal(await page.locator('seven-status').count(), 0);
  const resume = holdTranslation();
  try {
    await page.evaluate(() => {
      const p = document.createElement('p');
      p.innerText = 'A new paragraph on the empty page.';
      document.body.append(p);
    });
    await busy.waitFor();
    assert.equal(await busy.evaluate((el) => el.getAnimations({ subtree: true }).length), 0);
    await dock.hover();
    await action('恢复原文').click();
  } finally {
    resume();
  }
  await dock.locator('button[aria-pressed="false"][aria-busy="false"]').waitFor();

  const count = calls.length;
  await dock.hover();
  await options.waitFor();
  await page.mouse.move(home.x + 18, home.y + 12);
  await page.mouse.down();
  await page.mouse.move(1080, 194, { steps: 8 });
  const dragged = await hub.boundingBox();
  assert.equal(dragged.y, 182, 'Vertical dragging keeps the original grab point');
  assert.equal(dragged.x, home.x, 'Dragging is constrained to the right edge');
  assert.equal(await translate.isVisible(), false);
  await page.mouse.up();
  await page.mouse.move(50, 50);
  assert.deepEqual(await hub.boundingBox(), { ...tucked, y: 182 });
  assert.equal(calls.length, count);
  console.log('PASS · vertical drag, pointer capture, no accidental action');
  const other = await browser.newPage();
  await other.route('**/*', (route) => route.fulfill({ contentType: 'text/html', body: html }));
  await other.goto('https://second.seven.invalid/story');
  const otherDock = other.locator('seven-dock');
  await otherDock.waitFor();
  assert.equal((await otherDock.boundingBox()).y, 182, 'New sites share the last drop');
  await other.setViewportSize({ width: 960, height: 600 });
  assert.equal((await otherDock.boundingBox()).y, 132, 'Relative placement after resizing');
  await other.mouse.move(959, 150);
  await other.mouse.down();
  await other.mouse.move(920, 450, { steps: 6 });
  await other.mouse.up();
  await page.waitForFunction(
    () => document.querySelector('seven-dock')?.getBoundingClientRect().y === 582,
  );
  await other.reload();
  await otherDock.waitFor();
  assert.equal((await otherDock.boundingBox()).y, 432, 'Reload uses the latest drop');
  await other.close();
  assert.equal(calls.length, count);
  console.log('PASS · shared position on new and existing pages, resize and reload');
  await page.close();
  console.log(
    'PASS · floating translation, restore, native panel and summary, settings, reduced motion and visibility',
  );
}
