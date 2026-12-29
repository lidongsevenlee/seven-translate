(() => {
  if (globalThis.__sevenDock) return;

  const css = `
:host {
  all: initial !important;
  position: fixed !important;
  display: block !important;
  z-index: 2147483646 !important;
  right: 0 !important;
  --seven-dock-inset: min(76px, 50vh) !important;
  top: calc(clamp(var(--seven-dock-inset), var(--seven-dock-y, 50%),
           100% - var(--seven-dock-inset)) - 18px) !important;
  width: 18px !important;
  height: 36px !important;
  direction: ltr !important;
  color-scheme: light !important;
}
section {
  position: relative;
  width: 100%;
  height: 100%;
  touch-action: none;
  --radius: 68px;
  --slide: -28px;
}
/* The edge and the paths between the buttons stay inside the hover target. */
section.open::before {
  content: "";
  position: absolute;
  right: 0;
  inset-block: -58px;
  width: 118px;
  clip-path: polygon(0 32%, 26% 0, 61% 0, 100% 36%, 100% 64%, 61% 100%, 26% 100%, 0 68%);
}
button, nav {
  position: absolute;
  left: 0;
  top: 0;
  width: 36px;
  height: 36px;
}
button {
  display: grid;
  place-items: center;
  box-sizing: border-box;
  border-radius: 50%;
  border: 0;
  padding: 0;
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
}
button:focus-visible { outline: 3px solid #187864; outline-offset: 3px }
.hub {
  cursor: grab;
  z-index: 1;
  border: 2px solid white;
  background: white;
  box-shadow: 0 2px 4px #1018291a, 0 4px 14px #10182924;
}
.hub > svg { width: 100%; height: 100%; pointer-events: none }
nav { pointer-events: none }
nav, .hub {
  transition: transform 210ms cubic-bezier(.2,.78,.26,1), box-shadow .2s ease;
}
.dragging .hub { cursor: grabbing }
.dragging nav button { transition: none }
.open nav, .open .hub, .dragging .hub, .hub:focus-visible, .hub[aria-busy=true] {
  transform: translateX(var(--slide));
}
.open .hub {
  box-shadow: 0 4px 14px #10182936, 0 0 0 4px #65f2d054;
}
.hub > svg.track {
  display: none;
  position: absolute;
  inset: -5px;
  width: 42px;
  height: 42px;
  stroke-width: 3;
  stroke-linecap: round;
  fill: none;
}
.hub[aria-busy=true] .track { display: block }
.hub[aria-busy=true] .track circle:last-child { animation: trace 1s linear infinite }
@keyframes trace { to { stroke-dashoffset: -100 } }
.hub[data-state=active]::before {
  content: "";
  position: absolute;
  left: -5px;
  top: -4px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 2px solid white;
  background: #65f2d0;
  box-shadow: 0 1px 4px #10182929;
}
.hub[data-state=active]::after {
  content: "";
  position: absolute;
  left: -1px;
  top: .5px;
  width: 6px;
  height: 3px;
  border: solid #101829;
  border-width: 0 0 2px 2px;
  transform: rotate(-45deg);
}
.hub:is([data-state=failed],[data-state=fault],[data-state=empty]) svg { display: none }
.hub:is([data-state=failed],[data-state=fault]) { background: #d64729 }
.hub:is([data-state=failed],[data-state=fault])::after {
  content: "!";
  font: 700 24px/1 system-ui, sans-serif;
  color: white;
}
.open .hub[data-state=failed]::after {
  content: "↻";
  font: 600 22px/1 system-ui, sans-serif;
}
section:not(.open,.dragging) .hub:is([data-state=failed],[data-state=fault],[data-state=empty]):not(:focus-visible)::after {
  transform: translateX(-7px);
}
.hub[data-state=empty] { background: #52647e }
.hub[data-state=empty]::after {
  content: "";
  width: 16px;
  height: 3px;
  background: white;
  border-radius: 2px;
}
.hub span {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
nav button {
  background: #fff;
  box-shadow: 0 4px 15px #10182921, 0 1px 3px #1018291a, inset 0 0 0 1px #10182917;
  transform: rotate(calc(var(--angle) + 38deg)) translateX(0)
             rotate(calc(-1 * var(--angle) - 38deg)) scale(.24);
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: transform 165ms ease-in, opacity 135ms ease-in, visibility 0s 165ms;
}
nav button svg {
  width: 19px;
  height: 19px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.9;
}
.read {
  --angle: 52deg;
  --delay: 0ms;
  color: #101829;
}
.translate {
  --angle: 0deg;
  --delay: 95ms;
  background: linear-gradient(110deg, #293c59, #101829);
  color: #65f2d0;
  box-shadow: 0 4px 15px #10182932, 0 1px 3px #10182929;
}
.settings {
  --angle: -52deg;
  --delay: 190ms;
  color: #293c59;
}
/* Rotate back by the same angle to keep each glyph upright along the arc. */
.open nav button {
  visibility: visible;
  pointer-events: auto;
  opacity: 1;
  transform: rotate(var(--angle)) translateX(calc(-1 * var(--radius)))
             rotate(calc(-1 * var(--angle))) scale(1);
  transition: transform 265ms cubic-bezier(.2,.78,.26,1.14) var(--delay),
              opacity 115ms ease-out var(--delay), visibility 0s var(--delay),
              box-shadow .16s, filter .16s;
}
.open nav button:is(:hover,:focus-visible) {
  filter: brightness(1.035);
  box-shadow: 0 5px 18px #10182932, 0 0 0 2px #65f2d099;
}
.open button:active { filter: brightness(.93) }
@media (max-height: 165px) {
  section { --radius: 60px }
}
@media (prefers-reduced-motion: reduce) {
  button, nav { transition: none !important }
  .hub[aria-busy=true] .track circle:last-child { animation: none }
}
@media print, (max-height: 148px), (max-width: 194px) {
  :host { display: none !important }
}
`;
  function vector(tag, attributes, ...children) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    node.append(...children);
    return node;
  }

  globalThis.__sevenDock = (toggle, retry, request) => {
    const host = document.createElement('seven-dock');
    host.setAttribute('data-seven-translate', '');
    host.className = 'notranslate';
    host.translate = false;
    const root = host.attachShadow({ mode: 'open' });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    root.adoptedStyleSheets = [sheet];
    const fan = document.createElement('section');
    fan.lang = 'zh-CN';
    const hub = document.createElement('button');
    hub.className = 'hub';
    hub.setAttribute('aria-label', 'Seven Translate');
    hub.setAttribute('aria-controls', 'tools');
    const track = { cx: 25, cy: 25, r: 23.5 };
    hub.append(
      globalThis.__sevenMark(vector),
      vector(
        'svg',
        { class: 'track', viewBox: '0 0 50 50', 'aria-hidden': 'true' },
        vector('circle', { ...track, stroke: '#8bffe2' }),
        vector('circle', {
          ...track,
          stroke: '#101829',
          pathLength: 100,
          'stroke-dasharray': '21 29',
        }),
      ),
    );
    const announcement = document.createElement('span');
    announcement.setAttribute('role', 'status');
    hub.append(announcement);
    const tools = document.createElement('nav');
    tools.id = 'tools';
    tools.setAttribute('aria-label', 'Seven Translate 快捷操作');
    fan.append(hub, tools);
    root.append(fan);
    let leaveTimer, noticeTimer;

    function outside(event) {
      if (!event.composedPath().includes(host)) expand(false);
    }
    function escape(event) {
      if (event.key !== 'Escape') return;
      if (root.activeElement) hub.focus({ preventScroll: true });
      expand(false);
    }
    function expand(open) {
      clearTimeout(leaveTimer);
      fan.classList.toggle('open', open);
      hub.setAttribute('aria-expanded', String(open));
      tools.inert = !open;
      if (open) {
        document.addEventListener('pointerdown', outside, true);
        document.addEventListener('keydown', escape, true);
      } else {
        document.removeEventListener('pointerdown', outside, true);
        document.removeEventListener('keydown', escape, true);
      }
    }
    function action(name, label, path, run) {
      const button = document.createElement('button');
      button.className = name;
      button.setAttribute('aria-label', label);
      button.append(
        vector('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, vector('path', { d: path })),
      );
      button.onclick = async (event) => {
        if (!event.isTrusted || tools.inert) return;
        expand(false);
        try {
          await run();
        } catch {
          showFault();
        }
      };
      tools.append(button);
      return button;
    }
    const translatePath = 'M2 5h12M8 2v3m3 0c-1 6-4 9-9 12M5 9l6 6m1 6 5-13 5 13m-8-5h6';
    const restorePath = 'M9 3 3 9l6 6M3 9h12a6 6 0 0 1 0 12h-3';
    const translate = action('translate', '一键翻译', translatePath, toggle);
    action(
      'read',
      'AI 阅读',
      'M10 4Q11 12 19 13Q11 14 10 22Q9 14 1 13Q9 12 10 4ZM19 2v6m-3-3h6',
      () => request('openPanel'),
    );
    action(
      'settings',
      '设置',
      'M10 2h4l1 3 2 1 3-.5 2 3.5-2 2v2l2 2-2 3.5-3-.5-2 1-1 3h-4l-1-3-2-1-3 .5L2 15l2-2v-2L2 9l2-3.5 3 .5 2-1ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z',
      () => request('openSettings'),
    );

    function showFault() {
      paint('fault');
      clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => paint(current, reason), 3500);
    }

    function position(fraction) {
      host.style.setProperty('--seven-dock-y', fraction * 100 + '%', 'important');
    }

    let drag, draggedPointer;
    fan.onpointerdown = (event) => {
      if (!event.isTrusted || !event.isPrimary || event.button !== 0 || drag) return;
      const box = host.getBoundingClientRect();
      // The pointer can still be at the edge after the button slides out.
      if (
        event.target !== hub &&
        !(
          event.target === fan &&
          event.clientX >= box.left &&
          event.clientY >= box.top &&
          event.clientY <= box.bottom
        )
      )
        return;
      hub.setPointerCapture(event.pointerId);
      draggedPointer = null;
      drag = {
        id: event.pointerId,
        start: event.clientY,
        center: box.top + box.height / 2,
      };
    };
    hub.onpointermove = (event) => {
      if (!event.isTrusted || drag?.id !== event.pointerId) return;
      const dy = event.clientY - drag.start;
      if (draggedPointer === null) {
        if (Math.abs(dy) < 4) return;
        draggedPointer = drag.id;
        fan.classList.add('dragging');
        expand(false);
      }
      position((drag.center + dy) / innerHeight);
    };
    function endDrag(event) {
      if (!event.isTrusted || drag?.id !== event.pointerId) return;
      const { center } = drag;
      drag = null;
      if (draggedPointer === null) return;
      const box = hub.getBoundingClientRect();
      fan.classList.remove('dragging');
      if (event.type !== 'pointerup') {
        position(center / innerHeight);
        return;
      }
      const fraction = (box.top + box.height / 2) / innerHeight;
      position(fraction);
      request('dockPosition', fraction).catch(showFault);
      if (
        event.pointerType === 'mouse' &&
        event.clientX >= box.left &&
        event.clientY >= box.top &&
        event.clientY <= box.bottom
      )
        expand(true);
    }
    hub.onpointerup = hub.onpointercancel = hub.onlostpointercapture = endDrag;

    fan.onpointerenter = (event) => {
      if (!drag && event.isTrusted && event.pointerType === 'mouse') expand(true);
    };
    fan.onpointerleave = (event) => {
      if (event.pointerType === 'mouse') leaveTimer = setTimeout(() => expand(false), 150);
    };
    hub.onclick = (event) => {
      if (!event.isTrusted || event.pointerId === draggedPointer) return;
      if (hub.dataset.state === 'failed' && !tools.inert) {
        expand(false);
        retry();
        return;
      }
      expand(event.pointerType === 'mouse' || tools.inert);
    };
    fan.onfocusout = (event) => {
      if (!fan.contains(event.relatedTarget) && !fan.matches(':hover')) expand(false);
    };
    expand(false);
    // A page can outlive its previous extension context after a local update.
    document.documentElement.querySelector(':scope > seven-dock[data-seven-translate]')?.remove();
    document.documentElement.append(host);
    const descriptions = {
      idle: 'Seven Translate 快捷操作',
      busy: '翻译中',
      active: '双语阅读',
      empty: '暂未识别到可翻译的段落',
      fault: '请刷新网页后重试。',
    };
    function paint(state, message) {
      const description = message || descriptions[state];
      if (hub.dataset.state === state && announcement.textContent === description) return;
      hub.dataset.state = state;
      hub.setAttribute('aria-label', state === 'failed' ? '重试' : 'Seven Translate');
      hub.setAttribute('aria-description', description);
      hub.setAttribute('aria-busy', String(state === 'busy'));
      hub.title = state === 'idle' ? '' : description;
      announcement.textContent = description;
    }
    let current = 'idle',
      reason;
    return {
      setPosition(fraction) {
        if (!drag && Number.isFinite(fraction)) position(fraction);
      },
      update(state, message) {
        current = state;
        reason = message;
        const enabled = state !== 'idle';
        translate.setAttribute('aria-label', enabled ? '恢复原文' : '一键翻译');
        translate.querySelector('path').setAttribute('d', enabled ? restorePath : translatePath);
        hub.setAttribute('aria-pressed', String(enabled));
        clearTimeout(noticeTimer);
        paint(state, message);
      },
      remove() {
        expand(false);
        clearTimeout(noticeTimer);
        host.remove();
      },
    };
  };
})();
