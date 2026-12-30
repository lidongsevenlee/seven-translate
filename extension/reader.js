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
    'aside',
    '[role="complementary"]',
    '[role="tablist"]',
    '[role="tab"]',
    '[role="menu"]',
    '[role="menubar"]',
    '[role="menuitem"]',
    '[role="search"]',
    '[role="listbox"]',
    '[role="alertdialog"]',
    '[itemprop~="author"]',
    '[itemprop~="publisher"]',
    '[role="toolbar"]',
    '[role="contentinfo"]',
    '[data-ad]',
    '[data-ad-slot]',
    '[data-ad-client]',
    '[data-ad-unit]',
    '[aria-label="Advertisement" i]',
    '[aria-label="Sponsored" i]',
    '[aria-label="Sponsored content" i]',
    '[aria-label="Related articles" i]',
    '[aria-label="Related stories" i]',
    '[aria-label="Table of contents" i]',
    '[aria-label="Breadcrumb" i]',
    '[aria-label="Breadcrumbs" i]',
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
  // Match structural tokens, including camelCase component names, never paragraph text.
  const accessory =
    /(?:^|[\s_-])(?:side[-_]?bar|(?:left|right)[-_]?rail|ads?|adverts?|advertisement|adserver|adsbygoogle|sponsored|promo(?:tion)?|related[-_]?(?:posts|articles|stories|content)|recommendations?|newsletter|cookie[-_]?banner|share[-_]?(?:bar|tools)|social[-_]?share|breadcrumb[s]?)(?:$|[\s_-])/i;
  function namedAccessory(value) {
    return value && accessory.test(value.replace(/([a-z])([A-Z])/g, '$1-$2'));
  }
  function peripheral(el) {
    const classes = el.getAttribute('class');
    // Medium uses sequences of short generated class names, including "ad".
    const generated = medium && classes && /^(?:[a-z]{1,3}\s+){2,}[a-z]{1,3}$/i.test(classes);
    return (
      (!generated && namedAccessory(classes)) ||
      namedAccessory(el.getAttribute('id')) ||
      namedAccessory(el.getAttribute('data-testid')) ||
      namedAccessory(el.getAttribute('data-component'))
    );
  }
  const inlineCode = 'code,kbd,samp';
  const block =
    'h1,h2,h3,h4,h5,h6,p,li,blockquote,figcaption,dd,dt,td,th,summary,caption,[role="heading"],[itemprop~="headline"]';
  const host = location.hostname;
  const medium = /(^|\.)medium\.com$/.test(host);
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
        : block + ',div';
  let prefs,
    enabled = false,
    generation = 0,
    mutations,
    sizes,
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
    for (const rec of records.values()) if (rec.node || rec.state === 'waiting') return 'active';
    return 'empty';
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
      if (n.matches(exclude) || (n !== el && peripheral(n))) return '';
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
  const preview = '[data-testid="post-preview"],[data-testid="story-preview"]';
  // Medium measures each story before translating. Let the card follow its text
  // only while a translation is present. The site's inline height stays intact.
  const measuredPreview = ':is(' + preview + ') div[style*="height"][style*="overflow"]:has(h2)';
  let cardSheet;
  const storyLink = 'a[href],[role="link"],[data-href]';
  const headline = 'h1,h2,h3,h4,[role="heading"]';
  const main = 'main,[role="main"]';
  const storyRegion = 'article,[role="article"],[itemprop~="articleBody"]';
  function readingScope() {
    if (social || host === 'github.com' || host === 'news.ycombinator.com') return document.body;
    const scope = [...document.querySelectorAll(main)].find(visible) || document.body;
    if (medium) {
      const title = [...scope.querySelectorAll('article h1,article .pw-post-body-paragraph')].find(
        (el) => !el.closest(preview) && visible(el),
      );
      return title?.closest('article') || scope;
    }
    const stories = scope.querySelectorAll('article,[role="article"]');
    if (
      stories.length === 1 &&
      stories[0].querySelector('h1') &&
      stories[0].querySelector('p') &&
      visible(stories[0])
    )
      return stories[0];
    return scope;
  }
  function mediumContent(el, scope) {
    if (scope.matches('article')) {
      if (!el.matches(block) || el.closest(preview)) return false;
      if (el.closest('header') && !el.matches(headline)) return false;
      return !el.closest(
        '[rel="author"],[data-testid="authorName"],[data-testid="post-footer"],[data-testid="storyAuthor"],[data-testid="storyReadTime"],[data-testid="storyPublishDate"],[data-testid="publicationName"]',
      );
    }
    const link = el.closest(storyLink);
    const card = el.closest(preview + ',article');
    if (
      link?.matches(
        '[href*="/plans"],[data-href*="/plans"],[href*="/membership"],[data-href*="/membership"]',
      )
    )
      return false;
    const title = link?.querySelector('h2,[role="heading"]');
    // An unmarked feed link pairs a headline with a deck. Sidebar links often pair a title with a date.
    if (
      !card &&
      !(title && (link.querySelector('h3') || (scope !== document.body && link.querySelector('p'))))
    )
      return false;
    if (el.matches(headline) || (title && el.matches('p,div'))) return true;
    let previous = el.previousElementSibling;
    if (previous?.matches(own)) previous = previous.previousElementSibling;
    return el.matches('p') && previous?.matches('h2,[role="heading"]');
  }
  let regionFilter;
  function inReadingArea(el, scope) {
    if (!scope.contains(el)) return false;
    for (let node = el; node && node !== document.body; node = node.parentElement) {
      if (peripheral(node)) return false;
    }
    if (social || host === 'github.com' || host === 'news.ycombinator.com') return true;
    if (
      el.closest('header,[role="banner"]') &&
      !el.closest(storyRegion) &&
      !el.matches('h1,[itemprop~="headline"]')
    )
      return false;
    if (medium && !mediumContent(el, scope)) return false;
    // Disclosure rows with several status icons are controls. Plain FAQ questions can be read.
    const disclosure = el.closest('summary');
    if (disclosure && disclosure.querySelectorAll('img,svg,[role="img"]').length > 1) return false;
    if (regionFilter?.scope !== scope) {
      regionFilter = { scope, allows: globalThis.__sevenLayout.regions(scope, exclude) };
      queueMicrotask(() => {
        regionFilter = null;
      });
    }
    return regionFilter.allows(el);
  }
  function candidates(root, scope = readingScope()) {
    if (root.contains(scope)) root = scope;
    else if (!scope.contains(root)) return [];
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
        if (el.parentElement?.closest('p,li,td,th,summary,blockquote,[role=heading]')) return false;
        if (el.querySelector('div,' + block + ',article,section,ul,ol,table,pre')) return false;
        if (!el.closest(storyRegion + ',' + main)) {
          const direct = [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim());
          if (!direct || (el.parentElement !== document.body && extract(el).text.length < 40))
            return false;
        }
      }
      if (hasNestedBlocks(el)) return false;
      return visible(el) && inReadingArea(el, scope);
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
    const scope =
      reading || (medium && readingScope()) || document.querySelector(main) || document.body;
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
  let activeScope;
  function scan(root) {
    const scope = activeScope;
    for (const el of candidates(root, scope)) {
      if (records.has(el)) continue;
      const { text, codes } = extract(el);
      if (!translatable(text)) continue;
      const reading = social && el.matches(xContent) ? xArticleScope(el) : null;
      const rec = {
        el,
        text,
        codes,
        reading,
        feed: medium && !scope.matches('article'),
        state: 'waiting',
      };
      records.set(el, rec);
      view.observe(el);
    }
  }
  function discard(el, rec) {
    view?.unobserve(el);
    sizes?.unobserve(el);
    rec.node?.remove();
    records.delete(el);
    queue.delete(rec);
    if (rec.state === 'failed') failures--;
  }
  function changed(mutations) {
    let contentChanged = false;
    for (const m of mutations) {
      const el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
      if (!el || el.closest(own)) continue;
      if (m.type === 'attributes') {
        if (m.attributeName === 'class' && !namedAccessory(m.oldValue) && !peripheral(el)) continue;
        dirty.add(el);
        continue;
      }
      if (el.closest(exclude)) continue;
      if (
        m.type === 'childList' &&
        [...m.addedNodes, ...m.removedNodes].every((n) => n.nodeType === 1 && n.matches(own))
      )
        continue;
      contentChanged = true;
      const container = el.closest(selector);
      if (container) dirty.add(container);
      for (const added of m.addedNodes)
        if (added.nodeType === 1 && !added.matches(exclude)) dirty.add(added);
    }
    if (!scanTimer && (contentChanged || dirty.size || currentURL !== location.href))
      scanTimer = setTimeout(reconcile, 180);
  }
  function resized() {
    clearTimeout(scanTimer);
    dirty.add(activeScope);
    scanTimer = setTimeout(reconcile, 180);
  }
  function reconcile() {
    scanTimer = null;
    if (!enabled) return;
    if (currentURL !== location.href || readingScope() !== activeScope) {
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
          !inReadingArea(el, activeScope) ||
          (rec.node && !rec.node.isConnected) ||
          now.text !== rec.text ||
          now.codes.join() !== rec.codes.join() ||
          hasNestedBlocks(el)
        )
          discard(el, rec);
      }
    }
    if (dirty.has(activeScope)) for (const rec of records.values()) recheck(rec);
    for (const root of dirty) if (root.isConnected && !root.parentElement?.closest(own)) scan(root);
    dirty.clear();
    if (failures !== previousFailures) pump();
    else report();
  }
  // Place a translation in the same text column. Moving past a sibling could
  // put it after a thumbnail or create another grid cell.
  function placement({ el, feed }) {
    let after = null,
      single = true;
    for (let box = el; box && box !== document.body; box = box.parentElement) {
      const style = getComputedStyle(box);
      const row =
        style.display.includes('grid') ||
        (style.display.includes('flex') && style.flexDirection.startsWith('row'));
      if (after && after.parentElement === box && row) {
        if (box.childElementCount !== 1 || box.matches('article,main,[role="main"]')) return null;
        after = box;
      }
      if (box !== el && box.childElementCount !== 1) single = false;
      const clipped = ['hidden', 'clip'].includes(style.overflowY);
      if (box !== el && ['scroll', 'auto'].includes(style.overflowY)) break;
      const fixed = clipped || row ? box.computedStyleMap() : null;
      const limited =
        fixed && (fixed.get('height').unit === 'px' || fixed.get('max-height').unit === 'px');
      if (
        feed &&
        limited &&
        clipped &&
        box.matches(measuredPreview) &&
        parseFloat(box.style.height) > 0
      )
        continue;
      if (
        limited ||
        parseInt(style.webkitLineClamp) > 0 ||
        (box === el && (row || style.whiteSpace === 'nowrap' || style.textOverflow === 'ellipsis'))
      ) {
        if (!single || box.matches('article,main,li,td,th,tr')) return null;
        after = box;
      }
      if (box.matches('article,main,[role="main"]')) break;
    }
    if (after) return { after };
    if (feed && !/flex|grid/.test(getComputedStyle(el.parentElement).display)) return { after: el };
    return {};
  }
  function recheck(rec) {
    if (!rec?.value || !visible(rec.el)) return;
    if (rec.node?.isConnected) rec.node = globalThis.__sevenLayout.fit(rec.node);
    else if (!rec.node && inReadingArea(rec.el, activeScope)) render(rec, rec.value);
  }
  function render(rec, value) {
    const slot = placement(rec);
    if (!slot) return;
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
    // A feed title and subtitle often have independent line limits.
    if (slot.after) {
      const source = getComputedStyle(rec.el);
      const heading = rec.el.matches('h1,h2,[role="heading"]');
      node.style.cssText += ';max-width:100%;line-height:1.48;margin:4px 0 9px;text-align:start';
      node.style.fontSize = Math.min(heading ? 19 : 15, parseFloat(source.fontSize)) + 'px';
      node.style.color = source.color;
      node.style.fontWeight = heading ? '600' : '400';
      slot.after.after(node);
    } else {
      const list = rec.el.matches('li') ? rec.el.querySelector(':scope > :is(ul,ol)') : null;
      rec.el.insertBefore(node, list);
    }
    rec.node = globalThis.__sevenLayout.fit(node);
  }
  function contextFor(batch) {
    if (!prefs.context) return undefined;
    const rec = batch[0],
      last = batch.at(-1);
    if (rec.feed) return undefined;
    const scope = readingScope();
    const adjacent = (el) =>
      el && el.matches(selector) && visible(el) && inReadingArea(el, scope) && !hasNestedBlocks(el)
        ? extract(el).text.slice(0, 320)
        : '';
    const box = social && !rec.reading ? rec.el.closest('article') : null;
    const doc = social ? rec.reading : rec.el.closest('article,.markdown-body,main,[role="main"]');
    const outline = doc
      ? [...doc.querySelectorAll(social ? xTitle + ',' + xBody + ' :is(h2,h3)' : 'h1,h2,h3')]
          .filter((el) => visible(el) && inReadingArea(el, scope))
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
        if (
          !valid(r) ||
          !visible(r.el) ||
          !inReadingArea(r.el, activeScope) ||
          extract(r.el).text !== r.text
        )
          return;
        r.state = 'done';
        r.value = values[i];
        render(r, r.value);
        sizes.observe(r.el);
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
        if (!visible(rec.el) || !inReadingArea(rec.el, activeScope) || !placement(rec)) {
          discard(rec.el, rec);
          continue;
        }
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
    sizes?.disconnect();
    mutations?.disconnect();
    window.removeEventListener('resize', resized);
    clearTimeout(scanTimer);
    scanTimer = null;
    bubble?.remove();
    tip?.remove();
    selectionVersion++;
    for (const rec of records.values()) rec.node?.remove();
    if (cardSheet) {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(
        (sheet) => sheet !== cardSheet,
      );
      cardSheet = null;
    }
    activeScope = null;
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
    sizes = new ResizeObserver((entries) => {
      const id = generation;
      requestAnimationFrame(() => {
        if (generation !== id) return;
        for (const { target } of entries) recheck(records.get(target));
        report();
      });
    });
    mutations = new MutationObserver(changed);
    mutations.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeOldValue: true,
      attributeFilter: [
        'hidden',
        'aria-hidden',
        'aria-label',
        'itemprop',
        'open',
        'inert',
        'role',
        'class',
        'data-testid',
        'data-component',
        'data-ad',
        'data-ad-slot',
        'data-ad-client',
        'data-ad-unit',
      ],
    });
    activeScope = readingScope();
    window.addEventListener('resize', resized);
    if (medium && !activeScope.matches('article')) {
      cardSheet = new CSSStyleSheet();
      cardSheet.replaceSync(
        measuredPreview + ':has(span[data-seven-translate]) {height:auto!important}',
      );
      document.adoptedStyleSheets.push(cardSheet);
    }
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
