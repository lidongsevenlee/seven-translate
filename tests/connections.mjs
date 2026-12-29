import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const dir = await mkdtemp(join(tmpdir(), 'seven-connections-'));
const root = join(dir, 'extension');
await cp('extension', root, { recursive: true });
const file = join(root, 'manifest.json');
const manifest = JSON.parse(await readFile(file));
manifest.host_permissions = ['http://127.0.0.1/*'];
await writeFile(file, JSON.stringify(manifest));
const calls = [];
const failures = new Map();
const server = createServer(async (req, res) => {
  if (req.method === 'GET') {
    res.setHeader('content-type', 'text/html; charset=utf-8');
    const html =
      req.url === '/paired'
        ? '<p>A new paragraph /afterRemoval</p><p>Uncached text.</p>'
        : '<p>A new paragraph ' + req.url + '</p>';
    res.end('<title>English essay</title><main>' + html + '</main>');
    return;
  }
  let raw = '';
  for await (const chunk of req) raw += chunk;
  const { model, messages } = JSON.parse(raw);
  const input = JSON.parse(messages[1].content);
  const account = req.url.split('/')[1];
  const name =
    account === 'second' && req.headers.authorization === 'Bearer fixture-spare'
      ? 'spare'
      : account;
  const reply = (status, data) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data));
  };
  calls.push({ name, model, input });
  if (req.headers.authorization !== 'Bearer fixture-' + name)
    return reply(401, { error: { code: 'invalid_api_key' } });
  if (failures.has(name)) {
    const [status, code, type] = failures.get(name);
    return reply(status, { error: { code, type, message: 'private server detail' } });
  }
  const content = input.items
    ? JSON.stringify({ translations: input.items.map((t) => name + ' translated ' + t) })
    : input.message
      ? 'OK'
      : name + ' replied';
  reply(200, { choices: [{ message: { content } }] });
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
let browser, settings, base;
const errors = [];
async function launch() {
  browser = await chromium.launchPersistentContext(join(dir, 'profile'), {
    headless: true,
    channel: 'chromium',
    viewport: { width: 1280, height: 850 },
    args: [
      '--disable-extensions-except=' + root,
      '--load-extension=' + root,
      '--proxy-server=http://127.0.0.1:1',
    ],
  });
  browser.setDefaultTimeout(4500);
  browser.on('weberror', (e) => errors.push(e.error().message));
  const worker = browser.serviceWorkers()[0] || (await browser.waitForEvent('serviceworker'));
  base = worker.url().split('/worker.js')[0];
  settings = browser.pages()[0];
  await settings.goto(base + '/options.html');
}
const button = (name) => settings.getByRole('button', { name, exact: true });
const rows = () => settings.getByRole('listitem');
async function add(name, remember = true) {
  await settings.bringToFront();
  if (await rows().count()) await button('添加连接').click();
  await settings.locator('#provider').selectOption('custom');
  await settings.locator('#base').fill(origin + '/' + name + '/v1');
  await settings.locator('#model').fill(name);
  await settings.locator('#key').fill('fixture-' + name);
  await settings.locator('#remember').setChecked(remember);
  await settings.locator('#consent').check();
  await settings.locator('#saveService').click();
  await rows().filter({ hasText: name }).waitFor();
}
async function openArticle(slug) {
  const popup = await browser.newPage();
  const article = await browser.newPage();
  await article.goto(origin + '/' + slug);
  await popup.goto(base + '/popup.html');
  await popup.getByRole('button', { name: /双语翻译/ }).click();
  return article;
}
async function translate(slug, expected) {
  const page = await openArticle(slug);
  await page
    .getByText(expected + ' translated A new paragraph /' + slug, { exact: true })
    .waitFor();
  return page;
}
const route = () => calls.filter((c) => !c.input.message).map((c) => c.name);
try {
  await launch();
  await settings.getByText('等待连接').waitFor();
  await add('first');
  await add('second');
  await add('third', false);
  assert.equal(await rows().count(), 3);
  assert.match(await rows().first().innerText(), /first/);
  await button('上移 second').click();
  await settings.getByText('已连接 · second').waitFor();
  await settings.reload();
  await settings.getByText('已连接 · second').waitFor();
  assert.match(await rows().first().innerText(), /second/);
  await translate('ordered', 'second');
  await settings.bringToFront();
  const second = settings.getByRole('checkbox', { name: '启用 second', exact: true });
  await second.uncheck();
  await settings.getByText('已连接 · first').waitFor();
  await translate('disabled', 'first');
  assert.deepEqual(route(), ['second', 'first']);
  await settings.bringToFront();
  await second.check();
  await settings.getByText('已连接 · second').waitFor();
  await button('下移 second').click();
  await settings.getByText('已连接 · first').waitFor();
  await settings.screenshot({ path: '.test-output/connections.png' });
  console.log('PASS · add, order, disable and restore independent connections');
  calls.length = 0;
  failures.set('first', [429, 'insufficient_quota']);
  await translate('billing', 'second');
  assert.deepEqual(route(), ['first', 'second']);
  assert.deepEqual(calls[0].input, calls[1].input);
  await settings.getByText('已连接 · second').waitFor();
  await rows().first().getByText('计费暂停').waitFor();
  await translate('following', 'second');
  assert.deepEqual(route(), ['first', 'second', 'second']);
  await settings.bringToFront();
  await button('重新测试 first').click();
  await settings.getByText(/计费.*429/).waitFor();
  assert.equal(calls.at(-1).name, 'first');
  assert.equal(await settings.locator('#state').innerText(), '已连接 · second');
  failures.delete('first');
  await button('重新测试 first').click();
  await settings.getByText('已连接 · first').waitFor();
  await translate('recovered', 'first');
  console.log(
    'PASS · retry original request on billing failure, skip exhausted provider, verify recovery',
  );
  calls.length = 0;
  for (const [status, code] of [
    [429, 'rate_limit_exceeded'],
    [401, 'invalid_api_key'],
    [403, 'permission_denied'],
    [503, 'server_is_overloaded'],
  ]) {
    failures.set('first', [status, code]);
    const tab = await openArticle('other-' + status);
    await tab.getByRole('button', { name: '重试' }).waitFor();
    const retry = tab.locator('seven-dock').getByRole('button', { name: '重试' });
    assert.equal(await tab.locator('seven-status').count(), 0);
    const hint = await retry.getAttribute('aria-description');
    assert.match(hint, new RegExp(String(status)));
    assert.doesNotMatch(hint, /private server detail/);
  }
  assert.deepEqual(route(), ['first', 'first', 'first', 'first']);
  console.log(
    'PASS · rate limits, bad credentials, permissions and network service errors stay on the selected connection',
  );
  failures.delete('first');
  calls.length = 0;
  const panel = await browser.newPage();
  const essay = await browser.newPage();
  await essay.goto(origin + '/reader');
  await panel.goto(base + '/panel.html');
  await panel.getByRole('button', { name: '总结本页' }).click();
  await panel.getByText('first replied').waitFor();
  failures.set('first', [402]);
  failures.set('second', [429, 'credit_balance_exhausted', 'insufficient_quota']);
  await panel.getByRole('textbox').fill('Continue reading');
  await panel.getByRole('textbox').press('Enter');
  await panel.getByText('third replied').waitFor();
  assert.deepEqual(route(), ['first', 'first', 'second', 'third']);
  assert.equal(calls.at(-1).input.history.at(-1).text, 'first replied');
  await panel.getByText('first replied').waitFor();
  await settings.getByText('已连接 · third').waitFor();
  await settings.bringToFront();
  await settings.screenshot({ path: '.test-output/billing.png' });
  console.log(
    'PASS · 402 and structured 429 cascade across three connections with side panel history',
  );
  failures.set('third', [403, 'subscription_expired']);
  const exhausted = await openArticle('exhausted');
  await exhausted.getByText(/计费额度已用尽/).waitFor();
  await settings.getByText('暂无可用连接').waitFor();
  assert.deepEqual(route(), ['first', 'first', 'second', 'third', 'third']);
  await browser.close();
  await launch();
  await settings.getByText('暂无可用连接').waitFor();
  assert.equal(await rows().getByText('计费暂停').count(), 2);
  await rows().last().getByText('待补密钥').waitFor();
  failures.delete('second');
  await button('重新测试 second').click();
  await settings.getByText('已连接 · second').waitFor();
  await translate('afterRestart', 'second');
  assert.equal(calls.at(-1).name, 'second');
  await settings.bringToFront();
  settings.once('dialog', (d) => d.accept());
  await button('移除 first').click();
  await rows().filter({ hasText: 'first' }).waitFor({ state: 'detached' });
  await translate('afterRemoval', 'second');
  console.log(
    'PASS · all exhausted, persistent pauses, session key expiry and removing a single connection',
  );
  await settings.bringToFront();
  await button('添加连接').click();
  await settings.locator('#provider').selectOption('custom');
  await settings.locator('#base').fill(origin + '/second/v1');
  await settings.locator('#model').fill('second');
  await settings.locator('#name').fill('Backup key');
  await settings.locator('#key').fill('fixture-spare');
  await settings.locator('#consent').check();
  await settings.locator('#saveService').click();
  await rows().getByText('Backup key').waitFor();
  calls.length = 0;
  failures.set('second', [429, null, 'insufficient_quota']);
  const mixed = await openArticle('paired');
  await mixed.getByText('spare translated Uncached text.').waitFor();
  assert.deepEqual(route(), ['second', 'spare']);
  assert.deepEqual(calls[0].input.items, ['Uncached text.']);
  assert.deepEqual(calls[1].input.items, ['Uncached text.']);
  await mixed.getByText('second translated A new paragraph /afterRemoval').waitFor();
  await settings.getByText('已连接 · Backup key').waitFor();
  assert.equal(calls[0].model, calls[1].model);
  console.log(
    'PASS · two keys for the same model, missing session key skipped, cached text preserved',
  );
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.close();
  await rm(dir, { recursive: true, force: true });
}
