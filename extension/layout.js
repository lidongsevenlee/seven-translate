(() => {
  if (globalThis.__sevenLayout) return;
  const region = 'section,div,article,ul,ol,[role="region"],[role="list"],[role="feed"]';
  const link = 'a[href],[role="link"]';
  const title = 'h1,h2,h3,[role="heading"]';
  const own = '[data-seven-translate]';

  // Each traversal shares a bounded sample of original text and sibling geometry.
  function regions(scope, exclude) {
    const samples = new WeakMap();
    const decisions = new WeakMap();
    const groups = new WeakMap();
    function sample(box) {
      if (samples.has(box)) return samples.get(box);
      let characters = 0,
        linked = 0,
        links = 0,
        headings = 0,
        paragraphs = 0,
        left = 120;
      function visit(node, inLink) {
        if (node.nodeType === 3) {
          const length = node.nodeValue.trim().length;
          characters += length;
          if (inLink) linked += length;
          return;
        }
        if (node.nodeType !== 1 || node.matches(exclude)) return;
        if (node.matches(link)) {
          links++;
          inLink = true;
        }
        if (node.matches(title)) headings++;
        if (node.matches('p,blockquote')) paragraphs++;
        for (let child = node.firstChild; child && left-- > 0; child = child.nextSibling)
          visit(child, inLink);
      }
      visit(box, false);
      const result = {
        characters,
        links,
        headings,
        paragraphs,
        linkShare: linked / Math.max(1, characters),
        density: characters / Math.max(1, headings + paragraphs, links),
      };
      samples.set(box, result);
      return result;
    }

    function siblings(parent) {
      if (groups.has(parent)) return groups.get(parent);
      const children = [];
      for (
        let child = parent.firstElementChild;
        child && children.length < 20;
        child = child.nextElementSibling
      ) {
        if (child.matches(own)) continue;
        const rect = child.getBoundingClientRect();
        if (rect.width && rect.height) children.push({ child, rect });
      }
      groups.set(parent, children);
      return children;
    }
    function auxiliary(box) {
      const rect = box.getBoundingClientRect();
      if (!rect.width || !rect.height) return false;
      const style = getComputedStyle(box);
      const floating = style.position === 'fixed' || style.position === 'sticky';
      if (floating && rect.height < 100 && !box.matches('article,[role="article"]')) return true;
      // A small reading viewport alone says nothing about a column's purpose.
      if (rect.width < innerWidth * 0.43 && box.parentElement.childElementCount > 1) {
        const wider = siblings(box.parentElement).find(
          ({ child, rect: other }) =>
            other.width > rect.width * 1.55 &&
            (other.left >= rect.right - 2 || other.right <= rect.left + 2) &&
            other.top < rect.bottom &&
            other.bottom > rect.top &&
            sample(child).characters >= 60,
        );
        if (wider) {
          const s = sample(box);
          if (s.linkShare > 0.45 || s.density < 52 || s.characters < 100 || floating) return true;
        }
      }
      if (box.childElementCount < 3) return false;
      const s = sample(box);
      if (s.links < 3 || s.linkShare < 0.75 || s.density > 32 || (s.headings && s.paragraphs >= 2))
        return false;
      const repeats = new Map();
      for (const { child } of siblings(box)) {
        if (!child.matches(link) && !child.querySelector(link)) continue;
        const key = child.tagName + '/' + child.firstElementChild?.tagName;
        const count = (repeats.get(key) || 0) + 1;
        if (count >= 3) return true;
        repeats.set(key, count);
      }
      return false;
    }
    function allowed(box) {
      if (box === scope || !box) return true;
      if (!decisions.has(box))
        decisions.set(box, allowed(box.parentElement) && (!box.matches(region) || !auxiliary(box)));
      return decisions.get(box);
    }
    return allowed;
  }

  function overlaps(rect, other) {
    if (!other || other.matches('script,style,link,' + own)) return false;
    const bounds = other.getBoundingClientRect();
    if (
      bounds.width < 2 ||
      bounds.height < 2 ||
      bounds.top >= rect.bottom - 2 ||
      bounds.bottom <= rect.top + 2 ||
      bounds.left >= rect.right - 2 ||
      bounds.right <= rect.left + 2
    )
      return false;
    const style = getComputedStyle(other);
    if (
      style.visibility === 'hidden' ||
      style.opacity === '0' ||
      style.position === 'fixed' ||
      style.position === 'sticky'
    )
      return false;
    // Wrapped inline links can have a bounding box spanning empty space.
    return [...other.getClientRects()].some(
      (r) =>
        r.top < rect.bottom - 2 &&
        r.bottom > rect.top + 2 &&
        r.left < rect.right - 2 &&
        r.right > rect.left + 2,
    );
  }
  function fits(node) {
    const rect = node.getBoundingClientRect();
    if (
      !rect.width ||
      !rect.height ||
      node.scrollWidth > node.clientWidth + 1 ||
      node.scrollHeight > node.clientHeight + 1
    )
      return false;
    let column = true;
    for (let branch = node; branch && branch !== document.body; branch = branch.parentElement) {
      if (
        overlaps(rect, branch.nextElementSibling) ||
        overlaps(rect, branch.previousElementSibling)
      )
        return false;
      const box = branch.parentElement;
      const style = getComputedStyle(box);
      if (style.display === 'contents' || style.display === 'inline') continue;
      const clipY = ['clip', 'hidden'].includes(style.overflowY);
      const clipX = ['clip', 'hidden'].includes(style.overflowX);
      if (column || clipX || clipY) {
        const bounds = box.getBoundingClientRect();
        if ((column || clipX) && (rect.left < bounds.left - 2 || rect.right > bounds.right + 2))
          return false;
        if (clipY && (rect.top < bounds.top - 2 || rect.bottom > bounds.bottom + 2)) return false;
        column = false;
      }
      if (['auto', 'scroll'].includes(style.overflowY)) break;
    }
    return true;
  }

  function fit(node) {
    if (fits(node)) return node;
    // Site rules can target every span. Restrict the repair to the inserted text.
    node.style.cssText +=
      ';display:block!important;position:static!important;box-sizing:border-box!important;width:auto!important;max-width:100%!important;min-width:0!important;height:auto!important;max-height:none!important;white-space:normal!important;overflow-wrap:anywhere!important;line-height:1.45!important;margin-block:3px!important';
    if (fits(node)) return node;
    node.remove();
    return null;
  }

  globalThis.__sevenLayout = { regions, fit };
})();
