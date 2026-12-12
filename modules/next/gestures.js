/* Build 867, refined in 871: ONE SET OF GESTURES FOR EVERY LIST IN coreOS.

   The same language as the phone tab bar (862), so a row behaves the same
   way in every module (touch screens only; a mouse keeps its buttons):
   - Tap: what it did before. A tap is a touch that lifts before the hold
     and without moving; nothing here runs on it.
   - Press and hold (420 ms): the row lifts and its menu opens at once.
     Lifting the finger keeps the menu open and the tap does NOT also run.
   - Hold, then move: the menu closes and the row follows the finger; the
     others slide out of its way. Let go and it settles into its slot. A row
     can also be dropped on a target the list names.
   - Swipe right: the list's "done". Swipe left: its "later". The colour and
     icon show underneath as the row moves; past the line it commits, short
     of it the row springs back. A quick flick commits too. A swipe never
     deletes; Delete lives in the hold menu, with Undo.
   Scroll, swipe and drag are told apart before anything moves: a vertical
   move before the hold is a scroll, a mostly sideways one is a swipe, and
   only a held row drags.

   This file listens to touch events (not pointer events), so it can cancel
   the browser's own tap after a hold, drag or swipe, and stop the page
   scrolling under a held row, in iOS Safari as elsewhere.

   A list opts in with VN.gestures.register({ ... }):
     row(el)        -> the row element under el, or null
     ok(row)        -> false to leave this row alone (optional)
     ignore         -> selector inside a row that keeps its own taps (a tick
                       circle, a "…" button); a touch starting there is left alone
     id(row)        -> the row's id
     menu(row)      -> menu items for VN.menu (hold)
     swipe(row)     -> { right: 'Done', left: 'Later' } (either may be absent)
     onSwipe(row, 'right'|'left')
     list(row)      -> the element holding the rows that reorder together
     rows(list)     -> those rows, in order (optional)
     onReorder(row, ids)   -> the new order of the list's ids
     drop(el, row)  -> a drop target under the finger, or null (optional)
     onDrop(row, target)
   Each callback goes through the module's own setters, so a gesture writes
   exactly what the matching button writes. Give each row the class vn-g-row
   (gestures.css). */
(function(){
  'use strict';
  const VN = window.VN;
  if (!VN || VN.gestures) return;
  const H = document.documentElement;
  const HOLD_MS = 420, SLOP = 8, LOCK = 10, FLICK = 0.55;
  const regs = [];
  let g = null, swallowAt = 0, swallowRow = null, raf = 0;
  // While a row is dragged or swiped, or settling, the list must not be
  // redrawn under the finger: redraws wait here and run once it's over.
  let settle = 0, pend = [];
  const busy = () => !!(g && g.mode !== 'wait') || settle > 0;
  function flush(){
    if (busy() || !pend.length) return;
    const p = pend; pend = [];
    p.forEach(f => { try { f(); } catch (e) {} });
  }
  const on = () => H.classList.contains('vn-on');
  const buzz = (n) => { try { navigator.vibrate && navigator.vibrate(n); } catch(e){} };
  const call = (f, ...a) => { try { return typeof f === 'function' ? f(...a) : undefined; } catch(e){ console.warn('[VN] gestures', e); } };
  const closeMenus = () => document.querySelectorAll('.vn-menu').forEach(m => m.remove());
  const ICON = {
    right: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5 10 17.5 19 7"/></svg>',
    left: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.2"/><path d="M12 7.6V12l3 2"/></svg>'
  };

  function find(el){
    if (!el || !el.closest) return null;
    if (el.closest('input, textarea, select, a, .vn-menu, [contenteditable="true"], [data-nogesture]')) return null;
    for (const r of regs) {
      const row = call(r.row, el);
      if (!row) continue;
      const ig = r.ignore ? el.closest(r.ignore) : null;
      if (ig && row.contains(ig)) return null;
      if (call(r.ok || (() => true), row) === false) return null;
      return { r, row };
    }
    return null;
  }
  function rowsOf(r, list){
    if (!list) return [];
    if (r.rows) return call(r.rows, list) || [];
    return Array.from(list.children).filter(c => call(r.row, c) === c);
  }
  function scroller(el){
    let p = el && el.parentElement;
    while (p && p !== document.body) { const s = getComputedStyle(p); if (/(auto|scroll)/.test(s.overflowY) && p.scrollHeight > p.clientHeight) return p; p = p.parentElement; }
    return document.scrollingElement || null;
  }
  const xy = (ev) => { const t = (ev.touches && ev.touches[0]) || (ev.changedTouches && ev.changedTouches[0]); return t ? { x: t.clientX, y: t.clientY } : null; };

  /* ── cleaning up ─────────────────────────────────────────────────────── */
  function unlift(row){ if (row) row.classList.remove('vn-g-lift', 'vn-g-drag'); }
  function clearRow(row){
    if (!row) return;
    unlift(row);
    row.classList.remove('vn-g-sw');
    row.style.transform = ''; row.style.transition = ''; row.style.zIndex = ''; row.style.pointerEvents = '';
  }
  function stop(){
    if (!g) return;
    clearTimeout(g.timer); cancelAnimationFrame(raf); raf = 0;
    H.classList.remove('vn-g-busy');
    if (g.sc && g.scSB !== undefined) g.sc.style.scrollBehavior = g.scSB;
    g = null;
    setTimeout(flush, 0);
  }

  /* ── hold ────────────────────────────────────────────────────────────── */
  function hold(){
    if (!g || g.mode !== 'wait') return;
    g.mode = 'held';
    g.row.classList.add('vn-g-lift');
    H.classList.add('vn-g-busy');
    buzz(10);
    const items = call(g.r.menu || (() => null), g.row);
    if (items && items.length && VN.menu) { VN.menu(g.row, items); g.menu = true; }
  }

  /* ── drag ────────────────────────────────────────────────────────────── */
  function startDrag(){
    closeMenus(); g.menu = false;
    g.mode = 'drag';
    const row = g.row;
    g.list = call(g.r.list || (() => null), row) || null;
    g.sibs = g.list && g.r.onReorder ? rowsOf(g.r, g.list) : [row];
    if (g.sibs.indexOf(row) < 0) g.sibs = [row];
    g.from = g.sibs.indexOf(row); g.to = g.from;
    g.rects = g.sibs.map(s => s.getBoundingClientRect());
    const me = g.rects[g.from];
    const next = g.rects[g.from + 1], prev = g.rects[g.from - 1];
    const gap = next ? Math.max(0, next.top - me.bottom) : prev ? Math.max(0, me.top - prev.bottom) : 0;
    g.step = me.height + gap;
    g.mids = g.rects.map(b => b.top + b.height / 2);
    g.half = me.height / 2; g.top0 = me.top;
    g.sc = scroller(row); g.sc0 = g.sc ? g.sc.scrollTop : 0;
    // Measured once: nothing is read from the page while the row moves.
    g.scb = !g.sc ? null : g.sc === document.scrollingElement ? { top: 0, bottom: window.innerHeight } : g.sc.getBoundingClientRect();
    // A smooth-scrolling list (Brainstorm's is) would ease every edge-scroll
    // step and lag behind the finger: plain scrolling while dragging.
    if (g.sc) { g.scSB = g.sc.style.scrollBehavior; g.sc.style.scrollBehavior = 'auto'; }
    g.key = '';
    // From the lifted state straight into the drag: no transition, so no jump.
    row.style.transition = 'none';
    row.classList.add('vn-g-drag');
    row.style.zIndex = '30'; row.style.pointerEvents = 'none';
    g.sibs.forEach(s => { if (s !== row) s.style.transition = 'transform .2s cubic-bezier(.2,.8,.2,1)'; });
    place();
    const loop = () => {
      if (!g || g.mode !== 'drag') return;
      if (!g.row.isConnected) { cancel(); return; }   // the list was rebuilt: let go cleanly
      edgeScroll(); place(); raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  }
  function edgeScroll(){
    if (!g.sc) return;
    const b = g.scb;
    const EDGE = 64;
    let v = 0;
    if (g.y < b.top + EDGE) v = -Math.ceil((b.top + EDGE - g.y) / 6);
    else if (g.y > b.bottom - EDGE) v = Math.ceil((g.y - (b.bottom - EDGE)) / 6);
    if (v) g.sc.scrollTop += v;
  }
  function place(){
    const st = g.sc ? g.sc.scrollTop : 0;
    // Nothing moved since the last frame: nothing to write.
    const key = g.x + ',' + g.y + ',' + st;
    if (key === g.key) return;
    g.key = key;
    const ds = g.sc ? st - g.sc0 : 0;
    const dy = g.y - g.y0;
    g.row.style.transform = 'translate3d(0,' + (dy + ds) + 'px,0) scale(1.02)';
    const tgt = g.r.drop ? call(g.r.drop, document.elementFromPoint ? document.elementFromPoint(g.x, g.y) : null, g.row) : null;
    if (tgt !== g.over) { if (g.over) g.over.classList.remove('vn-g-over'); g.over = tgt || null; if (tgt) { tgt.classList.add('vn-g-over'); buzz(6); } }
    let to = g.from;
    if (!tgt && g.sibs.length > 1) {
      // The row's own centre, in the list's starting coordinates, decides its slot.
      const c = g.top0 + g.half + dy + ds;
      to = 0; g.mids.forEach((m, i) => { if (i !== g.from && c > m) to++; });
    }
    if (to !== g.to) buzz(4);
    g.to = to;
    g.sibs.forEach((s, i) => {
      if (s === g.row) return;
      let t = 0;
      if (g.from < to && i > g.from && i <= to) t = -g.step;
      if (g.from > to && i >= to && i < g.from) t = g.step;
      const want = t ? 'translate3d(0,' + t + 'px,0)' : '';
      if (s.style.transform !== want) s.style.transform = want;
    });
  }
  function drop(){
    const s = g; stop();
    const row = s.row;
    if (s.over) {
      s.over.classList.remove('vn-g-over');
      clearRow(row); s.sibs.forEach(x => { x.style.transform = ''; x.style.transition = ''; });
      call(s.r.onDrop, row, s.over);
      setTimeout(flush, 0);
      return;
    }
    // Settle into the slot it was dropped in, then hand the new order over.
    let off = 0;
    if (s.to > s.from) off = s.rects[s.to].bottom - s.rects[s.from].bottom;
    else if (s.to < s.from) off = s.rects[s.to].top - s.rects[s.from].top;
    row.style.transition = 'transform .16s cubic-bezier(.2,.8,.2,1)';
    row.style.transform = 'translate3d(0,' + off + 'px,0) scale(1)';
    settle++;
    setTimeout(() => {
      settle--;
      const moved = s.to !== s.from;
      const ids = moved ? s.sibs.map(x => call(s.r.id, x)) : null;
      if (moved) { const [m] = ids.splice(s.from, 1); ids.splice(s.to, 0, m); }
      clearRow(row); s.sibs.forEach(x => { x.style.transform = ''; x.style.transition = ''; });
      if (moved) call(s.r.onReorder, row, ids);
      flush();
    }, 170);
  }

  /* ── swipe ───────────────────────────────────────────────────────────── */
  function startSwipe(sw){
    g.mode = 'swipe'; g.sw = sw;
    const row = g.row, list = row.parentElement;
    g.w = row.getBoundingClientRect().width || row.offsetWidth || 320;
    g.commit = Math.min(120, g.w * 0.33);
    H.classList.add('vn-g-busy');
    // What shows underneath: one layer behind the row, in the row's own box.
    const rv = document.createElement('div');
    rv.className = 'vn-g-reveal';
    rv.setAttribute('aria-hidden', 'true');
    rv.innerHTML = (sw.right ? '<span class="vn-g-rv vn-g-rv-right">' + ICON.right + '<b></b></span>' : '')
      + (sw.left ? '<span class="vn-g-rv vn-g-rv-left"><b></b>' + ICON.left + '</span>' : '');
    if (sw.right) rv.querySelector('.vn-g-rv-right b').textContent = sw.right;
    if (sw.left) rv.querySelector('.vn-g-rv-left b').textContent = sw.left;
    if (list && getComputedStyle(list).position === 'static') { list.style.position = 'relative'; g.listPos = list; }
    rv.style.top = row.offsetTop + 'px'; rv.style.height = row.offsetHeight + 'px';
    rv.style.left = row.offsetLeft + 'px'; rv.style.width = row.offsetWidth + 'px';
    list.insertBefore(rv, row);
    g.rv = rv;
    row.classList.add('vn-g-sw');
    row.style.transition = 'none';
    g.vx = 0; g.lx = g.x; g.lt = performance.now();
  }
  function moveSwipe(){
    const now = performance.now(), dt = Math.max(1, now - g.lt);
    g.vx = 0.7 * g.vx + 0.3 * ((g.x - g.lx) / dt); g.lx = g.x; g.lt = now;
    let x = g.x - g.x0;
    // The way it can't go, it only gives a little.
    if (x > 0 && !g.sw.right) x = Math.min(24, x * 0.2);
    if (x < 0 && !g.sw.left) x = Math.max(-24, x * 0.2);
    g.row.style.transform = 'translate3d(' + x + 'px,0,0)';
    const side = x > 0 ? 'right' : x < 0 ? 'left' : '';
    const go = !!side && Math.abs(x) >= g.commit && !!g.sw[side];
    g.rv.classList.toggle('vn-g-rv-on-right', side === 'right');
    g.rv.classList.toggle('vn-g-rv-on-left', side === 'left');
    if (go !== !!g.go) { g.rv.classList.toggle('vn-g-go', go); if (go) buzz(8); }
    g.go = go; g.dx = x;
    g.rv.style.setProperty('--vn-g-p', Math.min(1, Math.abs(x) / g.commit).toFixed(3));
  }
  function endSwipe(){
    const s = g; stop();
    const row = s.row, x = s.dx || 0;
    const side = x > 0 ? 'right' : x < 0 ? 'left' : '';
    const flick = !!side && !!s.sw[side] && Math.abs(s.vx) > FLICK && Math.sign(s.vx) === Math.sign(x) && Math.abs(x) > 36;
    const commit = !!side && !!s.sw[side] && (s.go || flick);
    const tidy = () => { if (s.rv) s.rv.remove(); if (s.listPos) s.listPos.style.position = ''; };
    if (commit) {
      // It slides off the way you sent it, then the list updates.
      row.style.transition = 'transform .18s cubic-bezier(.3,.7,.4,1)';
      row.style.transform = 'translate3d(' + (side === 'right' ? s.w : -s.w) + 'px,0,0)';
      if (s.rv) s.rv.classList.add('vn-g-go');
      buzz(12);
      settle++;
      setTimeout(() => { settle--; call(s.r.onSwipe, row, side); setTimeout(() => { clearRow(row); tidy(); flush(); }, 30); }, 190);
    } else {
      // Short of the line: it springs back.
      row.style.transition = 'transform .4s cubic-bezier(.2,1.4,.4,1)';
      row.style.transform = 'translate3d(0,0,0)';
      settle++;
      setTimeout(() => { settle--; clearRow(row); tidy(); flush(); }, 420);
    }
  }

  /* ── the touch itself ────────────────────────────────────────────────── */
  function cancel(){
    if (!g) return;
    const s = g;
    if (s.mode === 'swipe') { s.dx = 0; s.go = false; s.vx = 0; endSwipe(); return; }
    if (s.over) s.over.classList.remove('vn-g-over');
    stop();
    clearRow(s.row);
    (s.sibs || []).forEach(x => { x.style.transform = ''; x.style.transition = ''; });
    if (s.mode !== 'wait') { swallowAt = Date.now(); swallowRow = s.row; }
  }
  document.addEventListener('touchstart', ev => {
    if (!on()) return;
    if (g) { if (ev.touches.length > 1) cancel(); return; }
    if (ev.touches.length !== 1) return;
    const f = find(ev.target); if (!f) return;
    const p = xy(ev); if (!p) return;
    g = { r: f.r, row: f.row, x0: p.x, y0: p.y, x: p.x, y: p.y, mode: 'wait' };
    g.timer = setTimeout(hold, HOLD_MS);
  }, { passive: true, capture: true });

  document.addEventListener('touchmove', ev => {
    if (!g) return;
    const p = xy(ev); if (!p) return;
    g.x = p.x; g.y = p.y;
    const dx = g.x - g.x0, dy = g.y - g.y0, ax = Math.abs(dx), ay = Math.abs(dy);
    if (g.mode === 'wait') {
      if (ax < LOCK && ay < LOCK) return;
      clearTimeout(g.timer);
      const sw = ax > ay * 1.3 ? (call(g.r.swipe || (() => null), g.row) || null) : null;
      if (sw && (sw.right || sw.left)) { if (ev.cancelable) ev.preventDefault(); startSwipe(sw); moveSwipe(); return; }
      g = null; return;   // a scroll: the page has it
    }
    if (ev.cancelable) ev.preventDefault();
    if (g.mode === 'held') {
      if (ax < SLOP && ay < SLOP) return;
      startDrag();
      return;
    }
    if (g.mode === 'swipe') moveSwipe();
    // drag: the animation frame loop places the row.
  }, { passive: false, capture: true });

  document.addEventListener('touchend', ev => {
    if (!g) return;
    if (ev.touches && ev.touches.length) return;
    clearTimeout(g.timer);
    if (g.mode === 'wait') { g = null; return; }   // a tap: the page has it
    // A hold, drag or swipe is never also a tap: cancel the browser's click.
    if (ev.cancelable) ev.preventDefault();
    swallowAt = Date.now(); swallowRow = g.row;
    if (g.mode === 'held') { const row = g.row; stop(); setTimeout(() => unlift(row), 180); return; }
    if (g.mode === 'drag') { drop(); return; }
    if (g.mode === 'swipe') { endSwipe(); return; }
    stop();
  }, { passive: false, capture: true });

  document.addEventListener('touchcancel', cancel, { capture: true });
  // Backup for a browser that sends a click anyway after a cancelled touchend:
  // only a click on that same row, so a quick tap on the menu still works.
  window.addEventListener('click', ev => {
    if (Date.now() - swallowAt < 500 && swallowRow && ev.target && swallowRow.contains(ev.target)) { ev.preventDefault(); ev.stopImmediatePropagation(); }
  }, true);
  document.addEventListener('contextmenu', ev => { if (on() && find(ev.target)) ev.preventDefault(); }, true);

  VN.gestures = {
    register(cfg){ if (cfg && typeof cfg.row === 'function') regs.push(cfg); return cfg; },
    busy,
    // A list's redraw that arrives mid-gesture: run fn once the gesture is over.
    // Returns true when it was put off (the caller should stop there).
    later(fn){ if (!busy()) return false; if (pend.indexOf(fn) < 0) pend.push(fn); return true; },
    HOLD_MS
  };
})();
