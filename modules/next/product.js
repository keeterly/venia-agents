/* VENIA OS next design: Product (screen key 'plm').
   Presentation only. Nothing here writes STATE, calls save() or keeps storage
   of its own. Every button calls the exact handler the classic button for the
   same job calls (openStyleModal, goTo, bomSelectStyle, pomSelectStyle,
   renderTechPack, editCostSheet, rsPickStyle, exportCSV ...), so each write is
   the classic app's.

   What it does:
   - Product reads as one screen: large title, Line · Styles · Production, one
     primary "+ Style", everything else in "…". The rail is hidden.
   - Production carries its own small strip: Runs and POs · Timeline · Stock.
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
    l.href = me ? me.replace(/product\.js(\?.*)?$/, 'product.css$1') : '/modules/next/product.css?b=758';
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
  /* Build 915: every "start a run" opens Production's one Start production. */
  const startProd = o => { if (VN.production && VN.production.start) VN.production.start(o); else call('rsPickStyle'); };

  /* ── the module ─────────────────────────────────────────────────────────── */
  const PROD_PAGES = ['production', 'timeline', 'articles', 'inventory'];
  const STYLE_PAGES = ['styles', 'techpack', 'bom', 'pom', 'samples', 'fitnotes', 'costs'];
  const invOn = () => { const n = document.querySelector('.sidebar .nav-inventory'); return !!(n && n.style.display !== 'none'); };
  const onProd = () => PROD_PAGES.indexOf(curPage()) >= 0;
  /* The range plan's own buttons (Retro, Saved retro, Set or Edit targets),
     clicked where they are; the plan's head row itself is hidden. */
  const rpBtn = re => $$('#dash-rangeplan .rp-head button').find(b => re.test(b.getAttribute('onclick') || '')) || null;
  /* Build 761: the "…" menu in three groups, plain words first. Every tool
     is still here; each item still runs the same handler. grp names its
     heading ('' = the Line's own season tools, listed first, no heading). */
  /* Build 772: Spec sheet, Materials list, Measurements and Costs left the
     menu: each is a tab of the product itself (Spec sheet, Materials, Fit,
     Cost), and the season's Costs page opens from the Line's Margin figure.
     Samples and Fit notes stay as the season's lists. */
  const GROUPS = [['', ''], ['item', 'Season lists'], ['make', 'Making it'], ['out', 'Connections and templates']];
  const MORE = [
    /* Build 1051: the season's plan (drops and targets) and a new season's,
       in the line plan's own sheet; with a plan in drops, "+ Slot" is the
       primary and a new product is here. */
    { grp: '', label: 'New product', when: () => slotPri(), go: () => newStyle() },
    { grp: '', label: 'Edit season plan', when: () => curPage() === 'dashboard' && !!lineSel() && !!lineSel().value && !!VN.linePlan, go: () => VN.linePlan.planSheet(lineSel().value) },
    { grp: '', label: 'Plan a new season', when: () => curPage() === 'dashboard' && !!VN.linePlan, go: () => VN.linePlan.planSheet(null) },
    /* Build 1052: carry any product that isn't archived into the Line's season. */
    { grp: '', label: 'Carry over a product', when: () => curPage() === 'dashboard' && !!lineSel() && !!lineSel().value && !!VN.linePlan && !!VN.linePlan.carryOver, go: () => VN.linePlan.carryOver(lineSel().value) },
    { grp: '', label: 'Edit season targets', when: () => curPage() === 'dashboard' && !VN.linePlan && !!rpBtn(/^rpOpenModal/), go: () => { const b = rpBtn(/^rpOpenModal/); if (b) b.click(); } },
    { grp: '', label: 'Season retro', when: () => curPage() === 'dashboard' && !!rpBtn(/^seasonRetroOpen/), go: () => { const b = rpBtn(/^seasonRetroOpen/); if (b) b.click(); } },
    { grp: '', label: 'Saved retro', when: () => curPage() === 'dashboard' && !!rpBtn(/^seasonRetroView/), go: () => { const b = rpBtn(/^seasonRetroView/); if (b) b.click(); } },
    { grp: 'item', label: 'Sample rounds', go: () => goPage('samples'), is: () => curPage() === 'samples' },
    { grp: 'item', label: 'Fit notes', go: () => goPage('fitnotes'), is: () => curPage() === 'fitnotes' },
    /* "+ Run" is the primary on Production; these are its other ways in. */
    /* Build 915: one way to start production (season first). */
    { grp: 'make', label: 'Start production', when: () => curPage() !== 'production' || !(VN.production && VN.production.start), go: () => startProd() },
    { grp: 'make', label: 'SKUs', when: () => onProd() && invOn(), go: () => goPage('articles'), is: () => curPage() === 'articles' },
    { grp: 'make', label: 'New purchase order', when: onProd, go: () => call('poNewChoose') },
    /* Same onclick as the rail's "Sourcing →" and "Line Sheets →" items. */
    { grp: 'make', label: 'Sourcing', go: () => call('srcOpen') },
    { grp: 'make', label: 'Wholesale catalogue', go: () => { call('cpGoto', 'sl'); setTimeout(() => call('agNavSl', 'linesheets'), 150); } },
    { grp: 'out', label: 'Export products (CSV)', go: () => call('exportCSV') },
    { grp: 'out', label: 'Activity log', go: () => goPage('activity'), is: () => curPage() === 'activity' },
    { grp: 'out', label: 'Drive and integrations', go: () => goPage('gdrive'), is: () => curPage() === 'gdrive' },
    /* Build 1016: with CLO on, its plug-in and every upload are the CLO module, not a Product page. */
    { grp: 'out', label: '3D', when: () => { try { return !window.veniaModOn('cloconnect'); } catch(e){ return true; } }, go: () => goPage('clo3d'), is: () => curPage() === 'clo3d' },
    { grp: 'out', label: 'Care label template', go: () => goPage('carelabel'), is: () => curPage() === 'carelabel' }
  ];
  /* The same list with its headings, in the frame's more format. */
  const MORE_HEADED = [].concat(...GROUPS.map(g => {
    const its = MORE.filter(v => v.grp === g[0]);
    return g[1] ? [{ head: g[1], when: () => its.some(v => !v.when || v.when()) }].concat(its) : its;
  }));

  VN.module('plm', {
    title: 'Product',
    views: [
      { label: 'Line', go: () => goPage('dashboard'), is: () => curPage() === 'dashboard' },
      { label: 'Products', go: () => goPage('styles'), is: () => STYLE_PAGES.indexOf(curPage()) >= 0 },
      { label: 'Production', go: () => goPage('production'), is: () => PROD_PAGES.indexOf(curPage()) >= 0 }
    ],
    more: MORE_HEADED,
    primary: (act, btns) => btns.find(b => b.classList.contains('vn-p-new')) || null,
    after: paintScreen
  });

  /* ── the screen around the pages ──────────────────────────────────────── */
  function newStyle(){ call('openStyleModal'); }   // = handleAdd() on Line and Styles
  const closeMenus = () => $$('.vn-menu').forEach(m => m.parentNode && m.parentNode.removeChild(m));
  function moreItems(){
    const items = [];
    GROUPS.forEach(g => {
      const its = MORE.filter(v => v.grp === g[0] && (!v.when || v.when()));
      if (!its.length) return;
      if (g[1]) items.push({ head: g[1] });
      its.forEach(v => items.push({ label: v.label, on: !!(v.is && v.is()), run: () => { v.go(); VN.schedule(); } }));
    });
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
        const b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-sm vn-p-new'; b.textContent = '+ Product';
        b.addEventListener('click', primaryRun);
        act.insertBefore(b, act.firstChild);
      }
      primaryLabel($(':scope > .vn-p-new', act));
      // Build 761: the title's "…" opens the grouped menu (moreItems), the
      // same one the phone header's "…" opens.
      if (!act.__vnMore) {
        act.__vnMore = true;
        act.addEventListener('click', ev => {
          const d = ev.target.closest && ev.target.closest('.vn-dots');
          if (!d || !act.contains(d)) return;
          ev.stopPropagation();
          if ($('.vn-menu')) { closeMenus(); return; }
          VN.menu(d, moreItems());
        }, true);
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
        const b = document.createElement('button'); b.type = 'button'; b.className = 'vn-pri vn-p-mnew'; b.textContent = '+ Product';
        b.addEventListener('click', primaryRun);
        mr.appendChild(b);
      }
      primaryLabel($(':scope > .vn-p-mnew', mr));
      if (!$(':scope > .vn-p-mdots', mr)) {
        const d = document.createElement('button'); d.type = 'button'; d.className = 'vn-dots vn-p-mdots'; d.textContent = '…';
        d.setAttribute('aria-label', 'More'); d.setAttribute('aria-haspopup', 'menu');
        d.addEventListener('click', ev => { ev.stopPropagation(); if ($('.vn-menu')) { $$('.vn-menu').forEach(m => m.remove()); return; } VN.menu(d, moreItems()); });
        mr.appendChild(d);
      }
    }
    paintSub(sc);
    try { paintSeason(); } catch(e){ console.warn('[VN product] season', e); }
    try { if (curPage() === 'dashboard') paintLine(); } catch(e){ console.warn('[VN product] line', e); }
    // Build 1051: the line plan's grid on Line and "carried over from" on a product.
    try { if (VN.linePlan) VN.linePlan.paint(); } catch(e){ console.warn('[VN product] line plan', e); }
    try { if (curPage() === 'styles') paintStyles(); } catch(e){ console.warn('[VN product] styles', e); }
    try { if (curPage() === 'samples') paintSamples(); } catch(e){ console.warn('[VN product] samples', e); }
    try { if (curPage() === 'dashboard' || curPage() === 'styles') paintFirst(curPage()); } catch(e){ console.warn('[VN product] first', e); }
    try { if (curPage() === 'production') paintProduction(); } catch(e){ console.warn('[VN product] production', e); }
    // Build 771: Timeline and Inventory as lists (production.js).
    try { if (curPage() === 'timeline' && VN.production && VN.production.timeline) VN.production.timeline(); } catch(e){ console.warn('[VN product] timeline', e); }
    try { if (curPage() === 'inventory' && VN.production && VN.production.inventory) VN.production.inventory(); } catch(e){ console.warn('[VN product] inventory', e); }
    // Build 772: Stock as one row per product (production.js).
    try { if (curPage() === 'articles' && VN.production && VN.production.stock) VN.production.stock(); } catch(e){ console.warn('[VN product] stock', e); }
    try { syncPanel(); } catch(e){ console.warn('[VN product] panel', e); }
    // Build 760: the Tech packs page wears the same checklist card as the
    // panel's Tech pack tab (techpack.js); its own "Next" is the one primary
    // there, so "+ Style" steps back on that page (Styles still has it).
    try { if (VN.techpack && VN.techpack.page) VN.techpack.page(curPage() === 'techpack'); } catch(e){ console.warn('[VN product] techpack page', e); }
    const tpPage = curPage() === 'techpack';
    if (H.classList.contains('vn-p-tppage') !== tpPage) H.classList.toggle('vn-p-tppage', tpPage);
  }

  /* One primary per view: "+ Style" on Line and Styles, "+ Run" on
     Production (the same rsPickStyle as the page's "+ Produce"). */
  /* Build 759: on Production, "Plan production" while styles to make have
     no run (the page's own Plan production button, ppOpen). */
  const planPri = () => { try { return curPage() === 'production' && VN.production ? VN.production.primary() : null; } catch(e){ return null; } };
  /* Build 1051: on Line, a season planned in drops adds slots first. */
  const slotPri = () => { try { return curPage() === 'dashboard' && !!VN.linePlan && !!lineSel() && VN.linePlan.planning(lineSel().value); } catch(e){ return false; } };
  function primaryRun(){ const pp = planPri(); if (pp) pp.run(); else if (onProd()) startProd(); else if (slotPri()) VN.linePlan.newSlot(lineSel().value); else newStyle(); }
  function primaryLabel(b){
    if (!b) return;
    // Build 799: on Production the one button is "Start N runs" while products
    // wait for a run; otherwise there is none ("Run for another product" is in "…").
    const pp = planPri();
    const t = pp ? pp.label : onProd() ? '+ Run' : slotPri() ? '+ Slot' : '+ Product';
    if (b.textContent !== t) b.textContent = t;
    const hide = onProd() && !pp;
    if (b.hidden !== hide) b.hidden = hide;
  }

  /* ── the season, chosen once, in the title ─────────────────────────────
     Line, Styles and Production each have a classic season control: the
     range plan's select (RP_SEASON, not stored), the Styles season filter
     and Plan production's select (PO_DEMAND_SEASON, not stored). The pill
     shows the one for the view; picking a season sets each control the way
     a tap on it would (value + change), so each classic handler runs. */
  const lineSel = () => $('#dash-rangeplan .rp-head select');
  const stSel = () => document.getElementById('styles-season-f');
  const ppSel = () => $('#production-content select[onchange^="PO_DEMAND_SEASON"]');   // Plan production's season (not stored)
  const seasonView = () => { const p = curPage(); return p === 'dashboard' ? 'line' : p === 'styles' ? 'styles' : p === 'production' ? 'prod' : p === 'timeline' ? 'tl' : ''; };
  const viewSel = v => v === 'line' ? lineSel() : v === 'styles' ? stSel() : v === 'prod' ? ppSel() : null;
  /* Build 771: Timeline's season is its own pill row (filterGantt, not
     stored); the title's pill lists those pills and taps the one picked. */
  const tlPills = () => $$('#gantt-filters .pill');
  const tlAll = b => /^all seasons$/i.test((b.textContent || '').trim());
  function seasonNow(){
    if (seasonView() === 'tl') { const a = tlPills().find(b => b.classList.contains('active')); return a && !tlAll(a) ? a.textContent.trim() : ''; }
    // Build 912: Production opens on every season (VN.ppAll, memory only).
    if (seasonView() === 'prod' && VN.ppAll !== false) return '';
    const sel = viewSel(seasonView()); return sel ? sel.value : '';
  }
  function useSelect(sel, v){
    if (!sel || sel.value === v || ![...sel.options].some(o => o.value === v)) return false;
    sel.value = v;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }
  function pickSeason(v){
    if (v) { useSelect(lineSel(), v); useSelect(ppSel(), v); }
    useSelect(stSel(), v);
    VN.schedule(); setTimeout(VN.schedule, 150);
  }
  function seasonItems(){
    const v = seasonView(), now = seasonNow();
    if (v === 'tl') return [{ head: 'Season' }].concat(tlPills().map(b => ({ label: tlAll(b) ? 'All seasons' : b.textContent.trim(), on: b.classList.contains('active'),
      run: () => { b.click(); VN.schedule(); setTimeout(VN.schedule, 150); } })));
    const sel = viewSel(v);
    const opts = sel ? [...sel.options].map(o => ({ v: o.value, l: o.value ? o.textContent.trim() : 'All seasons' })) : [];
    if (v === 'prod') {
      // Build 912: Production's own "All seasons" (the classic select has none).
      const rp = () => { VN.schedule(); setTimeout(() => { try { VN.production.repaint(); } catch(e){} VN.schedule(); }, 60); };
      return [{ head: 'Season' }, { label: 'All seasons', on: VN.ppAll !== false, run: () => { VN.ppAll = true; rp(); } }]
        .concat(opts.map(o => ({ label: o.l, on: VN.ppAll === false && o.v === now, run: () => { VN.ppAll = false; useSelect(ppSel(), o.v); rp(); } })));
    }
    const out = [{ head: 'Season' }].concat(opts.map(o => ({ label: o.l, on: o.v === now, run: () => pickSeason(o.v) })));
    // Build 1051: a season with no products yet starts here.
    if (v === 'line' && VN.linePlan) out.push('-', { label: 'Plan a new season', run: () => VN.linePlan.planSheet(null) });
    return out;
  }
  function openSeasonMenu(b){
    if ($('.vn-menu')) { $$('.vn-menu').forEach(m => m.remove()); return; }
    VN.menu(b, seasonItems());
    // The frame's menu hangs from its anchor's right edge; this one sits under a
    // title on the left, so it hangs from the left edge.
    const m = $('.vn-menu'), r = b.getBoundingClientRect();
    if (m) { m.style.right = 'auto'; m.style.left = Math.max(8, Math.min(r.left, window.innerWidth - m.offsetWidth - 8)) + 'px'; }
  }
  function paintSeason(){
    const v = seasonView();
    const show = v === 'tl' ? tlPills().length > 1 : !!viewSel(v);
    [[$('.main > .topbar'), '.vn-title'], [$('.mob-header .mob-header-left'), '.mob-page-title']].forEach(pair => {
      const host = pair[0]; if (!host) return;
      let b = $(':scope > .vn-pl-season', host);
      if (!show) { if (b) b.remove(); return; }
      if (!b) {
        b = document.createElement('button'); b.type = 'button'; b.className = 'vn-pl-season'; b.setAttribute('aria-haspopup', 'menu');
        b.addEventListener('click', ev => { ev.stopPropagation(); openSeasonMenu(b); });
      }
      const anchor = $(':scope > ' + pair[1], host);
      if (anchor) { if (anchor.nextElementSibling !== b) anchor.insertAdjacentElement('afterend', b); }
      else if (b.parentNode !== host) host.appendChild(b);
      // Build 820: "All seasons" is cut off on a phone; "All" fits.
      const t = seasonNow() || (pair[1] === '.mob-page-title' ? 'All' : 'All seasons');
      if (b.__t !== t) { b.__t = t; b.innerHTML = '<span>' + esc(t) + '</span><i aria-hidden="true"></i>'; b.setAttribute('aria-label', 'Season: ' + t + '. Change season'); }
    });
  }

  /* ── Line: the season's plan, read top to bottom ────────────────────────
     One row of three figures (each opens what it counts), what needs you,
     the line by category, what changed, the palette. Read-only: the figures
     come from the range plan's own reader (rpActuals) and the plan saved for
     the season; every tap runs the classic link's handler. The classic range
     plan and recent table stay in the page, hidden. */
  const fmtK = n => '$' + (Math.abs(n) >= 1000 ? Math.round(n / 1000) + 'k' : Math.round(n));
  const pct = (a, t) => t > 0 ? Math.max(0, Math.min(100, Math.round(a / t * 100))) : 0;
  function lineData(){
    const sel = lineSel(); const season = sel ? sel.value : '';
    if (!season || typeof window.rpActuals !== 'function') return null;
    const a = window.rpActuals(season);
    const plan = ((ST().rangePlan || {})[season]) || null;
    // Build 881: rough when most of the season's costed products have no cost sheet yet.
    let rough = false;
    try { const ss = (ST().styles || []).filter(x => x && x.season === season && x.status !== 'archived' && Number(x.retail) > 0);
      const costed = ss.filter(x => { try { return landedCost(x) > 0; } catch(e){ return false; } });
      rough = costed.length > 0 && costed.filter(roughCost).length * 2 > costed.length; } catch(e){}
    return { season, a, plan, p: plan || {}, rough };
  }
  function lineSumHtml(d){
    const a = d.a, p = d.p;
    const mAct = a.avgMargin, mTgt = p.targetMargin || 0;
    const mTone = mAct == null ? '' : mTgt ? (mAct >= mTgt ? 'good' : mAct < mTgt - 5 ? 'bad' : 'warn') : '';
    // Build 1051: slots planned but not made yet, and the second part of the bar.
    let slots = 0; try { slots = VN.linePlan ? VN.linePlan.openSlots(d.season).length : 0; } catch(e){}
    const left = p.total ? Math.max(0, p.total - a.styles - slots) : 0;
    const fig = (go, k, val, sub, bar, tone) => '<button type="button" class="vn-pl-fig" data-go="' + go + '"><span class="vn-pl-k">' + esc(k) + '</span>'
      + '<b class="' + (tone || '') + '">' + val + '</b><span class="vn-pl-s">' + sub + '</span>'
      + (bar != null ? '<span class="vn-pl-bar' + (tone === 'good' ? ' good' : '') + '"><span style="width:' + bar + '%"></span></span>' : '') + '</button>';
    let h = '<div class="vn-pl-figs" role="group" aria-label="' + esc(d.season) + ' at a glance">'
      + (slots ? '<button type="button" class="vn-pl-fig" data-go="styles"><span class="vn-pl-k">Products</span><b>' + a.styles + (p.total ? ' <small class="vn-pl-of">of ' + esc(p.total) + '</small>' : '') + '</b>'
          + '<span class="vn-pl-s">' + slots + (slots === 1 ? ' slot' : ' slots') + (left ? ' · ' + left + ' to plan' : '') + '</span>'
          + (p.total ? '<span class="vn-pl-bar vn-pl-bar2"><span style="width:' + pct(a.styles, p.total) + '%"></span><span class="vn-pl-bar-slot" style="width:' + Math.max(0, Math.min(100 - pct(a.styles, p.total), pct(slots, p.total))) + '%"></span></span>' : '') + '</button>'
        : fig('styles', 'Products', String(a.styles), p.total ? 'of ' + esc(p.total) + ' planned' : 'no target', p.total ? pct(a.styles, p.total) : null, p.total && a.styles >= p.total ? 'good' : ''))
      + fig('margin', 'Margin, landed', mAct == null ? '—' : Math.round(mAct) + '%' + (d.rough ? ' est.' : ''), d.rough ? 'rough costs only' : mTgt ? esc(mTgt) + '% target' : 'no target', d.rough ? null : mTgt && mAct != null ? pct(mAct, mTgt) : null, d.rough ? 'est' : mTone)
      + (a.booked == null ? '' : fig('sellin', 'Sell-in', fmtK(a.booked), p.sellIn ? 'of ' + fmtK(p.sellIn) + ' goal' : 'no goal', p.sellIn ? pct(a.booked, p.sellIn) : null, p.sellIn && a.booked >= p.sellIn ? 'good' : ''))
      + '</div>';
    if (!d.plan || !(d.plan.total || d.plan.targetMargin || d.plan.sellIn)) h += '<button type="button" class="vn-pl-note" data-go="targets"><span>No targets for ' + esc(d.season) + ' yet. Set the products per category, the margin and the sell-in goal to track the line against them.</span><em>Set targets</em></button>';
    return h;
  }
  function lineRestHtml(d){
    const a = d.a, p = d.p, season = d.season;
    const cats = [...new Set([...Object.keys(p.cats || {}).filter(k => p.cats[k] > 0), ...Object.keys(a.cats || {})])];
    let h = '';
    // Build 777: where the line is, by stage. Each count opens Products on
    // that stage for this season (the classic dashOpenSeasonStyles).
    const inSeason = (ST().styles || []).filter(s => s && s.status !== 'archived' && String(s.season || '').trim() === season);
    const byStage = STAGES.concat(['sale']).map(k => ({ k, n: inSeason.filter(s => s.status === k).length })).filter(x => x.n);
    if (byStage.length) h += '<div class="vn-pl-h">By stage</div><div class="vn-pl-stages" role="group" aria-label="Products by stage">'
      + byStage.map(x => '<button type="button" data-go="stage:' + esc(x.k) + '"' + (x.k === 'sms' ? ' title="SMS: salesman samples"' : '') + '><b>' + x.n + '</b><span>' + esc(STAGE_L[x.k] || x.k) + '</span></button>').join('') + '</div>';
    let gridOn = false; try { gridOn = !!(VN.linePlan && VN.linePlan.planning(season)); } catch(e){}
    if (cats.length && !gridOn) {
      const overs = [];
      h += '<div class="vn-pl-h">By category</div><div class="vn-list vn-pl-cats">' + cats.map(c => {
        const t = (p.cats || {})[c] || 0, n = a.cats[c] || 0;
        if (t && n > t) overs.push((n - t) + ' over in ' + c);
        const tone = t && n > t ? 'warn' : t && n >= t ? 'good' : '';
        return '<div class="vn-row vn-pl-cat"><span>' + esc(c) + '</span><span class="vn-rt ' + tone + '">' + n + (t ? ' of ' + t : '') + (t && n > t ? ', ' + (n - t) + ' over' : '') + '</span>'
          + (t ? '<span class="vn-pl-bar' + (tone === 'good' ? ' good' : tone === 'warn' ? ' warn' : '') + '"><span style="width:' + pct(n, t) + '%"></span></span>' : '') + '</div>';
      }).join('') + (overs.length ? '<button type="button" class="vn-row vn-pl-over" data-go="styles"><span>' + esc(overs.join(' · ')) + '. Pick what to cut</span><i>›</i></button>' : '') + '</div>';
    }
    // Recently changed: the same five the classic table lists.
    const changedAt = s => Date.parse(s.updatedAt || '') || Date.parse(s.createdAt || '') || (parseInt(String(s.id || '').replace(/\D/g, ''), 10) || 0);
    const pool = (ST().styles || []).filter(s => s && s.status !== 'archived' && String(s.season || '').trim() === season);
    const recent = pool.slice().sort((x, y) => changedAt(y) - changedAt(x)).slice(0, 5);
    h += '<div class="vn-pl-h"><span>Recently changed</span><button type="button" class="vn-pl-link" data-go="styles">See all</button></div>';
    h += recent.length ? '<div class="vn-list vn-pl-recent">' + recent.map(s => {
      let when = ''; try { when = s.updatedAt ? veniaDate(s.updatedAt) : ''; } catch(e){}
      const ph = s.photoUrl ? '<img src="' + esc(s.photoUrl) + '" alt="" loading="lazy">' : '<span class="vn-pl-ph"></span>';
      return '<button type="button" class="vn-row" data-id="' + esc(s.id) + '">' + ph + '<span class="vn-pl-nm"><b>' + esc(s.name || 'Untitled') + '</b><small>' + esc([s.category, STAGE_L[s.status] || s.status].filter(Boolean).join(' · ')) + '</small></span><span class="vn-rt">' + esc(when) + '</span></button>';
    }).join('') + '</div>' : '<div class="vn-pl-empty">No products in ' + esc(season) + ' yet.</div>';
    // Palette: every colourway across the season's styles.
    const seen = {}, sw = [];
    pool.forEach(s => (s.colorways || []).forEach(cw => {
      if (!cw || !cw.name) return;
      const k = (cw.hex || '') + '|' + String(cw.name).toLowerCase();
      if (seen[k]) { seen[k].n++; return; }
      seen[k] = { hex: cw.hex || '#ccc', name: cw.name, n: 1 }; sw.push(seen[k]);
    }));
    if (sw.length) h += '<div class="vn-pl-h">Palette</div><div class="vn-pl-pal">' + sw.map(x => '<span title="' + esc(x.name) + (x.n > 1 ? ' × ' + x.n : '') + '"><i style="background:' + esc(x.hex) + '"></i>' + esc(x.name) + '</span>').join('') + '</div>';
    return h;
  }
  function lineGo(g){
    if (g === 'styles') call('dashOpenSeasonStyles');
    else if (/^stage:/.test(g)) call('dashOpenSeasonStyles', g.slice(6));
    else if (g === 'margin') goPage('costs');
    else if (g === 'sellin') { call('cpGoto', 'sl'); setTimeout(() => call('agNavSl', 'quotes'), 150); }
    else if (g === 'targets') { const ls = lineSel(); if (VN.linePlan && ls && ls.value) VN.linePlan.planSheet(ls.value); else { const b = rpBtn(/^rpOpenModal/); if (b) b.click(); } }
    VN.schedule();
  }
  function lineHost(cls, place){
    const pg = document.getElementById('page-dashboard'); if (!pg) return null;
    let el = $(':scope > .' + cls, pg);
    if (!el) {
      el = document.createElement('div'); el.className = cls;
      el.addEventListener('click', ev => {
        const t = ev.target.closest('[data-go], [data-id]'); if (!t || !el.contains(t)) return;
        if (t.dataset.id) call('openDp', t.dataset.id); else lineGo(t.dataset.go);
      });
    }
    const qa = document.getElementById('dash-quick-actions');
    if (place === 'top') { if (qa && qa.previousElementSibling !== el) pg.insertBefore(el, qa); else if (!qa && pg.firstElementChild !== el) pg.insertBefore(el, pg.firstChild); }
    else if (pg.lastElementChild !== el) pg.appendChild(el);
    return el;
  }
  function paintLine(){
    const d = lineData();
    const top = lineHost('vn-pl-top', 'top'), rest = lineHost('vn-pl-rest', 'end');
    if (!top || !rest) return;
    const h1 = d ? lineSumHtml(d) : '', h2 = d ? lineRestHtml(d) : '';
    if (top.__h !== h1) { top.__h = h1; top.innerHTML = h1; }
    if (rest.__h !== h2) { rest.__h = h2; rest.innerHTML = h2; }
    const pg = document.getElementById('page-dashboard');
    if (pg && pg.classList.contains('vn-pl-on') !== !!d) pg.classList.toggle('vn-pl-on', !!d);
    attentionWords();
  }
  /* Build 777: "Needs attention" in plain words. The rows are the classic
     list (renderDashboard), each still runs its own onclick. */
  const ATTN = [
    [/^(\d+) styles? missing COGS$/, n => n === 1 ? '1 product has no cost to make yet' : n + ' products have no cost to make yet'],
    [/^(\d+) styles? missing BOM$/, n => n === 1 ? '1 product has no materials list' : n + ' products have no materials list'],
    [/^(\d+) styles? past drop date$/, n => n === 1 ? '1 product is past its drop date' : n + ' products are past their drop date'],
    [/^(\d+) styles? missing label content/, n => n === 1 ? '1 product needs fibre content or origin for its care label' : n + ' products need fibre content or origin for the care label']
  ];
  function attentionWords(){
    $$('#dash-quick-actions > div:not(.qa-nav) > div > div:nth-child(2)').forEach(el => {
      if (el.children.length) return;
      const t = (el.textContent || '').trim();
      // Build 850: the two "missing" rows open the products one at a time.
      const kind = /missing BOM$|no materials list$/.test(el.title || t) ? 'bom' : /missing label content|fibre content or origin/.test(el.title || t) ? 'label' : '';
      const row = kind && el.closest('[onclick]');
      if (row && !row.__vn850) {
        row.__vn850 = kind;
        row.addEventListener('click', ev => { if (!H.classList.contains('vn-on')) return; ev.stopImmediatePropagation(); ev.preventDefault(); walkSheet(row.__vn850); }, true);
      }
      for (const [re, fn] of ATTN) { const m = re.exec(t); if (m) { setTxt(el, fn(+m[1])); if (el.title !== t) el.title = t; return; } }
    });
  }

  /* ── Build 850: missing details, one product at a time ──────────────────
     Keeter, Dec 11: "Don't mass change this. If should be done one by one".
     So nothing here writes. A list of the products missing a materials list
     (or fibre and origin for the care label) opens each product's own page
     on the right tab; a bar on that page says how many are left and Next
     opens the next one. Whatever you type is saved by the page itself. */
  /* Build 1053: the lists follow Line's season, like the counts that open them. */
  const walkSea = x => { let s = ''; try { s = typeof window.rpCurrentSeason === 'function' ? window.rpCurrentSeason() : ''; } catch(e){} return !s || String(x.season || '').trim() === s; };
  const WALK = {
    bom: { title: 'No materials list', short: 'Materials list', tab: 'materials',
      sub: 'Each opens on its Materials tab. Add its list, then Next.',
      list: () => (ST().styles || []).filter(x => x && x.status !== 'archived' && x.status !== 'concept' && !hasBom(x) && walkSea(x)) },
    label: { title: 'Fibre or origin missing', short: 'Care label', tab: 'techpack',
      sub: 'Each opens on its Tech Pack. Add fibre content and origin, then Next.',
      list: () => (ST().styles || []).filter(x => x && walkSea(x) && ['production', 'active', 'sale'].includes(x.status)
        && (!x.fiberContent || !(typeof window.styleCooOwn === 'function' ? window.styleCooOwn(x) : (x.coo || x.origin)))) }
  };
  let walk = null;
  const walkName = x => String(x.name || 'Untitled') + (x.styleId ? ' ' + x.styleId : '');
  function walkSheet(kind){
    const k = WALK[kind]; if (!k) return;
    const list = k.list();
    const el = document.createElement('div'); el.className = 'vn-walk-list';
    el.innerHTML = '<p class="vn-walk-sub">' + esc(list.length ? k.sub : 'Nothing left to fill in.') + '</p><div class="vn-list">'
      + list.map(x => '<button type="button" class="vn-row" data-id="' + esc(x.id) + '"><span class="vn-pp-sn"><b>' + esc(x.name || 'Untitled') + '</b><small>'
        + esc([x.styleId, x.season, STAGE_L[x.status] || x.status].filter(Boolean).join(' · ')) + '</small></span><i aria-hidden="true">›</i></button>').join('') + '</div>';
    el.addEventListener('click', ev => { const r = ev.target.closest('[data-id]'); if (r) { VN.closeSheet(); walkOpen(kind, r.dataset.id); } });
    VN.sheet(list.length + ' · ' + k.title, el);
  }
  function walkOpen(kind, id){
    walk = { kind, moving: true };
    call('openDp', id);
    setTimeout(() => { if (walk) walk.moving = false; }, 400);
  }
  function walkNext(){
    if (!walk) return;
    const k = WALK[walk.kind], list = k.list(), cur = dp.sid || ST().currentStyleId;
    const ids = list.map(x => x.id), i = ids.indexOf(cur);
    const next = list.filter(x => x.id !== cur)[i >= 0 ? i : 0] || list.find(x => x.id !== cur);
    if (!next) { walkBar(); return; }
    walkOpen(walk.kind, next.id);
  }
  function walkEnd(){ walk = null; const b = $('#dpanel > .vn-walk'); if (b) b.remove(); }
  function walkBar(){
    const p = P(); if (!p) return;
    let bar = $(':scope > .vn-walk', p);
    if (!walk || !p.classList.contains('open')) { if (bar) bar.remove(); return; }
    const k = WALK[walk.kind], list = k.list(), cur = dp.sid || ST().currentStyleId;
    const still = list.some(x => x.id === cur), left = list.filter(x => x.id !== cur).length;
    // Opening Materials starts the list from the product's own fabric (the
    // page does that itself); it isn't done until a line has an amount.
    const rows = walk.kind === 'bom' ? (((ST().bom || {})[cur]) || []) : null;
    const noQty = rows && rows.length && !rows.some(r => +(r && r.qty) > 0);
    const txt = still ? (left ? left + ' more after this one' : 'The last one')
      : noQty ? 'Add how much of each it takes' + (left ? ' · ' + left + ' left' : '')
      : (left ? 'This one is done · ' + left + ' left' : 'All done');
    const key = walk.kind + '|' + txt + '|' + left;
    if (!bar) { bar = document.createElement('div'); bar.className = 'vn-walk'; }
    // Under the tab bar (ensureTabs keeps the tabs right after the head).
    const after = $(':scope > .vn-dptabs', p) || $(':scope > .dpanel-head', p);
    if (after && after.nextElementSibling !== bar) after.insertAdjacentElement('afterend', bar);
    if (bar.dataset.key === key) return;
    bar.dataset.key = key;
    bar.innerHTML = '<span><b>' + esc(k.short) + '</b><small>' + esc(txt) + '</small></span>'
      + '<button type="button" class="vn-walk-done">Done</button>'
      + (left ? '<button type="button" class="vn-walk-next">Next ›</button>' : '');
    $('.vn-walk-done', bar).addEventListener('click', walkEnd);
    const n = $('.vn-walk-next', bar); if (n) n.addEventListener('click', walkNext);
  }

  /* ── No products yet (Build 761) ─────────────────────────────────────────
     Line and Products show one card in place of an empty table: "Add your
     first product", which is the title's "+ Product" (openStyleModal). The
     classic page stays in the DOM, hidden by a class while the card shows;
     Products keeps "Import a list" (the page's own Import line list). */
  const noProducts = () => !(ST().styles || []).some(x => x);
  function firstHtml(withImport){
    return '<div class="vn-first"><div class="vn-first-h">Add your first product</div>'
      + '<div class="vn-first-s">Everything you sell lives here: what it costs, what it is made of and how it is made.</div>'
      + '<div class="vn-first-a"><button type="button" class="vn-pri" data-first="add">+ Add a product</button>'
      + (withImport ? '<button type="button" class="vn-first-link" data-first="import">Import a list</button>' : '') + '</div>'
      // Build 777: what happens after the first product, in order.
      + '<ol class="vn-first-steps"><li><b>Add a product</b><span>A name, season and category to start.</span></li>'
      + '<li><b>Give it a price and a materials list</b><span>The margin works itself out from what it costs.</span></li>'
      + '<li><b>Make its tech pack</b><span>Everything a maker needs, ready to send.</span></li></ol></div>';
  }
  function paintFirst(p){
    const pg = document.getElementById(p === 'dashboard' ? 'page-dashboard' : 'page-styles'); if (!pg) return;
    const none = noProducts();
    let el = $(':scope > .vn-first-wrap', pg);
    if (!none) { if (el) el.remove(); if (pg.classList.contains('vn-p-none')) pg.classList.remove('vn-p-none'); return; }
    const imp = p === 'styles' ? $('button[onclick^="llOpenImport"]', pg) : null;
    if (!el) {
      el = document.createElement('div'); el.className = 'vn-first-wrap';
      el.addEventListener('click', ev => {
        const b = ev.target.closest('[data-first]'); if (!b) return;
        if (b.dataset.first === 'add') newStyle();
        else { const i = $('button[onclick^="llOpenImport"]', pg); if (i) i.click(); }
      });
    }
    if (pg.firstElementChild !== el) pg.insertBefore(el, pg.firstChild);
    const h = firstHtml(!!imp);
    if (el.__h !== h) { el.__h = h; el.innerHTML = h; }
    if (!pg.classList.contains('vn-p-none')) pg.classList.add('vn-p-none');
  }

  /* ── Styles: fewer columns, one place for view options ─────────────────
     The table keeps every column; the next design shows the ones a line
     review reads (photo, name, code, category, fabric, colourways, season,
     stage, wholesale, retail) unless the founder has chosen otherwise in
     Columns (their choice is the classic per-column setting and still wins).
     The options sheet toggles each column with the classic stColToggle. */
  const NEXT_OFF = ['flag', 'gender', 'sizes', 'baseSize', 'origin', 'cogs', 'wsMarginTarget', 'marginTarget', 'priority'];
  let colsDone = false;
  function nextColumns(){
    if (colsDone) return;
    let cols = null; try { cols = STYLE_COLS; } catch(e){ return; }
    if (!Array.isArray(cols)) return;
    colsDone = true;
    cols.forEach(c => { if (NEXT_OFF.indexOf(c.key) >= 0 && !c.lock) c.def = false; });
    if (curPage() === 'styles') call('renderStyles');
  }
  /* Build 777: Products in plain words: "Samples" for the SMS stage (as the
     Sales catalogue says it; SMS stays as the hint), "On sale", a search
     that says what it finds, the check's line without "line sheet". The
     classic pills and table are redrawn by renderStyles; this runs again. */
  function stylesWords(){
    const pg = document.getElementById('page-styles'); if (!pg) return;
    $$('#styles-filters .pill', pg).forEach(b => {
      const oc = b.getAttribute('onclick') || '';
      if (/'sms'/.test(oc)) { setNodeText(b, /^\s*Sms\b/i, 'Samples', true); if (b.title !== SMS_HINT) b.title = SMS_HINT; }
      else if (/'sale'/.test(oc)) setNodeText(b, /^\s*Sale\b/, 'On sale', true);
    });
    samplesBadges(pg);
    const q = document.getElementById('styles-search');
    const ph = 'Search products';
    if (q && q.placeholder !== ph) q.placeholder = ph;
    const ck = $('#styles-check > div > div:first-child > span:nth-child(2)', pg);
    if (ck && !ck.children.length) {
      const m = /^(\d+) styles? to fix before they reach a line sheet$/.exec((ck.textContent || '').trim());
      if (m) setTxt(ck, +m[1] === 1 ? '1 product to fix before it goes in the wholesale catalogue' : m[1] + ' products to fix before they go in the wholesale catalogue');
    }
    // Build 820: the season's target is the same on every row, so each row
    // says its margin and its colour says how it compares (target in the hint).
    $$('.mob-style-card .mob-margin').forEach(el => { if (el.children.length) return; const m = /^(\d+)% margin(?: \/ (\d+)%|, (\d+)% target)?(?: est\.)?$/.exec((el.textContent || '').trim()); if (m) {
      const card = el.closest('.mob-style-card'), id = card && (/openDp\('([^']+)'/.exec(card.getAttribute('onclick') || '') || [])[1];
      const st = id && (ST().styles || []).find(x => x && x.id === id), est = !!(st && roughCost(st));
      // Build 1022: a cost sheet missing a price or the making cost has no margin yet.
      const gp = st ? costGaps(st) : [];
      if (gp.length) { setTxt(el, 'Margin not ready'); if (!el.classList.contains('vn-est')) el.classList.add('vn-est'); const gt = gapLine(gp); if (el.title !== gt) el.title = gt; return; }
      setTxt(el, m[1] + '% margin' + (est ? ' est.' : '')); if (el.classList.contains('vn-est') !== est) el.classList.toggle('vn-est', est);
      const tg = m[2] || m[3]; const ti = est ? 'From a rough cost, not a cost sheet' : tg ? 'Target ' + tg + '%' : ''; if (el.title !== ti) el.title = ti; } });
    $$('#styles-head th', pg).forEach(th => { setNodeText(th, /^\s*Style ID(?=\s*(↕|$))/, 'Code', true); setNodeText(th, /^\s*Style(?=\s*(↕|$))/, 'Product', true); });
  }
  /* Build 971: one Stage pill in place of nine stage chips. The classic pills
     stay in the page, hidden; a pick from the menu clicks one, so the classic
     filter does the work and keeps its counts. */
  function stagePills(f){ return $$('.filt-scroll > .pill', f); }
  function stagePill(f){
    const pills = stagePills(f); if (!pills.length) return;
    let b = $(':scope > .vn-st-stage', f);
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.className = 'vn-st-stage';
      b.addEventListener('click', ev => {
        ev.stopPropagation();
        if ($('.vn-menu')) { $$('.vn-menu').forEach(m => m.remove()); return; }
        VN.menu(b, [{ head: 'Stage' }].concat(stagePills(f).map(p => {
          const n = $('span', p), lbl = (p.firstChild && p.firstChild.nodeType === 3 ? p.firstChild.textContent : p.textContent).trim();
          return { label: (/^all$/i.test(lbl) ? 'All stages' : lbl) + (n && n.textContent.trim() ? '  ' + n.textContent.trim() : ''), on: p.classList.contains('active'),
            run: () => { p.click(); VN.schedule(); setTimeout(VN.schedule, 120); } };
        })));
        const m = $('.vn-menu'), r = b.getBoundingClientRect();
        if (m) { m.style.right = 'auto'; m.style.left = Math.max(8, Math.min(r.left, window.innerWidth - m.offsetWidth - 8)) + 'px'; }
      });
      f.appendChild(b);
    }
    const on = pills.find(p => p.classList.contains('active')) || pills[0];
    const lbl = (on.firstChild && on.firstChild.nodeType === 3 ? on.firstChild.textContent : on.textContent).trim();
    const t = /^all$/i.test(lbl) ? 'All stages' : lbl;
    if (b.__t !== t) { b.__t = t; b.textContent = t; b.classList.toggle('on', !/^all$/i.test(lbl)); b.setAttribute('aria-label', 'Stage: ' + t); }
  }
  /* Build 971: a list row says its margin only when it comes from a cost
     sheet; a rough cost gives every product the same figure, said once in Line. */
  function rowMargins(){
    $$('.mob-style-card .mob-margin.vn-est').forEach(el => { if (!el.classList.contains('vn-hide')) el.classList.add('vn-hide'); });
    $$('.mob-style-card .mob-margin:not(.vn-est)').forEach(el => { if (el.classList.contains('vn-hide')) el.classList.remove('vn-hide'); });
  }
  /* Build 990: Sample rounds. The round tabs become one "Round" pill (the
     page's tabs are the only tabs), the count grid that said the same goes,
     and each product is a row. The classic pills stay hidden and do the work. */
  function paintSamples(){
    const f = document.getElementById('samples-filters'); if (!f) return;
    const pills = $$(':scope > .pill', f); if (!pills.length) return;
    let b = $(':scope > .vn-smp-pill', f);
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.className = 'vn-smp-pill';
      b.addEventListener('click', ev => {
        ev.stopPropagation();
        if ($('.vn-menu')) { $$('.vn-menu').forEach(m => m.remove()); return; }
        const counts = {}; (ST().styles || []).forEach(x => { if (x && x.status !== 'archived' && x.sample) counts[x.sample] = (counts[x.sample] || 0) + 1; });
        VN.menu(b, [{ head: 'Round' }].concat($$(':scope > .pill', f).map(p => {
          const lbl = (p.textContent || '').trim(), all = /^all$/i.test(lbl);
          return { label: (all ? 'All rounds' : lbl) + (all ? '' : '  ' + (counts[lbl] || 0)), on: p.classList.contains('active'),
            run: () => { p.click(); VN.schedule(); setTimeout(VN.schedule, 120); } };
        })));
        const m = $('.vn-menu'), r = b.getBoundingClientRect();
        if (m) { m.style.right = 'auto'; m.style.left = Math.max(8, Math.min(r.left, window.innerWidth - m.offsetWidth - 8)) + 'px'; }
      });
      f.insertBefore(b, f.firstChild);
    }
    const on = pills.find(p => p.classList.contains('active')) || pills[0];
    const lbl = (on.textContent || '').trim(), t = /^all$/i.test(lbl) ? 'All rounds' : lbl;
    if (b.__t !== t) { b.__t = t; b.textContent = t; b.classList.toggle('on', !/^all$/i.test(lbl)); }
  }
  function paintStyles(){
    nextColumns();
    stylesWords();
    rowMargins();
    const f = document.getElementById('styles-filters'); if (!f) return;
    stagePill(f);
    let b = $(':scope > .vn-st-opt', f);
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.className = 'vn-st-opt';
      b.addEventListener('click', openOptions);
      f.appendChild(b);
    }
    const n = optionsOn();
    const t = 'View' + (n ? ' · ' + n : '');
    if (b.__t !== t) { b.__t = t; b.textContent = t; b.setAttribute('aria-label', n ? 'View options, ' + n + ' on' : 'View options'); }
  }
  function optionsOn(){
    let n = 0;
    const g = document.getElementById('styles-gender-f'); if (g && g.value) n++;
    const x = document.getElementById('styles-fx'); if (x && x.value && x.value !== 'USD') n++;
    if (ST().flagFilter) n++;
    return n;
  }
  function chips(sel, allLabel){
    if (!sel) return '';
    return '<div class="vn-st-chips" data-sel="' + esc(sel.id) + '">' + [...sel.options].map(o => '<button type="button" data-v="' + esc(o.value) + '" class="' + (o.value === sel.value ? 'on' : '') + '">'
      + esc(o.value ? o.textContent.trim() : allLabel) + '</button>').join('') + '</div>';
  }
  function optionsHtml(){
    const g = document.getElementById('styles-gender-f'), x = document.getElementById('styles-fx');
    const arch = document.getElementById('btn-archive-season');
    const archOn = arch && arch.style.display !== 'none';
    let h = '<div class="vn-sec">Gender</div>' + chips(g, 'All');
    if (x && x.options.length > 1) h += '<div class="vn-sec">Show prices in</div>' + chips(x, 'USD') + '<div class="vn-st-note">Display only: every price stays stored in USD.</div>';
    h += '<div class="vn-sec">Show</div><div class="vn-list"><label class="vn-row vn-st-tog"><span>Flagged products only</span><input type="checkbox" data-act="flag"' + (ST().flagFilter ? ' checked' : '') + '></label></div>';
    let cols = null; try { cols = STYLE_COLS; } catch(e){}
    if (Array.isArray(cols) && !VN.isPhone()) {
      h += '<div class="vn-sec">Columns</div><div class="vn-list vn-st-cols">' + cols.filter(c => !c.lock).map(c => {
        let on = true; try { on = stColOn(c); } catch(e){}
        const lbl = c.key === 'flag' ? 'Flag' : c.key === 'photo' ? 'Photo' : c.label;
        return '<label class="vn-row vn-st-tog"><span>' + esc(lbl) + '</span><input type="checkbox" data-col="' + esc(c.key) + '"' + (on ? ' checked' : '') + '></label>';
      }).join('') + '</div><button type="button" class="vn-st-link" data-act="cols-reset">Reset columns and widths</button>';
    }
    if (archOn) h += '<div class="vn-list vn-st-danger"><button type="button" class="vn-row" data-act="archive">' + esc((arch.textContent || 'Archive season').replace(/^[^A-Za-z]+/, '')) + '</button></div>';
    return h;
  }
  function openOptions(){
    const body = VN.sheet('View', optionsHtml());
    const redraw = () => { const b = $('.vn-sheet-body'); if (b) b.innerHTML = optionsHtml(); paintStyles(); };
    body.addEventListener('click', ev => {
      const c = ev.target.closest('.vn-st-chips button');
      if (c) { useSelect(document.getElementById(c.parentNode.dataset.sel), c.dataset.v); setTimeout(redraw, 60); return; }
      const a = ev.target.closest('[data-act]');
      if (!a || a.tagName === 'INPUT') return;
      if (a.dataset.act === 'cols-reset') { call('stColReset'); setTimeout(redraw, 60); }
      else if (a.dataset.act === 'archive') { VN.closeSheet(); const b = document.getElementById('btn-archive-season'); if (b) b.click(); }
    });
    body.addEventListener('change', ev => {
      const i = ev.target; if (!i || i.tagName !== 'INPUT') return;
      if (i.dataset.col) call('stColToggle', i.dataset.col, i.checked);   // = the Columns menu's checkbox
      else if (i.dataset.act === 'flag') { const b = document.getElementById('btn-flag-filter'); if (b) b.click(); }
      setTimeout(redraw, 60);
    });
  }

  /* ── Production: one count, one "+ Run" ─────────────────────────────────
     The four figure tiles step aside; one line under the list's heading says
     how many are open, the units on order and what is owed, read from those
     tiles. The section's "+ Produce" and "+ New PO" are the title's "+ Run"
     and the "…" menu's "New purchase order". */
  function paintProduction(){
    const root = document.getElementById('production-content'); if (!root) return;
    // Build 761: no purchase orders yet reads as one plain sentence; the
    // classic capitals line stays in the page, hidden.
    const emp = $(':scope > .empty', root);
    let pe = $(':scope > .vn-pp-none', root);
    if (emp) {
      if (!emp.classList.contains('vn-p-off')) emp.classList.add('vn-p-off');
      if (!pe) { pe = document.createElement('div'); pe.className = 'vn-pp-none'; pe.textContent = 'No production yet. Start one from an order or a product.'; }
      if (emp.nextElementSibling !== pe) emp.insertAdjacentElement('afterend', pe);
    } else if (pe) pe.remove();
    // Build 759: the season's plan in three steps (production.js).
    try { if (VN.production) VN.production.paint(root); } catch(e){ console.warn('[VN product] plan', e); }
    const vals = $$('.stats-row .stat-card', root).map(c => ({ l: ((($('.stat-label', c) || {}).textContent) || '').trim().toLowerCase(), v: ((($('.stat-val', c) || {}).textContent) || '').trim() }));
    const get = re => (vals.find(x => re.test(x.l)) || {}).v || '';
    const head = $$('.sec-head', root).find(h => /purchase orders/i.test(((($('.sec-title', h) || {}).textContent) || '')));
    if (!head) return;
    if (!head.classList.contains('vn-pp-head')) head.classList.add('vn-pp-head');
    const open = get(/^open pos/), units = get(/^units on order/), owed = get(/^owed/);
    const parts = [];
    if (open) parts.push(open + ' open');
    if (units && units !== '0') parts.push(units + ' units on order');
    if (owed && !/^\$?0(\.0+)?$/.test(owed)) parts.push(owed + ' owed to factories');
    const t = parts.join(' · ');
    let c = head.nextElementSibling && head.nextElementSibling.classList.contains('vn-pp-count') ? head.nextElementSibling : null;
    if (!t) { if (c) c.remove(); return; }
    if (!c) { c = document.createElement('div'); c.className = 'vn-pp-count'; head.insertAdjacentElement('afterend', c); }
    if (c.textContent !== t) c.textContent = t;
  }

  /* Production's own strip: Runs and POs · Timeline · Stock. */
  function paintSub(sc){
    if (!sc) return;
    const seg = $(':scope > .vn-seg', sc);
    let sub = $(':scope > .vn-psub', sc);
    const p = curPage();
    if (PROD_PAGES.indexOf(p) < 0 || !seg) { if (sub) sub.remove(); return; }
    const items = [
      { k: 'runs', label: 'Plan', on: p === 'production', go: () => { goPage('production'); setTimeout(() => { const c = $('#content'); if (c) c.scrollTop = 0; window.scrollTo(0, 0); }, 60); } },
      { k: 'timeline', label: 'Calendar', on: p === 'timeline', go: () => goPage('timeline') },
      // Build 799: Stock is the stock levels (Inventory) where that's on; the
      // SKU list is in "…". Without Inventory, Stock is the SKU list as before.
      { k: 'stock', label: 'Stock', on: p === 'inventory' || p === 'articles', go: () => goPage(invOn() ? 'inventory' : 'articles') }
    ];
    const sig = items.map(i => i.k + (i.on ? '*' : '')).join(',');
    if (!sub) { sub = document.createElement('div'); sub.className = 'vn-psub'; sub.setAttribute('role', 'tablist'); }
    if (sub.previousElementSibling !== seg) seg.insertAdjacentElement('afterend', sub);
    if (sub.__sig === sig) return;
    sub.__sig = sig;
    sub.innerHTML = items.map((i, n) => '<button type="button" role="tab" data-i="' + n + '" aria-selected="' + i.on + '" class="' + (i.on ? 'on' : '') + '">' + esc(i.label) + '</button>').join('');
    $$('button', sub).forEach(b => b.addEventListener('click', () => { items[+b.dataset.i].go(); sub.__sig = ''; VN.schedule(); setTimeout(VN.schedule, 200); }));
  }

  /* ── THE STYLE PANEL AS THE CONTAINER ─────────────────────────────────── */
  const TABS = [['overview', 'Overview'], ['techpack', 'Tech Pack'], ['materials', 'Materials'], ['fit', 'Fit'], ['cost', 'Cost']];
  const STAGES = ['concept', 'design', 'sms', 'development', 'production', 'active'];
  const STAGE_L = { concept: 'Concept', design: 'Design', sms: 'Samples', development: 'Development', production: 'Production', active: 'Active', sale: 'On sale', archived: 'Archived' };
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
      else if (/^costing/.test(t)) k = 'none';   // Build 1023: the Cost tab's own card says it
      else if (/^sample rounds/.test(t)) k = 'none';   // Build 972: the Fit tab's own list shows them
      else if (/^bom\b/.test(t) || /^pom\b/.test(t)) k = 'none'; // the full sheets are the tabs
      else if (/^colorways/.test(t)) k = 'materials';
      if (/^dev checklist/.test(t)) ch.dataset.vnCl = '1';
      // Build 801 (design rules): the checklist opens as one sheet from its
      // row, notes and factory messages as another, and the classic
      // Colorways / Tech Pack / Produce buttons live in "…" and the tabs.
      if (/^(dev checklist|checklist)\b/.test(t)) k = 'none';
      if (/^notes\b|^notes(none|\d|all)|^factory (thread|messages)/.test(t)) { k = 'none'; ch.dataset.vnNotes = '1'; }
      if (!t && $('button[onclick^="rsStart"]', ch) && $('button[onclick^="openColorwayModal"]', ch)) k = 'none';
      if (/^(style specs|details|production)$/.test(t) && trimRows(ch, /^(style specs|details)$/.test(t))) k = 'none';
      if (/^production$/.test(t) && k !== 'none' && foldProduction(ch)) k = 'none';
      ch.dataset.vnIn = k;
    });
    filesList(b);
    relabelPanel();
    if (notesOpen) relendNotes();
  }
  /* Build 973: a product's files, 3D (CLO) and its Dr4ft patterns, are two
     rows of one list, not two sections each with its own button. */
  function filesList(b){
    const kids = [...b.children];
    const d3 = kids.find(ch => $(':scope > .clo-style-assets', ch));
    const pat = kids.find(ch => /^patterns/i.test(((($('.dp-sec-title', ch) || {}).textContent) || '').trim()));
    [d3, pat].forEach(ch => { if (ch) ch.classList.remove('vn-files-a', 'vn-files-b', 'vn-files-1'); });
    if (d3 && pat) {
      if (d3.nextElementSibling !== pat) b.insertBefore(d3, pat);
      d3.classList.add('vn-files-a'); pat.classList.add('vn-files-b');
    } else if (d3 || pat) (d3 || pat).classList.add('vn-files-1');
    if (pat) { const t = $('.dp-sec-title', pat); if (t && /\(Dr4ft\)/.test(t.textContent)) t.innerHTML = 'Patterns <small>Dr4ft</small>'; }
    if (d3) d3Summary($(':scope > .clo-style-assets', d3));
  }
  /* Build 1009: the 3D row says what it holds before it opens: how many
     versions came from CLO for this product and when the newest did. It
     reads venia_clo_revisions (the same rows the 3D list shows). */
  const d3Cache = Object.create(null);
  function d3Summary(det){
    if (!det) return;
    const sum = $(':scope > summary', det); if (!sum) return;
    let sm = $('.vn-3d-sum', sum);
    if (!sm) { sum.innerHTML = '<span class="vn-3d-t">3D</span><small class="vn-3d-sum"></small>'; sm = $('.vn-3d-sum', sum); }
    const sid = det.dataset.style, c = window.__sbClient, put = t => { if (sm.textContent !== t) sm.textContent = t; };
    const hit = d3Cache[sid];
    if (hit) put(hit.t);
    if (!c || !sid || (hit && Date.now() - hit.at < 60000) || det.__vnBusy) return;
    det.__vnBusy = true;
    Promise.resolve(c.from('venia_clo_revisions').select('created_at').eq('workspace_id', window.VENIA_TENANT || 'main').eq('style_id', sid)
      .order('created_at', { ascending: false }).limit(200)).then(r => {
      det.__vnBusy = false;
      if (!r || r.error) return;
      const rows = r.data || [];
      const when = rows.length ? new Date(rows[0].created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
      const t = rows.length ? rows.length + (rows.length === 1 ? ' version' : ' versions') + ' \u00b7 newest ' + when : 'None yet';
      d3Cache[sid] = { t, at: Date.now() };
      put(t);
    }, () => { det.__vnBusy = false; });
  }
  /* Build 1008: a product's 3D frame grows to what it shows (the frame says
     its height), and opening a version brings it into view. */
  window.addEventListener('message', ev => {
    const d = ev.data;
    if (ev.origin !== location.origin || !d || d.cloFrame !== true) return;
    const f = $$('iframe[data-clo-frame]').find(x => x.contentWindow === ev.source); if (!f || !f.closest('.clo-style-assets')) return;
    if (typeof d.height === 'number' && isFinite(d.height)) f.style.height = Math.max(96, Math.min(Math.round(d.height), 6000)) + 'px';
    if (d.reveal) { try { f.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch(e){ f.scrollIntoView(); } }
  });
  /* Build 801: rows with nothing in them stay out of the way until filled
     (Edit, in "…", fills them); Fabric and Fabrications read as one row.
     Returns true when the section is left with no row at all. */
  function trimRows(sec, details){
    const rows = $$('.dp-row', sec);
    const key = r => ((($('.dp-key', r) || {}).textContent) || '').trim();
    rows.forEach(r => { const v = $('.dp-val', r); if (v && v.children.length === 1 && v.firstElementChild.classList.contains('dp-empty') && !(v.textContent || '').replace(/—/g, '').trim()) r.classList.add('vn-dp-empty'); });
    if (details) {
      const fabs = rows.find(r => key(r) === 'Fabrications'), fab = rows.find(r => key(r) === 'Fabric');
      if (fabs) {
        fabs.classList.add('vn-dp-empty');
        const b = $('button', fabs), m = b && /^(\d+) of (\d+)/.exec((b.textContent || '').trim());
        const val = fab && $('.dp-val', fab);
        if (m && val && !$('.vn-dp-fabs', val)) {
          const x = document.createElement('button'); x.type = 'button'; x.className = 'vn-dp-fabs'; x.textContent = m[1] + ' of ' + m[2] + ' fabrics';
          x.title = 'The same silhouette in other fabrics';
          x.addEventListener('click', ev => { ev.stopPropagation(); b.click(); });
          val.appendChild(x);
        }
      }
    }
    if (details) tidyDetails(sec, rows, key);
    return !rows.some(r => !r.classList.contains('vn-dp-empty'));
  }
  /* Build 820 (design rules): Details says each thing once, in plain case,
     and every row opens the one edit sheet. The code is already under the
     name; "Not flagged" says nothing. Rows with their own pencil keep it. */
  const KEY_W = { 'Style ID': 'Code', 'Base Size': 'Base size', 'Sample Round': 'Sample round', 'Lead Time': 'Lead time', 'Country of Origin': 'Country of origin',
                  'Fabric State': 'Fabric state', 'Retail Price': 'Retail price', 'Wholesale Price': 'Wholesale price', 'Drop Date': 'Drop date', 'Target Cost': 'Target cost' };
  function tidyDetails(sec, rows, key){
    rows.forEach(r => {
      const k = key(r), v = $('.dp-val', r);
      // Build 950: the code lives here now, not under the name.
      if (k === 'Flag' && v && /not flagged/i.test(v.textContent || '')) r.classList.add('vn-dp-empty');
      const kel = $('.dp-key', r); if (kel && KEY_W[k] && !kel.children.length) setTxt(kel, KEY_W[k]);
      wireRowEdit(r);
    });
  }
  function wireRowEdit(r){
    if (r.__vnEdit) return; r.__vnEdit = true;
    const v = $('.dp-val', r) || r;
    if ($('[onclick], button, svg', v)) return;   // it has its own way to change it
    r.classList.add('vn-dp-tap');
    r.setAttribute('role', 'button'); r.tabIndex = 0;
    const go = ev => { if (ev.target.closest && ev.target.closest('a, button, input, select, [onclick]')) return; call('dpEdit'); };
    r.addEventListener('click', go);
    r.addEventListener('keydown', ev => { if (ev.key === 'Enter') go(ev); });
  }
  /* Build 820: a Production section with only "Fabric state" in it reads as
     one more row of Details. Returns true when the section has nothing left. */
  function foldProduction(sec){
    const det = $$('#dp-body > *').find(c => /^(style specs|details)$/i.test(((($('.dp-sec-title', c) || {}).textContent) || '').trim()));
    if (!det) return false;
    const rows = $$('.dp-row', sec).filter(r => !r.classList.contains('vn-dp-empty'));
    if (!rows.length || rows.length > 2) return false;
    const last = $$('.dp-row', det).pop(); if (!last) return false;
    let at = last;
    rows.forEach(r => { at.insertAdjacentElement('afterend', r); at = r; const kel = $('.dp-key', r); const k = (((kel || {}).textContent) || '').trim(); if (kel && KEY_W[k] && !kel.children.length) setTxt(kel, KEY_W[k]); wireRowEdit(r); });
    return true;
  }
  /* Build 777: plain words in the panel (display only; the classic panel is
     redrawn on every open, so this runs on each sync and changes nothing the
     second time). */
  const setTxt = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };
  /* The last text node of an element (a button with an icon, a pill with its
     count): only that text changes, the icon or count stays. */
  function setNodeText(el, re, to, first){
    if (!el) return;
    const nodes = [...el.childNodes].filter(n => n.nodeType === 3 && n.nodeValue.trim());
    const n = first ? nodes[0] : nodes[nodes.length - 1];
    if (!n) return;
    const v = n.nodeValue.replace(re, to);
    if (v !== n.nodeValue) n.nodeValue = v;
  }
  const SMS_HINT = 'SMS: salesman samples';
  function samplesBadges(root){
    if (!root) return;
    $$('.badge.b-sms', root).forEach(el => { if (el.children.length) return; setTxt(el, 'Samples'); if (el.title !== SMS_HINT) el.title = SMS_HINT; });
  }
  const SEC_T = { 'Style Specs': 'Details', 'Dev Checklist': 'Checklist', 'Factory Thread': 'Factory messages', 'Costing': 'Price and cost' };
  function relabelPanel(){
    const p = P(); if (!p) return;
    samplesBadges(p);
    setNodeText($('#dp-advance-btn', p), /Advance\s*$/, 'Move on');
    setNodeText($('#dp-back-btn', p), /Back\s*$/, 'Move back');
    const adv = $('#dp-advance-btn', p); if (adv && adv.title !== 'Move this product to the next stage') adv.title = 'Move this product to the next stage';
    const bk = $('#dp-back-btn', p); if (bk && bk.title !== 'Move this product back one stage') bk.title = 'Move this product back one stage';
    setNodeText($('#dp-meta .dp-hero-add', p), /^[^A-Za-z]*Add style photo\s*$/, '+ Add a photo');
    // Build 973: the brief reads as a plain line, not a quote in italics.
    setNodeText($('#dp-meta .dp-meta-desc', p), /^\s*"([\s\S]*)"\s*$/, '$1');
    setNodeText($('#dp-meta .dp-meta-desc', p), /^\s*＋ description\s*$/, '+ Add a description');
    $$('#dp-body > * > .dp-sec-title', p).forEach(t => {
      const el = t.children.length ? t.firstElementChild : t;
      const w = SEC_T[(el.textContent || '').trim()]; if (w) setTxt(el, w);
    });
    const cl = $('#dp-body > [data-vn-cl]', p);
    if (cl) $$('div', cl).forEach(d => { if (d.children.length || !/complete · [A-Z]+ stage$/.test(d.textContent || '')) return;
      setTxt(d, d.textContent.replace(/complete · ([A-Z]+) stage$/, (m, k) => 'done, ' + (STAGE_L[k.toLowerCase()] || k).toLowerCase() + ' stage')); });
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
    try { walkBar(); } catch(e){}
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
    // Build 764: the tab opens on the working checklist (not a preview left
    // open earlier, nor the board).
    try { if (typeof TP_MODE !== 'undefined' && TP_MODE !== 'work') call('setTpMode', 'work'); } catch(e){}
    call('renderTechPack', s.id);
    // Build 759: the checklist card (techpack.js) when it is loaded.
    if (VN.techpack) VN.techpack.paint(head, pane, s); else paintTpTools(head);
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
    const el = lend('bom', top);
    selectFor('bom-style-select', s.id);
    call('bomSelectStyle', s.id);
    watchBom(el);
  }
  /* Build 952: Materials in one action. The five classic buttons (Sync
     materials, Pattern, + Fabric / Trim, + Label / Tag, + Wash / Dye) become
     one "+ Add" and a "…" (the syncs); each item clicks the classic button.
     A missing-details prompt from Sourcing folds to one line until tapped.
     The classic page redraws #bom-content often, so this re-runs on redraw. */
  let bomMo = null, bomAskOpen = {};
  function watchBom(el){
    if (!el) return;
    if (!bomMo) bomMo = new MutationObserver(() => { try { tidyBom(el); } catch(e){ console.warn('[VN product] bom', e); } });
    bomMo.disconnect(); bomMo.observe(el, { childList: true });
    tidyBom(el);
  }
  function tidyBom(el){
    if (!el || !el.closest('#dpanel')) return;
    const acts = $('.bom-head .bom-acts', el);
    if (acts && !$('.vn-bom-add', acts)) {
      const btn = sel => $('button[onclick^="' + sel + '"]', acts);
      const add = document.createElement('button'); add.type = 'button'; add.className = 'vn-bom-add'; add.textContent = '+ Add';
      const more = document.createElement('button'); more.type = 'button'; more.className = 'vn-bom-more'; more.setAttribute('aria-label', 'More'); more.textContent = '…';
      add.addEventListener('click', ev => { ev.stopPropagation(); VN.menu(add, [
        { label: 'Fabric or trim', run: () => { const b = btn('addBomLine'); if (b) b.click(); } },
        { label: 'Label or tag', run: () => { const b = btn('addLabelBomLine'); if (b) b.click(); } },
        { label: 'Wash or dye', run: () => { const b = btn('addCustomBomLine'); if (b) b.click(); } }
      ]); });
      more.addEventListener('click', ev => { ev.stopPropagation(); VN.menu(more, [
        { label: 'Sync from the product and Sourcing', run: () => { const b = btn('bomSyncAll'); if (b) b.click(); } },
        { label: 'Read fabric use from the pattern', run: () => { const b = btn('syncPatternToBOM'); if (b) b.click(); } }
      ]); });
      acts.appendChild(add); acts.appendChild(more);
    }
    // The ask from Sourcing: one line, open on a tap.
    const ask = $$(':scope > div', el).find(d => $('button[onclick^="bomAskSave"]', d));
    if (ask && !ask.__vn952) {
      ask.__vn952 = true; ask.classList.add('vn-bom-ask');
      const names = $$('strong', ask).map(x => (x.textContent || '').trim()).filter(Boolean);
      const key = names.join('|');
      const line = document.createElement('button'); line.type = 'button'; line.className = 'vn-bom-askline';
      line.innerHTML = '<span>' + esc(names.length === 1 ? names[0] + ' is missing details in Sourcing' : names.length + ' fabrics are missing details in Sourcing') + '</span><b>' + (bomAskOpen[key] ? 'Hide' : 'Add them') + '</b>';
      if (!bomAskOpen[key]) ask.classList.add('vn-closed');
      line.addEventListener('click', () => { bomAskOpen[key] = !bomAskOpen[key]; ask.classList.toggle('vn-closed', !bomAskOpen[key]); $('b', line).textContent = bomAskOpen[key] ? 'Hide' : 'Add them'; });
      ask.insertBefore(line, ask.firstChild);
    }
    try { bomFixList(el); bomRowsPlain(el); bomTotalLine(el); } catch(e){ console.warn('[VN product] bom 1003', e); }
  }
  /* Build 1003: what needs a look on a product's materials is one rounded
     list above the lines, one row each with one action: the fabric the
     product names that isn't listed, fabrics missing details in Sourcing,
     the Self / Fuse check and a cut cut from the Self fabric. Each action
     clicks the classic button it stands for; nothing is stored here. */
  const bomSid = () => dp.sid || ST().currentStyleId;
  function bomFixList(el){
    const sid = bomSid(), items = (ST().bom || {})[sid] || [];
    const rows = [];
    const miss = $$(':scope > div', el).find(d => $('button[onclick^="bomAddFromStyle"]', d));
    if (miss) {
      miss.classList.add('vn-bom-gone');
      const names = $$('strong', miss).map(x => (x.textContent || '').trim()).filter(Boolean);
      rows.push({ k: 'miss', t: (names.join(' and ') || 'The main fabric') + (names.length > 1 ? ' aren\u2019t' : ' isn\u2019t') + ' on this list yet', a: 'Add', run: () => { const b = $('button[onclick^="bomAddFromStyle"]', miss); if (b) b.click(); } });
    }
    const ask = $('.vn-bom-ask', el);
    if (ask) {
      const line = $('.vn-bom-askline', ask), txt = line ? (($('span', line) || {}).textContent || '') : '';
      ask.classList.add('vn-bom-ask-in');
      rows.push({ k: 'ask', t: txt || 'Fabrics are missing details in Sourcing', a: ask.classList.contains('vn-closed') ? 'Add details' : 'Hide', run: () => { if (line) line.click(); bomFixList(el); } });
    }
    $$('[id^="bom-row-"]', el).forEach(r => {
      const idx = +r.id.replace('bom-row-', ''), it = items[idx] || {};
      const fuse = $$(':scope > div', r).find(d => $('button[onclick^="bomFuseToSelf"]', d));
      if (fuse) {
        fuse.classList.add('vn-bom-gone');
        rows.push({ k: 'fuse', t: (it.matName || 'This fabric') + ' is the only main fabric, cut Self / Fuse', a: 'Choose', run: () => {
          const b = VN.sheet('Self / Fuse', '<p class="vn-bom-why">Only ' + esc(it.matName || 'this line') + ' is cut, as Self / Fuse, so the tech pack says to block-fuse the whole garment. If only some pieces are fused, move it to Self.</p>'
            + '<div class="vn-bom-pick"><button type="button" class="vn-pri" data-b="bomFuseToSelf">Move to Self</button><button type="button" class="vn-q" data-b="bomFuseOk">It\u2019s all fused</button></div>');
          if (b) b.addEventListener('click', ev => { const x = ev.target.closest('[data-b]'); if (!x) return; const c = $('button[onclick^="' + x.dataset.b + '"]', fuse); VN.closeSheet(); if (c) c.click(); });
        } });
      }
      const clash = $$(':scope > div', r).find(d => $('select[onchange^="bomCutSwap"]', d));
      if (clash) {
        if (!clash.__vn1003) { clash.__vn1003 = true; clash.classList.add('vn-bom-gone'); }
        rows.push({ k: 'clash', t: (bomCutOfSafe(it) || 'A cut') + ' is cut from ' + (it.matName || 'the Self fabric') + ', like the Self', a: clash.classList.contains('vn-bom-gone') ? 'Check' : 'Hide', run: () => { clash.classList.toggle('vn-bom-gone'); bomFixList(el); } });
      }
    });
    let box = $(':scope > .vn-bom-fix', el);
    if (!rows.length) { if (box) box.remove(); return; }
    if (!box) {
      box = document.createElement('div'); box.className = 'vn-bom-fix';
      box.addEventListener('click', ev => { const b = ev.target.closest('[data-i]'); if (!b || !box.__rows) return; const r = box.__rows[+b.dataset.i]; if (r) r.run(); });
    }
    box.__rows = rows;
    box.innerHTML = '<div class="vn-bom-fix-h">To fix</div>' + rows.map((r, i) => '<div class="vn-bom-fix-r"><span>' + esc(r.t) + '</span><button type="button" data-i="' + i + '">' + esc(r.a) + '</button></div>').join('');
    const head = $(':scope > .bom-head', el);
    const after = head || el.firstChild;
    if (after && after.nextElementSibling !== box) after.insertAdjacentElement('afterend', box);
    if (ask && box.nextElementSibling !== ask) box.insertAdjacentElement('afterend', ask);
  }
  function bomCutOfSafe(it){ try { return window.bomCutOf(it); } catch(e){ return it.cut || ''; } }
  /* Build 1004: on a phone each material reads as two lines: its name, then
     what it is, how much, who supplies it and any note (from Dr4ft,
     nominated, the factory buys it); its line cost at the right. Tapping the
     row still opens the classic edit under it. */
  function bomRowsPlain(el){
    const sid = bomSid(), items = (ST().bom || {})[sid] || [];
    const money = n => '$' + (Math.round((+n || 0) * 100) / 100).toFixed(2);
    $$('[id^="bom-row-"]', el).forEach(r => {
      const idx = +r.id.replace('bom-row-', ''), it = items[idx]; if (!it) return;
      const view = $('.bom-row-view', r); if (!view) return;
      let sum = $(':scope > .vn-bom-sum', view);
      if (!sum) { sum = document.createElement('div'); sum.className = 'vn-bom-sum'; view.appendChild(sum); view.classList.add('vn-bom-has-sum'); }
      const type = it.lineType || it.matType || '';
      const cut = bomCutOfSafe(it) || it.placement || '';
      const q = +it.qty || 0, unit = it.unit || '';
      const waste = parseFloat(it.waste) > 0 ? ' +' + parseFloat(it.waste) + '%' : '';
      let mat = null; try { mat = it.matId ? window.bomMatFor(it.matId) : null; } catch(e){}
      let src = null; try { src = window.matSourcing(mat); } catch(e){}
      const d4 = it._fromDr4ft && Math.abs(q - (+it._fromDr4ft.qty || 0)) < 0.005;
      const bits = [];
      if (type) bits.push(type);
      if (cut && cut !== '\u2014' && cut.toLowerCase() !== String(type).toLowerCase()) bits.push(cut);
      bits.push(q > 0 ? (+q.toFixed(2)) + (unit ? ' ' + unit : '') + waste + ((+it.costPerUnit || 0) > 0 ? ' at ' + money(it.costPerUnit) : '') : '');
      if (it.supplier) bits.push(it.supplier);
      const notes = [];
      if (d4) notes.push('from Dr4ft'); else if (it._fromPattern) notes.push('from the pattern card');
      if (src) notes.push(String(src.label || '').toLowerCase() === 'factory managed' ? 'the factory buys it' : String(src.label || '').toLowerCase());
      let ext = 0; try { ext = window.bomExt(it); } catch(e){ ext = q * (+it.costPerUnit || 0); }
      const noPrice = !(+it.costPerUnit > 0);
      const html = '<span class="n">' + esc(it.matName || 'Unnamed') + '</span>'
        + '<span class="c">' + (noPrice ? '\u2014' : money(ext)) + '</span>'
        + '<span class="s">' + bits.filter(Boolean).map(esc).join(' \u00b7 ') + (q > 0 ? '' : '<em>Set how much</em>') + (noPrice ? '<em>' + (q > 0 ? ' \u00b7 ' : '') + 'No price yet</em>' : '') + (notes.length ? '<i>' + esc(notes.join(', ')) + '</i>' : '') + '</span>';
      if (sum.__h !== html) { sum.innerHTML = html; sum.__h = html; }
    });
  }
  /* Build 1005: the total is one line, and the head says what the list holds. */
  function bomTotalLine(el){
    const sid = bomSid(), s = styleById(sid) || {}, items = (ST().bom || {})[sid] || [];
    let total = 0, factory = 0;
    items.forEach(it => { let x = 0; try { x = window.bomExt(it); } catch(e){} total += x; try { if (it.matId && window.matIsVendorManaged(window.bomMatFor(it.matId))) factory += x; } catch(e){} });
    const money = n => '$' + (Math.round(n * 100) % 100 ? (Math.round(n * 100) / 100).toFixed(2) : Math.round(n).toLocaleString('en-US'));
    const acts = $('.bom-head .bom-acts', el);
    if (acts) {
      let lab = $('.vn-bom-count', acts.parentNode);
      if (!lab) { lab = document.createElement('div'); lab.className = 'vn-bom-count'; acts.parentNode.insertBefore(lab, acts); }
      const t = items.length ? items.length + (items.length === 1 ? ' material' : ' materials') + ' \u00b7 ' + money(total) : 'No materials yet';
      // Build 1024: the same head as Fit and Cost, a title and one line under it.
      if (lab.dataset.t !== t) { lab.dataset.t = t; lab.innerHTML = '<b class="vn-tc-t">Materials</b><small class="vn-tc-s">' + esc(t) + '</small>'; }
    }
    const old = $(':scope > .bom-total-row', el);
    let line = $(':scope > .vn-bom-tot', el);
    if (!old) { if (line) line.remove(); return; }
    old.classList.add('vn-bom-gone');
    if (!line) {
      line = document.createElement('button'); line.type = 'button'; line.className = 'vn-bom-tot';
      line.addEventListener('click', () => call('csOpenFor', bomSid()));
    }
    const cogs = +s.cogs || 0, ours = total - factory, pct = cogs ? Math.round(ours / cogs * 100) : 0;
    const say = cogs ? (ours > cogs ? 'More than the ' + money(cogs) + ' cost' : pct + '% of the ' + money(cogs) + ' cost') : 'No cost set yet';
    line.innerHTML = '<span><b>Materials ' + money(total) + '</b><small class="' + (cogs && ours > cogs ? 'bad' : '') + '">' + esc(say) + (factory > 0 ? ', ' + esc(money(factory)) + ' of it bought by the factory' : '') + '</small></span><span class="go">Cost sheet \u203a</span>';
    if (old.nextElementSibling !== line) old.insertAdjacentElement('afterend', line);
  }
  /* Fit: sample rounds and fit notes (the panel's own section, above) and the
     measurement sheet the panel's "POM" button opens (dpViewPom). */
  function showPom(s, pane, head){
    if (head && !$('.vn-fit-x', head)) head.innerHTML = '<div class="vn-fit-x"></div>';
    fitExtras(s);
    lend('pom', pane);
    selectFor('pom-style-select', s.id);
    pomAuto[s.id] = false;   // Build 998: opening the sheet again may land on the fillable table again
    wrapPom();
    call('pomSelectStyle', s.id);
  }

  /* ── Build 998: the measurement sheet, made plain ─────────────────────────
     A designer typed M, lost the size header as the rows scrolled, read the
     grey base column as locked, found no units and no grade button. This only
     changes how the classic sheets look and calls the classic pomGrade; it
     stores nothing and moves no data. Two tables get it: Fit › Measurements
     (#pom-content, Graded and Development specs) and the spec sheet's
     Measurements (#techpack-content .tppt).
     - the size header stays in view while the rows scroll (the table scrolls
       inside its own box, so the header can stick to it);
     - the unit is in the header. The app reads and stores every measurement
       as inches (measParse); there is no cm setting yet, so it says inches;
     - the base column is the white, outlined one with a "Base" tag; the other
       sizes say "Graded" and stay editable;
     - one "Grade the other sizes" button above the table runs pomGrade (its
       own questions and toasts), and the old one under the table steps aside;
     - a style whose base column is still empty opens on the table you can
       type in (Graded specs) once, instead of the read-only Development specs. */
  const POM_UNIT = 'inches';
  const pomAuto = Object.create(null);
  const mVal = v => {
    if (v === undefined || v === null || v === '') return false;
    try { return !isNaN(window.measParse(v)); } catch(e){ return !isNaN(parseFloat(v)); }
  };
  /* What the base column holds and how many other sizes still need grading. */
  function pomProgress(s){
    if (!s) return null;
    let bi = null; try { bi = window.pomBaseInfo(s); } catch(e){}
    if (!bi || !bi.sizes) return null;
    const pts = (ST().pom || {})[s.id] || [];
    const based = pts.filter(p => p && mVal(p[bi.baseK]));
    const left = bi.sizes.filter(z => z.toLowerCase() !== bi.baseK && based.some(p => !mVal(p[z.toLowerCase()]))).length;
    return { sizes: bi.sizes, baseSz: bi.baseSz, baseK: bi.baseK, points: pts.length, based: based.length, left };
  }
  const nSizes = n => n + (n === 1 ? ' size' : ' sizes');
  function pomSay(bar, sid){
    const t = $('.vn-pom-say', bar); if (!t) return;
    const pr = pomProgress(styleById(sid)); if (!pr) { t.textContent = ''; return; }
    let msg;
    if (!pr.based) msg = 'Type the ' + pr.baseSz + ' measurements in the Base column. The other sizes are graded from them.';
    else msg = (pr.left ? 'Base size done, ' + nSizes(pr.left) + ' to grade.' : 'All sizes graded from ' + pr.baseSz + '.')
      // pomGrade and the factory check skip a point with no base number; say so.
      + (pr.based < pr.points ? ' ' + (pr.points - pr.based) + ' blank ' + (pr.points - pr.based === 1 ? 'point is' : 'points are') + ' left out.' : '');
    if (t.textContent !== msg) t.textContent = msg;
  }
  function pomDecor(root){
    if (!root || !H.classList.contains('vn-on')) return;
    // Build 1007: the ways to start read as plain choices.
    $$('.pom-seed-row > button', root).forEach(b => {
      if (b.__vn1007) return; b.__vn1007 = true;
      const m = /^Start from (.+?) \((\d+)\)$/.exec((b.textContent || '').trim());
      if (m) b.textContent = m[1].split(' / ').map((w, i, a) => (i ? (i === a.length - 1 ? ' and ' : ', ') + w.toLowerCase() : w)).join('') + ' \u00b7 ' + m[2] + ' points';
      else if (/^Add my own points$/.test((b.textContent || '').trim())) b.textContent = 'My own points';
    });
    $$('table.pom-table, table.tppt', root).forEach(t => {
      const tp = t.classList.contains('tppt'), dev = t.classList.contains('pdv');
      // The panel overview's small read-only preview is a .pom-table too: leave it.
      if (!tp && !t.closest('#pom-content')) return;
      const head = t.tHead; if (!head || !head.rows.length) return;
      const w = t.parentElement;
      const hook = $('[onchange],[onclick]', t);
      const m = hook && /\(\s*'([^']+)'/.exec(hook.getAttribute('onchange') || hook.getAttribute('onclick') || '');
      const sid = m ? m[1] : null, s = sid ? styleById(sid) : null;
      if (!t.__vn998) {
        t.__vn998 = true;
        t.classList.add('vn-pomt');
        if (w && w !== root) w.classList.add('vn-pomw');
        const lastRow = head.rows[head.rows.length - 1];
        const th0 = lastRow && lastRow.cells[0];
        if (th0 && !$('.vn-pom-unit', th0)) th0.insertAdjacentHTML('beforeend', '<span class="vn-pom-unit">' + POM_UNIT + '</span>');
        const pr = !dev && s ? pomProgress(s) : null;
        if (pr) {
          const off = tp ? 2 : 1, row = head.rows[0], body = Array.from(t.tBodies[0] ? t.tBodies[0].rows : []);
          pr.sizes.forEach((z, i) => {
            const c = row.cells[off + i];
            if (!c || String(c.textContent || '').trim().toUpperCase().indexOf(z.toUpperCase()) !== 0) return;
            const base = z.toLowerCase() === pr.baseK;
            if (base) { c.classList.add('vn-pom-bh'); const tag = $('.pom-base-tag', c); if (tag) tag.textContent = 'Base'; }
            else { c.classList.add('vn-pom-gh'); c.insertAdjacentHTML('beforeend', '<span class="vn-pom-gtag">Graded</span>'); }
            // Each box says which point and which size it is, so a number can't land in the wrong size unseen.
            body.forEach(r => {
              const cell = r.cells[off + i]; if (!cell) return;
              if (!base) cell.classList.add('vn-pom-g');
              const inp = $('input', cell); if (!inp) return;
              const name = String((r.cells[0] && r.cells[0].textContent) || '').trim() || 'New point';
              const lab = name + ', size ' + z + (base ? ' (base)' : '') + ', ' + POM_UNIT;
              inp.setAttribute('aria-label', lab); inp.title = lab;
            });
          });
          if (fn('pomGrade') && w && w !== root) {
            const bar = document.createElement('div');
            bar.className = 'vn-pom-bar' + (tp ? ' vn-pom-bar-tp' : '');
            bar.innerHTML = '<span class="vn-pom-say"></span><button type="button" class="vn-pri vn-pom-grade">Grade the other sizes</button>';
            $('button', bar).addEventListener('click', () => {
              call('pomGrade', sid);                       // classic: asks before it overwrites, toasts what it did
              if (tp) call('renderTechPack', sid);
              VN.schedule();
            });
            w.parentNode.insertBefore(bar, w);
            t.addEventListener('change', () => setTimeout(() => pomSay(bar, sid), 0));
          }
          // Say it once: the old grade button under the table steps aside (the
          // "Regrade" in the stale-grade banner has no title and stays).
          if (!tp) $$('button[onclick^="pomGrade"][title]', root).forEach(b => b.classList.add('vn-pom-old'));
        }
      }
      if (dev) { const h1 = head.rows[0] && head.rows[0].offsetHeight; if (h1) t.style.setProperty('--vn-pom-h1', h1 + 'px'); }
      const bar = w && w.previousElementSibling;
      if (bar && bar.classList.contains('vn-pom-bar') && sid) pomSay(bar, sid);
    });
  }
  /* Follow every classic redraw of the sheet (view switch, grade, seed, add).
     Build 1007: the classic pomSelectStyle can arrive after this file runs,
     so the wrap is tried again each time Fit opens the sheet. */
  function wrapPom(){
    const f = window.pomSelectStyle;
    if (typeof f !== 'function' || f.__vn998) return;
    const w = function(styleId){
      const r = f.apply(this, arguments);
      try {
        const box = document.getElementById('pom-content');
        const s = styleId ? styleById(styleId) : null;
        const pr = s && H.classList.contains('vn-on') ? pomProgress(s) : null;
        // Points but no base numbers, on the read-only Development specs: open
        // the table you can type in, once per opening.
        if (pr && pr.points && !pr.based && !pomAuto[s.id] && box && $('table.pdv', box) && fn('pomSetView')) {
          pomAuto[s.id] = true;
          window.pomSetView('graded');                   // redraws through this wrapper
          return r;
        }
        if (pr && pr.points) pomAuto[s.id] = true;   // an empty sheet decides nothing yet: seeding it still lands on the table
        pomDecor(box);
      } catch(e){ console.warn('[VN product] pom', e); }
      return r;
    };
    w.__vn998 = true;
    window.pomSelectStyle = w;
  }
  wrapPom();
  VN.pomSheet = { decor: pomDecor, progress: pomProgress };
  /* Build 972: Fit is one list of fittings with one "+ Log a fitting".
     A fitting is a round (Proto, SMS1 …): its results (sampleLog), its fit
     notes (fitNotes) and its photos. Logging one fills the classic forms'
     handlers, dpAddSampleRound and fnAddFor, on the person's tap. Fit photos
     and Measurements are two rows that open in place. */
  const FIT_ROUNDS = () => { let a = null; try { a = SAMPLE_STAGES; } catch(e){} return (Array.isArray(a) ? a : ['Proto','SMS1','SMS2','PP','TOP','Approved']).filter(r => r !== 'Approved'); };
  const FIT_RES = { approved: ['Approved', 'pos'], 'approved-corrections': ['Approved with fixes', 'att'], revise: ['Revise', 'att'], rejected: ['Rejected', 'neg'], pass: ['Approved', 'pos'], fail: ['Rejected', 'neg'] };
  const fitOpen = { ph: false, pom: false };
  function fittings(s){
    const order = FIT_ROUNDS().concat(['Approved']);
    const by = Object.create(null);
    const get = r => by[r] || (by[r] = { round: r, log: [], notes: [], photos: 0 });
    (s.sampleLog || []).forEach(e => { if (e) get(e.round || '').log.push(e); });
    (s.fitNotes || []).forEach(n => { if (n) get(n.round || '').notes.push(n); });
    (s.fitPhotos || []).forEach(f => { if (f && f.round && by[f.round]) by[f.round].photos++; });
    return Object.keys(by).map(k => by[k]).sort((x, y) => {
      const i = order.indexOf(x.round), j = order.indexOf(y.round);
      return (i < 0 ? 99 : i) - (j < 0 ? 99 : j);
    });
  }
  function fitDate(d){ const t = new Date(String(d).slice(0, 10) + 'T12:00:00'); return isNaN(t) ? String(d) : t.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); }
  function fitLast(f){ return f.log.length ? f.log[f.log.length - 1] : null; }
  const SYS_NOTE = /^Set from style editor$/i;   // Build 1036: the edit form's own stamp, not a person's note
  function fitSub(f){
    const last = fitLast(f), open = f.notes.filter(n => n.status !== 'Resolved').length;
    const bits = [];
    const d = (last && last.date) || (f.notes.length ? f.notes[f.notes.length - 1].at : '');
    if (d) bits.push(fitDate(d));
    if (open) bits.push(open + (open === 1 ? ' fit note open' : ' fit notes open'));
    else if (f.notes.length) bits.push(f.notes.length === 1 ? '1 fit note, done' : f.notes.length + ' fit notes, done');
    if (f.photos) bits.push(f.photos + (f.photos === 1 ? ' photo' : ' photos'));
    if (!f.notes.length) bits.push('no fit notes yet');
    if (bits.length === 1 && last && last.note && !SYS_NOTE.test(last.note)) bits.push(last.note);
    return bits.join(' · ');
  }
  /* Build 1036: the last fitting and its open notes on Overview, so a look
     at fit needs no trip to the Fit tab. */
  function fitRowHtml(s){
    let fs = []; try { fs = fittings(s); } catch(e){ fs = []; }
    let t = 'No fittings yet';
    if (fs.length) {
      const f = fs[fs.length - 1], last = fitLast(f), r = last && FIT_RES[String(last.result || '').toLowerCase()];
      const open = fs.reduce((n, x) => n + x.notes.filter(k => k.status !== 'Resolved').length, 0);
      const d = (last && last.date) || (f.notes.length ? f.notes[f.notes.length - 1].at : '');
      t = [f.round || 'Fitting', d ? fitDate(d) : '', r ? r[0] : '', open ? open + (open === 1 ? ' fit note open' : ' fit notes open') : 'no open fit notes'].filter(Boolean).join(' · ');
    }
    return '<button type="button" class="vn-dp-fit" data-go="fit"><span>Fit</span><em>' + esc(t) + '</em><i>›</i></button>';
  }
  function fitExtrasHtml(s){
    const fs = fittings(s), ph = (s.fitPhotos || []).length;
    let pts = 0; try { const pm = (ST().pom || {})[s.id] || s.pom || []; pts = Array.isArray(pm) ? pm.length : (pm && pm.points ? pm.points.length : 0); } catch(e){}
    const chev = '<span class="vn-fit-chev" aria-hidden="true"></span>';
    // Build 1024: the same head as Materials and Cost: a title, one line, one black button.
    const lastD = fs.map(f => { const l = fitLast(f); return (l && l.date) || ''; }).filter(Boolean).sort().pop();
    const fsub = fs.length ? (fs.length === 1 ? '1 fitting' : fs.length + ' fittings') + (lastD ? ' \u00b7 last ' + fitDate(lastD) : '') : 'No fittings yet';
    return '<div class="vn-fit-head vn-tc"><div class="vn-tc-l"><b class="vn-tc-t">Fittings</b><small class="vn-tc-s">' + esc(fsub) + '</small></div><button type="button" class="vn-pri vn-fit-add" data-fit="log">+ Log a fitting</button></div>'
      + (fs.length
        ? '<div class="vn-fit-list">' + fs.map((f, i) => {
            const last = fitLast(f), r = last && FIT_RES[String(last.result || '').toLowerCase()];
            return '<button type="button" class="vn-fit-row" data-fit="open" data-i="' + i + '"><span class="vn-fit-main"><b>' + esc(f.round || 'No round') + '</b>'
              + '<small>' + esc(fitSub(f)) + '</small></span>'
              + (r ? '<span class="vn-fit-res vn-' + r[1] + '">' + esc(r[0]) + '</span>' : (last && f.notes.length ? '<span class="vn-fit-res">No result yet</span>' : ''))
              + chev + '</button>';
          }).join('') + '</div>'
        : '<div class="vn-fit-none">Log one each time a sample is tried on.</div>')
      + '<div class="vn-fit-list vn-fit-more">'
      + '<button type="button" class="vn-fit-row vn-fit-dis" data-fit="ph" aria-expanded="' + fitOpen.ph + '"><span class="vn-fit-main"><b>Fit photos</b><small>' + (ph ? ph + (ph === 1 ? ' photo' : ' photos') : 'Shots from each fitting') + '</small></span>' + chev + '</button>'
      + (fitOpen.ph && typeof window.tpImgGalleryHTML === 'function' ? '<div class="vn-fit-gal">' + window.tpImgGalleryHTML(s, 'fit', { noHead: true }) + '</div>' : '')
      + '<button type="button" class="vn-fit-row vn-fit-dis" data-fit="pom" aria-expanded="' + fitOpen.pom + '"><span class="vn-fit-main"><b>Measurements</b><small>' + (pts ? pts + ' points' : 'Points of measure and grading') + '</small></span>' + chev + '</button>'
      + '</div>';
  }
  function fitSheet(s, f){
    const rows = [];
    f.log.slice().reverse().forEach(e => {
      const r = FIT_RES[String(e.result || '').toLowerCase()];
      rows.push('<div class="vn-row"><span class="vn-fit-main"><b>' + esc(r ? r[0] : 'No result yet') + '</b><small>' + esc([e.date ? fitDate(e.date) : '', SYS_NOTE.test(e.note || '') ? '' : (e.note || '')].filter(Boolean).join(' · ')) + '</small></span></div>');
    });
    f.notes.slice().reverse().forEach(n => {
      const done = n.status === 'Resolved';
      rows.push('<div class="vn-row vn-fit-note' + (done ? ' done' : '') + '">'
        + (n.id ? '<button type="button" class="vn-fit-tick" data-note="' + esc(n.id) + '" aria-pressed="' + done + '" aria-label="' + (done ? 'Open it again' : 'Mark it done') + '"></button>' : '')
        + '<span class="vn-fit-main"><b>' + esc(n.issue || n.note || '') + '</b><small>' + esc([done ? 'Done' : 'Open', n.size ? 'size ' + n.size : '', n.issue && n.note ? 'Pattern: ' + n.note : ''].filter(Boolean).join(' · ')) + '</small></span></div>');
    });
    if (f.photos) rows.push('<div class="vn-row"><span class="vn-fit-main"><b>' + f.photos + (f.photos === 1 ? ' photo' : ' photos') + '</b><small>Under Fit photos</small></span></div>');
    const body = VN.sheet(f.round || 'No round', '<div class="vn-list">' + (rows.join('') || '<div class="vn-row">Nothing logged yet.</div>') + '</div>',
      { action: { label: 'Add to it', run: () => fitLog(s, f.round) } });
    // Build 987: one tap marks a fit note done, the same tap opens it again.
    if (body) body.addEventListener('click', ev => {
      const t = ev.target.closest('[data-note]'); if (!t) return;
      const st = styleById(s.id); const n = st && (st.fitNotes || []).find(x => x && x.id === t.dataset.note); if (!n) return;
      n.status = n.status === 'Resolved' ? 'Open' : 'Resolved';
      call('save');
      const done = n.status === 'Resolved', row = t.closest('.vn-fit-note');
      t.setAttribute('aria-pressed', String(done)); t.setAttribute('aria-label', done ? 'Open it again' : 'Mark it done');
      if (row) { row.classList.toggle('done', done); const sm = $('small', row); if (sm) sm.textContent = sm.textContent.replace(/^(Done|Open)/, done ? 'Done' : 'Open'); }
      const fx = $('#dpanel .vn-fit-x'); if (fx) fx.__sig = '';
      setTimeout(() => { fitExtras(styleById(s.id)); }, 0);
    });
  }
  function fitLog(s, round){
    const rounds = FIT_ROUNDS().concat(['Approved']);
    const cur = round != null && round !== '' ? round : (rounds.indexOf(s.sample) >= 0 ? s.sample : rounds[0]);
    const body = '<div class="vn-fit-form vn-fit-log">'
      + '<label><span>Round</span><select data-f="round">' + rounds.map(r => '<option value="' + esc(r) + '"' + (r === cur ? ' selected' : '') + '>' + esc(r) + '</option>').join('') + '</select></label>'
      + '<label><span>Result</span><select data-f="result"><option value="">Not decided yet</option><option value="approved">Approved</option><option value="revise">Revise</option><option value="rejected">Rejected</option></select></label>'
      // Build 996: one line per issue; each line is filed as its own fit note.
      + '<label class="vn-fit-wide"><span>What is off</span><textarea data-f="issue" rows="3" placeholder="e.g. waist tight&#10;sleeve 2 cm long"></textarea><small class="vn-fit-hint">One issue per line. Each line becomes its own fit note.</small></label>'
      + '<label><span>Size tried</span><input data-f="size" value="' + esc(s.baseSize || '') + '"></label>'
      + '<label><span>Pattern note</span><input data-f="note" placeholder="Optional"></label>'
      + '</div>';
    const sid = s.id;
    const b = VN.sheet('Log a fitting', body, { action: { label: 'Log it', run: () => {
      const v = k => { const el = $('[data-f="' + k + '"]', b); return el ? String(el.value || '').trim() : ''; };
      const rd = v('round'), res = v('result'), issue = v('issue'), note = v('note'), size = v('size');
      if (!res && !issue && !note) { call('showToast', 'Pick a result or say what is off', 'warning'); return; }
      // Build 996: each line typed in "What is off" is its own fit note, so each
      // can be marked done on its own. With one line the pattern note goes on
      // it, as before; with several it is filed as a note of its own.
      const seen = Object.create(null);
      const lines = issue.split(/\r?\n/).map(l => l.replace(/^\s*(?:[-*\u2022]|\d+[.)])\s+/, '').trim())
        .filter(l => { const k = l.toLowerCase(); if (!l || seen[k]) return false; seen[k] = 1; return true; });
      if (lines.length <= 1) { if ((issue || note) && !call('fnAddFor', sid, rd, size, lines[0] || '', note)) return; }
      else {
        let n = 0;
        lines.forEach(l => { if (call('fnAddFor', sid, rd, size, l, '')) n++; });
        if (note && call('fnAddFor', sid, rd, size, '', note)) n++;
        if (!n) return;
        call('showToast', n + ' fit notes filed', 'success');
      }
      if (res) {
        const r = $('#dp-sr-round'), x = $('#dp-sr-result'), n = $('#dp-sr-note');
        if (r && x) { r.value = rd; x.value = res; if (n) n.value = ''; call('dpAddSampleRound', sid); }
      }
      VN.closeSheet();
      const fx = $('#dpanel .vn-fit-x'); if (fx) fx.__sig = '';
      setTimeout(() => { fitExtras(styleById(sid)); VN.schedule(); }, 60);
    } } });
  }
  function paintPomOpen(){ const p = P(); if (p) p.classList.toggle('vn-fit-pom', !!fitOpen.pom); }
  function fitExtras(s){
    const p = P(); if (!p || !s) return;
    const x = $('.vn-dp-pane .vn-fit-x', p); if (!x) return;
    paintPomOpen();
    const sig = s.id + '|' + fitOpen.ph + fitOpen.pom + '|' + JSON.stringify([s.sampleLog || [], s.fitNotes || [], (s.fitPhotos || []).map(f => [f.url, f.round, f.label, f.ar, f.annotations])]) + '|' + (s.sample || '') + '|' + (s.baseSize || '');
    if (x.__sig === sig) return;
    x.__sig = sig; x.__sid = s.id;
    x.innerHTML = fitExtrasHtml(s);
    if (!x.__wired) {
      x.__wired = true;
      x.addEventListener('click', ev => {
        const b = ev.target.closest('[data-fit]'); if (!b) return;
        const st = styleById(x.__sid); if (!st) return;
        const k = b.dataset.fit;
        if (k === 'log') { fitLog(st); return; }
        if (k === 'open') { const f = fittings(st)[+b.dataset.i]; if (f) fitSheet(st, f); return; }
        if (k === 'ph' || k === 'pom') { fitOpen[k] = !fitOpen[k]; x.__sig = ''; fitExtras(st); return; }
      });
    }
  }

  /* Cost: the panel's Costing section (prices, the one margin) and the cost
     sheet its "Cost sheet" link opens (csOpenFor -> editCostSheet). */
  /* Build 1023: the Cost tab opens on four plain lines (retail, wholesale,
     cost so far, margin) and what is still missing, in place of COGS,
     landed cost and BOM total, which all said the same number. The cost
     sheet below is where the making cost and the rest go in. Read only;
     the prices open the classic pricing popover. */
  const money = n => '$' + (Math.round(n * 100) / 100).toFixed(2).replace(/\.00$/, '');
  function costCardHtml(s){
    const mg = marginOf(s);
    let ws = Number(s.wholesale) || 0, rt = Number(s.retail) || 0;
    const row = (k, v, sub, go, cls) => '<button type="button" class="vn-row vn-cc-r' + (cls ? ' ' + cls : '') + '"' + (go ? ' data-cc="' + go + '"' : ' disabled') + '><span>' + esc(k) + '</span><em>' + v + (sub ? ' <small>' + esc(sub) + '</small>' : '') + '</em>' + (go ? '<i>›</i>' : '') + '</button>';
    const costSub = mg.gaps.length ? 'not everything is in yet' : mg.est ? 'a rough cost, typed in before the cost sheet' : '';
    const csub = mg.gaps.length ? 'Margin not ready yet' : mg.m != null ? mg.m + '% margin' + (mg.est ? ', estimated' : '') : rt ? 'Not costed yet' : 'No price yet';
    let h = '<div class="vn-cc"><div class="vn-tc"><div class="vn-tc-l"><b class="vn-tc-t">Cost and price</b><small class="vn-tc-s">' + esc(csub) + '</small></div>'
      + '<button type="button" class="vn-pri" data-cc="price">' + (rt ? 'Change price' : 'Set price') + '</button></div><div class="vn-list">'
      + row('Retail', rt ? money(rt) : 'Set a price', '', 'price')
      + row('Wholesale', ws ? money(ws) : 'Set a price', '', 'price')
      + row('Cost so far', mg.lc > 0 ? money(mg.lc) : 'Nothing yet', costSub, '', mg.gaps.length || mg.est ? 'vn-cc-soft' : '')
      + row('Margin', mg.gaps.length ? '<b class="vn-est">Not ready</b>' : mg.m == null ? 'Not costed' : '<b>' + mg.m + '%' + (mg.est ? ' est.' : '') + '</b>', mg.gaps.length ? '' : mg.tm ? mg.tm + '% target' : '', '')
      + '</div>';
    if (mg.gaps.length) {
      h += '<div class="vn-cc-h">Still missing</div><div class="vn-list">'
        + mg.gaps.map(g => g.k === 'labor'
          ? '<button type="button" class="vn-row vn-cc-r" data-cc="labor"><span>Making cost</span><em><small>Add what the factory charges to sew it, below</small></em><i>›</i></button>'
          : '<button type="button" class="vn-row vn-cc-r" data-cc="materials"><span>' + esc(g.name) + '</span><em><small>No price on the materials list</small></em><i>›</i></button>').join('')
        + '</div>';
    }
    const extra = [s.dyeCost ? 'dye or finish ' + money(+s.dyeCost) : '', s.freight ? 'freight ' + money(+s.freight) + ' each' : '', s.duty ? 'duty ' + s.duty + '%' : ''].filter(Boolean);
    if (extra.length) h += '<p class="vn-cc-x">Also in the cost: ' + esc(extra.join(', ')) + '.</p>';
    return h + '</div>';
  }
  function drawCostCard(s, head){
    if (!head) return;
    let c = $(':scope > .vn-cc-wrap', head);
    if (!c) { c = document.createElement('div'); c.className = 'vn-cc-wrap'; head.insertBefore(c, head.firstChild);
      c.addEventListener('click', ev => {
        const b = ev.target.closest('[data-cc]'); if (!b) return;
        const st = styleById(dp.sid || ST().currentStyleId); if (!st) return;
        const g = b.dataset.cc;
        if (g === 'price') { call('pxOpen', st.id, b, ev); return; }
        if (g === 'materials') { setTab('materials'); return; }
        if (g === 'labor') { const t = $('#dpanel #cs-labor') || $('#dpanel #cs-labor-lines'); if (t) { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); try { t.focus({ preventScroll: true }); } catch(e){} } return; }
      }); }
    const html = costCardHtml(s);
    if (c.dataset.h !== html) { c.dataset.h = html; c.innerHTML = html; }
  }
  let costT = 0;
  function showCost(s, pane, head){
    if (head) head.innerHTML = '';
    drawCostCard(s, head);
    const el = lend('cost', pane);
    if (el && !el.dataset.vnCc) { el.dataset.vnCc = '1';
      // the card follows the sheet as it is filled in
      const redo = () => { clearTimeout(costT); costT = setTimeout(() => { const st = styleById(dp.sid || ST().currentStyleId), h = own(box('vn-dp-pane', 'after'));
        if (st && dp.tab === 'cost' && h) drawCostCard(st, h); }, 250); };
      el.addEventListener('input', redo); el.addEventListener('change', redo); el.addEventListener('click', redo);
    }
    if (!el) { if (head) head.insertAdjacentHTML('beforeend', '<div class="vn-dp-note">The cost sheet opens from Costs in "…".</div>'); return; }
    el.classList.add('vn-cs');   // Build 953: the sheet as rows, in the panel only
    const sel = $('#cs-style-sel', el);
    if (sel && ![...sel.options].some(o => o.value === s.id)) call('initCostSheetCalc');
    const p = P(), y = p ? p.scrollTop : 0;
    call('editCostSheet', s.id);
    try { if (VN.makerPrices) VN.makerPrices.costRow(el, s); } catch(e){ console.warn('[VN product] prices', e); }   // Build 1100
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
  /* Build 881: a margin worked from a cost typed in before any cost sheet
     (every SS27 product carries one, about a sixth of retail) reads as an
     estimate: grey, "est.", never green, so it isn't taken for a real costing. */
  function roughCost(s){
    try { const m = typeof csModel === 'function' ? csModel(s) : null; return !!(m && m.basisFrom === 'cogs'); } catch(e){ return false; }
  }
  VN.roughCost = roughCost;
  /* Build 1022: a cost sheet with a material that has no price, or no
     making cost, adds up to a cost that is too low, and its margin reads
     99%. Until both are in, the margin says what is missing instead.
     Fabric a factory buys for you (vendor managed) needs no price here. */
  function costGaps(s){
    const out = [];
    let m = null; try { m = typeof csModel === 'function' ? csModel(s) : null; } catch(e){}
    if (!m || m.basisFrom !== 'sheet') return out;
    let d = {}; try { d = (typeof csRead === 'function' && csRead(s.id)) || {}; } catch(e){}
    if (d.materialAuto !== false) {
      const mats = ST().materials || [], seen = {};
      (((ST().bom || {})[s.id]) || []).forEach(i => {
        if (!i || Number(i.costPerUnit) > 0) return;
        const mat = i.matId ? mats.find(x => x && x.id === i.matId) : null;
        try { if (mat && typeof matIsVendorManaged === 'function' && matIsVendorManaged(mat)) return; } catch(e){}
        const name = String(i.matName || i.material || (mat && mat.name) || 'A material').trim();
        if (seen[name.toLowerCase()]) return; seen[name.toLowerCase()] = 1;
        out.push({ k: 'price', name, text: name + ' has no price', go: 'materials' });
      });
    }
    if (!(m.labor > 0)) out.push({ k: 'labor', text: 'no making cost', go: 'cost' });
    return out;
  }
  VN.costGaps = costGaps;
  function gapLine(g){
    if (!g.length) return '';
    const t = g.slice(0, 2).map(x => x.text).join(', ') + (g.length > 2 ? ', and ' + (g.length - 2) + ' more' : '');
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  function marginOf(s){
    let lc = 0; try { lc = typeof landedCost === 'function' ? landedCost(s) : 0; } catch(e){}
    const gaps = costGaps(s);
    const m = !gaps.length && s.retail && lc > 0 ? Math.round(((s.retail - lc) / s.retail) * 100) : null;
    let tm = null; try { tm = typeof styleRetTarget === 'function' ? styleRetTarget(s) : null; } catch(e){}
    return { m, tm, est: roughCost(s), gaps, lc };
  }
  /* Build 777: ONE next step per product, the way Sales shows one on each
     buyer, quote and order. Read only: the basics first (a picture, a price,
     a materials list, the spec sheet, the cost to make, the care label), then
     the stage's own checklist, then moving on to the next stage. `act` names
     what the button does on a tap: a tab of this panel, or the panel's own
     classic button (the photo slot, Edit, Advance). Nothing here writes. */
  const hasBom = s => { try { return ((ST().bom || {})[s.id] || []).length > 0; } catch(e){ return false; } };
  const tpReady = s => { try { if (VN.techpackWrap) VN.techpackWrap(); const r = window.tpReadiness(s); return r && r.items ? r : null; } catch(e){ return null; } };
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
  function nextStep(s){
    const st = s.status || 'concept', i = STAGES.indexOf(st);
    const at = k => i >= STAGES.indexOf(k);
    if (st === 'archived') return { text: 'Archived', sub: 'Restore it from More to work on it again.' };
    if (!s.photoUrl && !at('sms')) return { text: 'Add a photo or sketch', sub: 'It shows on the line, the tech pack and the wholesale catalogue.', act: 'photo', label: 'Add photo' };
    if (!(+s.retail > 0)) return { text: 'Set a price', sub: 'The retail and wholesale price. The margin works itself out.', act: 'cost', label: 'Set price' };
    if (at('design') && !hasBom(s)) return { text: 'Add a materials list', sub: 'Fabric, trims and labels, and what each costs.' + (s.fabric ? ' Its fabric goes in first.' : ''), act: 'materials', label: 'Open materials' };
    const r = tpReady(s);
    if (r && r.items.length) {
      const miss = r.items.filter(x => !x.ok).length, ok = r.items.length - miss;
      if (st === 'design' && miss > r.items.length / 2) return { text: 'Start the tech pack', sub: ok + ' of ' + r.items.length + ' things a factory needs are in.', act: 'techpack', label: 'Open tech pack' };
      if ((st === 'sms' || st === 'development') && miss) return { text: 'Finish the tech pack', sub: plural(miss, 'thing', 'things') + ' a factory still needs.', act: 'techpack', label: 'Open tech pack' };
      if (at('production') && r.items.some(x => /fib|fiber/i.test(x.label) && !x.ok)) return { text: 'Add fibre content and origin', sub: 'Needed on the care label before it ships.', act: 'techpack', label: 'Open tech pack' };
    }
    if (at('development') && !(+s.cogs > 0)) return { text: 'Add the cost to make', sub: 'What one costs you to make, so the margin is real.', act: 'cost', label: 'Open cost' };
    const cl = checklist(s), nx = cl.find(c => !c.done);
    if (nx) { const t = tabFor(nx.text); return { text: nx.text, sub: 'Tick it on the checklist when it is done.', fromList: true, act: t || 'checklist', label: t === 'techpack' ? 'Open tech pack' : t === 'materials' ? 'Open materials' : t === 'fit' ? 'Open fit' : t === 'cost' ? 'Open cost' : 'See checklist' }; }
    if (i >= 0 && i < STAGES.length - 1) return { text: 'Move it to ' + STAGE_L[STAGES[i + 1]], sub: 'Everything for ' + (STAGE_L[st] || st).toLowerCase() + ' is done.', act: 'advance', label: 'Move to ' + STAGE_L[STAGES[i + 1]] };
    return { text: st === 'sale' ? 'On sale' : 'Ready to sell', sub: 'Nothing left to do on this product.' };
  }
  function nextHtml(s, where){
    const n = nextStep(s);
    return '<div class="vn-p-next"><div class="vn-p-next-t"><span>Next step' + (where ? ' · ' + where : '') + '</span><b>' + esc(n.text) + '</b>' + (n.sub ? '<small>' + esc(n.sub) + '</small>' : '') + '</div>'
      + (n.act ? '<button type="button" class="vn-p-next-b" data-go="' + esc(n.act) + '">' + esc(n.label) + '</button>' : '') + '</div>';
  }
  function summaryHtml(s){
    const i = STAGES.indexOf(s.status);
    const stage = (STAGE_L[s.status] || s.status || 'No stage') + (i >= 0 ? '<small>stage ' + (i + 1) + ' of ' + STAGES.length + '</small>' : '');
    const cl = checklist(s), done = cl.filter(c => c.done).length;
    const mg = marginOf(s);
    const mCls = mg.m == null || mg.est ? '' : mg.tm ? (mg.m >= mg.tm ? 'good' : mg.m < mg.tm - 5 ? 'bad' : 'warn') : '';
    // Build 801: the stage, its checklist and the classic Checklist section
    // were three places saying one thing; now one row, which opens the list.
    let notes = '';
    try { const th = window.styleThread(s) || []; const open = th.filter(e => !e.resolved).length;
      notes = !th.length ? 'None yet' : open ? open + ' open' : 'All done'; } catch(e){ notes = ''; }
    if (s.shareToken) notes += (notes ? ' · ' : '') + 'factory thread on';
    // Build 973: said once. The next step names the stage and the checklist
    // count; when the next step is a checklist item, its button opens the
    // checklist and the Checklist row would only repeat it.
    const nx = nextStep(s);
    const where = (STAGE_L[s.status] || s.status || '') + (i >= 0 ? ', stage ' + (i + 1) + ' of ' + STAGES.length : '') + (cl.length ? ' · ' + done + ' of ' + cl.length + ' done' : '');
    return nextHtml(s, where) + '<div class="vn-dp-sum">'
      + (nx.fromList ? '' : '<button type="button" class="vn-dp-stage" data-go="checklist" title="' + esc(s.status === 'sms' ? 'SMS: salesman samples' : '') + '"><span>Checklist</span><em>' + stage + '</em>' + (cl.length ? '<small class="vn-dp-cl">' + done + ' of ' + cl.length + ' done</small>' : '') + '<i>›</i></button>')
      + fitRowHtml(s)
      + '<button type="button" class="vn-dp-notes" data-go="notes"><span>Notes</span><em>' + esc(notes || 'Notes and factory messages') + '</em><i>›</i></button>'
      + carriedRowHtml(s)
      + (mg.gaps.length
        ? '<button type="button" class="vn-dp-margin vn-dp-mnr" data-go="cost"><span>Margin, landed</span><em><b class="vn-est">Not ready</b> <small>' + esc(gapLine(mg.gaps)) + '</small></em><i>›</i></button>'
        : '<button type="button" class="vn-dp-margin" data-go="cost"><span>Margin, landed</span><em><b class="' + mCls + '">' + (mg.m == null ? 'Not costed' : mg.m + '%' + (mg.est ? ' est.' : '')) + '</b>'
      + (mg.est ? ' <small>no cost sheet yet</small>' : mg.tm ? ' <small>' + esc(mg.tm) + '% target</small>' : '') + '</em><i>›</i></button>')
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
  /* The panel's own classic buttons, clicked where they are. */
  const panelBtn = sel => { const p = P(); return p ? $(sel, p) : null; };
  /* Build 1051: a product carried into this season links back to the one it
     came from (styleCarryInto sets carriedFrom). */
  function carriedRowHtml(s){
    if (!s || !s.carriedFrom) return '';
    const o = styleById(s.carriedFrom);
    const from = s.carriedFromSeason || (o && o.season) || 'last season';
    return '<button type="button" class="vn-dp-notes vn-dp-from" data-go="' + (o ? 'from:' + esc(o.id) : '') + '"' + (o ? '' : ' disabled') + '><span>Carried over</span><em>From ' + esc(from) + (o ? '' : ' (the original is gone)') + '</em>' + (o ? '<i>›</i>' : '') + '</button>';
  }
  function runNext(g){
    if (/^from:/.test(g || '')) { const id = g.slice(5); if (styleById(id)) { call('closeDp'); setTimeout(() => call('openDp', id), 60); } return; }
    if (g === 'checklist') { checklistSheet(); return; }
    if (g === 'notes') { notesSheet(); return; }
    if (g === 'photo') { const b = panelBtn('#dp-meta .dp-hero-add'); if (b) b.click(); else call('dpUploadHero', dp.sid || ST().currentStyleId); return; }
    if (g === 'advance') { const b = panelBtn('#dp-advance-btn'); if (b) b.click(); return; }
    if (g) setTab(g);
  }
  /* Build 801: the checklist as one sheet. A tap ticks the item with the
     classic toggleCheck; once all are ticked the sheet offers Move on. */
  function checklistSheet(){
    const sid = dp.sid || ST().currentStyleId; if (!styleById(sid)) return;
    const draw = () => {
      const st = styleById(sid); const cl = checklist(st), done = cl.filter(c => c.done).length;
      return '<p class="vn-dp-clsub">' + esc((STAGE_L[st.status] || st.status || '') + ' stage · ' + done + ' of ' + cl.length + ' done') + '</p><div class="vn-list">'
        + cl.map((c, i) => '<button type="button" class="vn-row vn-dp-cli' + (c.done ? ' done' : '') + '" data-i="' + i + '" aria-pressed="' + !!c.done + '"><span class="vn-dp-tick" aria-hidden="true">' + (c.done ? '✓' : '') + '</span><span class="vn-pp-sn"><b>' + esc(c.text) + '</b></span></button>').join('') + '</div>';
    };
    const allDone = () => { const cl = checklist(styleById(sid)); return cl.length && cl.every(c => c.done); };
    const open = () => {
      const adv = panelBtn('#dp-advance-btn');
      const b = VN.sheet('Checklist', draw(), allDone() && adv ? { action: { label: 'Move on', run: () => { try { VN.closeSheet(); } catch(e){} adv.click(); } } } : null);
      b.addEventListener('click', ev => {
        const r = ev.target.closest('[data-i]'); if (!r) return;
        const was = allDone();
        call('toggleCheck', sid, +r.dataset.i);
        if (allDone() !== was) open(); else b.innerHTML = draw();
      });
    };
    open();
  }
  /* Build 801: notes and factory messages as one sheet. The classic sections
     are lent to it (their Post, ✓ and ✕ are the classic ones) and go back on
     close; a post redraws the panel, so the fresh sections are lent again. */
  let notesOpen = null;
  function relendNotes(){
    const w = notesOpen; if (!w || !w.isConnected) { notesOpen = null; return; }
    const secs = $$('#dp-body > [data-vn-notes]'); if (!secs.length) return;
    w.__marks = secs.map(n => { const m = document.createComment('vn-notes'); n.parentNode.insertBefore(m, n); return { n, m }; });
    w.innerHTML = ''; secs.forEach(n => w.appendChild(n));
    tidyNotes(w);
  }
  function tidyNotes(w){
    $$('div', w).forEach(d => {
      if (d.children.length) return;
      const t = (d.textContent || '').trim();
      if (/^Share the tech pack/.test(t) && !d.__vn) {
        d.__vn = 1; const full = t;
        d.innerHTML = 'No factory thread yet. <button type="button" class="vn-pp-info vn-dp-i" aria-label="How to open one">ⓘ</button><span class="vn-dp-why"></span>';
        const i = $('button', d), why = $('.vn-dp-why', d);
        i.addEventListener('click', () => { why.textContent = why.textContent ? '' : ' Share the tech pack from its tab (Share) to open a two-way thread with your factory.'; });
      }
      if (/^No notes yet\. Add one above/.test(t)) setTxt(d, 'No notes yet.');
    });
  }
  function notesSheet(){
    const w = document.createElement('div'); w.className = 'vn-dp-notesheet';
    VN.sheet('Notes', w, { onClose: () => {
      (w.__marks || []).forEach(({ n, m }) => { if (m.parentNode) { m.parentNode.insertBefore(n, m); m.remove(); } });
      notesOpen = null;
    } });
    notesOpen = w;
    relendNotes();
  }
  /* Build 801: one "…" in the panel's head. Edit, Move on, Move back and
     Start a run sit in it with the classic menu (board, duplicate,
     fabrication, photo, archive, delete); each calls the classic button. */
  function panelMenu(){
    const p = P(); if (!p) return;
    const row = $('.dpanel-head .dp-head-row', p), more = $('#dp-more', p);
    if (row && !$('.vn-dp-more', row)) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'vn-dp-more'; b.setAttribute('aria-label', 'More'); b.textContent = '…';
      b.addEventListener('click', ev => { ev.stopPropagation(); call('dpMoreToggle', null); const m = $('#dp-more', P()); if (m && m.style.display !== 'none') m.scrollIntoView({ block: 'nearest' }); });
      const x = $('.dp-x', row); if (x) row.insertBefore(b, x); else row.appendChild(b);
    }
    if (more && !$('.vn-dp-mi', more)) {
      const items = [
        ['Edit details', () => call('dpEdit')],
        ['Move to the next stage', () => { const a = panelBtn('#dp-advance-btn'); if (a) a.click(); }],
        ['Move back a stage', () => { const a = panelBtn('#dp-back-btn'); if (a) a.click(); }],
        ['Start production', () => { const sid = dp.sid || ST().currentStyleId; startProd(sid ? { sid, season: (styleById(sid) || {}).season || '' } : undefined); }]
      ];
      const frag = document.createElement('div'); frag.className = 'vn-dp-mi';
      items.forEach(([label, run]) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'vn-dp-mib'; b.textContent = label;
        b.addEventListener('click', () => { call('dpMoreToggle', null); run(); });
        frag.appendChild(b);
      });
      more.insertBefore(frag, more.firstChild);
    }
    // Build 974: plain words in the menu. The classic items start with a
    // glyph (▦ ⧉ ◫ ⌸ …); it goes, and "style" reads "product" as elsewhere.
    if (more) $$(':scope > button', more).forEach(b => {
      setNodeText(b, /^[\s\u2190-\u2BFF\u25A0-\u25FF\u2600-\u27BF\uFE0F\u{1F300}-\u{1FAFF}]+/u, '', true);
      setNodeText(b, /\bstyle\b/, 'product', true);
      $$(':scope > span, :scope > i', b).forEach(x => { if (!/[A-Za-z0-9]/.test(x.textContent || '')) x.style.display = 'none'; });
    });
  }
  function wireSummary(el){
    if (!el) return;
    $$('[data-go]', el).forEach(b => b.addEventListener('click', () => runNext(b.dataset.go)));
  }

  /* -- Build 950: the product is a page, not a panel -------------------
     Keeter Dec 15: "The old slide in from the side doesn't work with the new
     design". The classic #dpanel stays the container (every section, tab and
     handler is its own); in the new design it fills the page under the bar
     (product.css), with no dimmed list behind it and the Tracker beside it,
     never over it. Its head gets "‹ Products" back (closeDp) and the
     previous / next product in the list you came from, and one plain line
     under the name: season · fabric · stage. The code moves to Details. */
  function listIds(){
    const ids = [], seen = {};
    $$('#page-styles [onclick*="openDp("]').forEach(el => {
      if (!el.getClientRects().length) return;
      const m = /openDp\('([^']+)'/.exec(el.getAttribute('onclick') || ''); if (!m || seen[m[1]]) return;
      seen[m[1]] = 1; ids.push(m[1]);
    });
    if (ids.length) return ids;
    const cur = styleById(ST().currentStyleId) || {}, sea = String(cur.season || '').trim();
    return (ST().styles || []).filter(x => x && x.status !== 'archived' && String(x.season || '').trim() === sea)
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''))).map(x => x.id);
  }
  let navIds = null, keepTab = null;
  function pageNav(){
    const p = P(); if (!p) return;
    const head = $(':scope > .dpanel-head', p); if (!head) return;
    let nav = $(':scope > .vn-dp-nav', head);
    if (!nav) {
      nav = document.createElement('div'); nav.className = 'vn-dp-nav';
      nav.innerHTML = '<button type="button" class="vn-dp-back" aria-label="Back to products"><span aria-hidden="true">‹</span> Products</button><span class="vn-dp-pos"></span>'
        + '<button type="button" class="vn-dp-step" data-d="-1" aria-label="Previous product">‹</button><button type="button" class="vn-dp-step" data-d="1" aria-label="Next product">›</button>';
      nav.addEventListener('click', ev => {
        if (ev.target.closest('.vn-dp-back')) { navIds = null; call('closeDp'); return; }
        const b = ev.target.closest('.vn-dp-step'); if (!b || b.disabled) return;
        const ids = navIds || listIds(), i = ids.indexOf(ST().currentStyleId), j = i + parseInt(b.dataset.d, 10);
        if (i < 0 || j < 0 || j >= ids.length) return;
        navIds = ids; keepTab = dp.tab;
        call('openDp', ids[j]);
        P().scrollTop = 0;
      });
      head.insertBefore(nav, head.firstChild);
    }
    if (!navIds) navIds = listIds();
    const ids = navIds, i = ids.indexOf(ST().currentStyleId);
    const pos = $('.vn-dp-pos', nav), txt = i >= 0 && ids.length > 1 ? (i + 1) + ' of ' + ids.length : '';
    if (pos.textContent !== txt) pos.textContent = txt;
    $$('.vn-dp-step', nav).forEach(b => { const d = parseInt(b.dataset.d, 10), off = i < 0 || i + d < 0 || i + d >= ids.length; if (b.disabled !== off) b.disabled = off; });
    // Build 951: a photo that fails to load says so, instead of a broken icon;
    // the season tag beside the category is said once (it is under the name).
    const img = $('#dp-meta .dp-hero-img', p);
    if (img && !img.__vn951) {
      img.__vn951 = true;
      const bad = () => { const h = img.closest('.dp-hero'); if (h) h.classList.add('vn-hero-broken'); };
      img.addEventListener('error', bad);
      if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) bad();
    }
    const st0 = styleById(ST().currentStyleId);
    $$('#dp-meta .dp-tags > span', p).forEach(x => { if (st0 && !x.classList.contains('b-tag') && (x.textContent || '').trim() === String(st0.season || '').trim()) x.classList.add('vn-dp-dup'); });
    // One plain line under the name.
    const s = styleById(ST().currentStyleId), sub = $('#dp-name .dp-name-code', p);
    if (s && sub) {
      const line = [String(s.season || '').trim(), s.fabric, STAGE_L[s.status] || s.status].filter(Boolean).join(' · ');
      if (sub.textContent !== line) sub.textContent = line;
      if (!sub.classList.contains('vn-dp-sub')) sub.classList.add('vn-dp-sub');
    }
  }
  /* Open, redraw, close: follow the panel. */
  function syncPanel(){
    const p = P(); if (!p) return;
    const isOpen = p.classList.contains('open');
    // Build 820: on a phone an open product covers the module's own title row
    // (its "+ Product" and "…"), so the product page has one head.
    if (H.classList.contains('vn-p-dpopen') !== isOpen) H.classList.toggle('vn-p-dpopen', isOpen);
    const sid = ST().currentStyleId || null;
    if (!isOpen) {
      if (dp.open) { dp.open = false; giveBackAll(); }
      navIds = null;
      if (walk && !walk.moving) walkEnd();
      return;
    }
    tagBody();
    ensureTabs();
    panelMenu();
    pageNav();
    if (!dp.open || sid !== dp.sid) {
      // A fresh open (or another style opened over this one) starts on Overview.
      // Build 950: stepping to the next product keeps the tab you were on.
      dp.open = true; dp.sid = sid; dp.tab = walk ? WALK[walk.kind].tab : (keepTab || 'overview'); keepTab = null;
      renderTab();
      return;
    }
    if (p.dataset.vnTab !== dp.tab) p.dataset.vnTab = dp.tab;
    // Same style redrawn (an edit, a price, a sync): refresh the overview.
    if (dp.tab === 'overview') placeSummary(styleById(sid));
    else if (dp.tab === 'fit') fitExtras(styleById(sid));
    try { walkBar(); } catch(e){}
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
  /* Pages that draw after the route settles (Production renders late) get a
     repaint when their content is replaced; the repaint changes nothing
     the second time, so this never loops. */
  let pageMo = null;
  function watchPages(){
    if (pageMo) return;
    const ids = ['production-content', 'dash-rangeplan', 'styles-check', 'gantt-container', 'inv-content', 'styles-table', 'styles-head', 'dash-quick-actions', 'page-styles'];
    const els = ids.map(i => document.getElementById(i)).filter(Boolean);
    if (!els.length) return;
    pageMo = new MutationObserver(() => VN.schedule());
    els.forEach(el => pageMo.observe(el, { childList: true }));
  }
  /* Build 777: the "+ Product" form says product. Words only: every field,
     its id and saveStyle() are the classic ones. Runs when the form opens. */
  function styleFormWords(){
    const m = document.getElementById('style-modal');
    if (!m || !m.classList.contains('open') || !H.classList.contains('vn-on')) return;
    const t = document.getElementById('style-modal-title');
    if (t) { const w = { 'New Style': 'New product', 'Edit Style': 'Edit product' }[(t.textContent || '').trim()]; if (w) setTxt(t, w); }
    // Build 985: one line, no box: what's enough to save.
    setTxt($('.sm-quick-hint-title', m), '');
    setTxt($('.sm-quick-hint-sub', m), 'A name, season and category are enough. Add the rest on the product after you save.');
    const sec = $('#sm-tab-identity .form-section-title', m); if (sec && /^style identity$/i.test(sec.textContent.trim())) setTxt(sec, 'The basics');
    const lab = f => $('label.fl[for="' + f + '"]', m);
    if (lab('sm-name') && /^Style Name/.test(lab('sm-name').textContent)) setTxt(lab('sm-name'), 'Name *');
    if (lab('sm-sid') && /^Style ID/.test(lab('sm-sid').textContent)) setTxt(lab('sm-sid'), 'Code (made for you)');
    $$('label.fl', m).forEach(l => { if (/^Line sheet flags$/.test(l.textContent.trim())) setTxt(l, 'Wholesale catalogue tags'); });
    const o = $('#sm-status option[value="sms"]', m); if (o && o.textContent !== 'Samples (SMS)') o.textContent = 'Samples (SMS)';
    const sv = $('button[onclick="saveStyle()"]', m); if (sv && /^Save Style$/.test(sv.textContent.trim())) setTxt(sv, 'Save product');
    // Build 984: the four parts of the form as words, without ① ② ③ ④.
    const TABW = { identity: 'Basics', construction: 'Construction', pattern: 'Pattern and labels', files: 'Files and notes' };
    $$('.modal-tabs .modal-tab', m).forEach(b => { const k = (/smTab\('(\w+)'/.exec(b.getAttribute('onclick') || '') || [])[1]; if (k && TABW[k] && b.textContent.trim() !== TABW[k]) setTxt(b, TABW[k]); });
  }
  let formMo = null;
  function watchForm(){
    const m = document.getElementById('style-modal'); if (!m || formMo) return;
    formMo = new MutationObserver(() => { try { styleFormWords(); } catch(e){} });
    formMo.observe(m, { attributes: true, attributeFilter: ['class'] });
    const t = document.getElementById('style-modal-title'); if (t) formMo.observe(t, { childList: true });
  }

  /* Build 764: the spec sheet's own buttons open these tabs (techpack.js). */
  VN.product = Object.assign(VN.product || {}, { setTab: t => { if (P() && P().classList.contains('open')) setTab(t); },
    // Build 1028: open a product on one of its tabs (Today's deadlines).
    openOn: (sid, tab) => {
      if (!styleById(sid)) return;
      try { if (typeof window.cpGoto === 'function' && VN.current && VN.current() !== 'plm') window.cpGoto('plm'); } catch(e){}
      setTimeout(() => {
        const p = P();
        if (p && p.classList.contains('open') && dp.sid === sid) { setTab(tab || 'overview'); return; }
        keepTab = tab || 'overview'; call('openDp', sid);
      }, 180);
    },
    blockers: s => blockersOf(s) });
  /* Build 1028: what stands between a product and its deadline, in the order
     to fix it, each with the tab that fixes it. Read only. */
  function blockersOf(s){
    const out = [];
    if (!(+s.retail > 0)) out.push({ text: 'No price', tab: 'cost' });
    if (!hasBom(s)) out.push({ text: 'No materials list', tab: 'materials' });
    const r = tpReady(s);
    if (r && r.items) { const miss = r.items.filter(x => !x.ok); if (miss.length) out.push({ text: (miss.length === 1 ? 'Tech pack: ' + String(miss[0].label || '').toLowerCase() : 'Tech pack: ' + miss.length + ' things missing'), tab: 'techpack' }); }
    const g = costGaps(s);
    if (g.length) out.push({ text: 'Margin not ready: ' + g[0].text, tab: g[0].go === 'materials' ? 'materials' : 'cost' });
    return out;
  }

  function boot(){
    if (!H.classList.contains('vn-on')) { setTimeout(boot, 200); return; }
    wrapClose(); watchPanel(); watchPages(); watchForm();
    setTimeout(wrapClose, 1500);
    try { syncPanel(); } catch(e){}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(boot, 50));
  else setTimeout(boot, 50);
})();
