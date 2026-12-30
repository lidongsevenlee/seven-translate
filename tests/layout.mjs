import assert from 'node:assert/strict';

// The fixture mirrors the three columns of a signed-in feed. All text is synthetic.
const feed = `
<style>
  body{display:grid;grid-template-columns:180px minmax(0,680px) 235px;gap:28px;justify-content:center;font:16px/1.5 sans-serif;color:#242424}
  article{padding:24px 0;border-bottom:1px solid #eee}
  .meta,[role=tablist]{display:flex;align-items:center;gap:12px;height:36px;font-size:14px}
  .card{display:flex;gap:24px}
  .copy{flex:1;min-width:0}
  a{display:block;color:inherit;text-decoration:none}
  h2,h3{margin:6px 0;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
  h2{font:700 24px/30px sans-serif}
  h3{font:400 16px/20px sans-serif;color:#686868}
  .thumb{width:150px;height:106px;background:linear-gradient(145deg,#193047,#38506a);display:grid;align-items:center;justify-items:center}
  .thumb:after{content:'';width:70%;height:56%;background:#65f2d0;clip-path:polygon(0 100%,0 20%,15% 20%,15% 100%,21% 100%,21% 55%,36% 55%,36% 100%,42% 100%,42% 0,57% 0,57% 100%,63% 100%,63% 40%,78% 40%,78% 100%,84% 100%,84% 22%,99% 22%,99% 100%)}
  .offer{background:#fff5c7;padding:8px 18px;display:flex;align-items:center;justify-content:space-between}
  .offer h2,.rail h2{font-size:16px}
  .meta,.rail,aside,[role=tablist]{color:#666;font-size:14px}
  .meta{gap:5px;font-size:12px;white-space:nowrap}
  .meta div{background:#ffe280;color:#292211;border-radius:14px;padding:2px 9px;margin-left:auto}
  [role=tablist]{height:60px;gap:32px;border-bottom:1px solid #eee}
  .rail,aside{padding:20px}
  .rail{border-left:1px solid #eee}.rail h2{color:#222}
  button{border:0;background:transparent;color:inherit}
  @media(max-width:520px){.offer h2{font-size:13px}.offer a{font-size:12px}.meta div{padding:2px 5px}}
  @media(max-width:820px){body{display:block}aside,.rail{display:none}.thumb{width:86px;height:60px}}
</style>
<aside><p>Find more writers</p></aside>
<main>
  <div class="offer"><h2>Annual membership sale</h2><a href="/plans/membership">Subscribe now</a></div>
  <div role="tablist"><div role="tab">For you</div><div role="tab">Activity</div></div>
  <article data-testid="post-preview">
    <div class="meta"><p>In</p><p>Design journal</p><p>by</p><a href="/@sample"><p>Sample author</p></a><p>Dec 14</p><div>Gift story</div></div>
    <div class="card"><div class="copy">
      <a href="/@sample/reading-111111111111"><h2>How to turn a stack of research notes into a story worth reading</h2><h3>Learn how to tell a clearer story with a few simple changes to the chart.</h3></a>
      <div class="meta"><p>Read later</p><button>Clap</button></div>
    </div><div class="thumb"></div></div>
  </article>
  <article data-testid="post-preview" data-ad-slot="inline"><a href="/ads"><h2>Sponsored headline</h2><h3>Get a special offer</h3></a></article>
</main>
<div class="rail"><h2>Who to follow</h2><a href="/@sample"><p>Follow this person</p></a>
<a href="/@staff/old-222222222222"><h3>Reading list story</h3><p>Jan 02</p></a></div>`;
const title = 'How to turn a stack of research notes into a story worth reading';
const subtitle = 'Learn how to tell a clearer story with a few simple changes to the chart.';

export async function checkLayout(browser, calls) {
  const open = async (url, body) => {
    const page = await browser.newPage();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route('**/*', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><meta charset="utf-8"><body>' + body + '</body>',
      }),
    );
    await page.goto(url);
    return page;
  };
  const click = async (page, name = '一键翻译') => {
    const dock = page.locator('seven-dock');
    await dock.hover();
    await dock.getByRole('button', { name, exact: true }).click();
    await page.mouse.move(8, 8);
  };
  const structured = await open(
    'https://reference.example.org/field',
    `
    <div role="main"><div role="article">
      <header><h2 itemprop="headline">A field guide</h2><p itemprop="author">Guide author</p></header>
      <section itemprop="articleBody"><div>How to read the <a href="/key">map key</a>.</div>
        <section aria-label="Related articles"><h3>More maps</h3></section>
        <div role="search"><p>Search the atlas</p></div>
        <div role="menubar"><p>Export a map</p></div>
        <p id="chapter">Check the scale.</p>
      </section>
    </div></div>`,
  );
  const firstCall = calls.length;
  await click(structured);
  await structured.locator('seven-dock button[aria-description="双语阅读"]').waitFor();
  const guide = calls.slice(firstCall).map((c) => c.input);
  assert.deepEqual(
    guide.flatMap((m) => m.items),
    ['A field guide', 'How to read the map key.', 'Check the scale.'],
  );
  assert.doesNotMatch(
    JSON.stringify(guide),
    /Guide author|More maps|Search the atlas|Export a map/,
  );
  await structured
    .locator('#chapter')
    .evaluate((el) => el.setAttribute('aria-label', 'Sponsored content'));
  await structured
    .getByText('译文 Check the scale.', { exact: true })
    .waitFor({ state: 'detached' });
  await structured.close();
  console.log('PASS · article semantics, inline links, landmark exclusions and changing labels');
  const columns = await open(
    'https://columns.example.org/daily',
    `
    <style>
      main {display:grid;gap:20px;grid-template-columns:170px minmax(0,1fr) 235px}
      section {min-width:0} .strip{display:flex;gap:1em}
    </style>
    <main>
      <section><h2>Local picks</h2><p>Five highlights from our editors this week.</p></section>
      <section>
        <div class="strip"><div><a href="/a">North</a></div><div><a href="/b">South</a></div><div><a href="/c">West</a></div></div>
        <h1>Exploring the coastline</h1>
        <p>Follow the trail past the <a href="/lighthouse">old lighthouse</a> to reach the rocky shore.</p>
        <div><a href="/d"><h2>Low tide</h2><p>Check the pools along the sandy beach.</p></a></div>
        <div><a href="/e"><h2>Sea birds</h2><p>Remember to bring a pair of binoculars.</p></a></div>
        <div><a href="/f"><h2>Safe routes</h2><p>Walk on marked trails near nesting birds.</p></a></div>
      </section>
      <section><h2>Popular now</h2><p><a href="/g">Cold winds</a></p><p><a href="/h">Rain gear</a></p><p><a href="/i">Boots</a></p></section>
    </main>`,
  );
  const columnStart = calls.length;
  await click(columns);
  await columns.locator('seven-dock button[aria-description="双语阅读"]').waitFor();
  const coastalCalls = calls.slice(columnStart).map((c) => c.input);
  assert.deepEqual(
    coastalCalls.flatMap((m) => m.items).sort(),
    [
      'Exploring the coastline',
      'Follow the trail past the old lighthouse to reach the rocky shore.',
      'Low tide',
      'Check the pools along the sandy beach.',
      'Sea birds',
      'Remember to bring a pair of binoculars.',
      'Safe routes',
      'Walk on marked trails near nesting birds.',
    ].sort(),
  );
  assert.doesNotMatch(
    JSON.stringify(coastalCalls),
    /Local picks|Five highlights|North|South|West|Popular now|Cold winds|Rain gear|Boots/,
  );
  await columns.close();
  console.log(
    'PASS · unlabelled side columns and repeated navigation stay out of bilingual stories and context',
  );
  const responsive = await open(
    'https://columns.example.org/field-notes',
    `
    <style>
      .x{display:flex;gap:30px}.y{width:72%}.z{width:22%}
      @media(max-width:720px){.x{display:block}.y,.z{width:100%}}
    </style>
    <div class="x">
      <div class="y"><h1>The winter garden</h1>
        <div><div>Many gardens look empty in winter, but the <a href="/seeds">seeds below the snow</a> are ready for spring.</div></div>
      </div>
      <div class="z"><p>Events this month</p></div>
    </div>`,
  );
  await responsive.setViewportSize({ width: 375, height: 760 });
  await click(responsive);
  await responsive.locator('seven-dock button[aria-description="双语阅读"]').waitFor();
  assert.match(await responsive.locator('.y').innerText(), /译文 Many gardens/);
  assert.match(await responsive.locator('.z').innerText(), /译文 Events/);
  const duringResize = calls.length;
  await responsive.setViewportSize({ width: 1250, height: 760 });
  await responsive
    .getByText('译文 Events this month', { exact: true })
    .waitFor({ state: 'detached' });
  assert.match(await responsive.locator('.y').innerText(), /译文 Many gardens/);
  assert.equal(calls.length, duringResize);
  await responsive.close();
  console.log(
    'PASS · deeply nested prose on narrow pages and newly separated side columns on resize',
  );
  const wrapping = await open(
    'https://read.example.org/chapter',
    `
    <style>
      main {width:250px}
      p span {white-space:nowrap!important;overflow:hidden!important;max-height:16px!important;width:410px!important}
    </style>
    <main><p>A row of small houses sheltered the market from the wind blowing across the river.</p></main>`,
  );
  const clean = await wrapping.locator('main').innerHTML();
  await click(wrapping);
  const passage = wrapping.getByText(/^译文 A row of/);
  await passage.waitFor();
  const intact = await passage.evaluate((el) => {
    const column = el.closest('main').getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return (
      r.width > 0 &&
      r.left >= column.left - 1 &&
      r.right <= column.right + 1 &&
      el.scrollWidth <= el.clientWidth + 1 &&
      el.scrollHeight <= el.clientHeight + 1 &&
      r.height > 40
    );
  });
  assert.ok(intact, 'The full translation wraps inside the original reading column');
  await click(wrapping, '恢复原文');
  assert.equal(await wrapping.locator('main').innerHTML(), clean);
  await wrapping.close();
  console.log('PASS · clipped or oversized translations recover inside the reading column');
  const tight = await open(
    'https://read.example.org/archive',
    `
    <style>
      main{max-width:470px;font:16px/24px system-ui}
      section{position:relative} p{margin:0}
      .stamp{position:absolute;top:30px;left:0;width:120px;height:24px}
      .first{min-height:60px}
      @media(min-width:800px){.second{height:32px}}
    </style>
    <main>
      <section class="first"><p>The harbour at dawn</p><button class="stamp">Open map</button></section>
      <section class="second"><p>A tiny island near the coast</p></section>
      <p>Boats run twice a day.</p>
    </main>`,
  );
  const tightBefore = await tight.locator('main').innerHTML();
  await click(tight);
  await tight.getByText('译文 Boats run twice a day.', { exact: true }).waitFor();
  await tight.locator('seven-dock button[aria-description="双语阅读"]').waitFor();
  assert.doesNotMatch(await tight.locator('main').innerText(), /译文 The harbour|译文 A tiny/);
  const afterFit = calls.length;
  await tight.setViewportSize({ width: 550, height: 800 });
  await tight.getByText('译文 A tiny island near the coast', { exact: true }).waitFor();
  await tight.setViewportSize({ width: 920, height: 800 });
  await tight
    .getByText('译文 A tiny island near the coast', { exact: true })
    .waitFor({ state: 'detached' });
  assert.equal(calls.length, afterFit);
  await click(tight, '恢复原文');
  assert.equal(await tight.locator('main').innerHTML(), tightBefore);
  await tight.close();
  console.log(
    'PASS · overlapping labels and fixed rows keep the original, recover on resize without another call',
  );
  const delayed = await open(
    'https://read.example.org/live',
    `
    <style>
      section{width:350px;display:grid;grid-template-rows:auto auto}
      section.small { grid-template-rows:24px auto }
      p {margin:0;line-height:22px}
    </style>
    <main><section><p>Market hours for the weekend</p><p>Visit on Sunday before noon.</p></section></main>`,
  );
  await click(delayed);
  await delayed.getByText('译文 Market hours for the weekend', { exact: true }).waitFor();
  await delayed.getByText('译文 Visit on Sunday before noon.', { exact: true }).waitFor();
  const afterLoad = calls.length;
  await delayed.locator('main section').evaluate((el) => el.classList.add('small'));
  await delayed
    .getByText('译文 Market hours for the weekend', { exact: true })
    .waitFor({ state: 'detached' });
  await delayed.getByText('译文 Visit on Sunday before noon.', { exact: true }).waitFor();
  await delayed.locator('main section').evaluate((el) => el.classList.remove('small'));
  await delayed.getByText('译文 Market hours for the weekend', { exact: true }).waitFor();
  assert.equal(calls.length, afterLoad);
  await delayed.close();
  console.log(
    'PASS · a late change to grid track height rechecks rendered text and reuses the translation',
  );
  const disclosure = await open(
    'https://manual.example.org/compatibility',
    `<main>
      <details><summary style="display:flex;gap:12px">
        <div>Baseline</div><div>Widely available</div>
        <div><svg width="24" height="24"></svg><svg width="24" height="24"></svg></div>
      </summary><p>Compatibility details</p></details>
      <details open><summary>What happens when the container is full?</summary>
        <p>The content can wrap onto a new line.</p>
      </details>
    </main>`,
  );
  const disclosureStart = calls.length;
  await click(disclosure);
  await disclosure.locator('seven-dock button[aria-description="双语阅读"]').waitFor();
  const disclosureInput = calls.slice(disclosureStart).map((c) => c.input);
  assert.deepEqual(
    disclosureInput.flatMap((m) => m.items),
    ['What happens when the container is full?', 'The content can wrap onto a new line.'],
  );
  assert.doesNotMatch(
    JSON.stringify(disclosureInput),
    /Widely available|Baseline|Compatibility details/,
  );
  await disclosure.close();
  console.log(
    'PASS · compact status controls keep their labels while FAQ questions and answers translate',
  );
  const page = await open('https://medium.com/', feed);
  const from = calls.length;
  const original = await page.locator('main').innerHTML();
  const portrait = await page.locator('.thumb').boundingBox();
  await click(page);
  await page.getByText('怎样把一摞研究笔记写成引人入胜的故事', { exact: true }).waitFor();
  await page.getByText('简单调整几处图表，就能把故事讲得更清楚。', { exact: true }).waitFor();
  await page.locator('seven-dock button[aria-description="双语阅读"]').waitFor();
  const messages = calls.slice(from).map((c) => c.input);
  assert.deepEqual(
    messages.flatMap((m) => m.items),
    [title, subtitle],
  );
  assert.doesNotMatch(
    JSON.stringify(messages),
    /Find more|Who to follow|Membership sale|Sponsored|Reading list|Sample author|Read later/i,
  );
  console.log(
    'PASS · Medium feed selects the story title and subtitle, including in model context',
  );
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 850 });
    const geometry = await page.locator('.copy [data-seven-translate]').evaluateAll((nodes) =>
      nodes.map((node) => {
        const box = node.getBoundingClientRect();
        const column = node.closest('.copy').getBoundingClientRect();
        let visible = box.width > 0 && box.height > 0;
        for (let p = node.parentElement; p; p = p.parentElement) {
          const bounds = p.getBoundingClientRect();
          if (
            getComputedStyle(p).overflowY !== 'visible' &&
            (box.bottom > bounds.bottom + 1 || box.top < bounds.top - 1)
          )
            visible = false;
        }
        return { visible, inside: box.left >= column.left - 1 && box.right <= column.right + 1 };
      }),
    );
    assert.deepEqual(geometry, [
      { visible: true, inside: true },
      { visible: true, inside: true },
    ]);
    if (width === 1280) assert.deepEqual(await page.locator('.thumb').boundingBox(), portrait);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.screenshot({ path: '.test-output/feed-' + width + '.png' });
  }
  await click(page, '恢复原文');
  assert.equal(await page.locator('main').innerHTML(), original);
  console.log(
    'PASS · full translations at desktop and mobile widths, cover alignment and exact restoration',
  );
  await page.close();
  const measured = await open(
    'https://medium.com/me/frontpage',
    `
    <style>
      article { width:540px; }
      h2,h3 { display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; overflow:hidden; margin:0; }
      a { display:flex;flex-direction:column;gap:8px; }
    </style>
    <main><article data-testid="post-preview"><div><div style="height: 249px; overflow: hidden;">
      <div><div style="height:90px">Author and date</div>
        <div style="display:flex"><div style="width:345px"><div>
          <a href="/@sample/123456789abc"><h2>How do we remember the books we read?</h2>
          <div><h3>Writing about them improves recall and helps us find connections.</h3></div></a>
        </div><div style="height:45px">Actions</div></div>
        <div style="width:160px;height:100px">Cover</div></div>
      </div>
    </div></div></article>
    <article data-testid="post-preview"><div style="height: 249px; overflow: hidden;">Next card</div></article></main>`,
  );
  const saved = await measured.locator('main').innerHTML();
  const following = measured.locator('article').nth(1);
  const beforeY = (await following.boundingBox()).y;
  await click(measured);
  await measured
    .locator('seven-dock button:is([aria-description="双语阅读"],[data-state=empty])')
    .waitFor();
  assert.equal(await measured.locator('a [data-seven-translate]').count(), 2);
  const clipped = measured.locator('article > div > div').first();
  assert.ok(await clipped.evaluate((el) => el.scrollHeight <= el.clientHeight + 1));
  assert.ok((await following.boundingBox()).y > beforeY);
  assert.equal((await following.boundingBox()).height, 249);
  await click(measured, '恢复原文');
  assert.equal(await measured.locator('main').innerHTML(), saved);
  assert.equal((await following.boundingBox()).y, beforeY);
  await measured.close();
  console.log(
    'PASS · measured Medium preview grows for bilingual text and returns to its original height',
  );
  const story = await open(
    'https://journal.example.org/read',
    `
    <header><h2>Site name</h2></header><div><p>Browse writers</p></div>
    <main><article><header><h1>Good questions</h1></header>
      <div class="ad-banner"><h2>Exclusive trial</h2><p>Ad copy</p></div>
      <p>Start here.<span data-ad-slot="native">Inline promotion</span></p>
      <div class="rightSidebar"><h2>Staff picks</h2><p>Popular tags</p></div>
      <div role="complementary"><h2>Top authors</h2></div>
      <section data-testid="related-stories"><h2>You might like</h2></section>
      <h2>Ad campaigns in context</h2>
      <p>Advertising can be a subject of research.</p>
      <div aria-label="Advertisement"><h2>Special offer</h2></div>
    </article></main><footer><p>Privacy policy</p></footer>`,
  );
  const start = calls.length;
  await click(story);
  await story.getByText('译文 Good questions', { exact: true }).waitFor();
  await story.locator('seven-dock button[aria-description="双语阅读"]').waitFor();
  const body = calls.slice(start).map((c) => c.input);
  assert.deepEqual(
    body.flatMap((m) => m.items),
    [
      'Good questions',
      'Start here.',
      'Ad campaigns in context',
      'Advertising can be a subject of research.',
    ],
  );
  assert.doesNotMatch(
    JSON.stringify(body),
    /trial|Ad copy|Inline promotion|Staff picks|Popular tags|Top authors|You might like|Special offer/,
  );
  console.log(
    'PASS · generic article keeps the article header, skips surrounding UI and embedded ads across requests',
  );
  await story.close();
  const plain = await open(
    'https://journal.example.org/notes',
    `
    <div><p>Subscribe to the journal.</p></div>
    <article><h1>Reading notes</h1>
      <div style="display:flex"><h2 style="overflow:hidden;white-space:nowrap">A narrow column</h2></div>
      <p>Keep a list of new ideas.</p>
    </article>
    <div><p>Another topic to follow</p></div>`,
  );
  const plainStart = calls.length;
  await click(plain);
  await plain.getByText('译文 Reading notes', { exact: true }).waitFor();
  await plain.locator('seven-dock button[aria-description="双语阅读"]').waitFor();
  assert.deepEqual(
    calls.slice(plainStart).flatMap((c) => c.input.items),
    ['Reading notes', 'A narrow column', 'Keep a list of new ideas.'],
  );
  assert.equal(await plain.locator('article>div [data-seven-translate]').count(), 0);
  await plain.close();
  console.log(
    'PASS · a standalone article defines the reading area with a single-child flex wrapper',
  );
  const post = await open(
    'https://writer.medium.com/on-writing-000000000000',
    `
    <main><article>
      <header><h1 data-testid="storyTitle">Editing with patience</h1>
        <h2>Lessons from a long essay</h2>
        <div><a href="/@sample"><p>Sample author</p></a><p>5 min read</p></div>
      </header>
      <section><p class="pw-post-body-paragraph">Keep the <a href="#link">first sentence</a>.</p>
      <h2>Make space</h2><blockquote>Read it out loud.</blockquote>
      <div data-testid="post-footer"><p>Share with friends</p></div></section>
    </article><article data-testid="post-preview"><a href="/@foo/one"><h2>More from this author</h2></a></article></main>`,
  );
  const since = calls.length;
  await click(post);
  await post.getByText('译文 Read it out loud.', { exact: true }).waitFor();
  await post.locator('seven-dock button[aria-description="双语阅读"]').waitFor();
  const postCalls = calls.slice(since).map((c) => c.input);
  assert.deepEqual(
    postCalls.flatMap((m) => m.items),
    [
      'Editing with patience',
      'Lessons from a long essay',
      'Keep the first sentence.',
      'Make space',
      'Read it out loud.',
    ],
  );
  assert.doesNotMatch(JSON.stringify(postCalls), /author|min read|Share with/);
  await post.close();
  console.log('PASS · Medium story keeps title, subtitle, body, headings and quote');
  const unmarked = await open(
    'https://medium.com/following',
    `
    <div class="ab ac ad ae">
      <div role="link" data-href="/plans/membership"><h2>Upgrade your plan</h2><h3>Membership offer</h3></div>
      <div data-testid="post-preview"><div role="link" tabindex="0" data-href="/@paper/one-123456789abc">
        <div><h2>Reading outside</h2></div><div><h3>Take notes under a tree.</h3></div>
      </div></div>
      <div><a href="/@other/two-987654321abc"><h2>Staff choice</h2><p>Last week</p></a></div>
    </div>`,
  );
  const initial = calls.length;
  await click(unmarked);
  await unmarked
    .locator('seven-dock button:is([aria-description="双语阅读"],[data-state=empty])')
    .waitFor();
  assert.deepEqual(
    calls.slice(initial).flatMap((c) => c.input.items),
    ['Reading outside', 'Take notes under a tree.'],
  );
  await unmarked.close();
  console.log('PASS · feed without main landmark, generated CSS classes and membership banner');
  const cards = await open(
    'https://journal.example.org/latest',
    `
    <main style="width:620px">
      <div style="display:flex;gap:16px"><div style="min-width:0;flex:1">
        <a href="/details" style="display:block"><div id="clip" style="max-height:28px;overflow:hidden">
          <h2 style="margin:0;white-space:nowrap;text-overflow:ellipsis;overflow:hidden">Compact heading</h2></div></a>
        <p id="teaser" style="overflow:hidden;display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical">An introduction to a long story.</p>
      </div><img alt="cover" width="160" height="100"></div>
      <div id="bar" style="display:grid;grid-template-columns:1fr 100px;height:32px;overflow:hidden"><p style="margin:0;white-space:nowrap">Fixed label</p><button>Save</button></div>
      <p>Still reading.</p>
    </main>`,
  );
  const cover = await cards.locator('img').boundingBox();
  const beforeCards = calls.length;
  await click(cards);
  await cards.getByText('译文 Still reading.', { exact: true }).waitFor();
  await cards.locator('seven-dock button[aria-description="双语阅读"]').waitFor();
  assert.equal(
    await cards
      .locator(
        '#clip [data-seven-translate],#teaser [data-seven-translate],#bar [data-seven-translate]',
      )
      .count(),
    0,
  );
  assert.deepEqual(
    calls.slice(beforeCards).flatMap((c) => c.input.items),
    ['Compact heading', 'An introduction to a long story.', 'Still reading.'],
  );
  await cards.getByText('译文 Compact heading', { exact: true }).waitFor();
  await cards.getByText('译文 An introduction to a long story.', { exact: true }).waitFor();
  assert.deepEqual(await cards.locator('img').boundingBox(), cover);
  await cards.close();
  console.log('PASS · nested clipping, multi-column cards and fixed controls');
  const live = await open(
    'https://medium.com/feed',
    `
   <div role="main">
    <div role="link" data-href="/@writer/testing-111111111111"><h2>A fresh reading list</h2><h3>Where to begin.</h3></div>
    <div id="next"></div>
   </div>`,
  );
  await click(live);
  await live.getByText('译文 Where to begin.', { exact: true }).waitFor();
  const later = calls.length;
  await live.locator('#next').evaluate((el) => {
    const previous = el.previousElementSibling;
    previous.setAttribute('role', 'complementary');
    el.innerHTML =
      '<article data-testid="post-preview"><a href="/@writer/story"><h2>Next story</h2><h3>One more idea.</h3></a></article>';
  });
  await live.getByText('译文 Next story', { exact: true }).waitFor();
  await live.getByText('译文 One more idea.', { exact: true }).waitFor();
  assert.equal(await live.locator('[role=complementary] [data-seven-translate]').count(), 0);
  await live.locator('#next h2').evaluate((el) => {
    el.textContent = 'New headline';
  });
  await live.getByText('译文 New headline', { exact: true }).waitFor();
  assert.equal(await live.locator('#next [data-seven-translate]').count(), 2);
  assert.deepEqual(
    calls.slice(later).flatMap((c) => c.input.items),
    ['Next story', 'One more idea.', 'New headline'],
  );
  const startNew = calls.length;
  await live.locator('#next').evaluate((el) => {
    el.innerHTML =
      '<article><h2><a href="/@writer/short">Short stories</a></h2><p>A collection of recent essays.</p><p>Dec 12</p></article><article data-ad><h2>New sponsor</h2><p>New offer</p></article>';
  });
  await live.getByText('译文 Short stories', { exact: true }).waitFor();
  await live.locator('seven-dock button[aria-description="双语阅读"]').waitFor();
  assert.deepEqual(
    calls.slice(startNew).flatMap((c) => c.input.items),
    ['Short stories', 'A collection of recent essays.'],
  );
  await live.close();
  console.log(
    'PASS · infinite scroll, recycled cards and removal when the same node becomes a sidebar',
  );
}
