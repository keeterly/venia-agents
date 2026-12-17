/* Build 1051: LINE PLAN, in Product › Line.
   Keeter, Dec 16: "if i wante to create a line plan for the next season but i
   dont have the styles decided yet, but need to plan the range ... do we have
   tools that let us carry over styles from previous season". Built from the
   FW27 line planning mockup Keeter approved ("Build it").

   - Plan a season: start a season on Line before it has products: its drops,
     products per category, margin target and sell-in goal (lpSavePlan).
   - The line: categories down the side, drops across the top. A product sits
     in its drop; a SLOT is a product that isn't made yet, drawn dashed, with a
     working name, target price, fabric idea, photo and a board or concept.
     "Make product" turns a slot into a Concept-stage product (lpSlotMake).
   - Carry into: one product at a time into a later season, same name, marked
     as a carry-over and linked back (styleCarryInto). Never several at once.
   - From a board: "Add to a line" on a board photo opens the slot sheet here
     (fromBoard) and the slot keeps the photo and a link back to the board.
   Every write is one of the app's own line plan functions (lpSavePlan, lpSlotSave, lpSlotMake, styleCarryInto), each one
   record on one tap. This file draws and asks; it keeps nothing of its own. */
(function(){
  'use strict';
  const VN = window.VN;
  if (!VN || VN.linePlan) return;
  const $ = VN.$, $$ = VN.$$, esc = VN.esc;
  const H = document.documentElement;
  const ST = () => window.STATE || {};
  const fn = n => typeof window[n] === 'function' ? window[n] : null;
  const call = (n, ...a) => { const f = fn(n); if (!f) return undefined; try { return f.apply(window, a); } catch(e){ console.warn('[VN lineplan]', n, e); return undefined; } };
  const toast = (m, t) => { try { (fn('showToast') || fn('toast') || (() => {}))(m, t); } catch(e){} };
  const CATS = ['Outerwear', 'Tops', 'Bottoms', 'Dresses', 'Accessories'];
  const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const STAGE = { concept: 'Concept', design: 'Design', sms: 'Samples', development: 'Development', production: 'Production', active: 'Active', sale: 'On sale' };
  const money = n => '$' + Math.round(Number(n) || 0).toLocaleString('en-US');
  const planOf = s => ((ST().rangePlan || {})[s]) || null;
  const stylesIn = s => (ST().styles || []).filter(x => x && x.status !== 'archived' && String(x.season || '').trim() === s);
  const styleById = id => (ST().styles || []).find(x => x && x.id === id) || null;
  const drops = s => { const p = planOf(s); return p && Array.isArray(p.drops) ? p.drops : []; };
  /* A slot is open until it is made, and stays open if its product was deleted. */
  const openSlots = s => { const p = planOf(s); return (p && Array.isArray(p.slots) ? p.slots : []).filter(x => !(x.madeStyleId && styleById(x.madeStyleId) && styleById(x.madeStyleId).status !== 'archived')); };
  const planning = s => !!s && (drops(s).length > 0 || openSlots(s).length > 0);
  const dropName = (s, id) => { const d = drops(s).find(x => x.id === id); return d ? d.name : ''; };
  const dropLabel = d => d.name + (d.month ? ' · ' + d.month : '');
  const isCarry = x => !!(x && (x.carriedFrom || x.carryOver || x.carryover));
  const carryTag = x => { if (!isCarry(x)) return ''; const o = x.carriedFrom ? styleById(x.carriedFrom) : null; const from = x.carriedFromSeason || (o && o.season) || ''; return from ? 'From ' + from : 'Carry-over'; };
  const lineSeason = () => { const sel = $('#dash-rangeplan .rp-head select'); return sel ? sel.value : ''; };
  const catOf = x => CATS.indexOf(x && x.category) >= 0 ? x.category : (x && x.category) || 'Other';
  const reflow = () => { try { if (fn('renderRangePlan')) window.renderRangePlan(); } catch(e){} VN.schedule(); setTimeout(VN.schedule, 120); };
  function seasonList(){
    const set = new Set(Object.keys(ST().rangePlan || {}));
    (ST().styles || []).forEach(x => { if (x && x.season && x.status !== 'archived') set.add(String(x.season).trim()); });
    const rank = fn('rpSeasonRank') || (() => 0);
    return [...set].filter(Boolean).sort((a, b) => rank(b) - rank(a));
  }
  /* The next two seasons that have no plan yet, from the newest one there is. */
  function nextSeasons(){
    const next = fn('rpNextSeason'); if (!next) return [];
    const have = seasonList();
    let from = have.find(x => /^(SS|FW)\d{2}$/i.test(x));
    if (!from) { const y = new Date().getFullYear() % 100; from = 'SS' + y; }
    const out = []; let s = from;
    for (let i = 0; i < 6 && out.length < 2; i++) { s = next(s); if (!s) break; if (!planOf(s) && !stylesIn(s).length) out.push(s); }
    return out;
  }
  const defaultDrops = season => /^SS/i.test(season) ? [{ name: 'Drop 1', month: 'January' }, { name: 'Drop 2', month: 'March' }] : [{ name: 'Drop 1', month: 'July' }, { name: 'Drop 2', month: 'September' }];

  /* ── the line, on Line ─────────────────────────────────────────────────── */
  let phoneDrop = '';           // the phone's drop filter ('' = all), memory only
  function thumb(src, tone){
    return src ? '<img class="vn-lp-th" src="' + esc(src) + '" alt="" loading="lazy">' : '<span class="vn-lp-th' + (tone ? ' ' + tone : '') + '" aria-hidden="true"></span>';
  }
  function prodCard(x, season){
    const sub = [Number(x.retail) > 0 ? money(x.retail) : '', x.fabric || ''].filter(Boolean).join(' · ');
    const tag = carryTag(x);
    return '<button type="button" class="vn-lp-prod vn-g-row" data-sid="' + esc(x.id) + '">' + thumb(/^https:\/\//i.test(String(x.photoUrl || '')) ? x.photoUrl : '')
      + '<span class="vn-lp-tx"><b>' + esc(x.name || 'Untitled') + '</b><small>' + esc(sub || x.styleId || '') + '</small></span>'
      + (tag ? '<span class="vn-lp-tag">' + esc(tag) + '</span>' : '<span class="vn-lp-stage">' + esc(STAGE[x.status] || x.status || '') + '</span>') + '</button>';
  }
  function slotCard(s){
    const sub = [s.price ? '~' + money(s.price) : '', s.fabric || ''].filter(Boolean).join(' · ');
    const link = s.board && s.board.title ? 'Board: ' + s.board.title : s.concept && s.concept.name ? 'Concept: ' + s.concept.name : '';
    return '<button type="button" class="vn-lp-slot vn-g-row" data-slot="' + esc(s.id) + '">' + (s.photo ? thumb(s.photo) : '')
      + '<span class="vn-lp-tx"><b>' + esc(s.name) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + (link ? '<small class="vn-lp-ln">↗ ' + esc(link) + '</small>' : '') + '</span></button>';
  }
  function lineModel(season){
    const p = planOf(season) || {};
    const ds = drops(season);
    const prods = stylesIn(season), slots = openSlots(season);
    const ids = new Set(ds.map(d => d.id));
    const loose = prods.filter(x => !ids.has(x.lineDrop)).concat(slots.filter(x => !ids.has(x.drop)));
    const cols = ds.map(d => ({ id: d.id, label: dropLabel(d) }));
    if (loose.length || !cols.length) cols.push({ id: '', label: cols.length ? 'No drop yet' : 'This season' });
    const catSet = [];
    const addCat = c => { if (c && catSet.indexOf(c) < 0) catSet.push(c); };
    CATS.forEach(c => { if ((p.cats || {})[c] > 0) addCat(c); });
    prods.forEach(x => addCat(catOf(x))); slots.forEach(x => addCat(x.cat || 'Tops'));
    const order = c => { const i = CATS.indexOf(c); return i < 0 ? 99 : i; };
    catSet.sort((a, b) => order(a) - order(b));
    const inCol = (colId, x, isSlot) => { const d = isSlot ? x.drop : x.lineDrop; return colId ? d === colId : !ids.has(d); };
    const rows = catSet.map(c => {
      const ps = prods.filter(x => catOf(x) === c), ss = slots.filter(x => (x.cat || 'Tops') === c);
      const t = (p.cats || {})[c] || 0, n = ps.length + ss.length;
      return { cat: c, target: t, count: n, cells: cols.map(col => ({ col, prods: ps.filter(x => inCol(col.id, x)), slots: ss.filter(x => inCol(col.id, x, true)) })) };
    });
    return { season, p, ds, cols, rows, prods, slots };
  }
  const rowSub = r => r.target ? (r.count > r.target ? r.count + ' of ' + r.target + ' · ' + (r.count - r.target) + ' over' : r.count + ' of ' + r.target + (r.count < r.target ? ' · ' + (r.target - r.count) + ' to plan' : '')) : r.count + (r.count === 1 ? ' product' : ' products');
  function lineHtml(m){
    const legend = '<div class="vn-lp-legend"><span><i class="vn-lp-k-slot"></i>Slot, not a product yet</span><span><i class="vn-lp-k-prod"></i>Product</span>'
      + (m.prods.some(isCarry) ? '<span><em class="vn-lp-tag">From ' + esc((m.prods.find(isCarry).carriedFromSeason) || 'last season') + '</em>Carried over</span>' : '') + '</div>';
    // Desktop: the grid.
    const cols = 'grid-template-columns:150px repeat(' + m.cols.length + ', minmax(220px, 1fr))';
    let g = '<div class="vn-lp-grid" style="' + cols + '"><div></div>' + m.cols.map(c => '<div class="vn-lp-colh">' + esc(c.label) + '</div>').join('');
    m.rows.forEach(r => {
      const short = r.target && r.count < r.target;
      // "+ Add a slot" sits in the row's emptiest drop.
      let addAt = 0; r.cells.forEach((c, i) => { const n = c.prods.length + c.slots.length, b = r.cells[addAt].prods.length + r.cells[addAt].slots.length; if (n < b) addAt = i; });
      g += '<div class="vn-lp-cat"><b>' + esc(r.cat) + '</b><small class="' + (r.target && r.count > r.target ? 'warn' : '') + '">' + esc(rowSub(r)) + '</small></div>';
      r.cells.forEach((c, i) => {
        g += '<div class="vn-lp-cell">' + c.prods.map(x => prodCard(x, m.season)).join('') + c.slots.map(slotCard).join('')
          + (i === addAt ? '<div class="vn-lp-adds"><button type="button" class="vn-lp-add' + (short ? '' : ' quiet') + '" data-add="' + esc(r.cat) + '" data-drop="' + esc(c.col.id) + '">+ Add a slot</button>'
            + '<button type="button" class="vn-lp-add quiet vn-lp-co" data-co="' + esc(r.cat) + '" data-drop="' + esc(c.col.id) + '">↻ Carry over</button></div>' : '') + '</div>';
      });
    });
    g += '</div>';
    // Phone: one list per category, filtered by drop.
    const dropOk = x => !phoneDrop || x === phoneDrop;
    let ph = m.ds.length ? '<div class="vn-lp-chips" role="group" aria-label="Drop">' + [{ id: '', name: 'All drops' }].concat(m.ds).map(d => '<button type="button" data-chip="' + esc(d.id) + '"' + (phoneDrop === d.id ? ' class="on"' : '') + '>' + esc(d.name) + '</button>').join('') + '</div>' : '';
    m.rows.forEach(r => {
      const ps = [].concat(...r.cells.map(c => c.prods)).filter(x => dropOk(x.lineDrop || ''));
      const ss = [].concat(...r.cells.map(c => c.slots)).filter(x => dropOk(x.drop || ''));
      ph += '<div class="vn-lp-ph-h"><b>' + esc(r.cat) + '</b><small class="' + (r.target && r.count > r.target ? 'warn' : '') + '">' + esc(rowSub(r)) + '</small></div><div class="vn-lp-ph-list">'
        + ps.map(x => prodCard(x, m.season).replace('</button>', '<span class="vn-lp-dr">' + esc(dropName(m.season, x.lineDrop) || '') + '</span></button>')).join('')
        + ss.map(s => slotCard(s).replace('</button>', '<span class="vn-lp-dr">' + esc(dropName(m.season, s.drop) || '') + '</span></button>')).join('')
        + '<div class="vn-lp-adds"><button type="button" class="vn-lp-add quiet" data-add="' + esc(r.cat) + '" data-drop="' + esc(phoneDrop) + '">+ Add a slot</button>'
        + '<button type="button" class="vn-lp-add quiet vn-lp-co" data-co="' + esc(r.cat) + '" data-drop="' + esc(phoneDrop) + '">↻ Carry over</button></div></div>';
    });
    return '<div class="vn-lp-head"><span>The line</span><button type="button" class="vn-lp-edit" data-plan="1">Edit plan</button></div>' + legend
      + '<div class="vn-lp-desk">' + g + '</div><div class="vn-lp-phone">' + ph + '</div>';
  }
  function lineHost(){
    const pg = document.getElementById('page-dashboard'); if (!pg) return null;
    let el = $(':scope > .vn-lp', pg);
    if (!el) {
      el = document.createElement('div'); el.className = 'vn-lp'; el.id = 'vn-lp';
      el.addEventListener('click', onLineClick);
      el.addEventListener('contextmenu', ev => {
        const r = ev.target.closest('.vn-g-row'); if (!r || !el.contains(r)) return;
        ev.preventDefault(); VN.menu(r, rowMenu(r));
      });
    }
    const rest = $(':scope > .vn-pl-rest', pg);
    if (rest) { if (rest.previousElementSibling !== el) pg.insertBefore(el, rest); }
    else if (el.parentNode !== pg) pg.appendChild(el);
    return el;
  }
  function onLineClick(ev){
    const t = ev.target.closest('button'); if (!t) return;
    const season = lineSeason();
    if (t.dataset.sid) { call('openDp', t.dataset.sid); return; }
    if (t.dataset.slot) { slotSheet(season, t.dataset.slot); return; }
    if (t.dataset.add != null) { slotSheet(season, null, { cat: t.dataset.add, drop: t.dataset.drop || '' }); return; }
    if (t.dataset.co != null) { carryOver(season, { cat: t.dataset.co, drop: t.dataset.drop || '' }); return; }
    if (t.dataset.plan) { planSheet(season); return; }
    if (t.dataset.chip != null) { phoneDrop = t.dataset.chip; paintLine(true); }
  }
  /* Hold on a phone, right-click on a computer: the same short menu. */
  function rowMenu(r){
    const season = lineSeason();
    const toDrop = (setIt, cur) => drops(season).filter(d => d.id !== cur).map(d => ({ label: 'Move to ' + d.name, run: () => { setIt(d.id); reflow(); } }));
    if (r.dataset.sid) {
      const x = styleById(r.dataset.sid); if (!x) return [];
      return [{ label: 'Open', run: () => call('openDp', x.id) }].concat(toDrop(id => call('lpSetDrop', x.id, id), x.lineDrop));
    }
    const s = openSlots(season).find(v => v.id === r.dataset.slot); if (!s) return [];
    return [{ label: 'Open', run: () => slotSheet(season, s.id) }, { label: 'Make product', run: () => makeProduct(season, s.id) }]
      .concat(toDrop(id => call('lpSlotSave', season, { id: s.id, name: s.name, cat: s.cat, drop: id }), s.drop))
      .concat([{ label: 'Delete slot', danger: true, run: () => deleteSlot(season, s.id) }]);
  }
  function paintLine(force){
    const pg = document.getElementById('page-dashboard'); if (!pg) return;
    const season = (ST().currentPage || 'dashboard') === 'dashboard' ? lineSeason() : '';
    const on = H.classList.contains('vn-on') && planning(season);
    let el = $(':scope > .vn-lp', pg);
    if (!on) { if (el) el.remove(); if (pg.classList.contains('vn-lp-on')) pg.classList.remove('vn-lp-on'); return; }
    el = lineHost(); if (!el) return;
    const h = lineHtml(lineModel(season));
    if (force || el.__h !== h) { el.__h = h; el.innerHTML = h; }
    if (!pg.classList.contains('vn-lp-on')) pg.classList.add('vn-lp-on');
  }
  if (VN.gestures && VN.gestures.register) {
    VN.gestures.register({
      row: el => el.closest && el.closest('.vn-lp .vn-g-row'),
      id: r => r.dataset.sid || r.dataset.slot,
      menu: r => rowMenu(r)
    });
  }

  /* ── small form helpers ───────────────────────────────────────────────── */
  const fld = (label, inner, cls) => '<label class="vn-lp-row' + (cls ? ' ' + cls : '') + '"><span>' + esc(label) + '</span>' + inner + '</label>';
  const inp = (f, v, o) => '<input data-f="' + f + '" value="' + esc(v == null ? '' : v) + '"' + (o || '') + '>';
  const sel = (f, opts, v) => '<select data-f="' + f + '">' + opts.map(o => '<option value="' + esc(o[0]) + '"' + (o[0] === v ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select>';
  const seg = (f, opts, v) => '<div class="vn-lp-seg" role="group" data-seg="' + f + '">' + opts.map(o => '<button type="button" data-v="' + esc(o[0]) + '"' + (o[0] === v ? ' class="on"' : '') + '>' + esc(o[1]) + '</button>').join('') + '</div>';
  function wireSeg(body, f, onPick){
    const g = $('[data-seg="' + f + '"]', body); if (!g) return;
    g.addEventListener('click', ev => {
      const b = ev.target.closest('button[data-v]'); if (!b) return;
      $$('button', g).forEach(x => x.classList.toggle('on', x === b));
      onPick(b.dataset.v);
    });
  }
  const segVal = (body, f) => { const b = $('[data-seg="' + f + '"] button.on', body); return b ? b.dataset.v : ''; };
  const val = (body, f) => { const e = $('[data-f="' + f + '"]', body); return e ? e.value : ''; };
  function sheetAct(label){ const b = $('.vn-sheet-wrap .vn-sheet-act .vn-pri'); if (b) b.textContent = label; return b; }

  /* ── Plan a season ────────────────────────────────────────────────────── */
  function planSheet(season){
    const editing = !!(season && (planOf(season) || stylesIn(season).length));
    const choices = editing ? [] : nextSeasons();
    let cur = editing ? season : (choices[0] || '');
    const p = editing ? (planOf(season) || {}) : {};
    let ds = editing ? drops(season).map(d => Object.assign({}, d)) : defaultDrops(cur);
    if (editing && !ds.length) ds = [];
    const prev = () => { const sl = seasonList().filter(x => x !== cur && (fn('rpSeasonRank') ? window.rpSeasonRank(x) < window.rpSeasonRank(cur) : true)); return sl[0] || ''; };
    const body = document.createElement('div'); body.className = 'vn-lp-form';
    const dropRows = () => ds.map((d, i) => '<div class="vn-lp-row vn-lp-drop" data-i="' + i + '"><input data-dn="' + i + '" value="' + esc(d.name) + '" aria-label="Drop name">'
      + '<select data-dm="' + i + '" aria-label="Month"><option value="">Month</option>' + MONTHS.map(mo => '<option' + (mo === d.month ? ' selected' : '') + '>' + mo + '</option>').join('') + '</select>'
      + '<button type="button" class="vn-lp-x" data-rm="' + i + '" aria-label="Remove ' + esc(d.name) + '">✕</button></div>').join('');
    const counts = () => { const a = fn('rpActuals') ? window.rpActuals(cur) : { cats: {} }; return a.cats || {}; };
    function draw(){
      const now = editing ? counts() : {};
      body.innerHTML = (editing ? '' : '<p class="vn-lp-p">Set the shape of the line before any products exist. You can change every number later.</p>'
          + '<div class="vn-lp-sec">Season</div>' + seg('season', choices.map(c => [c, c]).concat([['other', 'Other…']]), cur) + (cur === '' || choices.indexOf(cur) < 0 ? '<div class="vn-lp-list">' + fld('Season', inp('other', choices.indexOf(cur) < 0 ? cur : '', ' placeholder="FW27" autocomplete="off" autocapitalize="characters"')) + '</div>' : ''))
        + '<div class="vn-lp-sec">Drops</div><div class="vn-lp-list">' + dropRows() + '<button type="button" class="vn-lp-row vn-lp-more" data-adddrop="1">+ Add a drop</button></div>'
        + '<div class="vn-lp-sec">Products per category</div><div class="vn-lp-list">'
        + CATS.map(c => fld(c + (now[c] ? ' · ' + now[c] + ' now' : ''), '<input type="number" min="0" inputmode="numeric" data-cat="' + esc(c) + '" value="' + ((p.cats || {})[c] || '') + '" placeholder="0">')).join('') + '</div>'
        + '<div class="vn-lp-tot"></div>'
        + '<div class="vn-lp-sec">Goals</div><div class="vn-lp-list">'
        + fld('Margin target', '<span class="vn-lp-unit"><input type="number" min="0" max="95" inputmode="decimal" data-f="margin" value="' + (p.targetMargin || '') + '" placeholder="65">%</span>')
        + fld('Sell-in goal', '<span class="vn-lp-unit">$<input type="number" min="0" inputmode="numeric" data-f="sellin" value="' + (p.sellIn || '') + '" placeholder="100000"></span>') + '</div>'
        + (!editing && prev() ? '<div class="vn-lp-note"><span>Start from ' + esc(prev()) + '? Fills the numbers from ' + esc(prev()) + '’s line. You still carry products over one at a time.</span><button type="button" class="vn-btn" data-from="1">Use ' + esc(prev()) + '</button></div>' : '');
      total();
    }
    function total(){
      const n = $$('[data-cat]', body).reduce((a, i) => a + (parseInt(i.value, 10) || 0), 0);
      const t = $('.vn-lp-tot', body); if (t) t.textContent = n ? n + (n === 1 ? ' product' : ' products') + ' in all' : '';
    }
    const readDrops = () => { ds.forEach((d, i) => { const n = $('[data-dn="' + i + '"]', body), m = $('[data-dm="' + i + '"]', body); if (n) d.name = n.value.trim() || d.name; if (m) d.month = m.value; }); };
    body.addEventListener('input', ev => { if (ev.target.dataset.cat != null) total(); if (ev.target.dataset.f === 'other') { cur = String(ev.target.value || '').replace(/\s+/g, '').toUpperCase(); sheetAct(cur ? 'Start ' + cur : 'Start'); } });
    body.addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.adddrop) { readDrops(); ds.push({ name: 'Drop ' + (ds.length + 1), month: '' }); keep(draw); }
      else if (b.dataset.rm != null) {
        readDrops();
        const d = ds[+b.dataset.rm];
        const used = d && d.id && (openSlots(cur).some(s => s.drop === d.id) || stylesIn(cur).some(x => x.lineDrop === d.id));
        if (used) { toast(d.name + ' still holds products or slots. Move them to another drop first.'); return; }
        ds.splice(+b.dataset.rm, 1); keep(draw);
      }
      else if (b.dataset.from) {
        const a = fn('rpActuals') ? window.rpActuals(prev()) : null, pp = planOf(prev()) || {};
        if (a) CATS.forEach(c => { const i = $('[data-cat="' + c + '"]', body); if (i) i.value = a.cats[c] || ''; });
        const m = $('[data-f="margin"]', body); if (m && !m.value && pp.targetMargin) m.value = pp.targetMargin;
        total();
      }
    });
    // Keep what was typed in the boxes across a redraw.
    function keep(f){
      const cats = {}; $$('[data-cat]', body).forEach(i => { cats[i.dataset.cat] = i.value; });
      const mg = val(body, 'margin'), si = val(body, 'sellin'), ot = val(body, 'other');
      f();
      Object.keys(cats).forEach(c => { const i = $('[data-cat="' + c + '"]', body); if (i) i.value = cats[c]; });
      const m = $('[data-f="margin"]', body); if (m) m.value = mg; const s = $('[data-f="sellin"]', body); if (s) s.value = si; const o = $('[data-f="other"]', body); if (o) o.value = ot;
      total(); wire();
    }
    function wire(){
      wireSeg(body, 'season', v => {
        readDrops();
        if (v === 'other') { cur = ''; keep(draw); sheetAct('Start'); const o = $('[data-f="other"]', body); if (o) o.focus(); return; }
        const wasDefault = JSON.stringify(ds.map(d => [d.name, d.month])) === JSON.stringify(defaultDrops(cur).map(d => [d.name, d.month]));
        cur = v; if (wasDefault) ds = defaultDrops(cur);
        keep(draw); sheetAct('Start ' + cur);
      });
    }
    function saveIt(){
      readDrops();
      const season2 = editing ? season : String(cur || val(body, 'other')).replace(/\s+/g, '').toUpperCase();
      if (!season2) { toast('Name the season first, like FW27'); return; }
      if (!editing && (planOf(season2) || stylesIn(season2).length)) { toast(season2 + ' is already on Line. Pick it from the season menu to edit its plan.'); return; }
      const cats = {}; $$('[data-cat]', body).forEach(i => { cats[i.dataset.cat] = i.value; });
      const r = call('lpSavePlan', { season: season2, cats, targetMargin: val(body, 'margin'), sellIn: val(body, 'sellin'), drops: ds });
      if (!r) { toast('Couldn’t save the plan'); return; }
      VN.closeSheet();
      if ((ST().currentPage || '') !== 'dashboard') { const n = document.querySelector('.sidebar .nav-item[data-page="dashboard"]'); if (n) n.click(); }
      reflow();
      toast(editing ? season2 + ' plan saved' : season2 + ' is on Line. Add slots for the products you have in mind.');
    }
    draw();
    VN.sheet(editing ? season + ' plan' : 'Plan a season', body, { action: { label: editing ? 'Save' : (cur ? 'Start ' + cur : 'Start'), run: saveIt } });
    wire();
  }

  /* ── A slot ───────────────────────────────────────────────────────────── */
  let fromBoardDone = null;      // the Boards answer waiting on this sheet
  function slotSheet(season, id, preset){
    preset = preset || {};
    const p = planOf(season);
    const s = id ? openSlots(season).find(x => x.id === id) || ((p && p.slots) || []).find(x => x.id === id) : null;
    if (id && !s) { toast('That slot isn’t on the plan any more'); return; }
    const isNew = !s;
    let season2 = season;
    const d = s ? Object.assign({}, s) : { name: preset.name || '', cat: preset.cat || 'Tops', drop: preset.drop || '', price: '', fabric: '', units: '', notes: preset.notes || '', photo: '', board: preset.board || null, concept: null };
    let photoPreview = s ? s.photo : (preset.photoPreview || '');
    const body = document.createElement('div'); body.className = 'vn-lp-form';
    function draw(){
      const ds = drops(season2);
      const seasons = preset.pickSeason ? [...new Set([season2].concat(seasonList().filter(x => planOf(x))))] : [];
      body.innerHTML = (s ? '<div class="vn-lp-kind"><span class="vn-lp-k-slot"></span>Slot · ' + esc([season2, d.cat, dropName(season2, d.drop)].filter(Boolean).join(' · ')) + '</div>' : '')
        + (photoPreview ? '<div class="vn-lp-photo"><img src="' + esc(photoPreview) + '" alt=""></div>' : '')
        + '<div class="vn-lp-list">'
        + fld('Working name', inp('name', d.name, ' placeholder="Long wool coat" autocomplete="off"'))
        + (seasons.length > 1 ? fld('Season', sel('season', seasons.map(x => [x, x]), season2)) : '')
        + fld('Category', sel('cat', CATS.map(c => [c, c]), d.cat))
        + (ds.length ? fld('Drop', sel('drop', [['', 'No drop yet']].concat(ds.map(x => [x.id, dropLabel(x)])), d.drop || '')) : '')
        + '</div><div class="vn-lp-sec">The idea</div><div class="vn-lp-list">'
        + fld('Target price', '<span class="vn-lp-unit">$<input type="number" min="0" inputmode="numeric" data-f="price" value="' + (d.price || '') + '" placeholder="Retail"></span>')
        + fld('Fabric idea', inp('fabric', d.fabric, ' placeholder="Wool melton, charcoal"'))
        + fld('Units', '<input type="number" min="0" inputmode="numeric" data-f="units" value="' + (d.units || '') + '" placeholder="Not set">')
        + '<label class="vn-lp-row vn-lp-ta"><span>Notes</span><textarea data-f="notes" rows="2" placeholder="Longer than last season, dropped shoulder">' + esc(d.notes || '') + '</textarea></label></div>'
        + '<div class="vn-lp-sec">Linked</div><div class="vn-lp-list">'
        + (!preset.photoPreview ? '<button type="button" class="vn-lp-row vn-lp-more" data-photo="1">' + (d.photo ? 'Change the photo' : '+ Add a sketch or photo') + '</button>' : '')
        + (d.board && d.board.id ? '<button type="button" class="vn-lp-row" data-board="1"><span>Board: ' + esc(d.board.title || 'Untitled') + '</span><i>Open ›</i></button>' : '')
        + (d.concept && d.concept.id ? '<button type="button" class="vn-lp-row" data-concept="open"><span>Concept: ' + esc(d.concept.name || '') + '</span><i>Open ›</i></button>'
          : (window.veniaConcepts ? '<button type="button" class="vn-lp-row vn-lp-more" data-concept="pick">+ Link a concept</button>' : ''))
        + '</div>'
        + (s ? '<p class="vn-lp-p small">Make product turns this slot into a Concept-stage product in ' + esc(season2) + ', with its name, price, fabric, photo and drop. The slot then shows as that product on Line.</p>' : '');
    }
    const read = () => {
      d.name = val(body, 'name').trim(); d.cat = val(body, 'cat') || d.cat; const dr = $('[data-f="drop"]', body); if (dr) d.drop = dr.value;
      d.price = val(body, 'price'); d.fabric = val(body, 'fabric'); d.units = val(body, 'units'); d.notes = val(body, 'notes');
      const se = $('[data-f="season"]', body); if (se) season2 = se.value;
    };
    // An existing slot saves each change as it's made (one record, its own fields).
    const saveNow = () => { if (isNew || !d.name) return; call('lpSlotSave', season2, Object.assign({ id: s.id }, { name: d.name, cat: d.cat, drop: d.drop, price: d.price, fabric: d.fabric, units: d.units, notes: d.notes, photo: d.photo, concept: d.concept })); };
    body.addEventListener('change', ev => {
      read();
      if (ev.target.dataset.f === 'season') { d.drop = ''; draw(); return; }
      if (!isNew && !d.name) { toast('A slot needs a name'); return; }
      saveNow();
      if (ev.target.dataset.f === 'cat' || ev.target.dataset.f === 'drop') { const k = $('.vn-lp-kind', body); if (k) k.innerHTML = '<span class="vn-lp-k-slot"></span>Slot · ' + esc([season2, d.cat, dropName(season2, d.drop)].filter(Boolean).join(' · ')); }
      paintLine();
    });
    body.addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.board && d.board) { VN.closeSheet(); if (fn('veniaOpenBoards')) window.veniaOpenBoards(d.board.id); }
      else if (b.dataset.concept === 'open' && d.concept && window.veniaConcepts) { VN.closeSheet(); window.veniaConcepts.open(d.concept.id); }
      else if (b.dataset.concept === 'pick' && window.veniaConcepts) {
        read();
        const list = (window.veniaConcepts.active() || []).filter(c => c && c.id);
        if (!list.length) { toast('No concepts yet. Make one in Brand › Concepts.'); return; }
        VN.menu(b, [{ head: 'Concept' }].concat(list.slice(0, 20).map(c => ({ label: c.name || 'Untitled', run: () => { d.concept = { id: c.id, name: c.name || '' }; saveNow(); draw(); } }))));
      }
      else if (b.dataset.photo) { read(); pickPhoto(url => { d.photo = url; photoPreview = url; saveNow(); draw(); paintLine(); }); }
    });
    function addIt(){
      read();
      if (!d.name) { toast('Give the slot a working name'); const n = $('[data-f="name"]', body); if (n) n.focus(); return; }
      const go = photo => {
        const r = call('lpSlotSave', season2, { name: d.name, cat: d.cat, drop: d.drop, price: d.price, fabric: d.fabric, units: d.units, notes: d.notes, photo: photo || d.photo || '', board: d.board, concept: d.concept });
        if (!r) { toast('Couldn’t add the slot'); return; }
        const done = fromBoardDone; fromBoardDone = null;
        VN.closeSheet();
        if (done) done({ ok: true, slotId: r.id, season: season2, name: r.name });
        reflow();
        toast(r.name + ' is on the ' + season2 + ' line as a slot');
      };
      if (preset.upload) { const b = sheetAct('Adding…'); if (b) b.disabled = true; preset.upload().then(go, () => go('')); }
      else go('');
    }
    draw();
    const more = s ? [{ label: 'Delete slot', danger: true, run: () => { VN.closeSheet(); deleteSlot(season2, s.id); } }] : null;
    VN.sheet(isNew ? 'New slot' : (d.name || 'Slot'), body, {
      action: isNew ? { label: 'Add slot', run: addIt } : { label: 'Make product', run: () => { read(); saveNow(); VN.closeSheet(); makeProduct(season2, s.id); } },
      more,
      onClose: () => { const f = fromBoardDone; fromBoardDone = null; if (f) f({ ok: false, cancelled: true }); }
    });
    if (isNew) setTimeout(() => { const n = $('[data-f="name"]', body); if (n && !n.value && !VN.isPhone()) n.focus(); }, 60);
  }
  function pickPhoto(done){
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*';
    i.addEventListener('change', () => {
      const f = i.files && i.files[0]; if (!f) return;
      if (!fn('veniaUploadBlob')) { toast('Photos can’t be uploaded here'); return; }
      toast('Uploading the photo…');
      window.veniaUploadBlob('slot-' + Date.now().toString(36), f, url => { if (url) done(url); else toast('The photo didn’t upload'); });
    });
    i.click();
  }
  function makeProduct(season, id){
    const st = call('lpSlotMake', season, id);
    if (!st) { toast('Couldn’t make the product'); return; }
    reflow();
    setTimeout(() => { call('openDp', st.id); toast(st.name + ' is a product now (' + st.styleId + '), at Concept'); }, 80);
  }
  function deleteSlot(season, id){
    const gone = call('lpSlotDelete', season, id);
    if (!gone) return;
    reflow();
    const undo = () => { call('lpSlotRestore', season, gone); reflow(); };
    if (VN.undoBar) VN.undoBar('Slot deleted: ' + gone.name, undo); else toast('Slot deleted: ' + gone.name);
  }

  /* ── Carry into a later season, one product ───────────────────────────── */
  const an = w => (/^[FHLMNRSX]/i.test(String(w || '')) ? 'an ' : 'a ') + w;
  /* o (Build 1052, from Line): { season, drop } fixes the season to the
     Line's and keeps you on Line afterwards instead of opening the copy. */
  function carry(styleId, o){
    o = o || {};
    const x = styleById(styleId); if (!x) return;
    const dm = document.getElementById('dp-more'); if (dm && dm.style.display !== 'none') dm.style.display = 'none';
    const seasons = o.season ? [o.season] : (call('lpCarrySeasons', styleId) || []);
    if (!seasons.length) { toast('There’s no later season to carry it into. Plan one on Line first.'); return; }
    let to = seasons.find(planning) || seasons[0], dropId = o.drop && drops(to).some(d => d.id === o.drop) ? o.drop : '';
    const body = document.createElement('div'); body.className = 'vn-lp-form';
    const bom = (((ST().bom || {})[x.id]) || []).length, pom = (((ST().pom || {})[x.id]) || []).length;
    let lc = 0; try { lc = fn('landedCost') ? window.landedCost(x) : 0; } catch(e){}
    const cws = (x.colorways || []).map(c => c && c.name).filter(Boolean);
    function draw(){
      const had = call('lpCarriedInto', x.id, to);
      const ds = drops(to);
      body.innerHTML = '<div class="vn-lp-who">' + thumb(/^https:\/\//i.test(String(x.photoUrl || '')) ? x.photoUrl : '') + '<span class="vn-lp-tx"><b>' + esc(x.name) + '</b><small>' + esc([x.season, catOf(x)].filter(Boolean).join(' · ')) + '</small></span></div>'
        + (seasons.length > 1 ? '<div class="vn-lp-sec">Season</div>' + seg('to', seasons.map(v => [v, v]), to) : '')
        + (had ? '<p class="vn-lp-p">' + esc(x.name) + ' is already in ' + esc(to) + ' as ' + esc(had.styleId || '') + '.</p>'
          : '<p class="vn-lp-p">Makes ' + esc(an(to)) + ' ' + esc(x.name) + ' in ' + esc(catOf(x)) + ', marked as a carry-over and linked back to the ' + esc(x.season || 'original') + ' one. This one product only.</p>'
            + (ds.length ? '<div class="vn-lp-sec">Drop</div>' + seg('drop', [['', 'No drop yet']].concat(ds.map(d => [d.id, dropLabel(d)])), dropId) : '')
            + '<div class="vn-lp-sec">Comes with it</div><div class="vn-lp-list">'
            + '<div class="vn-lp-row"><span>Materials list</span><i>' + (bom ? bom + (bom === 1 ? ' line' : ' lines') : 'None yet') + '</i></div>'
            + '<div class="vn-lp-row"><span>Measurements</span><i>' + (pom ? pom + (pom === 1 ? ' point' : ' points') : 'None yet') + '</i></div>'
            + '<div class="vn-lp-row"><span>Cost sheet</span><i>' + (lc > 0 ? money(lc) + ' landed' : 'None yet') + '</i></div>'
            + '<div class="vn-lp-row"><span>Colourways</span><i>' + esc(cws.length ? cws.join(', ') : 'None yet') + '</i></div></div>'
            + '<div class="vn-lp-sec">Stays with ' + esc(x.season || 'the original') + '</div><p class="vn-lp-p small">Samples, stock, orders, Shopify links and open tech pack issues.</p>');
      const b = sheetAct(had ? 'Open it' : 'Carry into ' + to);
      wireSeg(body, 'to', v => { to = v; dropId = ''; draw(); });
      wireSeg(body, 'drop', v => { dropId = v; });
      return b;
    }
    function go(){
      const had = call('lpCarriedInto', x.id, to);
      if (had) { VN.closeSheet(); call('closeDp'); setTimeout(() => call('openDp', had.id), 60); return; }
      const r = call('styleCarryInto', x.id, to, dropId);
      if (!r || !r.style) { toast('Couldn’t carry it over'); return; }
      VN.closeSheet();
      try { call('renderStyles'); } catch(e){}
      if (o.season) { reflow(); toast(r.existing ? x.name + ' is already in ' + to : x.name + ' is in ' + to + ' as ' + r.style.styleId + ', at Concept'); return; }
      call('closeDp');
      reflow();
      setTimeout(() => { call('openDp', r.style.id); toast(r.existing ? 'Already in ' + to : x.name + ' is in ' + to + ' as ' + r.style.styleId + ', at Concept'); }, 80);
    }
    VN.sheet('Carry into ' + to, body, { action: { label: 'Carry into ' + to, run: go },
      more: o.season ? [{ label: 'Pick another product', run: () => carryOver(o.season, { drop: o.drop || '', cat: o.cat || '' }) }] : null });
    draw();
    // The title follows the season picked.
    body.addEventListener('click', () => { const t = $('.vn-sheet-wrap .vn-sheet-title'); if (t) t.textContent = 'Carry into ' + to; });
  }

  /* ── Carry over, from Line (Build 1052) ───────────────────────────────
     Keeter, Dec 16: "add a carry over option. we should be able to carry
     over any style that is active". Lists every product that isn't archived
     and isn't already in this season, newest season first; tap one for the
     Carry into sheet above, fixed to this season. One product per tap. */
  const SEAS_LIMIT = 120;
  function carryOver(season, o){
    o = o || {};
    if (!season) { toast('Pick a season on Line first'); return; }
    const rank = fn('rpSeasonRank') || (() => 0);
    const all = (ST().styles || []).filter(x => x && x.status !== 'archived' && String(x.season || '').trim() !== season)
      .sort((a, b) => (rank(String(b.season || '').trim()) - rank(String(a.season || '').trim())) || String(a.name || '').localeCompare(String(b.name || '')));
    const cats = CATS.filter(c => all.some(x => catOf(x) === c));
    let q = '', cat = cats.indexOf(o.cat) >= 0 ? o.cat : '';
    const body = document.createElement('div'); body.className = 'vn-lp-form vn-lp-pick';
    body.innerHTML = '<input class="vn-lp-q" type="search" placeholder="Search products" aria-label="Search products" autocomplete="off">'
      + (cats.length > 1 ? '<div class="vn-lp-chips" role="group" aria-label="Category">' + [['', 'All']].concat(cats.map(c => [c, c])).map(c => '<button type="button" data-cat="' + esc(c[0]) + '"' + (c[0] === cat ? ' class="on"' : '') + '>' + esc(c[1]) + '</button>').join('') + '</div>' : '')
      + '<div class="vn-lp-picklist"></div>';
    const list = $('.vn-lp-picklist', body);
    function draw(){
      const words = q.toLowerCase().split(/\s+/).filter(Boolean);
      const hits = all.filter(x => (!cat || catOf(x) === cat) && words.every(w => [x.name, x.styleId, x.season, x.fabric, x.family].join(' ').toLowerCase().indexOf(w) >= 0));
      if (!all.length) { list.innerHTML = '<p class="vn-lp-p small">No other products to carry over yet.</p>'; return; }
      if (!hits.length) { list.innerHTML = '<p class="vn-lp-p small">No products match.</p>'; return; }
      let h = '', last = null;
      hits.slice(0, SEAS_LIMIT).forEach(x => {
        const sea = String(x.season || '').trim() || 'No season';
        if (sea !== last) { h += (last === null ? '' : '</div>') + '<div class="vn-lp-sec">' + esc(sea) + '</div><div class="vn-lp-list">'; last = sea; }
        const had = call('lpCarriedInto', x.id, season);
        h += '<button type="button" class="vn-lp-row vn-lp-pk" data-pk="' + esc(x.id) + '">' + thumb(/^https:\/\//i.test(String(x.photoUrl || '')) ? x.photoUrl : '')
          + '<span class="vn-lp-tx"><b>' + esc(x.name || 'Untitled') + '</b><small>' + esc([catOf(x), STAGE[x.status] || x.status || '', x.styleId || ''].filter(Boolean).join(' · ')) + '</small></span>'
          + (had ? '<i>In ' + esc(season) + '</i>' : '') + '</button>';
      });
      h += '</div>';
      if (hits.length > SEAS_LIMIT) h += '<p class="vn-lp-p small">Showing ' + SEAS_LIMIT + ' of ' + hits.length + '. Search to find the rest.</p>';
      list.innerHTML = h;
    }
    body.addEventListener('input', ev => { if (ev.target.classList.contains('vn-lp-q')) { q = ev.target.value; draw(); } });
    body.addEventListener('click', ev => {
      const c = ev.target.closest('button[data-cat]');
      if (c) { cat = c.dataset.cat; $$('button[data-cat]', body).forEach(b => b.classList.toggle('on', b === c)); draw(); return; }
      const r = ev.target.closest('button[data-pk]'); if (!r) return;
      const had = call('lpCarriedInto', r.dataset.pk, season);
      if (had) { VN.closeSheet(); setTimeout(() => call('openDp', had.id), 60); return; }
      carry(r.dataset.pk, { season, drop: o.drop || '', cat });
    });
    VN.sheet('Carry over into ' + season, body, {});
    draw();
    if (!VN.isPhone || !VN.isPhone()) setTimeout(() => { const i = $('.vn-lp-q', body); if (i) try { i.focus(); } catch(e){} }, 60);
  }

  /* ── From a board ─────────────────────────────────────────────────────── */
  function fromBoard(p){
    p = p || {};
    return new Promise(resolve => {
      const planned = seasonList().filter(planning);
      const season = lineSeason() && planning(lineSeason()) ? lineSeason() : (planned[0] || seasonList()[0] || '');
      if (!season) { resolve({ ok: false, message: 'Plan a season on Product › Line first, then add slots to it.' }); return; }
      const preview = /^https:\/\//i.test(String(p.source || '')) ? p.source : (/^data:image\//.test(String(p.image || '')) ? p.image : '');
      const nm = String(p.name || '').trim();
      const guess = /coat|jacket|blazer|vest|parka|cloak|cape|trench/i.test(nm) ? 'Outerwear' : /pant|jean|skirt|short|culotte|trouser/i.test(nm) ? 'Bottoms' : /dress/i.test(nm) ? 'Dresses' : /hat|belt|bag|scarf/i.test(nm) ? 'Accessories' : 'Tops';
      fromBoardDone = null;
      slotSheet(season, null, {
        name: nm, notes: String(p.notes || '').slice(0, 600), cat: guess, pickSeason: true, photoPreview: preview,
        board: p.boardId ? { id: String(p.boardId), title: String(p.board || '') } : null,
        upload: () => fn('veniaBoardsPhoto') ? window.veniaBoardsPhoto(p, 'board-slot-' + Date.now().toString(36)) : Promise.resolve('')
      });
      fromBoardDone = resolve;
    });
  }

  VN.linePlan = {
    paint: () => { try { paintLine(); } catch(e){ console.warn('[VN lineplan] line', e); } },
    planning, openSlots, planSheet, slotSheet, carry, carryOver, fromBoard,
    newSlot: season => slotSheet(season, null, {})
  };
  VN.schedule();
})();
