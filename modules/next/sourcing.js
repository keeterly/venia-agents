/* VENIA OS next design: Sourcing (screen key 'src'), Build 758.
   Presentation only. Nothing here writes STATE, calls save() or keeps storage
   of its own. It registers 'src' again (over the frame's quick config) with
   the same views, and draws "To order" as one list:
   - one headline (what to order, in yards, and what it costs), not tiles;
   - each fabric one row, its figures in yards like the headline (a fabric
     bought by the metre shows its own unit too, in the read view);
   - a row opens a read view: the figures, the styles and runs it is used in
     (read only), and the two classic buttons, Order fabric (poOrderFabric)
     and Open fabric (openMatModal);
   - the classic notes and "how it is counted" follow the list.
   The rows come from fnRows(), the reader the classic page draws from; the
   classic page stays in the DOM, hidden, and keeps drawing itself.
   Build 778: "how much of each fabric to order" in one table (needed =
   amount per piece x pieces, on hand, on order, to order, lead time), each
   fabric in the unit it is bought in; one "Next step" panel above it (the
   look of Sales 776 / Product 777) whose button calls the classic handler
   on a tap; the open fabric orders listed, each opening its classic PO;
   Samples and quotes as a fourth view; one plain line on each material and
   supplier card. Still nothing written. */
(function(){
  'use strict';
  if (!window.VN || window.__vnSourcing) return;
  window.__vnSourcing = true;
  const VN = window.VN, $ = VN.$, $$ = VN.$$, esc = VN.esc;
  const fn = name => typeof window[name] === 'function' ? window[name] : null;
  const call = (name, ...a) => { const f = fn(name); if (f) { try { return f.apply(window, a); } catch(e){ console.warn('[VN sourcing]', name, e); } } };
  const scr = () => document.getElementById('cp-screen-src');
  const tabOn = t => { const s = scr(); const el = s && $('.ag-nav-item[data-tab="' + t + '"]', s); return !!(el && el.classList.contains('active')); };

  VN.module('src', {
    title: 'Sourcing',
    views: [
      { label: 'To order', nav: 'needs' },
      { label: 'Materials', nav: 'materials' },
      { label: 'Suppliers', nav: 'suppliers' },
      { label: 'Samples', nav: 'asks', badge: () => { try { const n = window.srcCounts().hot; return n ? (n > 9 ? '9+' : String(n)) : ''; } catch(e){ return ''; } } }
    ],
    // Build 778: every add is one tap from any view (the classic handlers),
    // and all purchase orders (Product > Production) stay one tap away.
    more: [
      { label: 'Add material', go: () => call('openMatModal'), when: () => !tabOn('materials') },
      { label: 'Add supplier', go: () => call('openVendorModal'), when: () => !tabOn('suppliers') },
      { label: 'Ask a supplier for a sample or quote', go: () => call('srcAskOpen'), when: () => !tabOn('asks') },
      '-',
      { label: 'All purchase orders', go: () => { call('cpGoto', 'plm'); setTimeout(() => call('goTo', 'production'), 60); }, when: () => fn('goTo') && fn('cpGoto') }
    ],
    home(){ setTimeout(() => { VN.clickNav('src', 'needs'); VN.schedule(); }, 60); },
    after: paint
  });

  /* ── numbers, in one unit ─────────────────────────────────────────────── */
  const num = n => { const r = Math.round((n || 0) * 10) / 10; return r.toLocaleString('en-US', { maximumFractionDigits: 1 }); };
  const money = n => '$' + Math.round(n || 0).toLocaleString('en-US');
  const unitWord = u => { try { return fnUnitWord(u); } catch(e){ return String(u || ''); } };
  function rows(){
    if (typeof window.fnRows !== 'function') return null;
    try { return window.fnRows(); } catch(e){ return null; }
  }

  /* ── Build 778 helpers ────────────────────────────────────────────────── */
  const isLen = u => { try { return !!fnUnitKey(u); } catch(e){ return false; } };
  /* qty in the fabric's own unit (what the mill sells it in), with yards as
     a small second figure when that unit is another length. */
  function own(qty, unit){
    const u = unitWord(unit);
    const main = num(qty) + (u ? ' ' + u : '');
    let yd = '';
    if (u && u !== 'yd' && isLen(unit)) { try { const y = fnToYd(qty, unit); if (y != null) yd = num(y) + ' yd'; } catch(e){} }
    return { main, yd };
  }
  const vendorOf = m => {
    const vs = (window.STATE && STATE.vendors) || [];
    return (m.vendorId && vs.find(v => v && v.id === m.vendorId))
      || vs.find(v => v && v.name && String(v.name).trim().toLowerCase() === String(m.supplier || '').trim().toLowerCase()) || null;
  };
  /* Lead time: the material's own, else its supplier's usual. */
  function leadOf(m){
    const d = parseInt(m.leadDays, 10);
    if (d > 0) return { days: d, from: 'material' };
    const v = vendorOf(m), vd = v ? parseInt(v.lead, 10) : 0;
    return vd > 0 ? { days: vd, from: 'supplier' } : null;
  }
  const leadTxt = l => l ? l.days + ' days' : '';
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
  /* What a row still needs before its numbers or its order can be trusted. */
  function missing(r){
    const out = [];
    if (r.vendor) return out;
    if (r.noUnit) out.push('no unit, read as yd');
    if (!(r.cost > 0) && (r.need > 0 || r.toOrder > 0)) out.push('no price');
    if (r.e.noUse.length) out.push(plural(r.e.noUse.length, 'product has', 'products have') + ' no amount per piece');
    return out;
  }
  /* Open fabric POs (read only), newest first. */
  function fabricPos(matId){
    const pos = ((window.STATE && STATE.pos) || []).filter(po => po && po.type === 'fabric' && ['received', 'cancelled'].indexOf(po.status) < 0 && (!matId || po.materialId === matId));
    return pos.slice().sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }
  const matById = id => ((window.STATE && STATE.materials) || []).find(m => m && m.id === id) || null;
  const STATUS = { draft: 'Draft, not placed', placed: 'Placed', confirmed: 'Confirmed', production: 'Being made', shipped: 'On its way', partial: 'Part received' };
  const statusTxt = s => STATUS[s] || (s ? String(s).charAt(0).toUpperCase() + String(s).slice(1) : 'Open');

  function headline(rs){
    const ours = rs.filter(r => !r.vendor);
    const toYd = ours.reduce((a, r) => a + (r.toOrderYd || 0), 0);
    const needYd = ours.reduce((a, r) => a + (r.needYd || 0), 0);
    const cost = ours.reduce((a, r) => a + r.toOrder * r.cost, 0);
    const noCost = ours.filter(r => !(r.cost > 0) && (r.need > 0 || r.toOrder > 0)).length;
    const n = ours.filter(r => r.need > 0).length, short = ours.filter(r => r.toOrder > 0).length;
    const sub = [];
    if (cost > 0) sub.push('About ' + money(cost) + (noCost ? ', not counting ' + noCost + ' without a price' : ''));
    // Build 823: the rows below give each fabric's need; the line says only the total cost.
    if (!sub.length && short) sub.push(plural(short, 'fabric', 'fabrics') + ' short');
    return '<div class="vn-src-head"><b>' + (toYd > 0 ? num(toYd) + ' yd to order' : 'Nothing to order') + '</b><span>' + esc(sub.join(' · ')) + '</span></div>';
  }

  /* ── one next step ────────────────────────────────────────────────────── */
  function nextStep(rs){
    const ours = rs.filter(r => !r.vendor);
    const ready = ours.find(r => r.toOrder > 0 && r.cost > 0 && !r.noUnit);
    if (ready) {
      const l = leadOf(ready.m), q = own(ready.toOrder, ready.unit);
      const sub = [ready.m.supplier ? 'From ' + ready.m.supplier : 'No supplier yet', 'about ' + money(ready.toOrder * ready.cost), l ? 'takes about ' + leadTxt(l) + ' to arrive' : 'no lead time saved'].join(' · ');
      return { text: 'Order ' + q.main + ' of ' + (ready.m.name || 'this fabric'), sub, label: 'Order it', run: () => { call('poOrderFabric', ready.m.id); VN.schedule(); } };
    }
    const gap = ours.find(r => r.toOrder > 0);
    if (gap) {
      const what = gap.noUnit && !(gap.cost > 0) ? 'unit and price' : gap.noUnit ? 'unit' : 'price';
      return { text: 'Add the ' + what + ' for ' + (gap.m.name || 'this fabric'), sub: 'It is short ' + own(gap.toOrder, gap.unit).main + '. With a ' + what + ' the order and its cost add up.', label: 'Add ' + what, run: () => call('openMatModal', gap.m.id) };
    }
    const dr = fabricPos().find(po => po.status === 'draft');
    if (dr) {
      const m = matById(dr.materialId);
      return { text: 'Place the draft order for ' + ((m && m.name) || 'a fabric'), sub: 'It is counted as on order but the supplier does not have it yet.', label: 'Open the order', run: () => call('poOpenModal', dr.id) };
    }
    const nu = ours.find(r => r.e.noUse.length);
    if (nu) return { text: 'Say how much ' + (nu.m.name || 'this fabric') + ' one piece uses', sub: plural(nu.e.noUse.length, 'product uses', 'products use') + ' it with no amount per piece, so nothing adds up for ' + (nu.e.noUse.length === 1 ? 'it' : 'them') + ' yet.', label: 'See which', run: () => openFabric(nu.m.id) };
    return { text: 'Every fabric is covered', sub: 'On hand and on order cover open production.' };
  }
  function nextPanel(n){
    return '<div class="vn-src-next"><div class="vn-src-next-t"><span>Next step</span><b>' + esc(n.text) + '</b>' + (n.sub ? '<small>' + esc(n.sub) + '</small>' : '') + '</div>'
      + (n.run ? '<button type="button" class="vn-src-next-b" data-act="next">' + esc(n.label) + '</button>' : '') + '</div>';
  }

  /* ── the table: one row a fabric ──────────────────────────────────────── */
  const cell = (label, v, cls) => '<span class="vn-src-c' + (cls ? ' ' + cls : '') + '" data-l="' + esc(label) + '">' + v + '</span>';
  const dash = '<i class="vn-src-mute">—</i>';
  function rowHtml(r, i){
    const m = r.m, l = leadOf(m), miss = missing(r);
    const sub = [m.supplier || 'No supplier', r.cost > 0 ? '$' + r.cost.toFixed(2) + ' / ' + unitWord(r.unit) : ''].filter(Boolean).join(' · ');
    let to;
    if (r.vendor) to = '<span class="vn-src-mute">Factory buys</span>';
    else if (r.toOrder > 0) to = '<b class="short">' + esc(own(r.toOrder, r.unit).main) + '</b>';
    else if (r.need > 0 && !r.e.noUse.length) to = '<b class="ok">Covered</b>';
    else to = dash;
    const oo = r.oo.qty > 0 ? esc(own(r.oo.qty, r.unit).main) + (r.oo.draft > 0 ? '<small>' + (r.oo.draft >= r.oo.qty ? 'draft' : num(r.oo.draft) + ' in draft') + '</small>' : '') : dash;
    // Phone: one plain line of the figures under the name.
    const line = [r.need > 0 ? 'need ' + own(r.need, r.unit).main : '', r.onHand > 0 ? num(r.onHand) + ' on hand' : '', r.oo.qty > 0 ? num(r.oo.qty) + ' on order' + (r.oo.draft > 0 ? ' (draft)' : '') : '', l ? l.days + ' days to arrive' : ''].filter(Boolean).join(' · ');
    return '<button type="button" class="vn-src-tr" data-i="' + i + '">'
      + '<span class="vn-src-nm"><b>' + esc(m.name || 'Fabric') + '</b><small>' + esc(sub) + '</small>'
      + (miss.length ? '<small class="vn-src-miss">' + esc(miss.join(' · ')) + '</small>' : '')
      + (line ? '<small class="vn-src-line">' + esc(line) + '</small>' : '') + '</span>'
      + cell('Needed', r.need > 0 ? esc(own(r.need, r.unit).main) : (r.e.noUse.length ? '<i class="vn-src-mute">not yet</i>' : dash))
      + cell('On hand', r.onHand > 0 ? esc(own(r.onHand, r.unit).main) : dash)
      + cell('On order', oo)
      + cell('To order', to, 'vn-src-to')
      + cell('Lead time', l ? esc(leadTxt(l)) : '<i class="vn-src-mute">not set</i>', 'vn-src-lead')
      + '<i class="vn-src-chev" aria-hidden="true"></i></button>';
  }
  function tableHtml(rs){
    return '<div class="vn-list vn-src-table"><div class="vn-src-th" aria-hidden="true"><span>Fabric</span><span>Needed</span><span>On hand</span><span>On order</span><span>To order</span><span>Lead time</span><i></i></div>'
      + rs.map(rowHtml).join('') + '</div>';
  }
  function posHtml(){
    const pos = fabricPos(); if (!pos.length) return '';
    return '<div class="vn-src-h">Fabric orders</div><div class="vn-list vn-src-pos">' + pos.map(po => {
      const m = matById(po.materialId), u = unitWord(po.unit || (m && m.unit) || 'yd');
      const sub = [po.vendor || (m && m.supplier) || '', po.total > 0 ? money(po.total) : '', po.id].filter(Boolean).join(' · ');
      return '<button type="button" class="vn-row" data-po="' + esc(po.id) + '"><span class="vn-src-nm"><b>' + esc(((m && m.name) || 'Fabric') + ', ' + num(parseFloat(po.qty) || 0) + ' ' + u) + '</b><small>' + esc(sub) + '</small></span>'
        + '<span class="vn-rt' + (po.status === 'draft' ? ' vn-src-draft' : '') + '">' + esc(statusTxt(po.status)) + '</span><i class="vn-src-chev" aria-hidden="true"></i></button>';
    }).join('') + '</div>';
  }
  function notesHtml(){
    const box = document.getElementById('src-needs'); if (!box) return '';
    // Build 823 (design rules): the classic "Check before you order" notes are
    // each already on their fabric's row (no price, no unit, no amount per
    // piece, draft orders), so they are not listed again. How it is counted
    // sits behind ⓘ.
    const how = ['Needed is the amount one piece uses (with waste) times the pieces still to make on open runs and orders. Each fabric is in the unit it is bought in; the total above is in yards.']
      .concat($$(':scope > .fn-how', box).map(p => p.innerHTML));
    return '<details class="vn-src-how"><summary><span class="vn-src-i" aria-hidden="true">ⓘ</span> How this is counted</summary>' + how.map((t, i) => '<p>' + (i ? t : esc(t)) + '</p>').join('') + '</details>';
  }
  function emptyHtml(){
    const has = ((window.STATE && STATE.materials) || []).length > 0;
    return '<div class="vn-src-empty"><b>' + (has ? 'No production needs fabric yet' : 'Nothing to order yet') + '</b>'
      + '<p>Here you see how much of each fabric to buy for the pieces you are making.</p>'
      + '<ol class="vn-src-first">'
      + '<li><b>Add a fabric</b><span>Its supplier, price and how long it takes to arrive.</span></li>'
      + '<li><b>Say how much one piece uses</b><span>In the product\'s materials list, with any waste.</span></li>'
      + '<li><b>Start a production run</b><span>Amount per piece times pieces adds up here, less what you have.</span></li>'
      + '</ol><div class="vn-src-empty-b"><button type="button" class="vn-pri" data-act="add">+ Add material</button>'
      + '<button type="button" class="vn-src-ghost" data-act="sup">+ Add supplier</button></div></div>';
  }

  let last = null, nxt = null;   // the rows the list was drawn from, and the next step
  function paintNeeds(){
    const pane = $('#cp-screen-src .src-pane[data-pane="needs"]'); if (!pane) return;
    let host = $(':scope > .vn-src-needs', pane);
    if (!host) {
      host = document.createElement('div'); host.className = 'vn-src-needs';
      host.addEventListener('click', ev => {
        if (ev.target.closest('[data-act="add"]')) { call('openMatModal'); return; }
        if (ev.target.closest('[data-act="sup"]')) { call('openVendorModal'); return; }
        if (ev.target.closest('[data-act="next"]')) { if (nxt && nxt.run) nxt.run(); return; }
        const p = ev.target.closest('[data-po]'); if (p) { call('poOpenModal', p.dataset.po); return; }
        const b = ev.target.closest('.vn-src-tr'); if (!b || !last) return;
        const r = last[+b.dataset.i]; if (r) openFabric(r.m.id);
      });
      pane.insertBefore(host, pane.firstChild);
    }
    const d = rows();
    if (!d) { if (host.__h !== '') { host.__h = ''; host.innerHTML = ''; } pane.classList.remove('vn-src-on'); return; }
    last = d.rows;
    let h;
    // Build 768: Goods batches' short materials first, in their own units
    // (modules/goods/goods.js; '' while Goods is off). Its buttons call
    // goodsOpenBatch / goodsMarkReceived, Goods' own handlers, on a tap.
    let gd = ''; try { gd = typeof window.goodsToBuyHtml === 'function' ? (window.goodsToBuyHtml() || '') : ''; } catch(e){ gd = ''; }
    if (!d.rows.length) { nxt = null; h = gd ? gd : emptyHtml(); }
    else { nxt = nextStep(d.rows); h = gd + nextPanel(nxt) + headline(d.rows) + tableHtml(d.rows) + posHtml() + notesHtml(); }
    if (host.__h !== h) { const open = !!$('.vn-src-how[open]', host); host.__h = h; host.innerHTML = h; if (open) { const dd = $('.vn-src-how', host); if (dd) dd.open = true; } }
    if (!pane.classList.contains('vn-src-on')) pane.classList.add('vn-src-on');
  }

  /* ── the read view ────────────────────────────────────────────────────── */
  function fact(label, qty, unit, opts){
    opts = opts || {};
    if (!(qty > 0)) return '<div class="vn-row vn-src-fact"><span>' + esc(label) + (opts.hint ? '<small>' + esc(opts.hint) + '</small>' : '') + '</span><span class="vn-rt">' + esc(opts.none || '—') + '</span></div>';
    const v = own(qty, unit);
    const sm = [v.yd, opts.extra].filter(Boolean).join(' · ');
    return '<div class="vn-row vn-src-fact"><span>' + esc(label) + (opts.hint ? '<small>' + esc(opts.hint) + '</small>' : '') + '</span><span class="vn-rt' + (opts.tone ? ' ' + opts.tone : '') + '"><b>' + esc(v.main) + '</b>'
      + (sm ? '<small>' + esc(sm) + '</small>' : '') + '</span></div>';
  }
  function fabricHtml(r){
    const m = r.m, u = r.unit, l = leadOf(m);
    let h = '<div class="vn-src-sub">' + esc([m.supplier || 'No supplier', r.cost > 0 ? '$' + r.cost.toFixed(2) + ' / ' + unitWord(u) : 'no price on file'].join(' · ')) + '</div>';
    if (r.noUnit) h += '<div class="vn-src-warn">No unit saved in Sourcing, so it is read as yards. Open the fabric to set it.</div>';
    h += '<div class="vn-list">'
      + fact('Needed', r.need, u, { hint: 'for open production runs and orders' })
      + fact('On hand', r.onHand, u)
      + fact('On order', r.oo.qty, u, { extra: r.oo.draft > 0 ? (r.oo.draft >= r.oo.qty ? 'draft, not placed' : num(r.oo.draft) + ' ' + unitWord(u) + ' in draft') : '' })
      + (r.vendor ? '<div class="vn-row vn-src-fact"><span>To order</span><span class="vn-rt">The factory buys it</span></div>'
        : fact('To order', r.toOrder, u, { tone: 'short', none: r.need > 0 ? 'Covered' : '—', extra: r.toOrder > 0 && r.cost > 0 ? 'about ' + money(r.toOrder * r.cost) : '' }))
      + '<div class="vn-row vn-src-fact"><span>Lead time' + (l && l.from === 'supplier' ? '<small>the supplier\'s usual</small>' : '') + '</span><span class="vn-rt"><b>' + esc(l ? leadTxt(l) : 'Not set') + '</b></span></div>'
      + '</div>';
    const lines = r.e.lines.slice().sort((a, b) => b.qty - a.qty);
    h += '<div class="vn-sec">Used in</div>';
    if (lines.length) {
      h += '<div class="vn-list vn-src-used">' + lines.map(ln => {
        const per = ln.converted ? num(ln.perRaw) + ' ' + unitWord(ln.unitRaw) : num(ln.per) + ' ' + unitWord(u);
        // Build 823: a run whose product is no longer on file reads by the
        // product named on the run itself, not by its code.
        const gone = !ln.styleId && ln.poId && String(ln.label).indexOf(ln.poId) >= 0;
        const nm = gone ? (runName(ln.poId) || 'A product no longer in the line') : ln.label;
        const what = [gone ? 'No longer in the line' : (ln.kind === 'run' ? 'Production run' : 'On an order'), ln.placement].filter(Boolean).join(' · ');
        return '<div class="vn-row"><span class="vn-src-nm"><b>' + esc(nm) + '</b>' + (what ? '<small>' + esc(what) + '</small>' : '') + '</span>'
          + '<span class="vn-rt"><b>' + esc(own(ln.qty, u).main) + '</b><small>' + esc(plural(ln.units, 'piece', 'pieces') + ' × ' + per + (ln.waste ? ' + ' + num(ln.waste) + '% waste' : '')) + '</small></span></div>';
      }).join('') + '</div>';
    } else h += '<div class="vn-src-note">No open run or order uses it with an amount per piece yet.</div>';
    const noUseNames = r.e.noUse.map(lbl => { const mm = /^(?:Production run|Run)\s+(PO-[A-Z0-9]+)$/.exec(String(lbl)); return mm ? (runName(mm[1]) || lbl) : lbl; }).filter((v, i, a) => a.indexOf(v) === i);
    if (r.e.noUse.length) h += '<div class="vn-src-warn">No amount per piece on ' + esc(noUseNames.join(', ')) + ', so ' + (r.e.noUse.length === 1 ? 'it adds' : 'they add') + ' nothing above. Add it in the product\'s materials list.</div>';
    if (r.booked > 0) {
      const who = r.e.bookedLines.map(ln => ln.label + ' ' + ln.units + 'u').filter((v, i, a) => a.indexOf(v) === i).join(', ');
      h += '<div class="vn-sec">Not on a run yet</div><div class="vn-src-note">Plan production still has ' + esc(who) + ' to plan, which would need about ' + esc(own(r.booked, u).main) + ' more. It isn\'t in To order.</div>';
    }
    const pos = fabricPos(m.id);
    if (pos.length) {
      h += '<div class="vn-sec">Fabric orders</div><div class="vn-list vn-src-acts">' + pos.map(po => '<button type="button" class="vn-row" data-po="' + esc(po.id) + '"><span class="vn-src-nm"><b>'
        + esc(num(parseFloat(po.qty) || 0) + ' ' + unitWord(po.unit || u)) + '</b><small>' + esc([po.vendor || '', po.total > 0 ? money(po.total) : '', po.id].filter(Boolean).join(' · ')) + '</small></span><span class="vn-rt' + (po.status === 'draft' ? ' vn-src-draft' : '') + '">' + esc(statusTxt(po.status)) + '</span><i class="vn-src-chev"></i></button>').join('') + '</div>';
    }
    // Build 823: Edit is in the sheet's "…"; a row here only when something is missing.
    if (!r.vendor && (r.noUnit || !(r.cost > 0))) h += '<div class="vn-list vn-src-acts"><button type="button" class="vn-row" data-act="open">' + esc('Add ' + (r.noUnit && !(r.cost > 0) ? 'unit and price' : r.noUnit ? 'unit' : 'price')) + '<i class="vn-src-chev"></i></button></div>';
    return h;
  }
  function runName(poId){
    const po = ((window.STATE && STATE.pos) || []).find(p => p && p.id === poId); if (!po) return '';
    let nm = String((((po.items || [])[0]) || {}).name || po.styleName || '').trim();
    const mm = /^([A-Z]{2,}-[A-Z0-9-]+)\s+(.+)$/.exec(nm); if (mm) nm = mm[2];
    return nm;
  }
  /* Build 823: a material nothing needs right now gets the same sheet, with
     what is on file and Edit in "…". */
  function plainMatHtml(m){
    const l = leadOf(m), cost = parseFloat(m.costPerUnit) || 0, u = unitWord(m.unit || '');
    const row = (k, v) => v ? '<div class="vn-row vn-src-fact"><span>' + esc(k) + '</span><span class="vn-rt"><b>' + esc(v) + '</b></span></div>' : '';
    let h = '<div class="vn-src-sub">' + esc([m.type || '', m.supplier || 'No supplier'].filter(Boolean).join(' · ')) + '</div>';
    h += '<div class="vn-list">' + row('Price', cost > 0 ? '$' + cost.toFixed(2) + (u ? ' / ' + u : '') : 'Not set') + row('Lead time', l ? leadTxt(l) : 'Not set')
      + row('Width', m.width || '') + row('Minimum order', m.moq ? String(m.moq) : '') + row('Content', m.content || '') + '</div>';
    h += '<div class="vn-src-note">No open run or order uses it right now.</div>';
    return h;
  }
  function openMaterial(id){
    const d = rows(); const r = d && d.rows.find(x => x.m.id === id);
    if (r) { openFabric(id); return; }
    const m = matById(id); if (!m) { call('openMatModal', id); return; }
    VN.sheet(m.name || 'Material', plainMatHtml(m), { more: [{ label: 'Edit material', run: () => { VN.closeSheet(); call('openMatModal', id); } }] });
  }
  function openFabric(id){
    const d = rows(); const r = d && d.rows.find(x => x.m.id === id); if (!r) return;
    // Same handlers as the classic row's two buttons, and the classic PO.
    const opts = r.vendor ? {} : { action: { label: 'Order this material', run: () => { VN.closeSheet(); call('poOrderFabric', id); VN.schedule(); } } };
    opts.more = [{ label: 'Edit material', run: () => { VN.closeSheet(); call('openMatModal', id); } }];
    const body = VN.sheet(r.m.name || 'Fabric', fabricHtml(r), opts);
    body.addEventListener('click', ev => {
      const p = ev.target.closest('[data-po]'); if (p) { const po = p.dataset.po; VN.closeSheet(); call('poOpenModal', po); return; }
      const a = ev.target.closest('[data-act="open"]'); if (!a) return;
      VN.closeSheet(); call('openMatModal', id);
    });
  }

  /* ── Build 778: one plain line on each material and supplier card ──────
     The card's own stock block (an on-hand box, short / no-usage lines and
     an order button) repeats To order in 10px red; it is hidden by CSS and
     still in the material's own panel (Stock). Tapping the card opens the
     material, as before. Only changes the DOM when the line differs. */
  function tag(card, cls, text, tone){
    let t = $(':scope > .' + cls, card);
    if (!text) { if (t) t.remove(); return; }
    if (!t) { t = document.createElement('div'); t.className = cls; card.appendChild(t); }
    const c = cls + (tone ? ' ' + tone : '');
    if (t.className !== c) t.className = c;
    if (t.textContent !== text) t.textContent = text;
  }
  function paintMaterials(){
    const grid = document.getElementById('mat-grid'); if (!grid) return;
    if (!grid.__vnTap) {
      grid.__vnTap = true;
      grid.addEventListener('click', ev => {
        const c = ev.target.closest('.mat-card'); if (!c || ev.target.closest('button, a, .mat-swatch[onclick], [onclick^="lbOpen"]')) return;
        const id = (/openMatModal\('([^']+)'\)/.exec(c.getAttribute('onclick') || '') || [])[1]; if (!id) return;
        ev.stopPropagation(); ev.preventDefault(); openMaterial(id);
      }, true);
    }
    const types = {}; ((window.STATE && STATE.materials) || []).forEach(m => { if (m && m.type) types[m.type] = 1; });
    const one = Object.keys(types).length <= 1;
    const pg = grid.closest('.src-pane') || grid.parentElement;
    if (pg && pg.classList.contains('vn-src-onetype') !== one) pg.classList.toggle('vn-src-onetype', one);
    const d = rows(); const by = {}; ((d && d.rows) || []).forEach(r => { by[r.m.id] = r; });
    $$('.mat-card', grid).forEach(c => {
      const id = (/openMatModal\('([^']+)'\)/.exec(c.getAttribute('onclick') || '') || [])[1]; if (!id) return;
      const r = by[id];
      let t = '', tone = '';
      if (r) {
        if (r.vendor) t = 'The factory buys it';
        else if (r.toOrder > 0) { t = 'To order ' + own(r.toOrder, r.unit).main; tone = 'short'; }
        else if (r.need > 0 && !r.e.noUse.length) { t = 'Covered for production'; tone = 'ok'; }
        else if (r.e.noUse.length) { t = 'No amount per piece'; tone = 'warn'; }
      }
      tag(c, 'vn-src-mline', t, tone);
    });
  }
  function vendorHtml(v, line){
    const row = (k, val, raw) => val ? '<div class="vn-row vn-src-fact"><span>' + esc(k) + '</span><span class="vn-rt">' + (raw ? val : esc(val)) + '</span></div>' : '';
    const region = typeof window.vendorRegion === 'function' ? window.vendorRegion(v) : '';
    let h = '<div class="vn-src-sub">' + esc([v.type || '', [v.city, v.country].filter(Boolean).join(', '), region === 'Domestic' ? 'Domestic' : region ? 'Import' : ''].filter(Boolean).join(' · ')) + '</div>';
    const em = String(v.email || '').trim(), okEm = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(em);
    h += '<div class="vn-list">' + row('Contact', v.contact || '') + row('Email', okEm ? '<a href="mailto:' + esc(em) + '">' + esc(em) + '</a>' : esc(em), true)
      + row('Lead time', v.lead ? v.lead + ' days' : '') + row('Minimum order', v.moq ? String(v.moq) : '') + '</div>';
    if (line) h += '<div class="vn-src-note">' + line + '</div>';
    if (v.notes) h += '<div class="vn-sec">Notes</div><div class="vn-src-note">' + esc(v.notes) + '</div>';
    return h;
  }
  function openVendor(id){
    const v = ((window.STATE && STATE.vendors) || []).find(x => x && x.id === id); if (!v) { call('openVendorModal', id); return; }
    const card = $$('#vendor-grid .vendor-card').find(c => $('[onclick*="openVendorModal(\'' + id + '\')"]', c));
    const vl = card && $(':scope > .vn-src-vline', card);
    const arch = typeof window.vendorArchived === 'function' && window.vendorArchived(v);
    const po = card && $('button.btn[onclick^="generatePO"]', card);
    const more = [{ label: 'Edit supplier', run: () => { VN.closeSheet(); call('openVendorModal', id); } }];
    more.push(arch ? { label: 'Restore', run: () => { VN.closeSheet(); call('vendorRestore', id); } } : { label: 'Archive', run: () => { VN.closeSheet(); call('vendorArchive', id); } });
    const opts = { more };
    if (po && !arch) opts.action = { label: 'Purchase order', run: () => { VN.closeSheet(); call('generatePO', id); } };
    VN.sheet(v.name || 'Supplier', vendorHtml(v, vl ? vl.innerHTML : ''), opts);
  }
  function paintSuppliers(){
    const grid = document.getElementById('vendor-grid'); if (!grid) return;
    if (!grid.__vnTap) {
      grid.__vnTap = true;
      grid.addEventListener('click', ev => {
        const c = ev.target.closest('.vendor-card'); if (!c) return;
        const o = $('[onclick^="openVendorModal("]', c);
        const id = o && (/openVendorModal\('([^']+)'\)/.exec(o.getAttribute('onclick') || '') || [])[1]; if (!id) return;
        ev.stopPropagation(); ev.preventDefault(); openVendor(id);
      }, true);
    }
    const mats = ((window.STATE && STATE.materials) || []).filter(m => m && m.name);
    const d = rows(); const by = {}; ((d && d.rows) || []).forEach(r => { by[r.m.id] = r; });
    $$('.vendor-card', grid).forEach(c => {
      const o = $('[onclick^="openVendorModal("]', c);
      const id = o && (/openVendorModal\('([^']+)'\)/.exec(o.getAttribute('onclick') || '') || [])[1];
      const v = id && ((window.STATE && STATE.vendors) || []).find(x => x && x.id === id);
      if (!v) return;
      const region = typeof window.vendorRegion === 'function' ? window.vendorRegion(v) : '';
      const sub = [v.type || '', [v.city, v.country].filter(Boolean)[0] || '', region === 'Domestic' ? 'Domestic' : region ? 'Import' : ''].filter(Boolean).join(' · ');
      let vs = $(':scope > .vn-src-vsub', c);
      if (!vs) { vs = document.createElement('div'); vs.className = 'vn-src-vsub'; const nr = $(':scope > div:has(> .vendor-name)', c); if (nr) nr.insertAdjacentElement('afterend', vs); else c.insertBefore(vs, c.firstChild); }
      if (vs.textContent !== sub) vs.textContent = sub;
      const nm = String(v.name || '').trim().toLowerCase();
      const mine = mats.filter(m => m.vendorId === v.id || (nm && String(m.supplier || '').trim().toLowerCase() === nm));
      const short = mine.filter(m => by[m.id] && by[m.id].toOrder > 0).length;
      const names = mine.slice(0, 3).map(m => m.name).join(', ') + (mine.length > 3 ? ' and ' + (mine.length - 3) + ' more' : '');
      // Above the card's buttons, so it reads with the details.
      let t = $(':scope > .vn-src-vline', c);
      if (!mine.length) { if (t) t.remove(); return; }
      const key = names + '|' + short;
      if (!t) { t = document.createElement('div'); t.className = 'vn-src-vline'; }
      if (t.previousElementSibling !== vs) vs.insertAdjacentElement('afterend', t);
      if (t.dataset.k !== key) { t.dataset.k = key; t.innerHTML = 'Supplies ' + esc(names) + (short ? ' <b>· ' + short + ' to order</b>' : ''); }
    });
  }

  function paint(){
    if (tabOn('needs')) { try { paintNeeds(); } catch(e){ console.warn('[VN sourcing] needs', e); } }
    if (tabOn('materials')) { try { paintMaterials(); } catch(e){ console.warn('[VN sourcing] materials', e); } }
    if (tabOn('suppliers')) { try { paintSuppliers(); } catch(e){ console.warn('[VN sourcing] suppliers', e); } }
    watch();
  }
  /* The classic page redraws its own lists; follow them (child list only, so
     our own lines inside the cards don't loop: those are subtree changes). */
  const mos = {};
  function watch(){
    ['src-needs', 'mat-grid', 'vendor-grid'].forEach(id => {
      if (mos[id]) return;
      const box = document.getElementById(id); if (!box) return;
      mos[id] = new MutationObserver(() => VN.schedule());
      mos[id].observe(box, { childList: true });
    });
  }
})();
