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

  /* view state (not stored): which folded parts are open */
  const V = { qty: false, all: false };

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
    const sea = season();
    let rows = [], runs = [];
    try { rows = sea && fn('ppRows') ? window.ppRows(sea) : []; } catch(e){ rows = []; }
    try { runs = fn('rsRuns') ? window.rsRuns().filter(p => (fn('poOpen') ? window.poOpen(p) : true) && String(p.season || '').trim() === sea) : []; } catch(e){ runs = []; }
    const make = rows.filter(r => r.toMake > 0);
    const cands = rows.filter(r => r.toPlan > 0 && !r.run);
    const info = runs.map(runInfo);
    const order = { bad: 0, warn: 1, ok: 2 };
    info.sort((a, b) => (order[a.st] - order[b.st]) || String((a.s || {}).name || '').localeCompare(String((b.s || {}).name || '')));
    return { sea, rows, make, cands, info };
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
  function runsHtml(d){
    let h = '<div class="vn-pp-h2" id="vn-pp-runs-h">' + esc(d.sea) + ' runs</div>';
    if (!d.info.length) return h + '<div class="vn-pp-empty">No open runs for ' + esc(d.sea) + '. Start them from step 2.</div>';
    ['bad', 'warn', 'ok'].forEach(st => {
      const list = d.info.filter(x => x.st === st); if (!list.length) return;
      h += '<div class="vn-sec vn-pp-sec ' + st + '">' + esc(ST_L[st]) + ' · ' + list.length + '</div><div class="vn-list">';
      list.forEach(x => {
        let nm = (x.s && x.s.name) || (((x.po.items || [])[0] || {}).name) || x.po.id, code = (x.s && x.s.styleId) || '';
        // A line named "VN-SS27-UB01 HORDEUM SHORTS": the code reads under the name.
        const mm = !x.s && /^([A-Z]{2,}-[A-Z0-9-]+)\s+(.+)$/.exec(nm); if (mm) { code = mm[1]; nm = mm[2]; }
        const col = x.po.colour || (x.s && x.s.colors) || '';
        const sub = [col, x.units + ' unit' + (x.units === 1 ? '' : 's'), x.who, code].filter(Boolean).join(' · ');
        const why = st === 'bad' ? (x.dc.short || ST_L.bad) : st === 'warn' && x.miss.length > 1 ? x.miss.length + ' things to settle' : '';
        h += '<button type="button" class="vn-row vn-pp-run" data-run="' + esc(x.po.id) + '"><span class="vn-pp-dot ' + st + '" aria-hidden="true"></span>'
          + '<span class="vn-pp-sn"><b>' + esc(nm) + '</b><small>' + esc(sub) + '</small></span>'
          + '<span class="vn-pp-nx"><b class="' + st + '">' + esc(x.next) + '</b>' + (why ? '<small>' + esc(why) + '</small>' : '') + '</span><i aria-hidden="true">›</i></button>';
      });
      h += '</div>';
    });
    return h;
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
    if (a === 'plan') { const b = document.getElementById('pp-plan-btn'); if (b) b.click(); else call('ppOpen', season()); return; }
    if (a === 'produce') { call('rsPickStyle'); return; }
    if (a === 'runs') { const t = document.getElementById('vn-pp-runs-h'); if (t) t.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
    if (a === 'all') { V.all = !V.all; paint(root, true); return; }
  }

  function paint(root, fresh){
    if (!root) return;
    if (fresh) memo = null;
    const d = data();
    if (!d.sea) return;
    const flag = (k, on) => { if (root.classList.contains(k) !== on) root.classList.toggle(k, on); };
    flag('vn-pp-on', true); flag('vn-pp-qty', V.qty); flag('vn-pp-all', V.all);
    const top = host(root, 'vn-pp-top', null);
    const anchor = document.getElementById('pp-season') || top;
    const runs = host(root, 'vn-pp-runs', anchor);
    const all = host(root, 'vn-pp-allw', runs);
    const h1 = topHtml(d), h2 = runsHtml(d), h3 = allHtml();
    if (top.__h !== h1) { top.__h = h1; top.innerHTML = h1; }
    if (runs.__h !== h2) { runs.__h = h2; runs.innerHTML = h2; }
    if (all.__h !== h3) { all.__h = h3; all.innerHTML = h3; }
  }
  /* The title's one action: Plan production while styles wait for a run,
     else "+ Run" (the page's "+ Produce", rsPickStyle). */
  function primary(){
    const d = data();
    if (d.cands.length) return { label: 'Plan production', run: () => act('plan') };
    return null;
  }
  VN.production = { paint, primary };
})();
