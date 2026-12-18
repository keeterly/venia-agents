/* VENIA OS next design: Production, as one plan (Build 759).
   Presentation only. Nothing here writes STATE, calls save() or keeps storage
   of its own. Product > Production reads as the season's plan in three steps:
     1 What to make   the classic demand table (ordered + extra = to make),
                      folded until asked for; its Extra boxes are the classic
                      ones (ppSetExtra), so every quantity edit is the classic's;
     2 Start the runs the classic Plan production sheet (ppOpen -> ppStart),
                      reached by tapping the page's own "Plan production" button;
     3 Factory, fabric and dates
                      every open run of the season with one status (Can't make
                      delivery / Needs a decision / On track) and its next
                      action, read from the classic rsDeliveryCheck, rsMissing
                      and rsNextMs; a tap opens the classic run page (rsOpen),
                      where the factory, fabric orders and calendar are set.
   Every purchase order stays one tap away (the classic table, folded). */
(function(){
  'use strict';
  if (!window.VN || window.__vnProduction) return;
  window.__vnProduction = true;
  const VN = window.VN, $ = VN.$, $$ = VN.$$, esc = VN.esc;
  const fn = n => typeof window[n] === 'function' ? window[n] : null;
  const call = (n, ...a) => { const f = fn(n); if (f) { try { return f.apply(window, a); } catch(e){ console.warn('[VN production]', n, e); } } };
  const season = () => { try { return PO_DEMAND_SEASON || ''; } catch(e){ return ''; } };   // classic, not stored
  const vDate = d => { try { return window.veniaDate(d); } catch(e){ return String(d || ''); } };
  const ST = () => window.STATE || {};

  /* view state (not stored): which folded parts are open */
  const V = { qty: false, all: false, gone: false, held: false, done: false };
  /* Build 912: Keeter Dec 13: "It should help all pieces that need to be
     produced." Production opens on every season at once (Core's runs were
     hidden while SS27 was picked); the title's season pill narrows it. In
     memory only, for this visit. Build 915: runs with no season are listed
     with the rest, marked "No season". */
  VN.ppAll = VN.ppAll !== false;
  const allSea = () => VN.ppAll !== false;
  const seasonsAll = () => { try { return window.rpSeasons() || []; } catch(e){ return []; } };
  const noSea = po => !!(po && (po.oneOff || !String(po.season || '').trim()));

  const ACTION = [
    [/^no factory/, 'Pick a factory'],
    [/^no quantity/, 'Set the quantity'],
    [/^no in-stock date/, 'Set the in-stock date'],
    [/^no dye decision/, 'Decide on dyeing'],
    [/^no BOM/, 'Add the materials'],
    [/without usage/, 'Add fabric usage'],
    [/^fabric not ordered/, 'Order the fabric'],
    [/trims? not ordered/, 'Order the trims'],
    [/^no cutter/, 'Pick a cutter'],
    [/^no sewing contractor/, 'Pick a sewing contractor'],
    [/without a rate/, 'Add work-order rates']
  ];
  const actionFor = m => { const a = ACTION.find(x => x[0].test(m)); return a ? a[1] : m.charAt(0).toUpperCase() + m.slice(1); };

  function runInfo(po){
    const s = fn('rsStyle') ? window.rsStyle(po) : null;
    let dc = { tone: 'mute', short: '', text: '' }, miss = [], nx = null, moved = null;
    try { dc = window.rsDeliveryCheck(po); } catch(e){}
    try { miss = window.rsMissing(po) || []; } catch(e){}
    try { nx = window.rsNextMs(po); } catch(e){}
    try { moved = fn('rsFactoryMoved') ? window.rsFactoryMoved(po) : null; } catch(e){}
    const cmt = fn('rsMaker') && window.rsMaker(po) === 'cmt';
    const who = cmt ? 'VENIA (LA)' : (po.vendor || 'No factory yet');
    const units = po.units || ((po.items || [])[0] || {}).qty || 0;
    let st, next;
    if (!s) { st = 'warn'; next = 'Its style is no longer on file'; miss = []; }
    else if (dc.tone === 'bad') { st = 'bad'; next = miss.length ? actionFor(miss[0]) : 'Shorten the lead or move the delivery'; }
    else if (moved) { st = 'warn'; next = 'Move it to ' + ((moved.to || {}).name || 'the new factory'); }
    else if (miss.length) { st = 'warn'; next = actionFor(miss[0]); }
    else if (dc.tone === 'mute') { st = 'warn'; next = 'Fill in the calendar'; }
    else { st = 'ok'; next = nx ? nx.l + ' by ' + vDate(nx.date) : 'Nothing due'; }
    return { po, s, dc, miss, st, next, who, units };
  }
  const ST_L = { bad: "Can't make delivery", warn: 'Needs a decision', ok: 'On track' };

  let memo = null;
  function data(){
    const now = Date.now();
    if (memo && now - memo.t < 250 && memo.sea === season()) return memo.d;
    const d = data0(); memo = { t: now, sea: d.sea, d }; return d;
  }
  function data0(){
    const all = allSea();
    const sea = all ? 'All seasons' : season();
    const seas = all ? seasonsAll() : (sea ? [sea] : []);
    let rows = [], runs = [];
    seas.forEach(x => { try { if (fn('ppRows')) rows = rows.concat(window.ppRows(x).map(r => Object.assign(r, { sea: x }))); } catch(e){} });
    try { runs = fn('rsRuns') ? window.rsRuns().filter(p => (fn('poOpen') ? window.poOpen(p) : true) && (all || noSea(p) || String(p.season || '').trim() === sea)) : []; } catch(e){ runs = []; }
    const make = rows.filter(r => r.toMake > 0);
    const cands = rows.filter(r => r.toPlan > 0 && !r.run && !r.s.ppHold);   // Build 797: held products wait
    const info = runs.map(runInfo);
    const order = { bad: 0, warn: 1, ok: 2 };
    info.sort((a, b) => (order[a.st] - order[b.st]) || String((a.s || {}).name || '').localeCompare(String((b.s || {}).name || '')));
    const d = { sea, all, rows, make, cands, info };
    d.orders = ordersData(d);   // Build 924
    return d;
  }

  function topHtml(d){
    const root = document.getElementById('production-content');
    const line = root ? ((($('#pp-season .sec-head + div', root) || {}).textContent) || '').trim() : '';
    const n = d.make.length, units = d.make.reduce((a, r) => a + r.toMake, 0);
    const names = d.make.slice(0, 3).map(r => (r.s.name || 'Untitled') + ' ' + r.toMake).join(' · ') + (n > 3 ? ' · +' + (n - 3) + ' more' : '');
    const toPlan = d.cands.reduce((a, r) => a + r.toPlan, 0);
    const c = { bad: 0, warn: 0, ok: 0 }; d.info.forEach(x => c[x.st]++);
    const s1 = n > 0, s2 = s1 && !d.cands.length && d.info.length > 0, s3 = d.info.length > 0 && !c.bad && !c.warn;
    const num = (i, done) => '<span class="vn-pp-n' + (done ? ' done' : '') + '">' + (done ? '✓' : i) + '</span>';
    const row = (a, i, done, title, sub, rt, tone) => '<button type="button" class="vn-row vn-pp-step" data-a="' + a + '">' + num(i, done)
      + '<span class="vn-pp-sn"><b>' + esc(title) + '</b><small>' + esc(sub) + '</small></span><span class="vn-rt ' + (tone || '') + '">' + esc(rt) + '</span><i aria-hidden="true">›</i></button>';
    const runBits = [d.info.length + ' run' + (d.info.length === 1 ? '' : 's')];
    if (c.bad) runBits.push(c.bad + " can't make delivery");
    if (c.warn) runBits.push(c.warn + ' need' + (c.warn === 1 ? 's' : '') + ' a decision');
    if (c.ok) runBits.push(c.ok + ' on track');
    let h = '<div class="vn-pp-h">' + esc(d.sea) + ' production plan</div>'
      + (line ? '<div class="vn-pp-line">' + esc(line) + '</div>' : '')
      + '<div class="vn-list vn-pp-steps">'
      + row('qty', 1, s1, 'What to make', n ? n + ' style' + (n === 1 ? '' : 's') + ', ' + units + ' units: ' + names : 'Nothing ordered for ' + d.sea + ' yet. Add extra units to plan stock.', V.qty ? 'Hide' : (toPlan ? toPlan + ' to plan' : 'Quantities'), toPlan ? 'warn' : '')
      + (d.cands.length
        ? row('plan', 2, false, 'Start the runs', d.cands.length + ' style' + (d.cands.length === 1 ? '' : 's') + ' to make with no run yet: ' + d.cands.slice(0, 3).map(r => r.s.name).join(', ') + (d.cands.length > 3 ? '…' : ''), 'Plan ' + d.cands.length, 'warn')
        : row('produce', 2, s2, 'Start the runs', d.info.length ? 'Every style to make has a run. Produce another style.' : 'No runs yet. Produce a style, or add quantities first.', s2 ? 'Done' : 'Produce', ''))
      + row('runs', 3, s3, 'Factory, fabric and dates', d.info.length ? runBits.join(' · ') : 'Each run gets its factory, fabric orders and calendar here.', d.info.length ? (c.bad ? c.bad + " can't make it" : c.warn ? c.warn + ' to decide' : 'On track') : '—', c.bad ? 'bad' : c.warn ? 'warn' : d.info.length ? 'good' : '')
      + '</div>';
    return h;
  }
  function runRow(x, st, forTxt){
    let nm = (x.s && x.s.name) || (((x.po.items || [])[0] || {}).name) || x.po.id, code = (x.s && x.s.styleId) || '';
    // A line named "VN-SS27-UB01 HORDEUM SHORTS": the code reads under the name.
    const mm = !x.s && /^([A-Z]{2,}-[A-Z0-9-]+)\s+(.+)$/.exec(nm); if (mm) { code = mm[1]; nm = mm[2]; }
    const col = x.po.colour || (x.s && x.s.colors) || '';
    const one = noSea(x.po) ? 'No season' + (x.po.oneOff && x.po.oneOff.who ? ', for ' + x.po.oneOff.who : '') : '';
    const sea = allSea() && !noSea(x.po) ? String(x.po.season || '').trim() : '';
    let word = ''; try { word = window.rsStateWord ? window.rsStateWord(x.po) : ''; } catch(e){}
    const sub = [word, one, col, x.units + ' unit' + (x.units === 1 ? '' : 's'), forTxt || '', x.who, sea || code].filter(Boolean).join(' · ');
    // Build 820: one next step per run; the rest to settle is on its run page.
    const why = st === 'bad' ? (x.dc.short || ST_L.bad) : '';
    return '<button type="button" class="vn-row vn-pp-run vn-g-row" data-run="' + esc(x.po.id) + '"><span class="vn-pp-dot ' + st + '" aria-hidden="true"></span>'
      + '<span class="vn-pp-sn"><b>' + esc(nm) + '</b><small>' + esc(sub) + '</small></span>'
      + '<span class="vn-pp-nx"><b class="' + st + '">' + esc(x.next) + '</b>' + (why ? '<small>' + esc(why) + '</small>' : '') + '</span><i aria-hidden="true">›</i></button>';
  }
  function runsHtml(d){
    let h = '<div class="vn-pp-h2" id="vn-pp-runs-h">' + esc(d.sea) + ' runs</div>';
    if (!d.info.length) return h + '<div class="vn-pp-empty">No open runs for ' + esc(d.sea) + '. Start them from step 2.</div>';
    ['bad', 'warn', 'ok'].forEach(st => {
      const all = d.info.filter(x => x.st === st); if (!all.length) return;
      // Build 772: runs whose product is no longer on file fold into one row
      // (each still opens its run page once the row is open).
      const gone = all.filter(x => !x.s), list = all.filter(x => x.s);
      h += secH(ST_L[st], all.length, st) + '<div class="vn-list">';
      list.forEach(x => { h += runRow(x, st); });
      if (gone.length) {
        h += '<button type="button" class="vn-row vn-pp-allrow vn-pp-gone" data-a="gone"><span class="vn-pp-sn"><b>' + gone.length + ' run' + (gone.length === 1 ? '' : 's') + ' for products no longer in the line</b>'
          + '<small>Their product is no longer on file. Open one to see its factory and code.</small></span><span class="vn-rt">' + (V.gone ? 'Hide' : 'Show') + '</span><i aria-hidden="true">›</i></button>';
        if (V.gone) gone.forEach(x => { h += runRow(x, st); });
      }
      h += '</div>';
    });
    return h;
  }
  /* ── Build 799: Production as one season plan ────────────────────────
     Keeter: "Look at how production is organized. It's a bit confusing right
     now." One list per season, grouped Needs a run / In progress / Done (and
     On hold, folded): every product says how many to make and its one next
     step. A product opens one sheet (sizes, Extra, what's in hand, its run,
     hold); a run opens its page. Fabric the runs still need is one line. The
     explainer is behind ⓘ, the classic quantities table one row away. Every
     figure is the classic's (ppRows, rsRuns, rsDeliveryCheck, rsGuide,
     rsMatNeed, rsLineCovered); every change is a classic handler on a tap. */
  const plural2 = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const sizesTxt = (s, o) => { try { return window.ppSizesText ? window.ppSizesText(s, o) : ''; } catch(e){ return ''; } };
  function rowSizes(r){
    const sz = Object.assign({}, r.ord.sizes || {});
    let ex = {}; try { ex = window.ppExtraSizesFor ? window.ppExtraSizesFor(r.s, r.ord, r.extra) : {}; } catch(e){}
    Object.keys(ex).forEach(k => { sz[k] = (sz[k] || 0) + ex[k]; });
    return Object.keys(sz).length > 1 ? sizesTxt(r.s, sz) : '';
  }
  function fabricNeeds(d){
    const out = {};
    d.info.forEach(x => {
      const run = x.po, s = x.s; if (!s) return;
      let dd; try { dd = JSON.parse(JSON.stringify(run)); } catch(e){ return; }
      dd.qty = ((run.items || [])[0] || {}).qty || run.units || 0;
      if (dd.bomShared && fn('rsBomFromStyle')) dd.bom = window.rsBomFromStyle(s);
      if (!(dd.qty > 0)) return;
      const seen = {};
      (dd.bom || []).forEach(l => {
        try {
          if (!l || !l.matId || seen[l.matId] || !window.rsIsFabricLine(l) || !(parseFloat(l.qty) > 0)) return;
          seen[l.matId] = 1;
          const m = ((ST().materials) || []).find(y => y.id === l.matId); if (!m) return;
          const gap = Math.max(0, Math.ceil(window.rsMatNeed(dd, l, dd.qty)) - window.rsLineCovered(dd, l));
          if (!gap) return;
          const k = m.id;
          out[k] = out[k] || { m, unit: m.unit || l.unit || 'yd', qty: 0, runs: [] };
          out[k].qty += gap; out[k].runs.push({ id: run.id, name: s.name || '', qty: gap });
        } catch(e){}
      });
    });
    return Object.values(out).sort((a, b) => b.qty - a.qty);
  }
  /* ── Build 924: Production as one story ─────────────────────────────
     Keeter Dec 13: "Product | Production is confusing to me ... Runs and
     Purchase orders -- is this all the styles being ordered?" The page now
     reads top to bottom as who is waiting, what is being made for them, and
     what to buy:
       Orders to fill  open wholesale and private orders from Sales, and
                       Shopify orders not yet sent (read live, read only);
                       each piece says on a run, in stock, or not started.
       Making          products not started yet (with Start production), then
                       one row per run saying who it is for ("for Devastator
                       2 · Alicia 1 · stock 5") and its next step.
       To buy          fabric to order, every purchase order folded under it.
     "+ Private order" saves an order in Sales (kind 'private'), so private
     clients sit alongside wholesale buyers. Nothing here writes Shopify. */
  const SHOP = { at: 0, orders: null, err: '', busy: false };
  const shopOn = () => { try { return typeof window.shopifyConnected === 'function' ? !!window.shopifyConnected() : !!window._shopifyServerConfigured; } catch(e){ return false; } };
  function shopFetch(){
    if (SHOP.busy || Date.now() - SHOP.at < 5 * 60e3 || !shopOn() || typeof window.shopifyProxy !== 'function') return;
    SHOP.busy = true;
    window.shopifyProxy('orders', { status: 'open', limit: 50 }).then(d => {
      SHOP.orders = (d && d.orders) || []; SHOP.err = '';
    }).catch(e => { SHOP.err = String((e && e.message) || e || 'error'); }).then(() => {
      SHOP.at = Date.now(); SHOP.busy = false; memo = null; VN.schedule();
    });
  }
  const normT = t => String(t || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
  const STOPW = { THE: 1, AND: 1, IN: 1, OF: 1, A: 1 };
  function styleForLine(li){
    const styles = (ST().styles || []).filter(x => x && x.status !== 'archived');
    // Build 932: a line pointed at a product by hand is remembered by its
    // name on that product (shopifyLineNames), and that choice wins.
    const t0 = normT(li.title);
    if (t0) { const r = styles.find(x => Array.isArray(x.shopifyLineNames) && x.shopifyLineNames.indexOf(t0) >= 0); if (r) return r; }
    const pid = li.product_id != null ? String(li.product_id) : '';
    if (pid && fn('styleShopifyIds')) { const s = styles.find(x => window.styleShopifyIds(x).indexOf(pid) >= 0); if (s) return s; }
    if (li.sku && fn('invSkuStyleId')) { const id = window.invSkuStyleId(li.sku); const s = id && styles.find(x => x.id === id); if (s) return s; }
    const t = normT(li.title); if (!t) return null;
    // Several records can share one name (a product and its samples): the
    // one with an open run, else the one sold in the shop, else the newest.
    let runs = []; try { runs = window.rsRuns().filter(p => (fn('poOpen') ? window.poOpen(p) : true)); } catch(e){}
    const pick = list => list.slice().sort((a, b) => ((runs.some(p => runSid(p) === b.id) ? 1 : 0) - (runs.some(p => runSid(p) === a.id) ? 1 : 0))
      || (((b.shopifySkus || []).length ? 1 : 0) - ((a.shopifySkus || []).length ? 1 : 0)) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))[0];
    const ex = styles.filter(x => normT(x.name) === t); if (ex.length) return pick(ex);
    // Words shared with the product name ("Vivienne Duster" is VIVIENNE -
    // SINGLE LAYER DUSTER, not VIVIENNE COAT): two at least, one clear best.
    const want = t.split(' ').filter(w => w.length > 1 && !STOPW[w]);
    let bs = 0, top = [];
    styles.forEach(x => { const have = normT(x.name).split(' '); const n = want.filter(w => have.indexOf(w) >= 0).length; if (n > bs) { bs = n; top = [x]; } else if (n && n === bs) top.push(x); });
    if (bs < 2 || !top.length || new Set(top.map(x => normT(x.name))).size > 1) return null;
    return pick(top);
  }
  const sizesOf = s => { try { const z = s ? window.rsSizesFor(s) : []; return z && z.length ? z : ['XS', 'S', 'M', 'L', 'XL']; } catch(e){ return ['XS', 'S', 'M', 'L', 'XL']; } };
  // A Shopify variant "Black / S" names its size: the part that is one of
  // the product's sizes.
  function sizeFromVariant(s, v, q){
    if (!s || !v) return null;
    const list = sizesOf(s), parts = String(v).split('/').map(x => x.trim().toUpperCase());
    const k = list.find(z => parts.indexOf(String(z).toUpperCase()) >= 0);
    return k ? { [k]: q } : null;
  }
  const addSz = (a, b) => { if (!b) return a; const o = Object.assign({}, a || {}); Object.keys(b).forEach(k => { o[k] = (o[k] || 0) + (parseInt(b[k], 10) || 0); }); return o; };
  const szText = z => Object.keys(z || {}).filter(k => z[k] > 0).map(k => k + ' ' + z[k]).join(', ');
  const sameCol = (a, b) => { a = String(a || '').trim().toLowerCase(); b = String(b || '').trim().toLowerCase(); return !a || !b || a === b || a.indexOf(b) >= 0 || b.indexOf(a) >= 0; };
  const runSid = po => { const s = fn('rsStyle') ? window.rsStyle(po) : null; return (s && s.id) || po.styleId || ((po.items || [])[0] || {}).styleId || ''; };
  function ordersData(d){
    const out = [];
    const sea = d.all ? '' : d.sea;
    (((window.VeniaOS && window.VeniaOS.get('sales.orders')) || ST().slOrders) || []).forEach(o => {
      if (!o || ['draft', 'cancelled', 'shipped', 'delivered'].includes(o.status) || o.inventoryApplied) return;
      let os = ''; try { os = window.ppOrderSeason(o) || ''; } catch(e){}
      if (sea && os && os !== sea) return;
      const items = (o.items || []).map((it, ix) => it && (parseInt(it.qty, 10) || 0) > 0 ? ({ ix, fromStock: !!it.fromStock, sizes: Object.assign({}, it.sizes || {}), sid: it.styleId || '', name: it.name || '', color: it.color || it.colour || '', qty: (function(){ try { return window.ppItemUnits(it); } catch(e){ return parseInt(it.qty, 10) || 0; } })() }) : null).filter(Boolean);
      if (!items.length) return;
      out.push({ kind: o.kind === 'private' ? 'private' : 'sales', id: o.id, who: o.account || 'Order', when: String(o.deliveryDate || o.shipStart || '').slice(0, 10), items, sea: os });
    });
    (SHOP.orders || []).forEach(o => {
      if (!o || o.cancelled_at || ['refunded', 'voided'].includes(o.financial_status) || !(o.fulfillment_status == null || o.fulfillment_status === 'partial')) return;
      const items = (o.line_items || []).map(li => {
        const q = li.fulfillable_quantity != null ? li.fulfillable_quantity : li.quantity;
        if (!(q > 0) || li.gift_card) return null;
        const s = styleForLine(li);
        return { sid: s ? s.id : '', name: (s && s.name) || li.title || li.name || '', title: li.title || li.name || '', color: '', qty: q, size: li.variant_title || '', sizes: sizeFromVariant(s, li.variant_title, q) };
      }).filter(Boolean);
      if (!items.length) return;
      const c = o.customer || {}, b = o.billing_address || o.shipping_address || {};
      const who = [c.first_name, c.last_name].filter(Boolean).join(' ') || b.name || o.email || 'Shopify customer';
      out.push({ kind: 'shopify', id: String(o.id), num: o.name || ('#' + (o.order_number || '')), who, when: String(o.created_at || '').slice(0, 10), items, paid: o.financial_status });
    });
    // What each piece rests on: an open run of the product in its colour,
    // else stock, else nothing yet. Runs get the list of who they are for.
    let runs = []; try { runs = window.rsRuns().filter(p => (fn('poOpen') ? window.poOpen(p) : true)); } catch(e){}
    const forRun = {};
    out.forEach(o => o.items.forEach(it => {
      it.st = 'none';
      if (it.fromStock) { it.st = 'from'; return; }   // Build 928
      if (!it.sid || !(ST().styles || []).some(x => x && x.id === it.sid)) { it.st = 'unknown'; return; }
      const run = runs.find(p => runSid(p) === it.sid && sameCol(p.colour, it.color));
      if (run) { it.st = 'run'; it.run = run.id; it.placed = (run.status || 'draft') !== 'draft'; (forRun[run.id] = forRun[run.id] || []).push({ who: o.who, qty: it.qty }); return; }
      const s = (ST().styles || []).find(x => x && x.id === it.sid);
      let have = 0; try { have = s ? window.invStockEffective(s).units : 0; } catch(e){}
      if (have >= it.qty) it.st = 'stock';
    }));
    out.forEach(o => { o.n = o.items.reduce((a, it) => a + it.qty, 0); o.todo = o.items.filter(it => it.st === 'none').length; o.unknown = o.items.filter(it => it.st === 'unknown').length; });
    out.sort((a, b) => (b.todo - a.todo) || String(a.when || '9').localeCompare(String(b.when || '9')));
    return { list: out, forRun };
  }
  const firstName = w => { const t = String(w || '').trim(); return t.split(/\s+/)[0] || t; };
  function forLine(x, D){
    const f = D.forRun[x.po.id] || []; if (!f.length) return '';
    const by = {}; f.forEach(y => { by[y.who] = (by[y.who] || 0) + y.qty; });
    const sum = f.reduce((a, y) => a + y.qty, 0);
    const bits = Object.keys(by).map(k => firstName(k) + ' ' + by[k]);
    if (x.units > sum) bits.push('stock ' + (x.units - sum));
    return 'for ' + bits.join(' · ');
  }
  const ST_PIECE = { run: 'On a run', stock: 'In stock', from: 'From stock, not made', none: 'Not started', unknown: 'Not in VENIA OS' };
  function orderRow(o){
    const sub = [o.kind === 'shopify' ? 'Shopify ' + o.num : o.kind === 'private' ? 'Private order' : '', plural2(o.n, 'piece'), o.when ? (o.kind === 'shopify' ? 'ordered ' : 'deliver by ') + vDate(o.when) : ''].filter(Boolean).join(' · ');
    const tone = o.todo ? 'warn' : o.unknown ? 'warn' : 'ok';
    const rt = o.todo ? o.todo + ' not started' : o.unknown ? o.unknown + ' to match' : o.items.every(it => it.st === 'stock' || it.st === 'from') ? 'In stock' : 'Being made';
    return '<button type="button" class="vn-row vn-pp-run vn-pp-ord" data-ord="' + esc(o.kind + ':' + o.id) + '"><span class="vn-pp-dot ' + tone + '" aria-hidden="true"></span><span class="vn-pp-sn"><b>' + esc(o.who) + '</b><small>' + esc(sub) + '</small></span>'
      + '<span class="vn-pp-nx"><b class="' + tone + '">' + esc(rt) + '</b></span><i aria-hidden="true">›</i></button>';
  }
  function ordersHtml(d){
    const D = d.orders;
    let h = '<div class="vn-sec vn-pp-sec vn-pp-sec-a"><span>Orders to fill</span>' + (D.list.length ? '<b>' + D.list.length + '</b>' : '') + '<button type="button" class="vn-pp-add" data-a="private">+ Private order</button></div>';
    if (D.list.length) h += '<div class="vn-list">' + D.list.map(orderRow).join('') + '</div>';
    else h += '<div class="vn-pp-empty">No open orders' + (d.all ? '' : ' for ' + esc(d.sea)) + '.</div>';
    if (shopOn() && SHOP.err && !SHOP.orders) h += '<p class="vn-pp-fnote">Shopify orders couldn’t be read just now. They show here once it answers.</p>';
    else if (shopOn() && !SHOP.at) h += '<p class="vn-pp-fnote">Reading Shopify orders…</p>';
    return h;
  }
  function planHtml(d){
    const c = { bad: 0, warn: 0, ok: 0 }; d.info.forEach(x => c[x.st]++);
    let h = (call('productionStylesHTML', call('poList') || [], d.all ? '' : d.sea) || '') + ordersHtml(d);
    // Making: what is not started yet first, then every run.
    const needs = d.cands, held = d.rows.filter(r => r.s.ppHold && r.toPlan > 0 && !r.run);
    const seen = new Set(needs.map(r => r.s.id));
    const extra = [];
    d.orders.list.forEach(o => o.items.forEach(it => {
      if (it.st !== 'none' || seen.has(it.sid)) return;
      const e = extra.find(x => x.sid === it.sid);
      const z = it.sizes && Object.keys(it.sizes).length ? it.sizes : null;
      if (e) { e.qty += it.qty; e.who.push(o.who); e.sizes = e.sizes && z ? addSz(e.sizes, z) : null; } else extra.push({ sid: it.sid, qty: it.qty, who: [o.who], sizes: z ? addSz({}, z) : null });
    }));
    const gone = d.info.filter(x => !x.s), live = d.info.filter(x => x.s);
    const order = ['bad', 'warn', 'ok'];
    live.sort((a, b) => order.indexOf(a.st) - order.indexOf(b.st));
    XSZ = {}; extra.forEach(e => { if (e.sizes) XSZ[e.sid] = e.sizes; });
    const nMaking = needs.length + extra.length + live.length;
    h += '<div class="vn-sec vn-pp-sec vn-pp-sec-a" id="vn-pp-runs-h"><span>Making</span>' + (nMaking ? '<b>' + nMaking + '</b>' : '') + '<button type="button" class="vn-pp-info" data-a="info" aria-label="How the plan works">ⓘ</button></div>';
    if (c.bad) h += '<div class="vn-pp-line">' + esc(plural2(c.bad, 'run') + " can't make delivery") + '</div>';
    h += '<div class="vn-list">';
    needs.forEach(r => {
      const del = r.deliverBy ? 'deliver by ' + vDate(r.deliverBy) : '';
      const sub = ['Make ' + r.toPlan, rowSizes(r), del, d.all ? r.sea : ''].filter(Boolean).join(' · ');
      h += '<button type="button" class="vn-row vn-pp-run vn-pp-need vn-g-row" data-prod="' + esc(r.s.id) + '"><span class="vn-pp-dot warn" aria-hidden="true"></span><span class="vn-pp-sn"><b>' + esc(r.s.name || 'Untitled') + '</b><small>' + esc(sub) + '</small></span>'
        + '<span class="vn-pp-nx"><b class="warn">Not started</b></span><i aria-hidden="true">›</i></button>';
    });
    extra.forEach(e => {
      const s = (ST().styles || []).find(x => x && x.id === e.sid) || {};
      const sub = ['Make ' + e.qty + (e.sizes && szText(e.sizes) ? ' (' + szText(e.sizes) + ')' : ''), 'for ' + [...new Set(e.who.map(firstName))].join(' · '), String(s.season || '').trim()].filter(Boolean).join(' · ');
      h += '<button type="button" class="vn-row vn-pp-run vn-pp-need" data-start="' + esc(e.sid) + '" data-q="' + e.qty + '"><span class="vn-pp-dot warn" aria-hidden="true"></span><span class="vn-pp-sn"><b>' + esc(s.name || 'Untitled') + '</b><small>' + esc(sub) + '</small></span>'
        + '<span class="vn-pp-nx"><b class="warn">Not started</b></span><i aria-hidden="true">›</i></button>';
    });
    live.forEach(x => { h += runRow(x, x.st, forLine(x, d.orders)); });
    if (gone.length) {
      h += '<button type="button" class="vn-row vn-pp-allrow vn-pp-gone" data-a="gone"><span class="vn-pp-sn"><b>' + plural2(gone.length, 'run') + ' for products no longer in the line</b>'
        + '<small>Open one to see its factory and code.</small></span><span class="vn-rt">' + (V.gone ? 'Hide' : 'Show') + '</span><i aria-hidden="true">›</i></button>';
      if (V.gone) gone.forEach(x => { h += runRow(x, x.st, forLine(x, d.orders)); });
    }
    h += '</div>';
    if (!nMaking && !gone.length) h += '<div class="vn-pp-empty">Nothing being made' + (d.all ? '' : ' for ' + esc(d.sea)) + '. Start production to begin a run.</div>';
    const done = d.rows.filter(r => r.toMake > 0 && r.toPlan <= 0 && !r.run);
    const folds = [];
    if (done.length) folds.push('<button type="button" class="vn-row vn-pp-allrow" data-a="done"><span class="vn-pp-sn"><b>' + plural2(done.length, 'product') + ' already covered</b><small>In stock, on order or shipped: nothing more to make</small></span><span class="vn-rt">' + (V.done ? 'Hide' : 'Show') + '</span><i aria-hidden="true">›</i></button>'
      + (V.done ? done.map(r => {
        const have = [r.stock ? r.stock + ' in stock' : '', r.onPo ? r.onPo + ' on order' : '', r.shipped ? r.shipped + ' shipped' : ''].filter(Boolean).join(', ');
        return '<button type="button" class="vn-row vn-pp-run" data-prod="' + esc(r.s.id) + '"><span class="vn-pp-dot ok" aria-hidden="true"></span><span class="vn-pp-sn"><b>' + esc(r.s.name || 'Untitled') + '</b><small>' + esc('Make ' + r.toMake + (have ? ' · covered: ' + have : '')) + '</small></span><i aria-hidden="true">›</i></button>';
      }).join('') : ''));
    if (held.length) folds.push('<button type="button" class="vn-row vn-pp-allrow" data-a="held"><span class="vn-pp-sn"><b>' + plural2(held.length, 'product') + ' on hold</b><small>Kept out of the plan until released: ' + esc(held.slice(0, 3).map(r => r.s.name).join(', ')) + '</small></span><span class="vn-rt">' + (V.held ? 'Hide' : 'Show') + '</span><i aria-hidden="true">›</i></button>'
      + (V.held ? held.map(r => '<button type="button" class="vn-row vn-pp-run" data-prod="' + esc(r.s.id) + '"><span class="vn-pp-dot" aria-hidden="true"></span><span class="vn-pp-sn"><b>' + esc(r.s.name || '') + '</b><small>' + esc('Make ' + r.toPlan + ' when released') + '</small></span><i aria-hidden="true">›</i></button>').join('') : ''));
    if (!d.all) folds.push('<button type="button" class="vn-row vn-pp-allrow" data-a="qty"><span class="vn-pp-sn"><b>Quantities for every ' + esc(d.sea) + ' product</b><small>Ordered, Extra and what is in hand, as a table</small></span><span class="vn-rt">' + (V.qty ? 'Hide' : 'Show') + '</span><i aria-hidden="true">›</i></button>');
    if (folds.length) h += '<div class="vn-list vn-pp-folds">' + folds.join('') + '</div>';
    return h;
  }
  function buyHtml(){
    let h = '<div class="vn-sec vn-pp-sec vn-pp-sec-a"><span>To buy</span></div><div class="vn-list">';
    const ft = VN.fabricTotal ? VN.fabricTotal() : null;
    if (ft && ft.short.length) {
      const one = r => ft.num(r.toOrder) + ' ' + ft.unitWord(r.m.unit || r.unit) + ' ' + (r.m.name || '');
      h += '<button type="button" class="vn-row vn-pp-allrow vn-pp-fab" data-a="fabric"><span class="vn-pp-sn"><b>Fabric to order</b><small>'
        + esc(plural2(ft.short.length, 'fabric') + ': ' + ft.short.slice(0, 2).map(one).join(', ') + (ft.short.length > 2 ? ', +' + (ft.short.length - 2) + ' more' : ''))
        + '</small></span><span class="vn-rt warn">' + esc(ft.text || ft.short.map(r => ft.num(r.toOrder) + ' ' + ft.unitWord(r.m.unit || r.unit)).join(' · ')) + '</span><i aria-hidden="true">›</i></button>';
    } else h += '<div class="vn-row vn-pp-allrow"><span class="vn-pp-sn"><b>Fabric</b><small>Every open run’s fabric is ordered or in stock</small></span></div>';
    return h + allHtml() + '</div>';
  }
  function orderSheet(key){
    const d = data();
    const o = d.orders.list.find(x => x.kind + ':' + x.id === key); if (!o) return;
    const row = (it, n) => {
      const s = it.sid ? (ST().styles || []).find(x => x && x.id === it.sid) : null;
      const st = it.st === 'run' ? (it.placed ? 'Being made' : 'On a run getting ready') : ST_PIECE[it.st];
      const btn = it.st === 'none' ? '<button type="button" class="vn-btn vn-pp-mini" data-st="' + esc(it.sid) + '" data-q="' + it.qty + '" data-n="' + n + '">Start</button>'
        : it.st === 'run' ? '<button type="button" class="vn-btn vn-pp-mini" data-orun="' + esc(it.run) + '">Open run</button>' : '';
      // Build 928: a wholesale or private line can be filled from stock
      // instead of made, and switched back.
      // Build 936 (first built as 934): a wholesale or private line can move to another product.
      const tog = o.kind !== 'shopify' ? (it.st !== 'run' ? '<button type="button" class="vn-link vn-pp-tog" data-fs="' + it.ix + '">' + (it.fromStock ? 'Make it instead' : 'Fill from stock') + '</button>' : '')
          + '<button type="button" class="vn-link vn-pp-tog" data-chg="' + it.ix + '">Wrong product? Change it</button>'
        : o.kind === 'shopify' && it.title ? '<button type="button" class="vn-link vn-pp-tog" data-pick="' + n + '">' + (it.sid ? 'Wrong product? Change it' : 'Pick its product') + '</button>' : '';
      const sz = it.sizes && szText(it.sizes);
      return '<div class="vn-row vn-pp-strow">' + thumb(s) + '<span class="vn-pp-sn"><b>' + esc((s && s.name) || it.name || 'Item') + ' × ' + it.qty + '</b><small>'
        + esc([it.color, sz || it.size, o.kind === 'shopify' && it.title && s && normT(it.title) !== normT(s.name) ? 'Shopify: ' + it.title : '', st].filter(Boolean).join(' · ')) + '</small>' + tog + '</span>' + btn + '</div>';
    };
    const sub = o.kind === 'shopify' ? 'Shopify ' + o.num + ' · ordered ' + vDate(o.when) + (o.paid ? ' · ' + String(o.paid).replace(/_/g, ' ') : '') : [o.kind === 'private' ? 'Private order' : 'Wholesale order', o.when ? 'deliver by ' + vDate(o.when) : '', o.sea].filter(Boolean).join(' · ');
    const note = o.unknown ? '<p class="vn-pp-fnote">' + (o.unknown === 1 ? 'One piece doesn’t match' : o.unknown + ' pieces don’t match') + (o.kind === 'shopify' ? ' a product in VENIA OS by its Shopify code or name. Link the product in Product > Inventory to count it.' : ' a product still in VENIA OS. Open the order to fix it.') + '</p>' : '';
    const opts = o.kind !== 'shopify' ? { action: { label: 'Open order', run: () => { try { VN.closeSheet(); } catch(e){} call('slOpenOrderDetail', o.id); } } } : null;
    const b = VN.sheet(o.who, '<div class="vn-pp-ps"><p class="vn-pp-psub">' + esc(sub) + '</p><div class="vn-list">' + o.items.map(row).join('') + '</div>' + note + '</div>', opts);
    (b.closest('.vn-sheet') || b).addEventListener('click', ev => {
      const cg = ev.target.closest('[data-chg]'); if (cg) { changeLine(o.id, parseInt(cg.dataset.chg, 10), () => setTimeout(() => orderSheet(key), 80)); return; }
      const fs = ev.target.closest('[data-fs]'); if (fs) { setFromStock(o.id, parseInt(fs.dataset.fs, 10)); setTimeout(() => orderSheet(key), 80); return; }
      const pk = ev.target.closest('[data-pick]'); if (pk) { const it = o.items[parseInt(pk.dataset.pick, 10)]; if (it) pickSheet(it.title, sid => { remember(it.title, sid); memo = null; VN.schedule(); setTimeout(() => orderSheet(key), 80); }); return; }
      const t = ev.target.closest('[data-st]'); if (t) { const it = o.items[parseInt(t.dataset.n, 10)] || {}; try { VN.closeSheet(); } catch(e){} startFor(t.dataset.st, parseInt(t.dataset.q, 10) || 1, it.sizes && Object.keys(it.sizes).length ? it.sizes : null); return; }
      const r = ev.target.closest('[data-orun]'); if (r) { try { VN.closeSheet(); } catch(e){} call('rsOpen', r.dataset.orun); }
    });
  }
  function setFromStock(id, ix){
    const o = (ST().slOrders || []).find(x => x && x.id === id); if (!o || !fn('slOrderCommit')) return;
    const items = (o.items || []).map((it, n) => { if (n !== ix) return it; const c = Object.assign({}, it); if (c.fromStock) delete c.fromStock; else c.fromStock = true; return c; });
    call('slOrderCommit', id, { items });
    memo = null; VN.schedule();
  }
  // A product's picture, where it has one (photo, else its 3D render).
  function thumb(s){
    const u = s && String(s.photoUrl || s.cloThumbUrl || '').trim();
    return '<span class="vn-pp-th">' + (u && /^(https:|data:image\/)/i.test(u) ? '<img src="' + esc(u) + '" alt="" loading="lazy" onerror="this.remove()">' : '') + '</span>';
  }
  const stockOf = s => { try { return s ? (window.invStockEffective(s).units || 0) : 0; } catch(e){ return 0; } };
  const CAT_WORDS = [[/\b(HAT|CAP|BERET|BAG|TOTE|BELT|SCARF|GLOVES?|SOCKS?|RING|NECKLACE|EARRINGS?|BRACELET|WALLET|MASK|TIE)\b/, 'Accessories'],
    [/\b(DRESS|GOWN)\b/, 'Dresses'], [/\b(PANTS?|TROUSERS?|SKIRT|SHORTS|JEANS?|LEGGINGS?)\b/, 'Bottoms'],
    [/\b(COAT|JACKET|BLAZER|CLOAK|VEST|DUSTER|PARKA|CAPE|TRENCH)\b/, 'Outerwear']];
  function startFor(sid, qty, sizes){
    const s = (ST().styles || []).find(x => x && x.id === sid) || {};
    setTimeout(() => startSheet({ season: String(s.season || '').trim(), sid, qty, sizes }), 80);
  }
  let XSZ = {};
  /* ── Build 936 (first built as 934): move an order line to another product ──────────────
     Keeter: wholesale and private lines get "Wrong product? Change it" like
     Shopify lines. The line keeps its colour, sizes, quantity and price; its
     styleId (and the name, which carries the product's code) move. If the old
     product's open run in that colour was counting it, the units follow:
     from a draft run they move to the new product's run (ppMoveRunUnits); a
     placed run is left alone and said so. */
  const findOrder = id => (ST().slOrders || []).find(x => x && x.id === id);
  function changeLine(orderId, ix, after){
    const o = findOrder(orderId), it = o && (o.items || [])[ix]; if (!it) return;
    const old = (ST().styles || []).find(x => x && x.id === it.styleId);
    const nm = (old && old.name) || String(it.name || '').replace(/^\S+-\S+-\S+\s+/, '') || 'this piece';
    pickSheet(nm, sid => moveLine(orderId, ix, sid, after), nm);
  }
  function moveLine(orderId, ix, sid, after){
    const o = findOrder(orderId), it = o && (o.items || [])[ix]; if (!it || !fn('slOrderCommit')) return;
    if (it.styleId === sid) { if (after) after(); return; }
    const ns = (ST().styles || []).find(x => x && x.id === sid); if (!ns) return;
    const oldSid = it.styleId, os = (ST().styles || []).find(x => x && x.id === oldSid);
    let runs = []; try { runs = window.rsRuns().filter(p => (fn('poOpen') ? window.poOpen(p) : true)); } catch(e){}
    const oldRun = it.fromStock ? null : runs.find(p => runSid(p) === oldSid && sameCol(p.colour, it.color || it.colour));
    const qty = (function(){ try { return window.ppItemUnits(it); } catch(e){ return parseInt(it.qty, 10) || 0; } })();
    const items = (o.items || []).map((x, n) => n !== ix ? x : Object.assign({}, x, { styleId: sid, name: (ns.styleId ? ns.styleId + ' ' : '') + (ns.name || '') }));
    call('slOrderCommit', orderId, { items });
    memo = null; VN.schedule();
    const done = msg => { try { window.showToast(msg, 'success'); } catch(e){} if (after) after(); };
    const was = (os && os.name) || String(it.name || '').replace(/^\S+-\S+-\S+\s+/, '') || 'old product', now = ns.name || 'the new product';
    const runHas = oldRun ? ((((oldRun.items || [])[0]) || {}).qty || oldRun.units || 0) : 0;
    if (!oldRun || !(runHas > 0) || !(qty > 0)) { done('That piece is now ' + now); return; }
    if ((oldRun.status || 'draft') !== 'draft') { done('That piece is now ' + now + '. The run for ' + was + ' is confirmed, so change it on its run page.'); return; }
    const b = VN.sheet('Move its units too?', '<div class="vn-pp-ps"><p class="vn-pp-psub">' + esc('The run getting ready for ' + was + ' was counting ' + plural2(Math.min(qty, runHas), 'unit') + ' for this order. Move ' + (Math.min(qty, runHas) === 1 ? 'it' : 'them') + ' to ' + now + '?') + '</p>'
      + '<div class="vn-pp-acts"><button type="button" class="vn-btn" data-mv="1">' + esc('Move ' + plural2(Math.min(qty, runHas), 'unit')) + '</button><button type="button" class="vn-btn" data-mv="0">Leave the runs</button></div></div>');
    (b.closest('.vn-sheet') || b).addEventListener('click', ev => {
      const t = ev.target.closest('[data-mv]'); if (!t) return;
      try { VN.closeSheet(); } catch(e){}
      if (t.dataset.mv !== '1') { done('That piece is now ' + now + '. The runs are as they were.'); return; }
      const res = fn('ppMoveRunUnits') ? window.ppMoveRunUnits(oldRun.id, sid, qty, it.sizes || null) : null;
      memo = null; VN.schedule();
      if (!res) { done('That piece is now ' + now + '. The units couldn’t be moved; change the runs on their pages.'); return; }
      done('Moved ' + plural2(res.moved, 'unit') + ' to ' + now + (res.placed && res.placed.length ? ' (its run is confirmed, so add them there by hand)' : res.created && res.created.length ? ', in a new run getting ready' : ''));
    });
  }
  // Sales' order sheet: each piece, with "Change product".
  function linesSheet(orderId){
    const o = findOrder(orderId); if (!o) return;
    const body = () => '<div class="vn-list">' + (o.items || []).map((it, n) => {
      if (!it) return '';
      const s = (ST().styles || []).find(x => x && x.id === it.styleId);
      return '<div class="vn-row vn-pp-strow">' + thumb(s) + '<span class="vn-pp-sn"><b>' + esc((s && s.name) || it.name || 'Item') + ' × ' + (it.qty || 0) + '</b><small>' + esc([it.color || it.colour, szText(it.sizes), s ? pickSub(s) : 'Not a product in VENIA OS'].filter(Boolean).join(' · ')) + '</small>'
        + '<button type="button" class="vn-link vn-pp-tog" data-chg="' + n + '">' + (s ? 'Wrong product? Change it' : 'Pick its product') + '</button></span></div>';
    }).join('') + '</div>';
    const b = VN.sheet('Pieces on ' + (o.account || 'this order'), '<div class="vn-pp-lines">' + body() + '</div>');
    (b.closest('.vn-sheet') || b).addEventListener('click', ev => {
      const cg = ev.target.closest('[data-chg]'); if (!cg) return;
      changeLine(orderId, parseInt(cg.dataset.chg, 10), () => setTimeout(() => linesSheet(orderId), 80));
    });
  }
  // Build 932: point a Shopify line at the right product. Remembered on the
  // product by the line's name, and taken off any other product first.
  function remember(title, sid){
    const t = normT(title); if (!t || !sid) return;
    const now = new Date().toISOString();
    (ST().styles || []).forEach(x => {
      if (!x) return;
      const had = Array.isArray(x.shopifyLineNames) && x.shopifyLineNames.indexOf(t) >= 0;
      if (x.id === sid && !had) { x.shopifyLineNames = (x.shopifyLineNames || []).concat([t]); x.updatedAt = now; }
      else if (x.id !== sid && had) { x.shopifyLineNames = x.shopifyLineNames.filter(y => y !== t); x.updatedAt = now; }
    });
    call('save');
    const s = (ST().styles || []).find(x => x && x.id === sid);
    try { window.showToast('“' + title + '” now counts as ' + ((s && s.name) || 'that product'), 'success'); } catch(e){}
  }
  const pickSub = x => [x.season, x.fabric, x.colors, x.status === 'concept' ? 'concept' : '', stockOf(x) ? stockOf(x) + ' in stock' : ''].filter(Boolean).join(' · ');
  function pickSheet(title, done, what){
    const P = { q: String(title || '').replace(/[^A-Za-z0-9 ]+/g, ' ').trim().split(/\s+/)[0] || '' };
    const body = () => {
      const styles = (ST().styles || []).filter(x => x && x.status !== 'archived');
      const q = P.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
      const hits = q.length ? styles.filter(x => q.every(w => ((x.name || '') + ' ' + (x.fabric || '') + ' ' + (x.colors || '') + ' ' + (x.styleId || '') + ' ' + (x.season || '')).toLowerCase().indexOf(w) >= 0)).slice(0, 12) : [];
      return '<p class="vn-pp-psub">' + (what ? 'Which product should ' + esc(what) + ' be? Its colour, sizes and price stay.' : 'Which product is “' + esc(title) + '”? Orders with this name will count as it from now on.') + '</p>'
        + '<input type="search" class="vn-pp-oneq vn-pp-stsearch" data-f="pq" placeholder="Find a product" aria-label="Find a product" autocomplete="off" value="' + esc(P.q) + '">'
        + (hits.length ? '<div class="vn-list">' + hits.map(x => '<button type="button" class="vn-row vn-pp-allrow vn-pp-hit" data-pid="' + esc(x.id) + '">' + thumb(x) + '<span class="vn-pp-sn"><b>' + esc(x.name || 'Untitled') + '</b><small>' + esc(pickSub(x)) + '</small></span><span class="vn-rt">Pick</span></button>').join('') + '</div>' : '<div class="vn-pp-empty">No product matches.</div>');
    };
    const b = VN.sheet('Pick the product', '<div class="vn-pp-pick">' + body() + '</div>');
    const w = b.closest('.vn-sheet') || b, box = $('.vn-pp-pick', w);
    w.addEventListener('input', ev => { if (ev.target.dataset.f !== 'pq') return; P.q = ev.target.value || ''; box.innerHTML = body(); const i = $('[data-f="pq"]', box); if (i) { i.focus(); const n = i.value.length; try { i.setSelectionRange(n, n); } catch(e){} } });
    w.addEventListener('click', ev => { const t = ev.target.closest('[data-pid]'); if (!t || !box.contains(t)) return; try { VN.closeSheet(); } catch(e){} done(t.dataset.pid); });
  }
  /* + Private order: who, what, by when. Saved in Sales as a confirmed order
     (kind 'private') through the classic slOrderCommit. buyerSyncedAt is set
     so saving it never moves a buyer in the CRM. */
  const PRIV = { who: '', when: '', note: '', q: '', items: [] };
  function privBody(){
    const styles = (ST().styles || []).filter(x => x && x.status !== 'archived');
    const raw = PRIV.q.trim(), q = raw.toLowerCase().split(/\s+/).filter(Boolean);
    const hits = q.length ? styles.filter(x => !PRIV.items.some(i => i.sid === x.id) && q.every(w => ((x.name || '') + ' ' + (x.fabric || '') + ' ' + (x.colors || '') + ' ' + (x.styleId || '') + ' ' + (x.season || '')).toLowerCase().indexOf(w) >= 0)).slice(0, 8) : [];
    const exact = raw && styles.some(x => String(x.name || '').trim().toLowerCase() === raw.toLowerCase());
    const line = (i, n) => {
      const s = i.sid ? styles.find(x => x.id === i.sid) : null, have = stockOf(s);
      const sub = i.sid ? [s && s.fabric, s && s.season, have ? have + ' in stock' : 'None in stock'].filter(Boolean).join(' · ') : 'New product, saved with the order';
      return '<div class="vn-row vn-pp-strow vn-pp-pline" data-i="' + n + '">' + thumb(s) + '<span class="vn-pp-sn"><b>' + esc(i.name) + '</b><small>' + esc(sub) + '</small><input type="text" class="vn-pp-col" data-f="col" value="' + esc(i.color) + '" placeholder="Colour" aria-label="Colour">'
        + '<span class="vn-pp-seg" role="group" aria-label="Make it or fill from stock"><button type="button" data-mk="0" class="' + (i.fromStock ? '' : 'on') + '" aria-pressed="' + !i.fromStock + '">Make it</button><button type="button" data-mk="1" class="' + (i.fromStock ? 'on' : '') + '" aria-pressed="' + !!i.fromStock + '">From stock</button></span>'
        // Build 932: sizes, one box each; the quantity is their sum.
        + (i.showSz ? '<span class="vn-pp-szs">' + sizesOf(s).map(z => '<label>' + esc(z) + '<input type="number" min="0" inputmode="numeric" data-f="sz" data-z="' + esc(z) + '" value="' + ((i.sizes || {})[z] || '') + '" placeholder="0"></label>').join('') + '</span>'
          : '<button type="button" class="vn-link vn-pp-tog" data-sz="1">' + (szText(i.sizes) ? 'Sizes: ' + esc(szText(i.sizes)) : 'Add sizes') + '</button>') + '</span>'
        + '<span class="vn-rt"><input type="number" min="1" inputmode="numeric" class="vn-pp-extra" data-f="qty" value="' + i.qty + '" aria-label="How many"' + (szText(i.sizes) ? ' readonly' : '') + '></span><button type="button" class="vn-pp-x" data-rm="' + n + '" aria-label="Remove">✕</button></div>';
    };
    return '<label class="vn-pp-lab">Who it’s for<input type="text" class="vn-pp-oneq" data-f="who" value="' + esc(PRIV.who) + '" placeholder="Name" autocomplete="off"></label>'
      + (PRIV.items.length ? '<div class="vn-list">' + PRIV.items.map(line).join('') + '</div>' : '')
      + '<input type="search" class="vn-pp-oneq vn-pp-stsearch" data-f="q" placeholder="' + (PRIV.items.length ? 'Add another product' : 'Find a product') + '" aria-label="Find a product" autocomplete="off" value="' + esc(PRIV.q) + '">'
      + (hits.length || (raw && !exact) ? '<div class="vn-list">' + hits.map(x => '<button type="button" class="vn-row vn-pp-allrow vn-pp-hit" data-add="' + esc(x.id) + '">' + thumb(x) + '<span class="vn-pp-sn"><b>' + esc(x.name || 'Untitled') + '</b><small>' + esc(pickSub(x)) + '</small></span><span class="vn-rt">Add</span></button>').join('')
        + (raw && !exact ? '<button type="button" class="vn-row vn-pp-allrow vn-pp-hit" data-new="1"><span class="vn-pp-th vn-pp-plus" aria-hidden="true">+</span><span class="vn-pp-sn"><b>Create “' + esc(raw) + '” as a product</b><small>Added to this order; fill in its details later in Product</small></span><span class="vn-rt">Create</span></button>' : '') + '</div>' : '')
      + '<label class="vn-pp-lab">Needed by<input type="date" class="vn-pp-oneq" data-f="when" value="' + esc(PRIV.when) + '"></label>'
      + '<label class="vn-pp-lab">Note<input type="text" class="vn-pp-oneq" data-f="note" value="' + esc(PRIV.note) + '" placeholder="Optional" autocomplete="off"></label>'
      + '<p class="vn-pp-fnote">Saved in Sales with your other orders. “From stock” pieces aren’t made. Nothing is charged or sent.</p>';
  }
  function privateSheet(){
    PRIV.who = ''; PRIV.when = ''; PRIV.note = ''; PRIV.q = ''; PRIV.items = [];
    const save = () => {
      const who = PRIV.who.trim();
      const items = PRIV.items.filter(i => i.qty > 0);
      if (!who) { try { window.showToast('Add who it’s for'); } catch(e){} return; }
      if (!items.length) { try { window.showToast('Add a product'); } catch(e){} return; }
      if (!fn('slOrderCommit')) return;
      // Build 928: a product typed in that isn't in VENIA OS yet is made now,
      // as a concept with just its name (Product's own styleCreateConcept).
      const fresh = items.filter(i => !i.sid);
      if (fresh.length && !fn('styleCreateConcept')) { try { window.showToast('Product isn’t switched on, so new products can’t be made here'); } catch(e){} return; }
      fresh.forEach((i, n) => {
        const u = String(i.name).toUpperCase(), cat = (CAT_WORDS.find(c => c[0].test(u)) || [0, 'Tops'])[1];
        const st = window.styleCreateConcept({ name: i.name, category: cat, gender: cat === 'Accessories' ? 'unisex' : '', colors: i.color || '' });
        if (!st) return;
        // Its id is the time in ms: two made in the same ms would share one.
        if ((ST().styles || []).filter(x => x && x.id === st.id).length > 1) { st.id = st.id + '-' + (n + 1); call('save'); }
        i.sid = st.id; i.name = st.name;
      });
      if (items.some(i => !i.sid)) { try { window.showToast('A new product couldn’t be made. Nothing was saved.'); } catch(e){} return; }
      const now = new Date().toISOString(), id = 'ORD-' + Date.now().toString(36).toUpperCase();
      const seas = [...new Set(items.map(i => String(((ST().styles || []).find(x => x && x.id === i.sid) || {}).season || '').trim()))];
      const rec = { account: who, kind: 'private', status: 'confirmed', items: items.map(i => Object.assign({ styleId: i.sid, name: i.name, color: i.color, qty: i.qty, ws: 0, sizes: Object.fromEntries(Object.entries(i.sizes || {}).filter(e => e[1] > 0)), note: '' }, i.fromStock ? { fromStock: true } : {})),
        deliveryDate: PRIV.when || '', shipStart: PRIV.when || '', notes: PRIV.note.trim(), total: 0, currency: 'USD', units: items.reduce((a, i) => a + i.qty, 0),
        buyerSyncedAt: now, createdAt: now };
      if (seas.length === 1 && seas[0]) rec.season = seas[0];
      call('slOrderCommit', id, rec);
      try { VN.closeSheet(); } catch(e){}
      memo = null; VN.schedule();
      try { window.showToast('Saved ' + who + '’s order' + (fresh.length ? ' and ' + plural2(fresh.length, 'new product') : ''), 'success'); } catch(e){}
    };
    const b = VN.sheet('Private order', '<div class="vn-pp-priv">' + privBody() + '</div>', { action: { label: 'Save order', run: save } });
    const w = b.closest('.vn-sheet') || b, box = $('.vn-pp-priv', w);
    const redraw = () => { const a = document.activeElement, f = a && a.dataset && a.dataset.f; box.innerHTML = privBody(); if (f === 'q') { const i = $('[data-f="q"]', box); if (i) { i.focus(); const n = i.value.length; try { i.setSelectionRange(n, n); } catch(e){} } } };
    const add = (s, name) => {
      const cols = s ? String(s.colors || '').split(/\s*,\s*/).filter(Boolean) : [];
      // Stock covers it: fill from stock unless switched back.
      PRIV.items.push({ sid: s ? s.id : '', name: s ? (s.name || 'Untitled') : name, color: cols.length === 1 ? cols[0] : '', qty: 1, fromStock: !!s && stockOf(s) >= 1 });
      PRIV.q = ''; redraw();
    };
    w.addEventListener('click', ev => {
      const a = ev.target.closest('[data-add]');
      if (a && box.contains(a)) { const s = (ST().styles || []).find(x => x && x.id === a.dataset.add); if (s) add(s); return; }
      if (ev.target.closest('[data-new]') && PRIV.q.trim()) { add(null, PRIV.q.trim().slice(0, 60)); return; }
      const sz = ev.target.closest('[data-sz]'); if (sz && box.contains(sz)) { const row = sz.closest('[data-i]'), it = row && PRIV.items[parseInt(row.dataset.i, 10)]; if (it) { it.showSz = true; it.sizes = it.sizes || {}; redraw(); } return; }
      const m = ev.target.closest('[data-mk]'); if (m && box.contains(m)) { const row = m.closest('[data-i]'), it = row && PRIV.items[parseInt(row.dataset.i, 10)]; if (it) { it.fromStock = m.dataset.mk === '1'; redraw(); } return; }
      const r = ev.target.closest('[data-rm]'); if (r && box.contains(r)) { PRIV.items.splice(parseInt(r.dataset.rm, 10), 1); redraw(); }
    });
    w.addEventListener('input', ev => {
      const el = ev.target, f = el.dataset && el.dataset.f; if (!f || !box.contains(el)) return;
      if (f === 'q') { PRIV.q = el.value || ''; redraw(); return; }
      if (f === 'who' || f === 'when' || f === 'note') { PRIV[f] = el.value || ''; return; }
      const row = el.closest('[data-i]'), it = row && PRIV.items[parseInt(row.dataset.i, 10)]; if (!it) return;
      if (f === 'qty') it.qty = Math.max(0, parseInt(el.value, 10) || 0);
      if (f === 'sz') {
        it.sizes = it.sizes || {}; it.sizes[el.dataset.z] = Math.max(0, parseInt(el.value, 10) || 0);
        const n = Object.values(it.sizes).reduce((a, b) => a + b, 0);
        const qi = $('[data-f="qty"]', row);
        if (n > 0) { it.qty = n; if (qi) { qi.value = n; qi.readOnly = true; } } else if (qi) qi.readOnly = false;
      }
      if (f === 'col') it.color = el.value || '';
    });
  }
  function infoSheet(){
    VN.sheet('How Making works', '<div class="vn-pp-info-b"><p><b>Make</b> is what buyers ordered (wholesale and private orders, shipped ones included) plus <b>Extra</b>, what you want on top for stock.</p>'
      + '<p>What is already on a run, in stock or shipped counts against it. What is left is <b>not started</b>. Shopify orders not yet sent show as not started when their product has no run and not enough stock.</p>'
      + '<p><b>Start production</b> adds the units to the product\u2019s run that\u2019s getting ready, or starts a new one. When you\u2019ve agreed it with the factory or your LA makers, tap <b>Confirm the run</b> on its page. Nothing is sent from here, and Money only counts what you pay.</p>'
      + '<p>Each run says who it is for and its next step: factory, fabric or dates.</p></div>');
  }
  /* Build 831: one fabric total. The sheet lists what Sourcing lists, and
     says for each fabric how the number is made: needed, on hand, on order,
     and how much of it this season's runs need. */
  function fabricSheet(){
    const d = data();
    const ft = VN.fabricTotal ? VN.fabricTotal() : null;
    const mine = {}; fabricNeeds(d).forEach(f => { mine[f.m.id] = f; });
    const short = ft ? ft.short : [];
    const u = r => ft.unitWord(r.m.unit || r.unit);
    const row = r => {
      const bits = ['Needs ' + ft.num(r.need) + ' ' + u(r)];
      if (r.onHand > 0) bits.push(ft.num(r.onHand) + ' in stock');
      if (r.oo && r.oo.qty > 0) bits.push(ft.num(r.oo.qty) + ' on order' + (r.oo.draft > 0 ? ' (' + ft.num(r.oo.draft) + ' getting ready)' : ''));
      const m = mine[r.m.id];
      const sea = m ? d.sea + ' runs: ' + m.runs.map(x => x.name + ' ' + x.qty + ' ' + u(r)).join(', ') : '';
      return '<div class="vn-row vn-pp-fabr"><span class="vn-pp-sn"><b>' + esc(r.m.name || '') + '</b><small>' + esc(bits.join(' · ')) + '</small>'
        + (sea ? '<small>' + esc(sea) + '</small>' : '') + '</span><span class="vn-rt"><b>' + esc(ft.num(r.toOrder) + ' ' + u(r)) + '</b></span></div>';
    };
    const b = VN.sheet('Fabric to order', '<div class="vn-pp-fabs">' + (ft && ft.text ? '<div class="vn-pp-ftot"><b>' + esc(ft.text) + ' to order</b></div>' : '') + (short.length ? short.map(row).join('') : '<div class="vn-pp-empty">Every open run’s fabric is ordered or in stock.</div>')
      + '<p class="vn-pp-fnote">The same total as Sourcing: every open run and order, all seasons, usage × units left, less what is in stock and on order. Draft the orders from Sourcing, or from each run’s page.</p></div>',
      { action: { label: 'Open in Sourcing', run: () => { try { VN.closeSheet(); } catch(e){} call('srcOpen'); setTimeout(() => { const t = document.querySelector('#cp-screen-src .ag-nav-item[data-tab="needs"]'); if (t) t.click(); }, 350); } } });
    return b;
  }
  function prodSheet(id){
    const d = data();
    const r = d.rows.find(x => x.s.id === id); if (!r) return;
    const s = r.s, run = r.run, rsea = r.sea || d.sea;
    const fig = (k, v, sub) => '<div class="vn-row vn-pp-fig"><span>' + esc(k) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span><span class="vn-rt">' + v + '</span></div>';
    const ordSz = Object.keys(Object.assign({}, r.ord.sizes || {}, r.ord.shippedSizes || {})).length > 1 ? sizesTxt(s, (function(){ const o = Object.assign({}, r.ord.sizes || {}); Object.entries(r.ord.shippedSizes || {}).forEach(([k, v]) => { o[k] = (o[k] || 0) + v; }); return o; })()) : '';
    const have = [r.onPo ? r.onPo + ' on a run or PO' : '', r.stock ? r.stock + ' in stock' : '', r.shipped ? r.shipped + ' shipped' : ''].filter(Boolean).join(' · ') || 'Nothing yet';
    let want = 0, has = 0;
    if (run) { has = (((run.items || [])[0]) || {}).qty || 0; try { want = r.gap ? window.ppRunTarget(r) : has; } catch(e){ want = has; } }
    const runLine = run ? (function(){ let dc = {}; try { dc = window.rsDeliveryCheck(run); } catch(e){} return esc(run.id) + ' · ' + has + ' units' + (dc.short ? ' · ' + esc(dc.short) : ''); })() : (s.ppHold ? 'On hold' : r.toPlan > 0 ? 'No run yet' : '—');
    const delivery = r.deliverBy ? vDate(r.deliverBy) : run && (run.deliverBy || run.inStockBy) ? (run.deliverBy ? vDate(run.deliverBy) : 'in stock by ' + vDate(run.inStockBy)) : 'No date yet';
    const body = '<div class="vn-pp-ps">'
      + '<p class="vn-pp-psub">' + esc([s.styleId, rsea, s.colors].filter(Boolean).join(' · ')) + '</p>'
      + '<div class="vn-list">'
      + fig('Ordered', '<b>' + r.ord.units + '</b>', ordSz)
      + '<div class="vn-row vn-pp-fig"><span>Extra<small>' + esc(r.extraFromRun ? r.extraFromRun + ' come from the run' : 'Units on top of orders') + '</small></span><span class="vn-rt"><input type="number" min="0" inputmode="numeric" class="vn-pp-extra" value="' + (r.extra || '') + '" placeholder="0" aria-label="Extra units"></span></div>'
      + fig('Make', '<b>' + r.toMake + '</b>', rowSizes(r))
      + fig('In hand', esc(have))
      + fig('Still to plan', '<b>' + Math.max(0, r.toPlan) + '</b>')
      + fig('Delivery', esc(delivery))
      + fig('Run', runLine)
      + '</div>'
      + '<div class="vn-pp-acts">'
      + (Object.keys(r.ord.sizes || {}).length || (window.rsSizesFor && window.rsSizesFor(s).length > 1) ? '<button type="button" class="vn-btn" data-pa="sizes">By size</button>' : '')
      + (run ? '<button type="button" class="vn-btn" data-pa="open">Open run</button>' : '')
      + (run && want !== has && (run.status || 'draft') === 'draft' ? '<button type="button" class="vn-btn" data-pa="update">Update run to ' + want + '</button>' : '')
      + '<button type="button" class="vn-btn" data-pa="hold">' + (s.ppHold ? 'Release' : 'Hold') + '</button>'
      + '</div>'
      + (run && want !== has && (run.status || 'draft') !== 'draft' ? '<p class="vn-pp-fnote">The run is confirmed at ' + has + '; the plan says ' + want + '. Open the run to change it, and tell the factory.</p>' : '')
      + '</div>';
    const canStart = !run && r.toPlan > 0 && !s.ppHold;
    const b = VN.sheet(s.name || 'Product', body, canStart ? { action: { label: 'Start production', run: () => { try { VN.closeSheet(); } catch(e){} setTimeout(() => startSheet({ season: rsea, sid: id }), 80); } } } : null);
    const w = b.closest('.vn-sheet') || b;
    const ex = $('.vn-pp-extra', w);
    if (ex) ex.addEventListener('change', () => { call('ppSetExtra', id, ex.value); setTimeout(() => prodSheet(id), 60); });
    w.addEventListener('click', ev => {
      const a = ev.target.closest('[data-pa]'); if (!a) return;
      const k = a.dataset.pa;
      if (k === 'sizes') { if (fn('vnSizesSheet')) window.vnSizesSheet(id); }
      if (k === 'open') { try { VN.closeSheet(); } catch(e){} call('rsOpen', run.id); }
      if (k === 'update') { call('ppUpdateRun', id, rsea); setTimeout(() => prodSheet(id), 80); }
      if (k === 'hold') { call('ppSetHold', id, !s.ppHold); setTimeout(() => prodSheet(id), 60); }
    });
  }
  /* ── Build 915: one way to start production ─────────────────────────
     Keeter Dec 13: "Shouldn't it just be 1 button like start production then
     ask for what season". Step 1 picks the season (or No season); step 2
     lists that season's products, the ones the plan says to make first with
     its number filled in, every other product a search away. Each row says
     whether its units start a new run or join the product's open draft run
     in that season (same colour); a run already placed is left alone and
     opened afterwards. Start production hands the list to the classic
     ppStartProduction, which writes the runs. */
  const START = { season: null, qty: {}, q: '', sizes: {} };
  const seasonsWithNone = () => seasonsAll().concat(['']);
  function startRows(sea){
    const styles = (ST().styles || []).filter(x => x && x.status !== 'archived');
    let rows = []; try { rows = sea ? window.ppRows(sea) : []; } catch(e){ rows = []; }
    const plan = {}; rows.forEach(r => { if (r.toPlan > 0 && !r.run && !r.s.ppHold) plan[r.s.id] = r.toPlan; });
    const pool = sea ? styles.filter(x => String(x.season || '').trim() === sea) : styles;
    return { plan, pool: pool.slice().sort((a, b) => ((plan[b.id] ? 1 : 0) - (plan[a.id] ? 1 : 0)) || String(a.name || '').localeCompare(String(b.name || ''))) };
  }
  function joinNote(st, sea, q){
    const run = fn('ppRunFor') ? window.ppRunFor(st.id, sea) : null;
    if (!run) return q > 0 ? 'New run, getting ready' : '';
    const has = ((run.items || [])[0] || {}).qty || run.units || 0;
    if ((run.status || 'draft') !== 'draft') return 'Its run is confirmed: it opens, to change by hand';
    return q > 0 ? 'Joins its run getting ready: ' + has + ' → ' + (has + q) : 'Has a run of ' + has + ' getting ready';
  }
  function startBody(){
    const sea = START.season;
    if (sea === null) {
      const c = {}; let rowsBy = {};
      seasonsAll().forEach(x => { try { rowsBy[x] = window.ppRows(x).filter(r => r.toPlan > 0 && !r.run && !r.s.ppHold).length; } catch(e){ rowsBy[x] = 0; } });
      return '<p class="vn-pp-what">Makes a new run, Getting ready, for each product you pick. Nothing is ordered or sent.</p><p class="vn-pp-psub">Which season is it for?</p><div class="vn-list">' + seasonsWithNone().map(x => '<button type="button" class="vn-row vn-pp-allrow" data-sea="' + esc(x) + '"><span class="vn-pp-sn"><b>' + esc(x || 'No season') + '</b><small>'
        + esc(x ? (rowsBy[x] ? plural2(rowsBy[x], 'product') + ' to make with no run yet' : 'Nothing waiting in the plan') : 'A run outside every season plan, for one piece or a few') + '</small></span><i aria-hidden="true">›</i></button>').join('') + '</div>';
    }
    const R = startRows(sea);
    const q = START.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const shown = R.pool.filter(x => R.plan[x.id] || START.qty[x.id] > 0 || (q.length && q.every(w => ((x.name || '') + ' ' + (x.colors || '') + ' ' + (x.styleId || '')).toLowerCase().indexOf(w) >= 0)));
    const row = x => {
      const v = START.qty[x.id] != null ? START.qty[x.id] : (R.plan[x.id] || 0);
      const note = joinNote(x, sea, v);
      const zs = START.sizes[x.id] && Object.values(START.sizes[x.id]).reduce((a, b) => a + (b || 0), 0) === v ? szText(START.sizes[x.id]) : '';
      return '<div class="vn-row vn-pp-strow" data-sid="' + esc(x.id) + '"><span class="vn-pp-sn"><b>' + esc(x.name || 'Untitled') + '</b><small>' + esc([x.fabric, x.colors, R.plan[x.id] ? 'plan says ' + R.plan[x.id] : '', zs ? 'sizes ' + zs : ''].filter(Boolean).join(' · ')) + '</small>'
        + (note ? '<small class="vn-pp-stnote">' + esc(note) + '</small>' : '') + '</span><span class="vn-rt"><input type="number" min="0" inputmode="numeric" class="vn-pp-extra vn-pp-stq" value="' + (v || '') + '" placeholder="0" aria-label="How many ' + esc(x.name || '') + '"></span></div>';
    };
    return '<p class="vn-pp-what">Makes a new run, Getting ready, for each product you pick. Nothing is ordered or sent.</p>'
      + '<p class="vn-pp-psub">' + esc(sea || 'No season') + ' · <button type="button" class="vn-link" data-a="st-sea">Change season</button></p>'
      + (shown.length ? '<div class="vn-list">' + shown.map(row).join('') + '</div>' : '<div class="vn-pp-empty">' + (sea ? 'Every ' + esc(sea) + ' product the plan asks for already has a run. Search below to add another.' : 'Search below for the product to make.') + '</div>')
      + '<input type="search" class="vn-pp-oneq vn-pp-stsearch" placeholder="Add another product" aria-label="Add another product" autocomplete="off" value="' + esc(START.q) + '">'
      + '<p class="vn-pp-fnote">New runs start as Getting ready. Confirm each one on its page once it\u2019s agreed with whoever makes it.</p>';
  }
  function startSheet(o){
    o = o || {};
    // Build 1079: asked from one product with no number, its open run in
    // that season opens instead (Keeter Dec 18 got an empty sheet on the
    // Lewis Pant, which already had its run). No product: the season step.
    if (o.sid && !(o.qty > 0)) {
      let run = null; try { run = fn('ppRunFor') ? window.ppRunFor(o.sid, o.season != null ? o.season : '') : null; } catch(e){ run = null; }
      if (run && run.id) { try { window.showToast('It already has a run for ' + (String(run.season || '').trim() || 'no season') + '. Opening it.'); } catch(e){} call('rsOpen', run.id); return; }
    }
    if (!o.sid && o.season === '') o.season = null;
    START.season = o.season != null ? String(o.season).trim() : (allSea() ? null : (season() || null));
    START.qty = {}; START.q = ''; START.sizes = {};
    if (o.sid && o.sizes) START.sizes[o.sid] = o.sizes;
    if (o.sid && o.qty > 0) START.qty[o.sid] = o.qty;
    else if (o.sid) { let n = 1; try { const r = START.season ? window.ppRows(START.season).find(x => x.s.id === o.sid) : null; if (r && r.toPlan > 0) n = r.toPlan; } catch(e){} START.qty[o.sid] = n; }
    // The plan's numbers count unless changed; a typed number wins.
    const lines = () => {
      const R = startRows(START.season || ''), ids = new Set(Object.keys(R.plan).concat(Object.keys(START.qty)));
      return [...ids].map(k => Object.assign({ styleId: k, qty: START.qty[k] != null ? START.qty[k] : (R.plan[k] || 0) }, START.sizes[k] ? { sizes: START.sizes[k] } : {})).filter(l => l.qty > 0);
    };
    const go = () => {
      if (START.season === null) { try { window.showToast('Pick a season first'); } catch(e){} return; }
      const ls = lines();
      if (!ls.length) { try { window.showToast('Add how many to make first'); } catch(e){} return; }
      const res = fn('ppStartProduction') ? window.ppStartProduction(START.season, ls) : null;
      try { VN.closeSheet(); } catch(e){}
      memo = null; VN.schedule();
      if (!res) return;
      const bits = [];
      if (res.created.length) bits.push(plural2(res.created.length, 'new run') + ' getting ready');
      if (res.added.length) bits.push('Added to ' + plural2(res.added.length, 'run'));
      if (res.placed.length) bits.push(plural2(res.placed.length, 'confirmed run') + ' to change by hand');
      try { window.showToast(bits.join(', ') || 'Nothing started', 'success'); } catch(e){}
      const open = res.placed[0] || (res.created.length + res.added.length === 1 ? (res.created[0] || res.added[0]) : '');
      if (open) setTimeout(() => call('rsOpen', open), 150);
    };
    const b = VN.sheet('Start production', '<div class="vn-pp-start">' + startBody() + '</div>', { action: { label: 'Start production', run: go } });
    const w = b.closest('.vn-sheet') || b, box = $('.vn-pp-start', w);
    const redraw = keepFocus => { if (!box) return; const a = document.activeElement, sel = a && a.classList && a.classList.contains('vn-pp-stsearch'); box.innerHTML = startBody(); if (sel || keepFocus) { const i = $('.vn-pp-stsearch', box); if (i) { i.focus(); const n = i.value.length; try { i.setSelectionRange(n, n); } catch(e){} } } };
    w.addEventListener('click', ev => {
      const t = ev.target.closest('[data-sea]'); if (t && box.contains(t)) { START.season = t.dataset.sea; START.qty = {}; START.q = ''; redraw(); return; }
      if (ev.target.closest('[data-a="st-sea"]')) { START.season = null; redraw(); }
    });
    w.addEventListener('input', ev => {
      const el = ev.target;
      if (el.classList.contains('vn-pp-stsearch')) { START.q = el.value || ''; redraw(true); return; }
      if (el.classList.contains('vn-pp-stq')) {
        const r = el.closest('[data-sid]'); if (!r) return;
        START.qty[r.dataset.sid] = Math.max(0, parseInt(el.value, 10) || 0);
        const st = (ST().styles || []).find(x => x && x.id === r.dataset.sid);
        const n = $('.vn-pp-stnote', r), note = st ? joinNote(st, START.season, START.qty[r.dataset.sid]) : '';
        if (n) n.textContent = note; else if (note) { const sm = document.createElement('small'); sm.className = 'vn-pp-stnote'; sm.textContent = note; $('.vn-pp-sn', r).appendChild(sm); }
      }
    });
  }
  function allHtml(){
    let pos = []; try { pos = window.poList() || []; } catch(e){}
    const open = pos.filter(p => { try { return window.poOpen(p); } catch(e){ return true; } }).length;
    return '<button type="button" class="vn-row vn-pp-allrow" data-a="all"><span class="vn-pp-sn"><b>All purchase orders</b><small>' + pos.length + ' in all, ' + open + ' open, every season, fabric and trim orders included</small></span><span class="vn-rt">' + (V.all ? 'Hide' : 'Show') + '</span><i aria-hidden="true">›</i></button>';
  }

  function host(root, cls, where){
    let el = $(':scope > .' + cls, root);
    if (!el) {
      el = document.createElement('div'); el.className = cls;
      el.addEventListener('click', ev => {
        const r = ev.target.closest('[data-run]'); if (r && el.contains(r)) { call('rsOpen', r.dataset.run); return; }
        const pr = ev.target.closest('[data-prod]'); if (pr && el.contains(pr)) { prodSheet(pr.dataset.prod); return; }
        const od = ev.target.closest('[data-ord]'); if (od && el.contains(od)) { orderSheet(od.dataset.ord); return; }
        const sr = ev.target.closest('[data-start]'); if (sr && el.contains(sr)) { startFor(sr.dataset.start, parseInt(sr.dataset.q, 10) || 1, XSZ[sr.dataset.start]); return; }
        const t = ev.target.closest('[data-a]'); if (t && el.contains(t)) act(t.dataset.a);
      });
    }
    if (where && where !== el && where.nextElementSibling !== el) where.insertAdjacentElement('afterend', el);
    else if (!where && root.firstElementChild !== el) root.insertBefore(el, root.firstChild);
    return el;
  }
  function act(a){
    const root = document.getElementById('production-content');
    if (a === 'qty') { V.qty = !V.qty; paint(root, true); if (V.qty) { const t = document.getElementById('pp-season'); if (t) t.scrollIntoView({ block: 'start', behavior: 'smooth' }); } return; }
    if (a === 'plan') {
      const d = data();
      if (d.all) {
        // Build 912: every season at once. One season waiting: its own Plan
        // production sheet; several: pick which season to start.
        const by = {}; d.cands.forEach(r => { by[r.sea] = (by[r.sea] || 0) + 1; });
        const seas = Object.keys(by);
        if (seas.length === 1) { call('ppOpen', seas[0]); return; }
        const b = VN.sheet('Start runs for which season?', '<div class="vn-list">' + seas.map(x => '<button type="button" class="vn-row vn-pp-allrow" data-sea="' + esc(x) + '"><span class="vn-pp-sn"><b>' + esc(x) + '</b><small>' + esc(plural2(by[x], 'product') + ' to make with no run yet') + '</small></span><i aria-hidden="true">›</i></button>').join('') + '</div>');
        (b.closest('.vn-sheet') || b).addEventListener('click', ev => { const t = ev.target.closest('[data-sea]'); if (!t) return; try { VN.closeSheet(); } catch(e){} setTimeout(() => call('ppOpen', t.dataset.sea), 80); });
        return;
      }
      const b = document.getElementById('pp-plan-btn'); if (b) b.click(); else call('ppOpen', season()); return;
    }
    if (a === 'start') { startSheet(); return; }
    if (a === 'produce') { startSheet(); return; }
    if (a === 'runs') { const t = document.getElementById('vn-pp-runs-h'); if (t) t.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
    if (a === 'all') { V.all = !V.all; paint(root, true); return; }
    if (a === 'gone') { V.gone = !V.gone; paint(root, true); return; }
    if (a === 'held') { V.held = !V.held; paint(root, true); return; }
    if (a === 'done') { V.done = !V.done; paint(root, true); return; }
    if (a === 'private') { privateSheet(); return; }
    if (a === 'info') { infoSheet(); return; }
    if (a === 'fabric') { fabricSheet(); return; }
  }

  function paint(root, fresh){
    wireGestures();
    if (!root) return;
    if (fresh) memo = null;
    const d = data();
    if (!d.sea) return;
    const flag = (k, on) => { if (root.classList.contains(k) !== on) root.classList.toggle(k, on); };
    flag('vn-pp-on', true); flag('vn-pp-qty', V.qty && !d.all); flag('vn-pp-all', V.all);
    const top = host(root, 'vn-pp-top', null);
    const anchor = document.getElementById('pp-season') || top;
    const runs = host(root, 'vn-pp-runs', anchor);
    const all = host(root, 'vn-pp-allw', runs);
    shopFetch();
    const h1 = planHtml(d), h2 = '', h3 = buyHtml();   // Build 924: orders, making, to buy
    if (top.__h !== h1) { top.__h = h1; top.innerHTML = h1; }
    if (runs.__h !== h2) { runs.__h = h2; runs.innerHTML = h2; }
    if (all.__h !== h3) { all.__h = h3; all.innerHTML = h3; }
  }
  /* The title's one action: Plan production while styles wait for a run,
     else "+ Run" (the page's "+ Produce", rsPickStyle). */
  // Build 915: always one "Start production" (season first).
  function primary(){ return { label: 'Start production', run: () => startSheet() }; }

  /* ── Timeline (Build 771) ──────────────────────────────────────────────
     Product > Production > Timeline reads as a list, late first: one line
     that says how the season stands, what is late, what comes up next by
     month with today marked, and the runs that have no dates yet folded into
     one row. Every figure is the classic reader's (rsOpenRuns, rsSteps,
     rsMsDone, rsNextMs, rsDeliveryCheck, tlPlainPos, tlPlainLane,
     tlSchedule, tlDone, STATE.seasonCal), with the classic page's own rules
     for what is late (an undone step past its date, or a run that can't make
     its delivery) and what is soon (due within 14 days). A row opens the
     classic run page (rsOpen), the PO (poOpenModal) or the product (openDp).
     The season is the title's pill (the page's own season pills); the season
     calendar's Edit and the whole classic page (chart, every step, the drop
     date boxes) are one row each. */
  /* Build 774: the owner's overview is back. Timeline opens on the classic
     time-and-action calendar (#gantt-container: the runs' chart, the season's
     key dates, the products by drop date with their drop date boxes), worn in
     the new design by production.css; the list above is one tap away. The
     choice is kept in memory only, for this visit (no storage). */
  const TV = { view: 'cal', nodate: false };
  const today = () => { try { return window.rsIso(new Date()); } catch(e){ return new Date().toISOString().slice(0, 10); } };
  const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); try { return window.rsIso(d); } catch(e){ return d.toISOString().slice(0, 10); } };
  const dayDiff = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
  const isoOf = d => { try { return window.rsIso(d); } catch(e){ return ''; } };
  const tlSeason = () => { try { return ganttFilter || 'all'; } catch(e){ return 'all'; } };   // classic, not stored
  const monthL = iso => new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const dayN = iso => new Date(iso + 'T12:00:00').getDate();
  const wkd = iso => new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short' });
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  /* Build 774: a list's heading, as Sales and Money write theirs: the words
     17 semibold, the count after them in grey, the state as a small dot. */
  const secH = (label, n, tone, id) => '<div class="vn-sec vn-pp-sec' + (tone ? ' ' + tone : '') + '"' + (id ? ' id="' + id + '"' : '') + '><span>' + esc(label) + '</span>'
    + (n != null && n !== '' ? '<b>' + esc(String(n)) + '</b>' : '') + '</div>';
  function runName(po){
    const s = fn('rsStyle') ? window.rsStyle(po) : null;
    let nm = (s && s.name) || (((po.items || [])[0] || {}).name) || 'Production run', code = (s && s.styleId) || '';
    const mm = !s && /^([A-Z]{2,}-[A-Z0-9-]+)\s+(.+)$/.exec(nm); if (mm) { code = mm[1]; nm = mm[2]; }
    return { nm, code, s };
  }
  function relDays(n){ return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : n > 0 ? 'In ' + n + ' days' : n + ' days ago'; }

  let tmemo = null;
  function tlData(){
    const sea = tlSeason(), t = today();
    if (tmemo && Date.now() - tmemo.t < 250 && tmemo.sea === sea) return tmemo.d;
    const d = tlData0(sea, t); tmemo = { t: Date.now(), sea, d }; return d;
  }
  function tlData0(sea, t){
    const soonBy = addDays(t, 14), items = [];
    const inSea = x => sea === 'all' || String(x.season || '').trim() === sea;
    let runs = [];
    try { runs = window.rsOpenRuns().filter(po => (po.inStockBy || (po.ms && Object.keys(po.ms).length)) && inSea(po)); } catch(e){ runs = []; }
    const onRun = new Set();
    runs.forEach(po => {
      const ms = po.ms || {};
      let steps = [], dc = { tone: 'mute', short: '' }, nx = null, miss = [];
      try { steps = window.rsSteps(po); } catch(e){}
      try { dc = window.rsDeliveryCheck(po); } catch(e){}
      try { nx = window.rsNextMs(po); } catch(e){}
      try { miss = window.rsMissing(po) || []; } catch(e){}
      const lbl = k => { try { return window.rsStepLabel(po, k); } catch(e){ return k; } };
      const done = k => { try { return window.rsMsDone(po, k); } catch(e){ return false; } };
      const dated = steps.filter(k => (ms[k] || {}).date);
      const late = dated.filter(k => !done(k) && ms[k].date < t).sort((a, b) => ms[a].date.localeCompare(ms[b].date));
      const r = runName(po); const sid = po.styleId || ((po.items || [])[0] || {}).styleId; if (sid) onRun.add(sid);
      const cmt = fn('rsMaker') && window.rsMaker(po) === 'cmt';
      const units = po.units || ((po.items || [])[0] || {}).qty || 0;
      const sub = [plural(units, 'unit'), cmt ? 'VENIA (LA)' : (po.vendor || '')].filter(Boolean).join(' · ');
      const it = { kind: 'run', id: po.id, name: r.nm, code: r.code, sub, st: 'ok', what: '', when: '' };
      if (late.length) { it.st = 'late'; it.what = 'Late: ' + lbl(late[0]); it.when = ms[late[0]].date; it.why = dc.tone === 'bad' ? dc.short : (late.length > 1 ? plural(late.length, 'step') + ' late' : ''); }
      else if (dc.tone === 'bad') { it.st = 'late'; it.what = dc.short; it.when = nx ? nx.date : (po.deliverBy || po.inStockBy || ''); it.why = nx ? 'Next: ' + nx.l : ''; }
      else if (!dated.length) { it.st = 'nodate'; it.what = miss.length ? actionFor(miss[0]) : (po.inStockBy ? 'Fill in the calendar' : 'Set the in-stock date'); it.when = po.inStockBy || ''; }
      else if (nx) { it.st = nx.date <= soonBy ? 'soon' : 'ok'; it.what = nx.l; it.when = nx.date; }
      else if (po.inStockBy) { it.what = 'In stock'; it.when = po.inStockBy; }
      else { it.what = 'Every step done'; it.when = ''; }
      items.push(it);
    });
    // Garment POs made in the PO window: a lane of WIP dates and ex-factory.
    let plain = []; try { plain = window.tlPlainPos(sea); } catch(e){ plain = []; }
    plain.forEach(p => {
      let segs = []; try { segs = window.tlPlainLane(p) || []; } catch(e){}
      if (!segs.length) return;
      (p.items || []).forEach(x => { if (x.styleId) onRun.add(x.styleId); });
      const lateS = segs.find(x => x.late), next = segs.find(x => !x.done);
      const n = (p.items || []).length;
      const it = { kind: 'po', id: p.id, name: (p.vendor || 'Purchase order') + ' · ' + plural(n, 'style'), code: p.id, sub: plural(p.units || 0, 'unit'), st: 'ok', what: '', when: '' };
      if (lateS) { it.st = 'late'; it.what = 'Late: ' + lateS.label; it.when = lateS.to; }
      else if (next) { it.st = next.to <= soonBy ? 'soon' : 'ok'; it.what = next.label; it.when = next.to; }
      else { it.what = 'Every step done'; }
      items.push(it);
    });
    // Products with a drop date and no run: the classic workback dates.
    let styles = (ST().styles || []).filter(s => s && s.status !== 'archived' && inSea(s));
    styles = styles.filter(s => !onRun.has(s.id));
    const undated = styles.filter(s => !s.drop).length;
    let MS = []; try { MS = TL_MILESTONES; } catch(e){ MS = []; }
    styles.filter(s => s.drop).forEach(s => {
      let sched = null; try { sched = window.tlSchedule(s); } catch(e){}
      if (!sched) return;
      const open = MS.filter(m => { try { return !window.tlDone(s, m.key); } catch(e){ return false; } }).map(m => ({ l: m.label, iso: isoOf(sched[m.key]) })).filter(x => x.iso);
      const lateM = open.filter(x => x.iso < t), nxt = open[0];
      const it = { kind: 'style', id: s.id, name: s.name || 'Untitled', code: s.styleId || '', sub: 'Drop ' + vDate(s.drop) + ' · no run yet', st: 'ok', what: '', when: '' };
      if (lateM.length) { it.st = 'late'; it.what = 'Late: ' + lateM[0].l; it.when = lateM[0].iso; }
      else if (nxt) { it.st = nxt.iso <= soonBy ? 'soon' : 'ok'; it.what = nxt.l; it.when = nxt.iso; }
      else { it.what = 'Dropped'; it.when = s.drop; }
      items.push(it);
    });
    // The season's key dates still ahead.
    let calSeason = sea !== 'all' ? sea : ''; if (!calSeason) { try { calSeason = window.rpSeasons()[0] || ''; } catch(e){} }
    const cal = calSeason ? (((ST().seasonCal || {})[calSeason]) || null) : null;
    let SCM = []; try { SCM = SC_MILESTONES; } catch(e){ SCM = []; }
    const keys = cal ? SCM.filter(m => cal[m.key]).map(m => ({ l: m.label, iso: cal[m.key] })) : [];
    keys.filter(k => k.iso >= t).forEach(k => items.push({ kind: 'key', id: '', name: k.l, code: '', sub: calSeason + ' key date', st: k.iso <= soonBy ? 'soon' : 'ok', what: '', when: k.iso }));
    const nextKey = keys.filter(k => k.iso >= t).sort((a, b) => a.iso.localeCompare(b.iso))[0] || null;
    return { sea, t, items, nRuns: runs.length, calSeason, cal, nextKey, undated, nStyles: styles.filter(s => s.drop).length };
  }

  function tlRow(it, t){
    const tap = it.kind === 'run' ? ' data-run="' + esc(it.id) + '"' : it.kind === 'po' ? ' data-po="' + esc(it.id) + '"' : it.kind === 'style' ? ' data-sty="' + esc(it.id) + '"' : ' data-a="tl-cal"';
    const tone = it.st === 'late' ? 'bad' : it.st === 'soon' ? 'warn' : it.st === 'nodate' ? 'warn' : 'ok';
    const date = it.when ? '<span class="vn-tl-d' + (it.st === 'late' ? ' bad' : '') + '"><b>' + dayN(it.when) + '</b><small>' + esc(new Date(it.when + 'T12:00:00').toLocaleDateString('en-US', { month: 'short' })) + '</small></span>' : '<span class="vn-tl-d none"><b>–</b><small>no date</small></span>';
    const main = it.kind === 'key' ? it.name : it.name;
    const sub = it.kind === 'key' ? it.sub : [it.what, it.sub].filter(Boolean).join(' · ');
    let rt = '';
    if (it.st === 'late') rt = it.why || (it.when ? relDays(dayDiff(t, it.when)) : 'Late');
    else if (it.st === 'nodate') rt = it.what;
    else if (it.when) rt = relDays(dayDiff(t, it.when));
    return '<button type="button" class="vn-row vn-tl-row ' + it.kind + '"' + tap + '>' + date
      + '<span class="vn-pp-sn"><b>' + esc(main) + (it.code && it.kind !== 'po' ? ' <em>' + esc(it.code) + '</em>' : '') + '</b><small>' + esc(sub) + '</small></span>'
      + '<span class="vn-rt ' + tone + '">' + esc(rt) + '</span><i aria-hidden="true">›</i></button>';
  }
  function tlHtml(d){
    const t = d.t;
    const late = d.items.filter(x => x.st === 'late').sort((a, b) => String(a.when || '9').localeCompare(String(b.when || '9')));
    const nod = d.items.filter(x => x.st === 'nodate');
    const up = d.items.filter(x => (x.st === 'soon' || x.st === 'ok') && x.when).sort((a, b) => a.when.localeCompare(b.when) || (a.kind === 'key' ? -1 : 1));
    const soon = up.filter(x => x.st === 'soon' && x.kind !== 'key').length;
    const sea = d.sea === 'all' ? '' : d.sea;
    const bits = [];
    if (d.nRuns) bits.push(plural(d.nRuns, 'run'));
    if (d.nStyles) bits.push(plural(d.nStyles, 'product') + ' by drop date');
    if (late.length) bits.push(late.length + ' late');
    if (soon) bits.push(soon + ' due in the next 2 weeks');
    if (nod.length) bits.push(nod.length + ' with no dates yet');
    let h = '<div class="vn-pp-h">' + (sea ? esc(sea) + ' timeline' : 'Timeline, every season') + '</div>'
      + '<div class="vn-pp-line">' + esc(bits.length ? bits.join(' · ') : 'Nothing is on the calendar yet.') + '</div>'
      + '<div class="vn-tl-view" role="tablist" aria-label="Show the timeline as">'
      + ['cal', 'list'].map(v => '<button type="button" role="tab" data-a="tl-v-' + v + '" aria-selected="' + (TV.view === v) + '" class="' + (TV.view === v ? 'on' : '') + '">' + (v === 'cal' ? 'Calendar' : 'List') + '</button>').join('')
      + '</div>';
    if (TV.view === 'cal') return h;
    if (late.length) h += secH('Late', late.length, 'bad') + '<div class="vn-list">' + late.map(x => tlRow(x, t)).join('') + '</div>';
    h += secH('Coming up') + '<div class="vn-list vn-tl-up"><div class="vn-tl-today"><span>Today</span>' + esc(new Date(t + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })) + '</div>';
    if (!up.length) h += '<div class="vn-tl-none">Nothing dated ahead. A run gets dates when its calendar is filled in.</div>';
    let mon = '';
    up.forEach(x => { const m = monthL(x.when); if (m !== mon) { mon = m; h += '<div class="vn-tl-mon">' + esc(m) + '</div>'; } h += tlRow(x, t); });
    h += '</div>';
    if (nod.length) {
      h += secH('No dates yet', nod.length) + '<div class="vn-list">'
        + '<button type="button" class="vn-row vn-pp-allrow" data-a="tl-nodate"><span class="vn-pp-sn"><b>' + esc(plural(nod.length, 'run') + (nod.length === 1 ? ' has' : ' have') + ' no calendar yet') + '</b><small>'
        + esc(nod.slice(0, 3).map(x => x.name).join(', ') + (nod.length > 3 ? ' and ' + (nod.length - 3) + ' more' : '')) + '</small></span><span class="vn-rt">' + (TV.nodate ? 'Hide' : 'Show') + '</span><i aria-hidden="true">›</i></button>'
        + (TV.nodate ? nod.map(x => tlRow(x, t)).join('') : '') + '</div>';
    }
    // The tools: the season calendar's own button, the whole classic page.
    h += '<div class="vn-list vn-tl-tools">';
    if (d.calSeason) h += '<button type="button" class="vn-row vn-pp-allrow" data-a="tl-cal"><span class="vn-pp-sn"><b>' + esc(d.calSeason) + ' key dates</b><small>'
      + esc(d.cal ? (d.nextKey ? 'Next: ' + d.nextKey.l + ', ' + vDate(d.nextKey.iso) : 'Every key date has passed') : 'Market week, order close and factory commit, so deadlines show on Today') + '</small></span><span class="vn-rt">' + (d.cal ? 'Edit' : 'Set dates') + '</span><i aria-hidden="true">›</i></button>';
    h += '<button type="button" class="vn-row vn-pp-allrow" data-a="tl-v-cal"><span class="vn-pp-sn"><b>Calendar and drop dates</b><small>'
      + esc('Every run on one calendar, and each product\u2019s drop date' + (d.undated ? ', with ' + plural(d.undated, 'product') + ' that have no drop date' : '')) + '</small></span><span class="vn-rt">Open</span><i aria-hidden="true">›</i></button>';
    return h + '</div>';
  }
  function hostIn(pg, cls, before){
    let el = $(':scope > .' + cls, pg);
    if (!el) {
      el = document.createElement('div'); el.className = cls;
      el.addEventListener('click', ev => {
        const r = ev.target.closest('[data-run],[data-po],[data-sty],[data-a],[data-inv]'); if (!r || !el.contains(r)) return;
        if (r.dataset.run) call('rsOpen', r.dataset.run);
        else if (r.dataset.po) call('poOpenModal', r.dataset.po);
        else if (r.dataset.sty) call('openDp', r.dataset.sty);
        else if (r.dataset.inv) invSheet(r.dataset.inv);
        else tAct(r.dataset.a);
      });
    }
    if (before === 'first' && pg.firstElementChild !== el) pg.insertBefore(el, pg.firstChild);
    return el;
  }
  function tAct(a){
    if (a === 'tl-nodate') { TV.nodate = !TV.nodate; tmemo = null; timeline(true); return; }
    if (a === 'tl-v-cal' || a === 'tl-v-list') { const v = a.slice(5); if (TV.view !== v) { TV.view = v; timeline(true); } const pg = document.getElementById('page-timeline'); if (pg && pg.getBoundingClientRect().top < 0) pg.scrollIntoView({ block: 'start' }); return; }
    if (a === 'tl-nolist') { TV.view = 'list'; TV.nodate = true; tmemo = null; timeline(true); const t = $('#page-timeline [data-a="tl-nodate"]'); if (t) t.scrollIntoView({ block: 'center' }); return; }
    if (a === 'tl-cal') { const b = $('#gantt-container button[onclick^="scOpenModal"]'); if (b) b.click(); else { const d = tlData(); if (d.calSeason) call('scOpenModal', d.calSeason); } return; }
    if (a === 'iv-shop') { IV.shop = !IV.shop; inventory(true); return; }
    if (a === 'sk-full') { SK.open = !SK.open; stock(); return; }
    if (a && a.indexOf('sk:') === 0) { skSheet(a.slice(3)); return; }
    if (a === 'iv-full') { IV.full = !IV.full; inventory(true); if (IV.full) { const c = document.getElementById('inv-filters'); if (c) c.scrollIntoView({ block: 'start', behavior: 'smooth' }); } return; }
    if (a === 'iv-sync') { const b = document.getElementById('inv-sync-btn'); if (b) b.click(); return; }
    if (a && a.indexOf('iv-go-') === 0) { const t = document.getElementById('vn-iv-' + a.slice(6)); if (t) t.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
  }
  function timeline(fresh){
    const pg = document.getElementById('page-timeline'); if (!pg) return;
    if (fresh) tmemo = null;
    const gc = document.getElementById('gantt-container'); if (!gc) return;
    const flag = (k, on) => { if (pg.classList.contains(k) !== on) pg.classList.toggle(k, on); };
    const cal = TV.view === 'cal';
    flag('vn-tl-on', true); flag('vn-tl-cal', cal);
    const d = tlData();
    const el = hostIn(pg, 'vn-tl', 'first');
    const h = tlHtml(d);
    if (el.__h !== h) { el.__h = h; el.innerHTML = h; }
    // Under the calendar: the runs it can't draw (no dates yet), one row.
    const foot = hostIn(pg, 'vn-tl-foot', null);
    if (gc.nextElementSibling !== foot) gc.insertAdjacentElement('afterend', foot);
    const nod = d.items.filter(x => x.st === 'nodate');
    const h2 = cal && nod.length ? '<div class="vn-list vn-tl-tools"><button type="button" class="vn-row vn-pp-allrow" data-a="tl-nolist"><span class="vn-pp-sn"><b>'
      + esc(plural(nod.length, 'run') + (nod.length === 1 ? ' has' : ' have') + ' no dates yet') + '</b><small>' + esc('Not on the calendar until its steps have dates: ' + nod.slice(0, 3).map(x => x.name).join(', ') + (nod.length > 3 ? ' and ' + (nod.length - 3) + ' more' : ''))
      + '</small></span><span class="vn-rt">Show</span><i aria-hidden="true">›</i></button></div>' : '';
    if (foot.__h !== h2) { foot.__h = h2; foot.innerHTML = h2; }
    if (cal) calToday(gc);
  }
  /* On a narrow screen the chart scrolls sideways; open it on today, as the
     classic does after it draws (its own timer finds the chart hidden when
     the list was showing). Once per drawn chart. */
  function calToday(gc){
    const c = $('.rs-cal', gc); if (!c || c.__vnToday || c.scrollWidth <= c.clientWidth + 1) return;
    const line = $('.rs-cal-in span[title="Today"]', c), inner = $('.rs-cal-in', c); if (!line || !inner) return;
    c.__vnToday = true;
    const lw = parseFloat(getComputedStyle(c).getPropertyValue('--rc-lw')) || 160;
    const x = line.getBoundingClientRect().left - inner.getBoundingClientRect().left;
    c.scrollLeft = Math.max(0, x - lw - (c.clientWidth - lw) / 3);
  }

  /* ── Inventory (Build 771) ─────────────────────────────────────────────
     Product > Production > Inventory: the units and their value in one line,
     three counts (in stock, low, out), a search, then out of stock and low
     first and the rest by category. The same products and the same rules as
     the classic table (invStock; low is under the reorder point, 20 when
     none is set; out is 0). A row opens a sheet with that product's figures;
     its stock and reorder quantity boxes and its Restock button are the
     table row's own (their change and click run setStock, setReorderQty and
     rsStart, as in the table). The Shopify note, the linking of store
     products, the filters and the full table are one row each. */
  const IV = { q: '', shop: false, full: false };
  function invScope(){
    const all = (ST().styles || []).filter(Boolean);
    let st = all.filter(s => ['active', 'sale', 'production'].indexOf(s.status) >= 0 || s.shopifyStock != null || (Array.isArray(s.shopifySkus) && s.shopifySkus.length));
    if (!st.length) st = all.filter(s => s.status !== 'archived');
    return st.map(s => {
      let k = { units: Number(s.stock) || 0, src: 'none' }; try { k = window.invStock(s); } catch(e){}
      const units = Number(k.units) || 0, rp = s.reorderPoint || 20;
      return { s, units, src: k.src, rp, out: units === 0, low: units > 0 && units < rp };
    });
  }
  const money = n => '$' + (n >= 1000 ? (Math.round(n / 100) / 10).toLocaleString('en-US') + 'k' : Math.round(n).toLocaleString('en-US'));
  function ivRow(x){
    const s = x.s, tone = x.out ? 'bad' : x.low ? 'warn' : '';
    const sub = [s.styleId, s.season, x.src === 'shopify' ? 'Shopify' : x.src === 'manual' ? 'typed by hand' : 'not counted'].filter(Boolean).join(' · ');
    return '<button type="button" class="vn-row vn-iv-row" data-inv="' + esc(s.id) + '"><span class="vn-pp-sn"><b>' + esc(s.name || 'Untitled') + '</b><small>' + esc(sub) + '</small></span>'
      + '<span class="vn-iv-n ' + tone + '"><b>' + x.units + '</b><small>' + (x.out ? 'Out' : x.low ? 'Low, reorder at ' + x.rp : 'in stock') + '</small></span><i aria-hidden="true">›</i></button>';
  }
  function ivTopHtml(list){
    const units = list.reduce((a, x) => a + x.units, 0), val = list.reduce((a, x) => a + x.units * (Number(x.s.retail) || 0), 0);
    const out = list.filter(x => x.out).length, low = list.filter(x => x.low).length, ok = list.length - out - low;
    const live = list.filter(x => x.src === 'shopify').length;
    const sy = ST().invSync || null;
    let ago = '';
    if (sy && sy.at) { const m = Math.round((Date.now() - Date.parse(sy.at)) / 60000); ago = m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : plural(Math.round(m / 1440), 'day') + ' ago'; }
    const src = live ? live + ' of ' + list.length + ' counted by Shopify' + (ago ? ', last checked ' + ago : '') : 'Typed by hand. Nothing has checked these against the store.';
    const fig = (k, n, l, tone) => '<button type="button" class="vn-pl-fig vn-iv-fig" data-a="iv-go-' + k + '"><span class="vn-pl-k">' + esc(l) + '</span><b class="' + (tone || '') + '">' + n + '</b></button>';
    return '<div class="vn-pp-h">Inventory</div>'
      + '<div class="vn-pp-line">' + esc(units.toLocaleString('en-US') + ' units · ' + money(val) + ' at retail · ' + plural(list.length, 'product')) + '</div>'
      + '<div class="vn-pl-figs vn-iv-figs">' + fig('ok', ok, 'In stock', '') + fig('low', low, 'Low', low ? 'warn' : '') + fig('out', out, 'Out', out ? 'bad' : '') + '</div>'
      + '<div class="vn-iv-src"><span>' + esc(src) + '</span>' + (document.getElementById('inv-sync-btn') ? '<button type="button" class="vn-btn" data-a="iv-sync">Sync now</button>' : '') + '</div>';
  }
  function ivListHtml(list){
    const q = IV.q.trim().toLowerCase();
    const hit = q ? list.filter(x => [x.s.name, x.s.styleId, x.s.category, x.s.season].some(v => String(v || '').toLowerCase().indexOf(q) >= 0)) : list;
    if (!hit.length) return '<div class="vn-pp-empty">' + (q ? 'No product matches "' + esc(IV.q.trim()) + '".' : 'No products to count yet.') + '</div>';
    const byName = (a, b) => String(a.s.name || '').localeCompare(String(b.s.name || ''));
    const out = hit.filter(x => x.out).sort(byName), low = hit.filter(x => x.low).sort((a, b) => a.units - b.units || byName(a, b));
    const ok = hit.filter(x => !x.out && !x.low);
    let h = '';
    if (out.length) h += secH('Out of stock', out.length, 'bad', 'vn-iv-out') + '<div class="vn-list">' + out.map(ivRow).join('') + '</div>';
    if (low.length) h += secH('Low', low.length, 'warn', 'vn-iv-low') + '<div class="vn-list">' + low.map(ivRow).join('') + '</div>';
    const cats = {};
    ok.forEach(x => { const c = String(x.s.category || '').trim() || 'Other'; (cats[c] = cats[c] || []).push(x); });
    const names = Object.keys(cats).sort((a, b) => a === 'Other' ? 1 : b === 'Other' ? -1 : a.localeCompare(b));
    names.forEach((c, i) => {
      h += secH(c, cats[c].length, '', i === 0 ? 'vn-iv-ok' : '') + '<div class="vn-list">' + cats[c].sort(byName).map(ivRow).join('') + '</div>';
    });
    return h;
  }
  function ivFootHtml(){
    const sy = ST().invSync || {};
    const orph = (sy.orphans || []).length, ign = Object.keys(ST().invIgnored || {}).length;
    const bits = [];
    if (orph) bits.push(plural(orph, 'store product') + ' to link to a product');
    if (sy.unmatched) bits.push(plural(sy.unmatched, 'variant') + ' matched no product');
    if (ign) bits.push(ign + ' set aside as not a product');
    let h = '<div class="vn-list vn-tl-tools">';
    h += '<button type="button" class="vn-row vn-pp-allrow" data-a="iv-shop"><span class="vn-pp-sn"><b>Shopify details and linking</b><small>' + esc(bits.length ? bits.join(' · ') : 'Where these numbers come from') + '</small></span><span class="vn-rt' + (orph ? ' warn' : '') + '">' + (IV.shop ? 'Hide' : orph ? 'Link ' + orph : 'Show') + '</span><i aria-hidden="true">›</i></button>';
    h += '<button type="button" class="vn-row vn-pp-allrow" data-a="iv-full"><span class="vn-pp-sn"><b>Full table</b><small>Filters, stock and reorder boxes for every product, units sold and stock value</small></span><span class="vn-rt">' + (IV.full ? 'Hide' : 'Show') + '</span><i aria-hidden="true">›</i></button>';
    return h + '</div>';
  }
  function inventory(){
    const pg = document.getElementById('page-inventory'); if (!pg || !document.getElementById('inv-content')) return;
    const flag = (k, on) => { if (pg.classList.contains(k) !== on) pg.classList.toggle(k, on); };
    flag('vn-iv-on', true); flag('vn-iv-shop', IV.shop || IV.full); flag('vn-iv-full', IV.full);
    const list = invScope();
    const top = hostIn(pg, 'vn-iv-top', 'first');
    let sw = $(':scope > .vn-iv-search', pg);
    if (!sw) {
      sw = document.createElement('div'); sw.className = 'vn-iv-search';
      sw.innerHTML = '<input type="search" placeholder="Search products" aria-label="Search products" autocomplete="off">';
      $('input', sw).addEventListener('input', ev => { IV.q = ev.target.value || ''; inventory(); });
    }
    if (top.nextElementSibling !== sw) top.insertAdjacentElement('afterend', sw);
    const lst = hostIn(pg, 'vn-iv-list', null); if (sw.nextElementSibling !== lst) sw.insertAdjacentElement('afterend', lst);
    const foot = hostIn(pg, 'vn-iv-foot', null); if (lst.nextElementSibling !== foot) lst.insertAdjacentElement('afterend', foot);
    const h1 = ivTopHtml(list), h2 = ivListHtml(list), h3 = ivFootHtml();
    if (top.__h !== h1) { top.__h = h1; top.innerHTML = h1; }
    if (lst.__h !== h2) { lst.__h = h2; lst.innerHTML = h2; }
    if (foot.__h !== h3) { foot.__h = h3; foot.innerHTML = h3; }
  }
  /* One product's stock, in a sheet. The boxes and the button stand for the
     table row's own: a change is put in that row's box and its change event
     fired (its onchange is setStock / setReorderQty), and Restock clicks the
     row's Restock button (rsStart). When the classic filter has left the row
     out of the table, the same handler is called with the same arguments. */
  function invSheet(id){
    const x = invScope().find(y => y.s.id === id); if (!x) return;
    const s = x.s;
    let sold = s.unitsSold || 0; try { if (fn('unitsSoldFor')) sold = window.unitsSoldFor(s); } catch(e){}
    const row = () => { const tr = $$('#inv-content tbody tr').find(r => (r.getAttribute('onclick') || '').indexOf("'" + id + "'") >= 0); return tr || null; };
    const fact = (k, v) => '<div class="vn-row vn-iv-fact"><span>' + esc(k) + '</span><span class="vn-rt">' + esc(v) + '</span></div>';
    const srcT = x.src === 'shopify' ? 'Counted by Shopify' : x.src === 'manual' ? 'Typed by hand' : 'Not counted yet';
    let h = '<div class="vn-iv-big ' + (x.out ? 'bad' : x.low ? 'warn' : '') + '"><b>' + x.units + '</b><span>' + (x.out ? 'Out of stock' : x.low ? 'Low stock' : 'In stock') + ' · ' + esc(srcT) + '</span></div>'
      + '<div class="vn-list">' + fact('Reorder at', String(x.rp)) + fact('Units sold', String(sold)) + fact('Retail', s.retail ? '$' + s.retail : '—')
      + fact('Stock value', '$' + (x.units * (Number(s.retail) || 0)).toLocaleString('en-US')) + fact('Season', s.season || '—') + '</div>';
    h += '<div class="vn-sec">Change</div><div class="vn-list">';
    if (x.src === 'shopify') h += '<div class="vn-row vn-iv-fact"><span>Units in stock</span><span class="vn-rt">Change it in Shopify</span></div>';
    else h += '<label class="vn-row vn-iv-fact"><span>Units in stock</span><input type="number" inputmode="numeric" data-k="stock" value="' + esc(s.stock != null ? s.stock : '') + '" placeholder="0"></label>';
    h += '<label class="vn-row vn-iv-fact"><span>Reorder quantity</span><input type="number" inputmode="numeric" data-k="qty" value="' + esc(s.reorderQty || '') + '" placeholder="Qty"></label></div>'
      + '<div class="vn-iv-acts"><button type="button" class="vn-pri" data-k="restock">Start a restock</button><button type="button" class="vn-btn" data-k="open">Open product</button></div>';
    const body = VN.sheet(s.name || 'Product', h);
    body.addEventListener('change', ev => {
      const i = ev.target; if (!i || i.tagName !== 'INPUT' || !i.dataset.k) return;
      const tr = row();
      const box = tr ? $$('input[type="number"]', tr).find(b => (b.getAttribute('onchange') || '').indexOf(i.dataset.k === 'stock' ? 'setStock(' : 'setReorderQty(') === 0) : null;
      if (box) { box.value = i.value; box.dispatchEvent(new Event('change', { bubbles: true })); }
      else call(i.dataset.k === 'stock' ? 'setStock' : 'setReorderQty', id, i.value);
      VN.schedule();
    });
    body.addEventListener('click', ev => {
      const b = ev.target.closest('button[data-k]'); if (!b) return;
      if (b.dataset.k === 'open') { VN.closeSheet(); call('openDp', id); return; }
      if (b.dataset.k === 'restock') {
        VN.closeSheet();
        const tr = row(); const rb = tr ? $$('button', tr).find(z => /^event\.stopPropagation\(\);rsStart\(/.test(z.getAttribute('onclick') || '')) : null;
        if (rb) rb.click(); else call('rsStart', id, 'restock');
      }
    });
  }

  /* ── Stock (Build 772) ──────────────────────────────────────────────────
     Product > Production > Stock was every SKU in one table (a row per size
     and colour). It reads as one row per product: its colours, how many
     sizes, the factory and its stage; a tap shows its sizes and SKU codes.
     The rows are read from the classic table itself (#art-table, as the
     classic renderArticles drew it for the chosen filter), so what is listed
     is exactly the classic page's; the filter is the classic pill (tapped),
     and the classic table, filters and "Add SKU" form stay in the page,
     one row away ("Every SKU, one by one"). */
  const SK = { q: '', open: false };
  function skRows(){
    return $$('#art-table > tr').map(tr => {
      const td = tr.children; if (td.length < 6) return null;
      const t = i => (td[i].textContent || '').replace(/\s+/g, ' ').trim();
      const sg = t(5), stage = /^sms$/i.test(sg) ? 'SMS' : sg.charAt(0).toUpperCase() + sg.slice(1);
      return { sku: t(0), style: t(1), color: t(2), size: t(3), vendor: t(4) === '—' ? '' : t(4), stage };
    }).filter(Boolean);
  }
  function skGroups(){
    const by = new Map();
    skRows().forEach(x => {
      const k = x.style || 'Untitled';
      if (!by.has(k)) by.set(k, { style: k, rows: [], colors: [], vendors: [], stages: [] });
      const g = by.get(k); g.rows.push(x);
      if (x.color && g.colors.indexOf(x.color) < 0) g.colors.push(x.color);
      if (x.vendor && g.vendors.indexOf(x.vendor) < 0) g.vendors.push(x.vendor);
      if (x.stage && g.stages.indexOf(x.stage) < 0) g.stages.push(x.stage);
    });
    return [...by.values()];
  }
  const skFilterBtns = () => $$('#art-filters .pill');
  function skTopHtml(groups, shown){
    const on = skFilterBtns().find(b => b.classList.contains('active'));
    const n = shown.reduce((a, g) => a + g.rows.length, 0);
    return '<div class="vn-sk-bar"><input type="search" placeholder="Search stock" aria-label="Search products, colours or SKU codes" autocomplete="off" value="' + esc(SK.q) + '">'
      + '<button type="button" class="vn-btn vn-sk-filter" data-a="sk-filter">' + esc(on ? (on.textContent || '').trim() : 'All SKUs') + ' <span aria-hidden="true">▾</span></button></div>'
      + '<div class="vn-sk-count">' + plural(shown.length, 'product') + ' · ' + plural(n, 'SKU') + '</div>';
  }
  function skListHtml(shown){
    if (!shown.length) return '<div class="vn-pp-empty">' + (SK.q ? 'Nothing matches “' + esc(SK.q) + '”.' : 'No SKUs yet. They are made from a product’s colours and sizes.') + '</div>';
    return '<div class="vn-list">' + shown.map(g => {
      const sizes = []; g.rows.forEach(x => { if (x.size && sizes.indexOf(x.size) < 0) sizes.push(x.size); });
      const sub = [g.colors.length === 1 ? g.colors[0] : g.colors.length ? plural(g.colors.length, 'colour') : '', plural(sizes.length, 'size'), g.vendors.join(', ')].filter(Boolean).join(' · ');
      return '<button type="button" class="vn-row vn-sk-row" data-a="sk:' + esc(g.style) + '"><span class="vn-pp-sn"><b>' + esc(g.style) + '</b><small>' + esc(sub) + '</small></span>'
        + '<span class="vn-rt">' + esc(g.stages.join(', ')) + '</span><i aria-hidden="true">›</i></button>';
    }).join('') + '</div>';
  }
  function skSheet(style){
    const g = skGroups().find(x => x.style === style); if (!g) return;
    let h = '<p class="vn-sk-p">' + esc([plural(g.rows.length, 'SKU'), g.vendors.join(', '), g.stages.join(', ')].filter(Boolean).join(' · ')) + '</p>';
    const cols = g.colors.length ? g.colors : [''];
    cols.forEach(c => {
      const rows = g.rows.filter(x => x.color === c || (!c && !x.color));
      if (!rows.length) return;
      h += '<div class="vn-sec">' + esc(c || 'No colour') + '</div><div class="vn-list">' + rows.map(x =>
        '<div class="vn-row vn-sk-size"><span><b>' + esc(x.size || '—') + '</b></span><span class="vn-rt">' + esc(x.sku) + '</span></div>').join('') + '</div>';
    });
    const sty = (ST().styles || []).find(s => s && String(s.name || '').trim().toLowerCase() === style.toLowerCase());
    if (sty) h += '<div class="vn-iv-acts"><button type="button" class="vn-btn" data-k="open">Open product</button></div>';
    const body = VN.sheet(style, h);
    body.addEventListener('click', ev => { const b = ev.target.closest('button[data-k="open"]'); if (b && sty) { VN.closeSheet(); call('openDp', sty.id); } });
  }
  function stock(){
    const pg = document.getElementById('page-articles'); if (!pg || !document.getElementById('art-table')) return;
    const flag = (k, on) => { if (pg.classList.contains(k) !== on) pg.classList.toggle(k, on); };
    flag('vn-sk-on', true); flag('vn-sk-full', SK.open);
    const groups = skGroups(), q = SK.q.trim().toLowerCase();
    const shown = q ? groups.filter(g => (g.style + ' ' + g.rows.map(x => x.sku + ' ' + x.color + ' ' + x.size + ' ' + x.vendor).join(' ')).toLowerCase().indexOf(q) >= 0) : groups;
    let top = $(':scope > .vn-sk-top', pg);
    if (!top) {
      top = document.createElement('div'); top.className = 'vn-sk-top';
      top.addEventListener('input', ev => { if (ev.target.tagName === 'INPUT') { SK.q = ev.target.value || ''; stock(); } });
      top.addEventListener('click', ev => {
        const b = ev.target.closest('[data-a="sk-filter"]'); if (!b) return;
        ev.stopPropagation();
        VN.menu(b, skFilterBtns().map(p => ({ label: (p.textContent || '').trim(), on: p.classList.contains('active'), run: () => { p.click(); setTimeout(stock, 30); } })));
      });
      pg.insertBefore(top, pg.firstChild);
    }
    const lst = hostIn(pg, 'vn-sk-list', null); if (top.nextElementSibling !== lst) top.insertAdjacentElement('afterend', lst);
    const foot = hostIn(pg, 'vn-sk-foot', null); if (lst.nextElementSibling !== foot) lst.insertAdjacentElement('afterend', foot);
    const h1 = skTopHtml(groups, shown);
    if (top.__h !== h1) {
      // keep the search box (and its caret) while typing; redraw the rest
      const inp = $('input', top), cnt = $('.vn-sk-count', top), fb = $('.vn-sk-filter', top);
      if (inp && cnt && fb) {
        const tmp = document.createElement('div'); tmp.innerHTML = h1;
        cnt.textContent = $('.vn-sk-count', tmp).textContent; fb.innerHTML = $('.vn-sk-filter', tmp).innerHTML;
      } else top.innerHTML = h1;
      top.__h = h1;
    }
    const h2 = skListHtml(shown);
    if (lst.__h !== h2) { lst.__h = h2; lst.innerHTML = h2; }
    const h3 = '<div class="vn-list vn-tl-tools"><button type="button" class="vn-row vn-pp-allrow" data-a="sk-full"><span class="vn-pp-sn"><b>Every SKU, one by one</b><small>The full table, and adding a SKU by hand</small></span><span class="vn-rt">' + (SK.open ? 'Hide' : 'Show') + '</span><i aria-hidden="true">›</i></button></div>';
    if (foot.__h !== h3) { foot.__h = h3; foot.innerHTML = h3; }
  }

  /* ── Build 868: Production's lists take the coreOS gestures (rule 6) ───
     A run in progress: hold opens Open the run and its next step; swipe
     right marks that next step done (poMsSet, the run card's own setter).
     Steps that follow an order (placing the PO, fabric and trims ordered or
     in, the lab dip / TOP flag) are left to the run page, so a swipe never
     stands in for an order. A product that needs a run: hold opens Open,
     Start run and Hold; swipe left puts it on hold (ppSetHold). Undo puts
     back what the swipe changed. */
  const NO_SWIPE_STEP = { poPlaced: 1, fabricOrd: 1, fabricIn: 1, trimsOrd: 1, approval: 1 };
  function poOf(id){ try { return (window.poList() || []).find(p => p && p.id === id) || null; } catch(e){ return null; } }
  function nextStep(po){
    if (!po) return '';
    let ks = []; try { ks = window.rsSteps(po) || []; } catch(e){ return ''; }
    const k = ks.find(x => { try { return !window.rsMsDone(po, x); } catch(e){ return false; } }) || '';
    return k && !NO_SWIPE_STEP[k] ? k : '';
  }
  const stepWord = (po, k) => { try { return window.rsStepLabel(po, k) || k; } catch(e){ return k; } };
  function stepDone(id){
    const po = poOf(id), k = nextStep(po); if (!k) return;
    const was = VN.keep(po);
    if (!VN.quiet(() => call('poMsSet', id, k, { done: true }))) return;
    call('renderProduction'); VN.schedule();
    VN.undoBar('Done: ' + stepWord(po, k), () => { VN.putBack(window.poList(), was); call('renderProduction'); });
  }
  function holdOn(id){
    const s = ((window.STATE && STATE.styles) || []).find(x => x && x.id === id); if (!s || s.ppHold) return;
    VN.quiet(() => call('ppSetHold', id, true)); VN.schedule();
    VN.undoBar('On hold: ' + (s.name || 'product'), () => { VN.quiet(() => call('ppSetHold', id, false)); });
  }
  function wireGestures(){
    const G = VN.gestures; if (!G || wireGestures.done) return; wireGestures.done = true;
    G.register({
      row: el => el.closest('.vn-pp-run.vn-g-row[data-run]'),
      id: t => t.dataset.run,
      menu: t => {
        const id = t.dataset.run, po = poOf(id), k = nextStep(po);
        const items = [{ label: 'Open the run', run: () => call('rsOpen', id) }];
        if (k) items.push({ label: 'Mark done: ' + stepWord(po, k), run: () => stepDone(id) });
        return items;
      },
      swipe: t => nextStep(poOf(t.dataset.run)) ? { right: 'Done' } : null,
      onSwipe: (t, dir) => { if (dir === 'right') stepDone(t.dataset.run); }
    });
    G.register({
      row: el => el.closest('.vn-pp-run.vn-pp-need[data-prod]'),
      id: t => t.dataset.prod,
      menu: t => {
        const id = t.dataset.prod;
        return [{ label: 'Open', run: () => prodSheet(id) },
          { label: 'Put on hold', run: () => holdOn(id) }];
      },
      swipe: () => ({ left: 'Hold' }),
      onSwipe: (t, dir) => { if (dir === 'left') holdOn(t.dataset.prod); }
    });
  }

  VN.production = { paint, primary, timeline, inventory, stock, start: o => startSheet(o), lines: id => linesSheet(id), repaint: () => { memo = null; const r = document.getElementById('production-content'); if (r) paint(r, true); } };
})();
