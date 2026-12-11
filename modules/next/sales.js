/* VENIA OS next design: Sales (Build 756; hierarchy pass Build 758).
   Views: Overview · Buyers · Wholesale catalogue · Orders (Build 761: plain
   words, online orders reachable from Orders, "+ Add a shop" on an empty
   workspace, "New order" beside "+ New Quote").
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

  /* ── rows ─────────────────────────────────────────────────────────────── */
  function row(o){
    return '<div class="vn-row vn-sl-row" role="button" tabindex="0" data-open="' + esc(o.open) + '" data-id="' + esc(o.id) + '">'
      + '<div class="vn-sl-main">' + esc(o.name) + (o.tag ? ' <span class="vn-sl-tag" title="' + esc(FIT_HINT) + '">' + esc(o.tag) + '</span>' : '')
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
    const seg = [['reach', 'to reach'], ['approached', 'approached'], ['talking', 'talking'], ['stockist', (pc.stockist || 0) === 1 ? 'stocks us' : 'stock us']]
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

  /* ── Orders: the online shop's orders (one row), quotes, then orders ── */
  const shopOn = () => safe(() => !!shopifyConnected(), false);
  function onlineRow(){
    const on = shopOn();
    const n = on && Array.isArray(window._shopifyOrders) ? window._shopifyOrders.length : 0;
    return row({ open: 'online', id: 'online', name: 'Online orders',
      sub: on ? (n ? n + ' recent order' + (n === 1 ? '' : 's') + ' from your online shop' : 'Orders from your online shop') : 'Connect your online shop to see its orders here',
      rtHtml: '<span class="vn-sl-chev" aria-hidden="true">›</span>' });
  }
  function ordersHTML(){
    const qs = quotes();
    const dead = (x) => x.status === 'declined' || x.status === 'expired';
    const qList = qs.filter(x => !dead(x)).concat(qs.filter(dead));
    let h = sec('Online shop') + list([onlineRow()]);
    h += sec('Quotes', qs.filter(x => !dead(x)).length || '');
    h += qList.length ? list(qList.map(x => { const n = (x.items || x.styles || []).length;
      return row({ open: 'quote', id: x.id, name: x.buyerName || 'Unnamed account',
        sub: [n ? n + ' styles' : '', x.season, x.orderId ? 'order #' + x.orderId : '', x.status === 'declined' ? 'not taken: ' + (x.declinedReason || 'no reason recorded') : ''].filter(Boolean).join(' · '),
        rtHtml: esc(money(x.total, x.currency)) + '<br>' + safe(() => slStatusChip('quote', x.status), esc(x.status || '')), dots: 'quote' });
    })) : quiet('No quotes yet. Start one with + New quote.');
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
    else if (kind === 'online') openOnline();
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
  /* ── plain words on the classic Sales pages the next design shows ──────
     Text only, under html.vn-on, only when it differs (so no repaint loop);
     the classic design never runs this file. */
  const setTxt = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };
  /* Build 772: which folded Buyers groups are open (view state, not stored). */
  const SL_OPEN = Object.create(null);
  const setCls = (el, k, on) => { if (el && el.classList.contains(k) !== !!on) el.classList.toggle(k, !!on); };
  function relabel(sc, s){
    const c = $(':scope .ag-work > .ag-content', sc); if (!c) return;
    if (s === 'buyers') {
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
      }
    } else if (s === 'linesheets') {
      $$('.ag-list-row-h > div', c).forEach(el => { if ((el.textContent || '').trim() === 'MOQ') setTxt(el, 'Minimum order'); });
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
  let watched = null;
  function watch(sc){
    const c = $(':scope .ag-work > .ag-content', sc);
    if (!c || watched === c) return;
    watched = c;
    let t = 0;
    new MutationObserver(() => { if (!t) t = setTimeout(() => { t = 0; if (H.classList.contains('vn-on') && sc.classList.contains('vn-active')) relabel(sc, section()); }, 60); })
      .observe(c, { childList: true, subtree: true });
  }

  function after(sc){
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
