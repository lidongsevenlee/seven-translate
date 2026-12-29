// Shared by the isolated page script and the SVG / PNG export.
globalThis.__sevenMark = (el) =>
  el(
    'svg',
    {
      xmlns: 'http://www.w3.org/2000/svg',
      viewBox: '0 0 128 128',
      fill: 'none',
      'aria-hidden': 'true',
    },
    el(
      'defs',
      {},
      el(
        'linearGradient',
        { id: 'seven-ink', x1: '0', y1: '0', x2: '0', y2: '1' },
        el('stop', { 'stop-color': '#293c59' }),
        el('stop', { offset: '1', 'stop-color': '#101829' }),
      ),
    ),
    el('circle', { cx: 64, cy: 64, r: 64, fill: 'url(#seven-ink)' }),
    // The falling stroke of 文 continues through A as its crossbar.
    el('path', {
      d: 'M44 19 L48 24 M32 55 C45 80 68 86 96 84',
      stroke: '#65f2d0',
      'stroke-width': 9.5,
      'stroke-linecap': 'round',
    }),
    // The top and the left diagonal of 文 form the handwritten 7.
    el('path', {
      d: 'M18 40 C24 28 42 30 60 35 L65 31 Q72 33 75 40 C58 54 46 80 28 94 Q21 94 18 87 C34 74 44 57 56 44 C41 41 30 40 26 48Q20 47 18 40Z',
      fill: 'white',
    }),
    el('path', {
      d: 'M59 99 L82 52 L103 98',
      stroke: '#65f2d0',
      'stroke-width': 10.8,
      'stroke-linejoin': 'round',
      'stroke-linecap': 'round',
    }),
  );
