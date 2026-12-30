/* Build 983: Money matches real payments to what's being made.
   Keeter, Dec 15: "Starting a production shouldn't affect money since
   production is volatile and pricing and costs may change. Since money
   tracks expenses already wouldn't it just try to match and attribute an
   expense to what's going on in the company".
   So a run or a fabric or trim order never posts anything into Money
   (Build 982). Instead, each bank payment sorted as Production or Fabric is
   offered to the run or order it most likely belongs to: the supplier's
   name in the bank line, the amount against the estimate, the date against
   the run's dates. A person confirms each one with a tap. Nothing is linked
   on its own.
   A link is its own record (STATE.finProdLinks, Money's data) pointing at
   the bank line and the run or order by id, like receipts (Build 794), so a
   bank sync can never drop one. Unlinking marks the record removed; nothing
   is deleted. "Not for a run" is a link with no order, so the line isn't
   offered again. */
(function(){
  if (window.vnProdLinks) return;
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = (m, k) => { try { showToast(m, k); } catch(e){} };
  const has = (n) => typeof window[n] === 'function';
  const S = () => window.STATE || {};
  const now = () => new Date().toISOString();
  const newId = () => 'PL_' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();
  const money = (n) => '$' + (Math.round(Math.abs(+n || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const day = (iso) => { if (!iso) return ''; const d = new Date(String(iso).slice(0, 10) + 'T12:00:00'); return isNaN(d) ? String(iso) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); };
  const daysBetween = (a, b) => { const x = new Date(String(a).slice(0, 10) + 'T12:00:00'), y = new Date(String(b).slice(0, 10) + 'T12:00:00'); return isNaN(x) || isNaN(y) ? null : Math.round((x - y) / 86400000); };
  const PROD_CATS = { production: 1, fabric: 1 };
  const LOOK_BACK = 365;   // days of bank lines offered

  /* ── records ──────────────────────────────────────────────────────── */
  const links = () => (S().finProdLinks || []).filter(l => l && !l.removed);
  const txns = () => S().finTxns || [];           // to find one line by id
  const lines = () => { try { return finLedger(); } catch(e){ return txns(); } };   // to offer: one line per payment
  const orders = () => { try { return (window.poList ? window.poList() : (S().pos || [])).filter(p => p && p.id && p.status !== 'cancelled'); } catch(e){ return []; } };
  const linkFor = (txnId) => links().find(l => l.txnId === txnId) || null;
  const isRun = (p) => { try { return window.rsIsRun ? window.rsIsRun(p) : p.kind === 'restock'; } catch(e){ return p.kind === 'restock'; } };
  function orderName(p){
    if (!p) return 'Removed order';
    if (isRun(p)) {
      let nm = ''; try { const s = window.rsStyle ? window.rsStyle(p) : null; nm = s && s.name; } catch(e){}
      nm = nm || ((p.items || [])[0] || {}).name || 'Production run';
      return nm + ' run' + (p.colour ? ', ' + p.colour : '');
    }
    const what = p.type === 'trim' ? (p.itemName || 'Trim') : (matName(p) || 'Fabric');
    return what + ' order';
  }
  function matName(p){ try { const m = (S().materials || []).find(x => x.id === p.materialId); return m && m.name; } catch(e){ return ''; } }
  function maker(p){
    if (!p) return '';
    try { if (window.rsMaker && window.rsMaker(p) === 'cmt') return 'LA makers'; } catch(e){}
    return p.vendor || '';
  }
  const txnSpent = (t) => Math.abs(+t.amount || 0);

  /* ── which run or order? ──────────────────────────────────────────── */
  const compact = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const words = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w.length >= 4 && !/^(fabric|fabrics|textile|textiles|quality|international|inc|llc|ltd|company|house|factory|studio|atelier|the|and|los|angeles|payment|debit|zelle|venmo)$/.test(w) && !/^\d+$/.test(w));
  function names(p){
    const out = [];
    const add = (n) => { n = String(n || '').trim(); if (n && !/^venia\b/i.test(n)) out.push(n); };
    add(p.vendor);
    (p.work || []).forEach(w => add(w.vendor));
    if (p.dyeHouse && p.dyeHouse !== 'none' && p.dyeHouse !== 'factory') { try { const v = (S().vendors || []).find(x => x.id === p.dyeHouse); if (v) add(v.name); } catch(e){} }
    if (p.materialId) { try { const m = (S().materials || []).find(x => x.id === p.materialId); if (m) add(m.supplier); } catch(e){} }
    // A run's own fabric and trims: their mills are paid for this run too.
    (p.bom || []).forEach(l => { try { const m = l.matId ? (S().materials || []).find(x => x.id === l.matId) : null; add((m && m.supplier) || l.supplier); } catch(e){} });
    return out;
  }
  function nameHit(t, p){
    const dc = compact(t.desc), dw = words(t.desc);
    return names(p).some(n => {
      const nc = compact(n);
      if (nc.length >= 5 && dc.indexOf(nc) >= 0) return true;
      const nw = words(n);
      return nw.some(w => dw.some(d => d === w || (w.length >= 5 && d.length >= 5 && (d.indexOf(w) === 0 || w.indexOf(d) === 0))));
    });
  }
  function estimate(p){ const t = +p.total || 0; if (t > 0) return t; const it = (p.items || [])[0] || {}; return (+it.qty || +p.units || 0) * (+it.cost || 0); }
  function window0(p){
    const start = String(p.createdAt || p.placedAt || '').slice(0, 10);
    const end = String(p.inStockBy || p.exFactory || p.receivedAt || '').slice(0, 10);
    return { start, end };
  }
  function score(t, p){
    if (!(t.amount < 0)) return 0;
    const amt = txnSpent(t), est = estimate(p);
    const hit = nameHit(t, p);
    let s = hit ? 55 : 0;
    if (hit && !isRun(p)) s += 5;   // a fabric or trim order is the more exact home for a mill's payment
    if (est > 0) {
      const near = (v) => v > 0 && Math.abs(amt - v) / v <= 0.03;
      if (near(est)) s += 25;
      else if (near(est * 0.3) || near(est * 0.7) || near(est * 0.5)) s += 18;
      else if (amt <= est * 1.2) s += 6;
      else if (amt > est * 2.5) s -= 25;
    }
    if (!hit && s < 25) return 0;   // the amount alone isn't enough
    const w = window0(p);
    if (w.start) {
      const a = daysBetween(t.date, w.start);
      const b = w.end ? daysBetween(t.date, w.end) : null;
      if (a != null && a < -30) return 0;                    // paid long before the run began
      if (b != null && b > 90) return 0;                     // long after it landed
      if (a != null && a >= -14 && (b == null || b <= 30)) s += 15;
    }
    return Math.max(0, s);
  }
  function candidates(t, n){
    return orders().map(p => ({ p, s: score(t, p) })).filter(x => x.s >= 50)
      .sort((a, b) => b.s - a.s).slice(0, n || 3);
  }
  function offered(){
    const cut = new Date(Date.now() - LOOK_BACK * 864e5).toISOString().slice(0, 10);
    const done = {}; links().forEach(l => { done[l.txnId] = 1; });
    return lines().filter(t => t && t.id && t.amount < 0 && PROD_CATS[t.category] && t.status !== 'void' && String(t.date || '') >= cut && !done[t.id])
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }
  function suggestable(){ return offered().filter(t => candidates(t, 1).length).length; }

  /* ── what it adds up to ──────────────────────────────────────────── */
  // A fabric or trim order shared by several runs is split between them.
  function sharers(fabId){ return orders().filter(r => isRun(r) && (r.fabricPoIds || []).indexOf(fabId) >= 0).length || 1; }
  function runSpent(runId){
    const run = orders().find(p => p.id === runId) || (S().pos || []).find(p => p && p.id === runId);
    if (!run) return { total: 0, n: 0 };
    const fab = run.fabricPoIds || [];
    let total = 0, n = 0;
    links().forEach(l => {
      if (!l.poId) return;
      const t = txns().find(x => x.id === l.txnId); if (!t) return;
      if (l.poId === runId) { total += txnSpent(t); n++; }
      else if (fab.indexOf(l.poId) >= 0) { total += txnSpent(t) / sharers(l.poId); n++; }
    });
    return { total: Math.round(total * 100) / 100, n };
  }
  function paidSince(iso){
    let total = 0;
    links().forEach(l => {
      if (!l.poId) return;
      const t = txns().find(x => x.id === l.txnId);
      if (t && String(t.date || '') >= String(iso || '').slice(0, 10)) total += txnSpent(t);
    });
    return Math.round(total * 100) / 100;
  }
  window.finRunSpent = runSpent;
  window.finProdPaidSince = paidSince;

  /* ── saving ──────────────────────────────────────────────────────── */
  function who(){ try { return (window.VENIA_ME && window.VENIA_ME.name) || ''; } catch(e){ return ''; } }
  function store(txnId, poId){
    const st = S(); if (!st) return;
    if (!Array.isArray(st.finProdLinks)) st.finProdLinks = [];
    st.finProdLinks.forEach(l => { if (l && l.txnId === txnId && !l.removed) { l.removed = true; l.updatedAt = now(); } });
    const t = txns().find(x => x.id === txnId) || {};
    st.finProdLinks.unshift({ id: newId(), txnId, poId: poId || '', date: t.date || '', amount: t.amount || 0, at: now(), by: who(), updatedAt: now() });
    afterSave((poId ? 'Bank payment linked to ' + orderName(orders().find(p => p.id === poId)) : 'Bank payment marked not for a run') + ': ' + day(t.date) + ' ' + money(t.amount));
  }
  function unlink(txnId){
    const st = S(); let any = false;
    (st.finProdLinks || []).forEach(l => { if (l && l.txnId === txnId && !l.removed) { l.removed = true; l.updatedAt = now(); any = true; } });
    if (any) afterSave('Bank payment unlinked');
  }
  function afterSave(msg){
    try { save(); } catch(e){ toast('Saved on this device; it will sync when it can', 'warning'); }
    try { if (has('logActivity')) logActivity(msg); } catch(e){}
    try { if (window.VN && VN.schedule) VN.schedule(); } catch(e){}
    try { if (has('cmdRenderPL')) cmdRenderPL(); } catch(e){}
  }

  /* ── the sheet ───────────────────────────────────────────────────── */
  function sheet(title, html){ if (!(window.VN && VN.sheet)) return document.createElement('div'); return VN.sheet(title, html, {}); }
  function closeSheet(){ const x = $('.vn-sheet-wrap .vn-sheet-x'); if (x) x.click(); }
  const shortDesc = (t) => { try { return window.vnBankName ? window.vnBankName(t.desc) : String(t.desc || '').slice(0, 48); } catch(e){ return String(t.desc || '').slice(0, 48); } };
  function row(t, best, forId){
    const l = linkFor(t.id);
    const p = l && l.poId ? (S().pos || []).find(x => x && x.id === l.poId) : null;
    const sub = l ? (l.poId ? '<small class="vn-pl-ok">Linked to ' + esc(orderName(p)) + '</small>' : '<small>Not for a run</small>')
      : best ? '<small class="vn-pl-maybe">Likely: ' + esc(orderName(best.p)) + (maker(best.p) ? ', ' + esc(maker(best.p)) : '') + '</small>' : '<small>No likely run</small>';
    const btns = l ? '<button type="button" class="vn-pl-ghost" data-un="' + esc(t.id) + '">Unlink</button>'
      : (best ? '<button type="button" class="vn-pl-go" data-tx="' + esc(t.id) + '" data-po="' + esc(forId || best.p.id) + '">Link</button>' : '')
        + '<button type="button" class="vn-dots vn-pl-more" data-more="' + esc(t.id) + '" aria-label="More">…</button>';
    return '<div class="vn-pl-row" data-row="' + esc(t.id) + '"><span class="vn-pl-t"><b>' + esc(day(t.date)) + ' · ' + esc(money(t.amount)) + '</b><small>' + esc(shortDesc(t)) + '</small>' + sub + '</span>' + btns + '</div>';
  }
  /* forId: open from a run's page, so the lines likeliest for that run lead. */
  function open(forId){
    const forP = forId ? orders().find(p => p.id === forId) : null;
    let wait = offered().map(t => ({ t, c: forP ? (score(t, forP) >= 30 ? { p: forP, s: score(t, forP) } : null) : candidates(t, 1)[0] }));
    if (forP) wait = wait.sort((a, b) => (b.c ? b.c.s : 0) - (a.c ? a.c.s : 0) || String(b.t.date).localeCompare(String(a.t.date)));
    const likely = wait.filter(x => x.c), rest = wait.filter(x => !x.c);
    const done = links().map(l => txns().find(t => t.id === l.txnId)).filter(Boolean)
      .filter(t => !forP || (linkFor(t.id) || {}).poId === forP.id || (forP.fabricPoIds || []).indexOf((linkFor(t.id) || {}).poId) >= 0)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const html = '<div class="vn-pl">'
      + '<p class="vn-pl-sub">' + esc(forP ? 'Bank payments that may be for ' + orderName(forP) + '. Linking one counts it as paid for this run.' : 'Bank payments sorted as Production or Fabric. Link each to the run or order it paid for; nothing is linked without you.') + '</p>'
      + (likely.length ? '<div class="vn-pl-h">Likely matches (' + likely.length + ')</div><div class="vn-pl-list">' + likely.map(x => row(x.t, x.c, forP && forP.id)).join('') + '</div>' : '')
      + (rest.length ? '<details class="vn-pl-fold"><summary>No likely run yet (' + rest.length + ')</summary><div class="vn-pl-list">' + rest.slice(0, 80).map(x => row(x.t, null)).join('') + '</div></details>' : '')
      + (!likely.length && !rest.length ? '<p class="vn-pl-sub">' + (forP ? 'No production or fabric payments are waiting to be linked.' : 'Every production and fabric payment from the last year is linked or set aside.') + '</p>' : '')
      + (done.length ? '<div class="vn-pl-h">Linked (' + done.length + ')</div><div class="vn-pl-list">' + done.slice(0, 60).map(t => row(t, null)).join('') + '</div>' : '')
      + '</div>';
    const body = sheet(forP ? 'Payments for this run' : 'Link production payments', html);
    body.addEventListener('click', ev => {
      const go = ev.target.closest('[data-tx]');
      if (go) { store(go.dataset.tx, go.dataset.po); toast('Linked'); reopen(forId); return; }
      const un = ev.target.closest('[data-un]');
      if (un) { unlink(un.dataset.un); toast('Unlinked'); reopen(forId); return; }
      const mo = ev.target.closest('[data-more]');
      if (mo) { pick(mo.dataset.more, forId); }
    });
  }
  function reopen(forId){ closeSheet(); setTimeout(() => open(forId), 120); }
  /* choose any open run or order, or say it isn't for one */
  function pick(txnId, forId){
    const t = txns().find(x => x.id === txnId); if (!t) return;
    const all = orders().filter(p => p.status !== 'received' || daysBetween(t.date, p.receivedAt || p.updatedAt || '') <= 60)
      .map(p => ({ p, s: score(t, p) })).sort((a, b) => b.s - a.s || String(orderName(a.p)).localeCompare(orderName(b.p)));
    const html = '<div class="vn-pl"><p class="vn-pl-sub">' + esc(day(t.date) + ' · ' + money(t.amount) + ' · ' + shortDesc(t)) + '</p>'
      + '<div class="vn-pl-list">' + all.slice(0, 60).map(x => '<button type="button" class="vn-pl-row vn-pl-pick" data-po="' + esc(x.p.id) + '"><span class="vn-pl-t"><b>' + esc(orderName(x.p)) + '</b><small>' + esc([maker(x.p), (function(){ try { return window.rsStateWord && isRun(x.p) ? window.rsStateWord(x.p) : ''; } catch(e){ return ''; } })(), estimate(x.p) ? 'about ' + money(estimate(x.p)) : ''].filter(Boolean).join(' · ')) + '</small></span><i aria-hidden="true">›</i></button>').join('') + '</div>'
      + '<button type="button" class="vn-pl-ghost vn-pl-none" data-none="1">Not for a run</button></div>';
    closeSheet();
    setTimeout(() => {
      const body = sheet('Which run or order?', html);
      body.addEventListener('click', ev => {
        const b = ev.target.closest('[data-po]');
        if (b) { store(txnId, b.dataset.po); toast('Linked'); reopen(forId); return; }
        if (ev.target.closest('[data-none]')) { store(txnId, ''); toast('Set aside'); reopen(forId); }
      });
    }, 120);
  }

  window.vnProdLinks = { open, suggestable, runSpent, paidSince, _score: score, _candidates: candidates, _offered: offered };
})();
