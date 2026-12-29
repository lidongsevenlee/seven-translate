import { $, request, status, paint } from './ui.js';
import { languages, providers, endpoint, parseTerms } from './config.js';
let current;
let timer;
function notify(text, error = false) {
  clearTimeout(timer);
  status(text, error);
  if (!error) timer = setTimeout(() => status(''), 3000);
}
function navigate() {
  const hash = location.hash.slice(1);
  const id = ['reading', 'terms', 'sites', 'privacy'].includes(hash) ? hash : 'service';
  document.querySelectorAll('section').forEach((el) => (el.hidden = el.id !== id));
  document
    .querySelectorAll('nav a')
    .forEach((a) => a.classList.toggle('active', a.hash === '#' + id));
  status('');
  window.scrollTo(0, 0);
}
function updateAddress() {
  $('consent').checked = false;
  $('key').value = '';
  try {
    const { origin, local } = endpoint($('base').value);
    $('recipient').textContent = origin;
    const reuse =
      editing?.configured && !editing.anonymous && endpoint($('base').value).base === editing.base;
    $('key').required = !local && !reuse;
    $('key').placeholder = reuse ? '已配置' : '粘贴 API Key';
    $('keyHint').textContent = reuse ? '沿用密钥时请留空' : local ? '本机可留空' : '';
  } catch {
    $('recipient').textContent = '所填服务商';
  }
}
function changeProvider() {
  const provider = $('provider').value;
  const [base, model] = providers[provider];
  $('base').readOnly = provider !== 'custom';
  $('base').value = base;
  $('model').value = model;
  updateAddress();
}
function preview() {
  const examples = [
    '一个好问题，能让我们换个角度看待熟悉的难题。',
    '一個好問題，能讓我們換個角度看待熟悉的難題。',
    'A good question can change how we view a familiar problem.',
    '良い問いは、見慣れた問題の見方を変えてくれる。',
    '좋은 질문은 익숙한 문제를 바라보는 방식을 바꿔 준다.',
    'Una buena pregunta puede cambiar cómo vemos un problema conocido.',
    'Une bonne question peut changer notre regard sur un problème familier.',
    'Eine gute Frage kann unseren Blick auf ein vertrautes Problem verändern.',
  ];
  $('translation').textContent = examples[$('target').selectedIndex];
  $('translation').className = $('prefs').elements.look.value;
}
function showSites(sites) {
  $('siteList').replaceChildren();
  if (!sites.length) $('siteList').textContent = '还未启用自动翻译。';
  for (const origin of sites) {
    const row = document.createElement('div');
    row.className = 'site spread';
    const remove = document.createElement('button');
    remove.className = 'icon';
    remove.dataset.icon = 'trash';
    remove.title = '移除 ' + origin;
    remove.onclick = async () => {
      try {
        showSites(await request('site', { origin, enabled: false }));
        notify('已移除网站');
      } catch (e) {
        notify(e.message, true);
      }
    };
    row.append(origin, remove);
    $('siteList').append(row);
  }
  paint($('siteList'));
}
let editing;
function editConnection(row) {
  editing = row;
  $('connect').hidden = false;
  $('cancelEdit').hidden = !current.connections.length;
  $('formHeading').textContent = row
    ? '编辑连接'
    : current.connections.length
      ? '添加连接'
      : '连接模型';
  $('provider').value = row?.provider || 'openai';
  changeProvider();
  $('name').value = row?.name || '';
  $('remember').checked = !!row?.remember;
  if (row) {
    $('model').value = row.model;
    $('base').value = row.base;
    updateAddress();
  }
}
function dismissEdit() {
  $('key').value = '';
  $('consent').checked = false;
  editing = undefined;
  $('connect').hidden = true;
}
function renderConnections(data) {
  const { service, ready, connections } = data;
  $('connection').classList.toggle('ready', ready);
  $('state').textContent = ready
    ? '已连接 · ' + (service.name || service.model)
    : connections.length
      ? '暂无可用连接'
      : '等待连接';
  $('priority').hidden = !connections.length;
  const list = $('connections');
  list.replaceChildren();
  connections.forEach((row, index) => {
    const currentRow = service?.id === row.id;
    const title = row.name || row.model;
    const li = document.createElement('li');
    li.classList.toggle('current', currentRow);
    li.classList.toggle('paused', !!row.exhausted);
    const rank = document.createElement('span');
    rank.className = 'rank';
    rank.textContent = index + 1;
    const details = document.createElement('div');
    details.className = 'details';
    const name = document.createElement('b');
    name.textContent = title;
    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = !row.enabled
      ? '已停用'
      : !row.configured
        ? '待补密钥'
        : row.exhausted
          ? '计费暂停'
          : currentRow
            ? '使用中'
            : '备用';
    const desc = document.createElement('small');
    desc.textContent = [
      row.name ? row.model : '',
      new URL(row.base).host,
      !row.configured
        ? '请编辑连接'
        : row.anonymous
          ? '本机免密'
          : row.remember
            ? '本机保存'
            : '当前会话',
    ]
      .filter(Boolean)
      .join(' · ');
    details.append(name, badge, desc);
    const controls = document.createElement('div');
    controls.className = 'controls';
    function add(label, fn, icon) {
      const btn = document.createElement('button');
      btn.title = label + ' ' + title;
      btn.setAttribute('aria-label', btn.title);
      btn.onclick = fn;
      if (icon) {
        btn.className = 'icon';
        btn.dataset.icon = icon;
      } else btn.textContent = label;
      controls.append(btn);
      return btn;
    }
    async function manage(action, enabled) {
      if (
        action === 'remove' &&
        !confirm('移除「' + title + '」并清空翻译缓存？移除最后一个连接时将清空自动翻译网站列表。')
      )
        return;
      try {
        for (const el of controls.children) el.disabled = true;
        await request('manage', { id: row.id, action, enabled });
        if (action === 'remove' && editing?.id === row.id) dismissEdit();
        await reloadConnections();
        if (action === 'retest') notify('测试通过，已恢复原优先级。');
      } catch (e) {
        await reloadConnections();
        notify(e.message, true);
      }
    }
    add('上移', () => manage('up'), 'up').disabled = index === 0;
    add('下移', () => manage('down'), 'down').disabled = index === connections.length - 1;
    if (row.exhausted && row.configured) add('重新测试', () => manage('retest'));
    add('编辑', () => {
      editConnection(row);
      $('connect').scrollIntoView({ block: 'nearest' });
    });
    add('移除', () => manage('remove'), 'trash').classList.add('delete');
    const enabled = document.createElement('input');
    enabled.type = 'checkbox';
    enabled.className = 'switch';
    enabled.setAttribute('aria-label', '启用 ' + title);
    enabled.checked = row.enabled;
    enabled.onchange = () => manage('enable', enabled.checked);
    controls.append(enabled);
    li.append(rank, details, controls);
    list.append(li);
  });
  paint(list);
}
async function reloadConnections() {
  current = await request('state');
  renderConnections(current);
  if (!current.connections.length && $('connect').hidden) editConnection();
  showSites(current.sites);
}
$('addConnection').onclick = () => {
  editConnection();
  $('connect').scrollIntoView({ block: 'nearest' });
};
$('cancelEdit').onclick = dismissEdit;

async function load() {
  current = await request('state');
  const { prefs, sites } = current;
  renderConnections(current);
  if (current.connections.length) dismissEdit();
  else editConnection();
  $('target').replaceChildren(...languages.map((s) => new Option(s, s)));
  $('target').value = prefs.target;
  $('prefs').elements.look.value = prefs.look;
  for (const id of ['context', 'selection', 'dock']) $(id).checked = prefs[id];
  $('cache').checked = prefs.cache;
  $('cache').disabled = false;
  $('tone').value = prefs.tone;
  $('termsText').value = prefs.terms.map(([a, b]) => a + ' = ' + b).join('\n');
  $('termsText').oninput();
  preview();
  showSites(sites);
}
$('provider').onchange = changeProvider;
$('base').oninput = updateAddress;
$('prefs').onchange = preview;
$('termsText').oninput = () => {
  $('count').textContent =
    $('termsText')
      .value.split('\n')
      .filter((s) => s.trim()).length + ' / 200';
};
$('connect').onsubmit = async (event) => {
  event.preventDefault();
  const button = $('saveService');
  try {
    const { base, pattern } = endpoint($('base').value);
    const id = editing?.id;
    const service = {
      name: $('name').value.trim(),
      base,
      model: $('model').value.trim(),
      provider: $('provider').value,
      key: $('key').value.trim(),
      remember: $('remember').checked,
    };
    status('');
    button.disabled = true;
    button.textContent = '正在测试…';
    if (!(await chrome.permissions.request({ origins: [pattern] })))
      throw new Error('需要接口所在网站的访问权限。');
    await request('connect', { service, id });
    await load();
    notify('连接成功，打开网页后点击 Seven Translate 即可使用。');
  } catch (e) {
    notify(e.message, true);
  } finally {
    button.disabled = false;
    button.textContent = '测试并保存';
  }
};
async function updateCache(enabled) {
  const toggle = $('cache');
  toggle.disabled = $('clearCache').disabled = true;
  try {
    if (enabled === undefined) {
      await request('clearCache');
      notify('已清空翻译缓存。');
    } else {
      await request('cache', { enabled });
      notify(enabled ? '已开启翻译缓存。' : '已关闭并清空翻译缓存。');
    }
  } catch (e) {
    if (enabled !== undefined) {
      const state = await request('state').catch(() => null);
      toggle.checked = state?.prefs.cache ?? !enabled;
    }
    notify(e.message, true);
  } finally {
    toggle.disabled = $('clearCache').disabled = false;
  }
}
$('cache').onchange = () => updateCache($('cache').checked);
$('clearCache').onclick = () => updateCache();
$('disconnect').onclick = async () => {
  if (!confirm('断开全部模型连接，并清除密钥、翻译缓存和自动翻译网站列表？')) return;
  try {
    await request('disconnect');
    await load();
    notify('已断开连接。');
  } catch (e) {
    notify(e.message, true);
  }
};
$('prefs').onsubmit = async (e) => {
  e.preventDefault();
  try {
    const patch = {
      target: $('target').value,
      look: $('prefs').elements.look.value,
      context: $('context').checked,
      selection: $('selection').checked,
      dock: $('dock').checked,
      tone: $('tone').value.trim(),
    };
    await request('prefs', { patch });
    notify('阅读偏好已保存。');
  } catch (e) {
    notify(e.message, true);
  }
};
$('glossary').onsubmit = async (e) => {
  e.preventDefault();
  try {
    await request('prefs', { patch: { terms: parseTerms($('termsText').value) } });
    notify('术语表已保存。');
  } catch (e) {
    notify(e.message, true);
  }
};
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.connections && current)
    reloadConnections().catch((e) => notify(e.message, true));
});
window.onhashchange = navigate;
navigate();
load().catch((e) => notify(e.message, true));
