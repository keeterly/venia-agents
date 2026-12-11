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
    { grp: '', label: 'Edit season targets', when: () => curPage() === 'dashboard' && !!rpBtn(/^rpOpenModal/), go: () => { const b = rpBtn(/^rpOpenModal/); if (b) b.click(); } },
    { grp: '', label: 'Season retro', when: () => curPage() === 'dashboard' && !!rpBtn(/^seasonRetroOpen/), go: () => { const b = rpBtn(/^seasonRetroOpen/); if (b) b.click(); } },
    { grp: '', label: 'Saved retro', when: () => curPage() === 'dashboard' && !!rpBtn(/^seasonRetroView/), go: () => { const b = rpBtn(/^seasonRetroView/); if (b) b.click(); } },
    { grp: 'item', label: 'Samples', go: () => goPage('samples'), is: () => curPage() === 'samples' },
    { grp: 'item', label: 'Fit notes', go: () => goPage('fitnotes'), is: () => curPage() === 'fitnotes' },
    /* "+ Run" is the primary on Production; these are its other ways in. */
    { grp: 'make', label: 'Start a production run', when: () => !onProd(), go: () => call('rsPickStyle') },
    { grp: 'make', label: 'Produce one product', when: () => onProd() && !!(VN.production && curPage() === 'production' && VN.production.primary()), go: () => call('rsPickStyle') },
    { grp: 'make', label: 'New purchase order', when: onProd, go: () => call('poNewChoose') },
    /* Same onclick as the rail's "Sourcing →" and "Line Sheets →" items. */
    { grp: 'make', label: 'Sourcing', go: () => call('srcOpen') },
    { grp: 'make', label: 'Wholesale catalogue', go: () => { call('cpGoto', 'sl'); setTimeout(() => call('agNavSl', 'linesheets'), 150); } },
    { grp: 'out', label: 'Export products (CSV)', go: () => call('exportCSV') },
    { grp: 'out', label: 'Activity log', go: () => goPage('activity'), is: () => curPage() === 'activity' },
    { grp: 'out', label: 'Drive and integrations', go: () => goPage('gdrive'), is: () => curPage() === 'gdrive' },
    { grp: 'out', label: 'CLO3D', go: () => goPage('clo3d'), is: () => curPage() === 'clo3d' },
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
    try { if (curPage() === 'styles') paintStyles(); } catch(e){ console.warn('[VN product] styles', e); }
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
  function primaryRun(){ const pp = planPri(); if (pp) pp.run(); else if (onProd()) call('rsPickStyle'); else newStyle(); }
  function primaryLabel(b){
    if (!b) return;
    const t = planPri() ? 'Plan production' : onProd() ? '+ Run' : '+ Product';
    if (b.textContent !== t) b.textContent = t;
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
    return [{ head: 'Season' }].concat(opts.map(o => ({ label: o.l, on: o.v === now, run: () => pickSeason(o.v) })));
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
      const t = seasonNow() || 'All seasons';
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
    return { season, a, plan, p: plan || {} };
  }
  function lineSumHtml(d){
    const a = d.a, p = d.p;
    const mAct = a.avgMargin, mTgt = p.targetMargin || 0;
    const mTone = mAct == null ? '' : mTgt ? (mAct >= mTgt ? 'good' : mAct < mTgt - 5 ? 'bad' : 'warn') : '';
    const fig = (go, k, val, sub, bar, tone) => '<button type="button" class="vn-pl-fig" data-go="' + go + '"><span class="vn-pl-k">' + esc(k) + '</span>'
      + '<b class="' + (tone || '') + '">' + val + '</b><span class="vn-pl-s">' + sub + '</span>'
      + (bar != null ? '<span class="vn-pl-bar' + (tone === 'good' ? ' good' : '') + '"><span style="width:' + bar + '%"></span></span>' : '') + '</button>';
    let h = '<div class="vn-pl-figs" role="group" aria-label="' + esc(d.season) + ' at a glance">'
      + fig('styles', 'Products', String(a.styles), p.total ? 'of ' + esc(p.total) + ' planned' : 'no target', p.total ? pct(a.styles, p.total) : null, p.total && a.styles >= p.total ? 'good' : '')
      + fig('margin', 'Margin, landed', mAct == null ? '—' : Math.round(mAct) + '%', mTgt ? esc(mTgt) + '% target' : 'no target', mTgt && mAct != null ? pct(mAct, mTgt) : null, mTone)
      + (a.booked == null ? '' : fig('sellin', 'Sell-in', fmtK(a.booked), p.sellIn ? 'of ' + fmtK(p.sellIn) + ' goal' : 'no goal', p.sellIn ? pct(a.booked, p.sellIn) : null, p.sellIn && a.booked >= p.sellIn ? 'good' : ''))
      + '</div>';
    if (!d.plan) h += '<button type="button" class="vn-pl-note" data-go="targets"><span>No targets for ' + esc(d.season) + ' yet. Set the products per category, the margin and the sell-in goal to track the line against them.</span><em>Set targets</em></button>';
    return h;
  }
  function lineRestHtml(d){
    const a = d.a, p = d.p, season = d.season;
    const cats = [...new Set([...Object.keys(p.cats || {}).filter(k => p.cats[k] > 0), ...Object.keys(a.cats || {})])];
    let h = '';
    if (cats.length) {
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
    else if (g === 'margin') goPage('costs');
    else if (g === 'sellin') { call('cpGoto', 'sl'); setTimeout(() => call('agNavSl', 'quotes'), 150); }
    else if (g === 'targets') { const b = rpBtn(/^rpOpenModal/); if (b) b.click(); }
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
      + (withImport ? '<button type="button" class="vn-first-link" data-first="import">Import a list</button>' : '') + '</div></div>';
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
  function paintStyles(){
    nextColumns();
    const f = document.getElementById('styles-filters'); if (!f) return;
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
      { k: 'runs', label: 'Runs and POs', on: p === 'production', go: () => { goPage('production'); setTimeout(() => { const c = $('#content'); if (c) c.scrollTop = 0; window.scrollTo(0, 0); }, 60); } },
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

  /* ── THE STYLE PANEL AS THE CONTAINER ─────────────────────────────────── */
  const TABS = [['overview', 'Overview'], ['techpack', 'Spec sheet'], ['materials', 'Materials'], ['fit', 'Fit'], ['cost', 'Cost']];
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
    lend('bom', top);
    selectFor('bom-style-select', s.id);
    call('bomSelectStyle', s.id);
  }
  /* Fit: sample rounds and fit notes (the panel's own section, above) and the
     measurement sheet the panel's "POM" button opens (dpViewPom). */
  function showPom(s, pane, head){
    if (head) head.innerHTML = '<div class="vn-fit-x"></div><div class="vn-dp-h">Measurements</div>';
    fitExtras(s);
    lend('pom', pane);
    selectFor('pom-style-select', s.id);
    call('pomSelectStyle', s.id);
  }
  /* Build 764: one place for fit. Under the sample rounds and their fit notes
     (the panel's own section, above): file a fit note for this style, then
     its fit photos (moved here from Flats), then the measurements. Every
     button calls the classic handler (fnAddFor, tpUploadFitPhoto,
     tpRemoveFitPhoto) on the person's tap. */
  const FIT_ROUNDS = () => { let a = null; try { a = SAMPLE_STAGES; } catch(e){} return (Array.isArray(a) ? a : ['Proto','SMS1','SMS2','PP','TOP','Approved']).filter(r => r !== 'Approved'); };
  function fitExtrasHtml(s){
    const rounds = FIT_ROUNDS(), cur = rounds.indexOf(s.sample) >= 0 ? s.sample : '';
    const ph = s.fitPhotos || [];
    return '<div class="vn-dp-h">File a fit note</div>'
      + '<div class="vn-fit-form">'
      + '<select data-f="round" aria-label="Round"><option value="">Round</option>' + rounds.map(r => '<option value="' + esc(r) + '"' + (r === cur ? ' selected' : '') + '>' + esc(r) + '</option>').join('') + '</select>'
      + '<input data-f="size" placeholder="Size" aria-label="Size" value="' + esc(s.baseSize || '') + '">'
      + '<input data-f="issue" class="vn-fit-wide" placeholder="What is off, e.g. waist tight, sleeve 2 cm long" aria-label="Fit issue">'
      + '<input data-f="note" class="vn-fit-wide" placeholder="Pattern note (optional)" aria-label="Pattern note">'
      + '<button type="button" class="vn-tp-b" data-fit="file">File note</button></div>'
      // Build 765: the spec sheet's own photo slot (add several, drop, paste,
      // camera, reorder, caption, mark up, remove with undo), when loaded.
      + (typeof window.tpImgGalleryHTML === 'function'
        ? '<div class="vn-dp-h vn-fit-ph-h"><span>Fit photos' + (ph.length ? ' <small>' + ph.length + '</small>' : '') + '</span></div><div class="vn-fit-gal">' + window.tpImgGalleryHTML(s, 'fit', { noHead: true }) + '</div>'
        : '<div class="vn-dp-h vn-fit-ph-h"><span>Fit photos' + (ph.length ? ' <small>' + ph.length + '</small>' : '') + '</span><button type="button" class="vn-tp-b" data-fit="up">Upload photo</button></div>'
      + (ph.length ? '<div class="vn-fit-ph">' + ph.map((p, i) => '<figure><a href="' + esc(p.url) + '" target="_blank" rel="noopener"><img src="' + esc(p.url) + '" alt="' + esc(p.label || 'Fit photo') + '" loading="lazy"></a>'
          + '<figcaption>' + esc(p.round || p.label || '') + '</figcaption><button type="button" data-fit="del" data-i="' + i + '" aria-label="Remove this photo">Remove</button></figure>').join('') + '</div>'
        : '<div class="vn-fit-none">No fit photos yet. Add sample shots from each fitting.</div>'));
  }
  function fitExtras(s){
    const p = P(); if (!p || !s) return;
    const x = $('.vn-dp-pane .vn-fit-x', p); if (!x) return;
    const sig = s.id + '|' + JSON.stringify((s.fitPhotos || []).map(f => [f.url, f.round, f.label, f.ar, f.annotations])) + '|' + (s.sample || '') + '|' + (s.baseSize || '');
    if (x.__sig === sig) return;
    // Keep what is being typed in the note form across a redraw.
    const keep = {}; $$('[data-f]', x).forEach(el => { keep[el.dataset.f] = el.value; });
    const same = x.__sid === s.id;
    x.__sig = sig; x.__sid = s.id;
    x.innerHTML = fitExtrasHtml(s);
    if (same) $$('[data-f]', x).forEach(el => { if (keep[el.dataset.f] != null) el.value = keep[el.dataset.f]; });
    if (!x.__wired) {
      x.__wired = true;
      x.addEventListener('click', ev => {
        const b = ev.target.closest('[data-fit]'); if (!b) return;
        const sid = x.__sid; if (!sid) return;
        if (b.dataset.fit === 'up') { call('tpUploadFitPhoto', sid); return; }
        if (b.dataset.fit === 'del') { call('tpRemoveFitPhoto', sid, +b.dataset.i); x.__sig = ''; setTimeout(() => fitExtras(styleById(sid)), 60); return; }
        if (b.dataset.fit === 'file') {
          const v = k => { const el = $('[data-f="' + k + '"]', x); return el ? el.value : ''; };
          const ok = call('fnAddFor', sid, v('round'), v('size'), v('issue'), v('note'));
          if (ok) ['issue', 'note'].forEach(k => { const el = $('[data-f="' + k + '"]', x); if (el) el.value = ''; });
        }
      });
    }
  }

  /* Cost: the panel's Costing section (prices, the one margin) and the cost
     sheet its "Cost sheet" link opens (csOpenFor -> editCostSheet). */
  function showCost(s, pane, head){
    if (head) head.innerHTML = '';
    const el = lend('cost', pane);
    if (!el) { if (head) head.innerHTML += '<div class="vn-dp-note">The cost sheet opens from Costs in "…".</div>'; return; }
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
    else if (dp.tab === 'fit') fitExtras(styleById(sid));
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
    const ids = ['production-content', 'dash-rangeplan', 'styles-check', 'gantt-container', 'inv-content'];
    const els = ids.map(i => document.getElementById(i)).filter(Boolean);
    if (!els.length) return;
    pageMo = new MutationObserver(() => VN.schedule());
    els.forEach(el => pageMo.observe(el, { childList: true }));
  }
  /* Build 764: the spec sheet's own buttons open these tabs (techpack.js). */
  VN.product = Object.assign(VN.product || {}, { setTab: t => { if (P() && P().classList.contains('open')) setTab(t); } });

  function boot(){
    if (!H.classList.contains('vn-on')) { setTimeout(boot, 200); return; }
    wrapClose(); watchPanel(); watchPages();
    setTimeout(wrapClose, 1500);
    try { syncPanel(); } catch(e){}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(boot, 50));
  else setTimeout(boot, 50);
})();
