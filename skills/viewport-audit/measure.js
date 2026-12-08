(() => {
  const state = { width: null, sizes: null, marks: null };
  const clipping = /auto|scroll|hidden|clip/;
  const freeze = '*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important;caret-color:transparent!important}';

  const label = (el) => {
    const id = el.id ? `#${CSS.escape(el.id)}` : '';
    const classes = [...el.classList].slice(0, 2).map((c) => `.${CSS.escape(c)}`).join('');
    return el.localName + id + classes;
  };

  const clipped = (el) => {
    for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      if (clipping.test(getComputedStyle(p).overflowX)) return true;
    }
    return false;
  };

  const offenders = () => {
    const edge = document.documentElement.clientWidth;
    const hits = [];
    for (const el of document.body.querySelectorAll('*')) {
      if (el.ownerSVGElement) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || (r.right <= edge + 0.5 && r.left >= -0.5)) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || clipped(el)) continue;
      hits.push({ el, left: Math.round(r.left), right: Math.round(r.right) });
    }
    return hits.filter((h) => !hits.some((o) => o !== h && h.el.contains(o.el)));
  };

  const styleSelectors = (list, out = []) => {
    for (const rule of list) {
      if (rule.selectorText) out.push(rule.selectorText.replace(/::?[\w-]*(?:\([^)]*\))?(?=,|$)/g, ''));
      if (rule.cssRules) styleSelectors(rule.cssRules, out);
    }
    return out;
  };

  const queryRules = (list, out = []) => {
    for (const rule of list) {
      if (rule instanceof CSSContainerRule) out.push(rule);
      else if (rule.cssRules) queryRules(rule.cssRules, out);
    }
    return out;
  };

  const nearestContainer = (el, name, boxes) => {
    for (let p = el.parentElement; p; p = p.parentElement) {
      if (boxes.has(p) && (!name || getComputedStyle(p).containerName.split(' ').includes(name))) return p;
    }
    return null;
  };

  const thresholdsByBox = (boxes) => {
    const marks = new Map();
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    for (const sheet of document.styleSheets) {
      let rules = [];
      try {
        rules = queryRules(sheet.cssRules);
      } catch {}
      for (const rule of rules) {
        if (!/width|inline-size/.test(rule.containerQuery)) continue;
        for (const selector of styleSelectors(rule.cssRules)) {
          let matched = [];
          try {
            matched = document.querySelectorAll(selector);
          } catch {}
          for (const el of matched) {
            const box = nearestContainer(el, rule.containerName, boxes);
            if (!box) continue;
            const em = parseFloat(getComputedStyle(box).fontSize);
            const unit = { px: 1, em, rem };
            const set = marks.get(box) ?? new Set();
            for (const m of rule.containerQuery.matchAll(/(\d*\.?\d+)(px|rem|em)/g)) set.add(+m[1] * unit[m[2]]);
            marks.set(box, set);
          }
        }
      }
    }
    return marks;
  };

  const inlineSize = (el) => {
    const cs = getComputedStyle(el);
    const sides = ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'];
    return el.getBoundingClientRect().width - sides.reduce((sum, s) => sum + parseFloat(cs[s]), 0);
  };

  const measure = () => {
    const width = innerWidth;
    const scroll = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    const hits = offenders();
    const lines = [];
    const failed = scroll > 0 || hits.length > 0;
    if (failed) {
      lines.push(`${width} scrolls ${Math.max(scroll, 0)}px sideways`);
      for (const h of hits.slice(0, 5)) lines.push(`  ${label(h.el)} spans ${h.left} to ${h.right}`);
      if (hits.length > 5) lines.push(`  ${hits.length - 5} more`);
    }

    const boxes = [...document.body.querySelectorAll('*')].filter((el) => /size/.test(getComputedStyle(el).containerType));
    state.marks ??= thresholdsByBox(new Set(boxes));
    const sizes = boxes.map(inlineSize);
    const crossings = new Set();
    boxes.forEach((el, i) => {
      if (!state.sizes || state.sizes[i] === undefined) return;
      for (const t of state.marks.get(el) ?? []) {
        if (state.sizes[i] < t !== sizes[i] < t) crossings.add(`  ${label(el)} crosses ${Math.round(t)}px between ${state.width} and ${width}`);
      }
    });
    lines.push(...crossings);
    state.width = width;
    state.sizes = sizes;
    return { width, failed, scroll, lines };
  };

  const settle = async () => {
    if (!document.getElementById('viewport-audit-freeze')) {
      const style = document.createElement('style');
      style.id = 'viewport-audit-freeze';
      style.textContent = freeze;
      document.head.append(style);
    }
    document.querySelectorAll('img[loading="lazy"]').forEach((img) => {
      img.loading = 'eager';
    });
    scrollTo(0, document.documentElement.scrollHeight);
    await new Promise((done) => setTimeout(done, 300));
    scrollTo(0, 0);
    await Promise.all([document.fonts.ready, ...[...document.images].map((img) => img.decode().catch(() => {}))]);
  };

  window.__viewportAudit = { measure, settle };
})();
