const one = (selector) => document.querySelector(selector);
const all = (selector) => [...document.querySelectorAll(selector)];
const demo = one('#demo');
const reader = one('article');
const definition = one('#definition');
const panel = one('.assistant');
const translation = one('#translate');
const modes = all('[data-mode]');
const terms = all('.term');
const demoHint = one('#hint');
const defaultHint = demoHint.textContent;
const narrow = matchMedia('(max-width:680px)');
let selectedTerm = null;

const definitions = {
  skims: [
    '动词 · 掠过',
    '这里的 skims 指贴着水面轻快地飞过。作者先写一抹蓝色，再点出翠鸟，让读者也体验到那一瞬间的惊喜。',
  ],
  settles: [
    '动词 · 停落',
    'settles on 在这里指鸟儿飞到枝头，轻轻落稳。它把视线从水面引到了柳枝上。',
  ],
  still: [
    '形容词 · 静止的',
    'so still that… 表示静到某种程度。柳枝上的鸟一动不动，水里的倒影却在摇曳。',
  ],
};
const answers = {
  summary: [
    '文章摘要',
    '翠鸟贴着水面飞过，一身蓝羽像一小片天空。等它停在柳枝上，水中轻晃的倒影衬出了它的安静。',
  ],
  sky: [
    '为什么说它衔着天空？',
    '“a flash of blue” 写的是翠鸟的蓝色羽毛。天空也有同样的蓝，于是飞过水面的翠鸟看起来就像衔着一小片天空。',
  ],
  motion: [
    '文中怎样表现动与静？',
    '第一段用 skims 写飞行的轻快。第二段的 so still 写翠鸟停住的一刻，又让它的倒影随水波晃动，用细微的动衬出静。',
  ],
};
function choose(mode) {
  for (const button of modes)
    button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
  demo.dataset.mode = mode;
  demoHint.textContent =
    mode === 'ai'
      ? '选择一个问题，查看示例回答。'
      : mode === 'word'
        ? '点击其他带下划线的单词，切换释义。'
        : defaultHint;
}
function showChinese(enabled) {
  demo.classList.toggle('original', !enabled);
  translation.setAttribute('aria-checked', String(enabled));
}
function dismissWord() {
  if (selectedTerm) selectedTerm.setAttribute('aria-expanded', 'false');
  selectedTerm = null;
  definition.hidden = true;
}
function placeWord() {
  if (!selectedTerm) return;
  const box = one('.paper').getBoundingClientRect();
  const anchor = selectedTerm.getBoundingClientRect();
  const dx = anchor.left - box.left + anchor.width / 2 - definition.offsetWidth / 2;
  definition.style.left =
    Math.max(14, Math.min(dx, box.width - definition.offsetWidth - 14)) + 'px';
  const below = anchor.bottom - box.top + 10;
  const above = anchor.top - box.top - definition.offsetHeight - 10;
  definition.style.top =
    (below + definition.offsetHeight < box.height || above < 0 ? below : above) + 'px';
}
function adjustPanel() {
  const covered = !panel.hidden && narrow.matches;
  reader.inert = covered;
  one('figure').hidden = !panel.hidden;

  placeWord();
}
function answer(key) {
  const [label, body] = answers[key];
  one('.answer span').textContent = label;
  one('.answer p').textContent = body;
  for (const b of all('[data-q]')) b.hidden = b.dataset.q === key;
}
function openMode(mode, term = terms[0]) {
  dismissWord();
  choose(mode);
  panel.hidden = mode !== 'ai';
  adjustPanel();
  if (mode === 'word') {
    selectedTerm = term;
    selectedTerm.setAttribute('aria-expanded', 'true');
    const word = term.dataset.term;
    const [type, gloss] = definitions[word];
    one('#word-title').textContent = word;
    one('#word-kind').textContent = type;
    one('#meaning').textContent = gloss;
    definition.hidden = false;
    placeWord();
    one('.definition .close').focus({ preventScroll: true });
  } else if (mode === 'ai') answer('summary');
}
function exitOverlay() {
  const target = selectedTerm || modes[2];
  openMode('bilingual');
  target.focus({ preventScroll: true });
}
for (const button of modes)
  button.addEventListener('click', () => {
    const mode = button.dataset.mode;
    if (mode === 'bilingual') showChinese(true);
    openMode(mode);
  });
for (const term of terms) {
  term.setAttribute('aria-expanded', 'false');
  term.addEventListener('click', () =>
    term === selectedTerm ? exitOverlay() : openMode('word', term),
  );
}
translation.addEventListener('click', () => {
  if (selectedTerm || (!panel.hidden && narrow.matches)) openMode('bilingual');
  showChinese(translation.getAttribute('aria-checked') !== 'true');
});
for (const button of all('.reader .close')) button.addEventListener('click', exitOverlay);
for (const button of all('[data-q]'))
  button.addEventListener('click', () => {
    answer(button.dataset.q);
    one('.choices button:not([hidden])').focus({ preventScroll: true });
  });
document.addEventListener('pointerdown', (e) => {
  if (selectedTerm && !definition.contains(e.target) && !e.target.closest('.term,[data-mode]'))
    openMode('bilingual');
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !install.open && (selectedTerm || !panel.hidden)) exitOverlay();
});
narrow.addEventListener('change', adjustPanel);
window.addEventListener('resize', placeWord);
const install = one('#install');
for (const a of all('.install'))
  a.addEventListener('click', (e) => {
    e.preventDefault();
    install.showModal();
  });
one('#install .close').addEventListener('click', () => install.close());
install.addEventListener('click', (e) => {
  if (e.target === install) {
    const r = install.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      install.close();
  }
});
const copy = one('#copy');
let resetCopy;
copy.addEventListener('click', async () => {
  const feedback = copy.querySelector('span');
  clearTimeout(resetCopy);
  try {
    await navigator.clipboard.writeText('chrome://extensions');
    feedback.textContent = '已复制';
  } catch {
    const range = document.createRange();
    const start = copy.firstChild.textContent.indexOf('chrome://extensions');
    range.setStart(copy.firstChild, start);
    range.setEnd(copy.firstChild, start + 'chrome://extensions'.length);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    feedback.textContent = '请手动复制';
  }
  resetCopy = setTimeout(() => (feedback.textContent = '复制'), 2300);
});
