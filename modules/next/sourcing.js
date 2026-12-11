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
   classic page stays in the DOM, hidden, and keeps drawing itself. */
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
      { label: 'Suppliers', nav: 'suppliers' }
    ],
    more: [ { label: 'Samples and quotes', nav: 'asks' } ],
    home(){ setTimeout(() => { VN.clickNav('src', 'needs'); VN.schedule(); }, 60); },
    after: paint
  });

  /* ── numbers, in one unit ─────────────────────────────────────────────── */
  const num = n => { const r = Math.round((n || 0) * 10) / 10; return r.toLocaleString('en-US', { maximumFractionDigits: 1 }); };
  const money = n => '$' + Math.round(n || 0).toLocaleString('en-US');
  const unitWord = u => { try { return fnUnitWord(u); } catch(e){ return String(u || ''); } };
  /* qty in the fabric's unit -> { main, own }: main is yards when it is a
     length, else the fabric's own unit; own is the fabric's unit when it
     differs from yards. Display only. */
  function both(qty, unit){
    const u = unitWord(unit);
    let yd = null; try { yd = fnToYd(qty, unit); } catch(e){}
    if (yd == null) return { main: num(qty) + (u ? ' ' + u : ''), own: '' };
    return { main: num(yd) + ' yd', own: u && u !== 'yd' ? num(qty) + ' ' + u : '' };
  }

  function rows(){
    if (typeof window.fnRows !== 'function') return null;
    try { return window.fnRows(); } catch(e){ return null; }
  }

  function headline(rs){
    const ours = rs.filter(r => !r.vendor);
    const toYd = ours.reduce((a, r) => a + (r.toOrderYd || 0), 0);
    const needYd = ours.reduce((a, r) => a + (r.needYd || 0), 0);
    const cost = ours.reduce((a, r) => a + r.toOrder * r.cost, 0);
    const noCost = ours.filter(r => !(r.cost > 0) && (r.need > 0 || r.toOrder > 0)).length;
    const n = ours.filter(r => r.need > 0).length;
    const sub = [];
    if (cost > 0) sub.push('About ' + money(cost) + (noCost ? ', not counting ' + noCost + ' without a cost' : ''));
    sub.push(n + ' fabric' + (n === 1 ? '' : 's') + ' need ' + num(needYd) + ' yd for open production');
    return '<div class="vn-src-head"><b>' + (toYd > 0 ? num(toYd) + ' yd to order' : 'Nothing to order') + '</b><span>' + esc(sub.join(' · ')) + '</span></div>';
  }
  function rowHtml(r, i){
    const m = r.m;
    const sub = [m.supplier || '', r.cost > 0 ? '$' + r.cost.toFixed(2) + ' / ' + unitWord(r.unit) : '', r.vendor ? 'factory sources it' : ''].filter(Boolean).join(' · ');
    let right = '', tone = '';
    if (r.vendor) right = 'Factory buys';
    else if (r.toOrder > 0) { right = both(r.toOrder, r.unit).main; tone = 'short'; }
    else if (r.need > 0 && !r.e.noUse.length) { right = 'Covered'; tone = 'ok'; }
    else right = '—';
    const need = r.need > 0 ? 'need ' + both(r.need, r.unit).main : (r.e.noUse.length ? 'no usage yet' : '');
    const warn = r.noUnit || (!r.vendor && !(r.cost > 0) && (r.need > 0 || r.toOrder > 0)) || r.e.noUse.length;
    return '<button type="button" class="vn-row vn-src-row" data-i="' + i + '">'
      + '<span class="vn-src-nm"><b>' + esc(m.name || 'Fabric') + (warn ? '<i class="vn-src-dot" title="Needs a detail"></i>' : '') + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>'
      + '<span class="vn-src-rt"><b class="' + tone + '">' + esc(right) + '</b>' + (need ? '<small>' + esc(need) + '</small>' : '') + '</span><i class="vn-src-chev" aria-hidden="true"></i></button>';
  }
  function notesHtml(){
    const box = document.getElementById('src-needs'); if (!box) return '';
    const flags = $$('.fn-flags li', box).map(li => li.innerHTML);
    const how = $$(':scope > .fn-how', box).map(p => p.innerHTML);
    let h = '';
    if (flags.length) h += '<div class="vn-src-h">Check</div><div class="vn-list vn-src-flags">' + flags.map(f => '<div class="vn-row"><i class="vn-src-dot"></i><span>' + f + '</span></div>').join('') + '</div>';
    if (how.length) h += '<details class="vn-src-how"><summary>How this is counted</summary>' + how.map(t => '<p>' + t + '</p>').join('') + '</details>';
    return h;
  }

  let last = null;   // the rows the list was drawn from, for the read view
  function paintNeeds(){
    const pane = $('#cp-screen-src .src-pane[data-pane="needs"]'); if (!pane) return;
    let host = $(':scope > .vn-src-needs', pane);
    if (!host) {
      host = document.createElement('div'); host.className = 'vn-src-needs';
      host.addEventListener('click', ev => {
        if (ev.target.closest('[data-act="add"]')) { call('openMatModal'); return; }
        const b = ev.target.closest('.vn-src-row'); if (!b || !last) return;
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
    // Build 761: one plain line and one action (the Materials tab's own
    // "+ Add material", openMatModal).
    if (!d.rows.length) h = gd ? gd : '<div class="vn-src-empty"><p>Add a material and the products that use it. What you need to buy adds up here.</p>'
      + '<button type="button" class="vn-pri" data-act="add">+ Add material</button></div>';
    else h = gd + headline(d.rows) + '<div class="vn-list vn-src-list">' + d.rows.map(rowHtml).join('') + '</div>' + notesHtml();
    if (host.__h !== h) { const open = !!$('.vn-src-how[open]', host); host.__h = h; host.innerHTML = h; if (open) { const dd = $('.vn-src-how', host); if (dd) dd.open = true; } }
    if (!pane.classList.contains('vn-src-on')) pane.classList.add('vn-src-on');
  }

  /* ── the read view ────────────────────────────────────────────────────── */
  function fact(label, qty, unit, opts){
    opts = opts || {};
    if (!(qty > 0)) return '<div class="vn-row vn-src-fact"><span>' + esc(label) + '</span><span class="vn-rt">' + esc(opts.none || '—') + '</span></div>';
    const v = both(qty, unit);
    const sm = [v.own, opts.extra].filter(Boolean).join(' · ');
    return '<div class="vn-row vn-src-fact"><span>' + esc(label) + '</span><span class="vn-rt' + (opts.tone ? ' ' + opts.tone : '') + '"><b>' + esc(v.main) + '</b>'
      + (sm ? '<small>' + esc(sm) + '</small>' : '') + '</span></div>';
  }
  function fabricHtml(r){
    const m = r.m, u = r.unit;
    let h = '<div class="vn-src-sub">' + esc([m.supplier || 'No supplier', r.cost > 0 ? '$' + r.cost.toFixed(2) + ' / ' + unitWord(u) : 'no cost on file'].join(' · ')) + '</div>';
    if (r.noUnit) h += '<div class="vn-src-warn">No unit saved in Sourcing, so it is read as yards. Open the fabric to set it.</div>';
    h += '<div class="vn-list">'
      + fact('Need for open production', r.need, u)
      + fact('On hand', r.onHand, u)
      + fact('On order', r.oo.qty, u, { extra: r.oo.draft > 0 ? (r.oo.draft >= r.oo.qty ? 'draft, not placed' : num(r.oo.draft) + ' ' + unitWord(u) + ' in draft') : '' })
      + (r.vendor ? '<div class="vn-row vn-src-fact"><span>To order</span><span class="vn-rt">The factory buys it</span></div>'
        : fact('To order', r.toOrder, u, { tone: 'short', none: r.need > 0 ? 'Covered' : '—', extra: r.toOrder > 0 && r.cost > 0 ? 'about ' + money(r.toOrder * r.cost) : '' }))
      + '</div>';
    const lines = r.e.lines.slice().sort((a, b) => b.qty - a.qty);
    h += '<div class="vn-sec">Used in</div>';
    if (lines.length) {
      h += '<div class="vn-list vn-src-used">' + lines.map(l => {
        const per = l.converted ? num(l.perRaw) + ' ' + unitWord(l.unitRaw) : num(l.per) + ' ' + unitWord(u);
        const named = l.poId && String(l.label).indexOf(l.poId) >= 0;
        const what = [named ? '' : (l.kind === 'run' ? 'Run' : 'On a PO') + (l.poId ? ' ' + l.poId : ''), l.placement].filter(Boolean).join(' · ');
        return '<div class="vn-row"><span class="vn-src-nm"><b>' + esc(l.label) + '</b>' + (what ? '<small>' + esc(what) + '</small>' : '') + '</span>'
          + '<span class="vn-rt"><b>' + esc(both(l.qty, u).main) + '</b><small>' + esc(l.units + ' × ' + per + (l.waste ? ' + ' + num(l.waste) + '% waste' : '')) + '</small></span></div>';
      }).join('') + '</div>';
    } else h += '<div class="vn-src-note">No open run or PO uses it with a usage per unit yet.</div>';
    if (r.e.noUse.length) h += '<div class="vn-src-warn">No usage per unit on ' + esc(r.e.noUse.join(', ')) + ', so ' + (r.e.noUse.length === 1 ? 'it adds' : 'they add') + ' nothing above. Add the yield in its BOM.</div>';
    if (r.booked > 0) {
      const who = r.e.bookedLines.map(l => l.label + ' ' + l.units + 'u').filter((v, i, a) => a.indexOf(v) === i).join(', ');
      h += '<div class="vn-sec">Not on a run yet</div><div class="vn-src-note">Plan production still has ' + esc(who) + ' to plan, which would need about ' + esc(both(r.booked, u).main) + ' more. It isn\'t in To order.</div>';
    }
    h += '<div class="vn-list vn-src-acts"><button type="button" class="vn-row" data-act="open">' + esc(!r.vendor && (r.noUnit || !(r.cost > 0)) ? 'Add ' + (r.noUnit && !(r.cost > 0) ? 'unit and price' : r.noUnit ? 'unit' : 'price') : 'Open material') + '<i class="vn-src-chev"></i></button></div>';
    return h;
  }
  function openFabric(id){
    const d = rows(); const r = d && d.rows.find(x => x.m.id === id); if (!r) return;
    // Same handlers as the classic row's two buttons.
    const opts = r.vendor ? {} : { action: { label: 'Order this material', run: () => { VN.closeSheet(); call('poOrderFabric', id); VN.schedule(); } } };
    const body = VN.sheet(r.m.name || 'Fabric', fabricHtml(r), opts);
    body.addEventListener('click', ev => {
      const a = ev.target.closest('[data-act="open"]'); if (!a) return;
      VN.closeSheet(); call('openMatModal', id);
    });
  }

  function paint(){
    if (tabOn('needs')) { try { paintNeeds(); } catch(e){ console.warn('[VN sourcing] needs', e); } }
    watch();
  }
  let mo = null;
  function watch(){
    if (mo) return;
    const box = document.getElementById('src-needs'); if (!box) return;
    mo = new MutationObserver(() => VN.schedule());
    mo.observe(box, { childList: true });
  }
})();
