import { languages, hostPattern } from './config.js';
import { $, active, options, page, request, status } from './ui.js';

$('settings').onclick = () => options('reading');
$('model').onclick = () => options();
$('terms').onclick = () => options('terms');
$('read').disabled = true;
function showError(e) {
  status(e.message, true);
}
async function open() {
  const [tab, state, commands] = await Promise.all([
    active(),
    request('state'),
    chrome.commands.getAll(),
  ]);
  $('target').replaceChildren(...languages.map((s) => new Option(s, s)));
  $('target').value = state.prefs.target;
  $('target').onchange = async () => {
    try {
      await request('prefs', { patch: { target: $('target').value } });
    } catch (e) {
      showError(e);
    }
  };
  $('model').textContent = state.ready ? state.service.name || state.service.model : '连接 AI 服务';
  $('model').classList.toggle('ready', state.ready);
  if (!state.ready) {
    $('translate').disabled = $('read').disabled = false;
    $('translate').onclick = $('read').onclick = () => options();
    $('action').textContent = '连接 AI 服务';
    if (state.connections.some((row) => row.enabled && row.exhausted))
      $('welcome').textContent = '计费已暂停，请添加连接或充值后重新测试。';
    $('welcome').hidden = false;
    return;
  }
  const result = await page(tab.id, 'status');
  $('read').disabled = false;
  $('read').onclick = async () => {
    try {
      await chrome.sidePanel.open({ windowId: tab.windowId });
      window.close();
    } catch (e) {
      showError(e);
    }
  };
  $('action').textContent = result.enabled ? '恢复原文' : '双语翻译';
  $('shortcut').textContent = commands.find((c) => c.name === 'translate')?.shortcut || '';
  $('translate').disabled = false;
  $('translate').onclick = async () => {
    try {
      await page(tab.id, 'toggle');
      window.close();
    } catch (e) {
      showError(e);
    }
  };
  if (!tab.url) return;
  const url = new URL(tab.url);
  if (url.protocol !== 'https:' && !['127.0.0.1', 'localhost'].includes(url.hostname)) return;
  $('rule').hidden = false;
  $('host').textContent = url.host;
  $('auto').checked = state.sites.includes(url.origin);
  $('auto').onchange = async () => {
    const enabled = $('auto').checked;
    $('auto').disabled = true;
    try {
      if (enabled && !(await chrome.permissions.request({ origins: [hostPattern(url)] })))
        throw new Error('需要此网站的访问权限。');
      await request('site', { origin: url.origin, enabled });
      if (enabled) {
        await page(tab.id, 'start');
        $('action').textContent = '恢复原文';
      }
      status(enabled ? '已启用网站自动翻译。' : '已关闭网站自动翻译。');
    } catch (e) {
      $('auto').checked = !enabled;
      showError(e);
    } finally {
      $('auto').disabled = false;
    }
  };
}
open().catch(showError);
