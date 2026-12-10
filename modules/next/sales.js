/* VENIA OS next design: Sales (Build 756; hierarchy pass Build 758).
   Views: Today · Buyers · Line sheets · Orders.
   PRESENTATION ONLY. Nothing here writes STATE, calls save() or keeps storage.
   - Today is the Wholesale Desk queue and the Overview read together, drawn
     from the app's own read-only counts (slPipelineCounts, slDeskQueue,
     slOwedOpen); every row opens the classic buyer / quote / order sheet.
   - Orders lists quotes then orders; a row's "…" clicks the classic row
     buttons themselves (built by the classic renderer, never re-implemented).
   - Classic parts that give way are hidden with classes under html.vn-on. */
(function(){
  'use strict';
  if (!window.VN || VN.mods.sl) return;
  const esc = VN.esc, $ = VN.$, $$ = VN.$$;
  const H = document.documentElement;

  // Own stylesheet, unless the loader already brings it.
  if (!document.querySelector('link[href*="modules/next/sales.css"]')) {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/modules/next/sales.css?b=756';
    document.head.appendChild(l);
  }

  const has = (name) => typeof window[name] === 'function';
  const safe = (f, d) => { try { const v = f(); return v == null ? d : v; } catch(e){ return d; } };
  /* The classic section on screen, read from the rail's active item. */
  function section(){
    const a = $('#cp-screen-sl .ag-nav-item.active');
    const m = a && /agNav\('sl','([^']+)'/.exec(a.getAttribute('onclick') || '');
    return m ? m[1] : 'overview';
  }
  const nav = (s) => VN.clickNav('sl', "'" + s + "'");
  const today = () => new Date().toISOString().slice(0, 10);
  const days = (iso) => { const d = new Date(String(iso || '').slice(0, 10) + 'T00:00:00'); return isNaN(d) ? null : Math.round((new Date(today() + 'T00:00:00') - d) / 86400000); };
  const date = (iso) => safe(() => veniaDate(iso), String(iso || '').slice(0, 10));
  const money = (v, cur) => safe(() => slMoney(v || 0, cur), String(v || 0));
  const stageName = (b) => { const n = safe(() => SL_STAGES[slBuyerStage(b)], '') || 'To reach'; return n.charAt(0) + n.slice(1).toLowerCase(); };
  // "Tokyo, Japan" + "Japan" reads once.
  const where = (b) => {
    const loc = String((b && b.location) || '').trim(), c = String((b && b.country) || '').trim();
    if (!c || loc.toLowerCase().indexOf(c.toLowerCase()) >= 0) return loc;
    return loc ? loc + ', ' + c : c;
  };
  const quotes = () => ((window.STATE && STATE.slQuotes) || []).filter(Boolean);
  const orders = () => safe(() => (VeniaOS.get('sales.orders') || []).filter(Boolean), ((window.STATE && STATE.slOrders) || []).filter(Boolean));

  /* ── rows ─────────────────────────────────────────────────────────────── */
  function row(o){
    return '<div class="vn-row vn-sl-row" role="button" tabindex="0" data-open="' + esc(o.open) + '" data-id="' + esc(o.id) + '">'
      + '<div class="vn-sl-main">' + esc(o.name) + (o.tag ? ' <span class="vn-sl-tag">' + esc(o.tag) + '</span>' : '')
      + (o.sub ? '<small>' + esc(o.sub) + '</small>' : '') + '</div>'
      + '<div class="vn-rt' + (o.late ? ' vn-late' : '') + '">' + (o.rtHtml || esc(o.rt || '')) + '</div>'
      + (o.dots ? '<button type="button" class="vn-sl-rdots" aria-label="Actions for ' + esc(o.name) + '" data-dots="' + esc(o.dots) + '" data-id="' + esc(o.id) + '">…</button>' : '')
      + '</div>';
  }
  /* Each section starts with a mark; blocks() wraps them so a wide desktop
     can set them in two columns (one column on a phone). */
  const sec = (title, n, link) => '\u0001<div class="vn-sec vn-sl-sec"><span>' + esc(title) + (n ? ' <b>' + esc(n) + '</b>' : '') + '</span>'
    + (link ? '<button type="button" class="vn-sl-link" data-go="' + esc(link[1]) + '">' + esc(link[0]) + '</button>' : '') + '</div>';
  const quiet = (t) => '<div class="vn-sl-quiet">' + esc(t) + '</div>';
  const list = (rows) => '<div class="vn-list">' + rows.join('') + '</div>';
  const blocks = (h) => { const p = h.split('\u0001'); return p[0] + '<div class="vn-sl-cols">' + p.slice(1).map(x => '<section class="vn-sl-blk">' + x + '</section>').join('') + '</div>'; };

  /* ── Today: desk + overview ───────────────────────────────────────────── */
  function todayHTML(){
    const pc = safe(() => slPipelineCounts(), null);
    if (!pc) return quiet('Sales is still loading.');
    // ONE pipeline line, from the one count (Build 707). "To reach" is the
    // only "not contacted" number on this screen.
    const seg = [['reach', 'to reach'], ['approached', 'approached'], ['talking', 'talking'], ['stockist', 'stockist']]
      .filter(p => p[0] !== 'approached' || pc.approached)
      .map(p => '<button type="button" class="vn-sl-pipe" data-stage="' + p[0] + '"><b>' + (pc[p[0]] || 0) + '</b> ' + p[1] + '</button>');
    let h = '<div class="vn-strip vn-sl-strip" aria-label="Pipeline">' + seg.join('') + '</div>';

    // Follow up: what a buyer asked us for, then follow-ups that slipped.
    const shown = new Set();
    const need = (pc.owed || []).map(o => { shown.add(o.buyerId); return row({ open: 'buyer', id: o.buyerId, name: o.buyer, sub: 'They asked: ' + o.what, rt: o.days + 'd waiting', late: true }); })
      .concat((pc.overdue || []).map(b => { shown.add(b.id); return row({ open: 'buyer', id: b.id, name: b.name || 'Unnamed account', sub: stageName(b) + ' · ' + (b.nextAction || 'Follow up'), rt: date(b.nextDate), late: true }); }));
    h += sec('Follow up', need.length || '', need.length > 6 ? ['All ' + need.length + ' in Buyers', 'due'] : null);
    h += need.length ? list(need.slice(0, 6)) : quiet('No follow-up is overdue and nothing a buyer asked for is waiting.');

    // Approach next: the desk's queue, the ones not already above.
    const q = safe(() => slDeskQueue(8), []).filter(b => b && !shown.has(b.id)).slice(0, 5);
    h += sec('Approach next', '', ['Open the desk', 'desk']);
    h += q.length ? list(q.map(b => {
      const t = safe(() => slLastTouch(b), null);
      return row({ open: 'buyer', id: b.id, name: b.name || 'Unnamed', tag: safe(() => AGENT_TIER_LABEL[b.tier], ''),
        sub: [stageName(b), b.type, where(b)].filter(Boolean).join(' · '), rt: t ? 'last ' + date(t.at) : 'never approached' });
    })) : quiet('Nobody reachable is waiting for a first approach today.');

    // Quotes: waiting on a reply, then drafts not sent yet.
    const qs = quotes();
    const sent = qs.filter(x => x.status === 'sent').sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
    const drafts = qs.filter(x => (x.status || 'draft') === 'draft' && !x.orderId);
    const qrow = (x) => { const d = days(x.createdAt); const n = (x.items || x.styles || []).length;
      return row({ open: 'quote', id: x.id, name: x.buyerName || 'Account', sub: [x.status === 'sent' ? (d == null ? 'Sent' : d <= 0 ? 'Sent today' : 'Sent ' + d + 'd ago') : 'Draft, not sent', n ? n + ' styles' : '', x.season].filter(Boolean).join(' · '),
        rt: money(x.total, x.currency) }); };
    const qrows = sent.map(qrow).concat(drafts.map(qrow));
    h += sec('Quotes waiting', sent.length || '', ['All quotes', 'orders']);
    h += qrows.length ? list(qrows.slice(0, 6)) : quiet('No quote is out with a buyer right now.');

    // Orders to deliver: booked, not delivered or cancelled, soonest first.
    const toGo = orders().filter(o => !['delivered', 'cancelled'].includes(o.status))
      .sort((a, b) => String(safe(() => slOrderShipDate(a), '') || '9999').localeCompare(String(safe(() => slOrderShipDate(b), '') || '9999')));
    h += sec('Orders to deliver', toGo.length || '', ['All orders', 'orders']);
    h += toGo.length ? list(toGo.slice(0, 6).map(o => {
      const ship = safe(() => slOrderShipDate(o), ''); const d = ship ? -days(ship) : null; const n = (o.items || []).length;
      return row({ open: 'order', id: o.id, name: o.account || 'Unnamed account',
        sub: [n ? n + ' style' + (n === 1 ? '' : 's') : '', safe(() => SL_ORDER_STATUS[o.status], o.status)].filter(Boolean).join(' · '),
        rtHtml: esc(money(o.total, o.currency)) + '<br>' + esc(d == null ? 'no date' : d < 0 ? (-d) + 'd late' : date(ship)), late: d != null && d < 0 });
    })) : quiet('No wholesale order is waiting to go out.');

    // Press to Sales: fresh coverage for a priority buyer (classic actions in "…").
    const g = safe(() => slGrowthSuggestions(), []);
    if (g.length) {
      h += sec('Send fresh press', g.length);
      h += list(g.map(x => row({ open: 'buyer', id: x.buyer.id, name: x.buyer.name || 'Buyer', sub: 'Send the ' + (x.cov.outlet || 'coverage') + ' piece' + (x.cov.headline ? ': ' + x.cov.headline : ''),
        dots: 'growth:' + x.cov.id + '|' + x.buyer.id })));
    }
    return blocks(h);
  }

  /* ── Orders: quotes first, then orders ───────────────────────────────── */
  function ordersHTML(){
    const qs = quotes();
    const dead = (x) => x.status === 'declined' || x.status === 'expired';
    const qList = qs.filter(x => !dead(x)).concat(qs.filter(dead));
    let h = sec('Quotes', qs.filter(x => !dead(x)).length || '');
    h += qList.length ? list(qList.map(x => { const n = (x.items || x.styles || []).length;
      return row({ open: 'quote', id: x.id, name: x.buyerName || 'Unnamed account',
        sub: [n ? n + ' styles' : '', x.season, x.orderId ? 'order #' + x.orderId : '', x.status === 'declined' ? 'not taken: ' + (x.declinedReason || 'no reason recorded') : ''].filter(Boolean).join(' · '),
        rtHtml: esc(money(x.total, x.currency)) + '<br>' + safe(() => slStatusChip('quote', x.status), esc(x.status || '')), dots: 'quote' });
    })) : quiet('No quotes yet. Start one with + New Quote.');
    const os = orders();
    h += sec('Orders', os.filter(o => !['delivered', 'cancelled'].includes(o.status)).length || '');
    h += os.length ? list(os.map(o => { const n = (o.items || []).length; const ship = safe(() => slOrderShipDate(o), '') || o.deliveryDate;
      return row({ open: 'order', id: o.id, name: o.account || 'Unnamed account',
        sub: ['#' + (o.id || ''), n ? n + ' style' + (n === 1 ? '' : 's') : '', ship ? 'delivery ' + date(ship) : ''].filter(Boolean).join(' · '),
        rtHtml: esc(money(o.total, o.currency)) + '<br>' + safe(() => slStatusChip('order', o.status), esc(o.status || '')), dots: 'order' });
    })) : quiet('No orders yet. An accepted quote becomes one from its "…".');
    return blocks(h);
  }

  /* Row "…": the classic row's own buttons, clicked as they are. */
  const NICE = { slCreateOrderFromQuote: 'Turn into an order', slConfirmDoc: 'Confirmation for the buyer', slQuoteLost: 'Not taken…',
    slQuoteReopen: 'Reopen', slOpenQuoteModal: 'Edit quote', slQuoteFixFx: 'Fix the currency' };
  function classicRowButtons(kind, id){
    let html = '';
    if (kind === 'quote') { if (!(window.STATE && Array.isArray(STATE.slQuotes)) || !has('agBuildQuotesSection')) return []; html = agBuildQuotesSection(); }
    else { if (!(window.STATE && Array.isArray(STATE.slOrders)) || !has('agBuildOrdersSection')) return []; html = agBuildOrdersSection(); }
    // A detached element of this document (not a <template>, whose inert
    // document never runs inline handlers), so b.click() runs the classic onclick.
    const t = document.createElement('div'); t.innerHTML = html;
    const fn = kind === 'quote' ? 'slOpenQuoteDetail' : 'slOpenOrderDetail';
    const r = [...t.querySelectorAll('.ag-list-row[onclick]')].find(e => e.getAttribute('onclick').indexOf(fn + "('" + id + "')") >= 0);
    if (!r) return [];
    return [...r.querySelectorAll('button[onclick]')].map(b => {
      const m = /(sl[A-Za-z]+)\(/.exec((b.getAttribute('onclick') || '').replace('event.stopPropagation();', ''));
      return { label: (m && NICE[m[1]]) || b.getAttribute('title') || (b.textContent || '').trim(), danger: !!(m && m[1] === 'slQuoteLost'), run: () => b.click() };
    });
  }
  function rowMenu(btn){
    const kind = btn.dataset.dots, id = btn.dataset.id;
    let items = [];
    if (kind === 'quote') items = [{ label: 'Open quote', run: () => slOpenQuoteDetail(id) }].concat(classicRowButtons('quote', id));
    else if (kind === 'order') items = [{ label: 'Open order', run: () => slOpenOrderDetail(id) }].concat(classicRowButtons('order', id))
      .concat(has('slOpenOrderModal') ? [{ label: 'Edit order', run: () => slOpenOrderModal(id) }] : []);
    else if (kind.indexOf('growth:') === 0) {
      const p = kind.slice(7).split('|');   // the classic Press to Sales buttons' own handlers
      items = [{ label: 'Draft intro', run: () => growthDraft(p[0], p[1]) },
        { label: 'I sent it: log the touch', run: () => growthLogTouch(p[0], p[1]) },
        { label: 'Skip this pairing', danger: true, run: () => growthDismiss(p[0], p[1]) }];
    }
    if (items.length) VN.menu(btn, items);
  }

  function open(kind, id){
    if (kind === 'buyer' && has('slOpenBuyerDetail')) slOpenBuyerDetail(id);
    else if (kind === 'quote' && has('slOpenQuoteDetail')) slOpenQuoteDetail(id);
    else if (kind === 'order' && has('slOpenOrderDetail')) slOpenOrderDetail(id);
  }
  /* Buyers narrowed the way the classic tile / "show them" link narrows it. */
  function toBuyers(stage, due){
    nav('buyers');
    setTimeout(() => {
      try {
        if (stage) { const p = SL_PIPE_STRIP.find(x => x.key === stage); const k = p && p.stages.join(','); if (k && SL_FILTER.stage !== k) slSetStageFilter(k); }
        if (due && !SL_FILTER.due) slToggleDueFilter();
      } catch(e){}
      VN.schedule();
    }, 80);
  }
  function wire(p){
    if (p.__vnWired) return; p.__vnWired = true;
    p.addEventListener('click', ev => {
      const d = ev.target.closest('.vn-sl-rdots'); if (d) { ev.stopPropagation(); rowMenu(d); return; }
      const s = ev.target.closest('.vn-sl-pipe'); if (s) { toBuyers(s.dataset.stage); return; }
      const g = ev.target.closest('.vn-sl-link');
      if (g) { const k = g.dataset.go; if (k === 'desk') { if (has('slDeskOpen')) slDeskOpen(); } else if (k === 'due') toBuyers('', true); else nav(k === 'orders' ? 'quotes' : k); VN.schedule(); return; }
      const r = ev.target.closest('.vn-sl-row'); if (r) open(r.dataset.open, r.dataset.id);
    });
    p.addEventListener('keydown', ev => { if (ev.key !== 'Enter' && ev.key !== ' ') return; const r = ev.target.closest && ev.target.closest('.vn-sl-row'); if (r && ev.target === r) { ev.preventDefault(); open(r.dataset.open, r.dataset.id); } });
  }

  /* ── Remove-line only while a draft (order sheet) ─────────────────────
     Presentation only: on an order that is past draft the per-line Remove
     buttons fold behind one "Change lines" link in the same sheet, so the
     classic capability (Build 721) stays one tap away. */
  function foldOrderSheet(){
    const m = document.getElementById('sl-ord-modal'); if (!m || m.__vnFold) return;
    m.__vnFold = true;
    const t = $('.modal-title', m); const id = t && (/#(.+)$/.exec(t.textContent.trim()) || [])[1];
    const o = id && ((window.STATE && STATE.slOrders) || []).find(x => x && x.id === id);
    const rm = $$('button[onclick^="slRemoveOrderLine"]', m);
    if (!o || o.status === 'draft' || !rm.length) return;
    m.classList.add('vn-sl-lock');
    const first = rm[0].closest('div[style*="padding:7px 0"]'); const box = first && first.parentElement;
    if (!box) return;
    const a = document.createElement('button'); a.type = 'button'; a.className = 'vn-sl-unlock'; a.textContent = 'Change lines';
    a.addEventListener('click', () => { m.classList.remove('vn-sl-lock'); a.remove(); });
    box.appendChild(a);
  }
  new MutationObserver(list => {
    if (!H.classList.contains('vn-on')) return;
    for (const r of list) for (const n of r.addedNodes) if (n.id === 'sl-ord-modal') { foldOrderSheet(); return; }
  }).observe(document.body, { childList: true });

  /* ── the pane that stands in for the classic content ─────────────────── */
  function pane(sc){
    let p = $(':scope .ag-work > .vn-sl-pane', sc);
    if (!p) { const w = $('.ag-work', sc); if (!w) return null; p = document.createElement('div'); p.className = 'vn-sl-pane'; w.appendChild(p); wire(p); }
    return p;
  }
  function after(sc){
    if (!sc) return;
    const s = section();
    const mode = s === 'overview' ? 'today' : (s === 'quotes' || s === 'orders') ? 'orders' : '';
    if (sc.dataset.vnSl !== (mode || s)) sc.dataset.vnSl = mode || s;
    const on = !!mode;
    if (sc.classList.contains('vn-sl-pane-on') !== on) sc.classList.toggle('vn-sl-pane-on', on);
    if (!on) return;
    const p = pane(sc); if (!p) return;
    const html = mode === 'today' ? todayHTML() : ordersHTML();
    if (p.__html !== html) { p.__html = html; p.innerHTML = html; }
  }

  const onOrders = () => /^(quotes|orders)$/.test(section());
  /* Line sheets: the classic header's buttons (kept, hidden) are clicked
     from the title bar and "…". */
  const lsBtn = (re) => $$('#cp-screen-sl .mx-ls-actions button').find(b => re.test(b.getAttribute('onclick') || '')) || null;
  const lsMore = (label, re) => ({ label, when: () => /^linesheets$/.test(section()) && !!lsBtn(re), go: () => { const b = lsBtn(re); if (b) b.click(); } });
  const onSheets = () => /^(linesheets|bestsellers)$/.test(section());
  VN.module('sl', {
    title: 'Sales',
    views: [
      { label: 'Today', nav: "'overview'" },
      { label: 'Buyers', nav: "'buyers'" },
      { label: 'Line sheets', nav: "'linesheets'", also: ["'bestsellers'"] },
      { label: 'Orders', nav: "'quotes'", also: ["'orders'"] }
    ],
    more: [
      { label: 'Wholesale desk', go: () => slDeskOpen(), when: () => has('slDeskOpen') && section() !== 'buyers' },
      { label: 'Selects (best sellers)', nav: "'bestsellers'", when: onSheets },
      lsMore('Export as a list', /^slLsOpen\(/),
      lsMore('Running order', /^slOrderOpen\(/),
      lsMore('Edit in Boards', /^slEditInBoards\(/),
      lsMore('Freeze the line sheet', /^slFreezeLinesheet\(/),
      { label: 'New order', go: () => slOpenOrderModal(null), when: () => onOrders() && has('slOpenOrderModal') },
      { label: 'Export orders (CSV)', go: () => slExportOrders(), when: () => onOrders() && has('slExportOrders') },
      { label: 'Sales settings', nav: "'sl-prefs'" }
    ],
    // One primary: + Add Buyer on Buyers (not Desk), Export on Line sheets
    // (the sheet's own "Export visual", clicked), + New Quote elsewhere.
    primary: (act, btns) => {
      const own = $(':scope > .vn-sl-export', act);
      const ex = onSheets() ? lsBtn(/^slVlsOpen\(/) : null;
      if (ex) {
        let b = own;
        if (!b) {
          b = document.createElement('button'); b.type = 'button'; b.className = 'ag-btn ag-btn-primary ag-btn-sm vn-sl-export';
          b.textContent = 'Export'; b.title = 'Export the visual line sheet';
          b.addEventListener('click', () => { const t = lsBtn(/^slVlsOpen\(/); if (t) t.click(); });
          act.insertBefore(b, act.firstChild);
        }
        return b;
      }
      if (own) own.remove();
      return btns.find(b => /add buyer/i.test(b.textContent || ''))
        || btns.find(b => /new quote/i.test(b.textContent || ''))
        || null;
    },
    home(){ setTimeout(() => { if (section() !== 'overview') nav('overview'); VN.schedule(); }, 60); },
    after
  });
})();
