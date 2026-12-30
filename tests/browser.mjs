import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, cp, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { checkLayout } from './layout.mjs';
import { checkDock } from './dock.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
// Chrome's native permission sheet needs an interactive session. Pregrant the local and intercepted fixtures in a test copy.
const root = resolve('.test-output/extension');
await cp('extension', root, { recursive: true });
const manifest = JSON.parse(await readFile(root + '/manifest.json'));
manifest.host_permissions = [
  'http://127.0.0.1/*',
  'https://model.seven.invalid/*',
  'https://x.com/*',
  'https://github.com/*',
];
await writeFile(root + '/manifest.json', JSON.stringify(manifest));
const calls = [];
let translationGate;
function holdTranslation() {
  const gate = Promise.withResolvers();
  translationGate = gate.promise;
  return () => {
    translationGate = undefined;
    gate.resolve();
  };
}
let corruptOnce = true;
const mock = createServer(async (req, res) => {
  if (req.url === '/v1/chat/completions' && req.method === 'POST') {
    let body = '';
    for await (const chunk of req) body += chunk;
    const { model, messages, reasoning_effort } = JSON.parse(body);
    const input = JSON.parse(messages[1].content);
    calls.push({ model, input, rule: messages[0].content, effort: reasoning_effort });
    res.setHeader('content-type', 'application/json');
    if (req.headers.authorization !== 'Bearer local-fixture') {
      res.writeHead(401);
      res.end('{}');
      return;
    }
    if (model === 'region-fixture') {
      res.writeHead(403);
      res.end(
        JSON.stringify({
          error: {
            code: 'unsupported_country_region_territory',
            type: 'request_forbidden',
            message: 'Country, region, or territory not supported',
          },
        }),
      );
      return;
    }
    let content = 'OK';
    if (input.text && input.title)
      content = input.question
        ? '原文第二段举了双语阅读的例子。'
        : '设计应当尊重读者的注意力。\n\n• 减少界面干扰。\n• 保持段落对照。';
    if (input.text && !input.title) content = 'attention 在这里指读者的注意力。';
    const words = {
      'How to turn a stack of research notes into a story worth reading':
        '怎样把一摞研究笔记写成引人入胜的故事',
      'Learn how to tell a clearer story with a few simple changes to the chart.':
        '简单调整几处图表，就能把故事讲得更清楚。',
      'The quiet work of attention': '专注，于无声处',
      'Last revised 3 months ago.': '上次修订于三个月前。',
      'Every interface asks for a small piece of our attention. A quiet one gives some of it back.':
        '每个界面都会占用我们一点注意力。简洁的界面，会把其中一部分还给我们。',
      'Consider the reading experience. When a translation appears next to the original, the reader can keep their place and stay with the idea.':
        '以阅读为例。译文紧随原文出现，读者就能顺着原来的位置读下去，思路也能连贯。',
      'Design begins with a question. What would make the next moment of reading feel effortless?':
        '设计始于一个问题。怎样让读者轻松地读下去？',
      'Run ⟦0⟧ to prepare the example.': '运行 ⟦0⟧ 准备示例。',
    };
    if (input.items && translationGate) await translationGate;
    if (input.items)
      content = JSON.stringify({ translations: input.items.map((t) => words[t] || '译文 ' + t) });
    if (input.items?.includes('Recover this paragraph.') && corruptOnce) {
      corruptOnce = false;
      content = '{"translations":[]}';
    }
    res.end(JSON.stringify({ choices: [{ message: { content } }] }));
    return;
  }
  res.setHeader('content-type', 'text/html; charset=UTF-8');
  res.end(await readFile('tests/article.html', 'utf8'));
});
await new Promise((resolve, reject) => mock.once('error', reject).listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + mock.address().port;
// The proxy records CONNECT destinations and never forwards any traffic.
const tunnels = new Set();
const proxy = createServer((req, res) => res.writeHead(502).end());
proxy.on('connect', (req, socket) => {
  // Chrome may reset a rejected tunnel while we are closing the socket.
  socket.on('error', (error) => {
    if (error.code !== 'ECONNRESET') throw error;
  });
  tunnels.add(req.url);
  socket.end('HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
});
await new Promise((resolve, reject) => proxy.once('error', reject).listen(0, '127.0.0.1', resolve));
const profile = await mkdtemp(resolve(tmpdir(), 'seven-tests-'));
const errors = [];
async function launch() {
  const browser = await chromium.launchPersistentContext(profile, {
    headless: true,
    channel: 'chromium',
    viewport: { width: 1280, height: 800 },
    args: [
      '--proxy-server=http://127.0.0.1:' + proxy.address().port,
      '--disable-extensions-except=' + root,
      '--load-extension=' + root,
    ],
  });
  browser.setDefaultTimeout(5500);

  browser.on('weberror', (error) => {
    errors.push(error.error().message);
    console.log(error.error());
  });
  return browser;
}
let browser;
try {
  browser = await launch();
  const worker = browser.serviceWorkers()[0] || (await browser.waitForEvent('serviceworker'));
  const base = worker.url().split('/worker.js')[0];
  let settings = browser.pages()[0];
  await settings.goto(base + '/options.html');
  await settings.getByText('等待连接').waitFor();
  assert.equal(await settings.locator('#model').inputValue(), 'gpt-6-luna');
  await settings.screenshot({ path: '.test-output/service.png' });
  await settings.locator('#provider').selectOption('custom');
  await settings.locator('#base').fill('https://model.seven.invalid/v1');
  await settings.locator('#model').fill('proxy-fixture');
  await settings.locator('#key').fill('local-fixture');
  await settings.locator('#consent').check();
  await settings.locator('#saveService').click();
  await settings.getByText(/无法连接服务/).waitFor();
  assert.ok(
    tunnels.has('model.seven.invalid:443'),
    'Expected HTTPS CONNECT through the configured Chrome proxy',
  );
  console.log('PASS · model request follows Chrome proxy settings');
  await settings.getByText(/跟随 Chrome 的代理/).waitFor();
  await settings.locator('#base').fill(origin + '/v1');
  await settings.locator('#model').fill('demo-model');
  await settings.locator('#key').fill('local-fixture');
  await settings.locator('#consent').check();
  await settings.locator('#model').fill('region-fixture');
  await settings.locator('#saveService').click();
  await settings.locator('#status').waitFor({ state: 'visible' });
  assert.match(await settings.locator('#status').innerText(), /地区.*403/);
  assert.equal(await settings.locator('#state').innerText(), '等待连接');
  assert.equal(await settings.locator('#key').inputValue(), 'local-fixture');
  console.log('PASS · regional HTTP 403 keeps the form, explains the cause and permits retry');
  await settings.locator('#model').fill('demo-model');
  await settings.locator('#saveService').click();
  await settings.getByText(/连接成功/).waitFor();
  console.log(await settings.locator('#status').innerText());
  assert.equal(await settings.locator('#state').innerText(), '已连接 · demo-model');
  assert.deepEqual(calls[0].input, { message: 'OK' });
  assert.ok(!tunnels.has('127.0.0.1:' + mock.address().port));
  console.log('PASS · connection with explicit consent to loopback while proxy is enabled');
  await checkLayout(browser, calls);
  await checkDock(browser, worker, base, settings, calls, holdTranslation);
  const popup = await browser.newPage();
  let article = await browser.newPage();
  await article.goto(origin + '/essay');
  await popup.goto(base + '/popup.html');
  await popup.locator('#rule').waitFor({ state: 'visible' });
  await popup.locator('body').screenshot({ path: '.test-output/popup.png' });
  await popup.getByRole('button', { name: /双语翻译/ }).click();
  await article.getByText('上次修订于三个月前。', { exact: true }).waitFor();
  assert.equal(await article.locator('time').innerText(), '3 months ago');
  assert.equal(await article.locator('code').innerText(), 'npm run build');
  await article.getByText('运行 npm run build 准备示例。', { exact: true }).waitFor();
  assert.doesNotMatch(JSON.stringify(calls), /privateCode|Private draft|Hidden field|Essays/);
  await article.screenshot({ path: '.test-output/bilingual.png' });
  console.log('PASS · bilingual paragraphs, code, relative dates and exclusions');
  await article.evaluate(() => {
    const article = document.querySelector('article');
    article.insertAdjacentHTML('beforeend', '<p id="live">First new paragraph.</p>');
  });
  await article.getByText('译文 First new paragraph.', { exact: true }).waitFor();
  await article.locator('#live').evaluate((el) => {
    el.firstChild.nodeValue = 'Edited paragraph.';
  });
  await article.getByText('译文 Edited paragraph.', { exact: true }).waitFor();
  assert.equal(
    await article
      .locator('#live')
      .innerText()
      .then((s) => s.match(/译文/g).length),
    1,
  );
  await article.locator('#live').evaluate((el) => el.remove());
  const restored = await browser.newPage();
  await article.bringToFront();
  await restored.goto(base + '/popup.html');
  await restored.getByRole('button', { name: /恢复原文/ }).click();
  await article.getByText('上次修订于三个月前。', { exact: true }).waitFor({ state: 'detached' });
  assert.equal(await article.locator('main span').count(), 0);
  assert.equal(await article.locator('a').getAttribute('href'), '#reading');
  console.log('PASS · live edits, one translation per paragraph and restoration');
  const launcher = await browser.newPage();
  await article.bringToFront();
  await launcher.goto(base + '/popup.html');
  const closed = launcher.waitForEvent('close');
  await launcher.getByRole('button', { name: /AI 阅读/ }).click();
  await closed;
  console.log('PASS · Chrome accepted the native side panel open request');
  const panel = await browser.newPage();
  await panel.setViewportSize({ width: 390, height: 780 });
  await article.bringToFront();
  await panel.goto(base + '/panel.html');
  await panel.getByRole('button', { name: '总结本页' }).click();
  await panel.getByText(/设计应当尊重读者/).waitFor();
  assert.match(calls.at(-1).input.text, /3 months ago/);
  assert.doesNotMatch(calls.at(-1).input.text, /Hidden field|Private draft|privateCode/);
  await panel.getByRole('textbox').fill('文中举了什么例子？');
  await panel.getByRole('textbox').press('Enter');
  await panel.getByText('原文第二段举了双语阅读的例子。').waitFor();
  assert.equal(calls.at(-1).input.question, '文中举了什么例子？');
  assert.match(JSON.stringify(calls.at(-1).input.history), /设计应当尊重读者/);
  await panel.screenshot({ path: '.test-output/panel.png' });
  console.log('PASS · summary and follow-up grounded in current page');
  await settings.bringToFront();
  await panel.getByText('原文第二段举了双语阅读的例子。').waitFor({ state: 'detached' });
  await settings.getByRole('link', { name: '阅读偏好' }).click();
  await settings.screenshot({ path: '.test-output/reading.png' });
  await settings.getByRole('link', { name: '术语表' }).click();
  await settings.locator('#termsText').fill('attention = 专注力\nUnusedTerm = 无关词');
  await settings.getByRole('button', { name: '保存术语' }).click();
  await settings.getByText('术语表已保存。').waitFor();
  const rule = await browser.newPage();
  await article.bringToFront();
  await rule.goto(base + '/popup.html');
  await rule.locator('#auto').check();
  await article.getByText('上次修订于三个月前。', { exact: true }).waitFor();
  assert.match(calls.at(-1).rule, /专注力/);
  assert.doesNotMatch(calls.at(-1).rule, /UnusedTerm/);
  await article.reload();
  await article.getByText('上次修订于三个月前。', { exact: true }).waitFor();
  await article.locator('h1').dblclick({ position: { x: 53, y: 22 } });
  const choice = article.locator('seven-selection');
  await choice.waitFor();
  await choice.click();
  await article.locator('seven-note').waitFor();
  await article.waitForFunction(
    () => document.querySelector('seven-note')?.getBoundingClientRect().height > 60,
  );
  assert.equal(calls.at(-1).input.text.toLowerCase(), 'the');
  console.log('PASS · tab isolation, glossary, automatic translation and inline explanation');
  async function fixture(url, body) {
    const action = await browser.newPage();
    const tab = await browser.newPage();
    await tab.route('**/*', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><html><body>' + body + '</body></html>',
      }),
    );
    await tab.goto(url);
    await action.goto(base + '/popup.html');
    await action.getByRole('button', { name: /双语翻译/ }).click();
    return tab;
  }
  const feed = await fixture(
    'https://x.com/home',
    '<main><article><div data-testid="tweetText" lang="en">Keep focus.</div><div data-testid="tweetText">Quoted example.</div><button>Bookmark</button></article><div data-testid="tweetText">已经是中文了</div></main>',
  );
  await feed.getByText('译文 Keep focus.').waitFor();
  await feed.getByText('译文 Quoted example.').waitFor();
  assert.equal(await feed.locator('main span').count(), 2);
  assert.ok(calls.some((c) => c.input.context?.quote === 'Quoted example.'));
  const xRead = await fixture(
    'https://x.com/example/article/123',
    `<title>How designers read | X</title>
    <main aria-hidden="true"><div data-testid="tweetText">Background timeline</div></main>
    <div role="dialog"><div>
      <h1 data-article-part="title">How designers read</h1>
      <div data-article-part="byline">Author metadata</div>
      <div data-article-part="body"><div class="x-article-body">
        <p>Try <a href="#notes">these notes</a> before reading.</p>
        <h2>First impressions</h2>
        <blockquote><p>Read one paragraph at a time.</p></blockquote>
        <p hidden>Hidden draft</p>
      </div>
    </div></div></div>`,
  );
  await xRead
    .getByText(/暂未识别到可翻译的段落|译文 Try these notes before reading/)
    .first()
    .waitFor();
  assert.equal(
    await xRead.getByText('暂未识别到可翻译的段落').count(),
    0,
    'X article reader should find translatable paragraphs',
  );
  await xRead.getByText('译文 Try these notes before reading.', { exact: true }).waitFor();
  await xRead.getByText('译文 First impressions', { exact: true }).waitFor();
  await xRead.getByText('译文 Read one paragraph at a time.', { exact: true }).waitFor();
  assert.equal(await xRead.getByRole('heading', { name: /译文 How designers read/ }).count(), 1);
  assert.equal(await xRead.locator('[data-article-part] [data-seven-translate]').count(), 4);
  assert.equal(await xRead.getByRole('link').getAttribute('href'), '#notes');
  assert.doesNotMatch(JSON.stringify(calls), /Background timeline|Author metadata|Hidden draft/);
  console.log('PASS · X article title, paragraph with link, heading and quote');
  await xRead.locator('.x-article-body').evaluate((body) => {
    body.insertAdjacentHTML('beforeend', '<p>Later in the article.</p>');
  });
  await xRead.getByText('译文 Later in the article.', { exact: true }).waitFor();
  const xPanel = await browser.newPage();
  await xRead.bringToFront();
  await xPanel.goto(base + '/panel.html');
  await xPanel.getByRole('button', { name: '总结本页' }).click();
  await xPanel.getByText(/设计应当尊重读者|当前页面暂未识别到正文/).waitFor();
  assert.equal(
    calls.at(-1).input.text,
    [
      'How designers read',
      'Try these notes before reading.',
      'First impressions',
      'Read one paragraph at a time.',
      'Later in the article.',
    ].join('\n\n'),
  );
  const firstBatch = calls.find((c) => c.input.items?.includes('How designers read')).input;
  assert.ok(firstBatch.items.includes('First impressions'));
  assert.match(firstBatch.context.outline, /First impressions/);
  console.log('PASS · X article updates, grouped translation, outline and side panel summary');
  const xRich = await fixture(
    'https://x.com/example/status/456',
    `<main><article><div data-testid="twitterArticleReadView">
      <div data-testid="twitterArticleReadViewTitle">Working together</div>
      <div data-testid="longformRichTextComponent" contenteditable="false">
        <div class="longform-unstyled" data-block="true">
          <div class="public-DraftStyleDefault-block"><span data-text="true">Read the </span><a href="#ref"><span data-text="true">reference</span></a><span data-text="true"> first.</span></div>
        </div>
        <h2 class="longform-header-two" data-block="true">Next steps</h2>
        <ul><li data-block="true">Test the idea.</li></ul>
        <pre data-block="true">Internal script</pre>
      </div>
    </div></article></main>`,
  );
  await xRich
    .getByText(/暂未识别到可翻译的段落|译文 Working together/)
    .first()
    .waitFor();
  assert.equal(
    await xRich.getByText('暂未识别到可翻译的段落').count(),
    0,
    'X rich text article should translate',
  );
  await xRich.getByText('译文 Read the reference first.', { exact: true }).waitFor();
  await xRich.getByText('译文 Test the idea.', { exact: true }).waitFor();
  await xRich.getByText('译文 Next steps', { exact: true }).waitFor();
  assert.equal(await xRich.locator('article [data-seven-translate]').count(), 4);
  assert.doesNotMatch(JSON.stringify(calls), /Internal script/);
  console.log('PASS · X rich text article and list in a post');
  const github = await fixture(
    'https://github.com/example/fixture',
    '<main><article class="markdown-body"><h1>Getting started</h1><p>Build the package.</p><pre>Internal build script</pre><ul><li>Run a local server.<ul><li>Open the browser.</li></ul></li></ul></article></main>',
  );
  await github.getByText('译文 Build the package.').waitFor();
  await github.getByText('译文 Open the browser.').waitFor();
  await github.getByText('译文 Run a local server.').waitFor();
  assert.doesNotMatch(JSON.stringify(calls), /Internal build script|Bookmark|已经是中文/);
  console.log('PASS · X posts and quoted context, GitHub README and nested lists');
  await github
    .locator('.markdown-body')
    .evaluate((el) => el.insertAdjacentHTML('beforeend', '<p>Recover this paragraph.</p>'));
  const retry = github.locator('seven-dock').getByRole('button', { name: '重试', exact: true });
  await retry.waitFor();
  assert.equal(await github.locator('seven-status').count(), 0);
  await retry.hover();
  await github.getByRole('button', { name: '恢复原文' }).waitFor();
  await retry.click();
  await github.getByText('译文 Recover this paragraph.').waitFor();
  await github.locator('seven-dock button[aria-description="双语阅读"]').waitFor();
  await github
    .locator('.markdown-body')
    .evaluate((el) =>
      el.insertAdjacentHTML('beforeend', '<p style="margin-top:4000px">A distant paragraph.</p>'),
    );
  await github
    .locator('.markdown-body')
    .evaluate((el) => el.insertAdjacentHTML('afterbegin', '<p>New visible text.</p>'));
  await github.getByText('译文 New visible text.').waitFor();
  assert.ok(!calls.some((c) => c.input.items?.includes('A distant paragraph.')));
  await github.getByText('A distant paragraph.', { exact: true }).scrollIntoViewIfNeeded();
  await github.getByText('译文 A distant paragraph.').waitFor();
  console.log('PASS · invalid response, retry and on-demand scrolling');
  const safe = await fixture(
    'https://github.com/example/privacy',
    '<main class="markdown-body"><p>Public text.<span style="display:none">Hidden child</span></p><p>Plain text.</p></main>',
  );
  await safe.getByText('译文 Plain text.').waitFor();
  assert.doesNotMatch(JSON.stringify(calls.at(-1).input), /Hidden child/);
  await settings.bringToFront();
  await settings.getByRole('link', { name: 'AI 服务' }).click();
  await settings.getByRole('button', { name: '编辑 demo-model' }).click();
  await settings.locator('#key').fill('incorrect-key');
  await settings.locator('#consent').check();
  await settings.locator('#saveService').click();
  await settings.getByText(/密钥无效/).waitFor();
  assert.equal(await settings.locator('#state').innerText(), '已连接 · demo-model');
  assert.doesNotMatch(await settings.locator('#status').innerText(), /incorrect-key|local-fixture/);
  console.log('PASS · hidden inline content and connection failure');
  const longRead = await fixture(
    'https://github.com/example/guide',
    '<main><article class="markdown-body"><h1>Model internals</h1><p>The word attention means something specific here.</p><h2 style="margin-top:3500px">Attention in transformer models</h2><p>Token weights.</p></article></main>',
  );
  await longRead.getByText('译文 Model internals').waitFor();
  assert.match(JSON.stringify(calls.at(-1).input.context), /Attention in transformer models/);
  assert.deepEqual(calls.at(-1).input.items, [
    'Model internals',
    'The word attention means something specific here.',
  ]);
  console.log('PASS · article outline in context while translation remains lazy');
  assert.ok(calls.every((request) => request.effort === undefined));
  await settings.bringToFront();
  await settings.locator('#model').fill('gpt-6-luna');
  await settings.locator('#key').fill('local-fixture');
  await settings.locator('#remember').check();
  await settings.locator('#consent').check();
  await settings.locator('#saveService').click();
  await settings.getByText('已连接 · gpt-6-luna').waitFor();
  assert.equal(calls.at(-1).effort, undefined);
  const testURL = 'https://x.com/example/article/789';
  const testBody =
    '<title>Local test</title><div data-article-part="body"><p>Keep the links.</p><p>Example two.</p></div>';
  const shortRead = await fixture(testURL, testBody);
  await shortRead.getByText('译文 Keep the links.').waitFor();
  const luna = calls.at(-1);
  assert.equal(luna.model, 'gpt-6-luna');
  assert.equal(luna.effort, 'none');
  assert.deepEqual(luna.input.context, { title: 'Local test' });
  assert.ok(luna.rule.length < 340, 'Translation prompt should fit within 340 characters');
  await shortRead.bringToFront();
  await panel.reload();
  await panel.getByRole('button', { name: '总结本页' }).click();
  await panel.getByText(/设计应当尊重读者/).waitFor();
  assert.equal(calls.at(-1).model, 'gpt-6-luna');
  assert.equal(calls.at(-1).effort, undefined);
  console.log('PASS · Luna default, compact prompt and translation-specific reasoning');
  const translationCalls = () => calls.filter((c) => c.input.items && c.model === 'gpt-6-luna');
  const countBeforeRestart = translationCalls().length;
  await browser.close();
  browser = await launch();
  settings = browser.pages()[0];
  await settings.goto(base + '/options.html');
  await settings.getByText('已连接 · gpt-6-luna').waitFor();
  const again = await fixture(testURL, testBody);
  await again.getByText('译文 Example two.').waitFor();
  assert.equal(
    (await again.locator('seven-dock').boundingBox()).y,
    582,
    'Dock position survives browser restart',
  );
  assert.equal(
    translationCalls().length,
    countBeforeRestart,
    'Reopening the same article after a full browser restart should cost zero new requests',
  );
  const revised = await fixture(testURL, testBody.replace('Example two.', 'Revised example.'));
  await revised.getByText('译文 Keep the links.').waitFor();
  await revised.getByText('译文 Revised example.').waitFor();
  assert.deepEqual(translationCalls().at(-1).input.items, ['Revised example.']);
  console.log('PASS · cached translations survive browser restart and reuse unchanged paragraphs');
  const reread = async (body = testBody, url = testURL) => {
    const before = translationCalls().length;
    const page = await fixture(url, body);
    await page.getByText('译文 Example two.').waitFor();
    return translationCalls().length - before;
  };
  assert.equal(await reread(testBody.replace('Local test', 'Other context')), 1);
  assert.equal(
    await reread(
      testBody.replace('data-article-part="body"', 'class="markdown-body"'),
      'https://github.com/demo/ref',
    ),
    1,
  );
  assert.equal(await reread(), 0);
  await settings.bringToFront();
  await settings.getByRole('link', { name: '数据与隐私' }).click();
  const caching = settings.getByRole('checkbox', { name: /在本机缓存译文/ });
  assert.equal(await caching.isChecked(), true);
  await settings.getByRole('button', { name: '清空翻译缓存' }).click();
  await settings.getByText('已清空翻译缓存。').waitFor();
  assert.equal(await reread(), 1);
  assert.equal(await reread(), 0);
  await settings.bringToFront();
  await caching.uncheck();
  await settings.getByText('已关闭并清空翻译缓存。').waitFor();
  assert.equal(await reread(), 1);
  assert.equal(await reread(), 1);
  await settings.bringToFront();
  await settings.reload();
  await settings.getByText('已连接 · gpt-6-luna').waitFor();
  assert.equal(await caching.isChecked(), false);
  await caching.check();
  await settings.getByText('已开启翻译缓存。').waitFor();
  assert.equal(await reread(), 1);
  assert.equal(await reread(), 0);
  await settings.bringToFront();
  await settings.getByRole('link', { name: 'AI 服务' }).click();
  console.log('PASS · cache isolation by context and site, clear, opt-out and re-enable');
  article = await browser.newPage();
  await article.goto(origin + '/essay');
  await settings.bringToFront();
  settings.once('dialog', (dialog) => dialog.accept());
  await settings.locator('#disconnect').click();
  await settings.getByText('已断开连接。').waitFor();
  assert.equal(await settings.locator('#status').innerText(), '已断开连接。');
  await article.reload();
  const disconnected = await browser.newPage();
  await article.bringToFront();
  await disconnected.goto(base + '/popup.html');
  await disconnected.getByRole('button', { name: '连接 AI 服务', exact: true }).first().waitFor();
  assert.equal(await article.locator('main span').count(), 0);
  console.log('PASS · disconnect and return to onboarding');
  await settings.bringToFront();
  await settings.locator('#provider').selectOption('custom');
  await settings.locator('#base').fill(origin + '/v1');
  await settings.locator('#model').fill('gpt-6-luna');
  await settings.locator('#key').fill('local-fixture');
  await settings.locator('#consent').check();
  await settings.locator('#saveService').click();
  await settings.getByText('已连接 · gpt-6-luna').waitFor();
  assert.equal(await reread(), 1, 'Disconnect clears saved translations');
  console.log('PASS · disconnect removes cached translations');
  assert.deepEqual(errors, []);
  // Fixture for the saved OpenAI profile used by v0.1.3.
  await settings.evaluate(() => chrome.storage.local.remove('connections'));
  await settings.evaluate(() =>
    chrome.storage.local.set({
      service: {
        provider: 'openai',
        base: 'https://api.openai.com/v1',
        model: 'gpt-4.1-mini',
        remember: true,
      },
      storedKey: 'local-fixture',
      sites: [],
    }),
  );
  await browser.close();
  browser = await launch();
  settings = browser.pages()[0];
  await settings.goto(base + '/options.html');
  await settings.getByText(/已连接 · gpt-/).waitFor();
  await settings.getByRole('button', { name: '编辑 gpt-6-luna' }).click();
  assert.equal(await settings.locator('#model').inputValue(), 'gpt-6-luna');
  assert.equal(await settings.locator('#remember').isChecked(), true);
  assert.equal(await settings.locator('#key').inputValue(), '');
  assert.equal(await settings.locator('#base').inputValue(), 'https://api.openai.com/v1');
  await settings.getByRole('link', { name: '数据与隐私' }).click();
  await settings.screenshot({ path: '.test-output/cache.png' });
  console.log('PASS · previous OpenAI default upgrades with saved connection intact');
} finally {
  if (browser) await browser.close();
  proxy.close();
  mock.close();
  await rm(profile, { recursive: true, force: true });
}
