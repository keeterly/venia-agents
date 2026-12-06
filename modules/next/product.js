/* VENIA OS next design: Product (screen key 'plm').
   Presentation only. Nothing here writes STATE, calls save() or keeps storage
   of its own. Every button calls the exact handler the classic button for the
   same job calls (openStyleModal, goTo, bomSelectStyle, pomSelectStyle,
   renderTechPack, editCostSheet, rsPickStyle, exportCSV ...), so each write is
   the classic app's.

   What it does:
   - Product reads as one screen: large title, Line · Styles · Production, one
     primary "+ Style", everything else in "…". The rail is hidden.
   - Production carries its own small strip: Runs · POs · Timeline · Stock.
   - THE STYLE PANEL IS THE CONTAINER. When a style is open its panel has
     Overview · Tech pack · Materials · Fit · Cost. Overview is the specs, one
     stage, a "next step" line and one margin. The other tabs show the classic
     renderers for THIS style: the tech pack, BOM, measurements (with sample
     rounds and fit notes) and the cost sheet. Their own page containers are
     lent to the panel while the tab is open and put back, untouched, when the
     tab changes or the panel closes; nothing is copied or rebuilt. */
(function(){
  'use strict';
  if (!window.VN || window.__vnProduct) return;
  window.__vnProduct = true;
  const VN = window.VN, $ = VN.$, $$ = VN.$$, esc = VN.esc;
  const H = document.documentElement;

  /* own stylesheet, beside this file */
  (function(){
    if (document.querySelector('link[data-vn-product], link[href*="/next/product.css"]')) return;
    const me = document.currentScript && document.currentScript.src;
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.setAttribute('data-vn-product', '1');
    l.href = me ? me.replace(/product\.js(\?.*)?$/, 'product.css$1') : '/modules/next/product.css?b=756';
    document.head.appendChild(l);
  })();

  const fn = name => typeof window[name] === 'function' ? window[name] : null;
  const call = (name, ...a) => { const f = fn(name); if (f) { try { return f.apply(window, a); } catch(e){ console.warn('[VN product]', name, e); } } };
  const ST = () => window.STATE || {};
  const curPage = () => ST().currentPage || 'dashboard';
  const navEl = p => document.querySelector('.sidebar .nav-item[data-page="' + p + '"]');
  /* Same as tapping the rail item: its onclick is goTo(page, this). */
  const goPage = p => { const el = navEl(p); if (el) el.click(); else call('goTo', p, null); VN.schedule(); };
  const styleById = id => (ST().styles || []).find(x => x && x.id === id) || null;

  /* ── the module ─────────────────────────────────────────────────────────── */
  const PROD_PAGES = ['production', 'timeline', 'articles', 'inventory'];
  const STYLE_PAGES = ['styles', 'techpack', 'bom', 'pom', 'samples', 'fitnotes', 'costs'];
  const invOn = () => { const n = document.querySelector('.sidebar .nav-inventory'); return !!(n && n.style.display !== 'none'); };
  const MORE = [
    { label: 'Start a production run', go: () => call('rsPickStyle') },
    { label: 'Tech packs', go: () => goPage('techpack'), is: () => curPage() === 'techpack' },
    { label: 'Bill of materials', go: () => goPage('bom'), is: () => curPage() === 'bom' },
    { label: 'Measurements', go: () => goPage('pom'), is: () => curPage() === 'pom' },
    { label: 'Samples', go: () => goPage('samples'), is: () => curPage() === 'samples' },
    { label: 'Fit notes', go: () => goPage('fitnotes'), is: () => curPage() === 'fitnotes' },
    { label: 'Cost sheets', go: () => goPage('costs'), is: () => curPage() === 'costs' },
    /* Same onclick as the rail's "Line Sheets →" and "Sourcing →" items. */
    { label: 'Line sheets (Sales)', go: () => { call('cpGoto', 'sl'); setTimeout(() => call('agNavSl', 'linesheets'), 150); } },
    { label: 'Sourcing', go: () => call('srcOpen') },
    { label: 'Export styles (CSV)', go: () => call('exportCSV') },
    { label: 'Activity log', go: () => goPage('activity'), is: () => curPage() === 'activity' },
    { label: 'Drive and integrations', go: () => goPage('gdrive'), is: () => curPage() === 'gdrive' },
    { label: 'CLO3D', go: () => goPage('clo3d'), is: () => curPage() === 'clo3d' },
    { label: 'Care label template', go: () => goPage('carelabel'), is: () => curPage() === 'carelabel' }
  ];

  VN.module('plm', {
    title: 'Product',
    views: [
      { label: 'Line', go: () => goPage('dashboard'), is: () => curPage() === 'dashboard' },
      { label: 'Styles', go: () => goPage('styles'), is: () => STYLE_PAGES.indexOf(curPage()) >= 0 },
      { label: 'Production', go: () => goPage('production'), is: () => PROD_PAGES.indexOf(curPage()) >= 0 }
    ],
    more: MORE,
    primary: (act, btns) => btns.find(b => b.classList.contains('vn-p-new')) || null,
    after: paintScreen
  });

  /* ── the screen around the pages ──────────────────────────────────────── */
  function newStyle(){ call('openStyleModal'); }   // = handleAdd() on Line and Styles
  function moreItems(){
    const items = [];
    MORE.filter(v => !v.when || v.when()).forEach(v => items.push({ label: v.label, on: !!(v.is && v.is()), run: () => { v.go(); VN.schedule(); } }));
    items.push('-');
    items.push({ label: 'Draft with Enigma', run: () => VN.askEnigma('') });
    items.push({ label: 'Back to the classic design', run: VN.classic });
    return items;
  }
  function paintScreen(sc){
    // The rail gives way to the segmented control.
    const rail = $('nav.sidebar');
    if (rail && !rail.classList.contains('vn-hidden-rail')) rail.classList.add('vn-hidden-rail');

    // Desktop title bar: one "+ Style"; the classic buttons step aside (the
    // global bar has Search; Export is in "…").
    const act = $('.main > .topbar .topbar-right');
    if (act) {
      if (!$(':scope > .vn-p-new', act)) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-sm vn-p-new'; b.textContent = '+ Style';
        b.addEventListener('click', newStyle);
        act.insertBefore(b, act.firstChild);
      }
      $$(':scope > button:not(.vn-p-new):not(.vn-dots)', act).forEach(b => {
        if (!b.classList.contains('vn-p-off')) b.classList.add('vn-p-off');
        if (b.classList.contains('vn-hide')) b.classList.remove('vn-hide');
      });
    }

    // Phone header: the same "+ Style" and "…" (the title bar above is a
    // desktop-only bar there).
    const mr = $('.mob-header .mob-header-right');
    if (mr) {
      const add = $('#mob-add-btn', mr);
      if (add && !add.classList.contains('vn-p-off')) add.classList.add('vn-p-off');
      if (!$(':scope > .vn-p-mnew', mr)) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'vn-pri vn-p-mnew'; b.textContent = '+ Style';
        b.addEventListener('click', newStyle);
        mr.appendChild(b);
      }
      if (!$(':scope > .vn-p-mdots', mr)) {
        const d = document.createElement('button'); d.type = 'button'; d.className = 'vn-dots vn-p-mdots'; d.textContent = '…';
        d.setAttribute('aria-label', 'More'); d.setAttribute('aria-haspopup', 'menu');
        d.addEventListener('click', ev => { ev.stopPropagation(); if ($('.vn-menu')) { $$('.vn-menu').forEach(m => m.remove()); return; } VN.menu(d, moreItems()); });
        mr.appendChild(d);
      }
    }
    paintSub(sc);
    try { syncPanel(); } catch(e){ console.warn('[VN product] panel', e); }
  }

  /* Production's own strip: Runs · POs · Timeline · Stock. */
  let lastSub = 'runs';
  function paintSub(sc){
    if (!sc) return;
    const seg = $(':scope > .vn-seg', sc);
    let sub = $(':scope > .vn-psub', sc);
    const p = curPage();
    if (PROD_PAGES.indexOf(p) < 0 || !seg) { if (sub) sub.remove(); return; }
    const items = [
      { k: 'runs', label: 'Runs', on: p === 'production' && lastSub !== 'pos', go: () => { lastSub = 'runs'; goPage('production'); setTimeout(() => { const c = $('#content'); if (c) c.scrollTop = 0; window.scrollTo(0, 0); }, 60); } },
      { k: 'pos', label: 'POs', on: p === 'production' && lastSub === 'pos', go: () => { lastSub = 'pos'; if (curPage() !== 'production') goPage('production'); setTimeout(scrollToPOs, 160); } },
      { k: 'timeline', label: 'Timeline', on: p === 'timeline', go: () => goPage('timeline') },
      { k: 'stock', label: 'Stock', on: p === 'articles', go: () => goPage('articles') }
    ];
    if (invOn()) items.push({ k: 'inv', label: 'Inventory', on: p === 'inventory', go: () => goPage('inventory') });
    const sig = items.map(i => i.k + (i.on ? '*' : '')).join(',');
    if (!sub) { sub = document.createElement('div'); sub.className = 'vn-psub'; sub.setAttribute('role', 'tablist'); }
    if (sub.previousElementSibling !== seg) seg.insertAdjacentElement('afterend', sub);
    if (sub.__sig === sig) return;
    sub.__sig = sig;
    sub.innerHTML = items.map((i, n) => '<button type="button" role="tab" data-i="' + n + '" aria-selected="' + i.on + '" class="' + (i.on ? 'on' : '') + '">' + esc(i.label) + '</button>').join('');
    $$('button', sub).forEach(b => b.addEventListener('click', () => { items[+b.dataset.i].go(); sub.__sig = ''; VN.schedule(); setTimeout(VN.schedule, 200); }));
  }
  function scrollToPOs(){
    const root = $('#production-content'); if (!root) return;
    const h = $$('.sec-title, h2, h3, div', root).find(e => e.children.length < 3 && /^\s*purchase orders\s*$/i.test(e.textContent || ''));
    if (h) h.scrollIntoView({ block: 'start' });
  }

  /* ── THE STYLE PANEL AS THE CONTAINER ─────────────────────────────────── */
  const TABS = [['overview', 'Overview'], ['techpack', 'Tech pack'], ['materials', 'Materials'], ['fit', 'Fit'], ['cost', 'Cost']];
  const STAGES = ['concept', 'design', 'sms', 'development', 'production', 'active'];
  const STAGE_L = { concept: 'Concept', design: 'Design', sms: 'SMS', development: 'Development', production: 'Production', active: 'Active', sale: 'On sale', archived: 'Archived' };
  const dp = { tab: 'overview', sid: null, open: false };

  /* Lent page containers. home = where each lives on its classic page. */
  const docks = Object.create(null);
  const DOCK_EL = {
    tp:   () => (docks.tp && docks.tp.el) || $('#techpack-content'),
    bom:  () => (docks.bom && docks.bom.el) || $('#bom-content'),
    pom:  () => (docks.pom && docks.pom.el) || $('#pom-content'),
    cost: () => (docks.cost && docks.cost.el) || (function(){ const s = $('#cs-style-sel'); return s ? s.closest('#page-costs > div') : null; })()
  };
  const TAB_DOCK = { techpack: 'tp', materials: 'bom', fit: 'pom', cost: 'cost' };
  function lend(key, into){
    const el = DOCK_EL[key](); if (!el || !into) return null;
    if (!el.closest('#dpanel')) docks[key] = { el, parent: el.parentNode, next: el.nextSibling };
    if (el.parentNode !== into) into.appendChild(el);
    return el;
  }
  function giveBack(key){
    const d = docks[key]; if (!d || !d.el.closest('#dpanel')) return;
    if (d.next && d.next.parentNode === d.parent) d.parent.insertBefore(d.el, d.next); else d.parent.appendChild(d.el);
  }
  function giveBackAll(except){ Object.keys(docks).forEach(k => { if (k !== except) giveBack(k); }); }

  function P(){ return document.getElementById('dpanel'); }
  function box(cls, where){
    const p = P(); if (!p) return null;
    const body = $('#dp-body', p); if (!body) return null;
    let b = $(':scope > .' + cls, p);
    if (!b) { b = document.createElement('div'); b.className = cls + ' vn-dp-box'; b.innerHTML = '<div class="vn-own"></div>'; }
    if (where === 'before' ? body.previousElementSibling !== b : body.nextElementSibling !== b) body.insertAdjacentElement(where === 'before' ? 'beforebegin' : 'afterend', b);
    return b;
  }
  const own = b => b ? $(':scope > .vn-own', b) : null;

  function ensureTabs(){
    const p = P(); if (!p) return null;
    const head = $(':scope > .dpanel-head', p); if (!head) return null;
    let bar = $(':scope > .vn-dptabs', p);
    if (!bar) {
      bar = document.createElement('div'); bar.className = 'vn-dptabs'; bar.setAttribute('role', 'tablist');
      bar.innerHTML = '<div class="vn-seg-in">' + TABS.map(t => '<button type="button" role="tab" data-t="' + t[0] + '">' + esc(t[1]) + '</button>').join('') + '</div>';
      $$('button', bar).forEach(b => b.addEventListener('click', () => setTab(b.dataset.t)));
    }
    // Right after the head, or after the phone's action row when it follows the head.
    const acts = $(':scope > .dp-actions', p);
    const after = (acts && acts.previousElementSibling === head) ? acts : head;
    if (after.nextElementSibling !== bar) after.insertAdjacentElement('afterend', bar);
    $$('button', bar).forEach(b => { const on = b.dataset.t === dp.tab; if (b.classList.contains('on') !== on) { b.classList.toggle('on', on); b.setAttribute('aria-selected', on); } });
    return bar;
  }

  /* Each classic section of the panel body names the tab it belongs to. */
  function tagBody(){
    const b = $('#dp-body'); if (!b) return;
    [...b.children].forEach(ch => {
      if (ch.dataset.vnIn) return;
      const t = ((($('.dp-sec-title', ch) || {}).textContent) || '').trim().toLowerCase();
      let k = 'overview';
      if (/^lifecycle/.test(t)) k = 'none';                     // one stage line instead
      else if (/^costing/.test(t)) k = 'cost';
      else if (/^sample rounds/.test(t)) k = 'fit';
      else if (/^bom\b/.test(t) || /^pom\b/.test(t)) k = 'none'; // the full sheets are the tabs
      else if (/^colorways/.test(t)) k = 'materials';
      ch.dataset.vnIn = k;
    });
  }

  function setTab(t){
    if (!TABS.some(x => x[0] === t)) t = 'overview';
    const changed = dp.tab !== t;
    dp.tab = t;
    renderTab();
    if (changed) { const p = P(); if (p) { const bar = $(':scope > .vn-dptabs', p); if (bar && p.scrollTop > bar.offsetTop) p.scrollTop = bar.offsetTop; } }
  }

  function renderTab(){
    const p = P(); if (!p) return;
    const s = styleById(dp.sid || ST().currentStyleId); if (!s) return;
    const tab = dp.tab;
    ensureTabs();
    if (p.dataset.vnTab !== tab) p.dataset.vnTab = tab;
    giveBackAll(TAB_DOCK[tab]);
    const top = box('vn-dp-top', 'before'), pane = box('vn-dp-pane', 'after');
    const topOwn = own(top), paneOwn = own(pane);
    if (topOwn) topOwn.innerHTML = '';
    if (paneOwn) paneOwn.innerHTML = '';
    if (tab === 'overview') placeSummary(s);
    else if (tab === 'techpack') showTechPack(s, pane, paneOwn);
    else if (tab === 'materials') showBom(s, top);
    else if (tab === 'fit') showPom(s, pane, paneOwn);
    else if (tab === 'cost') showCost(s, pane, paneOwn);
  }

  function selectFor(id, sid){
    const sel = document.getElementById(id); if (!sel) return null;
    if (![...sel.options].some(o => o.value === sid)) call('populateStyleSelects');
    if (sel.value !== sid) sel.value = sid;
    return sel;
  }
  /* Tech pack: the same as the panel's "Open Tech Pack" (dpViewTechPack),
     drawn here instead of on its page. */
  function showTechPack(s, pane, head){
    if (head) head.innerHTML = '<div class="vn-dp-tools" data-tp-tools></div>';
    lend('tp', pane);
    selectFor('tp-style-select', s.id);
    try { if (typeof TP_MODE !== 'undefined' && TP_MODE === 'board') call('setTpMode', 'work'); } catch(e){}
    call('renderTechPack', s.id);
    paintTpTools(head);
  }
  /* The tech pack page's own buttons (mode, save, PDF, share, import), one tap
     each: these click the page's buttons, so they run its handlers. */
  function paintTpTools(head){
    const t = head && $('[data-tp-tools]', head); if (!t) return;
    const btn = id => document.getElementById(id);
    const shown = el => !!el && el.style.display !== 'none';
    let mode = 'work'; try { mode = TP_MODE; } catch(e){}
    const items = [
      { id: 'tp-mode-work', label: 'Working', on: mode === 'work', seg: true },
      { id: 'tp-mode-print', label: 'Print', on: mode === 'print', seg: true },
      { id: 'tp-save-btn', label: 'Save', when: shown(btn('tp-save-btn')) },
      { id: 'tp-print-btn', label: 'PDF', when: shown(btn('tp-print-btn')) },
      { id: 'tp-share-btn', label: 'Share' },
      { id: 'tp-import-btn', label: 'Import pack' }
    ].filter(i => btn(i.id) && i.when !== false);
    t.innerHTML = '<div class="vn-dp-mode">' + items.filter(i => i.seg).map(i => '<button type="button" data-id="' + i.id + '" class="' + (i.on ? 'on' : '') + '">' + esc(i.label) + '</button>').join('') + '</div>'
      + items.filter(i => !i.seg).map(i => '<button type="button" class="vn-dp-tool" data-id="' + i.id + '">' + esc(i.label) + '</button>').join('');
    $$('button', t).forEach(b => b.addEventListener('click', () => {
      const el = btn(b.dataset.id); if (el) el.click();
      setTimeout(() => paintTpTools(head), 60);
    }));
  }
  /* Materials: the panel's "BOM" button (dpViewBom), drawn here. */
  function showBom(s, top){
    lend('bom', top);
    selectFor('bom-style-select', s.id);
    call('bomSelectStyle', s.id);
  }
  /* Fit: sample rounds and fit notes (the panel's own section, above) and the
     measurement sheet the panel's "POM" button opens (dpViewPom). */
  function showPom(s, pane, head){
    if (head) head.innerHTML = '<div class="vn-dp-h">Measurements</div>';
    lend('pom', pane);
    selectFor('pom-style-select', s.id);
    call('pomSelectStyle', s.id);
  }
  /* Cost: the panel's Costing section (prices, the one margin) and the cost
     sheet its "Cost sheet" link opens (csOpenFor -> editCostSheet). */
  function showCost(s, pane, head){
    if (head) head.innerHTML = '';
    const el = lend('cost', pane);
    if (!el) { if (head) head.innerHTML += '<div class="vn-dp-note">The cost sheet opens from Cost sheets in "…".</div>'; return; }
    const sel = $('#cs-style-sel', el);
    if (sel && ![...sel.options].some(o => o.value === s.id)) call('initCostSheetCalc');
    const p = P(), y = p ? p.scrollTop : 0;
    call('editCostSheet', s.id);
    // editCostSheet scrolls its card into view on its page; keep the panel still.
    setTimeout(() => { const q = P(); if (q) q.scrollTop = y; }, 0);
    setTimeout(() => { const q = P(); if (q) q.scrollTop = y; }, 420);
  }

  /* Overview: one stage, the next step, one margin. Read only. */
  function checklist(s){
    let defs = [];
    try { defs = (DEV_CHECKLISTS[s.status] || DEV_CHECKLISTS.concept) || []; } catch(e){ defs = []; }
    const saved = s.checklist || [];
    return defs.map(t => saved.find(c => c && c.text === t) || { text: t, done: false });
  }
  function tabFor(text){
    const t = String(text || '');
    if (/tech pack/i.test(t)) return 'techpack';
    if (/\bBOM\b|fabric|material|lab dip|colorway/i.test(t)) return 'materials';
    if (/\bPOM\b|fit|sample|callout|proto/i.test(t)) return 'fit';
    if (/cost/i.test(t)) return 'cost';
    return '';
  }
  function marginOf(s){
    let lc = 0; try { lc = typeof landedCost === 'function' ? landedCost(s) : 0; } catch(e){}
    const m = s.retail && lc > 0 ? Math.round(((s.retail - lc) / s.retail) * 100) : null;
    let tm = null; try { tm = typeof styleRetTarget === 'function' ? styleRetTarget(s) : null; } catch(e){}
    return { m, tm };
  }
  function summaryHtml(s){
    const i = STAGES.indexOf(s.status);
    const stage = i >= 0 ? 'Stage ' + (i + 1) + ' of ' + STAGES.length + ', ' + (STAGE_L[s.status] || s.status) : (STAGE_L[s.status] || s.status || 'No stage');
    const cl = checklist(s), done = cl.filter(c => c.done).length, nx = cl.find(c => !c.done);
    let next = '', nextTab = '';
    if (s.status === 'archived') next = 'Archived. Restore it from More to work on it.';
    else if (nx) { next = nx.text; nextTab = tabFor(nx.text) || 'checklist'; }
    else if (i >= 0 && i < STAGES.length - 1) next = 'Checklist done. Advance to ' + STAGE_L[STAGES[i + 1]] + '.';
    const mg = marginOf(s);
    const mCls = mg.m == null ? '' : mg.tm ? (mg.m >= mg.tm ? 'good' : mg.m < mg.tm - 5 ? 'bad' : 'warn') : '';
    return '<div class="vn-dp-sum">'
      + '<div class="vn-dp-stage">' + esc(stage) + (cl.length ? '<span>' + done + ' of ' + cl.length + ' done</span>' : '') + '</div>'
      + (next ? '<button type="button" class="vn-dp-next" data-go="' + esc(nextTab) + '"><span>Next</span><em>' + esc(next) + '</em>' + (nextTab ? '<i>›</i>' : '') + '</button>' : '')
      + '<button type="button" class="vn-dp-margin" data-go="cost"><span>Margin, landed</span><em><b class="' + mCls + '">' + (mg.m == null ? 'Not costed' : mg.m + '%') + '</b>'
      + (mg.tm ? ' <small>' + esc(mg.tm) + '% target</small>' : '') + '</em><i>›</i></button>'
      + '</div>';
  }
  /* The summary sits beside the photograph on a wide panel (the facts column
     there is short), and at the top of the body on a phone. One node, moved. */
  let sumEl = null;
  function placeSummary(s){
    const p = P(); if (!p || !s) return;
    if (!sumEl) { sumEl = document.createElement('div'); sumEl.className = 'vn-dp-sumwrap'; }
    const h = summaryHtml(s);
    if (sumEl.__h !== h) { sumEl.innerHTML = h; sumEl.__h = h; wireSummary(sumEl); }
    let wide = false; try { wide = window.matchMedia('(min-width:1000px)').matches; } catch(e){}
    const facts = $('#dp-meta .dp-meta-facts', p);
    if (wide && facts) {
      const acts = $(':scope > .dp-actions', facts);
      if (acts) { if (sumEl.parentNode !== facts || sumEl.nextElementSibling !== acts) facts.insertBefore(sumEl, acts); }
      else if (sumEl.parentNode !== facts) facts.appendChild(sumEl);
    } else {
      const top = own(box('vn-dp-top', 'before'));
      if (top && sumEl.parentNode !== top) top.appendChild(sumEl);
    }
  }
  function wireSummary(el){
    if (!el) return;
    $$('[data-go]', el).forEach(b => b.addEventListener('click', () => {
      const g = b.dataset.go;
      if (g === 'checklist') { const c = $$('#dp-body > [data-vn-in]').find(x => /dev checklist/i.test(x.textContent || '')); if (c) c.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
      if (g) setTab(g);
    }));
  }

  /* Open, redraw, close: follow the panel. */
  function syncPanel(){
    const p = P(); if (!p) return;
    const isOpen = p.classList.contains('open');
    const sid = ST().currentStyleId || null;
    if (!isOpen) {
      if (dp.open) { dp.open = false; giveBackAll(); }
      return;
    }
    tagBody();
    ensureTabs();
    if (!dp.open || sid !== dp.sid) {
      // A fresh open (or another style opened over this one) starts on Overview.
      dp.open = true; dp.sid = sid; dp.tab = 'overview';
      renderTab();
      return;
    }
    if (p.dataset.vnTab !== dp.tab) p.dataset.vnTab = dp.tab;
    // Same style redrawn (an edit, a price, a sync): refresh the overview.
    if (dp.tab === 'overview') placeSummary(styleById(sid));
  }

  /* Closing the panel hands the lent containers back at once, before any page
     the close leads to draws into them (goTo, csOpenFor and the links in the
     panel all close it first). The observer below covers the overlay tap. */
  function wrapClose(){
    const f = window.closeDp;
    if (typeof f !== 'function' || f.__vnp) return;
    const w = function(){ try { dp.open = false; giveBackAll(); } catch(e){} return f.apply(this, arguments); };
    w.__vnp = true; window.closeDp = w;
  }
  let mo = null;
  function watchPanel(){
    const p = P(); if (!p || mo) return;
    let q = 0;
    mo = new MutationObserver(() => { if (q) return; q = 1; Promise.resolve().then(() => { q = 0; try { syncPanel(); } catch(e){ console.warn('[VN product] panel', e); } }); });
    mo.observe(p, { attributes: true, attributeFilter: ['class'], childList: true });
    const body = $('#dp-body', p); if (body) mo.observe(body, { childList: true });
    const meta = $('#dp-meta', p); if (meta) mo.observe(meta, { childList: true });
    let rt = 0;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { try { syncPanel(); } catch(e){} }, 120); });
  }
  function boot(){
    if (!H.classList.contains('vn-on')) { setTimeout(boot, 200); return; }
    wrapClose(); watchPanel();
    setTimeout(wrapClose, 1500);
    try { syncPanel(); } catch(e){}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(boot, 50));
  else setTimeout(boot, 50);
})();
