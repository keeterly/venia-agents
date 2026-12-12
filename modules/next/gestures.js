/* Build 867: ONE SET OF GESTURES FOR EVERY LIST IN coreOS (touch only).

   The same language as the phone tab bar (862), so a row behaves the same
   way in every module:
   - Tap: what it did before (open, tick). Nothing here changes a tap.
   - Press and hold (450 ms): the row lifts and its short menu opens.
   - Hold, then move: the row follows your finger and the others make room;
     let go to drop it in its new place. A row can also be dropped on a
     target the list names (Brainstorm: a loose task onto a goal).
   - Swipe right: the list's "done" act. Swipe left: its "later" act. A
     swipe never deletes; delete lives in the hold menu, with Undo.
   A mouse is left alone, so a computer keeps its buttons and menus.

   A list opts in with VN.gestures.register({ ... }):
     row(el)        -> the row element under el, or null
     ok(row)        -> false to leave this row alone (optional)
     id(row)        -> the row's id
     menu(row)      -> menu items for VN.menu (hold, no move)
     swipe(row)     -> { right: 'Done', left: 'Later' } (either may be absent)
     onSwipe(row, 'right'|'left')
     list(row)      -> the element holding the rows that reorder together
     rows(list)     -> those rows, in order (optional; default the list's
                       children that row() accepts)
     onReorder(row, ids)   -> called with the new order of the list's ids
     drop(el, row)  -> a drop target under the finger, or null (optional)
     onDrop(row, target)
   Each callback goes through the module's own setters, so what a gesture
   writes is exactly what the matching button writes. Give each row the
   class vn-g-row (gestures.css), so a sideways swipe or a hold isn't taken
   by the page for scrolling or selecting text. */
(function(){
  'use strict';
  const VN = window.VN;
  if (!VN || VN.gestures) return;
  const H = document.documentElement;
  const HOLD_MS = 450, MOVE = 10, SWIPE = 80, MAXX = 140;
  const regs = [];
  let g = null, swallowAt = 0;
  const on = () => H.classList.contains('vn-on');
  const buzz = (n) => { try { navigator.vibrate && navigator.vibrate(n); } catch(e){} };
  const call = (f, ...a) => { try { return typeof f === 'function' ? f(...a) : undefined; } catch(e){ console.warn('[VN] gestures', e); } };

  function find(el){
    if (!el || !el.closest) return null;
    if (el.closest('button[data-nogesture], input, textarea, select, a, .vn-menu, [contenteditable="true"]')) return null;
    for (const r of regs) {
      const row = call(r.row, el);
      if (row && call(r.ok || (() => true), row) !== false) return { r, row };
    }
    return null;
  }
  function rowsOf(r, list){
    if (!list) return [];
    if (r.rows) return call(r.rows, list) || [];
    return Array.from(list.children).filter(c => call(r.row, c) === c);
  }
  function reset(row){
    if (!row) return;
    row.classList.remove('vn-g-lift', 'vn-g-drag', 'vn-g-sw', 'vn-g-sw-right', 'vn-g-sw-left', 'vn-g-sw-go');
    row.style.transform = ''; row.style.transition = ''; row.style.zIndex = ''; row.style.pointerEvents = '';
    delete row.dataset.gsw;
  }
  function clearShift(){ if (!g || !g.sibs) return; g.sibs.forEach(s => { s.style.transform = ''; s.style.transition = ''; }); }
  function clearDrop(){ if (g && g.over) { g.over.classList.remove('vn-g-over'); g.over = null; } }
  function end(){
    if (!g) return;
    clearTimeout(g.timer);
    clearShift(); clearDrop(); reset(g.row);
    H.classList.remove('vn-g-busy');
    g = null;
  }
  function scroller(el){
    let p = el && el.parentElement;
    while (p && p !== document.body) { const s = getComputedStyle(p); if (/(auto|scroll)/.test(s.overflowY) && p.scrollHeight > p.clientHeight) return p; p = p.parentElement; }
    return null;
  }

  document.addEventListener('pointerdown', ev => {
    if (!on() || ev.pointerType === 'mouse' || !ev.isPrimary || g) return;
    const f = find(ev.target); if (!f) return;
    g = { r: f.r, row: f.row, pid: ev.pointerId, x0: ev.clientX, y0: ev.clientY, x: ev.clientX, y: ev.clientY, mode: 'wait' };
    g.timer = setTimeout(() => {
      if (!g || g.mode !== 'wait') return;
      g.mode = 'held';
      g.row.classList.add('vn-g-lift');
      H.classList.add('vn-g-busy');
      buzz(10);
    }, HOLD_MS);
  }, true);

  document.addEventListener('pointermove', ev => {
    if (!g || ev.pointerId !== g.pid) return;
    g.x = ev.clientX; g.y = ev.clientY;
    const dx = g.x - g.x0, dy = g.y - g.y0;
    if (g.mode === 'wait') {
      if (Math.abs(dx) < MOVE && Math.abs(dy) < MOVE) return;
      clearTimeout(g.timer);
      const sw = Math.abs(dx) > Math.abs(dy) * 1.2 ? (call(g.r.swipe || (() => null), g.row) || null) : null;
      if (sw && (sw.right || sw.left)) { g.mode = 'swipe'; g.sw = sw; g.row.classList.add('vn-g-sw'); H.classList.add('vn-g-busy'); }
      else { g = null; return; }   // a scroll: the page has it
    }
    if (g.mode === 'swipe') {
      let x = Math.max(-MAXX, Math.min(MAXX, dx));
      if (x > 0 && !g.sw.right) x = Math.min(x, 16);
      if (x < 0 && !g.sw.left) x = Math.max(x, -16);
      g.row.style.transform = 'translateX(' + x + 'px)';
      const dir = x > SWIPE && g.sw.right ? 'right' : x < -SWIPE && g.sw.left ? 'left' : '';
      g.row.classList.toggle('vn-g-sw-right', x > 0); g.row.classList.toggle('vn-g-sw-left', x < 0);
      g.row.classList.toggle('vn-g-sw-go', !!dir);
      g.row.dataset.gsw = x > 0 ? (g.sw.right || '') : (g.sw.left || '');
      if (dir && g.dir !== dir) buzz(6);
      g.dir = dir;
      return;
    }
    if (g.mode === 'held') {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      g.mode = 'drag';
      g.list = call(g.r.list || (() => null), g.row) || null;
      g.sibs = g.list ? rowsOf(g.r, g.list) : [g.row];
      g.from = g.sibs.indexOf(g.row); g.to = g.from;
      g.h = g.row.getBoundingClientRect().height;
      g.mids = g.sibs.map(s => { const b = s.getBoundingClientRect(); return b.top + b.height / 2; });
      g.sc = scroller(g.row); g.sc0 = g.sc ? g.sc.scrollTop : 0;
      g.row.classList.add('vn-g-drag'); g.row.style.zIndex = '20'; g.row.style.pointerEvents = 'none';
      g.sibs.forEach(s => { if (s !== g.row) s.style.transition = 'transform .18s ease'; });
    }
    if (g.mode === 'drag') {
      const ds = g.sc ? g.sc.scrollTop - g.sc0 : 0;
      g.row.style.transform = 'translateY(' + (dy + ds) + 'px) scale(1.02)';
      // Room for it: rows between where it was and where the finger is shift by its height.
      const y = g.y + ds;
      let to = g.from;
      if (g.list && g.r.onReorder) {
        // Its new place: how many of the other rows sit above the finger.
        to = 0; g.mids.forEach((m, i) => { if (i !== g.from && y > m) to++; });
        g.sibs.forEach((s, i) => {
          if (s === g.row) return;
          let t = 0;
          if (g.from < to && i > g.from && i <= to) t = -g.h;
          if (g.from > to && i >= to && i < g.from) t = g.h;
          s.style.transform = t ? 'translateY(' + t + 'px)' : '';
        });
      }
      g.to = to;
      // A drop target under the finger (the row lets pointer events through).
      const tgt = g.r.drop ? call(g.r.drop, document.elementFromPoint ? document.elementFromPoint(g.x, g.y) : null, g.row) : null;
      if (tgt !== g.over) { clearDrop(); if (tgt) { g.over = tgt; tgt.classList.add('vn-g-over'); buzz(6); } }
      if (tgt) g.sibs.forEach(s => { if (s !== g.row) s.style.transform = ''; });
      // Near the top or bottom edge, the list scrolls with you.
      if (g.sc) { const b = g.sc.getBoundingClientRect(); if (g.y < b.top + 56) g.sc.scrollTop -= 10; else if (g.y > b.bottom - 56) g.sc.scrollTop += 10; }
    }
  }, true);

  function finish(ev, cancelled){
    if (!g || (ev && ev.pointerId !== g.pid)) return;
    const s = g;
    clearTimeout(s.timer);
    if (s.mode === 'wait') { g = null; return; }   // a tap: left to the page
    swallowAt = Date.now();
    if (cancelled) { end(); return; }
    if (s.mode === 'swipe') {
      const dir = s.dir;
      s.row.style.transition = 'transform .2s ease';
      s.row.style.transform = '';
      setTimeout(() => reset(s.row), 220);
      clearDrop(); H.classList.remove('vn-g-busy'); g = null;
      if (dir) call(s.r.onSwipe, s.row, dir);
      return;
    }
    if (s.mode === 'held') {
      const items = call(s.r.menu || (() => null), s.row);
      const row = s.row;
      end();
      if (items && items.length && VN.menu) { row.classList.add('vn-g-lift'); VN.menu(row, items); setTimeout(() => row.classList.remove('vn-g-lift'), 260); }
      return;
    }
    if (s.mode === 'drag') {
      const over = s.over, row = s.row, from = s.from, to = s.to, sibs = s.sibs.slice();
      end();
      if (over && s.r.onDrop) { call(s.r.onDrop, row, over); return; }
      if (s.r.onReorder && to !== from && to >= 0) {
        const ids = sibs.map(x => call(s.r.id, x));
        const [moved] = ids.splice(from, 1); ids.splice(to, 0, moved);
        call(s.r.onReorder, row, ids);
      }
    }
  }
  document.addEventListener('pointerup', ev => finish(ev, false), true);
  document.addEventListener('pointercancel', ev => finish(ev, !(g && (g.mode === 'held' || g.mode === 'drag'))), true);
  // While a row is held, dragged or swiped, the page doesn't scroll under it.
  document.addEventListener('touchmove', ev => { if (g && g.mode !== 'wait') ev.preventDefault(); }, { passive: false, capture: true });
  // The tap that ends a hold, drag or swipe is not a tap.
  window.addEventListener('click', ev => { if (Date.now() - swallowAt < 450) { ev.preventDefault(); ev.stopImmediatePropagation(); } }, true);
  document.addEventListener('contextmenu', ev => { if (on() && find(ev.target)) ev.preventDefault(); }, true);

  VN.gestures = {
    register(cfg){ if (cfg && typeof cfg.row === 'function') regs.push(cfg); return cfg; },
    busy: () => !!(g && g.mode !== 'wait'),
    HOLD_MS
  };
})();
