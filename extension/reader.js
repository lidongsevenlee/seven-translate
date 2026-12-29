(() => {
  if (globalThis.__sevenReader) return;
  globalThis.__sevenReader = true;
  const own = '[data-seven-translate]';
  const exclude = [
    own,
    'script',
    'style',
    'noscript',
    'textarea',
    'input',
    'select',
    'button',
    '[role="button"]',
    'form',
    'dialog',
    'nav',
    'footer',
    '[role="navigation"]',
    'pre',
    'code',
    'kbd',
    'samp',
    'svg',
    'math',
    'canvas',
    'video',
    'audio',
    'iframe',
    '[contenteditable]:not([contenteditable=false])',
    '[hidden]',
    '[inert]',
    '[aria-hidden=true]',
    '[translate=no]',
    '.notranslate',
    '.immersive-translate-target-wrapper',
    '.sr-only',
    '.visually-hidden',
  ].join(',');
  const inlineCode = 'code,kbd,samp';
  const block =
    'h1,h2,h3,h4,h5,h6,p,li,blockquote,figcaption,dd,dt,td,th,summary,caption,[role="heading"]';
  const host = location.hostname;
  const social = /(^|\.)(x\.com|twitter\.com)$/.test(host);
  const xTitle =
    '[data-article-part="title"],[data-testid="twitterArticleReadViewTitle"],article:has(.x-article-body) h1';
  const xBody =
    ':is([data-article-part="body"],.x-article-body,[data-testid="longformRichTextComponent"])';
  const xBlock = xBody + ' :is(' + block + ',[data-block="true"],.longform-unstyled)';
  const xContent = [xTitle, xBlock].join(',');
  const xPost =
    '[data-testid="tweetText"],[data-testid="UserDescription"],[data-testid="card.wrapper"] [lang]';
  const selector = social
    ? [xPost, xContent].join(',')
    : host === 'github.com'
      ? '.markdown-body :is(' +
        block +
        '),.markdown-title,.js-issue-title,[itemprop="description"],[data-testid="issue-title"],.comment-body p,article h1,main h1,.repository-content h2'
      : host === 'news.ycombinator.com'
        ? '.titleline,.commtext,.commtext p,.toptext'
        : block + ',article div,main div,[role="main"] div,body > div';
  let prefs,
    enabled = false,
    generation = 0,
    mutations,
    view,
    currentURL = location.href;
  let records = new Map(),
    queue = new Set(),
    running = 0,
    failures = 0,
    problem = '';
  let dock,
    bubble,
    tip,
    selectionVersion = 0,
    scanTimer;
  const dirty = new Set();
  const normalize = (s) => s.replace(/\s+/gu, ' ').trim();
  const tipCSS =
    ':host{all:initial;position:fixed!important;z-index:2147483646!important;color-scheme:light!important}div,button{font:14px/1.6 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;color:#162338;box-sizing:border-box}div{background:white;border:1px solid #e0e6ef;border-radius:14px;box-shadow:0 6px 32px #10182924;padding:10px 14px}button{border:0;padding:5px 9px;border-radius:8px;cursor:pointer;background:#e5fbf5;color:#101829;font-weight:600}button:hover{background:#c2f8ea}';
  async function request(type, input) {
    const r = await chrome.runtime.sendMessage({ type, input });
    if (!r?.ok) throw new Error(r?.error || '请刷新网页。');
    return r.data;
  }
  function mount(name, css = '') {
    const el = document.createElement(name);
    el.setAttribute('data-seven-translate', '');
    el.className = 'notranslate';
    el.translate = false;
    const root = el.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = tipCSS + css;
    root.append(style);
    return { el, root };
  }
  function button(label, callback) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = (e) => {
      if (e.isTrusted) callback();
    };
    return b;
  }
  function translationState() {
    if (!enabled) return 'idle';
    if (running || (queue.size && failures < 5)) return 'busy';
    if (failures) return 'failed';
    return records.size ? 'active' : 'empty';
  }
  let badge = 'idle';
  function report(state = translationState()) {
    dock?.update(state, state === 'failed' ? problem : undefined);
    const next = dock ? 'idle' : state;
    if (badge === next) return;
    badge = next;
    request('badge', next).catch(() => {});
  }
  function visible(el) {
    return (
      el.isConnected &&
      !el.closest(exclude) &&
      !!el.getClientRects().length &&
      el.checkVisibility({
        checkVisibilityCSS: true,
        checkOpacity: true,
        contentVisibilityAuto: true,
      })
    );
  }
  function extract(el) {
    const codes = [];
    function visit(n) {
      if (n.nodeType === 3) return n.nodeValue;
      if (n.nodeType !== 1) return '';
      if (n !== el) {
        const style = getComputedStyle(n);
        if (
          style.display === 'none' ||
          style.visibility === 'hidden' ||
          style.opacity === '0' ||
          style.contentVisibility === 'hidden'
        )
          return '';
      }
      if (n.matches(inlineCode)) {
        const token = '⟦' + codes.length + '⟧';
        codes.push(n.textContent);
        return ' ' + token + ' ';
      }
      if (n.matches(exclude)) return '';
      if (el.matches('li') && n !== el && n.matches('ul,ol,' + block)) return '';
      if (n.tagName === 'BR') return ' ';
      return Array.from(n.childNodes, visit).join('');
    }
    const text = normalize(visit(el));
    return { text, codes };
  }
  function hasContent(text) {
    return text.length > 1 && /\p{L}/u.test(text.replace(/https?:\/\/\S+/g, ''));
  }
  function translatable(text) {
    if (!hasContent(text)) return false;
    if (['简体中文', '繁體中文'].includes(prefs.target)) {
      const cjk = (text.match(/\p{Script=Han}/gu) || []).length;
      const letters = (text.match(/\p{L}/gu) || []).length;
      if (cjk && !/[\u3040-\u30ff]/.test(text) && cjk / letters >= 0.55) return false;
    }
    return true;
  }
  function hasNestedBlocks(el) {
    if (el.matches('li')) return false;
    if (social) return el.matches(xBlock) && el.querySelector(xBlock);
    return el.querySelector(block);
  }
  function candidates(root) {
    const list = [];
    if (root.matches?.(selector)) list.push(root);
    list.push(...root.querySelectorAll(selector));
    return list.filter((el) => {
      if (el.closest(exclude)) return false;
      if (
        !social &&
        el.matches('div') &&
        !el.matches('.commtext,.toptext,.markdown-title,.js-issue-title,[itemprop="description"]')
      ) {
        if (el.parentElement?.closest('p,li,td,th,blockquote,[role=heading]')) return false;
        if (el.querySelector('div,' + block + ',article,section,ul,ol,table,pre')) return false;
        if (
          ![...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim()) &&
          !el.closest('article,main,[role=main]')
        )
          return false;
      }
      if (hasNestedBlocks(el)) return false;
      return visible(el);
    });
  }
  function xArticleScope(el) {
    return (
      el.closest(
        '[data-testid="twitterArticleReadView"],article,[role="dialog"],main,[role="main"]',
      ) || document.body
    );
  }
  function article() {
    const anchor = social && [...document.querySelectorAll(xTitle + ',' + xBody)].find(visible);
    const reading = anchor && xArticleScope(anchor);
    const scope = reading || document.querySelector('main,[role=main]') || document.body;
    const units = candidates(scope)
      .filter((el) => !reading || el.matches(xContent))
      .map((el) => {
        const { text, codes } = extract(el);
        return text.replace(/⟦(\d+)⟧/g, (a, i) => codes[i] ?? a);
      })
      .filter(hasContent);
    const text = units.join('\n\n');
    return {
      title: document.title.slice(0, 300),
      text: text.slice(0, 24000),
      truncated: text.length > 24000,
    };
  }
  function scan(root) {
    for (const el of candidates(root)) {
      if (records.has(el)) continue;
      const { text, codes } = extract(el);
      if (!translatable(text)) continue;
      const reading = social && el.matches(xContent) ? xArticleScope(el) : null;
      const rec = { el, text, codes, reading, state: 'waiting' };
      records.set(el, rec);
      view.observe(el);
    }
  }
  function discard(el, rec) {
    view?.unobserve(el);
    rec.node?.remove();
    records.delete(el);
    queue.delete(rec);
    if (rec.state === 'failed') failures--;
  }
  function changed(mutations) {
    for (const m of mutations) {
      const el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
      if (!el || el.closest(exclude)) continue;
      if (
        m.type === 'childList' &&
        [...m.addedNodes, ...m.removedNodes].every((n) => n.nodeType === 1 && n.matches(own))
      )
        continue;
      const container = el.closest(selector);
      if (container) dirty.add(container);
      for (const added of m.addedNodes)
        if (added.nodeType === 1 && !added.matches(exclude)) dirty.add(added);
      if (m.type === 'attributes') dirty.add(el);
    }
    if (!scanTimer) scanTimer = setTimeout(reconcile, 180);
  }
  function reconcile() {
    scanTimer = null;
    if (!enabled) return;
    if (currentURL !== location.href) {
      start();
      return;
    }
    const previousFailures = failures;
    const roots = [...dirty];
    for (const [el, rec] of records) {
      if (!el.isConnected) {
        discard(el, rec);
        continue;
      }
      if (!dirty.size) continue;
      if (roots.some((n) => el === n || el.contains(n) || n.contains(el))) {
        const now = extract(el);
        if (
          !visible(el) ||
          now.text !== rec.text ||
          now.codes.join() !== rec.codes.join() ||
          hasNestedBlocks(el)
        )
          discard(el, rec);
      }
    }
    for (const root of dirty) if (root.isConnected && !root.parentElement?.closest(own)) scan(root);
    dirty.clear();
    if (failures !== previousFailures) pump();
    else if (!records.size) report();
  }
  function render(rec, value) {
    const text = value.replace(/⟦(\d+)⟧/g, (match, i) => rec.codes[i] ?? match);
    if (normalize(text) === rec.text && !rec.codes.length) return;
    const node = document.createElement('span');
    node.setAttribute('data-seven-translate', '');
    node.translate = false;
    node.className = 'notranslate';
    node.dir = 'auto';
    node.style.cssText =
      'display:block;box-sizing:border-box;margin:.36em 0 .55em;font-size:.95em;font-weight:inherit;line-height:1.7;color:inherit;white-space:pre-wrap;overflow-wrap:anywhere;letter-spacing:normal';
    if (prefs.look === 'line')
      node.style.cssText += ';border-inline-start:3px solid #65f2d0;padding-inline-start:.75em';
    if (prefs.look === 'soft')
      node.style.cssText += ';background:#65f2d039;border-radius:.5em;padding:.32em .62em';
    node.textContent = text;
    const list = rec.el.matches('li') ? rec.el.querySelector(':scope > :is(ul,ol)') : null;
    rec.el.insertBefore(node, list);
    rec.node = node;
  }
  function contextFor(batch) {
    if (!prefs.context) return undefined;
    const rec = batch[0],
      last = batch.at(-1);
    const adjacent = (el) =>
      el && !el.matches(exclude) && visible(el) ? extract(el).text.slice(0, 320) : '';
    const box = social && !rec.reading ? rec.el.closest('article') : null;
    const doc = social ? rec.reading : rec.el.closest('article,.markdown-body,main,[role="main"]');
    const outline = doc
      ? [...doc.querySelectorAll(social ? xTitle + ',' + xBody + ' :is(h2,h3)' : 'h1,h2,h3')]
          .filter(visible)
          .slice(0, 16)
          .map((el) => extract(el).text.slice(0, 90))
          .join(' · ')
          .slice(0, 720)
      : '';
    const context = {
      title: document.title.slice(0, 220),
      outline,
      preceding: social ? '' : adjacent(rec.el.previousElementSibling),
      following: social ? '' : adjacent(last.el.nextElementSibling),
      quote: box
        ? [...box.querySelectorAll('[data-testid="tweetText"]')]
            .filter((n) => n !== rec.el && visible(n))
            .map((n) => extract(n).text)
            .join(' ')
            .slice(0, 360)
        : undefined,
    };
    const fields = Object.entries(context).filter(([, value]) => value);
    return fields.length ? Object.fromEntries(fields) : undefined;
  }
  function chunks(text) {
    const parts = [];
    while (text.length > 2100) {
      const prefix = text.slice(0, 2000);
      const cut = Math.max(
        prefix.lastIndexOf('。'),
        prefix.lastIndexOf('. '),
        prefix.lastIndexOf(' '),
      );
      let at = cut > 1200 ? cut + 1 : 2000;
      if (/[\uD800-\uDBFF]/.test(text[at - 1])) at--;
      if (text.slice(0, at).lastIndexOf('⟦') > text.slice(0, at).lastIndexOf('⟧'))
        at = text.lastIndexOf('⟦', at - 1) || at;
      parts.push(text.slice(0, at));
      text = text.slice(at);
    }
    parts.push(text);
    return parts;
  }
  async function translate(batch, id) {
    const valid = (rec) => generation === id && records.get(rec.el) === rec && rec.el.isConnected;
    try {
      const context = contextFor(batch);
      let values;
      if (batch.length === 1 && batch[0].text.length > 2100) {
        const parts = [];
        for (const text of chunks(batch[0].text)) {
          if (!valid(batch[0])) return;
          parts.push(...(await request('translate', { items: [text], context })));
        }
        values = [parts.join(' ')];
      } else values = await request('translate', { items: batch.map((r) => r.text), context });
      batch.forEach((r, i) => {
        if (!valid(r) || extract(r.el).text !== r.text) return;
        r.state = 'done';
        render(r, values[i]);
      });
    } catch (e) {
      for (const r of batch)
        if (valid(r)) {
          r.state = 'failed';
          failures++;
          problem = e.message;
        }
    } finally {
      if (generation === id) {
        running--;
        pump();
      }
    }
  }
  function pump() {
    while (enabled && running < 2 && queue.size && failures < 5) {
      const batch = [];
      let length = 0;
      for (const rec of queue) {
        if (
          batch.length &&
          (length + rec.text.length > 2500 ||
            batch.length >= 6 ||
            (social && (!rec.reading || rec.reading !== batch[0].reading)))
        )
          break;
        queue.delete(rec);
        if (!rec.el.isConnected) continue;
        rec.state = 'busy';
        batch.push(rec);
        length += rec.text.length;
      }
      if (batch.length) {
        running++;
        translate(batch, generation);
      }
    }
    report();
  }
  function retry() {
    failures = 0;
    for (const r of records.values())
      if (r.state === 'failed') {
        r.state = 'queued';
        queue.add(r);
      }
    pump();
  }
  function stop() {
    enabled = false;
    report();
    generation++;
    view?.disconnect();
    mutations?.disconnect();
    clearTimeout(scanTimer);
    scanTimer = null;
    bubble?.remove();
    tip?.remove();
    selectionVersion++;
    for (const rec of records.values()) rec.node?.remove();
    records.clear();
    queue.clear();
    dirty.clear();
    running = failures = 0;
  }
  function start() {
    stop();
    currentURL = location.href;
    enabled = true;
    report('busy');
    view = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const rec = records.get(e.target);
          if (!rec || !['queued', 'waiting'].includes(rec.state)) continue;
          if (e.isIntersecting) {
            queue.add(rec);
            rec.state = 'queued';
          } else {
            queue.delete(rec);
            rec.state = 'waiting';
          }
        }
        pump();
      },
      { rootMargin: '300px 0px 600px 0px' },
    );
    mutations = new MutationObserver(changed);
    mutations.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['hidden', 'aria-hidden', 'open'],
    });
    scan(document.body);
    if (!records.size) report();
  }
  function place(el, rect, width, height) {
    const x = Math.max(8, Math.min(rect.left, innerWidth - width - 10));
    const y =
      rect.bottom + height + 12 < innerHeight
        ? rect.bottom + 8
        : Math.max(8, rect.top - height - 10);
    el.style.setProperty('left', x + 'px', 'important');
    el.style.setProperty('top', y + 'px', 'important');
    document.documentElement.append(el);
  }
  async function explain(text, rect, nearby) {
    const version = ++selectionVersion;
    tip?.remove();
    bubble?.remove();
    const { el, root } = mount(
      'seven-note',
      'div{width:min(345px,90vw);max-height:min(290px,74vh);overflow:auto;padding:15px 17px;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.75}b{display:block;color:#101829;margin-bottom:8px}button{float:right;font-size:12px}',
    );
    const box = document.createElement('div'),
      title = document.createElement('b'),
      body = document.createElement('span');
    title.textContent = text.slice(0, 65);
    body.textContent = '正在结合语境解释…';
    box.append(
      button('关闭', () => el.remove()),
      title,
      body,
    );
    root.append(box);
    place(el, rect, 345, 290);
    tip = el;
    try {
      const answer = await request('explain', {
        text,
        context: prefs.context ? nearby : undefined,
      });
      if (version === selectionVersion) body.textContent = answer;
    } catch (e) {
      body.textContent = e.message;
    }
  }
  function selection() {
    const s = window.getSelection();
    const node = s?.anchorNode?.parentElement;
    if (
      !node ||
      !s.rangeCount ||
      s.isCollapsed ||
      node.closest(exclude) ||
      document.activeElement?.matches('input,textarea,[contenteditable=true]')
    )
      return null;
    const parent = (social && node.closest(xContent)) || node.closest(block) || node;
    return {
      text: s.toString().trim().slice(0, 1800),
      rect: s.getRangeAt(0).getBoundingClientRect(),
      nearby: extract(parent).text.slice(0, 900),
    };
  }
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isTrusted || e.composedPath().includes(bubble) || e.composedPath().includes(tip))
        return;
      bubble?.remove();
      tip?.remove();
    },
    true,
  );
  document.addEventListener(
    'pointerup',
    (e) => {
      if (
        !e.isTrusted ||
        e.button !== 0 ||
        !prefs?.selection ||
        !prefs.ready ||
        e.target.closest?.(own)
      )
        return;
      const s = selection();
      if (!s?.text) return;
      bubble?.remove();
      const { el, root } = mount(
        'seven-selection',
        'button{box-shadow:0 2px 12px #10182933;padding:6px 12px;color:#65f2d0;background:#293c59}button:hover{background:#101829}',
      );
      root.append(button('解释', () => explain(s.text, s.rect, s.nearby)));
      place(el, s.rect, 56, 38);
      bubble = el;
    },
    true,
  );
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      bubble?.remove();
      tip?.remove();
    }
  });
  window.addEventListener('scroll', () => bubble?.remove(), { passive: true });
  async function configure() {
    prefs = await request('reader');
    if (
      prefs.dock &&
      document.body &&
      ['text/html', 'application/xhtml+xml'].includes(document.contentType)
    ) {
      dock ??= globalThis.__sevenDock(toggle, retry, request);
      dock.setPosition(prefs.dockPosition);
    } else {
      dock?.remove();
      dock = null;
    }
    report();
  }
  async function toggle() {
    if (enabled) return stop();
    await configure();
    if (!prefs.ready) return request('openSettings');
    if (!enabled) start();
  }
  const init = configure().then(() => {
    if (prefs.auto) start();
  });
  chrome.runtime.onMessage.addListener(
    ({ action, selection: text, dockPosition }, sender, reply) => {
      if (sender.id !== chrome.runtime.id || !action) return;
      init
        .then(async () => {
          if (action === 'dockPosition') dock?.setPosition(dockPosition);
          if (action === 'stop') {
            stop();
            prefs.ready = false;
          }
          if (action === 'metadata') return reply({ title: document.title, url: location.href });
          if (['refresh', 'display', 'status', 'start', 'explain'].includes(action))
            await configure();
          if (action === 'refresh' && enabled) start();
          if (action === 'toggle') await toggle();
          if (action === 'start' && prefs.ready && !enabled) start();
          if (action === 'explain' && text && prefs.ready) {
            const s = selection();
            explain(text, s?.rect || { left: innerWidth - 360, top: 45, bottom: 45 }, s?.nearby);
          }
          reply(action === 'article' ? article() : { enabled });
        })
        .catch(() => reply({ enabled: false }));
      return true;
    },
  );
})();
