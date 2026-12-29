import { messagePage } from './tabs.js';
import { endpoint, hostPattern } from './config.js';
import { runAI, clearMemory, BillingError } from './ai.js';
import { clearTranslations, updateTranslations } from './cache.js';
import {
  state,
  changeConnections,
  publicState,
  connectionIndex,
  available,
  hasKey,
} from './connections.js';

const local = chrome.storage.local;
const extensionURL = chrome.runtime.getURL('');
const brand = chrome.runtime.getManifest().name;
async function release(pattern) {
  const { sites, connections } = await state();
  if (
    sites.some((site) => hostPattern(site) === pattern) ||
    connections.some((row) => hostPattern(row.base) === pattern)
  )
    return;
  if (chrome.runtime.getManifest().host_permissions?.includes(pattern)) return;
  await chrome.permissions.remove({ origins: [pattern] });
}
async function refreshReaders(action, data) {
  const tabs = await chrome.tabs.query({});
  await Promise.allSettled(
    tabs.filter((t) => t.id).map((t) => chrome.tabs.sendMessage(t.id, { action, ...data })),
  );
}
async function purgeCache() {
  clearMemory();
  try {
    await clearTranslations();
  } catch {
    throw new Error('本机翻译缓存清理失败，请重新打开 Seven Translate 后重试。');
  }
}
function unavailable(rows) {
  return rows.some((row) => row.enabled && row.exhausted)
    ? '可用连接的计费额度已用尽或已到期。请在设置中添加连接，或充值后重新测试。'
    : '请在设置中启用连接并补充密钥。';
}

async function routeRequest(task, input, snapshot, site) {
  // Limit each request to its original set of enabled destinations.
  const remaining = new Set(snapshot.connections.filter(available).map((row) => row.id));
  let current = snapshot;
  let partial;
  while (remaining.size) {
    const candidate = current.connections.find((row) => remaining.has(row.id) && available(row));
    if (!candidate) break;
    remaining.delete(candidate.id);
    try {
      return await runAI(task, input, candidate, snapshot.prefs, site, partial);
    } catch (error) {
      if (!(error instanceof BillingError)) throw error;
      partial = error.partial;
      await changeConnections((rows) => {
        const row = rows.find((row) => row.id === candidate.id);
        if (!row || row.exhausted || row.generation !== candidate.generation) return false;
        row.exhausted = true;
      });
      current = await state();
    }
  }
  throw new Error(unavailable(current.connections));
}

const badges = {
  idle: ['', '#101829', ''],
  busy: ['…', '#101829', '翻译中'],
  active: ['✓', '#07715b', '双语阅读'],
  empty: ['–', '#52647e', '暂未识别到可翻译的段落'],
  failed: ['!', '#ce4325', '翻译失败'],
};

async function handle(message, sender) {
  const { type } = message;
  // Open the panel while Chrome still has the click's user activation.
  if (['openPanel', 'openSettings', 'badge', 'dockPosition'].includes(type)) {
    if (sender.id !== chrome.runtime.id || !sender.tab || sender.frameId !== 0)
      throw new Error('请求来源无效。');
    if (type === 'dockPosition') {
      const dockPosition = message.input;
      if (!Number.isFinite(dockPosition) || dockPosition < 0 || dockPosition > 1)
        throw new Error('悬浮图标位置无效。');
      await local.set({ dockPosition });
      return refreshReaders('dockPosition', { dockPosition });
    }
    if (type === 'badge') {
      const tabId = sender.tab.id;
      if (!Object.hasOwn(badges, message.input)) return;
      const [text, color, label] = badges[message.input];
      await Promise.all([
        chrome.action.setBadgeText({ tabId, text }),
        chrome.action.setBadgeBackgroundColor({ tabId, color }),
        chrome.action.setTitle({ tabId, title: label ? brand + ' · ' + label : brand }),
      ]);
      return;
    }
    return type === 'openPanel'
      ? chrome.sidePanel.open({ windowId: sender.tab.windowId })
      : chrome.runtime.openOptionsPage();
  }
  const snapshot = await state();
  const { sites, prefs, ready, connections } = snapshot;
  const fromUI = sender.url?.startsWith(extensionURL);
  if (type === 'reader') {
    const { target, selection, context, look } = prefs;
    return {
      target,
      selection,
      dock: prefs.dock,
      dockPosition: snapshot.dockPosition,
      context,
      look,
      ready,
      auto:
        ready &&
        sites.includes(sender.origin) &&
        (await chrome.permissions.contains({ origins: [hostPattern(sender.origin)] })),
    };
  }
  if (['translate', 'explain', 'summary', 'ask'].includes(type)) {
    if (!ready) throw new Error(unavailable(connections));
    if (
      !fromUI &&
      (!sender.tab || sender.frameId !== 0 || !['translate', 'explain'].includes(type))
    )
      throw new Error('请求来源无效。');
    const input = message.input;
    if (JSON.stringify(input).length > 60000) throw new Error('本次内容过长，请缩短后重试。');
    if (type === 'translate' && (!Array.isArray(input.items) || input.items.length > 8))
      throw new Error('请减少每批翻译段落数。');
    const site = sender.tab?.incognito ? null : sender.origin;
    return routeRequest(type, input, snapshot, site);
  }
  if (!fromUI) throw new Error('请从 Seven Translate 面板执行此操作。');
  switch (type) {
    case 'state':
      return publicState(snapshot);
    case 'clearCache':
      return purgeCache();
    case 'cache': {
      const cache = message.enabled === true;
      await local.set({ prefs: { ...prefs, cache } });
      if (!cache) await purgeCache();
      return;
    }
    case 'prefs': {
      await local.set({ prefs: { ...prefs, ...message.patch } });
      const rerender = Object.entries(message.patch).some(
        ([key, value]) => !['dock', 'selection'].includes(key) && prefs[key] !== value,
      );
      if (rerender) clearMemory();
      await refreshReaders(rerender ? 'refresh' : 'display');
      return;
    }
    case 'connect': {
      const next = message.service;
      const { base, local: isLocal, pattern } = endpoint(next.base);
      const previous = message.id ? connections[connectionIndex(connections, message.id)] : null;
      if (!next.key && previous?.base === base) next.key = previous.key;
      if (!next.model || (!isLocal && !next.key)) throw new Error('请填写模型名称和密钥。');
      next.base = base;
      try {
        await runAI('test', { message: 'OK' }, next, prefs);
      } catch (error) {
        await release(pattern);
        throw error;
      }
      const row = {
        id: crypto.randomUUID(),
        name: next.name?.trim() || '',
        model: next.model,
        provider: next.provider,
        base,
        key: next.key || '',
        remember: !!next.remember,
        enabled: previous?.enabled ?? true,
        anonymous: isLocal && !next.key,
      };
      await changeConnections((rows) => {
        if (previous) {
          const index = connectionIndex(rows, previous.id);
          row.enabled = rows[index].enabled;
          rows[index] = row;
        } else rows.push(row);
      });
      clearMemory();
      if (previous && (previous.base !== base || previous.key !== row.key)) await purgeCache();
      if (previous && previous.base !== base) await release(hostPattern(previous.base));
      return;
    }
    case 'manage': {
      const { id, action } = message;
      const old = connections[connectionIndex(connections, id)];
      if (action === 'retest') {
        if (!hasKey(old)) throw new Error('请编辑连接，重新输入密钥。');
        await runAI('test', { message: 'OK' }, old, prefs);
      }
      await changeConnections((rows) => {
        const i = connectionIndex(rows, id);
        if (action === 'retest') {
          rows[i].exhausted = false;
          rows[i].generation = crypto.randomUUID();
        } else if (action === 'enable') rows[i].enabled = !!message.enabled;
        else if (action === 'remove') {
          rows.splice(i, 1);
          if (!rows.length) return { sites: [] };
        } else if (action === 'up' || action === 'down') {
          const j = action === 'up' ? i - 1 : i + 1;
          if (!rows[j]) return false;
          [rows[i], rows[j]] = [rows[j], rows[i]];
        } else throw new Error('无效的连接操作。');
      });
      clearMemory();
      if (action === 'remove') {
        await purgeCache();
        await release(hostPattern(old.base));
        if (!(await state()).connections.length)
          for (const site of sites) await release(hostPattern(site));
      }
      if (!(await state()).ready) await refreshReaders('stop');
      return;
    }
    case 'disconnect': {
      await changeConnections((rows) => {
        rows.length = 0;
        return { sites: [] };
      });
      await purgeCache();
      await refreshReaders('stop');
      const patterns = new Set([...sites, ...connections.map((row) => row.base)].map(hostPattern));
      for (const pattern of patterns) await release(pattern);
      return;
    }
    case 'site': {
      const origin = new URL(message.origin).origin;
      if (
        message.enabled &&
        (!ready || !(await chrome.permissions.contains({ origins: [hostPattern(origin)] })))
      )
        throw new Error('需要授予当前网站访问权限。');
      const list = new Set(sites);
      if (message.enabled) list.add(origin);
      else list.delete(origin);
      await local.set({ sites: [...list] });
      if (!message.enabled) await release(hostPattern(origin));
      return [...list];
    }
    default:
      throw new Error('请重新打开 Seven Translate。');
  }
}
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  handle(message, sender).then(
    (data) => reply({ ok: true, data }),
    (error) => reply({ ok: false, error: error.message }),
  );
  return true;
});
chrome.runtime.onInstalled.addListener(async () => {
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({
    id: 'explain',
    title: '用 ' + brand + ' 解释选中文字',
    contexts: ['selection'],
    documentUrlPatterns: ['https://*/*', 'http://*/*'],
  });
});
// Expire old records when Chrome wakes the worker, even on a cache hit.
updateTranslations().catch(() => {});
chrome.permissions.onRemoved.addListener(async ({ origins = [] }) => {
  const removed = await changeConnections((rows, sites) => {
    const remaining = sites.filter((site) => !origins.includes(hostPattern(site)));
    const allowed = rows.filter((row) => !origins.includes(hostPattern(row.base)));
    if (allowed.length === rows.length && remaining.length === sites.length) return false;
    rows.splice(0, rows.length, ...allowed);
    return { sites: remaining };
  });
  if (removed) {
    await purgeCache();
    if (!(await state()).ready) await refreshReaders('stop');
  }
});
async function invoke(tab, action, selection) {
  if (!tab?.id) return;
  if (!(await state()).ready) return chrome.runtime.openOptionsPage();
  try {
    await messagePage(tab.id, { action, selection });
  } catch {
    await chrome.action.setBadgeText({ tabId: tab.id, text: '!' }).catch(() => {});
  }
}
chrome.commands.onCommand.addListener((name, tab) => {
  if (name === 'translate') invoke(tab, 'toggle');
});
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'explain' && info.selectionText && !info.editable)
    invoke(tab, 'explain', info.selectionText.slice(0, 1800));
});
