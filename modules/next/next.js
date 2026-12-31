/* VENIA OS, next design (Build 756). THE DEFAULT SINCE BUILD 854.
   Loaded by the small loader in venia-control-panel-v1.html only when
   on unless localStorage.venia_next === '0' (Build 854: the default; /classic sets '0', /next sets '1').
   It changes how the screens read, never what they hold:
   - no STATE key, no save(), no storage of its own except the switch itself;
   - every button it shows clicks the app's own button or nav item, so each
     handler (and each write) is exactly the classic app's;
   - nothing is deleted from the page: classic parts it replaces are hidden
     with a class, so switching back restores them on the next load.
   The module files beside it (today.js, sales.js, product.js, and from
   Build 758 money, voice, sourcing, spaces) register
   their screens with VN.module(); this file is the shared frame. */
(function(){
  'use strict';
  if (window.VN) return;
  const H = document.documentElement;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const isPhone = () => window.matchMedia && window.matchMedia('(max-width:680px)').matches;

  const VN = window.VN = {
    version: '1100',
    mods: Object.create(null),
    esc, $, $$, isPhone,
    /* cfg: { title, views:[{label, nav|go, is, badge}], more:[{label, nav|go}],
              primary: selector string | fn(bar)->button, home: fn (on entry),
              hide: [selectors] (only while this screen is on), after: fn(screenEl) } */
    module(key, cfg){ this.mods[key] = Object.assign({ views: [], more: [] }, cfg || {}); schedule(); },
    refresh(){ schedule(); },
    current,
    screen,
    clickNav,
    menu: openMenu,
    sheet: openSheet,
    closeSheet,
    classic(){ try { localStorage.setItem('venia_next', '0'); } catch(e){} location.href = '/?next=0'; },
    /* Build 924: the selectors here matched nothing in the current Enigma
       (its panel field is #sk-field, the bar's #sk-bar-field), and skOpen
       no longer exists, so every "… with Enigma" item did nothing. It now
       opens the panel with the words in the box, ready to send. */
    askEnigma(text){
      try {
        if (typeof window.skToggle === 'function') {
          window.skToggle(true);
          const f = document.getElementById('sk-field');
          if (f) {
            if (text) { f.value = text; try { window.skAutoGrow && window.skAutoGrow(f); } catch(e){} }
            setTimeout(() => { try { f.focus(); f.setSelectionRange(f.value.length, f.value.length); } catch(e){} }, 60);
            return true;
          }
        }
      } catch(e){}
      const inp = $('#sk-bar-field, #sk-bar input, #sk-bar textarea, #sk-input');
      if (inp) { if (text) { inp.value = text; inp.dispatchEvent(new Event('input', { bubbles:true })); } inp.focus(); return true; }
      return false;
    }
  };

  /* ── "Hide from my menu" (Build 761) ──────────────────────────────────────
     The one other thing this design keeps on this device: a list of module ids
     the person chose to hide from their menus (localStorage 'venia_next_hide',
     a JSON array). It is written ONLY by VN.setHidden, which only a tap on a
     module card's Hide / Show button calls (Settings > Modules). Hidden modules
     leave the desktop top bar, the phone bottom bar and Today's module tiles
     by a class on <html> (never by removing anything), and Today lists them
     under "More modules" so they stay one tap away. Today and Settings can
     never be hidden. Nothing else is stored. */
  const HIDE_KEY = 'venia_next_hide', NOHIDE = ['today', 'settings'];
  const modList = () => (window.VENIA_MODS || []).filter(m => m && m.id);
  function hidden(){
    let a = [];
    try { a = JSON.parse(localStorage.getItem(HIDE_KEY) || '[]'); } catch(e){ a = []; }
    if (!Array.isArray(a)) return [];
    const ids = modList().map(m => m.id);
    return a.filter((id, i) => typeof id === 'string' && NOHIDE.indexOf(id) < 0 && ids.indexOf(id) >= 0 && a.indexOf(id) === i);
  }
  function setHidden(id, hide){
    if (!id || NOHIDE.indexOf(id) >= 0 || !modList().some(m => m.id === id)) return;
    const cur = hidden(), has = cur.indexOf(id) >= 0;
    if (!!hide === has) return;
    const next = hide ? cur.concat(id) : cur.filter(x => x !== id);
    try { if (next.length) localStorage.setItem(HIDE_KEY, JSON.stringify(next)); else localStorage.removeItem(HIDE_KEY); } catch(e){}
    applyHidden(); schedule();
  }
  // One rule set per module, built once from the module list.
  function hideCss(){
    if (document.getElementById('vn-hide-css')) return;
    const q = (v) => String(v).replace(/[^a-z0-9_-]/gi, '');
    const rules = modList().filter(m => NOHIDE.indexOf(m.id) < 0).map(m => {
      const c = 'html.vn-on.vn-hm-' + q(m.id) + ' ';
      const sel = [];
      if (m.space) sel.push(c + '#cp-spaces .cp-space[data-space="' + q(m.space) + '"]', c + '#mob-nav .mob-nav-item[data-space="' + q(m.space) + '"]');
      sel.push(c + '.vn-td-cols .vn-td-mrow[data-mod="' + q(m.id) + '"]');
      return sel.join(',\n') + '{ display:none !important; }';
    });
    const st = document.createElement('style'); st.id = 'vn-hide-css'; st.textContent = rules.join('\n');
    document.head.appendChild(st);
  }
  function applyHidden(){
    hideCss();
    const h = hidden();
    modList().forEach(m => {
      if (NOHIDE.indexOf(m.id) >= 0) return;
      const c = 'vn-hm-' + String(m.id).replace(/[^a-z0-9_-]/gi, ''), on = h.indexOf(m.id) >= 0;
      if (H.classList.contains(c) !== on) H.classList.toggle(c, on);
    });
  }
  VN.hidden = hidden;
  VN.isHidden = (id) => hidden().indexOf(id) >= 0;
  VN.canHide = (id) => !!id && NOHIDE.indexOf(id) < 0;
  VN.setHidden = setHidden;

  /* ── where are we ─────────────────────────────────────────────────────── */
  function current(){
    const s = $('.cp-screen.active');
    if (s && s.id) return s.id.replace('cp-screen-', '');
    if ($('#dump-sheet')) return 'brainstorm';
    return 'plm';
  }
  function screen(key){ key = key || current(); return key === 'plm' ? $('.main') : $('#cp-screen-' + key); }
  function topbar(key){
    const sc = screen(key); if (!sc) return null;
    return key === 'plm' ? $(':scope > .topbar', sc) : $('.ag-topbar', sc);
  }
  /* A title bar with no actions group of its own (Settings) gets one, so it
     too has one title row with its "…" at the right (Build 758). */
  function actions(key){
    const tb = topbar(key); if (!tb) return null;
    if (key === 'plm') return $('.topbar-right', tb);
    let a = $(':scope > .ag-actions', tb) || $('.ag-actions', tb);
    if (!a && VN.mods[key]) { a = $(':scope > .vn-acts', tb); if (!a) { a = document.createElement('div'); a.className = 'vn-acts'; tb.appendChild(a); } }
    return a;
  }
  /* A view names the classic nav item it stands for by a piece of its onclick
     (or data-page / data-tab); tapping the view taps that item. */
  function navItem(key, ref){
    if (!ref) return null;
    const sc = key === 'plm' ? document : screen(key); if (!sc) return null;
    const pool = key === 'plm' ? $$('.sidebar .nav-item', sc) : $$('.ag-nav-item', sc);
    return pool.find(el => (el.getAttribute('onclick') || '').indexOf(ref) >= 0
      || el.dataset.page === ref || el.dataset.tab === ref) || null;
  }
  function clickNav(key, ref){ const el = navItem(key, ref); if (el) { el.click(); return true; } return false; }
  function viewOn(key, v){
    try { if (typeof v.is === 'function') return !!v.is(); } catch(e){ return false; }
    const refs = [].concat(v.nav || [], v.also || []);
    return refs.some(r => { const el = navItem(key, r); return el && el.classList.contains('active'); });
  }
  function go(key, v){
    try {
      if (typeof v.go === 'function') v.go();
      else if (v.nav) clickNav(key, v.nav);
    } catch(e){ console.warn('[VN] view', v.label, e); }
    schedule();
  }

  /* ── the "…" menu and sheets ──────────────────────────────────────────── */
  function closeMenu(){ $$('.vn-menu').forEach(m => m.remove()); }
  function openMenu(anchor, items){
    closeMenu();
    const m = document.createElement('div'); m.className = 'vn-menu'; m.setAttribute('role', 'menu');
    items.forEach(it => {
      if (it === '-') { const hr = document.createElement('div'); hr.className = 'vn-menu-sep'; m.appendChild(hr); return; }
      if (it.head) { const h = document.createElement('div'); h.className = 'vn-menu-head'; h.textContent = it.head; m.appendChild(h); return; }
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitem');
      b.textContent = it.label; if (it.on) b.classList.add('on'); if (it.danger) b.classList.add('danger');
      b.addEventListener('click', ev => { ev.stopPropagation(); closeMenu(); try { it.run(); } catch(e){ console.warn('[VN] menu', e); } schedule(); });
      m.appendChild(b);
    });
    document.body.appendChild(m);
    const r = anchor.getBoundingClientRect();
    m.style.top = Math.min(r.bottom + 6, window.innerHeight - m.offsetHeight - 8) + 'px';
    m.style.right = Math.max(8, window.innerWidth - r.right) + 'px';
  }
  function closeSheet(){ const s = $('.vn-sheet-wrap'); if (s) { const f = s.__onClose; s.remove(); H.classList.remove('vn-sheet-open'); if (f) try { f(); } catch(e){} } }
  /* body: HTML string or a Node. Returns the sheet's body element. */
  function openSheet(title, body, opts){
    opts = opts || {};
    closeSheet();
    const w = document.createElement('div'); w.className = 'vn-sheet-wrap'; w.__onClose = opts.onClose;
    w.innerHTML = '<div class="vn-sheet" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">'
      + '<div class="vn-sheet-grab"></div><div class="vn-sheet-head"><button type="button" class="vn-sheet-x" aria-label="Close">Close</button>'
      + '<div class="vn-sheet-title">' + esc(title) + '</div><div class="vn-sheet-act"></div></div><div class="vn-sheet-body"></div></div>';
    const b = $('.vn-sheet-body', w);
    if (typeof body === 'string') b.innerHTML = body; else if (body) b.appendChild(body);
    // Build 811: the sheet's other actions sit behind one "…" beside its main button.
    if (opts.more && opts.more.length) {
      const m = document.createElement('button'); m.type = 'button'; m.className = 'vn-dots vn-sheet-more'; m.setAttribute('aria-label', 'More'); m.setAttribute('aria-haspopup', 'menu'); m.textContent = '…';
      m.addEventListener('click', ev => { ev.stopPropagation(); openMenu(m, opts.more); });
      $('.vn-sheet-act', w).appendChild(m);
    }
    if (opts.action) {
      const a = document.createElement('button'); a.type = 'button'; a.className = 'vn-pri'; a.textContent = opts.action.label;
      a.addEventListener('click', () => { try { opts.action.run(); } catch(e){} });
      $('.vn-sheet-act', w).appendChild(a);
    }
    w.addEventListener('click', ev => { if (ev.target === w) closeSheet(); });
    $('.vn-sheet-x', w).addEventListener('click', closeSheet);
    document.body.appendChild(w); H.classList.add('vn-sheet-open');
    return b;
  }
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape') { closeMenu(); closeSheet(); } });
  // Build 1001: on desktop the mouse wheel over a focused number box changed
  // its value (a quote's size quantity went from 2 to 1). Let go of the box
  // so the wheel scrolls the page instead.
  document.addEventListener('wheel', ev => {
    const a = document.activeElement;
    if (a && a.tagName === 'INPUT' && a.type === 'number' && (ev.target === a || (a.contains && a.contains(ev.target)))) a.blur();
  }, { passive: true, capture: true });
  document.addEventListener('click', ev => { if (!ev.target.closest('.vn-menu, .vn-dots')) closeMenu(); });

  /* ── the frame: title, one action, "…", segmented views ──────────────── */
  const SENT = /^(\+\s*)?(New|Add|Log|Mark|Send|Start|Plan)\s+(Quote|Buyer|Coverage|Contact|Pitch|Post|Order|Run|Material|Supplier|Product|Sent|Samples|Pull|Item|Campaign|Launch|Brief)$/;
  function sentence(t){ const m = SENT.exec(String(t || '').trim()); return m ? (m[1] || '') + m[2] + ' ' + m[3].toLowerCase() : t; }
  function label(b){ return (b.textContent || '').replace(/\s+/g, ' ').replace(/^[+＋]\s*/, '+ ').trim() || b.getAttribute('title') || b.getAttribute('aria-label') || 'Action'; }
  function globalItems(key){
    const out = [];
    out.push('-');
    out.push({ label: 'Draft with Enigma', run: () => VN.askEnigma('') });
    out.push({ label: 'Back to the classic design', run: VN.classic });
    return out;
  }
  function paintBar(key, cfg){
    const tb = topbar(key), act = actions(key);
    if (!tb || !act) return;
    if (!tb.classList.contains('vn-bar')) tb.classList.add('vn-bar');
    // The large title names the module; the segmented control names the view.
    const want = typeof cfg.title === 'function' ? cfg.title() : cfg.title;
    let tt = $(':scope > .vn-title', tb);
    if (want) {
      if (!tt) { tt = document.createElement('div'); tt.className = 'vn-title'; const old = $('.ag-page-title, .page-title', tb); if (old) old.insertAdjacentElement('afterend', tt); else tb.insertBefore(tt, tb.firstChild); }
      if (tt.textContent !== want) tt.textContent = want;
      if (!tb.classList.contains('vn-titled')) tb.classList.add('vn-titled');
    } else if (tt) { tt.remove(); tb.classList.remove('vn-titled'); }
    const btns = $$(':scope > button:not(.vn-dots):not(.ag-ph-dots), :scope > .ag-btn:not(.vn-dots):not(.ag-ph-dots), :scope > .ag-draft > button, :scope > .ag-dd > button', act)
      .filter(b => getComputedStyle(b).display !== 'none' || b.classList.contains('vn-hide') || b.classList.contains('ag-ph-hide'));
    let keep = null;
    if (typeof cfg.primary === 'function') keep = cfg.primary(act, btns) || null;
    else if (typeof cfg.primary === 'string') keep = cfg.primary ? $(cfg.primary, act) : null;
    else keep = btns.find(b => b.classList.contains('ag-btn-primary') || b.classList.contains('btn-primary')) || null;
    btns.forEach(b => { const h = b !== keep; if (b.classList.contains('vn-hide') !== h) b.classList.toggle('vn-hide', h); });
    if (keep && !keep.classList.contains('vn-keep')) keep.classList.add('vn-keep');
    // Build 772: the kept button in sentence case ("+ New Quote" reads
    // "+ New quote"), text only, on a button that is plain text.
    if (keep && !keep.children.length) { const t = keep.textContent, w = sentence(t); if (w !== t) keep.textContent = w; }
    let dots = $(':scope > .vn-dots', act);
    if (!dots) {
      dots = document.createElement('button'); dots.type = 'button'; dots.className = 'vn-dots';
      dots.setAttribute('aria-label', 'More'); dots.setAttribute('aria-haspopup', 'menu'); dots.textContent = '…';
      dots.addEventListener('click', ev => {
        ev.stopPropagation();
        if ($('.vn-menu')) { closeMenu(); return; }
        const k = current(), c = VN.mods[k] || {};
        const items = [];
        $$(':scope .vn-hide', actions(k) || document.createElement('div')).forEach(b => {
          if (b.closest('.vn-dots')) return;
          items.push({ label: label(b), run: () => b.click() });
        });
        const more = (c.more || []).filter(v => !v.when || v.when());
        if (more.length) { if (items.length) items.push('-'); more.forEach(v => { if (v === '-' || v.head) items.push(v === '-' ? '-' : { head: v.head }); else items.push({ label: v.label, on: viewOn(k, v), run: () => go(k, v) }); }); }
        openMenu(dots, items.concat(globalItems(k)));
      });
    }
    if (act.lastElementChild !== dots) act.appendChild(dots);
  }
  function paintSeg(key, cfg){
    const tb = topbar(key); if (!tb) return;
    const views = (cfg.views || []).filter(v => !v.when || v.when());
    let seg = tb.parentNode && $(':scope > .vn-seg', tb.parentNode);
    if (!views.length) { if (seg) seg.remove(); return; }
    if (!seg) { seg = document.createElement('div'); seg.className = 'vn-seg'; seg.setAttribute('role', 'tablist'); tb.insertAdjacentElement('afterend', seg); }
    let on = views.findIndex(v => viewOn(key, v));
    const sig = views.map(v => v.label + '|' + (typeof v.badge === 'function' ? (v.badge() || '') : '')).join(',') + '#' + on;
    if (seg.__sig === sig) return;
    seg.__sig = sig;
    seg.innerHTML = '<div class="vn-seg-in">' + views.map((v, i) => {
      const n = typeof v.badge === 'function' ? v.badge() : '';
      return '<button type="button" role="tab" aria-selected="' + (i === on) + '" class="' + (i === on ? 'on' : '') + '" data-i="' + i + '">'
        + esc(v.label) + (n ? '<span class="vn-badge">' + esc(n) + '</span>' : '') + '</button>';
    }).join('') + '</div>';
    $$('button', seg).forEach(b => b.addEventListener('click', () => go(key, views[+b.dataset.i])));
  }
  /* ── the desktop top bar: at laptop widths the four Make modules fold into
     one "Make" menu (CSS shows it below 1320px). Each item clicks the app's
     own top-bar button, so routing is exactly the classic one. ────────── */
  const MAKE = ['social', 'boards', 'cloconnect', 'patterncad', 'brainstorm'];
  function paintMake(){
    const nav = document.getElementById('cp-spaces'); if (!nav) return;
    const first = $('.cp-space[data-space="social"]', nav) || $('.cp-space[data-space="boards"]', nav);
    let b = $(':scope > .vn-make', nav);
    if (!b) {
      if (!first) return;
      b = document.createElement('button'); b.type = 'button'; b.className = 'cp-space vn-make';
      b.setAttribute('aria-haspopup', 'menu');
      b.addEventListener('click', ev => {
        ev.stopPropagation();
        if ($('.vn-menu')) { closeMenu(); return; }
        const items = makeButtons().map(x => ({ label: label(x), on: x.classList.contains('active'), run: () => x.click() }));
        if (items.length) openMenu(b, items);
      });
    }
    if (first && b.nextElementSibling !== first) nav.insertBefore(b, first);
    const on = makeButtons().find(x => x.classList.contains('active'));
    const want = on ? label(on) : 'Make';
    if (b.textContent !== want) b.textContent = want;
    if (b.classList.contains('active') !== !!on) b.classList.toggle('active', !!on);
    // Every Make module hidden from the menu (or off): no empty "Make".
    const none = !makeButtons().length;
    if (b.classList.contains('vn-make-none') !== none) b.classList.toggle('vn-make-none', none);
  }
  // The Make buttons a workspace has switched on (the html.no-… rules hide the
  // rest; read that from the same switches the app uses).
  function makeButtons(){
    const nav = document.getElementById('cp-spaces'); if (!nav) return [];
    const scr = { social: 'mk', boards: 'boards', cloconnect: 'cloconnect', patterncad: 'patterncad' };
    return MAKE.map(sp => $('.cp-space[data-space="' + sp + '"]', nav)).filter(x => {
      if (!x) return false;
      const sp = x.dataset.space;
      try { if (scr[sp] && typeof window.cpSpaceOff === 'function' && window.cpSpaceOff(scr[sp])) return false; } catch(e){}
      try { const m = (window.VENIA_MODS || []).find(mm => mm.space === sp); if (m && typeof window.veniaModOn === 'function' && !window.veniaModOn(m.id)) return false; } catch(e){}
      try { const m = (window.VENIA_MODS || []).find(mm => mm.space === sp); if (m && hidden().indexOf(m.id) >= 0) return false; } catch(e){}
      return true;
    });
  }

  /* ── Build 848: the phone tab bar follows the modules ───────────────────
     Today, then four modules that are switched on (veniaModOn, the one
     switch check the top bar and tiles use) and not hidden from this
     person's menus. The usual four come first, so VENIA's bar is unchanged;
     when one is off, the next module takes its place. A module with no tab
     yet gets one drawn from VENIA_MODS. Classic design untouched. */
  // Build 887: Brand first in the usual phone tabs (a person's own pick is kept).
  const TAB_PREF = ['brand', 'sales', 'product', 'goods', 'press', 'money', 'sourcing', 'social', 'boards', 'brainstorm', 'cloconnect', 'dr4ft'];
  const TAB_ICON = {
    sourcing: '<circle cx="12" cy="12" r="7.4"/><circle cx="12" cy="12" r="2.6"/><path d="M12 4.6v4.8"/>',
    social: '<rect x="4.6" y="4.6" width="6" height="6" rx="1"/><rect x="13.4" y="4.6" width="6" height="6" rx="1"/><rect x="4.6" y="13.4" width="6" height="6" rx="1"/><rect x="13.4" y="13.4" width="6" height="6" rx="1"/>',
    boards: '<rect x="4.4" y="5.4" width="9" height="7.2" rx="1"/><rect x="10.6" y="11.4" width="9" height="7.2" rx="1"/>',
    brainstorm: '<path d="M9.4 17.4h5.2"/><path d="M10.2 20h3.6"/><path d="M12 4.4a5.4 5.4 0 0 0-3.2 9.75c.5.37.8.95.8 1.57v.08h4.8v-.08c0-.62.3-1.2.8-1.57A5.4 5.4 0 0 0 12 4.4Z"/>',
    patterncad: '<path d="M5 19 15.6 8.4"/><path d="M15.6 4l4.4 4.4-2.2 2.2-4.4-4.4Z"/><path d="M5 19l1-3.4 2.4 2.4Z"/>',
    goods: '<path d="M4.6 8.2 12 4.4l7.4 3.8v7.6L12 19.6l-7.4-3.8Z"/><path d="M4.6 8.2 12 12l7.4-3.8"/><path d="M12 12v7.6"/>'
  };
  const SCREEN_SPACE = { cp: 'today', plm: 'product', sl: 'sales', pr: 'press', cmd: 'money', src: 'sourcing', mk: 'social', br: 'brand', boards: 'boards', cloconnect: 'cloconnect', patterncad: 'patterncad', brainstorm: 'brainstorm', gd: 'goods' };
  // Build 862: every module that may sit in the bar, in the usual order.
  function tabEligible(){
    const on = (id) => { try { return typeof window.veniaModOn !== 'function' || window.veniaModOn(id); } catch(e){ return true; } };
    const hid = hidden();
    return TAB_PREF.map(id => modList().find(m => m.id === id)).filter(m => m && m.space && on(m.id) && hid.indexOf(m.id) < 0);
  }
  // Build 862: the person's own pick and order (tabbar.js, VN.tabPick) when
  // they have one; otherwise the usual four, as before.
  function tabModules(){
    const all = tabEligible();
    let pick = null;
    try { if (typeof VN.tabPick === 'function') pick = VN.tabPick(all); } catch(e){ pick = null; }
    // Build 870: until tabbar.js has loaded, this device's last bar, so the
    // first paint already has the person's own order (no reshuffle after).
    if (typeof VN.tabPick !== 'function') { try { const l = JSON.parse(localStorage.getItem('venia_tabbar_last') || 'null'); if (l && Array.isArray(l.order)) pick = l.order; } catch(e){} }
    if (Array.isArray(pick)) return pick.map(id => all.find(m => m.id === id)).filter(Boolean).slice(0, 4);
    return all.slice(0, 4);
  }
  // Build 862: one icon for a module, the same one its tab shows.
  function tabIcon(m){
    let ic = ''; try { ic = typeof window.veniaModIcon === 'function' ? String(window.veniaModIcon(m.id) || '') : ''; } catch(e){}
    if (/^<svg/.test(ic)) return ic.replace(/^<svg/, '<svg class="ico" width="21" height="21"');
    const b = document.querySelector('#mob-nav .mob-nav-item[data-space="' + m.space + '"] .mob-nav-icon');
    if (b && b.innerHTML.trim()) return b.innerHTML;
    return '<svg class="ico" width="21" height="21" viewBox="0 0 24 24" aria-hidden="true">' + (TAB_ICON[m.space] || '<circle cx="12" cy="12" r="7"/>') + '</svg>';
  }
  function paintTabs(key){
    const nav = document.getElementById('mob-nav'); if (!nav) return;
    const picks = tabModules(), want = picks.map(m => m.space);
    picks.forEach(m => {
      if ($('.mob-nav-item[data-space="' + m.space + '"]', nav)) return;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'mob-nav-item vn-tab-add'; b.dataset.space = m.space;
      b.setAttribute('onclick', m.go);
      // Build 852: the module's own icon (veniaModIcon, as on Today and in Settings) when there is one.
      const ic = tabIcon(m);
      b.innerHTML = '<span class="mob-nav-icon">' + ic + '</span><span class="mob-nav-label">' + esc(m.label) + '</span>';
      nav.appendChild(b);
    });
    $$('.mob-nav-item[data-space]', nav).forEach(b => {
      const sp = b.dataset.space, i = want.indexOf(sp), off = sp !== 'today' && i < 0;
      if (b.classList.contains('vn-tab-off') !== off) b.classList.toggle('vn-tab-off', off);
      const ord = sp === 'today' ? '0' : String(i + 1);
      if (!off && b.style.order !== ord) b.style.order = ord;
    });
    // Light the tab of the screen you're on; Sourcing lights Product when it has no tab.
    let sp = SCREEN_SPACE[key] || null;
    if (sp === 'sourcing' && want.indexOf('sourcing') < 0) sp = 'product';
    // Build 864: Brainstorm opens over the page you were on; while it's open its own tab is lit.
    { const ds = document.getElementById('dump-sheet'); if (ds && !ds.hasAttribute('data-solo')) sp = 'brainstorm'; }
    $$('.mob-nav-item[data-space]', nav).forEach(b => { const a = b.dataset.space === sp; if (b.classList.contains('active') !== a) b.classList.toggle('active', a); });
  }
  VN.tabModules = tabModules;
  VN.tabEligible = tabEligible;
  VN.tabIcon = tabIcon;
  VN.paintTabs = () => paintTabs(current());

  let lastKey = null, queued = false;
  function paint(){
    queued = false;
    const key = current(), cfg = VN.mods[key];
    const scNow = cfg ? screen(key) : null;
    $$('.vn-active').forEach(e => { if (e !== scNow) e.classList.remove('vn-active'); });
    if (H.dataset.vnScreen !== key) H.dataset.vnScreen = key;
    try { applyHidden(); } catch(e){ console.warn('[VN] hide', e); }
    try { paintTabs(key); } catch(e){ console.warn('[VN] tabs', e); }
    try { paintMake(); } catch(e){ console.warn('[VN] make', e); }
    if (key !== lastKey) {
      const was = lastKey; lastKey = key;
      if (cfg && typeof cfg.home === 'function' && was !== null) { try { cfg.home(); } catch(e){ console.warn('[VN] home', e); } }
    }
    if (!cfg) return;
    const sc = scNow; if (sc && !sc.classList.contains('vn-active')) sc.classList.add('vn-active');
    try { paintSeg(key, cfg); } catch(e){ console.warn('[VN] seg', e); }
    try { paintBar(key, cfg); } catch(e){ console.warn('[VN] bar', e); }
    try { if (typeof cfg.after === 'function') cfg.after(sc); } catch(e){ console.warn('[VN] after', key, e); }
  }
  function schedule(){ if (!queued) { queued = true; requestAnimationFrame(paint); } }
  VN.schedule = schedule;

  /* Route changes come through a handful of functions; repaint after each. */
  function wrap(name){
    const f = window[name];
    if (typeof f !== 'function' || f.__vn) return;
    const w = function(){ const r = f.apply(this, arguments); schedule(); setTimeout(schedule, 120); setTimeout(schedule, 400); return r; };
    w.__vn = true; window[name] = w;
  }
  const ROUTES = ['cpGoto', 'agNav', 'goTo', 'cmdShowSection', 'srcNav', 'setShowSection', 'cmdGoMoney', 'srcOpen',
    'mkShowLaunch', 'mkShowWriter', 'mkShowCampaigns', 'mkOpenSocial', 'brShowWatch', 'prShowContacts', 'prShowPressTools',
    'agPrPullsFilter', 'dumpOpen', 'dumpClose', 'veniaOpenBoards', 'veniaOpenPatternCad'];

  /* ── the modules this file configures itself (quick wins) ─────────────── */
  const nonEmpty = (k) => { try { return (window.STATE && Array.isArray(STATE[k])) ? STATE[k].length : 0; } catch(e){ return 0; } };
  VN.module('pr', {
    title: 'Press',
    views: [
      { label: 'Pulls', nav: "'pulls'", also: ["'pull-intel'"] },
      { label: 'Pitches', nav: "'pitches'" },
      { label: 'Contacts', nav: "'editors'", also: ['prShowContacts', "'celebs'"] },
      { label: 'Coverage', nav: "'hits'" }
    ],
    more: [
      { label: 'Overview', nav: "'overview'" },
      { label: 'Celebrity moments', nav: "'celebs'" },
      { label: 'Pull history', nav: "'pull-intel'" },
      { label: 'Press settings', nav: "'pr-prefs'" }
    ],
    /* Press opens on Pulls, on the tab that has records in it. */
    home(){
      clickNav('pr', "'pulls'");
      setTimeout(() => {
        try {
          const pulls = (window.STATE && STATE.prPulls) || [];
          const out = pulls.filter(p => p && p.status !== 'returned' && p.status !== 'cancelled').length;
          if (!out && pulls.length && typeof window.agPrPullsFilter === 'function') window.agPrPullsFilter('all', null);
        } catch(e){}
        schedule();
      }, 150);
    }
  });
  VN.module('cmd', {
    title: 'Money',
    views: [
      { label: 'Overview', nav: "'cmd-cfo'", also: ["'cmd-overview'"] },
      { label: 'Cash', nav: "'cmd-bank'" },
      { label: 'P&L', nav: "'cmd-money'" },
      { label: 'Plan', nav: "'cmd-plan'" }
    ],
    more: [
      { label: 'Past briefs', nav: "'cmd-briefs'" },
      { label: 'Online orders', nav: "'cmd-orders'" },
      { label: 'Money settings', nav: "'cmd-bankdetails'" }
    ],
    primary: (act, btns) => btns.find(b => /file\s+\d+|^file\b/i.test(label(b))) || btns.find(b => b.classList.contains('ag-btn-primary')) || null
  });
  // Build 1016: CLO, its own module again. Its page has its own filters.
  VN.module('cloconnect', { title: 'CLO' });
  VN.module('src', {
    title: 'Sourcing',
    views: [
      { label: 'To order', nav: 'needs' },
      { label: 'Materials', nav: 'materials' },
      { label: 'Suppliers', nav: 'suppliers' }
    ],
    more: [ { label: 'Samples and quotes', nav: 'asks' } ],
    home(){ setTimeout(() => { clickNav('src', 'needs'); schedule(); }, 60); }
  });
  VN.module('br', {
    title: 'Brand',
    views: [
      { label: 'Voice', nav: "'tone'", also: ["'overview'"] },
      { label: 'Identity', nav: "'br-prefs'" },
      { label: 'Library', nav: "'library'", also: ['brShowWatch'] }
    ],
    more: [ { label: 'Overview', nav: "'overview'" }, { label: 'Competitors', nav: 'brShowWatch' } ],
    home(){ setTimeout(() => { clickNav('br', "'tone'"); schedule(); }, 120); },
    primary: (act, btns) => btns.find(b => /check|edit/i.test(label(b)) && !/board/i.test(label(b))) || null
  });
  VN.module('mk', {
    title: 'Social',
    views: [
      { label: 'Posts', nav: "'social'", also: ["'overview'", "'calendar'", "'captions'"] },
      { label: 'Launch', nav: 'mkShowLaunch' },
      { label: 'Writer', nav: 'mkShowWriter', when: () => !!navItem('mk', 'mkShowWriter') }
    ],
    more: [ { label: 'Social settings', nav: "'mk-prefs'" } ]
  });
  /* Settings ('set') is configured in spaces.js (Build 758). */

  /* Build 766: on a phone the Ask Enigma launcher is a round button; the
     whole button opens Enigma (the same skBarAct the bar's arrow calls). */
  document.addEventListener('click', ev => {
    const l = ev.target.closest && ev.target.closest('#sk-launch');
    if (!l || !H.classList.contains('vn-on') || window.innerWidth > 768) return;
    if (ev.target.closest('button, input')) return;
    try { if (typeof window.skBarAct === 'function') window.skBarAct(); } catch(e){}
  });

  /* ── more module files (Build 758) ───────────────────────────────────────
     The loader in the app names only the first four files; the rest are
     listed here so a new module file never needs a change to the app itself. */
  ['money', 'voice', 'sourcing', 'spaces', 'techpack', 'production', 'goods', 'brainstorm', 'brand', 'concepts', 'tracker', 'socphotos', 'insights', 'postplus', 'weekplan', 'socflow', 'receipts', 'prodlinks', 'enigma', 'sizes', 'runpage', 'connections', 'rolls', 'tabbar', 'gestures', 'undo', 'holds', 'keys', 'lineplan', 'sell', 'makerprices'].forEach(function(n){
    if (document.querySelector('script[data-vn-file="' + n + '"]')) return;
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/modules/next/' + n + '.css?b=1100';
    l.setAttribute('data-vn-file', n); document.head.appendChild(l);
    const sc = document.createElement('script'); sc.src = '/modules/next/' + n + '.js?b=1100'; sc.async = false;
    sc.setAttribute('data-vn-file', n); document.head.appendChild(sc);
  });

  /* ── Build 870: lift the load cover (set by the loader in the app) ───────
     once this design's styles are in and its first screen is painted, so the
     first thing anyone sees is the settled screen, not the classic one
     jumping into the new. */
  function reveal(){
    if (!H.classList.contains('vn-boot')) return;
    const links = $$('link[data-vn-file], link[data-vn-next], link[data-vn-sales], link[data-vn-product], link[data-vn-auth]');
    const loaded = l => new Promise(r => {
      try { if (l.sheet) return r(); } catch(e){ return r(); }
      l.addEventListener('load', r, { once: true }); l.addEventListener('error', r, { once: true }); setTimeout(r, 2500);
    });
    Promise.all(links.map(loaded)).then(() => {
      try { paint(); } catch(e){}
      requestAnimationFrame(() => requestAnimationFrame(() => {
        H.classList.add('vn-boot-out');
        setTimeout(() => H.classList.remove('vn-boot', 'vn-boot-out'), 200);
      }));
    });
  }

  /* ── boot ─────────────────────────────────────────────────────────────── */
  function boot(){
    ROUTES.forEach(wrap);
    // Some routes are defined late (after the first paint): wrap again soon.
    setTimeout(() => ROUTES.forEach(wrap), 1500);
    setTimeout(() => ROUTES.forEach(wrap), 5000);
    H.classList.add('vn-on');
    reveal();
    // Actions bars are rewritten by each section; follow them.
    let t = 0;
    const mo = new MutationObserver(list => {
      for (const r of list) {
        const n = r.target;
        if (n.nodeType !== 1) continue;
        if (n.closest && (n.closest('.vn-seg, .vn-menu, .vn-sheet-wrap'))) continue;
        if (n.classList.contains('ag-actions') || n.classList.contains('topbar-right') || n.classList.contains('cp-screen')
          || (n.id === 'content') || (n.closest && n.closest('.ag-nav, .sidebar'))) { if (!t) t = setTimeout(() => { t = 0; schedule(); }, 40); return; }
      }
    });
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', schedule);
    schedule();
    console.info('[VENIA] next design on (this device only). Open /classic to switch back.');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(boot, 0));
  else setTimeout(boot, 0);
})();
