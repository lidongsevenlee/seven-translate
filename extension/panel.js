import { $, active, page, options, paint, request, status } from './ui.js';
let version = 0,
  history = [],
  busy = false,
  currentId,
  currentUrl;
const actions = document.querySelectorAll('#intro button,#send');
const pane = document.querySelector('main');
function lock(value) {
  busy = value;
  for (const btn of actions) btn.disabled = busy;
  $('question').disabled = busy;
}
function reset() {
  version++;
  history = [];
  lock(false);
  $('intro').hidden = false;
  $('question').value = '';
  $('history').replaceChildren();
  status('');
}
async function currentPage() {
  const tab = await active();
  if (tab?.id && !tab.url) {
    const info = await chrome.tabs
      .sendMessage(tab.id, { action: 'metadata' }, { frameId: 0 })
      .catch(() => null);
    if (info) return { ...tab, ...info };
  }
  return tab;
}
async function sync() {
  reset();
  const id = version;
  const [tab, { service, ready, connections }] = await Promise.all([
    currentPage(),
    request('state'),
  ]);
  if (id !== version) return;
  currentId = tab?.id;
  currentUrl = tab?.url;
  $('title').textContent = tab?.title || '请点击当前网页的 Seven Translate 图标';
  $('host').textContent = tab?.url ? new URL(tab.url).host : '等待当前页授权';
  $('provider').textContent = ready ? service.name || service.model : '请在设置中连接 AI';
  $('hint').textContent = '提问时发送正文节选，回答请结合原文核对。';
  if (!ready) {
    lock(true);
    status(
      connections.some((row) => row.enabled && row.exhausted)
        ? '计费已暂停，请在设置中添加连接或充值后重新测试。'
        : '点击右上角设置，连接 AI 服务。',
      true,
    );
  }
}
function entry(content, asReader = false, summary = false) {
  const div = document.createElement('div');
  div.className = asReader ? 'question' : 'answer';
  if (!asReader) {
    const title = document.createElement('b'),
      icon = document.createElement('i');
    icon.dataset.icon = 'spark';
    title.className = 'row';
    title.append(icon, summary ? '文章摘要' : 'Seven Translate');
    div.append(title);
    paint(div);
  }
  const body = document.createElement('span');
  body.textContent = content;
  div.append(body);
  $('history').append(div);
  return body;
}
async function send(question) {
  if (busy) return;
  const id = version;
  const type = question ? 'ask' : 'summary';
  status('');
  lock(true);
  let output;
  try {
    const tab = await currentPage();
    if (tab.id !== currentId || tab.url !== currentUrl) {
      await sync();
      return;
    }
    const doc = await page(tab.id, 'article');
    if (id !== version) return;
    if (!doc?.text) throw new Error('当前页面暂未识别到正文，请打开一篇文章后重试。');
    $('intro').hidden = true;
    $('question').value = '';
    const user = question || '总结本页';
    if (question) entry(question, true);
    output = entry('正在阅读…', false, !question);
    pane.scrollTop = pane.scrollHeight;
    const input = { ...doc, question, history: history.slice(-6) };
    const answer = await request(type, { input });
    if (id !== version) return;
    output.textContent = answer;
    output.scrollIntoView({ block: 'nearest' });
    history.push({ role: 'user', text: user }, { role: 'assistant', text: answer.slice(0, 2000) });
    $('hint').textContent = doc.truncated
      ? '基于正文前 24,000 字符回答，请核对原文。'
      : 'AI 回答可能有误，请核对原文。';
  } catch (e) {
    if (id !== version) return;
    if (output) {
      if (question) output.parentElement.previousElementSibling?.remove();
      output.parentElement.remove();
    }
    if (!history.length) {
      $('history').replaceChildren();
      $('intro').hidden = false;
    }
    if (question) $('question').value = question;
    status(e.message, true);
    pane.scrollTop = pane.scrollHeight;
  } finally {
    if (id === version) lock(false);
  }
}
$('summarize').onclick = () => send('');
$('clear').onclick = sync;
$('settings').onclick = () => options();
$('ask').onsubmit = (e) => {
  e.preventDefault();
  const v = $('question').value.trim();
  if (v) send(v);
};
$('question').onkeydown = (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    $('ask').requestSubmit();
  }
};
for (const b of document.querySelectorAll('.examples button'))
  b.onclick = () => send(b.textContent.trim());
chrome.tabs.onActivated.addListener(() => sync());
chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (
    tabId === currentId &&
    (change.url || change.status === 'loading' || change.status === 'complete')
  )
    sync();
});
chrome.storage.onChanged.addListener(({ connections }, area) => {
  if (area !== 'local' || !connections) return;
  const { oldValue = [], newValue = [] } = connections;
  const listChanged =
    oldValue.length !== newValue.length ||
    newValue.some((row, i) => row.id !== oldValue[i].id || row.enabled !== oldValue[i].enabled);
  if (listChanged) return void sync();
  // Preserve the current answer and history while billing switches the active provider.
  request('state')
    .then(({ service, ready }) => {
      $('provider').textContent = service?.name || service?.model || '暂无可用连接';
      if (!busy) lock(!ready);
    })
    .catch((e) => status(e.message, true));
});
sync().catch((e) => status(e.message, true));
