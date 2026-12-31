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
      { label: 'Cut & sew', nav: 'prices' },   // Build 1100 (makerprices.js)
      { label: 'Samples', nav: 'asks', badge: () => { try { const n = window.srcCounts().hot; return n ? (n > 9 ? '9+' : String(n)) : ''; } catch(e){ return ''; } } }
    ],
    // Build 778: every add is one tap from any view (the classic handlers),
    // and all purchase orders (Product > Production) stay one tap away.
    more: [
      { label: 'Add material', go: () => call('openMatModal'), when: () => !tabOn('materials') },
      { label: 'Log a roll', go: () => call('vnRollLog', {}), when: () => !!fn('vnRollLog') },   // Build 858; Build 997: scan or type, so not only from its tag
      { label: 'Add supplier', go: () => call('openVendorModal'), when: () => !tabOn('suppliers') },
      { label: 'Log a cut and sew price', go: () => VN.makerPrices.log(), when: () => !tabOn('prices') && !!VN.makerPrices },
      { label: 'Ask a supplier for a sample or quote', go: () => call('srcAskOpen'), when: () => !tabOn('asks') },
      /* Build 859: the classic "✦ Source suppliers" left the filter row. */
      { label: 'Find new suppliers with Enigma', go: () => call('plmSourceVendors'), when: () => tabOn('suppliers') && !!fn('plmSourceVendors') },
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

  /* Build 831: ONE fabric total. Sourcing's To order and Product's
     Production plan both read this, so they always show the same number:
     every open run and garment PO (every season), usage x units left, less
     what is on hand and already on order. Vendor-supplied fabric is left out.
     Read-only. */
  VN.fabricTotal = function(){
    const d = rows(); if (!d) return null;
    const ours = d.rows.filter(r => !r.vendor);
    const short = ours.filter(r => r.toOrder > 0);
    const yd = ours.reduce((a, r) => a + (r.toOrderYd || 0), 0);
    return { yd, text: yd > 0 ? num(yd) + ' yd' : '', rows: d.rows, short, num, unitWord };
  };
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
      const rl = ready.rollsTo ? ready.rollsTo + (ready.rollsTo === 1 ? ' roll' : ' rolls') + ' (' + num(ready.rollsTo * ready.roll.len) + ' ' + unitWord(ready.unit) + ')' : '';   // Build 858
      return { text: 'Order ' + (rl || q.main) + ' of ' + (ready.m.name || 'this fabric'), sub: rl ? sub + ' · ' + num(ready.rollsOver) + ' ' + unitWord(ready.unit) + ' will be left over' : sub, label: 'Order it', run: () => { call('poOrderFabric', ready.m.id); VN.schedule(); } };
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
    else if (r.toOrder > 0) to = '<b class="short">' + esc(own(r.toOrder, r.unit).main) + '</b>' + (r.rollsTo ? '<small>' + esc(plural(r.rollsTo, 'roll', 'rolls')) + '</small>' : '');
    else if (r.need > 0 && !r.e.noUse.length) to = '<b class="ok">Covered</b>';
    else to = dash;
    const oo = r.oo.qty > 0 ? esc(own(r.oo.qty, r.unit).main) + (r.oo.draft > 0 ? '<small>' + (r.oo.draft >= r.oo.qty ? 'draft' : num(r.oo.draft) + ' in draft') + '</small>' : '') : dash;
    // Phone: one plain line of the figures under the name.
    const line = [r.need > 0 ? 'need ' + own(r.need, r.unit).main : '', r.onHand > 0 ? num(r.onHand) + ' on hand' : '', r.onHand > 0 && r.free < r.onHand ? num(r.free) + ' left over' : '', r.oo.qty > 0 ? num(r.oo.qty) + ' on order' + (r.oo.draft > 0 ? ' (draft)' : '') : '', l ? l.days + ' days to arrive' : ''].filter(Boolean).join(' · ');
    return '<button type="button" class="vn-src-tr" data-i="' + i + '">'
      + '<span class="vn-src-nm"><b>' + esc(m.name || 'Fabric') + '</b><small>' + esc(sub) + '</small>'
      + (miss.length ? '<small class="vn-src-miss">' + esc(miss.join(' · ')) + '</small>' : '')
      + (line ? '<small class="vn-src-line">' + esc(line) + '</small>' : '') + '</span>'
      + cell('Needed', r.need > 0 ? esc(own(r.need, r.unit).main) : (r.e.noUse.length ? '<i class="vn-src-mute">not yet</i>' : dash))
      + cell('On hand', r.onHand > 0 ? esc(own(r.onHand, r.unit).main) + (r.free < r.onHand ? '<small>' + esc(num(r.free) + ' left over') + '</small>' : '') : dash)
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
      + (r.onHand > 0 && r.free < r.onHand ? fact('Left over', r.free, u, { hint: 'on hand that no run still to be cut is waiting for', none: 'None' }) : '')   // Build 858
      + fact('On order', r.oo.qty, u, { extra: r.oo.draft > 0 ? (r.oo.draft >= r.oo.qty ? 'draft, not placed' : num(r.oo.draft) + ' ' + unitWord(u) + ' in draft') : '' })
      + (r.vendor ? '<div class="vn-row vn-src-fact"><span>To order</span><span class="vn-rt">The factory buys it</span></div>'
        : fact('To order', r.toOrder, u, { tone: 'short', none: r.need > 0 ? 'Covered' : '—', extra: r.toOrder > 0 && r.rollsTo ? plural(r.rollsTo, 'roll', 'rolls') + (r.roll.price > 0 ? ', ' + money(r.rollsTo * r.roll.price) : '') + ', ' + num(r.rollsOver) + ' ' + unitWord(u) + ' left over' : (r.toOrder > 0 && r.cost > 0 ? 'about ' + money(r.toOrder * r.cost) : '') }))
      + (l ? '<div class="vn-row vn-src-fact"><span>Lead time' + (l.from === 'supplier' ? '<small>the supplier\'s usual</small>' : '') + '</span><span class="vn-rt"><b>' + esc(leadTxt(l)) + '</b></span></div>'
        : '<button type="button" class="vn-row vn-src-fact vn-src-unset" data-act="open"><span>Lead time</span><span class="vn-rt"><b>Not set</b><i class="vn-src-chev"></i></span></button>')   // Build 1072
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
        // Build 878: a run whose product is gone still counts, so say so and open the run.
        // Build 1035: every line opens what it names: its run, or its product.
        const open = gone ? '' : (ln.kind === 'run' && ln.poId) ? '" role="button" tabindex="0" data-openrun="' + esc(ln.poId) : ln.styleId ? '" role="button" tabindex="0" data-openstyle="' + esc(ln.styleId) : '';
        return '<div class="vn-row' + (gone ? ' vn-src-gone" role="button" tabindex="0" data-run="' + esc(ln.poId) : open ? ' vn-src-open' + open : '') + '"><span class="vn-src-nm"><b>' + esc(nm) + '</b>' + (what ? '<small>' + esc(what) + '</small>' : '') + (gone ? '<small class="vn-src-gonehint">Its run is still open, so it counts here. Tap to see the run.</small>' : '') + '</span>'
          + '<span class="vn-rt"><b>' + esc(own(ln.qty, u).main) + '</b><small>' + esc(plural(ln.units, 'piece', 'pieces') + ' × ' + per + (ln.waste ? ' + ' + num(ln.waste) + '% waste' : '') + (ln.shrink ? ' + ' + num(ln.shrink) + '% shrinkage' : '')) + '</small></span></div>';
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
    h += shrinkRow(r.m) + rollsRow(r.m);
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
    // Build 1072: a "Not set" row opens Edit material, so it can be filled in where it is missing.
    const row = (k, v) => !v ? '' : v === 'Not set'
      ? '<button type="button" class="vn-row vn-src-fact vn-src-unset" data-act="open"><span>' + esc(k) + '</span><span class="vn-rt"><b>Not set</b><i class="vn-src-chev"></i></span></button>'
      : '<div class="vn-row vn-src-fact"><span>' + esc(k) + '</span><span class="vn-rt"><b>' + esc(v) + '</b></span></div>';
    let h = '<div class="vn-src-sub">' + esc([m.type || '', m.supplier || 'No supplier'].filter(Boolean).join(' · ')) + '</div>';
    h += '<div class="vn-list">' + row('Price', cost > 0 ? '$' + cost.toFixed(2) + (u ? ' / ' + u : '') : 'Not set') + row('Lead time', l ? leadTxt(l) : 'Not set')
      + row('Width', m.width || '') + row('Minimum order', m.moq ? String(m.moq) : '') + row('Content', m.content || '') + '</div>';
    h += shrinkRow(m) + rollsRow(m);
    h += '<div class="vn-src-note">No open run or order uses it right now.</div>';
    return h;
  }
  /* ── Build 827: shrinkage by colour or wash ───────────────────────────
     One row on the material's sheet; a tap opens one sheet to set length
     and width shrinkage for each colour (or every colour), with a lot note.
     It saves through the app's own matShrinkSave (STATE.materials[].shrink,
     a new field), and runs and Fabric to order add it for the run's colour. */
  const isCloth = (m) => /^(fabric|lining)$/i.test(String((m && m.type) || '')) || !m.type;
  function shrinkWords(m){
    const list = ((m && Array.isArray(m.shrink)) ? m.shrink : []).filter(x => x && (parseFloat(x.l) > 0 || parseFloat(x.w) > 0));
    if (!list.length) return 'None';
    return list.map(x => (String(x.c || '').trim() || 'Every colour') + ' ' + num(parseFloat(x.l) || 0) + '% × ' + num(parseFloat(x.w) || 0) + '%').join(', ');
  }
  function shrinkRow(m){
    if (!m || !isCloth(m) || !fn('matShrinkSave')) return '';
    return '<div class="vn-list"><button type="button" class="vn-row vn-src-shr" data-shrink="' + esc(m.id) + '"><span class="vn-src-nm"><b>Shrinkage</b><small>Length × width, by colour or wash</small></span>'
      + '<span class="vn-rt">' + esc(shrinkWords(m)) + '</span><i class="vn-src-chev"></i></button></div>';
  }
  function colourChoices(m){
    const out = new Set();
    String((m && (m.colors || m.color)) || '').split(/[,/]+/).map(x => x.trim()).filter(Boolean).forEach(x => out.add(x));
    ((window.STATE && STATE.pos) || []).forEach(po => { if (po && po.kind === 'restock' && !['received', 'cancelled'].includes(po.status) && (po.bom || []).some(l => l && l.matId === m.id) && po.colour) out.add(String(po.colour).trim()); });
    return Array.from(out);
  }
  function shrinkSheet(id){
    const m = matById(id); if (!m) return;
    let list = ((Array.isArray(m.shrink) ? m.shrink : []).filter(Boolean)).map(x => ({ c: x.c || '', l: x.l || '', w: x.w || '', lot: x.lot || '' }));
    const picks = colourChoices(m);
    if (!list.length) list = picks.length ? picks.map(c => ({ c, l: '', w: '', lot: '' })) : [{ c: '', l: '', w: '', lot: '' }];
    // Build 929: the lot is picked from this fabric's lots (Lots and rolls).
    const lots = (m.lots || []).map((l, i) => ({ l, i })).filter(x => x.l);
    const lotName = (l, i) => fn('fabLotLabel') ? window.fabLotLabel(m, l, i) : (l.lotNo || 'Lot ' + (i + 1));
    const lotSel = (cur) => {
      cur = String(cur || '').trim();
      const known = lots.some(x => x.l.lotNo && x.l.lotNo === cur);
      return '<select class="vn-shr-lot" aria-label="Lot it was measured on">'
        + '<option value="">' + (lots.length ? 'Measured on which lot?' : 'No lots yet') + '</option>'
        + lots.map(x => '<option value="' + esc(x.l.lotNo ? x.l.lotNo : '#' + x.i) + '"' + (x.l.lotNo && x.l.lotNo === cur ? ' selected' : '') + '>'
          + esc('Lot ' + lotName(x.l, x.i) + (x.l.dateReceived ? ' · ' + (fn('fabDay') ? window.fabDay(x.l.dateReceived) : x.l.dateReceived) : '')) + '</option>').join('')
        + (cur && !known ? '<option value="' + esc(cur) + '" selected>' + esc(cur + ' (typed before)') + '</option>' : '')
        + '</select>';
    };
    const rowH = (x, i) => '<div class="vn-shr-row" data-i="' + i + '">'
      + '<input class="vn-shr-c" placeholder="Every colour" value="' + esc(x.c) + '" aria-label="Colour or wash" list="vn-shr-picks">'
      + '<label><input class="vn-shr-l" inputmode="decimal" value="' + esc(x.l) + '" placeholder="0" aria-label="Length shrinkage"><span>%</span></label>'
      + '<label><input class="vn-shr-w" inputmode="decimal" value="' + esc(x.w) + '" placeholder="0" aria-label="Width shrinkage"><span>%</span></label>'
      + lotSel(x.lot)
      + '<button type="button" class="vn-shr-x" aria-label="Remove">✕</button></div>';
    const paint = () => '<p class="vn-src-note">How much this fabric shrinks after washing or dyeing, and the lot you measured it on. Fabric to order and each run add it for the run\'s colour. Leave the colour empty for every colour not listed.</p>'
      + '<datalist id="vn-shr-picks">' + picks.map(c => '<option value="' + esc(c) + '">').join('') + '</datalist>'
      + '<div class="vn-shr-list"><div class="vn-shr-head"><span>Colour or wash</span><span>Length</span><span>Width</span></div>' + list.map(rowH).join('') + '</div>'
      + '<button type="button" class="vn-row vn-shr-add">+ Add a colour</button>';
    const read = (body) => $$('.vn-shr-row', body).map(r => ({ c: $('.vn-shr-c', r).value, l: $('.vn-shr-l', r).value, w: $('.vn-shr-w', r).value, lot: $('.vn-shr-lot', r).value }));
    // A lot without a number gets one when a row is saved on it.
    const named = (vals) => vals.map(x => (String(x.lot || '').charAt(0) === '#' && fn('fabLotNameAt')) ? Object.assign({}, x, { lot: window.fabLotNameAt(id, String(x.lot).slice(1)) }) : x);
    const body = VN.sheet('Shrinkage · ' + (m.name || 'Fabric'), paint(), { action: { label: 'Save', run: () => {
      const vals = read(body);
      const bad = vals.find(x => (parseFloat(x.l) || 0) >= 60 || (parseFloat(x.w) || 0) >= 60 || parseFloat(x.l) < 0 || parseFloat(x.w) < 0);
      if (bad) { try { toast('Shrinkage is a percent between 0 and 60'); } catch(e){} return; }
      if (call('matShrinkSave', id, named(vals)) !== false) { VN.closeSheet(); try { toast('Shrinkage saved for ' + (m.name || 'this fabric')); } catch(e){} VN.schedule(); }
    } } });
    body.addEventListener('click', ev => {
      const x = ev.target.closest('.vn-shr-x');
      if (x) { list = read(body); list.splice(+x.closest('.vn-shr-row').dataset.i, 1); if (!list.length) list = [{ c: '', l: '', w: '', lot: '' }]; body.innerHTML = paint(); return; }
      if (ev.target.closest('.vn-shr-add')) { list = read(body); list.push({ c: '', l: '', w: '', lot: '' }); body.innerHTML = paint(); const ins = $$('.vn-shr-c', body); if (ins.length) ins[ins.length - 1].focus(); }
    });
  }
  /* ── Build 858: rolls ─────────────────────────────────────────────────
     One row on the material's sheet: sold by the roll, rolls with fabric
     left on them, and what is left over. A tap opens the rolls (each with
     what is left on it, its tag photo and lot) and Log a roll. Reads only;
     logging goes through rolls.js and the app's own fabLogRoll. */
  function rollsWords(m){
    const u = unitWord(m.unit || 'yd'), r = fn('matRoll') ? window.matRoll(m) : null;
    const rs = fn('fabRollsLeft') ? window.fabRollsLeft(m) : [];
    const bits = [];
    if (r) bits.push(num(r.len) + ' ' + u + ' a roll' + (r.price > 0 ? ' at ' + money(r.price) : ''));
    if (rs.length) bits.push(plural(rs.length, 'roll', 'rolls') + ' with fabric left');
    if (fn('matFree') && (rs.length || (m.rolls || []).length || parseFloat(m.qtyOnHand) > 0)) bits.push(num(window.matFree(m)) + ' ' + u + ' left over');
    return bits.join(' · ');
  }
  function rollsRow(m){
    if (!m || !isCloth(m) || !fn('vnRollLog')) return '';
    const w = rollsWords(m);
    return '<div class="vn-list"><button type="button" class="vn-row vn-src-shr" data-rolls="' + esc(m.id) + '"><span class="vn-src-nm"><b>Lots and rolls</b><small>' + esc(w || 'Log a roll when one arrives') + '</small></span>'
      + '<i class="vn-src-chev" aria-hidden="true"></i></button></div>';
  }
  function rollsSheet(id){
    const m = matById(id); if (!m) return;
    const u = unitWord(m.unit || 'yd');
    const rs = (m.rolls || []).slice().sort((a, b) => ((parseFloat(b.left) > 0.05) - (parseFloat(a.left) > 0.05)) || String(b.at || '').localeCompare(String(a.at || '')));
    const date = d => { try { return veniaDate(d); } catch(e){ return d || ''; } };
    // Build 1035: a roll that came in on an order opens that order.
    const hasPo = x => !!(x.poId && (fn('poList') ? safePo() : []).some(p => p && p.id === x.poId));
    const row = x => '<div class="vn-row' + (hasPo(x) ? ' vn-src-open" role="button" tabindex="0" data-po="' + esc(x.poId) : '') + '"><span class="vn-src-nm"><b>' + esc(x.rollNo ? 'Roll ' + x.rollNo : (x.cut ? 'Cut length' : 'Roll, no number')) + '</b><small>'
      + esc([date(x.at), x.lot ? 'mill lot ' + x.lot : '', x.quality || '', x.colour || ''].filter(Boolean).join(' · ')) + '</small>'
      + (x.photoUrl ? '<small><a href="' + esc(x.photoUrl) + '" target="_blank" rel="noopener">Tag photo</a></small>' : '') + '</span>'
      + '<span class="vn-rt"><b>' + esc(num(x.left) + ' of ' + num(x.qty) + ' ' + u) + '</b><small>left</small></span></div>';
    const w = rollsWords(m);
    let h = '<div class="vn-src-sub">' + esc(w || 'No rolls logged yet') + '</div>';
    if (!(fn('matRoll') && window.matRoll(m))) h += '<div class="vn-src-note">Add its roll length and price per roll (Edit material in "…") and orders come in whole rolls.</div>';
    // Build 925: grouped by lot. Each order is a lot; rolls logged from
    // their tags sit in it. Orders not in yet and rolls not in a lot show too.
    const lots = m.lots || [];
    const inLot = l => fn('fabLotRolls') ? window.fabLotRolls(m, l) : [];
    const lotName = (l, i) => fn('fabLotLabel') ? window.fabLotLabel(m, l, i) : (l.lotNo || 'Lot ' + (i + 1));
    const lotLine = l => fn('fabLotLine') ? window.fabLotLine(m, l) : '';
    const waiting = fn('fabOrdersWithoutLot') ? window.fabOrdersWithoutLot(m) : [];
    const loose = fn('fabRollsNoLot') ? window.fabRollsNoLot(m) : rs;
    let g = '';
    lots.forEach((l, i) => { if (!l) return; const lr = inLot(l).sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')));
      g += '<div class="vn-src-h">' + esc('Lot ' + lotName(l, i) + (l.active ? ' · used in tech packs' : '')) + '</div>'
        + (lotLine(l) ? '<div class="vn-src-sub">' + esc(lotLine(l)) + '</div>' : '')
        + (lr.length ? '<div class="vn-list">' + lr.map(row).join('') + '</div>' : ''); });
    waiting.forEach(p => { g += '<div class="vn-src-h">On order</div><div class="vn-src-sub">' + esc((p.vendor || 'Mill') + ', ' + num(p.qty) + ' ' + u + (p.rolls ? ' (' + plural(p.rolls, 'roll', 'rolls') + ')' : '') + '. It becomes a lot when its first roll comes in.') + '</div>'; });
    if (loose.length) g += '<div class="vn-src-h">Rolls not in a lot</div><div class="vn-src-sub">Put each one in a lot from Edit material.</div><div class="vn-list">' + loose.slice(0, 40).map(row).join('') + '</div>';
    h += g || '<div class="vn-src-note">When a roll arrives, take a photo of its tag. Enigma reads the roll number and length, and the roll goes into its order’s lot with what is left on it after each cut.</div>';
    const rb = VN.sheet(m.name || 'Lots and rolls', h, { action: { label: 'Log a roll', run: () => { VN.closeSheet(); call('vnRollLog', { matId: id }); } }, more: [{ label: 'Edit material', run: () => { VN.closeSheet(); call('openMatModal', id); } }] });
    if (rb) rb.addEventListener('click', ev => { if (ev.target.closest('a')) return; const p = ev.target.closest('[data-po]'); if (p) { const po = p.dataset.po; VN.closeSheet(); call('poOpenModal', po); } });
  }
  document.addEventListener('click', ev => {
    const b = ev.target && ev.target.closest && ev.target.closest('.vn-sheet-wrap [data-rolls]'); if (!b) return;
    ev.preventDefault(); ev.stopPropagation();
    const id = b.dataset.rolls; VN.closeSheet(); setTimeout(() => rollsSheet(id), 0);
  }, true);
  // A tap on a Shrinkage row, in whichever material sheet it sits.
  document.addEventListener('click', ev => {
    const b = ev.target && ev.target.closest && ev.target.closest('.vn-sheet-wrap [data-shrink]'); if (!b) return;
    ev.preventDefault(); ev.stopPropagation();
    const id = b.dataset.shrink; VN.closeSheet(); setTimeout(() => shrinkSheet(id), 0);
  }, true);
  // Build 993: search opens a material's own sheet, not just the list.
  window.vnOpenMaterial = function(id){ openMaterial(id); };
  function openMaterial(id){
    const d = rows(); const r = d && d.rows.find(x => x.m.id === id);
    if (r) { openFabric(id); return; }
    const m = matById(id); if (!m) { call('openMatModal', id); return; }
    // Build 853: the Brainstorm goals this material is for, and Add to a goal.
    const gs = typeof window.vnBsGoalsFor === 'function' ? window.vnBsGoalsFor('material', id) : [];
    const forHtml = gs.length ? '<p class="vn-bs-forline"><span>For</span>' + gs.slice(0, 3).map(g => '<button type="button" data-g="' + esc(g.id) + '">' + esc(g.t) + '</button>').join('') + '</p>' : '';
    const more = [{ label: 'Edit material', run: () => { VN.closeSheet(); call('openMatModal', id); } }];
    if (typeof window.vnBsTrack === 'function') more.push({ label: 'Add to a goal', run: () => window.vnBsTrack('material', id, m.name || '') });
    const body = VN.sheet(m.name || 'Material', forHtml + plainMatHtml(m), { more });
    if (body && typeof window.vnBsHere === 'function') window.vnBsHere('material', id, m.name || '', body);   // Build 855: the pencil knows
    if (gs.length && body) body.addEventListener('click', ev => { const b = ev.target.closest('[data-g]'); if (b) window.vnBsOpenGoalFrom(b.getAttribute('data-g')); });
    if (body) body.addEventListener('click', ev => { if (!ev.target.closest('[data-act="open"]')) return; VN.closeSheet(); call('openMatModal', id); });   // Build 1072
  }
  /* Build 878: a run whose product is no longer on file can't open its run
     page (the classic page needs the product), so it kept asking for fabric
     with no way to clear it. Its own small sheet says what it is and offers
     the classic Delete (which asks first and cancels its draft fabric
     orders, as on the run page). */
  function goneRun(rid, m){
    const po = (typeof window.poList === 'function' ? safePo() : []).find(x => x && x.id === rid);
    if (!po) return;
    const it = (po.items || [])[0] || {};
    const units = it.qty || po.units || 0;
    const nm = runName(rid) || 'A product no longer on file';
    const html = '<p class="vn-src-p">This run is for <b>' + esc(nm) + '</b>, a product that is no longer on file, so its run page can\'t open. While the run stays open it still counts toward ' + (m ? 'what you need of ' + esc(m.name || 'this material') : 'the fabric and trims you need') + '.</p>'
      + '<div class="vn-list"><div class="vn-row vn-src-fact"><span>Run</span><span class="vn-rt">' + esc(rid) + '</span></div>'
      + '<div class="vn-row vn-src-fact"><span>Units</span><span class="vn-rt">' + esc(String(units)) + '</span></div>'
      + '<div class="vn-row vn-src-fact"><span>Status</span><span class="vn-rt">' + esc(String(po.status || 'draft').replace(/^./, c => c.toUpperCase())) + '</span></div></div>'
      + '<p class="vn-src-p">If you\'re not making it, delete the run. You\'ll be asked first, and its draft fabric orders are cancelled with it. Orders already placed with a mill stay.</p>'
      + '<button type="button" class="vn-src-del">Delete this run</button>';
    const body = VN.sheet('Run for a product no longer on file', html);
    const b = body && $('.vn-src-del', body);
    if (b) b.addEventListener('click', async () => {
      let keep = null; try { keep = RS_DRAFT; } catch(e){ return; }   // the classic page's run being edited (a top-level let)
      try { RS_DRAFT = JSON.parse(JSON.stringify(po)); } catch(e){ return; }
      VN.closeSheet();
      try { await window.rsDelete(); } finally { try { if (RS_DRAFT && RS_DRAFT.id === rid) RS_DRAFT = keep; } catch(e){} }
      VN.schedule();
    });
  }
  function safePo(){ try { return window.poList() || []; } catch(e){ return []; } }
  VN.runGone = (rid, m) => goneRun(rid, m || null);   // Build 880: the order sheet's Making it uses it too
  function openFabric(id){
    const d = rows(); const r = d && d.rows.find(x => x.m.id === id); if (!r) return;
    // Same handlers as the classic row's two buttons, and the classic PO.
    const opts = r.vendor ? {} : { action: { label: 'Order', run: () => { VN.closeSheet(); call('poOrderFabric', id); VN.schedule(); } } };
    opts.more = [{ label: 'Edit material', run: () => { VN.closeSheet(); call('openMatModal', id); } }];
    const body = VN.sheet(r.m.name || 'Fabric', fabricHtml(r), opts);
    body.addEventListener('click', ev => {
      const p = ev.target.closest('[data-po]'); if (p) { const po = p.dataset.po; VN.closeSheet(); call('poOpenModal', po); return; }
      const rn = ev.target.closest('[data-run]'); if (rn) { goneRun(rn.dataset.run, r.m); return; }   // Build 878
      const or = ev.target.closest('[data-openrun]'); if (or) { const rid = or.dataset.openrun; VN.closeSheet(); call('rsOpen', rid); return; }   // Build 1035
      const os = ev.target.closest('[data-openstyle]'); if (os) { const sid = os.dataset.openstyle; VN.closeSheet(); call('cpGoto', 'plm'); setTimeout(() => call('openDp', sid), 220); return; }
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
      // Build 1073: a swatch photo that fails to load shows the fabric's colour instead of a broken picture.
      const img = $('img.mat-swatch', c);
      if (img && !img.__vnFb) {
        img.__vnFb = true;
        const fb = () => swatchFallback(img, id);
        if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) fb(); else img.addEventListener('error', fb, { once: true });
      }
    });
  }
  function swatchFallback(img, id){
    if (!img.isConnected) return;
    const m = matById(id) || {};
    let html = '';
    try { if (typeof window.matSwatchBlock === 'function' && String(m.colors || m.color || '').trim()) html = window.matSwatchBlock(m, '#e6e6e3'); } catch(e){}
    const d = document.createElement('div');
    if (html) d.innerHTML = html;
    const chip = d.firstElementChild && d.firstElementChild.classList.contains('mat-swatch') ? d.firstElementChild : null;
    const el = chip || Object.assign(document.createElement('div'), { className: 'mat-swatch vn-src-noswatch', textContent: String(m.name || '?').trim().charAt(0).toUpperCase() });
    el.classList.add('vn-src-swfb');
    img.replaceWith(el);
  }
  /* Build 1070: a fabric order opened in the new design reads "<fabric>
     from <mill>" with its number under it. While it is a draft, Next step
     has one button, Place the order: it sets the order's own Status to
     Placed, fills its empty Ex-factory date from the lead time (and says
     so), and presses the order's own Save. Nothing changes until that tap.
     Log a roll waits until the order is placed. */
  function decoratePo(id){
    const m = document.getElementById('po-modal'); if (!m || !document.documentElement.classList.contains('vn-on')) return;
    const po = ((window.STATE && STATE.pos) || []).find(p => p && p.id === id); if (!po || po.type !== 'fabric') return;
    const mat = matById(po.materialId);
    const t = $('.modal-title', m);
    if (t && t.dataset.vnPo !== id) { t.dataset.vnPo = id; t.innerHTML = esc((mat && mat.name) || 'Fabric') + (po.vendor ? ' from ' + esc(po.vendor) : '') + '<small class="vn-src-pocode">' + esc(id) + '</small>'; }
    if (po.status !== 'draft') return;
    $$('button[onclick*="vnRollLog"]', m).forEach(b => { b.hidden = true; b.style.setProperty('display', 'none', 'important'); });
    const body = $('.modal-body', m); if (!body || $(':scope > .vn-src-next', body)) return;
    const sel = $('#po-status', m), exf = $('#po-exfactory', m), saveB = $('button[onclick^="poSave("]', m);
    if (!sel || !saveB || !$('option[value="placed"]', sel)) return;
    const vs = (window.STATE && STATE.vendors) || [];
    const v = vs.find(x => x && ((po.vendorId && x.id === po.vendorId) || (po.vendor && String(x.name || '').trim().toLowerCase() === String(po.vendor).trim().toLowerCase())));
    const l = (mat && leadOf(mat)) || (v && parseInt(v.lead, 10) > 0 ? { days: parseInt(v.lead, 10), from: 'supplier' } : null);
    const when = () => { if (!l) return ''; const d = new Date(); d.setDate(d.getDate() + l.days); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const nice = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    const fill = exf && !exf.value && l ? when() : '';
    const p = document.createElement('div'); p.className = 'vn-src-next vn-src-ponext';
    p.innerHTML = '<div class="vn-src-next-t"><span>Next step</span><b>' + esc('Place it with ' + (po.vendor || 'the mill')) + '</b><small>' + esc('It is counted as on order, but the mill does not have it yet.' + (fill ? ' Expected by ' + nice(fill) + ', from the ' + l.days + '-day lead time. Change the Ex-factory date below if they say otherwise.' : '')) + '</small></div>'
      + '<button type="button" class="vn-src-next-b">Place the order</button>';
    $('button', p).addEventListener('click', () => {
      sel.value = 'placed';
      if (exf && !exf.value && fill) exf.value = fill;
      saveB.click();
    });
    body.insertBefore(p, body.firstChild);
  }
  function hookPo(){
    const f = window.poOpenModal;
    if (typeof f !== 'function' || f.__vnSrcPo) return;
    const g = function(id){ const r = f.apply(this, arguments); try { if (id) decoratePo(id); } catch(e){ console.warn('[VN sourcing] po', e); } return r; };
    g.__vnSrcPo = true; window.poOpenModal = g;
  }
  hookPo();
  if (document.readyState !== 'complete') window.addEventListener('load', hookPo);

  function vendorHtml(v, line){
    const row = (k, val, raw) => val ? '<div class="vn-row vn-src-fact"><span>' + esc(k) + '</span><span class="vn-rt">' + (raw ? val : esc(val)) + '</span></div>' : '';
    const region = typeof window.vendorRegion === 'function' ? window.vendorRegion(v) : '';
    let h = '<div class="vn-src-sub">' + esc([v.type || '', [v.city, v.country].filter(Boolean).join(', '), region === 'Domestic' ? 'Domestic' : region ? 'Import' : ''].filter(Boolean).join(' · ')) + '</div>';
    const em = String(v.email || '').trim(), okEm = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(em);
    h += '<div class="vn-list">' + row('Contact', v.contact || '') + row('Email', okEm ? '<a href="mailto:' + esc(em) + '">' + esc(em) + '</a>' : esc(em), true)
      + row('Lead time', v.lead ? v.lead + ' days' : '') + row('Minimum order', v.moq ? String(v.moq) : '') + '</div>';
    if (line) h += '<div class="vn-src-note">' + line + '</div>';
    h += safe(() => VN.makerPrices.vendorHtml(v), '');   // Build 1100: their cut and sew prices
    h += vendorWork(v);
    if (v.notes) h += '<div class="vn-sec">Notes</div><div class="vn-src-note">' + esc(v.notes) + '</div>';
    return h;
  }
  /* Build 1071: what this supplier has of ours right now. A factory lists
     its open runs (product, units, the run's own state word, ex-factory);
     a mill lists its open fabric orders. Each row opens its run or order.
     Read only. */
  function vendorWork(v){
    const nm = String(v.name || '').trim().toLowerCase();
    const mine = po => po && ((v.id && po.vendorId === v.id) || (nm && String(po.vendor || '').trim().toLowerCase() === nm));
    const open = po => ['received', 'cancelled'].indexOf(po.status) < 0;
    const all = ((window.STATE && STATE.pos) || []).filter(po => po && open(po));
    // A run on the LA route is made by several shops, one work order a step.
    const steps = po => (po.work || []).filter(w => mine(w)).map(w => ({ marker: 'Marker', cut: 'Cut', sew: 'Sew', dye: 'Dye or wash', finish: 'Finish' })[w.step] || w.step).filter(Boolean);
    const runs = all.filter(po => po.kind === 'restock' && (mine(po) || steps(po).length));
    const fab = all.filter(po => mine(po) && (po.type === 'fabric' || po.type === 'trim'));
    const dt = d => { const x = String(d || '').slice(0, 10); if (!/^\d{4}-\d\d-\d\d$/.test(x)) return ''; return new Date(x + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }); };
    let h = '';
    if (runs.length) {
      h += '<div class="vn-sec">Making now <b>' + runs.length + '</b></div><div class="vn-list vn-src-acts">' + runs.slice(0, 12).map(po => {
        const name = runName(po.id) || 'Production run';
        const col = String((((po.items || [])[0]) || {}).colorway || '').trim();
        const word = safe(() => window.rsStateWord(po), '') || statusTxt(po.status);
        const st = mine(po) ? [] : steps(po);
        const sub = [st.length ? st.join(', ') : '', col, (parseInt(po.units, 10) || 0) ? po.units + ' units' : '', word].filter(Boolean).join(' · ');
        const ex = dt(po.exFactory);
        return '<button type="button" class="vn-row" data-wrun="' + esc(po.id) + '"><span class="vn-src-nm"><b>' + esc(name) + '</b><small>' + esc(sub) + '</small></span><span class="vn-rt">' + (ex ? '<small>Ex-factory</small><b>' + esc(ex) + '</b>' : '') + '</span><i class="vn-src-chev"></i></button>';
      }).join('') + '</div>' + (runs.length > 12 ? '<div class="vn-src-note">And ' + (runs.length - 12) + ' more in Production.</div>' : '');
    }
    if (fab.length) {
      h += '<div class="vn-sec">Open orders <b>' + fab.length + '</b></div><div class="vn-list vn-src-acts">' + fab.slice(0, 12).map(po => {
        const m = matById(po.materialId);
        return '<button type="button" class="vn-row" data-po="' + esc(po.id) + '"><span class="vn-src-nm"><b>' + esc((m && m.name) || 'Fabric') + '</b><small>' + esc([num(parseFloat(po.qty) || 0) + ' ' + unitWord(po.unit || (m && m.unit) || ''), po.total > 0 ? money(po.total) : ''].filter(Boolean).join(' · ')) + '</small></span><span class="vn-rt' + (po.status === 'draft' ? ' vn-src-draft' : '') + '">' + esc(statusTxt(po.status)) + '</span><i class="vn-src-chev"></i></button>';
      }).join('') + '</div>';
    }
    if (!h && /factory/i.test(v.type || '')) h = '<div class="vn-src-note">Nothing in production with them right now.</div>';
    return h;
  }
  function safe(f, d){ try { const r = f(); return r == null ? d : r; } catch(e){ return d; } }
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
    const body = VN.sheet(v.name || 'Supplier', vendorHtml(v, vl ? vl.innerHTML : ''), opts);
    if (body) body.addEventListener('click', ev => {   // Build 1071
      if (VN.makerPrices && VN.makerPrices.vendorTap(ev, v, () => openVendor(id))) return;   // Build 1100
      const r = ev.target.closest('[data-wrun]'); if (r) { const rid = r.dataset.wrun; VN.closeSheet(); call('rsOpen', rid); return; }
      const p = ev.target.closest('[data-po]'); if (p) { const pid = p.dataset.po; VN.closeSheet(); call('poOpenModal', pid); }
    });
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
    if (tabOn('prices') && VN.makerPrices) { try { VN.makerPrices.paint(); } catch(e){ console.warn('[VN sourcing] prices', e); } }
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
