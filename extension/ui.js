import { messagePage } from './tabs.js';
export const $ = (id) => document.getElementById(id);
const paths = {
  book: 'M12 6c-3-2-6-2-10-1v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-4-1-7-1-10 1v14',
  sliders:
    'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0m6 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  spark: 'M10 4Q11 12 19 13Q11 14 10 22Q9 14 1 13Q9 12 10 4ZM19 2v6m-3-3h6',
  left: 'M19 12H5m6-6-6 6 6 6',
  right: 'M5 12h14m-6-6 6 6-6 6',
  up: 'M12 20V4m-7 7 7-7 7 7',
  translate: 'M2 5h12M8 2v3m3 0c-1 6-4 9-9 12M5 9l6 6m1 6 5-13 5 13m-8-5h6',
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 12h20M12 2q-9 10 0 20 9-10 0-20Z',
  shield: 'M12 2 3 6v5c0 6 6 10 9 11 3-1 9-5 9-11V6ZM8 12l3 3 5-6',
  text: 'M3 5h18M3 10h14M3 15h18M3 20h9',
  quote: 'M4 4h16v13H9l-5 4ZM8 9h8M8 13h5',
  down: 'm6 9 6 6 6-6',
  close: 'm6 6 12 12M6 18 18 6',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2',
  check: 'm4 12 5 5L20 6',
  trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15m-6-11v7m4-7v7',
  gear: 'M10 2h4l1 3 2 1 3-.5 2 3.5-2 2v2l2 2-2 3.5-3-.5-2 1-1 3h-4l-1-3-2-1-3 .5L2 15l2-2v-2L2 9l2-3.5 3 .5 2-1ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z',
};
export function paint(root = document) {
  for (const el of root.querySelectorAll('[data-icon]')) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute('d', paths[el.dataset.icon]);
    svg.append(path);
    el.replaceChildren(svg);
  }
}
paint();
export async function request(type, body = {}) {
  const response = await chrome.runtime.sendMessage({ type, ...body });
  if (!response?.ok) throw new Error(response?.error || '请重新打开 Seven Translate。');
  return response.data;
}
export async function active() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}
export async function page(tabId, action) {
  try {
    return await messagePage(tabId, { action });
  } catch {
    throw new Error('请在普通网页上点击一次 Seven Translate 工具栏图标，授权读取当前页。');
  }
}
export function options(hash = 'service') {
  return chrome.tabs.create({ url: chrome.runtime.getURL('options.html#' + hash) });
}
export function status(message, isError = false) {
  $('status').textContent = message;
  $('status').classList.toggle('error', isError);
}
