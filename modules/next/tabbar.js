/* Build 862: YOUR OWN TAB BAR (phone, new design only).
   Press and hold any tab in the phone's bottom bar: the tabs wiggle and a tray
   rises with the other modules that are switched on. Drag a tab sideways to
   change the order, drag a module from the tray onto a tab to swap them, tap
   − to take one off and tap a module to fill a free spot. Done, or a tap on
   the page, saves it.

   Whose it is: each person's own. The pick is kept in that person's own
   venia_personal row (module 'tabbar', data { order: [module ids] }), which
   only they can read or write, and a copy on this device so the bar is right
   before the cloud answers. No company row and no STATE key is touched. With
   no row, or after Reset to default, the bar is the usual four, exactly as
   before this build. Today always stays first. Desktop is unchanged.

   It only reorders and filters what next.js's tabModules() already allows:
   a module that is switched off or hidden from this person's menus never
   shows, whatever was saved. */
(function(){
  'use strict';
  const VN = window.VN;
  if (!VN || VN.tabbar) return;
  const H = document.documentElement, $ = VN.$, $$ = VN.$$, esc = VN.esc;
  const MAX = 4, LS = 'venia_tabbar_v1:', LAST = 'venia_tabbar_last', ROW = 'tabbar', HOLD_MS = 450;
  const reduce = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── whose bar, and what they picked ──────────────────────────────────── */
  let who = '', saved, cloudFor = '', cloudBusy = false, cloudAt = 0;   // saved: undefined (not read), null (usual four), array
  function me(){
    try { const u = window.veniaAuthUser; return u && u.email ? String(u.email).toLowerCase() : ''; } catch(e){ return ''; }
  }
  function clean(order){
    if (!Array.isArray(order)) return null;
    const out = [];
    order.forEach(id => { if (typeof id === 'string' && id && out.indexOf(id) < 0 && out.length < MAX) out.push(id); });
    return out;
  }
  function readLocal(email){
    try {
      const v = JSON.parse(localStorage.getItem(LS + email) || 'null');
      return v && typeof v === 'object' ? v : null;
    } catch(e){ return null; }
  }
  function writeLocal(email, order, dirty){
    try { localStorage.setItem(LS + email, JSON.stringify({ order: order, dirty: !!dirty, at: Date.now() })); } catch(e){}
    // Build 870: the bar this device showed last, for the first paint before
    // anyone's sign-in is known (next.js and VN.tabPick read it).
    try { localStorage.setItem(LAST, JSON.stringify({ order: order })); } catch(e){}
  }
  function readLast(){
    try { const v = JSON.parse(localStorage.getItem(LAST) || 'null'); return v && typeof v === 'object' ? clean(v.order) : null; } catch(e){ return null; }
  }
  function load(){
    const e = me();
    if (e !== who) { who = e; saved = undefined; cloudFor = ''; }
    if (!who) return;
    if (saved === undefined) {
      const l = readLocal(who); saved = l ? clean(l.order) : null;
      try { localStorage.setItem(LAST, JSON.stringify({ order: saved })); } catch(e){}
    }
    if (cloudFor !== who && !cloudBusy && window.__sbClient && Date.now() - cloudAt > 60000) { cloudAt = Date.now(); syncCloud(who); }
  }
  async function syncCloud(email){
    const c = window.__sbClient; if (!c) return;
    cloudBusy = true;
    try {
      const ws = window.VENIA_TENANT || 'main';
      const l = readLocal(email);
      if (l && l.dirty) {
        // A save that could not reach the cloud earlier: send it now.
        const ok = await push(email, clean(l.order));
        if (ok) cloudFor = email;
        return;
      }
      const r = await c.from('venia_personal').select('data').eq('workspace_id', ws).eq('email', email).eq('module', ROW).maybeSingle();
      if (r.error) return;
      cloudFor = email;
      if (email !== who) return;
      const order = r.data && r.data.data ? clean(r.data.data.order) : null;
      if (JSON.stringify(order) !== JSON.stringify(saved)) { saved = order; writeLocal(email, order, false); if (!edit) VN.refresh(); }
    } catch(e){
      // Keep this device's copy; try again on the next look.
    } finally { cloudBusy = false; }
  }
  async function push(email, order){
    const c = window.__sbClient; if (!c || !email) return false;
    try {
      const now = new Date().toISOString();
      const r = await c.from('venia_personal').upsert({ workspace_id: window.VENIA_TENANT || 'main', email: email, module: ROW,
        data: { order: order, at: now }, rev: Date.now(), updated_at: now }, { onConflict: 'workspace_id,email,module' });
      if (r && r.error) return false;
      writeLocal(email, order, false);
      return true;
    } catch(e){ return false; }
  }
  async function save(order){
    load();
    saved = order;
    if (!who) return;
    writeLocal(who, order, true);
    const ok = await push(who, order);
    if (!ok) say('Saved on this phone. It will reach your other devices next time.');
  }

  // next.js asks this for the bar: an array of module ids, or null for the usual four.
  VN.tabPick = function(){
    if (edit) return edit.slice();
    load();
    if (!who) return readLast();
    return Array.isArray(saved) ? saved : null;
  };

  /* ── edit mode ───────────────────────────────────────────────────────── */
  let edit = null, first = null, sheet = null, dim = null, trayEl = null, hintEl = null, toastEl = null;
  const tiles = new Map();
  const nav = () => document.getElementById('mob-nav');
  const live = () => H.classList.contains('vn-on') && VN.isPhone() && !!nav();
  const eligible = () => { try { return VN.tabEligible() || []; } catch(e){ return []; } };
  const modOf = (id) => eligible().find(m => m.id === id);
  const usual = () => eligible().slice(0, MAX).map(m => m.id);
  const HINT = 'Drag to reorder. Drag a module onto a tab to swap.';

  function navBtn(id){
    const m = modOf(id); if (!m) return null;
    return $('#mob-nav .mob-nav-item[data-space="' + m.space + '"]');
  }
  function idOfBtn(b){
    const sp = b && b.dataset && b.dataset.space; if (!sp || sp === 'today') return null;
    const m = eligible().find(x => x.space === sp); return m ? m.id : null;
  }
  // The element that shows a module right now: its tab, or its tile in the tray.
  function shown(id){ return edit && edit.indexOf(id) >= 0 ? navBtn(id) : tiles.get(id) || null; }
  function centre(el){ const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }

  function build(){
    if (sheet) return;
    dim = document.createElement('div'); dim.className = 'vn-tb-dim';
    sheet = document.createElement('div'); sheet.className = 'vn-tb-sheet'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', 'Your tab bar');
    sheet.innerHTML = '<div class="vn-tb-grab"></div>' +
      '<div class="vn-tb-hd"><b>Your tab bar</b><button type="button" class="vn-tb-done">Done</button></div>' +
      '<div class="vn-tb-hint"></div><div class="vn-tb-tray"><div class="vn-tb-empty">All your modules are in the bar.</div></div>' +
      '<button type="button" class="vn-tb-reset">Reset to default</button>';
    toastEl = document.createElement('div'); toastEl.className = 'vn-tb-toast';
    document.body.appendChild(dim); document.body.appendChild(sheet); document.body.appendChild(toastEl);
    trayEl = $('.vn-tb-tray', sheet); hintEl = $('.vn-tb-hint', sheet);
    $('.vn-tb-done', sheet).addEventListener('click', () => leave());
    $('.vn-tb-reset', sheet).addEventListener('click', () => { if (!edit) return; edit = usual(); render(); });
    dim.addEventListener('click', () => leave());
  }
  function tile(m){
    let t = tiles.get(m.id);
    if (!t) {
      t = document.createElement('button'); t.type = 'button'; t.className = 'vn-tb-tile'; t.dataset.id = m.id;
      t.innerHTML = '<span class="vn-tb-ic">' + VN.tabIcon(m) + '</span><span class="vn-tb-lb">' + esc(m.label) + '</span>';
      tiles.set(m.id, t);
    }
    return t;
  }
  function badges(){
    $$('#mob-nav .mob-nav-item[data-space]').forEach((b, i) => {
      if (b.dataset.space === 'today') {
        if (!$('.vn-tb-lock', b)) b.insertAdjacentHTML('beforeend', '<svg class="vn-tb-lock" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>');
        return;
      }
      if (!$('.vn-tb-minus', b)) b.insertAdjacentHTML('beforeend', '<span class="vn-tb-minus" aria-label="Take off the bar">−</span>');
      b.style.animationDelay = (-(i * 0.07)) + 's';
    });
  }
  function render(){
    const ids = eligible().map(m => m.id);
    // Where each module shows now (a tile still in the tray, or its tab), so
    // it can glide from there to where it lands.
    const before = new Map();
    ids.forEach(id => {
      const t = tiles.get(id), b = navBtn(id);
      const el = t && t.isConnected ? t : (b && !b.classList.contains('vn-tab-off') ? b : null);
      if (el) before.set(id, centre(el));
    });
    VN.paintTabs();
    // tray: the eligible modules that are not in the bar
    const rest = eligible().filter(m => edit.indexOf(m.id) < 0);
    rest.forEach(m => trayEl.appendChild(tile(m)));
    tiles.forEach((t, id) => { if (!rest.some(m => m.id === id)) t.remove(); });
    trayEl.classList.toggle('none', rest.length === 0);
    // a free spot shows while there is room
    const n = nav(); let slot = n && $('.vn-tb-slot', n);
    if (edit.length < MAX) { if (!slot && n) { slot = document.createElement('div'); slot.className = 'vn-tb-slot'; slot.textContent = '+'; n.appendChild(slot); } }
    else if (slot) slot.remove();
    badges();
    // the one being dragged is invisible wherever it is
    $$('.vn-tb-ph').forEach(e => e.classList.remove('vn-tb-ph'));
    if (drag) { const el = shown(drag.id); if (el) el.classList.add('vn-tb-ph'); }
    if (reduce()) return;
    ids.forEach(id => {
      const a = before.get(id), el = shown(id); if (!a || !el || el.classList.contains('vn-tb-ph')) return;
      const b = centre(el), dx = a[0] - b[0], dy = a[1] - b[1];
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      el.style.transition = 'none'; el.style.translate = dx + 'px ' + dy + 'px';
      requestAnimationFrame(() => requestAnimationFrame(() => { el.style.transition = 'translate .34s cubic-bezier(.2,.85,.25,1)'; el.style.translate = ''; }));
    });
  }
  function say(msg){
    if (edit && hintEl) {
      hintEl.textContent = msg; hintEl.classList.add('warn');
      clearTimeout(say.t); say.t = setTimeout(() => { if (hintEl) { hintEl.textContent = HINT; hintEl.classList.remove('warn'); } }, 2600);
      return;
    }
    if (!toastEl) build();
    toastEl.textContent = msg; toastEl.classList.add('on');
    clearTimeout(say.u); say.u = setTimeout(() => toastEl.classList.remove('on'), 2200);
  }
  function enter(btn){
    if (edit || !live()) return;
    build(); load();
    edit = VN.tabModules().map(m => m.id); first = edit.slice();
    const n = nav();
    H.style.setProperty('--vn-tb-navh', (n ? n.offsetHeight : 82) + 'px');
    hintEl.textContent = HINT; hintEl.classList.remove('warn');
    H.classList.add('vn-tb-editing');
    if (btn) { btn.classList.remove('vn-tb-hold'); btn.classList.add('vn-tb-pop'); setTimeout(() => btn.classList.remove('vn-tb-pop'), 420); }
    try { navigator.vibrate && navigator.vibrate(12); } catch(e){}
    render();
  }
  function leave(){
    if (!edit) return;
    if (drag) endDrag();
    const order = edit.slice(), changed = JSON.stringify(order) !== JSON.stringify(first);
    edit = null; first = null;
    H.classList.remove('vn-tb-editing');
    $$('#mob-nav .vn-tb-minus, #mob-nav .vn-tb-lock, #mob-nav .vn-tb-slot').forEach(e => e.remove());
    $$('#mob-nav .mob-nav-item').forEach(b => { b.style.animationDelay = ''; b.style.translate = ''; b.classList.remove('vn-tb-target', 'vn-tb-ph'); });
    if (changed) {
      // The usual four, in the usual order, is kept as "no pick", so a module
      // switched on later can still take its usual place.
      const isUsual = JSON.stringify(order) === JSON.stringify(usual());
      saved = isUsual ? null : order;
      save(saved);
      say('Tab bar saved');
    }
    VN.paintTabs(); VN.refresh();
  }
  function addTab(id){
    if (edit.length >= MAX) {
      const t = tiles.get(id); if (t) { t.classList.remove('vn-tb-nope'); void t.offsetWidth; t.classList.add('vn-tb-nope'); }
      say('Drag it onto a tab to swap, or tap − on one first.');
      return;
    }
    edit.push(id); render();
  }
  function removeTab(id){ edit = edit.filter(x => x !== id); render(); }

  /* ── dragging ─────────────────────────────────────────────────────────── */
  let drag = null;
  function startDrag(id, cx, cy){
    const el = shown(id); if (!el) return;
    const r = el.getBoundingClientRect();
    const g = el.cloneNode(true);
    g.classList.remove('active', 'vn-tb-hold', 'vn-tb-pop', 'vn-tb-target', 'vn-tb-ph');
    g.classList.add('vn-tb-ghost'); g.removeAttribute('onclick'); g.removeAttribute('id');
    $$('.vn-tb-minus', g).forEach(x => x.remove());
    Object.assign(g.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', translate: '', animationDelay: '' });
    document.body.appendChild(g);
    requestAnimationFrame(() => g.classList.add('lift'));
    el.style.translate = '';
    drag = { id, g, ox: cx - r.left, oy: cy - r.top, target: null };
    el.classList.add('vn-tb-ph');
    try { navigator.vibrate && navigator.vibrate(8); } catch(e){}
  }
  function barIndex(cx){
    const n = nav(), left = n.getBoundingClientRect().left; let i = 0;
    edit.forEach(x => { if (x === drag.id) return; const b = navBtn(x); if (b && left + b.offsetLeft + b.offsetWidth / 2 < cx) i++; });
    return i;
  }
  function aim(id){
    if (drag.target === id) return;
    if (drag.target) { const o = navBtn(drag.target); if (o) o.classList.remove('vn-tb-target'); }
    drag.target = id;
    if (id) { const b = navBtn(id); if (b) b.classList.add('vn-tb-target'); }
  }
  function moveDrag(cx, cy){
    if (!drag) return;
    drag.g.style.left = (cx - drag.ox) + 'px'; drag.g.style.top = (cy - drag.oy) + 'px';
    const n = nav(); if (!n) return;
    const over = cy > n.getBoundingClientRect().top - 18, id = drag.id;
    const others = edit.filter(x => x !== id), full = others.length >= MAX;
    if (over) {
      if (edit.indexOf(id) >= 0 || !full) {
        aim(null);
        const i = barIndex(cx);
        if (edit.indexOf(id) !== i) { const nx = others.slice(); nx.splice(i, 0, id); edit = nx; render(); }
      } else {
        // The bar is full: aim at the tab under the finger to swap with it.
        let best = null, bd = 1e9;
        edit.forEach(x => { const b = navBtn(x); if (!b) return; const d = Math.abs(centre(b)[0] - cx); if (d < bd) { bd = d; best = x; } });
        aim(best);
      }
    } else {
      aim(null);
      if (edit.indexOf(id) >= 0) { edit = others; render(); }   // pulled up into the tray: off the bar
    }
  }
  function endDrag(){
    if (!drag) return;
    const d = drag;
    if (d.target) { const i = edit.indexOf(d.target); const o = navBtn(d.target); if (o) o.classList.remove('vn-tb-target'); if (i >= 0) edit[i] = d.id; d.target = null; }
    render();
    drag = null;
    const el = shown(d.id);
    const done = () => { d.g.remove(); if (el) el.classList.remove('vn-tb-ph'); };
    if (!el || reduce()) { done(); return; }
    const r = el.getBoundingClientRect();
    d.g.classList.remove('lift');
    d.g.style.transition = 'left .3s cubic-bezier(.2,.85,.25,1), top .3s cubic-bezier(.2,.85,.25,1), width .3s, height .3s, scale .3s, filter .3s';
    Object.assign(d.g.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    setTimeout(done, 310);
  }

  /* ── touches ─────────────────────────────────────────────────────────── */
  let g = null, swallow = 0;
  function itemAt(t){ return t && t.closest ? t.closest('#mob-nav .mob-nav-item[data-space], .vn-tb-tile') : null; }
  document.addEventListener('pointerdown', e => {
    if (g || !live() || (e.button && e.button !== 0)) return;
    const el = itemAt(e.target); if (!el) return;
    const tileId = el.classList.contains('vn-tb-tile') ? el.dataset.id : null;
    if (!edit && tileId) return;
    const id = tileId || idOfBtn(el);
    g = { el, id, tile: !!tileId, x: e.clientX, y: e.clientY, moved: false, held: false, timer: 0,
          minus: !!(e.target.closest && e.target.closest('.vn-tb-minus')) };
    if (!edit) {
      el.classList.add('vn-tb-hold');
      g.timer = setTimeout(() => { if (!g) return; g.held = true; enter(el); }, HOLD_MS);
    }
  }, true);
  document.addEventListener('pointermove', e => {
    if (!g) return;
    if (drag) { e.preventDefault(); moveDrag(e.clientX, e.clientY); return; }
    if (Math.hypot(e.clientX - g.x, e.clientY - g.y) <= 8) return;
    if (!edit) { clearTimeout(g.timer); g.el.classList.remove('vn-tb-hold'); g.moved = true; return; }
    g.moved = true;
    if (g.id && !g.minus) { startDrag(g.id, g.x, g.y); moveDrag(e.clientX, e.clientY); }
  }, { capture: true, passive: false });
  function up(cancel){
    if (!g) return;
    const s = g; g = null; clearTimeout(s.timer); s.el.classList.remove('vn-tb-hold');
    if (drag) { endDrag(); swallow = Date.now(); return; }
    if (s.held) { swallow = Date.now(); return; }
    if (!edit || cancel || s.moved) return;
    swallow = Date.now();
    if (s.minus && s.id) removeTab(s.id);
    else if (s.tile) addTab(s.id);
  }
  document.addEventListener('pointerup', () => up(false), true);
  document.addEventListener('pointercancel', () => up(true), true);
  // While editing, and just after a hold, a tap on a tab must not open its screen.
  document.addEventListener('click', e => {
    if (!e.target.closest || !e.target.closest('#mob-nav')) return;
    if (edit || Date.now() - swallow < 500) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  document.addEventListener('contextmenu', e => { if (live() && e.target.closest && e.target.closest('#mob-nav, .vn-tb-sheet')) e.preventDefault(); }, true);
  window.addEventListener('resize', () => { if (edit && !VN.isPhone()) leave(); });

  VN.tabbar = { enter: () => enter(null), leave, get editing(){ return !!edit; } };
  VN.refresh();
})();
