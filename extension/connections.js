import { defaults, endpoint, providers } from './config.js';

const local = chrome.storage.local;
const session = chrome.storage.session;

async function initialize() {
  await local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
  const { connections, service, storedKey } = await local.get([
    'connections',
    'service',
    'storedKey',
  ]);
  if (!service) return;
  if (!connections) {
    const [base, model] = providers.openai;
    if (
      service.provider === 'openai' &&
      service.base === base &&
      service.model === 'gpt-4.1-mini' &&
      !service.configuredWith
    )
      service.model = model;
    const key = storedKey || (await session.get('key')).key || '';
    await persist([{ ...service, id: 'original', enabled: true, key }]);
  }
  await local.remove(['service', 'storedKey']);
  await session.remove('key');
}
const initialized = initialize();
let writes = Promise.resolve();

// Serialize changes across settings pages and concurrent translation requests.
export function changeConnections(change) {
  const next = writes.then(async () => {
    const { connections, sites } = await state();
    const result = await change(connections, sites);
    if (result === false) return false;
    await persist(connections, result);
    return true;
  });
  writes = next.catch(() => {});
  return next;
}

async function persist(connections, extra = {}) {
  const keys = {};
  const rows = connections.map(({ key, ...row }) => {
    if (row.remember) row.key = key;
    else if (key) keys[row.id] = key;
    return row;
  });
  await session.set({ keys });
  await local.set({ connections: rows, ...extra });
}

export function hasKey(row) {
  return Boolean(row.key || (row.anonymous && endpoint(row.base).local));
}
export function available(row) {
  return row.enabled && !row.exhausted && hasKey(row);
}
export async function state() {
  await initialized;
  const {
    prefs,
    sites = [],
    connections = [],
    dockPosition = 0.5,
  } = await local.get(['prefs', 'sites', 'connections', 'dockPosition']);
  const { keys = {} } = await session.get('keys');
  for (const row of connections) if (!row.remember) row.key = keys[row.id] || '';
  const service = connections.find(available);
  return {
    prefs: { ...defaults, ...prefs },
    dockPosition,
    sites,
    connections,
    service,
    ready: Boolean(service),
  };
}
export function publicState({ connections, sites, prefs, service, ready }) {
  const rows = connections.map(
    ({ id, model, provider, base, remember, name, enabled, exhausted }, i) => ({
      id,
      model,
      provider,
      base,
      remember,
      name,
      enabled,
      exhausted,
      anonymous: connections[i].anonymous,
      configured: hasKey(connections[i]),
    }),
  );
  return {
    sites,
    prefs,
    ready,
    connections: rows,
    service: rows.find((row) => row.id === service?.id),
  };
}
export function connectionIndex(rows, id) {
  const i = rows.findIndex((row) => row.id === id);
  if (i < 0) throw new Error('连接已更新，请刷新设置页。');
  return i;
}
