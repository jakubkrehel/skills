// In-page helpers for the viewport-audit skill. Load once per page, as an init
// script or by evaluating this file, then call window.__viewportAudit.
// Nothing here changes layout. mark() adds one overlay that unmark() removes,
// and probe() keeps its results in sessionStorage under "__viewportAudit".
(() => {
  if (window.__viewportAudit) return;

  const KEY = '__viewportAudit';
  const CAP = 6;
  const BROKEN = ['overflow', 'offscreen', 'vanished', 'clipped', 'spill', 'overlap', 'distorted'];
  const LEADS = ['wrapped', 'squeezed', 'orphan', 'longLines', 'lopsided', 'stretched', 'upscaled', 'covered', 'targets', 'tinyText', 'truncated', 'scrollers'];
  const CONTROLS = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="link"], [role="tab"], [role="menuitem"], [role="switch"], [role="checkbox"]';

  const round = Math.round;
  const css = (el) => getComputedStyle(el);
  const clips = (v) => v === 'hidden' || v === 'clip';
  const scrolls = (v) => v === 'auto' || v === 'scroll';

  function visible(el) {
    if (el.closest('[data-viewport-audit]')) return false;
    if (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, opacityProperty: true, visibilityProperty: true })) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    // The screen-reader-only pattern is on screen for nobody.
    const s = css(el);
    if (/inset\(50%\)/.test(s.clipPath) || /rect\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\)/.test(s.clip)) return false;
    return !(r.width <= 2 && r.height <= 2 && clips(s.overflowX));
  }

  function directText(el) {
    let out = '';
    for (const n of el.childNodes) if (n.nodeType === 3) out += n.nodeValue;
    return out.replace(/\s+/g, ' ').trim();
  }

  function lineRects(el) {
    const rects = [];
    const range = document.createRange();
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.nodeValue.trim()) continue;
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) if (r.width >= 1 && r.height >= 1) rects.push(r);
    }
    return rects;
  }

  function lineCount(rects) {
    const tops = [];
    for (const r of rects) if (!tops.some((t) => Math.abs(t - r.top) < r.height / 2)) tops.push(r.top);
    return tops.length;
  }

  // How far rendered text runs past the box that hides it, on one axis.
  function textPast(el, axis) {
    const b = el.getBoundingClientRect();
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    let past = 0;
    for (let n = walker.nextNode(), i = 0; n && i < 400; n = walker.nextNode(), i++) {
      if (!n.nodeValue.trim() || !visible(n.parentElement)) continue;
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) past = Math.max(past, axis === 'x' ? Math.max(r.right - b.right, b.left - r.left) : r.bottom - b.bottom);
    }
    return round(past);
  }

  const stableId = (id) => id && !/[:\s]|^\d|radix|headlessui|react-aria/.test(id) && document.querySelectorAll(`#${CSS.escape(id)}`).length === 1;

  function selector(el) {
    const parts = [];
    for (let node = el; node && node.nodeType === 1 && node !== document.documentElement; node = node.parentElement) {
      if (stableId(node.id)) {
        parts.unshift(`#${CSS.escape(node.id)}`);
        break;
      }
      const tag = node.tagName.toLowerCase();
      if (tag === 'body') {
        parts.unshift('body');
        break;
      }
      const same = node.parentElement ? [...node.parentElement.children].filter((c) => c.tagName === node.tagName) : [node];
      parts.unshift(same.length > 1 ? `${tag}:nth-of-type(${same.indexOf(node) + 1})` : tag);
    }
    return parts.join(' > ');
  }

  function item(el, detail, size) {
    const r = el.getBoundingClientRect();
    const cls = (el.getAttribute('class') || '').trim().replace(/\s+/g, ' ');
    const text = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('alt') || '').replace(/\s+/g, ' ').trim();
    return {
      sel: selector(el),
      cls: cls.length > 70 ? `${cls.slice(0, 70)}…` : cls,
      text: text.length > 40 ? `${text.slice(0, 40)}…` : text,
      detail,
      size: size ?? 0,
      box: [round(r.left + scrollX), round(r.top + scrollY), round(r.width), round(r.height)],
    };
  }

  const state = () => {
    try {
      return JSON.parse(sessionStorage.getItem(KEY)) || {};
    } catch {
      return {};
    }
  };
  const save = (s) => sessionStorage.setItem(KEY, JSON.stringify(s));

  // The first ancestor that confines the element on the inline axis, and how.
  function container(el, cache) {
    if (cache.has(el)) return cache.get(el);
    let out = null;
    const parent = el.parentElement;
    if (parent && parent !== document.body && parent !== document.documentElement) {
      const s = css(parent);
      if (scrolls(s.overflowX)) out = { el: parent, how: 'scroll' };
      else if (clips(s.overflowX)) out = { el: parent, how: 'clip' };
      else if (s.position !== 'fixed') out = container(parent, cache);
    }
    cache.set(el, out);
    return out;
  }

  // The nearest ancestor with a border or a fill that lets its content show
  // past its edge, stopping at anything that would hide or scroll it.
  function framed(el, cache) {
    if (!el || el === document.body || el === document.documentElement) return null;
    if (cache.has(el)) return cache.get(el);
    const s = css(el);
    let out;
    const boxed = s.display !== 'inline' && s.display !== 'contents' && (parseFloat(s.borderRightWidth) > 0 || !/rgba?\(0, 0, 0, 0\)|transparent/.test(s.backgroundColor));
    if (clips(s.overflowX) || scrolls(s.overflowX) || clips(s.overflowY) || scrolls(s.overflowY)) out = null;
    else if (['absolute', 'fixed'].includes(s.position)) out = boxed ? el : null;
    else if (s.display !== 'inline' && s.display !== 'contents' && (parseFloat(s.borderRightWidth) > 0 || !/rgba?\(0, 0, 0, 0\)|transparent/.test(s.backgroundColor))) out = el;
    else out = framed(el.parentElement, cache);
    cache.set(el, out);
    return out;
  }

  // True when one of two overlapping elements is hidden under an opaque layer
  // at the point where they meet, so nobody sees them collide.
  function covered(a, b, x, y) {
    if (x < 0 || y < 0 || x >= document.documentElement.clientWidth || y >= innerHeight) return false;
    const top = document.elementFromPoint(x, y);
    if (!top) return false;
    const upper = a.contains(top) || top.contains(a) ? a : b.contains(top) || top.contains(b) ? b : null;
    if (!upper) return true;
    const lower = upper === a ? b : a;
    for (let node = upper; node && !node.contains(lower); node = node.parentElement) {
      if (!/rgba?\(0, 0, 0, 0\)|transparent/.test(css(node).backgroundColor)) return true;
    }
    return false;
  }

  function fixedRoot(el, cache) {
    if (cache.has(el)) return cache.get(el);
    let out = null;
    if (el && el !== document.documentElement) {
      const p = css(el).position;
      out = p === 'fixed' ? el : fixedRoot(el.parentElement, cache);
      if (!out && p === 'sticky') out = el;
    }
    cache.set(el, out);
    return out;
  }

  function probe(opts = {}) {
    const run = opts.run || 'before';
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const found = {};
    const add = (check, entry) => (found[check] ||= []).push(entry);
    const containers = new Map();
    const fixedRoots = new Map();
    const culprits = new Map();
    const frames = new Map();
    const spills = new Map();
    const inks = [];
    const textBounds = { left: Infinity, right: -Infinity };

    const root = css(document.documentElement);
    const body = document.body ? css(document.body) : root;
    const masked = clips(root.overflowX) || clips(body.overflowX);
    const pageOverflow = Math.max(document.documentElement.scrollWidth, document.body ? document.body.scrollWidth : 0) - vw;

    const all = [...document.body.querySelectorAll('*')].filter(visible);

    for (const el of all) {
      const s = css(el);
      const r = el.getBoundingClientRect();
      const tag = el.tagName.toLowerCase();
      const text = directText(el);
      const fixed = fixedRoot(el, fixedRoots);
      const isFixed = fixed && css(fixed).position === 'fixed';
      const box = container(el, containers);

      // Text that a box hides is not on screen, so measure only what shows.
      const ownX = clips(s.overflowX) || scrolls(s.overflowX);
      const ownY = clips(s.overflowY) || scrolls(s.overflowY);
      const hider = box ? box.el.getBoundingClientRect() : null;
      const rects = [];
      for (const lr of text ? lineRects(el) : []) {
        const left = Math.max(lr.left, ownX ? r.left : -Infinity, hider ? hider.left : -Infinity);
        const right = Math.min(lr.right, ownX ? r.right : Infinity, hider ? hider.right : Infinity);
        const bottom = Math.min(lr.bottom, ownY ? r.bottom : Infinity);
        if (right - left >= 1 && bottom - lr.top >= 1) rects.push({ left, right, top: lr.top, bottom, width: right - left, height: bottom - lr.top });
      }

      // overflow: sticks out of the viewport with nothing confining it
      const inkRight = Math.max(r.right, ...rects.map((lr) => lr.right)) + scrollX;
      const scrollsPage = pageOverflow > 1 && !masked;
      // Wholly past the edge counts when it is in the flow. A panel moved there on purpose does not.
      const parked = !['static', 'relative'].includes(s.position) || s.transform !== 'none' || (el.parentElement && css(el.parentElement).transform !== 'none');
      if (!isFixed && !box && inkRight > vw + 1 && (r.left + scrollX < vw || scrollsPage || !parked) && !['html', 'body'].includes(tag)) culprits.set(el, inkRight - vw);
      if (!isFixed && !box && r.left + scrollX < -1 && r.right + scrollX > 0 && text) add('overflow', item(el, `${round(-r.left - scrollX)}px past the left edge, unreachable by scrolling`, -r.left - scrollX));

      // scrollers: content that scrolls sideways inside its own box
      if (scrolls(s.overflowX) && el.scrollWidth > el.clientWidth + 1) add('scrollers', item(el, `scrolls ${el.scrollWidth - el.clientWidth}px sideways`, el.scrollWidth - el.clientWidth));

      // clipped and truncated: a box that hides part of its own content
      if (el.clientWidth > 8 && el.clientHeight > 8) {
        const overX = el.scrollWidth - el.clientWidth;
        const overY = el.scrollHeight - el.clientHeight;
        const lineHeight = parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.2;
        if (clips(s.overflowX) && overX > 1 && el.innerText && el.innerText.trim()) {
          const past = textPast(el, 'x');
          if (s.textOverflow === 'ellipsis') add('truncated', item(el, `${overX}px of text behind an ellipsis`, overX));
          else if (past > 2) add('clipped', item(el, `${past}px of text clipped at the side`, past));
        }
        if (clips(s.overflowY) && overY > Math.max(3, lineHeight * 0.25) && el.innerText && el.innerText.trim()) {
          const clamp = s.webkitLineClamp && s.webkitLineClamp !== 'none';
          const past = clamp ? 0 : textPast(el, 'y');
          if (clamp) add('truncated', item(el, `clamped to ${s.webkitLineClamp} lines`, overY));
          else if (past > 2) add('clipped', item(el, `${past}px of text clipped at the bottom`, past));
        }
      }

      const control = el.matches(CONTROLS);

      if (rects.length) {
        for (const lr of rects) {
          if (!isFixed) {
            textBounds.left = Math.min(textBounds.left, lr.left);
            textBounds.right = Math.max(textBounds.right, lr.right);
          }
        }
        if (!fixed || isFixed) inks.push({ el, rects, label: tag === 'label', layer: isFixed ? fixed : null });

        const fontSize = parseFloat(s.fontSize);
        const lines = lineCount(rects);
        const words = text.split(' ').length;

        // spill: text leaves a box that has a visible edge
        const boxed = control || s.borderTopWidth !== '0px' || !/rgba?\(0, 0, 0, 0\)|transparent/.test(s.backgroundColor);
        if (boxed && s.display !== 'inline' && !clips(s.overflowX) && !clips(s.overflowY) && !scrolls(s.overflowY)) {
          let out = 0;
          for (const lr of rects) out = Math.max(out, lr.right - r.right - 3, r.left - lr.left - 3, lr.bottom - r.bottom - Math.max(4, fontSize * 0.3), r.top - lr.top - Math.max(4, fontSize * 0.3));
          if (out > 0) add('spill', item(el, `text runs ${round(out + 3)}px outside its own box`, out));
        }

        // spill, through a child: text leaves the nearest ancestor that draws an edge
        const frame = framed(el.parentElement, frames);
        if (frame && !['absolute', 'fixed'].includes(s.position)) {
          const f = frame.getBoundingClientRect();
          // A wrapper as wide as the viewport is the page itself, which overflow covers.
          const page = f.left + scrollX <= 1 && f.right + scrollX >= vw - 1;
          let out = 0;
          for (const lr of rects) out = Math.max(out, page ? 0 : lr.right - f.right, page ? 0 : f.left - lr.left, lr.top - f.bottom + 4);
          if (out > 1) spills.set(frame, Math.max(spills.get(frame) || 0, out));
        }

        // wrapped: a control label that broke onto a second line
        const buttonLike = el.matches('button, [role="button"], [role="tab"], [role="menuitem"], summary') || (tag === 'a' && (s.display !== 'inline' || el.closest('nav, header')));
        if (buttonLike && lines > 1) add('wrapped', item(el, `label wraps to ${lines} lines`, lines));

        // squeezed: a column too narrow for its words
        if (!buttonLike && lines >= 3 && words >= 3 && (words / lines <= 1.5 || text.length / lines < 12)) add('squeezed', item(el, `${lines} lines for ${words} words`, lines));

        // longLines: measure far past the readable range
        if (text.length >= 200 && lines >= 2) {
          const perLine = round(text.length / lines);
          if (perLine > 90) add('longLines', item(el, `about ${perLine} characters per line`, perLine));
        }

        // tinyText
        if (fontSize < 12 && text.length > 2) add('tinyText', item(el, `${Math.round(fontSize * 10) / 10}px text`, 12 - fontSize));
      }

      // targets: controls smaller than 24 by 24 CSS pixels
      if (control && (r.width < 24 || r.height < 24)) {
        const inline = tag === 'a' && s.display === 'inline' && el.parentElement && directText(el.parentElement).length > 0;
        const labelled = el.closest('label') || (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`));
        let extended = false;
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        if (cx > 12 && cy > 12 && cx < vw - 12 && cy < vh - 12) {
          extended = [[-11, 0], [11, 0], [0, -11], [0, 11]].every(([dx, dy]) => {
            const hit = document.elementFromPoint(cx + dx, cy + dy);
            return hit && (el.contains(hit) || hit.contains(el) && hit.matches(CONTROLS));
          });
        }
        if (!inline && !labelled && !extended) add('targets', item(el, `${round(r.width)}×${round(r.height)}px target`, 24 - Math.min(r.width, r.height)));
      }
      if (control && !['a', 'summary'].includes(tag) && (!fixed || isFixed)) inks.push({ el, rects: [r], control: true, layer: isFixed ? fixed : null });

      // stretched: a control far wider than anything it could hold
      if (el.matches('input:not([type="checkbox"]):not([type="radio"]):not([type="range"]), select, button, [role="button"]') && r.width > 800) add('stretched', item(el, `${round(r.width)}px wide control`, r.width));

      // distorted and upscaled media
      if (tag === 'img' && el.complete && el.naturalWidth > 0) {
        const svg = /\.svg(\?|#|$)|^data:image\/svg/.test(el.currentSrc || el.src);
        const drift = Math.abs(r.width / r.height / (el.naturalWidth / el.naturalHeight) - 1);
        if (s.objectFit === 'fill' && drift > 0.04) add('distorted', item(el, `drawn ${round(r.width)}×${round(r.height)} from a ${el.naturalWidth}×${el.naturalHeight} source`, drift * 100));
        else if (!svg && r.width > el.naturalWidth * 1.25 && r.width > 200) add('upscaled', item(el, `${el.naturalWidth}px source drawn ${round(r.width)}px wide`, r.width / el.naturalWidth));
      }

      // orphan: the last row of a grid or wrapping row holds one item
      if (/grid|flex/.test(s.display) && el.children.length >= 3) {
        const kids = [...el.children].filter((c) => visible(c) && !['absolute', 'fixed'].includes(css(c).position));
        const rows = [];
        for (const k of kids) {
          const kr = k.getBoundingClientRect();
          const mid = kr.top + kr.height / 2;
          const row = rows.find((x) => (mid > x.top && mid < x.bottom) || (x.mid > kr.top && x.mid < kr.bottom));
          if (row) row.n++, (row.width = Math.min(row.width, kr.width));
          else rows.push({ top: kr.top, bottom: kr.bottom, mid, n: 1, width: kr.width });
        }
        const widest = Math.max(0, ...rows.map((x) => x.n));
        if (rows.length >= 2 && widest >= 2) {
          const last = rows[rows.length - 1];
          const navRow = el.closest('header, nav, [role="toolbar"], [role="tablist"]');
          if (navRow && s.display.includes('flex')) add('wrapped', item(el, `row wraps onto ${rows.length} lines`, rows.length));
          else if (last.n === 1 && kids.length >= 3 && last.width < Math.min(...rows.filter((x) => x.n === widest).map((x) => x.width)) * 1.5) add('orphan', item(el, `${widest} columns, last row holds 1 of ${kids.length}`, widest));
        }
      }
    }

    for (const [frame, out] of spills) {
      if (!(found.spill || []).some((x) => x.sel === selector(frame))) add('spill', item(frame, `content runs ${round(out)}px outside this box`, out));
    }

    // Report the element that forces the width, not the ancestors it stretched.
    const INTRINSIC = 'table, pre, img, svg, video, iframe, canvas, input, select, textarea';
    const forces = (el) => el.matches(INTRINSIC) || css(el).whiteSpace.includes('nowrap') || [...el.querySelectorAll(INTRINSIC)].some((d) => culprits.has(d));
    const causes = new Map();
    for (const top of culprits.keys()) {
      if (culprits.has(top.parentElement)) continue;
      let el = top;
      while (!el.matches(INTRINSIC)) {
        const kids = [...el.children].filter((c) => culprits.has(c));
        if (!kids.length) break;
        // A child the box was stretched by narrows the box when it is taken out.
        // Its stretched siblings do not, and neither does a child of a fixed width box.
        const width = el.getBoundingClientRect().width;
        const widens = kids.slice(0, 12).filter((kid) => {
          const was = kid.style.getPropertyValue('display');
          const priority = kid.style.getPropertyPriority('display');
          kid.style.setProperty('display', 'none', 'important');
          const narrower = el.getBoundingClientRect().width < width - 1;
          kid.style.setProperty('display', was, priority);
          if (!was) kid.style.removeProperty('display');
          return narrower;
        });
        const sized = kids.length === 1 && !widens.length && culprits.get(el) > culprits.get(kids[0]) + 1;
        if (sized) break;
        const pick = widens.length === 1 ? widens : kids.length === 1 ? kids : kids.filter(forces);
        if (pick.length !== 1) break;
        el = pick[0];
      }
      causes.set(el, culprits.get(el));
    }
    const suffix = masked ? ', hidden by overflow on the root' : '';
    const byParent = new Map();
    for (const [el, by] of causes) byParent.set(el.parentElement, [...(byParent.get(el.parentElement) || []), { el, by }]);
    for (const [parent, list] of byParent) {
      const by = Math.max(...list.map((x) => x.by));
      if (list.length > 3) add('overflow', item(parent, `${list.length} children run up to ${round(by)}px past the right edge${suffix}`, by));
      else for (const x of list) add('overflow', item(x.el, `${round(x.by)}px past the right edge${suffix}`, x.by));
    }
    if (found.spill && found.overflow) found.spill = found.spill.filter((x) => !found.overflow.some((o) => o.sel === x.sel));
    if (found.spill && !found.spill.length) delete found.spill;

    // offscreen: fixed content outside the viewport that no scroll can reach
    const flagged = new Set();
    for (const el of all) {
      const fixed = fixedRoot(el, fixedRoots);
      if (!fixed || css(fixed).position !== 'fixed') continue;
      // A layer parked wholly off screen is a closed drawer, not lost content.
      const f = fixed.getBoundingClientRect();
      if (Math.min(f.right, vw) - Math.max(f.left, 0) < 2 || Math.min(f.bottom, vh) - Math.max(f.top, 0) < 2) continue;
      if (!directText(el) && !el.matches(CONTROLS)) continue;
      const r = el.getBoundingClientRect();
      const out = Math.max(r.right - vw, -r.left, r.bottom - vh, -r.top);
      if (out <= 1) continue;
      const horizontal = r.right - vw > 1 || r.left < -1;
      let reachable = false;
      for (let node = el.parentElement; node; node = node.parentElement) {
        const s = css(node);
        if (horizontal ? scrolls(s.overflowX) && node.scrollWidth > node.clientWidth : scrolls(s.overflowY) && node.scrollHeight > node.clientHeight) reachable = true;
        if (node === fixed) break;
      }
      if (!reachable && !flagged.has(fixed)) {
        flagged.add(fixed);
        add('offscreen', item(fixed, `fixed layer holds content ${round(out)}px outside the viewport with no scroll`, out));
      }
    }

    // covered: fixed and sticky bars eating the viewport
    let bars = 0;
    for (const el of new Set(fixedRoots.values())) {
      if (!el || !visible(el)) continue;
      const r = el.getBoundingClientRect();
      const w = Math.min(r.right, vw) - Math.max(r.left, 0);
      const h = Math.min(r.bottom, vh) - Math.max(r.top, 0);
      if (w < vw * 0.5 || h <= 0 || h > vh * 0.9) continue;
      bars += h;
    }
    if (bars / vh > 0.3) add('covered', { sel: 'body', cls: '', text: '', detail: `fixed and sticky bars cover ${round((bars / vh) * 100)}% of a ${vh}px tall viewport`, size: bars / vh, box: [0, 0, vw, round(bars)] });

    // overlap: text or controls drawn over other text or controls
    const flat = [];
    inks.forEach((ink, i) => ink.rects.forEach((r) => flat.push({ i, r })));
    flat.sort((a, b) => a.r.top - b.r.top);
    const seen = new Set();
    for (let a = 0; a < flat.length && seen.size < 40; a++) {
      for (let b = a + 1; b < flat.length && flat[b].r.top < flat[a].r.bottom; b++) {
        const A = inks[flat[a].i];
        const B = inks[flat[b].i];
        if (A === B || A.el.contains(B.el) || B.el.contains(A.el)) continue;
        if ((A.label && B.control) || (B.label && A.control)) continue;
        // A fixed layer over the page is by design. Two fixed layers colliding is not.
        if (!A.layer !== !B.layer) continue;
        const ra = flat[a].r;
        const rb = flat[b].r;
        const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
        const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
        if (w < 4 || h < 4 || h / Math.min(ra.height, rb.height) < 0.25) continue;
        if (covered(A.el, B.el, Math.max(ra.left, rb.left) + w / 2, Math.max(ra.top, rb.top) + h / 2)) continue;
        const key = `${Math.min(flat[a].i, flat[b].i)}:${Math.max(flat[a].i, flat[b].i)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        add('overlap', item(A.el, `overlaps ${selector(B.el)} by ${round(w)}×${round(h)}px`, w * h));
      }
    }

    // lopsided: the content sits against one side of a wide viewport
    if (vw >= 1024 && textBounds.right > 0) {
      const left = Math.max(0, textBounds.left);
      const right = Math.max(0, vw - textBounds.right);
      if (Math.abs(right - left) > vw * 0.2) add('lopsided', { sel: 'body', cls: '', text: '', detail: `${round(left)}px empty on the left, ${round(right)}px on the right`, size: Math.abs(right - left), box: [0, 0, vw, vh] });
    }

    const navControls = all.filter((el) => el.matches(CONTROLS) && el.closest('header, nav, [role="banner"], [role="navigation"]')).length;

    const meta = document.querySelector('meta[name="viewport"]');
    const content = meta ? meta.getAttribute('content') || '' : null;
    const notes = [];
    if (content === null) notes.push('no viewport meta tag, so phones lay the page out at desktop width');
    else {
      if (!/width\s*=\s*device-width/.test(content)) notes.push(`viewport meta does not set width=device-width: "${content}"`);
      if (/user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0*)?(\D|$)/.test(content)) notes.push(`viewport meta blocks zoom: "${content}"`);
    }
    if (pageOverflow > 1 && !found.overflow) notes.push(`the page scrolls ${pageOverflow}px sideways and no single element was isolated`);

    // Siblings that fail the same way are one entry, kept as the worst of them.
    const counts = {};
    for (const [check, list] of Object.entries(found)) {
      list.sort((a, b) => b.size - a.size);
      const shapes = new Map();
      for (const x of list) {
        const shape = x.sel.replace(/:nth-of-type\(\d+\)/g, '');
        if (shapes.has(shape)) shapes.get(shape).like++;
        else shapes.set(shape, Object.assign(x, { like: 0 }));
      }
      const merged = [...shapes.values()];
      for (const x of merged) if (x.like) x.detail += `, and ${x.like} sibling${x.like === 1 ? '' : 's'} like it`;
      counts[check] = merged.length;
      found[check] = merged.slice(0, CAP * 3);
    }

    const route = location.pathname + location.search + (opts.state ? ` [${opts.state}]` : '');
    const store = state();
    ((store[run] ||= {})[route] ||= {})[keyOf(vw, vh)] = { vh, pageOverflow: Math.max(0, pageOverflow), navControls, found, counts, notes };
    save(store);

    const brief = {};
    for (const [check, list] of Object.entries(found)) {
      brief[check] = list.slice(0, CAP).map((x) => `${x.sel}${x.text ? ` "${x.text}"` : ''}: ${x.detail}`);
      if (counts[check] > CAP) brief[check].push(`and ${counts[check] - CAP} more`);
    }
    const head = { run, route, width: vw, height: vh, pageOverflow: Math.max(0, pageOverflow), broken: BROKEN.filter((c) => found[c]), leads: LEADS.filter((c) => found[c]), notes };
    return opts.quiet ? `${route} ${vw}×${vh} broken: ${head.broken.join(' ') || 'none'} | leads: ${head.leads.join(' ') || 'none'}${notes.length ? ` | ${notes.join('; ')}` : ''}` : { ...head, found: brief };
  }

  // A viewport is keyed by its width. A landscape phone carries its height too,
  // so it never reads as one more portrait width.
  const keyOf = (vw, vh) => (vh < vw * 0.6 && vw < 1000 ? `${vw}×${vh}` : `${vw}`);
  const landscape = (key) => key.includes('×');
  const order = (keys) => [...keys].sort((x, y) => landscape(x) - landscape(y) || parseInt(x) - parseInt(y));

  function spans(keys, tested) {
    const out = [];
    let run = [];
    const flush = () => {
      if (run.length) out.push(run.length === 1 ? run[0] : `${run[0]}–${run[run.length - 1]}`);
      run = [];
    };
    for (const key of tested) {
      if (keys.includes(key) && !landscape(key)) run.push(key);
      else flush();
      if (keys.includes(key) && landscape(key)) out.push(key);
    }
    flush();
    return out.join(', ');
  }

  function grouped(run) {
    const store = state()[run] || {};
    const routes = {};
    for (const [route, byKey] of Object.entries(store)) {
      const tested = order(Object.keys(byKey));
      const groups = new Map();
      const notes = new Map();
      for (const key of tested) {
        for (const note of byKey[key].notes) notes.set(note, [...(notes.get(note) || []), key]);
        for (const [check, list] of Object.entries(byKey[key].found)) {
          for (const x of list) {
            const id = `${check}|${x.sel}`;
            const g = groups.get(id) || { check, sel: x.sel, cls: x.cls, text: x.text, widths: [], worst: x, at: key };
            g.widths.push(key);
            if (x.size > g.worst.size) (g.worst = x), (g.at = key);
            groups.set(id, g);
          }
        }
      }
      // A band with fewer navigation controls than both neighbours lost its menu.
      const portrait = tested.filter((key) => !landscape(key));
      const bands = [];
      for (const key of portrait) {
        const n = byKey[key].navControls ?? 0;
        const last = bands[bands.length - 1];
        if (last && last.n === n) last.widths.push(key);
        else bands.push({ n, widths: [key] });
      }
      bands.forEach((band, i) => {
        const prev = bands[i - 1];
        const next = bands[i + 1];
        if (prev && next && band.n < prev.n && band.n < next.n) {
          groups.set(`vanished|${band.widths[0]}`, { check: 'vanished', sel: 'header, nav', cls: '', text: '', widths: band.widths, at: band.widths[0], worst: { size: 0, detail: `${band.n} navigation controls visible, against ${prev.n} at ${prev.widths[prev.widths.length - 1]} and ${next.n} at ${next.widths[0]}` } });
        }
      });
      const scroll = tested.filter((key) => byKey[key].pageOverflow > 1).map((key) => ({ key, px: byKey[key].pageOverflow }));
      routes[route] = { tested, scroll, groups: [...groups.values()], notes: [...notes].map(([note, widths]) => ({ note, widths })) };
    }
    // An opened state repeats the page beneath it. Keep only what the state adds.
    for (const [route, entry] of Object.entries(routes)) {
      const base = routes[route.replace(/ \[[^\]]*\]$/, '')];
      if (!base || base === entry) continue;
      const known = new Set(base.groups.map((g) => `${g.check}|${g.sel}`));
      const own = entry.groups.filter((g) => !known.has(`${g.check}|${g.sel}`));
      entry.shared = entry.groups.length - own.length;
      entry.groups = own;
      entry.notes = [];
    }
    return routes;
  }

  const tierOf = (check) => (BROKEN.includes(check) ? 'BROKEN' : 'lead  ');

  function digest(run = 'before') {
    const lines = [];
    const all = grouped(run);
    for (const [route, { tested, scroll, groups, notes, shared }] of Object.entries(all)) {
      // A state is probed at a few widths, so "every width" is judged against its page.
      const page = (all[route.replace(/ \[[^\]]*\]$/, '')] || {}).tested || tested;
      lines.push(`${route}  (${tested.length} viewport${tested.length === 1 ? '' : 's'}: ${tested.join(' ')})${shared ? `  plus ${shared} already listed for the page beneath` : ''}`);
      if (scroll.length) lines.push(`  page scrolls sideways at ${spans(scroll.map((x) => x.key), tested)}, worst ${Math.max(...scroll.map((x) => x.px))}px`);
      for (const { note, widths } of notes) lines.push(`  note  ${spans(widths, tested)}  ${note}`);
      for (const check of [...BROKEN, ...LEADS]) {
        const rows = groups.filter((g) => g.check === check);
        const cap = BROKEN.includes(check) ? CAP * 4 : CAP;
        for (const g of rows.slice(0, cap)) {
          const every = g.widths.length === tested.length && tested.length >= page.length && tested.length > 1 ? '  [every width]' : '';
          lines.push(`  ${tierOf(check)}  ${check}  ${spans(g.widths, tested)}${every}  ${g.sel}${g.cls ? `  .${g.cls.split(' ').slice(0, 4).join('.')}` : ''}${g.text ? `  "${g.text}"` : ''}  ${g.worst.detail} at ${g.at}`);
        }
        if (rows.length > cap) lines.push(`  ${tierOf(check)}  ${check}  and ${rows.length - cap} more elements`);
      }
      if (!groups.length && !notes.length) lines.push('  nothing measured');
    }
    return lines.length ? lines : [`no probe results stored for run "${run}"`];
  }

  // A fix that wraps or moves an element changes its selector, so entries are
  // matched by selector first and by their text second.
  function compare(a = 'before', b = 'after') {
    const before = grouped(a);
    const after = grouped(b);
    const out = { pageScroll: [], resolved: [], remaining: [], added: [], notProbedAgain: [], probedInOneRunOnly: [] };
    let cured = 0;
    const line = (route, g) => `${route}  ${tierOf(g.check)}  ${g.check}  ${g.sel}${g.text ? `  "${g.text}"` : ''}`;
    for (const [route, was] of Object.entries(before)) {
      const now = after[route];
      if (!now) {
        out.notProbedAgain.push(route);
        continue;
      }
      const then = Object.fromEntries(was.scroll.map((x) => [x.key, x.px]));
      const today = Object.fromEntries(now.scroll.map((x) => [x.key, x.px]));
      for (const key of order(new Set([...Object.keys(then), ...Object.keys(today)]))) {
        if (then[key] && !today[key]) cured++;
        else if ((then[key] || 0) !== (today[key] || 0)) out.pageScroll.push(`${route}  at ${key}: ${then[key] || 0}px sideways before, ${today[key] || 0}px after`);
      }
      const once = [...was.tested.filter((k) => !now.tested.includes(k)).map((k) => `${k} before only`), ...now.tested.filter((k) => !was.tested.includes(k)).map((k) => `${k} after only`)];
      if (once.length) out.probedInOneRunOnly.push(`${route}  ${once.join(', ')}`);
      const left = new Set(now.groups);
      const match = (g) => [...left].find((x) => x.check === g.check && x.sel === g.sel) || (g.text && [...left].find((x) => x.check === g.check && x.text === g.text));
      for (const g of was.groups) {
        const hit = match(g);
        if (!hit) out.resolved.push(`${line(route, g)}  was ${spans(g.widths, was.tested)}`);
        else {
          left.delete(hit);
          out.remaining.push(`${line(route, g)}  was ${spans(g.widths, was.tested)}, now ${spans(hit.widths, now.tested)}: ${hit.worst.detail}`);
        }
      }
      for (const g of left) out.added.push(`${line(route, g)}  ${spans(g.widths, now.tested)}: ${g.worst.detail}`);
    }
    if (cured) out.pageScroll.unshift(`${cured} viewport${cured === 1 ? '' : 's'} scrolled sideways before and no longer do${out.pageScroll.length ? '. The rows below still do, or do now' : ''}`);
    for (const [route, now] of Object.entries(after)) {
      if (!before[route]) for (const g of now.groups) out.added.push(`${line(route, g)}  ${spans(g.widths, now.tested)}: ${g.worst.detail}`);
    }
    return out;
  }

  function breakpoints() {
    const rootSize = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const viewport = new Set();
    const containerQueries = new Set();
    const unreadable = [];
    const re = /(min-width|max-width|width)\s*(:|[<>]=?)\s*([\d.]+)(px|rem|em)/g;
    const px = (n, unit) => (unit === 'px' ? n : n * (unit === 'rem' ? rootSize : 16));
    const read = (text, into) => {
      for (const m of text.matchAll(re)) {
        let value = px(parseFloat(m[3]), m[4]);
        // max-width: 767px and width <= 767px put the next layout at 768
        if (m[1] === 'max-width' || m[2] === '<=' || m[2] === '>') value += m[4] === 'px' ? 1 : 0.02;
        into.add(Math.ceil(value - 0.001));
      }
    };
    const walk = (rules) => {
      for (const rule of rules || []) {
        if (rule.media) read(rule.media.mediaText, viewport);
        else if (typeof CSSContainerRule !== 'undefined' && rule instanceof CSSContainerRule) read(rule.conditionText || rule.containerQuery || '', containerQueries);
        try {
          if (rule.cssRules) walk(rule.cssRules);
          if (rule.styleSheet) walk(rule.styleSheet.cssRules);
        } catch {
          unreadable.push(rule.href || 'imported stylesheet');
        }
      }
    };
    for (const sheet of document.styleSheets) {
      try {
        if (sheet.media && sheet.media.mediaText) read(sheet.media.mediaText, viewport);
        walk(sheet.cssRules);
      } catch {
        unreadable.push(sheet.href || 'inline stylesheet');
      }
    }
    const points = [...viewport].filter((v) => v > 320 && v <= 3840).sort((a, b) => a - b);
    const height = (w) => (w < 600 ? 844 : w < 1024 ? 1024 : w < 1536 ? 800 : 1080);
    const top = Math.max(1920, ...points);
    const widths = [...new Set([320, 390, ...points.flatMap((p) => [p - 1, p]), top])].sort((a, b) => a - b);
    return {
      breakpoints: points,
      containerQueries: [...containerQueries].sort((a, b) => a - b),
      unreadable,
      viewports: [...widths.map((w) => [w, height(w)]), [844, 390]],
    };
  }

  async function settle(opts = {}) {
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));
    if (document.fonts && document.fonts.ready) await Promise.race([document.fonts.ready, wait(3000)]);
    const scroller = document.scrollingElement || document.documentElement;
    const step = Math.max(200, window.innerHeight * 0.8);
    for (let y = 0, n = 0; y < scroller.scrollHeight && n < 60; y += step, n++) {
      scroller.scrollTo({ top: y, behavior: 'instant' });
      await wait(40);
    }
    scroller.scrollTo({ top: 0, behavior: 'instant' });
    const images = [...document.images].filter((img) => !img.complete);
    await Promise.race([Promise.all(images.map((img) => new Promise((done) => (img.onload = img.onerror = done)))), wait(4000)]);
    for (const animation of document.getAnimations()) {
      try {
        animation.finish();
      } catch {
        // an infinite animation has no end to jump to
      }
    }
    await wait(opts.wait ?? 150);
    return { width: document.documentElement.clientWidth, height: window.innerHeight, pageHeight: scroller.scrollHeight, screens: screens() };
  }

  // One screen per step, less whatever fixed and sticky bars keep covered.
  function screens() {
    const scroller = document.scrollingElement || document.documentElement;
    const vw = document.documentElement.clientWidth;
    let bars = 0;
    for (const el of document.body.querySelectorAll('*')) {
      const s = css(el);
      if ((s.position !== 'fixed' && s.position !== 'sticky') || !visible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width >= vw * 0.5 && r.height < innerHeight * 0.4 && (r.top <= 1 || r.bottom >= innerHeight - 1)) bars += r.height;
    }
    const step = Math.max(innerHeight * 0.5, innerHeight - bars);
    const last = Math.max(0, scroller.scrollHeight - innerHeight);
    const out = [];
    for (let y = 0; y < last && out.length < 15; y += step) out.push(round(y));
    out.push(last);
    return [...new Set(out)];
  }

  function scroll(y) {
    (document.scrollingElement || document.documentElement).scrollTo({ top: y, behavior: 'instant' });
    return window.scrollY;
  }

  function unmark() {
    document.querySelectorAll('[data-viewport-audit]').forEach((n) => n.remove());
    return true;
  }

  function mark(targets, opts = {}) {
    unmark();
    const list = Array.isArray(targets) ? targets : [targets];
    const color = opts.color === 'green' || opts.color === 'after' ? '#16a34a' : opts.color && opts.color.startsWith('#') ? opts.color : '#e11d48';
    const resolved = list.map((t, i) => {
      const target = typeof t === 'string' ? { sel: t } : t;
      const el = target.sel ? document.querySelector(target.sel) : null;
      return { target, el, label: target.label ?? String(i + 1) };
    });
    const first = resolved.find((x) => x.el);
    if (typeof opts.scrollY === 'number') window.scrollTo({ left: 0, top: opts.scrollY, behavior: 'instant' });
    else if (first && opts.scroll !== false) {
      first.el.scrollIntoView({ block: first.el.getBoundingClientRect().height > innerHeight ? 'start' : 'center', behavior: 'instant' });
      window.scrollTo({ left: 0, top: Math.max(0, scrollY - (first.el.getBoundingClientRect().height > innerHeight ? 80 : 0)), behavior: 'instant' });
    }

    const layer = document.createElement('div');
    layer.setAttribute('data-viewport-audit', '');
    layer.style.cssText = 'position:absolute;top:0;left:0;width:0;height:0;z-index:2147483647;pointer-events:none;';
    const vw = document.documentElement.clientWidth;
    const out = [];
    for (const { target, el, label } of resolved) {
      let x, y, w, h;
      if (el) {
        const r = el.getBoundingClientRect();
        const s = css(el);
        // Text that leaves its box is part of what the mark has to show.
        const inkW = clips(s.overflowX) || scrolls(s.overflowX) ? r.width : Math.max(r.width, el.scrollWidth);
        [x, y, w, h] = [r.left + scrollX, r.top + scrollY, inkW, r.height];
      } else if (target.box) {
        [x, y, w, h] = target.box;
      } else {
        out.push({ label, matched: false, sel: target.sel });
        continue;
      }
      const pad = 4;
      const left = Math.max(2, x - pad);
      const right = Math.min(Math.max(vw, document.documentElement.scrollWidth) - 2, x + w + pad);
      const cut = x + w > vw + 1 && scrollX === 0;
      const box = document.createElement('div');
      box.style.cssText = `position:absolute;box-sizing:border-box;left:${left}px;top:${Math.max(2, y - pad)}px;width:${Math.max(8, (cut ? vw : right) - left)}px;height:${h + pad * 2}px;border:2px solid ${color};${cut ? 'border-right:2px dashed ' + color + ';' : ''}border-radius:6px;box-shadow:0 0 0 1px rgba(255,255,255,.9), inset 0 0 0 1px rgba(255,255,255,.9);`;
      const tag = document.createElement('div');
      tag.textContent = label;
      const inside = y - pad < 24;
      tag.style.cssText = `position:absolute;left:-2px;${inside ? 'top:-2px;border-radius:6px 0 6px 0;' : 'top:-22px;border-radius:6px 6px 6px 0;'}height:20px;min-width:20px;padding:0 6px;box-sizing:border-box;background:${color};color:#fff;font:600 12px/20px ui-sans-serif,system-ui,sans-serif;text-align:center;white-space:nowrap;`;
      box.appendChild(tag);
      layer.appendChild(box);
      out.push({ label, matched: true, sel: target.sel, box: [round(x), round(y), round(w), round(h)], cutByViewport: cut });
    }
    document.documentElement.appendChild(layer);
    return { scrollY: round(scrollY), marks: out };
  }

  function at(x, y) {
    const el = document.elementFromPoint(x, y);
    if (!el) return null;
    const chain = [];
    for (let node = el; node && node !== document.body && chain.length < 4; node = node.parentElement) chain.push(item(node, node.tagName.toLowerCase()));
    return chain.map((c) => ({ sel: c.sel, cls: c.cls, text: c.text, box: c.box }));
  }

  // The stored runs as text, for a driver whose page does not outlive one script.
  const dump = () => sessionStorage.getItem(KEY) || '{}';
  function load(json) {
    sessionStorage.setItem(KEY, typeof json === 'string' ? json : JSON.stringify(json));
    return Object.keys(state());
  }

  function reset(run) {
    const store = state();
    if (run) delete store[run];
    save(run ? store : {});
    return true;
  }

  window.__viewportAudit = { probe, digest, compare, breakpoints, settle, screens, scroll, mark, unmark, at, reset, dump, load };
})();
