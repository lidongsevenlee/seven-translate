export const languages = [
  '简体中文',
  '繁體中文',
  'English',
  '日本語',
  '한국어',
  'Español',
  'Français',
  'Deutsch',
];
export const defaults = {
  target: languages[0],
  look: 'line',
  context: true,
  cache: true,
  selection: true,
  dock: true,
  tone: '',
  terms: [],
};
export const providers = {
  openai: ['https://api.openai.com/v1', 'gpt-6-luna'],
  deepseek: ['https://api.deepseek.com/v1', 'deepseek-flash'],
  ollama: ['http://localhost:11434/v1', 'qwen3:8b'],
  custom: ['', ''],
};
export function endpoint(value) {
  let url;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error('请填写完整的接口地址。');
  }
  const local = ['localhost', '127.0.0.1'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))
    throw new Error('远程接口需要 HTTPS。');
  if (url.username || url.password || url.search || url.hash)
    throw new Error('请将密钥单独填写，接口地址应去掉查询参数和用户信息。');
  const base = url.href.replace(/\/+$/, '').replace(/\/chat\/completions$/, '');
  return {
    base,
    local,
    origin: url.origin,
    pattern: hostPattern(url),
    url: base + '/chat/completions',
  };
}
export function hostPattern(url) {
  const { protocol, hostname } = new URL(url);
  return protocol + '//' + hostname + '/*';
}
export function parseTerms(text) {
  const terms = new Map();
  for (const raw of text.split('\n')) {
    if (!raw.trim()) continue;
    const i = raw.indexOf('=');
    const from = raw.slice(0, i).trim(),
      to = raw.slice(i + 1).trim();
    if (i < 1 || !from || !to || from.length > 100 || to.length > 160)
      throw new Error('请按「原文 = 译文」逐行填写，每个原文最多 100 字，译文最多 160 字。');
    if (terms.has(from.toLowerCase())) throw new Error('术语重复：' + from);
    terms.set(from.toLowerCase(), [from, to]);
  }
  if (terms.size > 200) throw new Error('术语数量上限为 200 组。');
  return [...terms.values()];
}
