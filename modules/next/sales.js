/* VENIA OS next design: Sales (Build 756; hierarchy pass Build 758).
   Views: Overview · Buyers · Wholesale catalogue · Orders (Build 761: plain
   words, online orders reachable from Orders, "+ Add a shop" on an empty
   workspace, "New order" beside "+ New Quote").
   Build 776: one "Next step" on each buyer, quote and order (rows and the
   top of their sheets; the button clicks the sheet's own control), one set
   of stage words, Get started on an empty workspace, Orders lists quotes and
   orders before the online shop, plain catalogue words, Select several.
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
  /* Plain stage words (Build 761): the classic names stay in the data and the
     classic design; the next design reads them as anyone would say them. */
  const STAGE_WORD = { 'Stockist': 'Stocks us', 'Stockists': 'Stock us', 'Dormant': 'Not now', 'To Reach': 'To reach' };
  const stageName = (b) => { const n = safe(() => SL_STAGES[slBuyerStage(b)], '') || 'To reach'; return STAGE_WORD[n] || (n.charAt(0) + n.slice(1).toLowerCase()); };
  const FIT_HINT = 'How good a fit this shop is';
  const buyerCount = () => ((window.STATE && STATE.slBuyers) || []).filter(Boolean).length;
  // "Tokyo, Japan" + "Japan" reads once.
  const where = (b) => {
    const loc = String((b && b.location) || '').trim(), c = String((b && b.country) || '').trim();
    if (!c || loc.toLowerCase().indexOf(c.toLowerCase()) >= 0) return loc;
    return loc ? loc + ', ' + c : c;
  };
  const quotes = () => ((window.STATE && STATE.slQuotes) || []).filter(Boolean);
  const orders = () => safe(() => (VeniaOS.get('sales.orders') || []).filter(Boolean), ((window.STATE && STATE.slOrders) || []).filter(Boolean));
  const norm = (x) => String(x || '').trim().toLowerCase();

  /* ── Build 776: one clear next step on each buyer, quote and order ─────
     Read-only: the words come from the record (the buyer's own planned move,
     the quote's status, the classic slOrderNextStep); `act` names the sheet
     control the "Next step" button clicks. Nothing here writes. */
  const qItems = (q) => (q.items || q.styles || []).filter(Boolean).length;
  function buyerNext(b){
    const st = safe(() => slBuyerStage(b), 'new');
    const qOpen = quotes().filter(q => norm(q.buyerName) === norm(b.name) && !q.orderId && q.status !== 'declined' && q.status !== 'expired');
    const oOpen = orders().filter(o => norm(o.account) === norm(b.name) && !['delivered', 'cancelled'].includes(o.status));
    const base = { new: ['Make the first approach', 'log'], approached: ['Follow up if they have not replied', 'log'],
      warm: ['Send them a quote', 'quote'], quoted: ['Follow up on the quote', qOpen.length ? 'openquote' : 'log'],
      active: [oOpen.length ? 'Deliver their order' : orders().some(o => norm(o.account) === norm(b.name)) ? 'Plan their next order' : 'Write up their order', oOpen.length ? 'openorder' : 'quote'],
      inactive: ['Check back later', 'date'] }[st] || ['Make the first approach', 'log'];
    const planned = String(b.nextAction || '').trim();
    // Build 816: one short line, the same on the list and the sheet. A long
    // planned move shows its first words; the whole note sits behind ⓘ.
    const text = planned ? shortStep(planned) : base[0];
    return { text, full: planned && text !== planned ? planned : '', date: b.nextDate || '', late: !!safe(() => slFollowUpOverdue(b), false),
      act: base[1], quoteId: qOpen.length ? qOpen[qOpen.length - 1].id : '', orderId: oOpen.length ? oOpen[0].id : '' };
  }
  function shortStep(t){
    t = String(t || '').replace(/\s+/g, ' ').trim();
    const cut = t.split(/\s[—–-]\s|[.;:]\s|\s\(/)[0].trim();
    const one = cut.length >= 12 ? cut : t;
    if (one.length <= 48) return one;
    return one.slice(0, 46).replace(/\s+\S*$/, '').replace(/[,\s]+$/, '') + '…';
  }
  function quoteNext(q){
    const n = qItems(q), s = q.status || 'draft';
    if (s === 'declined') return { text: 'Not taken. Reopen it if they come back', act: 'reopen' };
    if (q.orderId) return { text: 'Booked as order #' + q.orderId, act: 'openorder' };
    if (s === 'expired') return { text: 'Expired. Edit it to send a fresh one', act: 'edit' };
    if (!n) return { text: 'Add styles to the quote', act: 'edit' };
    if (s === 'accepted') return { text: 'They said yes: turn it into an order', act: 'order' };
    if (s === 'sent') return { text: 'When they say yes, turn it into an order', act: 'order' };
    return { text: 'Send it to the buyer', act: 'confirm' };
  }
  function orderNext(o){
    if (o.status === 'cancelled') return { text: 'Cancelled', act: '' };
    if (o.status === 'delivered') return { text: 'Delivered', act: '' };
    const ns = safe(() => slOrderNextStep(o), null);
    if (!ns || !ns.action) return { text: 'Bill the order', act: 'pay' };
    return { text: String(ns.action).replace(/ on order #\S+/, '').replace(/^Ship order #\S+/, 'Ship it'), date: ns.date || '', act: 'pay' };
  }
  const nextLine = (n) => n && n.text ? 'Next: ' + n.text.charAt(0).toLowerCase() + n.text.slice(1) + (n.date ? ' by ' + date(n.date) : '') : '';

  /* ── rows ─────────────────────────────────────────────────────────────── */
  function row(o){
    return '<div class="vn-row vn-sl-row vn-g-row" role="button" tabindex="0" data-open="' + esc(o.open) + '" data-id="' + esc(o.id) + '">'
      + '<div class="vn-sl-main">' + esc(o.name) + (o.tag ? ' <span class="vn-sl-tag" title="' + esc(FIT_HINT) + '">' + esc(o.tag) + '</span>' : '')
      + (o.sub ? '<small>' + esc(o.sub) + '</small>' : '') + (o.next ? '<small class="vn-sl-nx">' + esc(o.next) + '</small>' : '') + '</div>'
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
  /* Build 776: "Singapore, Singapore" reads once. */
  const where2 = (b) => where(b).split(/,\s*/).filter((x, i, a) => x && a.indexOf(x) === i).join(', ');
  /* An empty workspace: three steps in order, each opening the classic
     form or page it names (Build 776). */
  function startHTML(){
    const steps = [
      { id: 'addshop', name: 'Add the shops you sell to', sub: 'A shop, stockist or store you sell to, or want to' },
      { id: 'catalogue', name: 'Check your wholesale catalogue', sub: 'The styles and wholesale prices buyers see' },
      { id: 'quote', name: 'Make your first quote', sub: 'A price list for one shop. When they say yes it becomes an order' }
    ];
    return '<p class="vn-sl-lede">Sales keeps your wholesale in one place: the shops you sell to, the quotes you send them and the orders they place.</p>'
      + '\u0001<div class="vn-sec vn-sl-sec"><span>Get started</span></div>'
      + list(steps.map((x, i) => row({ open: 'start', id: x.id, name: (i + 1) + '. ' + x.name, sub: x.sub, rtHtml: '<span class="vn-sl-chev" aria-hidden="true">›</span>' })));
  }
  function todayHTML(){
    const pc = safe(() => slPipelineCounts(), null);
    if (!pc) return quiet('Sales is still loading.');
    if (!buyerCount() && !quotes().length && !orders().length) return blocks(startHTML());
    // ONE pipeline line, from the one count (Build 707). "To reach" is the
    // only "not contacted" number on this screen.
    const seg = [['reach', 'to reach'], ['approached', 'approached'], ['talking', 'talking'], ['stockist', (pc.stockist || 0) === 1 ? 'stocks us' : 'stock us']]
      .filter(p => p[0] !== 'approached' || pc.approached)
      .map(p => '<button type="button" class="vn-sl-pipe" data-stage="' + p[0] + '"><b>' + (pc[p[0]] || 0) + '</b> ' + p[1] + '</button>');
    let h = '<div class="vn-strip vn-sl-strip" aria-label="Pipeline">' + seg.join('') + '</div>';

    // Follow up: what a buyer asked us for, then follow-ups that slipped.
    // The sub line is the move itself (Build 776: not "Follow up" again).
    const shown = new Set();
    const need = (pc.owed || []).map(o => { shown.add(o.buyerId); return row({ open: 'buyer', id: o.buyerId, name: o.buyer, sub: 'They asked for ' + o.what, rt: o.days + 'd waiting', late: true }); })
      .concat((pc.overdue || []).map(b => { shown.add(b.id); const n = buyerNext(b);
        return row({ open: 'buyer', id: b.id, name: b.name || 'Unnamed account', sub: stageName(b) + ' · ' + n.text, rt: date(b.nextDate), late: n.late, dots: 'buyer' }); }));
    h += sec('Follow up', need.length || '', need.length > 6 ? ['All ' + need.length + ' in Buyers', 'due'] : null);
    h += need.length ? list(need.slice(0, 6)) : quiet('No follow-up is overdue and nothing a buyer asked for is waiting.');

    // Approach next: the desk's queue, the ones not already above.
    const q = safe(() => slDeskQueue(8), []).filter(b => b && !shown.has(b.id)).slice(0, 5);
    h += sec('Approach next', '', ['Open the desk', 'desk']);
    h += q.length ? list(q.map(b => {
      const t = safe(() => slLastTouch(b), null), st = stageName(b);
      return row({ open: 'buyer', id: b.id, name: b.name || 'Unnamed', tag: safe(() => AGENT_TIER_LABEL[b.tier], ''),
        sub: [st === 'To reach' ? '' : st, b.type, where2(b)].filter(Boolean).join(' · '), rt: t ? 'Last contact ' + date(t.at) : '' });
    })) : quiet('Nobody reachable is waiting for a first approach today.');

    // Quotes: waiting on a reply, then drafts not sent yet.
    const qs = quotes();
    const sent = qs.filter(x => x.status === 'sent').sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
    const drafts = qs.filter(x => (x.status || 'draft') === 'draft' && !x.orderId);
    const acc = qs.filter(x => x.status === 'accepted' && !x.orderId);
    const qrow = (x) => { const d = days(x.createdAt); const n = qItems(x);
      return row({ open: 'quote', id: x.id, name: x.buyerName || 'Account', sub: [x.status === 'sent' ? (d == null ? 'Sent' : d <= 0 ? 'Sent today' : 'Sent ' + d + 'd ago') : x.status === 'accepted' ? 'Accepted' : 'Draft', n ? n + ' styles' : '', x.season].filter(Boolean).join(' · '),
        next: nextLine(quoteNext(x)), rt: money(x.total, x.currency) }); };
    const qrows = acc.map(qrow).concat(sent.map(qrow), drafts.map(qrow));
    h += sec('Quotes waiting', qrows.length || '', ['All quotes', 'orders']);
    h += qrows.length ? list(qrows.slice(0, 6)) : quiet('No quote is out with a buyer right now.');

    // Orders to deliver: booked, not delivered or cancelled, soonest first.
    const toGo = orders().filter(o => !['delivered', 'cancelled'].includes(o.status))
      .sort((a, b) => String(safe(() => slOrderShipDate(a), '') || '9999').localeCompare(String(safe(() => slOrderShipDate(b), '') || '9999')));
    h += sec('Orders to deliver', toGo.length || '', ['All orders', 'orders']);
    h += toGo.length ? list(toGo.slice(0, 6).map(o => {
      const ship = safe(() => slOrderShipDate(o), ''); const d = ship ? -days(ship) : null; const n = (o.items || []).length;
      return row({ open: 'order', id: o.id, name: o.account || 'Unnamed account',
        sub: [n ? n + ' style' + (n === 1 ? '' : 's') : '', safe(() => SL_ORDER_STATUS[o.status], o.status), ship ? 'delivery ' + date(ship) : ''].filter(Boolean).join(' · '),
        next: nextLine(orderNext(o)),
        rtHtml: esc(money(o.total, o.currency)) + (d != null && d < 0 ? '<br>' + esc((-d) + 'd late') : ''), late: d != null && d < 0 });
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

  /* ── Orders: quotes, orders, then the online shop's orders (one row) ── */
  const shopOn = () => safe(() => !!shopifyConnected(), false);
  function onlineRow(){
    const on = shopOn();
    const n = on && Array.isArray(window._shopifyOrders) ? window._shopifyOrders.length : 0;
    return row({ open: 'online', id: 'online', name: 'Online orders',
      sub: on ? (n ? n + ' recent order' + (n === 1 ? '' : 's') + ' from your online shop' : 'Orders from your online shop') : 'Connect your online shop to see its orders here',
      rtHtml: '<span class="vn-sl-chev" aria-hidden="true">›</span>' });
  }
  let SHOW_CLOSED_Q = false;   // Build 877: closed quotes folded until asked for
  function ordersHTML(){
    const qs = quotes();
    const dead = (x) => x.status === 'declined' || x.status === 'expired';
    /* Build 877: Quotes lists the quotes still in play. One booked as an
       order lives under Orders, and not-taken ones fold behind one line. */
    const closed = (x) => dead(x) || !!x.orderId;
    const live = qs.filter(x => !closed(x)), shut = qs.filter(closed);
    const qList = live.concat(SHOW_CLOSED_Q ? shut : []);
    const booked = shut.filter(x => !dead(x)).length, lost = shut.length - booked;
    const shutWords = [booked ? booked + ' booked as ' + (booked === 1 ? 'an order' : 'orders') : '', lost ? lost + ' not taken' : ''].filter(Boolean).join(', ');
    let h = sec('Quotes', live.length || '');
    if (!live.length && shut.length && !SHOW_CLOSED_Q) h += quiet('No quotes waiting on a buyer.');
    h += qList.length ? list(qList.map(x => { const n = qItems(x);
      return row({ open: 'quote', id: x.id, name: x.buyerName || 'Unnamed account',
        sub: [n ? n + ' styles' : '', x.season, x.orderId ? 'booked as order #' + x.orderId : '', x.status === 'declined' ? 'reason: ' + (x.declinedReason || 'none recorded') : ''].filter(Boolean).join(' · '),
        next: x.status === 'declined' || x.orderId ? '' : nextLine(quoteNext(x)),
        rtHtml: esc(money(x.total, x.currency)) + '<br>' + safe(() => slStatusChip('quote', x.status), esc(x.status || '')), dots: 'quote' });
    })) : (shut.length ? '' : quiet(buyerCount() ? 'No quotes yet. A quote is a price list for one shop: start one with + New quote.' : 'No quotes yet. Add a shop first, then make a quote for it.'));
    if (shut.length) h += '<button type="button" class="vn-sl-link vn-sl-more" data-go="closedq" aria-expanded="' + (SHOW_CLOSED_Q ? 'true' : 'false') + '">' + esc(SHOW_CLOSED_Q ? 'Hide closed quotes' : 'Show ' + shut.length + ' closed (' + shutWords + ')') + '</button>';
    const os = orders();
    h += sec('Orders', os.filter(o => !['delivered', 'cancelled'].includes(o.status)).length || '');
    h += os.length ? list(os.map(o => { const n = (o.items || []).length; const ship = safe(() => slOrderShipDate(o), '') || o.deliveryDate;
      return row({ open: 'order', id: o.id, name: o.account || 'Unnamed account',
        sub: ['#' + (o.id || ''), n ? n + ' style' + (n === 1 ? '' : 's') : '', ship ? 'delivery ' + date(ship) : ''].filter(Boolean).join(' · '),
        next: nextLine(orderNext(o)),
        rtHtml: esc(money(o.total, o.currency)) + '<br>' + safe(() => slStatusChip('order', o.status), esc(o.status || '')), dots: 'order' });
    })) : quiet('No orders yet. When a shop says yes, open its quote and turn it into an order.');
    h += sec('Online shop') + list([onlineRow()]);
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
  function rowMenu(btn){ const items = rowItems(btn.dataset.dots, btn.dataset.id); if (items.length) VN.menu(btn, items); }
  function rowItems(kind, id){
    let items = [];
    if (kind === 'buyer') items = buyerItems(id);
    else if (kind === 'quote') items = [{ label: 'Open quote', run: () => slOpenQuoteDetail(id) }].concat(classicRowButtons('quote', id));
    else if (kind === 'order') items = [{ label: 'Open order', run: () => slOpenOrderDetail(id) }].concat(classicRowButtons('order', id))
      .concat(has('slOpenOrderModal') ? [{ label: 'Edit order', run: () => slOpenOrderModal(id) }] : [])
      .concat(has('vnBsTrack') ? [{ label: 'Add to a goal', run: () => window.vnBsTrack('order', id, '') }] : []);   // Build 853
    else if (kind.indexOf('growth:') === 0) {
      const p = kind.slice(7).split('|');   // the classic Press to Sales buttons' own handlers
      items = [{ label: 'Draft intro', run: () => growthDraft(p[0], p[1]) },
        { label: 'I sent it: log the touch', run: () => growthLogTouch(p[0], p[1]) },
        { label: 'Skip this pairing', danger: true, run: () => growthDismiss(p[0], p[1]) }];
    }
    return items;
  }

  function open(kind, id){
    if (kind === 'buyer' && has('slOpenBuyerDetail')) slOpenBuyerDetail(id);
    else if (kind === 'quote' && has('slOpenQuoteDetail')) slOpenQuoteDetail(id);
    else if (kind === 'order' && has('slOpenOrderDetail')) slOpenOrderDetail(id);
    else if (kind === 'online') openOnline();
    else if (kind === 'start') {
      // Get started (Build 776): the same handlers the bar and the tabs use.
      if (id === 'catalogue') { nav('linesheets'); VN.schedule(); }
      else if (id === 'quote' && buyerCount() && has('slOpenQuoteModal')) slOpenQuoteModal(null);
      else if (has('slOpenBuyerModal')) slOpenBuyerModal(null);
    }
  }
  /* Online orders live in Money (its "Online orders" page, Shopify). Sales
     opens that same page: go to Money, then click Money's own nav item for it.
     VN.__cmdOpen tells Money's home step which page to land on (money.js). */
  function openOnline(){
    if (!has('cpGoto')) return;
    VN.__cmdOpen = 'cmd-orders';
    cpGoto('cmd');
    setTimeout(() => {
      const n = document.querySelector('#cp-screen-cmd .ag-nav-item[onclick*="cmd-orders"]');
      if (n && !n.classList.contains('active')) n.click();
      VN.schedule();
    }, 320);
  }
  /* "New order": the classic Orders page's own "+ New Order" when it is on
     the page, else the exact handler it calls. */
  function newOrder(){
    const b = document.querySelector('#cp-screen-sl button[onclick^="slOpenOrderModal(null)"]');
    if (b) b.click(); else if (has('slOpenOrderModal')) slOpenOrderModal(null);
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
      if (g) { const k = g.dataset.go; if (k === 'closedq') { SHOW_CLOSED_Q = !SHOW_CLOSED_Q; const pp = g.closest('.vn-sl-pane') || p; pp.__html = ''; VN.schedule(); return; } if (k === 'desk') { if (has('slDeskOpen')) slDeskOpen(); } else if (k === 'due') toBuyers('', true); else nav(k === 'orders' ? 'quotes' : k); VN.schedule(); return; }
      const r = ev.target.closest('.vn-sl-row'); if (r) open(r.dataset.open, r.dataset.id);
    });
    p.addEventListener('keydown', ev => { if (ev.key !== 'Enter' && ev.key !== ' ') return; const r = ev.target.closest && ev.target.closest('.vn-sl-row'); if (r && ev.target === r) { ev.preventDefault(); open(r.dataset.open, r.dataset.id); } });
  }

  /* ── Remove-line only while a draft (order sheet) ─────────────────────
     Presentation only: on an order that is past draft the per-line Remove
     buttons fold behind one "Change lines" link in the same sheet, so the
     classic capability (Build 721) stays one tap away. */
  /* Build 1069: the order sheet's title reads "<buyer> order" with the
     number under it, so the id is kept on the title as data-oid. */
  const orderIdOf = (m) => { const t = $('.modal-title', m); return t && (t.dataset.oid || (/#(.+)$/.exec(t.textContent.trim()) || [])[1]); };
  function foldOrderSheet(){
    const m = document.getElementById('sl-ord-modal'); if (!m || m.__vnFold) return;
    m.__vnFold = true;
    const id = orderIdOf(m);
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
  /* ── Build 776: "Next step" at the top of the buyer, quote and order
     sheets. One line and one button; the button clicks the sheet's own
     control (or focuses its own box), only on a tap. Inserted once per
     render of the sheet (the classic sheet rebuilds its body, which drops it). */
  const SHEET_STAGE = { 'To Reach': 'To reach', 'Stockist': 'Stocks us', 'Dormant': 'Not now' };
  const clickIn = (m, sel) => { const b = $(sel, m); return b ? () => b.click() : null; };
  const focusIn = (m, sel) => () => { const el = $(sel, m); if (el) { try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch(e){} el.focus(); } };
  const closeThen = (m, fn) => () => { const c = $('.modal-close', m); if (c) c.click(); setTimeout(fn, 60); };
  function nextPanel(m, n, btn){
    const body = $('.modal-body', m); if (!body || !n || !n.text) return;
    const key = [n.text, n.full || '', n.date || '', n.late ? 1 : 0, btn ? btn.label : ''].join('|');
    let p = $(':scope > .vn-sl-next', body);
    if (p && p.dataset.key === key && p === body.firstElementChild) return;
    if (p) p.remove();
    p = document.createElement('div'); p.className = 'vn-sl-next'; p.dataset.key = key;
    p.innerHTML = '<div class="vn-sl-next-t"><span>Next step</span><b>' + esc(n.text)
      + (n.full ? ' <button type="button" class="vn-sl-why" aria-expanded="false" aria-label="The whole plan">ⓘ</button>' : '') + '</b>'
      + (n.full ? '<p class="vn-sl-whyt" hidden>' + esc(n.full) + '</p>' : '')
      + (n.date ? '<small' + (n.late ? ' class="vn-late"' : '') + '>' + esc((n.late ? 'Was due ' : 'By ') + date(n.date)) + '</small>' : '') + '</div>';
    const why = $('.vn-sl-why', p);
    if (why) why.addEventListener('click', () => { const t = $('.vn-sl-whyt', p); if (!t) return; t.hidden = !t.hidden; why.setAttribute('aria-expanded', String(!t.hidden)); });
    if (btn && btn.run) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'vn-sl-next-b'; b.textContent = btn.label;
      b.addEventListener('click', btn.run); p.appendChild(b);
    }
    body.insertBefore(p, body.firstChild);
  }
  function decorateBuyer(m){
    const h = $('button[onclick^="slLogTouchUI("]', m);
    const id = h && (/slLogTouchUI\('([^']+)'/.exec(h.getAttribute('onclick')) || [])[1];
    const b = id && ((window.STATE && STATE.slBuyers) || []).find(x => x && x.id === id);
    if (!b) return;
    $$('.ag-pill', m).forEach(el => { const w = SHEET_STAGE[(el.textContent || '').trim()]; if (w) setTxt(el, w); });
    const n = buyerNext(b);
    // Build 847: while a follow-up is due (or a touch is the move), the one
    // black button asks what happened, so the step and its button match.
    const stg = safe(() => slBuyerStage(b), '');
    const due = n.date && n.date <= today() && stg !== 'active';
    // Not now with a try-again date still ahead: nothing to do yet, so no button.
    if (stg === 'inactive' && n.date && !due) n.act = '';
    // A planned move that isn't a quote ("Follow up") gets the same button.
    const planned = String(b.nextAction || '').trim();
    /* Build 1065: when the step itself is to send a quote, the button makes
       the quote (buyer filled in), late or not; "Log what happened" stays as
       the plain link under it. A quote already drafted opens instead. */
    const quoteStep = planned ? (/\bquote\b/i.test(planned) && !/follow|chase|check|heard/i.test(planned)) : (n.act === 'quote' && stg !== 'active');
    if (quoteStep && stg !== 'inactive') n.act = n.quoteId ? 'openquote' : 'quote';
    else if (due || n.act === 'log' || (n.act === 'quote' && planned && !/quote/i.test(planned))) n.act = 'happened';
    const btn = n.act === 'happened' ? { label: 'Log what happened', run: () => happenedSheet(b.id, '') }
      : n.act === 'log' ? { label: 'Log a touch', run: focusIn(m, '#sl-acct-log') }
      : n.act === 'date' ? { label: 'Set a date', run: () => followSheet(m, b) }
      : n.act === 'quote' ? { label: 'New quote', run: clickIn(m, '.sheet-foot button[onclick*="slOpenQuoteModal"]') }
      : n.act === 'openquote' && n.quoteId && has('slOpenQuoteDetail') ? { label: 'Open the quote', run: closeThen(m, () => slOpenQuoteDetail(n.quoteId)) }
      : n.act === 'openorder' && n.orderId ? { label: 'Open the order', run: clickIn(m, '[onclick*="slOpenOrderDetail(\'' + n.orderId + '\')"]') || (has('slOpenOrderDetail') ? closeThen(m, () => slOpenOrderDetail(n.orderId)) : null) }
      : null;
    nextPanel(m, n, btn);
    // Build 816: one black button per sheet (the next step's). Log stays, plain.
    $$('button[onclick^="slLogTouchUI("]', m).forEach(x => x.classList.add('vn-sl-plain'));
    // Said once: the notes repeat the line under the name when they start with it.
    dedupeNotes(m);
    isoDates(m);
    buyer847(m, b, n);
  }
  /* ── Build 847: the buyer sheet as a follow-up workflow ─────────────────
     After a call, email or a no, one sheet asks what happened and what's
     next; the follow-up lives in the Next step card only; the stage is one
     line; Edit, New quote and Ask Enigma sit behind one "…". Every write
     goes through the classic functions (slBuyerStageSet, slLogTouch,
     slBuyerSetNext), and only when you press Save. */
  const isoPlus = (n) => { const d = new Date(today() + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const OUTCOMES = [
    { k: 'interested', label: 'Interested', stage: 'warm', plan: 'Send them a quote',
      when: [['In 3 days', 3], ['In a week', 7], ['In 2 weeks', 14]], def: 7, ask: 'When to follow up' },
    { k: 'noreply', label: 'No reply yet', stage: '', plan: 'Follow up',
      when: [['In a week', 7], ['In 2 weeks', 14], ['In a month', 30]], def: 7, ask: 'When to try them again' },
    { k: 'notnow', label: 'Not now', stage: 'inactive', plan: 'Try again',
      when: [['In 3 months', 91], ['In 6 months', 182], ['In a year', 365]], def: 91, ask: 'When to try again' },
    { k: 'ordered', label: 'Ordered', stage: 'active', plan: '', when: [], def: 0, ask: '' }
  ];
  const STAGE_RANK = { new: 0, approached: 1, warm: 2, quoted: 3, active: 4, inactive: 1 };
  function happenedSheet(id, text){
    const b = ((window.STATE && STATE.slBuyers) || []).find(x => x && x.id === id); if (!b) return;
    let pick = null, when = '';
    const el = document.createElement('div'); el.className = 'vn-sl-hap';
    el.innerHTML = '<textarea class="vn-sl-hap-t" rows="3" placeholder="What happened? A call, an email, a DM…"></textarea>'
      + '<div class="vn-sl-hap-h">How did it go?</div><div class="vn-sl-hap-o">'
      + OUTCOMES.map(o => '<button type="button" class="vn-chip" data-k="' + o.k + '">' + esc(o.label) + '</button>').join('') + '</div>'
      + '<div class="vn-sl-hap-w" hidden><div class="vn-sl-hap-h"></div><div class="vn-sl-hap-d"></div>'
      + '<input type="date" class="vn-sl-hap-date"></div><p class="vn-sl-hap-n"></p>';
    const ta = $('.vn-sl-hap-t', el); ta.value = text || '';
    const W = $('.vn-sl-hap-w', el), D = $('.vn-sl-hap-d', el), din = $('.vn-sl-hap-date', el), note = $('.vn-sl-hap-n', el);
    const paint = () => {
      $$('.vn-sl-hap-o .vn-chip', el).forEach(c => c.classList.toggle('on', !!pick && c.dataset.k === pick.k));
      if (!pick || !pick.when.length) { W.hidden = true; } else {
        W.hidden = false; $('.vn-sl-hap-h', W).textContent = pick.ask;
        D.innerHTML = pick.when.map(w => '<button type="button" class="vn-chip' + (isoPlus(w[1]) === when ? ' on' : '') + '" data-n="' + w[1] + '">' + esc(w[0]) + '</button>').join('');
        din.value = when;
      }
      const st = pick && pick.stage && pick.stage !== slBuyerStage(b) && !(pick.k === 'interested' && STAGE_RANK[slBuyerStage(b)] >= 2 && slBuyerStage(b) !== 'inactive') ? pick.stage : '';
      const sw = st ? safe(() => SL_STAGES[st], st) : '';
      note.textContent = !pick ? '' : (st ? 'Moves them to ' + (STAGE_WORD[sw] || sw) + '. ' : '')
        + (when ? 'Next: ' + (pick.plan || 'Follow up') + ' on ' + date(when) + '.' : pick.k === 'ordered' ? 'Next: write up their order.' : '');
      const a = $('.vn-sheet-act .vn-pri'); if (a) a.disabled = !pick;
    };
    el.addEventListener('click', ev => {
      const o = ev.target.closest('.vn-sl-hap-o .vn-chip');
      if (o) { pick = OUTCOMES.find(x => x.k === o.dataset.k); when = pick.def ? isoPlus(pick.def) : ''; paint(); return; }
      const w = ev.target.closest('.vn-sl-hap-d .vn-chip');
      if (w) { when = isoPlus(+w.dataset.n); paint(); }
    });
    din.addEventListener('change', () => { when = din.value || ''; paint(); });
    VN.sheet('What happened', el, { action: { label: 'Save', run: () => {
      if (!pick) return;
      const t = String(ta.value || '').replace(/\s+/g, ' ').trim() || pick.label;
      saveHappened(b.id, t, pick, when);
    } } });
    paint();
    setTimeout(() => { try { ta.focus(); } catch(e){} }, 60);
  }
  function saveHappened(id, text, o, when){
    const b = ((window.STATE && STATE.slBuyers) || []).find(x => x && x.id === id); if (!b) return;
    const prev = JSON.parse(JSON.stringify(b));
    const cur = safe(() => slBuyerStage(b), 'new');
    // Interested never moves a quoted or ordering shop back to Talking.
    let st = o.stage;
    if (o.k === 'interested' && STAGE_RANK[cur] >= 2 && cur !== 'inactive') st = '';
    if (st && st !== cur && has('slBuyerStageSet')) slBuyerStageSet(id, st);
    if (has('slLogTouch')) slLogTouch(id, { note: text });
    if (has('slBuyerSetNext')) slBuyerSetNext(id, when || '', when ? o.plan : '');
    VN.closeSheet();
    window.__vnBuyerUndo = { id, prev, at: Date.now(), text: 'Saved' + (when ? ': next ' + date(when) : '') };
    try { slOpenBuyerDetail(id); } catch(e){}
    try { if (has('slRefreshBuyers')) slRefreshBuyers(); } catch(e){}
  }
  function undoBuyer(){
    const u = window.__vnBuyerUndo; if (!u) return;
    const i = ((window.STATE && STATE.slBuyers) || []).findIndex(x => x && x.id === u.id); if (i < 0) return;
    const prev = Object.assign({}, u.prev, { updatedAt: new Date().toISOString() });
    STATE.slBuyers[i] = prev; window.__vnBuyerUndo = null;
    try { save(); } catch(e){}
    try { slOpenBuyerDetail(u.id); } catch(e){}
    try { if (has('slRefreshBuyers')) slRefreshBuyers(); } catch(e){}
  }
  function followSheet(m, b){
    const el = document.createElement('div'); el.className = 'vn-sl-hap';
    el.innerHTML = '<div class="vn-sl-hap-h">Date</div><input type="date" class="vn-sl-hap-date">'
      + '<div class="vn-sl-hap-h">The move</div><input type="text" class="vn-sl-hap-a" placeholder="e.g. send the FW27 line sheet">';
    $('.vn-sl-hap-date', el).value = b.nextDate || '';
    $('.vn-sl-hap-a', el).value = b.nextAction || '';
    const set = (d, a) => {
      const di = $('#sl-acct-next', m), ai = $('#sl-acct-nexta', m), go = $('button[onclick^="slSetBuyerNext("]', m);
      if (!di || !ai || !go) return;
      di.value = d; ai.value = a; VN.closeSheet(); go.click();
    };
    VN.sheet('Next follow-up', el, { action: { label: 'Save', run: () => set($('.vn-sl-hap-date', el).value || '', $('.vn-sl-hap-a', el).value || '') },
      more: b.nextDate || b.nextAction ? [{ label: 'Clear the follow-up', danger: true, run: () => set('', '') }] : null });
  }
  function buyer847(m, b, n){
    const body = $('.modal-body', m); if (!body) return;
    // The next step's date opens its own sheet; the classic follow-up block hides.
    const nx = $(':scope > .vn-sl-next', body);
    const sm = nx && $('.vn-sl-next-t small', nx);
    if (nx && !$('.vn-sl-next-d', nx)) {
      const d = document.createElement('button'); d.type = 'button'; d.className = 'vn-sl-next-d' + (sm && sm.classList.contains('vn-late') ? ' vn-late' : '');
      d.textContent = sm ? sm.textContent + ' ›' : 'Set a follow-up date ›';
      d.addEventListener('click', () => followSheet(m, b));
      if (sm) sm.replaceWith(d); else { const t = $('.vn-sl-next-t', nx); if (t) t.appendChild(d); }
    }
    const fu = $('#sl-acct-next', m), fuBox = fu && fu.closest('.sl-acct-nextrow');
    if (fuBox && fuBox.parentElement) fuBox.parentElement.classList.add('vn-sl-gone');
    // Said once: "Madrid, Spain · Spain" reads "Madrid, Spain".
    const c = String(b.country || '').trim(), loc = String(b.location || '').trim();
    const info = nx ? nx.nextElementSibling : body.firstElementChild;
    if (info && c && loc && norm(loc).endsWith(norm(c))) {
      const w = document.createTreeWalker(info, NodeFilter.SHOW_TEXT, null);
      while (w.nextNode()) { const t = w.currentNode; const v = t.nodeValue.replace(' · ' + c + ' · ', ' · ').replace(new RegExp(' · ' + c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$'), ''); if (v !== t.nodeValue) { t.nodeValue = v; break; } }
    }
    // The stage is one line; tap it for the six choices.
    const pills = $$('.ag-pill', m);
    const pillBox = pills[0] && pills[0].parentElement && pills[0].parentElement.parentElement;
    if (pillBox && !pillBox.classList.contains('vn-sl-gone')) {
      pillBox.classList.add('vn-sl-gone');
      const r = document.createElement('button'); r.type = 'button'; r.className = 'vn-row vn-sl-stage';
      r.innerHTML = '<span>Stage</span><b>' + esc(stageName(b)) + '</b><i aria-hidden="true">›</i>';
      r.addEventListener('click', () => {
        const list = document.createElement('div'); list.className = 'vn-sl-stages';
        pills.forEach(p => {
          const x = document.createElement('button'); x.type = 'button'; x.className = 'vn-row' + (p.classList.contains('ag-pill-active') ? ' on' : '');
          x.innerHTML = '<span>' + esc((p.textContent || '').trim()) + '</span>' + (p.classList.contains('ag-pill-active') ? '<i aria-hidden="true">✓</i>' : '');
          x.addEventListener('click', () => { VN.closeSheet(); if (!p.classList.contains('ag-pill-active')) p.click(); });
          list.appendChild(x);
        });
        VN.sheet('Stage', list);
      });
      pillBox.insertAdjacentElement('afterend', r);
    }
    // The log box asks the plain question, and Log opens the What happened sheet.
    const lg = $('#sl-acct-log', m), lb = $('button[onclick^="slLogTouchUI("]', m);
    if (lg) { lg.placeholder = 'What happened?'; lg.onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); happenedSheet(b.id, lg.value); } }; }
    if (lb) lb.onclick = (ev) => { ev.preventDefault(); happenedSheet(b.id, lg ? lg.value : ''); };
    /* Build 877: one way to log. "Log what happened" in Next step opens the
       sheet, so the box under it goes; the list below reads as History. */
    const lgRow = lg && lg.parentElement;
    if (lgRow && !lgRow.classList.contains('vn-sl-gone')) {
      lgRow.classList.add('vn-sl-gone');
      const lab = lgRow.previousElementSibling;
      if (lab && /^Touch log$/.test((lab.textContent || '').trim())) lab.textContent = 'History';
    }
    // Where Next step's button is something else (a quote, an order), one
    // plain link logs a touch; it opens the same What happened sheet.
    const black = $$('button', m).some(x => /^Log what happened$/.test((x.textContent || '').trim()) && !x.classList.contains('vn-sl-loglink'));
    let ll = $('.vn-sl-loglink', m);
    if (lgRow && !black && !ll) {
      ll = document.createElement('button'); ll.type = 'button'; ll.className = 'vn-sl-link vn-sl-loglink'; ll.textContent = 'Log what happened';
      ll.addEventListener('click', ev => { ev.preventDefault(); happenedSheet(b.id, ''); });
      lgRow.insertAdjacentElement('beforebegin', ll);
    } else if (ll && black) ll.hidden = true;
    // Edit, New quote and Ask Enigma behind one "…" in the head.
    const foot = $('.sheet-foot', m), head = $('.modal-head', m);
    if (foot) foot.classList.add('vn-sl-gone');
    if (foot && head && !$('.vn-sl-dots', head)) {
      const fb = $$('button', foot);
      const quoteIsNext = n && n.act === 'quote';
      const items = fb.filter(x => !(quoteIsNext && /slOpenQuoteModal/.test(x.getAttribute('onclick') || ''))).map(x => {
        const oc = x.getAttribute('onclick') || '';
        const lab = /slOpenBuyerModal/.test(oc) ? 'Edit' : /slOpenQuoteModal/.test(oc) ? 'New quote' : /slAskEniBuyer/.test(oc) ? 'Ask Enigma for the next move' : (x.textContent || '').replace(/^[^A-Za-z]+/, '').trim();
        return { label: lab, run: () => x.click() };
      });
      const d = document.createElement('button'); d.type = 'button'; d.className = 'vn-dots vn-sl-dots'; d.setAttribute('aria-label', 'More'); d.textContent = '…';
      d.addEventListener('click', ev => { ev.stopPropagation(); VN.menu(d, items); });
      const x = $('.modal-close', head); if (x) head.insertBefore(d, x); else head.appendChild(d);
    }
    // The log says stages in the same words as the rest of the sheet.
    const lgBox = lg && lg.parentElement && lg.parentElement.parentElement;
    if (lgBox) {
      const w = document.createTreeWalker(lgBox, NodeFilter.SHOW_TEXT, null);
      while (w.nextNode()) { const t = w.currentNode; if (!/^\s*Stage:/.test(t.nodeValue)) continue;
        const v = t.nodeValue.replace(/\bDormant\b/g, 'Not now').replace(/\bStockists?\b/g, 'Stocks us').replace(/\bTo Reach\b/g, 'To reach');
        if (v !== t.nodeValue) t.nodeValue = v; }
    }
    // A save just made on this buyer can be undone from the top of the sheet.
    const u = window.__vnBuyerUndo;
    if (u && u.id === b.id && Date.now() - u.at < 120000 && !$('.vn-sl-undo', body)) {
      const bar = document.createElement('div'); bar.className = 'vn-sl-undo';
      bar.innerHTML = '<span>' + esc(u.text) + '</span><button type="button">Undo</button>';
      $('button', bar).addEventListener('click', undoBuyer);
      body.insertBefore(bar, body.firstChild);
    }
  }
  function dedupeNotes(m){
    const body = $('.modal-body', m); if (!body) return;
    const lbl = $$('div', body).find(d => !d.children.length && /^notes$/i.test((d.textContent || '').trim()));
    const notes = lbl && lbl.nextElementSibling; if (!notes) return;
    const nt = String(notes.textContent || '').replace(/\s+/g, ' ').trim(); if (nt.length < 20) return;
    // The line under the name (the fit) is often the first part of the notes.
    $$('div, span', body).forEach(d => {
      if (d === notes || d.contains(notes) || notes.contains(d) || d.children.length) return;
      const t = String(d.textContent || '').replace(/\s+/g, ' ').trim();
      if (t.length < 20 || nt.indexOf(t) !== 0) return;
      d.classList.add('vn-sl-dup');
      const br = d.previousElementSibling; if (br && br.tagName === 'BR' && br.nextSibling === d) br.classList.add('vn-sl-dup');
    });
  }
  function decorateQuote(m){
    const e = $('.sheet-foot button[onclick*="slOpenQuoteModal("]', m);
    const id = e && (/slOpenQuoteModal\('([^']+)'/.exec(e.getAttribute('onclick')) || [])[1];
    const q = id && quotes().find(x => x.id === id);
    if (!q) return;
    const o = $('.sheet-foot button[onclick*="slCreateOrderFromQuote"]', m); if (o) setTxt(o, 'Turn into an order');
    const n = quoteNext(q);
    const btn = n.act === 'reopen' ? { label: 'Reopen', run: clickIn(m, 'button[onclick*="slQuoteReopen"]') }
      : n.act === 'openorder' && has('slOpenOrderDetail') ? { label: 'Open the order', run: closeThen(m, () => slOpenOrderDetail(q.orderId)) }
      : n.act === 'edit' ? { label: 'Edit quote', run: clickIn(m, 'button[onclick*="slOpenQuoteModal"]') }
      : n.act === 'order' ? { label: 'Turn into an order', run: clickIn(m, 'button[onclick*="slCreateOrderFromQuote"]') }
      : n.act === 'confirm' ? { label: 'Make the buyer’s copy', run: clickIn(m, 'button[onclick*="slConfirmDoc"]') }
      : null;
    nextPanel(m, n, btn);
    // Build 816: the next step is the one black button; the foot's own filled
    // buttons go plain unless they are that same step.
    $$('.sheet-foot button.btn-primary, .sheet-foot button.ag-btn-primary, .sheet-foot .btn-gold', m).forEach(x => x.classList.add('vn-sl-plain'));
    isoDates(m);
  }
  // Build 816: "2026-12-01" reads "Dec 1, 2026" in the sheets' own text.
  function isoDates(m){
    const body = $('.modal-body', m); if (!body) return;
    const w = document.createTreeWalker(body, NodeFilter.SHOW_TEXT, null);
    const hits = [];
    while (w.nextNode()) { const n = w.currentNode; if (/\b20\d\d-\d\d-\d\d\b/.test(n.nodeValue) && !(n.parentElement && n.parentElement.closest('input,textarea,select,.vn-sl-next'))) hits.push(n); }
    hits.forEach(n => { const v = n.nodeValue.replace(/\b(20\d\d-\d\d-\d\d)\b/g, (x) => date(x)); if (v !== n.nodeValue) n.nodeValue = v; });
  }
  function decorateOrder(m){
    const t = $('.modal-title', m); const id = orderIdOf(m);
    const o = id && ((window.STATE && STATE.slOrders) || []).find(x => x && x.id === id);
    if (!o) return;
    if (t && !t.dataset.oid) {
      t.dataset.oid = id;
      const who = String(o.account || '').trim();
      t.innerHTML = esc(who ? who + ' order' : 'Order') + '<small class="vn-sl-tcode">#' + esc(id) + '</small>';
    }
    const n = orderNext(o);
    let btn = null;
    if (n.act) {
      // The classic sheet marks its own next move as the filled button.
      const pri = $$('.modal-body button.btn-primary', m).find(b => !b.closest('.vn-sl-next'));
      const chk = $('button[onclick^="slOrderPayCheck"]', m);
      const edit = $('button[onclick*="slOpenOrderModal"]', m);
      if (pri) btn = { label: /slConfirmDoc/.test(pri.getAttribute('onclick') || '') ? 'Make the buyer’s copy' : 'Bill it', run: () => pri.click() };
      else if (/^Ship it/.test(n.text) && edit) btn = { label: 'Edit order', run: () => edit.click() };
      else if (chk) btn = { label: 'Check payment', run: () => chk.click() };
    }
    nextPanel(m, n, btn);
    // Build 816: "From quote …" said once, and no record codes in it.
    const head = $$('.modal-body > div', m).find(d => !d.classList.contains('vn-sl-next'));
    if (head && !head.__vn816) {
      head.__vn816 = true;
      const tn = [...head.childNodes].filter(x => x.nodeType === 3 && /From quote\b/.test(x.nodeValue));
      if (tn.length > 1) { const a = tn[0], br = a.previousSibling; a.remove(); if (br && br.nodeName === 'BR') br.remove(); }
      [...head.childNodes].forEach(x => { if (x.nodeType === 3 && /From quote\s+\S+/.test(x.nodeValue)) x.nodeValue = x.nodeValue.replace(/From quote\s+(QT\S+|\[redacted\])/, 'From its quote'); });
    }
    isoDates(m);
    trailPanel(m, o);
  }
  /* Build 833: an order shows the runs making its styles (each opens its run
     page), the fabric those runs have on order, and what the buyer has paid.
     Read-only, drawn from the same records the other modules use. */
  // Builds 995 and 999: fallback only; the same words as rsStateWord.
  const RUN_WORD = { draft: 'Getting ready', placed: 'Confirmed', confirmed: 'Confirmed', production: 'In production', shipped: 'Shipped', partial: 'Partially received', received: 'Received' };
  function runsFor(styleId){
    return ((window.STATE && STATE.pos) || []).filter(p => p && p.kind === 'restock' && p.status !== 'cancelled'
      && (p.styleId === styleId || (p.items || []).some(i => i && i.styleId === styleId)));
  }
  function fabricFor(run){
    const pos = (window.STATE && STATE.pos) || [];
    const ids = new Set(run.fabricPoIds || []);
    return pos.filter(p => p && p.type === 'fabric' && p.status !== 'cancelled' && (ids.has(p.id) || p.runId === run.id));
  }
  /* Build 995: confirm an order's runs together. The tester: Devastator's
     SS27 order made 11 runs, each opened and confirmed one at a time. One
     button under Making it lists what it will confirm and what it skips
     (and why), then confirms each with the run page's own Confirm the run
     writes (rsConfirmRuns). Nothing is sent, and Money doesn't change. */
  function draftRuns(o){
    const seen = {}, out = [];
    (o.items || []).forEach(it => {
      if (!it || !it.styleId || seen[it.styleId]) return; seen[it.styleId] = 1;
      const nm = String(it.name || '').replace(/^\S+-\S+-\S+\s+/, '') || it.name || 'Style';
      runsFor(it.styleId).forEach(r => { if (r.status === 'draft' && safe(() => rsStyle(r), null)) out.push({ r, nm: nm + (r.colour ? ' · ' + r.colour : '') }); });
    });
    return out;
  }
  // Build 1056: a run opened from an order closes back to that order (runpage.js).
  function openRun(id, oid){
    if (!has('rsOpen')) return;
    VN.closeSheet(); try { closeModal('sl-ord-modal'); } catch(e){}
    window.__vnRunBack = oid ? { run: id, order: oid } : null;
    if (has('cpGoto')) cpGoto('plm'); setTimeout(() => window.rsOpen(id), 250);
  }
  function confirmAll(oid){
    const o = ((window.STATE && STATE.slOrders) || []).find(x => x && x.id === oid);
    if (!o || !has('rsConfirmRuns') || !has('rsConfirmCheck')) return;
    const ready = [], skip = [];
    // Build 1002: a run whose calendar lands after its delivery is listed on
    // its own and left out of the main button, with the day it really lands.
    const miss = [];
    draftRuns(o).forEach(x => { const g = safe(() => rsConfirmCheck(x.r.id), null); if (g === null) return; if (g) { skip.push(Object.assign({ why: g.why }, x)); return; }
      const ck = has('rsDeliveryCheck') ? safe(() => rsDeliveryCheck(x.r), null) : null;
      if (ck && ck.tone === 'bad') miss.push(Object.assign({ ck }, x)); else ready.push(x); });
    const due = o.deliveryDate || o.shipStart || '';
    const row = (x, sub, warn) => '<button type="button" class="vn-row vn-tr-row" data-run="' + esc(x.r.id) + '"><span class="vn-tr-sn"><b>' + esc(x.nm) + '</b><small' + (warn ? ' class="vn-tr-warn"' : '') + '>' + esc(sub) + '</small></span><i aria-hidden="true">›</i></button>';
    const late = (x) => !!(due && x.r.inStockBy && x.r.inStockBy > due);
    const t = new Date(), today = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
    const past = (x) => !!(x.r.inStockBy && x.r.inStockBy < today);
    const n = ready.length, runs = (k) => k + (k === 1 ? ' run' : ' runs');
    const html = '<p class="vn-tr-cf">' + (n ? 'Each moves from Getting ready to Confirmed, as if you confirmed it on its page. Nothing is sent to the factory, and Money doesn’t change.' : miss.length ? 'Their calendars land after this order’s delivery. Confirm them only if the delivery can move.' : 'Each of these needs one thing first. Open a run to add it.') + '</p>'
      + (n ? '<div class="vn-tr-h">' + esc('Confirms ' + runs(n)) + '</div><div class="vn-list">' + ready.map(x => row(x, (x.r.inStockBy ? 'In stock by ' + date(x.r.inStockBy) : 'Ready') + (past(x) ? ', a date already past' : late(x) ? ', after the ' + date(due) + ' delivery' : ''), late(x) || past(x))).join('') + '</div>' : '')
      + (miss.length ? '<div class="vn-tr-h">' + esc(runs(miss.length) + ' won’t make the delivery') + '</div><div class="vn-list">' + miss.map(x => row(x, (x.ck.lands ? 'Lands ' + date(x.ck.lands) + '. ' : '') + (x.ck.short || 'Late') + '. Open it to plan from today or move the date.', true)).join('') + '</div>' : '')
      + (skip.length ? '<div class="vn-tr-h">' + esc('Skips ' + runs(skip.length)) + '</div><div class="vn-list">' + skip.map(x => row(x, x.why, true)).join('') + '</div>' : '');
    const go = (list) => () => {
      const res = safe(() => rsConfirmRuns(list.map(x => x.r.id)), { done: [], skipped: [] });
      VN.closeSheet();
      const k = res.done.length, left = skip.length + res.skipped.length;
      if (has('showToast')) showToast(k ? 'Confirmed ' + runs(k) + (left ? '. ' + left + ' still ' + (left === 1 ? 'needs' : 'need') + ' something first' : '') : 'Nothing was confirmed', k ? 'success' : undefined);
      const mm = document.getElementById('sl-ord-modal'); if (mm) trailPanel(mm, o);
    };
    const opts = n ? { action: { label: 'Confirm ' + n, run: go(ready) } } : miss.length ? { action: { label: 'Confirm anyway', run: go(miss) } } : {};
    if (n && miss.length) opts.more = [{ label: 'Confirm the late ' + runs(miss.length) + ' too', run: go(ready.concat(miss)) }];
    const b = VN.sheet(n ? 'Confirm ' + runs(n) + '?' : miss.length ? 'These runs won’t make the delivery' : 'No runs ready to confirm', html, opts);
    if (b) b.addEventListener('click', ev => { const r = ev.target.closest('[data-run]'); if (r) openRun(r.dataset.run, o.id); });
  }
  function trailPanel(m, o){
    const body = $('.modal-body', m); if (!body) return;
    const seen = {}, rows = [];
    (o.items || []).forEach(it => {
      if (!it || !it.styleId || seen[it.styleId]) return; seen[it.styleId] = 1;
      const nm = String(it.name || '').replace(/^\S+-\S+-\S+\s+/, '') || it.name || 'Style';
      const runs = runsFor(it.styleId);
      if (!runs.length) { rows.push('<button type="button" class="vn-row vn-tr-row" data-plan="1"><span class="vn-tr-sn"><b>' + esc(nm) + '</b><small class="vn-tr-warn">No run yet</small></span><i aria-hidden="true">›</i></button>'); return; }
      runs.forEach(r => {
        const fab = fabricFor(r); const notPlaced = fab.filter(f => f.status === 'draft').length;
        // Build 999: the run's state in the run page's words ("Getting ready", not "Draft, not placed").
        const bits = [safe(() => window.rsStateWord ? window.rsStateWord(r) : '', '') || RUN_WORD[r.status] || 'Open'];
        if (r.inStockBy) bits.push('in stock by ' + date(r.inStockBy)); else if (r.exFactory) bits.push('leaves the factory ' + date(r.exFactory));
        const fl = fab.length ? 'Fabric: ' + fab.length + (fab.length === 1 ? ' order' : ' orders') + (notPlaced ? ', ' + notPlaced + ' not placed' : '') : '';
        // A run whose product left the line can't open its page: say so.
        const gone = !safe(() => rsStyle(r), null);
        if (gone) bits.push('its product is no longer in the line');
        rows.push('<button type="button" class="vn-row vn-tr-row"' + (gone ? (VN.runGone ? ' data-gone="' + esc(r.id) + '"' : ' disabled') : ' data-run="' + esc(r.id) + '"') + '><span class="vn-tr-sn"><b>' + esc(nm + (r.colour ? ' · ' + r.colour : '')) + '</b><small>' + esc(bits.join(' · ')) + '</small>'
          + (fl ? '<small>' + esc(fl) + '</small>' : '') + '</span><i aria-hidden="true">›</i></button>');
      });
    });
    const total = Number(o.total) || 0, paid = safe(() => slOrderPaidTotal(o), 0) || 0;
    // Build 880: said once ("€1,126 of €3,752 paid, €2,626 to come"), under "Payment".
    const payTxt = total ? (paid >= total ? 'All ' + money(total, o.currency) + ' paid' : money(paid, o.currency) + ' of ' + money(total, o.currency) + ' paid, ' + money(total - paid, o.currency) + ' to come') : '';
    // More than three: the first three, then "Show all".
    const more = rows.length > 3 ? '<button type="button" class="vn-row vn-tr-row vn-tr-more" data-more="1"><span class="vn-tr-sn"><b>Show all ' + rows.length + '</b></span></button>' : '';
    // Build 936 (first built as 934): a piece on the wrong product moves to the right one.
    const fix = VN.production && VN.production.lines && (o.items || []).length ? '<button type="button" class="vn-row vn-tr-row vn-tr-fix" data-lines="1"><span class="vn-tr-sn"><b>Change a piece’s product</b><small>When a line is on the wrong product</small></span><i aria-hidden="true">›</i></button>' : '';
    // Build 995: "Confirm all runs" beside the heading, when two or more are getting ready.
    const nDraft = has('rsConfirmRuns') ? draftRuns(o).length : 0;
    const html = '<div class="vn-tr-h' + (nDraft > 1 ? ' vn-tr-hb"><span>Making it</span><button type="button" class="vn-tr-cfb" data-confirm="1">Confirm all runs</button></div>' : '">Making it</div>') + '<div class="vn-list">' + rows.map((r, i) => i >= 3 ? r.replace('class="vn-row vn-tr-row"', 'class="vn-row vn-tr-row vn-tr-x"') : r).join('') + more + fix + '</div>'
      + (payTxt ? '<div class="vn-tr-h">Payment</div><div class="vn-tr-pay">' + esc(payTxt) + '</div>' : '');
    let p = $(':scope > .vn-tr', body);
    if (!p) {
      p = document.createElement('div'); p.className = 'vn-tr';
      p.addEventListener('click', ev => {
        if (ev.target.closest('.vn-tr-cfb')) { confirmAll(p.__oid); return; }
        const b = ev.target.closest('.vn-tr-row'); if (!b) return;
        if (b.dataset.more) { p.classList.add('vn-tr-all'); return; }
        if (b.dataset.lines && VN.production && VN.production.lines) { VN.production.lines(p.__oid); return; }
        // Build 880: a run whose product is no longer on file opens its own small sheet (Sourcing's).
        if (b.dataset.gone && VN.runGone) { const id = b.dataset.gone; try { closeModal('sl-ord-modal'); } catch(e){} VN.runGone(id); return; }
        // The run page lives in Product's screen: go there, then open it.
        if (b.dataset.run && has('rsOpen')) { openRun(b.dataset.run, p.__oid); return; }
        if (b.dataset.plan && has('cpGoto')) { try { closeModal('sl-ord-modal'); } catch(e){} cpGoto('plm'); setTimeout(() => { try { goTo('production'); } catch(e){} }, 300); }
      });
      const nx = $(':scope > .vn-sl-next', body);
      if (nx) nx.insertAdjacentElement('afterend', p); else body.insertBefore(p, body.firstChild);
    }
    p.__oid = o.id;
    if (p.__html !== html) { p.__html = html; p.innerHTML = rows.length || payTxt ? html : ''; }
  }

  /* ── Build 832: the New quote form ─────────────────────────────────────
     The classic form stays the one that saves (slSaveQuote reads the same
     fields). Under the new design it gains:
     - Pick styles: a searchable list of the catalogue, this season first;
       tick several and each becomes a line, priced and sized as when its
       name is typed (the classic slQuoteStylePick does the work).
     - A "How many" box on each line that spreads a total over its sizes by
       the style's size curve (evenly where it has none).
     - Choosing a buyer fills what is still empty from their last quote:
       currency (or their country's), payment terms, and this season's
       delivery and cancel dates. A line says what was filled.
     Presentation only: nothing is written until Save, as before. */
  const EUR = /^(austria|belgium|croatia|cyprus|estonia|finland|france|germany|greece|ireland|italy|latvia|lithuania|luxembourg|malta|netherlands|portugal|slovakia|slovenia|spain)$/i;
  const countryCur = (c) => { c = String(c || '').trim(); if (!c) return '';
    if (EUR.test(c)) return 'EUR'; if (/^(uk|united kingdom|england|scotland|wales|great britain)$/i.test(c)) return 'GBP';
    if (/^japan$/i.test(c)) return 'JPY'; if (/^canada$/i.test(c)) return 'CAD'; if (/^australia$/i.test(c)) return 'AUD';
    if (/^(us|usa|united states)$/i.test(c)) return 'USD'; return ''; };
  const catalog = () => safe(() => (VeniaOS.get('core.catalog') || []).filter(s => s && s.status !== 'archived'), []);
  const qfNew = (m) => /new quote/i.test(($('.modal-title', m) || {}).textContent || '');
  function qfFill(m){
    const sel = $('#sl-q-buyer', m); if (!sel || !qfNew(m)) return;
    const name = sel.value; const note = $('.vn-qf-filled', m);
    if (!name) { if (note) note.remove(); return; }
    const b = ((window.STATE && STATE.slBuyers) || []).find(x => x && x.name === name) || {};
    const season = (($('#sl-q-season', m) || {}).value || '').trim();
    const mine = quotes().filter(q => q.buyerName === name).sort((a, z) => String(z.createdAt || '').localeCompare(String(a.createdAt || '')));
    const last = mine[0] || null;
    const filled = [];
    // Currency: only while no line is priced (changing it then would ask to
    // convert) and only to a currency with a season rate (no rate prompt).
    const curEl = $('#sl-q-currency', m);
    const priced = $$('#sl-q-items .sl-qi-ws', m).some(i => parseFloat(i.value) > 0);
    const want = (last && last.currency) || countryCur(b.country);
    if (curEl && want && curEl.value !== want && !priced && !curEl.dataset.vnTouched && (want === 'USD' || safe(() => fxRate(want) > 0, false))) {
      curEl.value = want; try { slQuoteCurrencyChanged(curEl); } catch(e){} filled.push('currency');
    }
    const terms = $('#sl-q-terms', m);
    if (terms && !terms.value && last && last.terms && [...terms.options].some(o => o.value === last.terms)) { terms.value = last.terms; filled.push('terms'); }
    // Dates: this buyer's last quote for the same season, else any quote for it.
    const sameSea = (q) => q && String(q.season || '').trim() === season && (q.shipStart || q.cancelDate);
    const dq = mine.find(sameSea) || quotes().filter(sameSea).sort((a, z) => String(z.createdAt || '').localeCompare(String(a.createdAt || '')))[0];
    const ss = $('#sl-q-ship-start', m), cd = $('#sl-q-cancel', m);
    if (dq) {
      let d = false;
      if (ss && !ss.value && dq.shipStart) { ss.value = dq.shipStart; d = true; }
      // A cancel date before delivery starts is a slip on the old quote: not copied.
      const okCancel = dq.cancelDate && !(dq.shipStart && dq.cancelDate < dq.shipStart);
      let c = false;
      if (cd && !cd.value && okCancel) { cd.value = dq.cancelDate; c = true; }
      if (d || c) filled.push(season + (d && c ? ' dates' : d ? ' delivery date' : ' cancel date'));
    }
    if (!filled.length) return;
    const from = last ? 'your last quote to ' + name : (filled[0] === 'currency' ? name + '’s country' : 'your other ' + season + ' quotes');
    const txt = 'Filled from ' + from + ': ' + filled.join(', ') + '. Change anything you need.';
    let n = note;
    if (!n) { n = document.createElement('div'); n.className = 'vn-qf-filled'; sel.insertAdjacentElement('afterend', n); }
    n.textContent = txt;
  }
  function qfPick(m){
    const season = (($('#sl-q-season', m) || {}).value || '').trim();
    const all = catalog();
    const picked = new Set();
    let showAll = !season || !all.some(s => String(s.season || '').trim() === season), q = '';
    const list = () => all.filter(s => (showAll || String(s.season || '').trim() === season)
      && (!q || (String(s.name || '') + ' ' + String(s.styleId || '')).toLowerCase().indexOf(q) >= 0));
    const body = document.createElement('div'); body.className = 'vn-qf-pick';
    const paint = () => {
      const rows = list();
      body.innerHTML = '<input type="search" class="vn-qf-q" placeholder="Search by name or number" value="' + esc(q) + '">'
        + (season ? '<label class="vn-qf-all"><input type="checkbox"' + (showAll ? ' checked' : '') + '> Show every season, not just ' + esc(season) + '</label>' : '')
        + '<div class="vn-list">' + (rows.length ? rows.map(s => '<label class="vn-row vn-qf-row"><input type="checkbox" data-id="' + esc(s.id) + '"' + (picked.has(s.id) ? ' checked' : '') + '><span class="vn-qf-sn"><b>' + esc(s.name || s.styleId || 'Style') + '</b><small>' + esc(s.source === 'list' && VN.sell ? [s.styleId, VN.sell.tell(s)].filter(Boolean).join(' · ') : [s.styleId, s.season, s.fabric].filter(Boolean).join(' · ')) + '</small></span><span class="vn-rt">' + ((s.source === 'list' ? safe(() => slCatPrice(s), s.wholesale) : s.wholesale) ? '$' + esc(s.source === 'list' ? safe(() => slCatPrice(s), s.wholesale) : s.wholesale) : '') + '</span></label>').join('') : '<div class="vn-qf-none">' + (sellMode() ? 'No product matches that.' : 'No style matches that.') + '</div>') + '</div>';
      const box = $('.vn-qf-q', body);
      box.addEventListener('input', () => { q = box.value.trim().toLowerCase(); const at = box.selectionStart; paint(); const nb = $('.vn-qf-q', body); nb.focus(); try { nb.setSelectionRange(at, at); } catch(e){} });
      const al = $('.vn-qf-all input', body); if (al) al.addEventListener('change', () => { showAll = al.checked; paint(); });
      $$('.vn-qf-row input', body).forEach(c => c.addEventListener('change', () => { if (c.checked) picked.add(c.dataset.id); else picked.delete(c.dataset.id); act(); }));
    };
    // Build 1095: "products" where the catalogue is the plain list (sell.js).
    const noun = sellMode() ? ['product', 'products'] : ['style', 'styles'];
    const act = () => { const b = $('.vn-sheet-wrap .vn-sheet-act .vn-pri'); if (b) b.textContent = picked.size ? 'Add ' + picked.size + ' ' + noun[picked.size === 1 ? 0 : 1] : 'Add'; };
    paint();
    VN.sheet('Pick ' + noun[1], body, { action: { label: 'Add', run: () => {
      const ids = [...picked]; if (!ids.length) return;
      ids.forEach(id => {
        const st = all.find(s => s.id === id); if (!st) return;
        let row = $$('#sl-q-items .sl-q-item', m).find(r => !r.dataset.styleid && !r.classList.contains('sl-q-goods') && !(($('.sl-qi-style', r) || {}).value || '').trim());
        if (!row) { try { slQuoteAddItem(); } catch(e){ return; } row = $$('#sl-q-items .sl-q-item', m).pop(); }
        const inp = row && $('.sl-qi-style', row); if (!inp) return;
        inp.value = safe(() => slStyleLabel(st), st.name || '');
        try { slQuoteStylePick(inp); } catch(e){}
      });
      try { VN.closeSheet(); } catch(e){}
      qfRows(m);
    } } });
  }
  // The "How many" box on each style line.
  function qfRows(m){
    $$('#sl-q-items .sl-q-item:not(.sl-q-goods)', m).forEach(r => {
      const wrap = $('.sl-qi-sizes-wrap', r); if (!wrap) return;
      let f = $(':scope > .vn-qf-fill', wrap);
      const st = catalog().find(s => s.id === r.dataset.styleid);
      if (!f) {
        f = document.createElement('label'); f.className = 'vn-qf-fill';
        f.innerHTML = '<span>How many</span><input type="number" min="0" inputmode="numeric" placeholder="Total">';
        wrap.insertBefore(f, wrap.firstChild);
        const inp = $('input', f);
        inp.addEventListener('change', () => {
          const n = parseInt(inp.value, 10) || 0; if (!n) return;
          const s2 = catalog().find(s => s.id === r.dataset.styleid);
          const cells = $$('.sl-qi-sz', r); const list = cells.map(c => c.dataset.size);
          const mix = {}; Object.entries((s2 && s2.sizeCurve) || {}).forEach(([k, v]) => { const x = parseFloat(v); if (list.indexOf(k) >= 0 && x > 0) mix[k] = x; });
          const out = safe(() => ppSpreadByMix(mix, list, n), null); if (!out) return;
          cells.forEach(c => { c.value = out[c.dataset.size] || ''; });
          try { slQuoteRecalc(); } catch(e){}
        });
      }
      // Build 1095: a list product with no options has one count box (Each),
      // so a total to spread over it would ask the same thing twice.
      const single = !!(st && st.source === 'list' && $$('.sl-qi-sz', r).length < 2) || (!st && sellMode() && $$('.sl-qi-sz', r).length < 2);
      if (f.hidden !== single) f.hidden = single;
      const curve = st && st.sizeCurve && Object.keys(st.sizeCurve).length;
      const t = curve ? 'Spread over the sizes by this style’s size curve' : 'Spread evenly over the sizes';
      if (f.title !== t) f.title = t;
    });
  }
  const QF_WORDS = [[/^Buyer Account$/, 'Buyer'], [/^Line items/, 'Styles'], [/^Payment terms$/, 'Payment terms'], [/^Ship \/ delivery window — start$/, 'Delivery starts'],
    [/^Cancel date \(X-factory\)$/, 'Cancel date'], [/^Discount %$/, 'Discount %']];
  function decorateQuoteForm(m){
    if (!$('#sl-q-items', m)) return;
    m.classList.add('vn-qf');
    const t = $('.modal-title', m); if (t) { const w = t.textContent.replace(/ Quote$/, ' quote'); if (w !== t.textContent) t.textContent = w; }
    const sm = sellMode();
    $$('.modal-body div', m).forEach(d => { if (d.children.length) return; const s = d.textContent.trim(); QF_WORDS.forEach(([re, w]) => { if (w === 'Styles' && sm) w = 'Products'; if ((re.test(s) || (sm && w === 'Products' && s === 'Styles')) && s !== w) d.textContent = w; }); });
    if (sm) $$('.sl-qi-color-f > span', m).forEach(s => { if (s.textContent === 'Colorway') s.textContent = 'Colour'; });
    if (sm) $$('.sl-qi-color', m).forEach(i => { if (i.placeholder === 'Colorway') i.placeholder = 'Optional'; });
    // Build 1095: where the catalogue is the plain list, a line's price is just its price.
    const wsWord = sellMode() ? 'Price' : 'Wholesale';
    $$('.sl-qi-ws-f > span', m).forEach(s => { if (s.textContent !== wsWord) s.textContent = wsWord; });
    $$('.sl-qi-sizes-lbl', m).forEach(s => { if (/size run/i.test(s.textContent)) s.textContent = 'Sizes'; });
    // Pick styles, beside the classic "+ Add style" (which stays for typing one).
    const add = $$('button', m).find(b => /^\+ Add style$/.test(b.textContent.trim()));
    if (add && !$('.vn-qf-pickb', m)) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'ag-btn ag-btn-sm vn-qf-pickb'; b.textContent = sm ? 'Pick products' : 'Pick styles';
      b.addEventListener('click', () => qfPick(m));
      add.insertAdjacentElement('beforebegin', b);
      add.textContent = 'Type one';
    }
    const sel = $('#sl-q-buyer', m);
    if (sel && !sel.__vnq) { sel.__vnq = true; sel.addEventListener('change', () => qfFill(m)); }
    const cur = $('#sl-q-currency', m);
    if (cur && !cur.__vnq) { cur.__vnq = true; cur.addEventListener('change', () => { cur.dataset.vnTouched = '1'; }); }
    if (sel && sel.value && !m.__vnqFilledFor) { m.__vnqFilledFor = sel.value; setTimeout(() => qfFill(m), 0); }
    qfRows(m);
  }
  function watchQuoteForm(){
    const m = document.getElementById('sl-quote-modal');
    if (!m || m.__vnqObs) return;
    m.__vnqObs = true;
    let t = 0;
    new MutationObserver(list => {
      if (!H.classList.contains('vn-on')) return;
      if (list.some(r => r.target === m)) m.__vnqFilledFor = '';   // a new open re-renders the whole form
      if (!t) t = setTimeout(() => { t = 0; try { decorateQuoteForm(m); } catch(e){} }, 30);
    }).observe(m, { childList: true, subtree: true });
    decorateQuoteForm(m);
  }
  const SHEETS = { 'sl-ord-modal': (m) => { foldOrderSheet(); decorateOrder(m); }, 'sl-quote-detail': decorateQuote, 'sl-acct-modal': decorateBuyer, 'sl-quote-modal': () => watchQuoteForm() };
  function decorate(m){
    if (!H.classList.contains('vn-on') || !m || !SHEETS[m.id]) return;
    try { SHEETS[m.id](m); } catch(e){}
    // The buyer sheet is one element whose body is rebuilt on every open.
    if (m.id === 'sl-acct-modal' && !m.__vnObs) { m.__vnObs = true; new MutationObserver(() => decorate(m)).observe(m, { childList: true }); }
  }
  /* Build 829: this file can run before the page's <body> exists (the
     loader in the app's <head> starts it, and a fast, cached copy can arrive
     first). Watching document.body then threw, the file stopped before
     VN.module('sl'), and Sales kept the classic header and tabs. Wait for
     the body. */
  const watchSheets = () => new MutationObserver(list => {
    if (!H.classList.contains('vn-on')) return;
    for (const r of list) for (const n of r.addedNodes) if (n.id && SHEETS[n.id]) decorate(n);
  }).observe(document.body, { childList: true });
  if (document.body) watchSheets(); else document.addEventListener('DOMContentLoaded', watchSheets);

  /* ── the pane that stands in for the classic content ─────────────────── */
  function pane(sc){
    let p = $(':scope .ag-work > .vn-sl-pane', sc);
    if (!p) { const w = $('.ag-work', sc); if (!w) return null; p = document.createElement('div'); p.className = 'vn-sl-pane'; w.appendChild(p); wire(p); }
    return p;
  }
  /* ── plain words on the classic Sales pages the next design shows ──────
     Text only, under html.vn-on, only when it differs (so no repaint loop);
     the classic design never runs this file. */
  const setTxt = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };
  /* Build 772: which folded Buyers groups are open (view state, not stored). */
  const SL_OPEN = Object.create(null);
  const HEAD_WORD = { 'Reaching out': 'To reach', 'In conversation': 'Talking', 'Doing business': 'Stocks us', 'Dormant': 'Not now' };
  /* Build 776: an empty Buyers page says one plain line (zero tiles and
     empty folded groups said nothing). Inserted once, removed when a shop exists. */
  function emptyNote(c, on, text){
    let n = $(':scope > .vn-sl-empty', c);
    if (!on) { if (n) n.remove(); return; }
    if (!n) { n = document.createElement('div'); n.className = 'vn-sl-empty'; c.insertBefore(n, c.firstChild); }
    setTxt(n, text);
  }
  const LS_STATUS = { sms: 'Samples', concept: 'Concept', design: 'Design', development: 'Development', production: 'Production', active: 'Active', draft: 'Draft', sale: 'On sale' };
  const setCls = (el, k, on) => { if (el && el.classList.contains(k) !== !!on) el.classList.toggle(k, !!on); };
  function relabel(sc, s){
    const c = $(':scope .ag-work > .ag-content', sc); if (!c) return;
    if (s === 'buyers') {
      const none = !buyerCount();
      setCls(sc, 'vn-sl-none', none);
      emptyNote(c, none, 'No shops yet. Add the shops you sell to, or want to, and follow each one from the first hello to their first order.');
      // stage tiles, stage word on each row, group headings, stage chips
      $$('.sl-pipe-stat .ag-stat-l, #sl-buyers-list .ag-list-row > div:nth-child(2) > span, #sl-buyers-list > div > div:first-child > div:first-child, .sl-filter-chips .sl-chip, #sl-buyers-list td > span', c)
        .forEach(el => { if (el.children.length) return; const t = (el.textContent || '').trim(); if (STAGE_WORD[t]) setTxt(el, STAGE_WORD[t]); });
      $$('.sl-pipe-stat[title]', c).forEach(el => { const t = el.getAttribute('title'), w = t.replace(/Stockist/, 'Stocks us').replace(/Dormant/, 'Not now'); if (w !== t) el.setAttribute('title', w); });
      // fit tags (Dream / Strong / Reach) are a guess at fit, not a stage
      $$('#sl-buyers-list .ag-lr-name > span[style]', c).forEach(el => { if (/^(dream|strong|reach)$/i.test((el.textContent || '').trim()) && el.title !== FIT_HINT) el.title = FIT_HINT; });
      // Build 772: "Not now" and empty stages fold to one line that opens on
      // a tap; the stage word leaves rows already under that stage; the
      // country is not said twice; "last 2026-09-11" reads "Last contact Sep 11".
      const bl = $('#sl-buyers-list', c);
      if (bl) {
        if (!bl.__vnFold) {
          bl.__vnFold = true;
          bl.addEventListener('click', ev => {
            const hd = ev.target.closest('.vn-sl-fold > div:first-child'); if (!hd || !bl.contains(hd)) return;
            const k = (hd.firstElementChild && hd.firstElementChild.textContent || '').trim();
            SL_OPEN[k] = !SL_OPEN[k]; relabel(sc, 'buyers');
          });
        }
        $$(':scope > div', bl).forEach(g => {
          const hd = g.firstElementChild, box = $(':scope > .ag-list', g); if (!hd || !box || !hd.firstElementChild) return;
          // Build 776: the group headings use the tiles' words.
          const hw = HEAD_WORD[(hd.firstElementChild.textContent || '').trim()]; if (hw) setTxt(hd.firstElementChild, hw);
          const lab = (hd.firstElementChild.textContent || '').trim();
          const n = parseInt((hd.children[1] && hd.children[1].textContent) || '0', 10) || 0;
          const fold = n === 0 || /^not now$/i.test(lab);
          setCls(g, 'vn-sl-fold', fold); setCls(g, 'vn-sl-shut', fold && !SL_OPEN[lab]);
          if (fold && hd.getAttribute('aria-expanded') !== String(!!SL_OPEN[lab])) { hd.setAttribute('role', 'button'); hd.setAttribute('aria-expanded', String(!!SL_OPEN[lab])); }
          $$('.ag-list-row > div:nth-child(2) > span', box).forEach(sp => setCls(sp, 'vn-sl-same', (sp.textContent || '').trim().toLowerCase() === lab.toLowerCase()));
        });
        $$('.ag-list-row .ag-lr-sub', bl).forEach(el => {
          if (el.children.length) return;
          const t = el.textContent || '', parts = t.split(' · ');
          if (parts.length < 2) return;
          const last = parts[parts.length - 1].trim(), before = parts.slice(0, -1).join(' · ');
          if (last && new RegExp('(^|[\\s,·])' + last.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$', 'i').test(before)) setTxt(el, before);
        });
        $$('.ag-list-row > div:nth-child(3) > span', bl).forEach(sp => {
          if (sp.children.length) return;
          const m = /^last (\d{4}-\d{2}-\d{2})$/.exec((sp.textContent || '').trim());
          if (m) { let d = m[1]; try { d = window.veniaDate(m[1]); } catch(e){} setTxt(sp, 'Last contact ' + d); }
        });
        // Build 776: the classic row cuts the planned move at 28 letters
        // ("Not a cold-email account — n"); the full move, ended by CSS with "…".
        $$('.ag-list-row[onclick^="slOpenBuyerDetail("]', bl).forEach(r => {
          const sp = $(':scope > div:nth-child(3) > span', r); if (!sp || sp.children.length) return;
          const id = (/slOpenBuyerDetail\('([^']+)'/.exec(r.getAttribute('onclick')) || [])[1];
          const b = id && ((window.STATE && STATE.slBuyers) || []).find(x => x && x.id === id);
          const full = b && String(b.nextAction || '').trim();
          if (!full || full.length <= 28) return;
          const t = sp.textContent || '', i = t.indexOf(' · ');
          if (i < 0) return;
          const want = t.slice(0, i) + ' · ' + full;
          if (t !== want) { setTxt(sp, want); if (sp.title !== full) sp.title = full; }
        });
      }
    } else if (s === 'linesheets') {
      $$('.ag-list-row-h > div', c).forEach(el => { if ((el.textContent || '').trim() === 'MOQ') setTxt(el, 'Minimum order'); });
      // Build 1068: a style row leads with its name; the code follows in grey.
      $$('.ag-list-row:not(.ag-list-row-h) .ag-lr-name', c).forEach(el => {
        if (el.children.length) return;
        const m = /^(\S*)\s+—\s+(.+)$/.exec((el.textContent || '').trim()); if (!m) return;
        el.innerHTML = esc(m[2]) + (m[1] && m[1] !== '—' ? ' <span class="vn-sl-code">' + esc(m[1]) + '</span>' : '');
      });
      // Build 776: status chips in plain words; the freeze note points to "…"
      // (there is no More button here); one intro line; the empty line says where styles come from.
      $$('.ag-list-row .ag-badge', c).forEach(el => { if (el.children.length) return; const w = LS_STATUS[(el.textContent || '').trim().toLowerCase()]; if (w) { setTxt(el, w); if (w === 'Samples' && el.title !== 'SMS: salesman samples') el.title = 'SMS: salesman samples'; } });
      $$('div', c).forEach(el => {
        const t = el.textContent || '';
        if (/More → ❄ Freeze/.test(t) && !el.querySelector('div')) setTxt(el, 'No frozen catalogues yet. To lock prices and minimums before it goes to buyers, use … then Freeze the catalogue. What a buyer saw stays what they saw.');
        else if (!el.children.length && /^No styles( in .+)? — add styles to build a line sheet$/.test(t.trim())) setTxt(el, 'No styles yet. A style joins the catalogue once it is past design and has a wholesale price in Product.');
        else if (!el.children.length && /on the sheet.*Tick a style to put it on or take it off\.$/.test(t)) { const m = /^(\d+) on the sheet( · \d+ left off)?/.exec(t); if (m) { setTxt(el, m[1] + ' on the catalogue' + (m[2] || '') + '. Untick a style to leave it off.'); lsInfo(el); } }
      });
      // Build 861: the "N styles from Product · wholesale USD · …" line said
      // the same as the line under it; its facts move behind ⓘ there.
      $$(':scope > div', c).forEach(el => { if (!el.children.length && /^\d+ styles? from (PLM|Product) · wholesale /.test((el.textContent || '').trim()) && !el.classList.contains('vn-sl-gone')) el.classList.add('vn-sl-gone'); });
      // Each style's minimum order says what it is, on a phone too (the
      // column heading is hidden there).
      const moqDef = safeMoq();
      $$('.ag-list-row:not(.ag-list-row-h) input[onchange^="slSetWsMoq"]', c).forEach(inp => {
        const ph = moqDef ? 'Min ' + moqDef : 'Min order';
        if (inp.placeholder !== ph) inp.placeholder = ph;
        if (inp.getAttribute('aria-label') !== 'Minimum order') inp.setAttribute('aria-label', 'Minimum order');
        if (!inp.classList.contains('vn-sl-moq')) inp.classList.add('vn-sl-moq');
      });
      $$('.ag-sec-title', c).forEach(el => { if (el.children.length) return; const t = el.textContent, w = t.replace(/ Line Sheet Preview$/, ' wholesale catalogue').replace(/^Frozen Line Sheets$/, 'Frozen catalogues'); if (w !== t) setTxt(el, w); });
      $$(':scope > div', c).concat($$(':scope > * > div', c)).forEach(el => {
        if (el.children.length) return;
        const t = el.textContent || '';
        if (!/MOQ|from PLM/.test(t) || t.length > 200) return;
        setTxt(el, t.replace(/from PLM/, 'from Product').replace(/default MOQ/g, 'default minimum order'));
      });
    } else if (s === 'sl-prefs') {
      $$('.ag-pref-label', c).forEach(el => { if ((el.textContent || '').trim() === 'Default MOQ') setTxt(el, 'Default minimum order'); });
    }
  }
  /* Build 861: the catalogue's rules, once, behind ⓘ. */
  function safeMoq(){ try { return String(((window.STATE || {}).slPrefs || {}).moq || '').trim(); } catch(e){ return ''; } }
  function lsInfo(el){
    if (el.querySelector && el.querySelector('.vn-sl-i')) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'vn-sl-i'; b.setAttribute('aria-label', 'How the catalogue works'); b.textContent = 'ⓘ';
    b.addEventListener('click', ev => {
      ev.stopPropagation();
      const moq = safeMoq();
      VN.sheet('The wholesale catalogue', '<p class="vn-body vn-sl-p">It lists this season’s styles from Product, with their wholesale prices in US dollars.</p>'
        + '<p class="vn-body vn-sl-p">A style joins once it is past design and has a wholesale price. Styles already on it stay as they are. Untick a style to leave it off.</p>'
        + '<p class="vn-body vn-sl-p">' + (moq ? 'Each style’s minimum order is ' + VN.esc(moq) + ' unless you type another in its row.' : 'Type a style’s minimum order in its row, or set one default for every style in Sales settings.') + '</p>');
    });
    el.appendChild(document.createTextNode(' ')); el.appendChild(b);
  }
  let watched = null;
  function watch(sc){
    const c = $(':scope .ag-work > .ag-content', sc);
    if (!c || watched === c) return;
    watched = c;
    let t = 0;
    new MutationObserver(() => { if (!t) t = setTimeout(() => { t = 0; if (H.classList.contains('vn-on') && sc.classList.contains('vn-active')) relabel(sc, section()); }, 60); })
      .observe(c, { childList: true, subtree: true });
  }

  /* ── Build 868: Sales rows take the coreOS gestures (rule 6) ───────────
     A buyer: swipe right opens What happened (the same sheet as Log what
     happened; nothing is saved until Save there); swipe left moves the
     next follow-up to a week from today (slBuyerSetNext), with Undo. Hold
     opens Open, What happened, Follow up next week and Add to a goal. A
     quote or order: hold opens its "…" items. Rows never drag. */
  function followLater(id){
    const list = (window.STATE && STATE.slBuyers) || [], b = list.find(x => x && x.id === id); if (!b || !has('slBuyerSetNext')) return;
    const was = VN.keep(b), when = isoPlus(7);
    slBuyerSetNext(id, when, b.nextAction || 'Follow up');
    try { if (has('slRefreshBuyers')) slRefreshBuyers(); } catch(e){}
    VN.schedule();
    VN.undoBar('Follow up ' + date(when) + ': ' + (b.name || 'buyer'), () => { VN.putBack(STATE.slBuyers, was); try { if (has('slRefreshBuyers')) slRefreshBuyers(); } catch(e){} });
  }
  /* Build 1066: the same items behind a buyer row's "…" on a computer
     (a phone swipes or holds the row instead). */
  function buyerItems(id){
    const items = [{ label: 'Open', run: () => open('buyer', id) },
      { label: 'Log what happened', run: () => happenedSheet(id, '') },
      { label: 'Follow up next week', run: () => followLater(id) }];
    if (has('vnBsTrack')) items.push({ label: 'Add to a goal', run: () => window.vnBsTrack('buyer', id, '') });
    return items;
  }
  function wireGestures(){
    const G = VN.gestures; if (!G || wireGestures.done) return; wireGestures.done = true;
    G.register({
      row: el => el.closest('#cp-screen-sl .vn-sl-row[data-open]'),
      ok: t => ['buyer', 'quote', 'order'].indexOf(t.dataset.open) >= 0,
      id: t => t.dataset.id,
      menu: t => {
        const kind = t.dataset.open, id = t.dataset.id;
        return rowItems(kind, id);
      },
      swipe: t => t.dataset.open === 'buyer' ? { right: 'What happened', left: 'Next week' } : null,
      onSwipe: (t, dir) => { if (t.dataset.open !== 'buyer') return; if (dir === 'right') happenedSheet(t.dataset.id, ''); else followLater(t.dataset.id); }
    });
  }

  function after(sc){
    wireGestures();
    if (!sc) return;
    const s = section();
    watch(sc);
    relabel(sc, s);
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
  // Build 1095: with neither Product nor Goods, the catalogue is the plain
  // list of what the brand sells (sell.js), added to from this page.
  const sellMode = () => { try { return !!(VN.sell && VN.sell.offered()); } catch(e){ return false; } };
  const sellCanAdd = () => sellMode() && VN.sell.canEdit();
  /* "New order" stands beside "+ New Quote" on Orders (a wrapper, so the
     frame leaves it shown); it is in "…" only where it is not shown. */
  const showNewOrder = () => onOrders() && !!buyerCount() && has('slOpenOrderModal');
  const ownBtn = (act, cls, text, title, run) => {
    let b = $(':scope > .' + cls, act);
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.className = 'ag-btn ag-btn-primary ag-btn-sm ' + cls;
      b.addEventListener('click', run);
      act.insertBefore(b, act.firstChild);
    }
    if (b.textContent !== text) b.textContent = text;
    if (title && b.title !== title) b.title = title;
    return b;
  };
  const drop = (act, cls) => { const b = $(':scope > .' + cls, act); if (b) b.remove(); };
  VN.module('sl', {
    title: 'Sales',
    views: [
      { label: 'Overview', nav: "'overview'" },
      { label: 'Buyers', nav: "'buyers'" },
      // "Line sheets" in the classic design. A phone's four-way control has
      // room for one word, so it reads "Catalogue" there.
      { get label(){ return VN.isPhone() ? 'Catalogue' : 'Wholesale catalogue'; }, nav: "'linesheets'", also: ["'bestsellers'"] },
      { label: 'Orders', nav: "'quotes'", also: ["'orders'"] }
    ],
    more: [
      { label: 'Wholesale desk', go: () => slDeskOpen(), when: () => has('slDeskOpen') && section() !== 'buyers' },
      // Build 776: the row checkboxes (bulk fit and stage changes) show only
      // while selecting. A view state on the screen, nothing stored.
      { get label(){ const sc = document.getElementById('cp-screen-sl'); return sc && sc.classList.contains('vn-sl-pick') ? 'Stop selecting' : 'Select several'; },
        go: () => { const sc = document.getElementById('cp-screen-sl'); if (sc) sc.classList.toggle('vn-sl-pick'); },
        when: () => section() === 'buyers' && !!buyerCount() },
      { label: 'Best sellers', nav: "'bestsellers'", when: onSheets },
      lsMore('Export as a list', /^slLsOpen\(/),
      lsMore('Running order', /^slOrderOpen\(/),
      lsMore('Edit in Boards', /^slEditInBoards\(/),
      lsMore('Freeze the catalogue', /^slFreezeLinesheet\(/),
      { label: 'New order', go: newOrder, when: () => onOrders() && has('slOpenOrderModal') && !showNewOrder() },
      { label: 'Export orders (CSV)', go: () => slExportOrders(), when: () => onOrders() && has('slExportOrders') },
      { label: 'Online orders', go: openOnline, when: () => has('cpGoto') },
      { label: 'Sales settings', nav: "'sl-prefs'" }
    ],
    // One primary: Export on the catalogue (the sheet's own "Export visual",
    // clicked); "+ Add a shop" while there are no buyers (Build 761: a quote
    // needs a shop first); else + Add Buyer on Buyers, + New Quote elsewhere.
    primary: (act, btns) => {
      const also = $(':scope > .vn-sl-also', act);
      if (also && !showNewOrder()) also.remove();
      const own = $(':scope > .vn-sl-export', act);
      // Build 1095: with nothing to sell yet, the one button adds the first product.
      if (onSheets() && sellCanAdd() && !VN.sell.count()) {
        if (own) own.remove(); drop(act, 'vn-sl-addshop'); drop(act, 'vn-sl-newquote');
        return ownBtn(act, 'vn-sl-addsell', '+ Add a product', 'Add something you sell', () => VN.sell.add());
      }
      drop(act, 'vn-sl-addsell');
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
      const classicAdd = btns.find(b => /add (buyer|a shop)/i.test(b.textContent || '') && !b.classList.contains('vn-sl-addshop'));
      if (!buyerCount()) {
        drop(act, 'vn-sl-newquote');
        // On Buyers the classic "+ Add Buyer" is on the bar: it is the button,
        // with the plain label. Elsewhere a button that runs its exact handler.
        if (classicAdd) { drop(act, 'vn-sl-addshop'); setTxt(classicAdd, '+ Add a shop'); return classicAdd; }
        if (!has('slOpenBuyerModal')) return null;
        return ownBtn(act, 'vn-sl-addshop', '+ Add a shop', 'Add a shop or stockist you sell to, or want to', () => slOpenBuyerModal(null));
      }
      drop(act, 'vn-sl-addshop');
      if (classicAdd) { drop(act, 'vn-sl-newquote'); setTxt(classicAdd, '+ Add buyer'); return classicAdd; }
      let keep = btns.find(b => /new quote/i.test(b.textContent || '') && !b.classList.contains('vn-sl-newquote')) || null;
      // The classic Orders page has no bar button; Orders still offers + New Quote.
      if (!keep && onOrders() && has('slOpenQuoteModal')) keep = ownBtn(act, 'vn-sl-newquote', '+ New quote', '', () => slOpenQuoteModal(null));
      else if (keep) drop(act, 'vn-sl-newquote');
      if (keep && showNewOrder()) {
        let w = $(':scope > .vn-sl-also', act);
        if (!w) {
          w = document.createElement('span'); w.className = 'vn-sl-also';
          const b = document.createElement('button'); b.type = 'button'; b.className = 'vn-sl-neworder'; b.textContent = 'New order';
          b.title = 'Book a wholesale order without a quote';
          b.addEventListener('click', newOrder);
          w.appendChild(b);
        }
        if (w.nextElementSibling !== keep) act.insertBefore(w, keep);
      }
      return keep;
    },
    home(){ setTimeout(() => { if (section() !== 'overview') nav('overview'); VN.schedule(); }, 60); },
    after
  });
})();
