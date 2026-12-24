/* VENIA OS next design: Money (Build 758).
   Views: Overview · Cash · P&L · Plan (this file's VN.module('cmd') replaces
   the quick config in next.js; it loads after it).
   PRESENTATION ONLY. Nothing here writes STATE, calls save() or keeps storage.
   - Overview is drawn from the classic Overview the app already rendered
     (#cmd-cfo-body, kept in the page, hidden) plus the read-only
     cmdMoneyData(): cash first, the week's brief folded to one row, what we
     are watching, who owes us, then the year. Every row and button clicks the
     classic element it stands for (Re-run, Read brief, an alert, the "AR Chase
     List" card) or calls the exact handler its classic button calls
     (finReviewOpen, bankSyncTxns, slOpenOrderDetail, cmdShowSection).
   - Cash: one category button per bank line opens one picker sheet; picking
     sets the row's own classic <select> and fires its change event, so
     bankSetCategory runs exactly as if the select had been used.
   - "Sort N transactions" (the classic "File N") is the one main action; Sync
     and the Cash "More" items sit in "…".
   - Build 761, plain words: every line this file draws from the classic page
     goes through plain() (no "burn", "runway", "unfiled", "styles", "CFO");
     with no bank connected the cash-dip banner is not shown and one
     "Connect your bank" button clicks the Cash page's own Connect bank. */
(function(){
  'use strict';
  if (!window.VN || VN.__vnMoney) return;
  VN.__vnMoney = true;
  const esc = VN.esc, $ = VN.$, $$ = VN.$$;
  const has = (n) => typeof window[n] === 'function';
  const safe = (f, d) => { try { const v = f(); return v == null ? d : v; } catch(e){ return d; } };
  const txt = (el) => el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : '';

  function section(){
    const a = $('#cp-screen-cmd .ag-nav-list .ag-nav-item.active') || $('#cp-screen-cmd .ag-nav-item.active');
    const m = a && /cmdShowSection\('([^']+)'/.exec(a.getAttribute('onclick') || '');
    return m ? m[1] : 'cmd-cfo';
  }
  const navEl = (id) => $('#cp-screen-cmd .ag-nav-item[onclick*="' + id + '"]');
  const show = (id) => { if (has('cmdShowSection')) cmdShowSection(id, navEl(id)); VN.schedule(); };
  const unfiled = () => safe(() => (finTagAudit() || {}).unfiledRows || 0, 0);
  /* Plain words for the text this file draws (the classic page keeps its own). */
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  function plain(t){
    t = String(t || '');
    if (!t) return t;
    t = t.replace(/burn and runway are estimates until they(?:'|’)re sorted/gi, 'months of cash left is a guess until they’re sorted')
      .replace(/What is our (?:burn and )?runway\?/g, 'How many months of cash do we have left?')
      .replace(/\bowe factories\b/g, 'owe suppliers')
      .replace(/\bEvery style\b/g, 'Every product').replace(/\bevery style\b/g, 'every product')
      .replace(/Committed to factories/g, 'Owed to suppliers')
      .replace(/open POs, not yet paid/g, 'orders placed, not paid yet')
      .replace(/\bbank transactions uncategori[sz]ed\b/gi, 'bank transactions not sorted')
      .replace(/\buncategori[sz]ed\b/gi, 'not sorted')
      .replace(/\bunfiled\b/gi, 'not sorted')
      .replace(/\bnet burn\b/gi, 'monthly loss')
      .replace(/\bburn and runway\b/gi, 'months of cash left')
      .replace(/\brunway\b/g, 'months of cash left').replace(/\bRunway\b/g, 'Months of cash left')
      .replace(/\bburn\b/g, 'spending').replace(/\bBurn\b/g, 'Spending')
      .replace(/\bstyles\b/g, 'products').replace(/\bStyles\b/g, 'Products')
      .replace(/\bthe CFO\b/g, 'the assistant').replace(/\bThe CFO\b/g, 'The assistant')
      .replace(/\bYTD\b/g, 'this year');
    // one sentence per dash: "X — see Y" reads "X. See Y"
    t = t.replace(/\s+[—–]\s+(\S)/g, (m, c) => '. ' + c.toUpperCase());
    return t;
  }
  const bankOn = () => safe(() => !!finBankData().connected, false);
  /* The Cash page's own "Connect bank" (or, once connected, its "+ Add an
     account"): both run bankConnect(). Clicked when it is on the page; else
     the exact handler they call. Only ever on a tap. */
  function connectBank(){
    const b = $$('#cmd-bank-body button[onclick*="bankConnect"]')[0];
    if (b) b.click(); else if (has('bankConnect')) bankConnect();
  }

  /* ── Overview ─────────────────────────────────────────────────────────── */
  /* Build 780: the page answers one question first: "can I pay what's due?"
     Every figure is read, never worked out a new way: cash and debt from the
     classic Overview tiles (finBankData), money in and out and the lowest
     point from the classic cash calendar (finCashCalendar, the same weeks the
     Cash page's table shows; 30 days for the answer, 90 for "further out"),
     the floor from finWatchCfg. Warnings come one at a time in a "Next step"
     panel, most important first, each with the classic fix it stands for. */
  let cache = null;   // read once per classic render of #cmd-cfo-body
  let stepI = 0;      // which warning the Next step panel shows (view state only)
  const whyOpen = { step: false, fine: false };   // Build 805: which ⓘ is open (view state only)
  const money = (n) => safe(() => veniaMoney(n), '$' + Math.round(n || 0).toLocaleString());
  const signedOutNow = () => safe(() => !!window.__syncNoSession || !!(window.__syncAuthPaused && window.__syncAuthPaused()), false);
  function lowest(cal){
    if (!cal || !Array.isArray(cal.weeks)) return null;
    let lo = { i: -1, start: '', endCash: cal.startCash || 0 };
    cal.weeks.forEach((w, i) => { if (w.endCash < lo.endCash) lo = { i, start: w.start, endCash: w.endCash }; });
    return lo;
  }
  function read(body){
    const stats = $$(':scope > .ag-stats .ag-stat', body).map(s => ({
      l: txt($('.ag-stat-l', s)), v: txt($('.ag-stat-v', s)), s: txt($('.ag-stat-s', s)),
      neg: /^[-−]/.test(txt($('.ag-stat-v', s)))
    }));
    const fold = $(':scope > .fin-brief-fold', body);
    let brief = null;
    if (fold) {
      const b = $('button', fold);
      const head = $('.micro-label', fold);
      const bodyTxt = [...fold.querySelectorAll('div')].filter(d => !d.querySelector('div,button') && d !== head).map(txt).filter(Boolean)[0] || '';
      brief = { unread: head ? /unread/i.test(txt(head)) : false, text: bodyTxt, stale: !head, btn: b ? txt(b) : '', disabled: !!(b && b.disabled) };
    }
    const wHead = $$(':scope > .ag-sec-head', body).find(h => /watching/i.test(txt(h)));
    const alerts = wHead && wHead.nextElementSibling ? $$(':scope > div', wHead.nextElementSibling).map(d => {
      const sp = $$('span', d); return { text: txt(sp[1] || d), high: /red/.test((sp[0] && sp[0].getAttribute('style')) || '') };
    }) : [];
    const ar = safe(() => cmdMoneyData().arOpen, []) || [];
    const bk = safe(() => finBankData(), null);
    const connected = !!(bk && bk.connected);
    let cal30 = null, cal90 = null, floor = 0;
    if (connected && has('finCashCalendar')) {
      cal30 = safe(() => finCashCalendar(30), null);
      cal90 = safe(() => finCashCalendar(90), null);
      floor = safe(() => finWatchCfg().cashFloor || 0, 0);
    }
    return { stats, brief, alerts, ar, connected, cal30, cal90, floor, unfiled: unfiled(),
      sync: connected ? String(bk.lastSync || '').slice(0, 10) : null,
      landing: safe(() => window.bankLandingNow ? window.bankLandingNow() : null, null), so: signedOutNow(),
      // Build 787: Stripe's own account status. With none "active" the sync
      // skips them all and answers "up to date", so the step is to reconnect.
      accts: safe(() => { const a = ((window.STATE || {}).finBank || {}).accounts || []; const l = a.filter(x => x && x.status !== 'disconnected'); return { linked: l.length, live: l.filter(x => x.status === 'active').length }; }, { linked: 0, live: 0 }),
      dataDay: safe(() => window.bankDataDay ? window.bankDataDay((window.STATE || {}).finBank || {}, (window.STATE || {}).finTxns || []) : '', ''),
      syncedToday: safe(() => { const ls = ((window.STATE || {}).finBank || {}).lastSync; return !!(ls && window.bankPacificDay && window.bankPacificDay(ls) === window.bankPacificDay()); }, false) };
  }
  const daysAgo = (iso) => { const d = new Date(String(iso).slice(0, 10) + 'T00:00:00'); return isNaN(d) ? null : Math.round((Date.now() - d) / 86400000); };
  const niceDate = (iso) => safe(() => veniaDate(iso), String(iso || ''));
  /* A week in the next few months reads "Jan 1" (no year): the calendar only looks 90 days ahead. */
  const shortDate = (iso) => safe(() => new Date(String(iso).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), String(iso || ''));
  const weekOf = (lo) => lo.i < 0 ? 'now' : lo.i === 0 ? 'this week' : 'the week of ' + shortDate(lo.start);

  /* The warnings, most important first. Each: text, sub, label, run. */
  function steps(c){
    const out = [];
    const L = c.landing;
    if (L && L.action === 'signin') out.push({ k: 'signin', text: 'Changes here aren’t saving: this window is signed out', sub: 'Bank updates and anything you sort stay on this device until you sign in.', label: 'Sign in', run: () => { if (has('bankLandingAct')) bankLandingAct('signin'); } });
    else if (L && L.tone === 'red' && !L.action) out.push({ k: 'unsaved', text: 'Bank data on this device hasn’t saved yet', sub: 'It tries again on its own. Cash shows why.', label: 'See why', run: () => show('cmd-bank') });
    const n = c.sync ? daysAgo(c.sync) : null;
    const ac = c.accts || { linked: 0, live: 0 };
    if (c.connected && ac.linked && !ac.live) {
      // Build 805: one line; the explanation is behind ⓘ.
      out.push({ k: 'reconnect', text: 'Reconnect your bank', sub: c.dataDay ? 'No new bank data since ' + niceDate(c.dataDay) + '.' : 'No new bank data is coming in.',
        why: 'Your bank stopped sending new transactions, so the figures below stop there. Sync now can’t bring more in. Reconnecting is read only.', label: 'Reconnect',
        run: () => { if (has('bankConnect')) bankConnect(); } });
    } else if ((L && L.action === 'sync' && (L.tone === 'red' || !c.syncedToday)) || (n != null && n > 2)) {
      out.push({ k: 'sync', text: n != null && n > 0 ? 'Bank data is ' + n + ' day' + (n === 1 ? '' : 's') + ' old' : 'Bank data is behind',
        sub: (c.sync ? 'Last synced ' + niceDate(c.sync) + '. ' : '') + 'The figures below may be out of date.', label: 'Sync now',
        run: () => { if (has('bankLandingAct')) bankLandingAct('sync'); else if (has('bankSyncTxns')) bankSyncTxns(); } });
    }
    if (c.unfiled > 0) out.push({ k: 'sort', text: 'Sort ' + c.unfiled.toLocaleString() + ' bank transaction' + (c.unfiled === 1 ? '' : 's'),
      sub: 'Until they’re sorted, what you spend and the months ahead are a guess.', label: 'Start sorting', run: () => sorter() });
    c.alerts.forEach((a, i) => {
      if (/^bank data from/i.test(a.text) || /uncategori[sz]ed|unfiled|not sorted/i.test(a.text)) return;   // said above
      out.push({ k: 'alert' + i, text: cap(plain(a.text)), sub: '', label: 'Open', late: a.high, run: () => clickAlert(i) });
    });
    // Build 983: production and fabric payments that look like a run or order.
    const pl = safe(() => window.vnProdLinks ? window.vnProdLinks.suggestable() : 0, 0);
    if (pl) out.push({ k: 'prodlinks', text: pl === 1 ? 'A production payment looks like it’s for a run' : pl + ' production payments look like they’re for runs', sub: 'Link each to the run or order it paid for, so each run shows what it really cost.', label: 'Link', run: () => window.vnProdLinks.open() });
    // Build 794: receipts whose bank line has now arrived.
    const rm = safe(() => window.vnReceipts ? window.vnReceipts.matchable() : 0, 0);
    if (rm) out.push({ k: 'receipts', text: rm === 1 ? 'A receipt can be matched to its bank line' : rm + ' receipts can be matched to their bank lines', sub: 'Their bank lines have come in. Check each and tap Match.', label: 'Match', run: () => window.vnReceipts.open() });
    if (c.brief && c.brief.btn) {
      const b = c.brief;
      if (b.stale) out.push({ k: 'brief', text: 'This week’s money summary is out of date', sub: cap(plain(b.text.replace(/^The money brief for the week of [^:]+ is out of date:\s*/i, ''))), label: 'Write it again', disabled: b.disabled, run: clickBrief });
      else out.push({ k: 'brief', text: b.unread ? 'This week’s money summary is ready' : 'This week’s money summary', sub: plain(b.text.replace(/^Do this:\s*/i, '')), label: 'Read', run: clickBrief });
    }
    return out;
  }
  function stepHTML(list){
    if (!list.length) return '<div class="vn-cmd-next"><div class="vn-cmd-next-t"><span>Where it stands</span><b>Nothing needs you right now</b></div></div>';
    if (stepI >= list.length) stepI = 0;
    const s = list[stepI];
    return '<div class="vn-cmd-next' + (s.k === 'signin' || s.late ? ' late' : '') + '"><div class="vn-cmd-next-t"><span>' + (stepI === 0 ? 'Next step' : 'Also (' + (stepI + 1) + ' of ' + list.length + ')') + '</span><b>' + esc(s.text) + '</b>'
      + (s.sub ? '<small>' + esc(s.sub) + (s.why ? ' <button type="button" class="vn-cmd-i" data-act="why-step" aria-label="Why" aria-expanded="' + whyOpen.step + '">ⓘ</button>' : '') + '</small>' : '')
      + (s.why && whyOpen.step ? '<small class="vn-cmd-why2">' + esc(s.why) + '</small>' : '') + '</div>'
      + '<div class="vn-cmd-next-a"><button type="button" class="vn-cmd-next-b" data-act="step"' + (s.disabled ? ' disabled' : '') + '>' + esc(s.label) + '</button>'
      + (list.length > 1 ? '<button type="button" class="vn-cmd-link vn-cmd-next-n" data-act="stepnext">' + (stepI + 1 < list.length ? 'Next (' + (stepI + 2) + ' of ' + list.length + ')' : 'Back to the first') + '</button>' : '')
      + '</div></div>';
  }

  /* The headline: next 30 days, then one line on the next 90. */
  function answerHTML(c){
    const cash = c.stats[0];
    const fig = (l, v, s, cls) => '<div class="vn-cmd-fig"><span>' + esc(l) + '</span><b' + (cls ? ' class="' + cls + '"' : '') + '>' + esc(v) + '</b>' + (s ? '<small>' + esc(s) + '</small>' : '') + '</div>';
    const owed = cash ? plain(cash.s) : '';
    if (!c.cal30) {
      // No calendar to read: cash alone, as the classic tile says it.
      return '<section class="vn-cmd-ans"><div class="vn-cmd-figs one">' + fig('Cash on hand', cash ? cash.v : '', owed, cash && cash.neg ? 'neg' : '') + '</div></section>';
    }
    const w30 = c.cal30.weeks || [];
    const cin = w30.reduce((s, w) => s + (w.in || 0), 0), cout = w30.reduce((s, w) => s + (w.out || 0), 0);
    const lo = lowest(c.cal30), floor = c.floor;
    let verdict, why, tone = '';
    // Build 913: the lowest point is said once, by its tile; the line under
    // the answer says only what it means.
    if (lo.endCash < 0) { verdict = 'Not on today’s numbers'; why = 'Cash runs out before then.'; tone = 'neg'; }
    else if (floor > 0 && lo.endCash < floor) { verdict = 'Yes, but it gets tight'; why = 'It dips under your ' + money(floor) + ' floor.'; tone = 'warn'; }
    else { verdict = 'Yes'; why = floor > 0 ? 'It stays above your ' + money(floor) + ' floor.' : ''; }
    // Further out (the 90-day calendar the Cash page shows).
    let later = '';
    const w90 = (c.cal90 && c.cal90.weeks) || [];
    const neg = w90.findIndex(w => w.endCash < 0);
    const lo90 = lowest(c.cal90);
    // Build 913: past 30 days, only news (cash running out, or the floor
    // broken later); a second "lowest point" figure is not repeated here.
    if (neg >= 0 && !(lo.endCash < 0)) later = 'Further out, cash runs out the week of ' + shortDate(w90[neg].start) + '.';
    else if (c.cal90 && c.cal90.floorBreach && !(floor > 0 && lo.endCash < floor) && !(lo.endCash < 0)) later = 'Further out, cash falls under your floor the week of ' + shortDate(c.cal90.floorBreach.start) + '.';
    else if (lo90) later = 'The next 90 days';
    // Build 805: said once. Unsorted spending is the Next step's to say; the
    // rest of the note is behind ⓘ by the question.
    const note = 'Bills and payments with dates, plus costs estimated from your bank history.';
    return '<section class="vn-cmd-ans">'
      + '<span class="vn-cmd-hl">Next 30 days: can you pay what’s due? <button type="button" class="vn-cmd-i" data-act="why-fine" aria-label="How this is worked out" aria-expanded="' + whyOpen.fine + '">ⓘ</button></span>'
      + (whyOpen.fine ? '<small class="vn-cmd-fine">' + esc(note) + (c.sync ? ' Bank as of ' + esc(niceDate(c.sync)) + '.' : '') + ' Read-only: nothing here can move money.</small>' : '')
      + '<b class="vn-cmd-verdict' + (tone ? ' ' + tone : '') + '">' + esc(verdict) + '</b>'
      + (why ? '<span class="vn-cmd-why">' + esc(why) + '</span>' : '')
      + '<div class="vn-cmd-figs">'
      + fig('Cash now', cash ? cash.v : money(c.cal30.startCash), owed, cash && cash.neg ? 'neg' : '')
      + fig('Coming in', money(cin), 'payments due to you')
      + fig('Going out', money(cout), 'bills and regular costs')
      + fig('Lowest point', money(lo.endCash), lo.i < 0 ? 'today' : cap(weekOf(lo)), lo.endCash < 0 ? 'neg' : (floor > 0 && lo.endCash < floor) ? 'warn' : '')
      + '</div>'
      + (later ? '<div class="vn-cmd-later">' + (later === 'The next 90 days' ? '' : '<span>' + esc(later) + '</span> ') + '<button type="button" class="vn-cmd-link" data-act="cal">See the next 90 days</button></div>' : '')
      + '</section>';
  }

  /* An empty workspace: what Money is for, in three steps. */
  function startHTML(){
    return '<div class="vn-cmd-start"><b>Keep track of your money</b><p>See what you have, what is coming in and going out, and whether you can pay what’s due.</p>'
      + '<ol class="vn-cmd-first">'
      + '<li><b>Connect your bank</b><span>Read-only. Nothing here can move money.</span></li>'
      + '<li><b>Sort what you spend</b><span>Give each payment a category, like rent or materials.</span></li>'
      + '<li><b>See what’s coming</b><span>Bills and payments for the next 90 days, and your lowest point.</span></li>'
      + '</ol><div class="vn-cmd-start-b"><button type="button" class="vn-pri" data-act="connect">Connect your bank</button>'
      + '<button type="button" class="vn-cmd-ghost" data-go="cmd-plan">Set a cash floor</button></div></div>';
  }

  function overviewHTML(c){
    const ops = c.stats[3], po = c.stats[2], arT = c.stats[1];
    const zero = (s) => !s || /^\$?0(\.00)?$/.test(String(s.v).replace(/[,\s]/g, ''));
    if (!c.connected && !c.ar.length && zero(ops) && zero(po)) return startHTML();
    let top = stepHTML(steps(c));
    if (!c.connected) {
      top += '<div class="vn-cmd-hero vn-cmd-hero-off"><span class="vn-cmd-hl">Cash on hand</span>'
        + '<span class="vn-cmd-sub">Connect your bank to see your cash, what is coming in and going out, and whether you can pay what’s due. Read-only: nothing here can move money.</span></div>'
        + '<button type="button" class="vn-cmd-connect" data-act="connect">Connect your bank</button>';
    } else top += answerHTML(c);
    let r = '';
    // Who owes us: open receivables, oldest first, then one Draft chase emails row.
    if (c.ar.length) {
      r += '<div class="vn-cmd-col"><h3 class="vn-cmd-sec">Who owes us' + (arT && c.ar.every(a => String(a.currency || 'USD').toUpperCase() === 'USD') ? ' <span class="vn-cmd-secn">' + esc(arT.v) + '</span>' : '') + '</h3><div class="vn-list">'
        + c.ar.map(a => {
          const amt = String(a.currency || 'USD').toUpperCase() !== 'USD' ? safe(() => slMoney(a.openNative, a.currency), '') : safe(() => veniaMoney(Math.round(a.open), { cents: 'auto' }), '$' + Math.round(a.open));
          const when = a.days > 0 ? a.days + ' days late' : a.days === 0 ? 'due today' : 'due in ' + (-a.days) + ' days';
          return '<div class="vn-row vn-cmd-row" role="button" tabindex="0" data-order="' + esc(a.id) + '">'
            + '<div class="vn-cmd-main">' + esc(a.account || 'Account') + '<small>' + esc(['#' + a.id, a.label ? a.label.toLowerCase() : '', when].filter(Boolean).join(' · ')) + '</small></div>'
            + '<span class="vn-cmd-amt' + (a.days > 30 ? ' vn-late' : '') + '">' + esc(amt) + '</span>'
            + '</div>';
        }).join('')
        // The classic AR Chase card drafts chase emails for EVERY open invoice,
        // so it is one action for the list, not a button on each row. Nothing is sent.
        + '<div class="vn-row vn-cmd-row" role="button" tabindex="0" data-act="chase"><div class="vn-cmd-main">Draft reminder emails<small>For every open invoice. Nothing is sent.</small></div><span class="vn-cmd-chev" aria-hidden="true">›</span></div>'
        + '</div></div>';
    }
    // The year, as rows that open the page that explains each figure.
    const yr = [];
    if (ops && !(zero(ops) && !c.connected)) {
      const l = /before/i.test(ops.l) ? 'Profit or loss this year, before cost of goods' : 'Profit or loss this year';
      // Build 805: unsorted spending is said once, in the Next step.
      const s = plain(ops.s).replace(/^on (\S+) revenue/i, 'On $1 of sales').replace(/no cost of goods without Product/i, 'no product costs yet')
        .split(/\s*·\s*/).filter(x => !/not sorted/i.test(x)).join(' · ');
      yr.push('<div class="vn-row vn-cmd-row" role="button" tabindex="0" data-go="cmd-money"><div class="vn-cmd-main">' + esc(l) + '<small>' + esc(s) + '</small></div><span class="vn-cmd-amt' + (ops.neg ? ' vn-late' : '') + '">' + esc(ops.v) + '</span><span class="vn-cmd-chev" aria-hidden="true">›</span></div>');
    }
    if (po && !(zero(po) && !c.connected)) yr.push('<div class="vn-row vn-cmd-row" role="button" tabindex="0" data-go="cmd-plan"><div class="vn-cmd-main">' + esc(plain(po.l)) + '<small>' + esc(cap(plain(po.s))) + '</small></div><span class="vn-cmd-amt">' + esc(po.v) + '</span><span class="vn-cmd-chev" aria-hidden="true">›</span></div>');
    if (yr.length) r += '<div class="vn-cmd-col"><h3 class="vn-cmd-sec">This year</h3><div class="vn-list">' + yr.join('') + '</div></div>';
    if (!top && !r) return '<div class="vn-cmd-quiet">Money is still loading.</div>';
    return top + (r ? '<div class="vn-cmd-cols">' + r + '</div>' : '');
  }

  function classicBody(){ return document.getElementById('cmd-cfo-body'); }
  function chaseCard(){ return $$('#cmd-cfo-body .ag-wf').find(w => /AR Chase List/i.test(txt($('.ag-wf-title', w)))) || null; }
  function clickBrief(){ const body = classicBody(); const b = body && $(':scope > .fin-brief-fold button', body); if (b && !b.disabled) b.click(); }
  function clickAlert(i){
    const body = classicBody(); if (!body) return;
    const wHead = $$(':scope > .ag-sec-head', body).find(h => /watching/i.test(txt(h)));
    const d = wHead && wHead.nextElementSibling && $$(':scope > div', wHead.nextElementSibling)[i];
    if (d) d.click();
  }
  /* Cash, then its calendar in view (the Cash page draws it last). */
  function openCalendar(){
    show('cmd-bank');
    setTimeout(() => { const h = calHead(); if (h) h.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 350);
  }
  function wireOverview(p){
    if (p.__vnWired) return; p.__vnWired = true;
    const act = (ev) => {
      const t = ev.target;
      const a = t.closest('[data-act]');
      if (a) {
        ev.stopPropagation();
        const k = a.dataset.act;
        if (k === 'step') { const s = (p.__steps || [])[stepI]; if (s && s.run) s.run(); }
        else if (k === 'stepnext') { stepI = stepI + 1 < (p.__steps || []).length ? stepI + 1 : 0; whyOpen.step = false; p.__html = ''; }
        else if (k === 'chase') { const c = chaseCard(); if (c) c.click(); }
        else if (k === 'connect') connectBank();
        else if (k === 'cal') openCalendar();
        else if (k === 'why-step' || k === 'why-fine') { const w = k.slice(4); whyOpen[w] = !whyOpen[w]; p.__html = ''; }
        VN.schedule(); return;
      }
      const g = t.closest('[data-go]'); if (g) { show(g.dataset.go); return; }
      const o = t.closest('[data-order]'); if (o && has('slOpenOrderDetail')) slOpenOrderDetail(o.dataset.order);
    };
    p.addEventListener('click', act);
    p.addEventListener('keydown', ev => { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches('[role="button"]')) { ev.preventDefault(); act(ev); } });
  }
  function paintOverview(){
    const secEl = document.getElementById('cmd-cfo'), body = classicBody();
    if (!secEl || !body) return;
    let p = $(':scope > .vn-cmd-pane', secEl);
    if (!p) { p = document.createElement('div'); p.className = 'vn-cmd-pane'; secEl.appendChild(p); wireOverview(p); }
    // Re-read only when the app has rendered the classic Overview again, or
    // when this window signs in or out (the first warning changes).
    const first = body.firstElementChild;
    if (!cache || !first || !first.__vnSeen || cache.so !== signedOutNow()) { if (first) first.__vnSeen = true; cache = read(body); }
    p.__steps = steps(cache);
    // A new warning on top (signed out, say) shows first again.
    const sig = p.__steps.map(x => x.k).join('|');
    if (p.__sig !== sig) { if (p.__sig != null) stepI = 0; p.__sig = sig; whyOpen.step = false; }
    const html = overviewHTML(cache);
    if (p.__html !== html) { p.__html = html; p.innerHTML = html; }
  }

  /* Ask about your money (the classic "Ask the CFO"): the ten ready reports and quick questions as one sheet;
     each line clicks its classic card or chip (the app's own prompt). */
  function cfoSheet(){
    const cards = $$('#cmd-cfo-body .ag-wf'), chips = $$('#cmd-cfo-body .ag-chat-suggest [data-agp]');
    const box = document.createElement('div');
    box.innerHTML = '<div class="vn-cmd-note2">Answers come from the live numbers. It can draft and update records; it never sends an invoice or moves money.</div>'
      + (chips.length ? '<h3 class="vn-cmd-sec">Quick questions</h3><div class="vn-list">' + chips.map((c, i) => '<button type="button" class="vn-row" data-chip="' + i + '">' + esc(plain(txt(c))) + '</button>').join('') + '</div>' : '')
      + '<h3 class="vn-cmd-sec">Ready reports</h3><div class="vn-list">' + cards.map((c, i) => '<button type="button" class="vn-row" data-card="' + i + '"><span class="vn-cmd-main">' + esc(plain(txt($('.ag-wf-title', c)))) + '<small>' + esc(plain(txt($('.ag-wf-desc', c)))) + '</small></span></button>').join('') + '</div>';
    box.addEventListener('click', ev => {
      const b = ev.target.closest('[data-chip],[data-card]'); if (!b) return;
      const el = b.dataset.chip != null ? chips[+b.dataset.chip] : cards[+b.dataset.card];
      VN.closeSheet(); if (el) el.click();
    });
    VN.sheet('Ask about your money', box);
  }

  /* ── Cash: one picker sheet instead of a dropdown on every bank line ─── */
  const CAT_SEL = 'select.fs[onchange^="bankSetCategory"]';
  function catLabel(s){
    const o = s.options[s.selectedIndex];
    const t = o && o.value ? (o.text || '').trim() : '';
    return t || 'Choose a category';
  }
  /* The Cash page's summary tiles in plain words (text only, when it differs). */
  const TILE = { 'Runway': 'Months of cash left', 'Monthly burn': 'Losing per month', 'Monthly surplus': 'Left over per month' };
  const TILE_SUB = { 'cash ÷ net burn': 'cash ÷ monthly loss', 'not burning': 'more comes in than goes out' };
  function plainTiles(body){
    $$('.ag-stat', body).forEach(st => {
      const l = $('.ag-stat-l', st), sub = $('.ag-stat-s', st);
      const lt = l && !l.children.length ? (l.textContent || '').trim() : '';
      if (TILE[lt]) l.textContent = TILE[lt];
      const st2 = sub && !sub.children.length ? (sub.textContent || '').trim() : '';
      if (TILE_SUB[st2]) sub.textContent = TILE_SUB[st2];
    });
  }
  function paintCash(){
    const body = document.getElementById('cmd-bank-body'); if (!body) return;
    plainTiles(body);
    $$(CAT_SEL, body).forEach(s => {
      let b = s.previousElementSibling;
      if (!b || !b.classList || !b.classList.contains('vn-cmd-cat')) {
        b = document.createElement('button'); b.type = 'button'; b.className = 'vn-cmd-cat';
        b.addEventListener('click', ev => { ev.stopPropagation(); pickCat(s); });
        s.insertAdjacentElement('beforebegin', b);
      }
      const guessed = !!(s.value && s.title);
      const want = catLabel(s) + (guessed ? ' · read from the description' : '');
      if (b.textContent !== want) b.textContent = want;
      const empty = !s.value;
      if (b.classList.contains('empty') !== empty) b.classList.toggle('empty', empty);
    });
    try { tidyLedger(body); } catch(e){ console.warn('[VN money] ledger', e); }
    try { relabel(body, CASH_WORDS, CASH_RES); paintCalendar(body); } catch(e){ console.warn('[VN money] calendar', e); }
    try { agreeTiles(body); } catch(e){ console.warn('[VN money] tiles', e); }
    // Build 913: receipts belong with spending, one row at the top.
    try {
      const host = body.parentElement; if (!host) return;
      let rr = $(':scope > .vn-cmd-rrow', host);
      if (!window.vnReceipts) { if (rr) rr.remove(); return; }
      if (!rr) {
        rr = document.createElement('div'); rr.className = 'vn-list vn-cmd-rrow';
        rr.addEventListener('click', ev => { if (ev.target.closest('[data-r="add"]')) window.vnReceipts.capture(); else if (ev.target.closest('[data-r="open"]')) window.vnReceipts.open(); });
      }
      if (body.previousElementSibling !== rr) host.insertBefore(rr, body);
      const n = safe(() => window.vnReceipts.count(), 0);
      const h = '<div class="vn-row vn-cmd-row"><button type="button" class="vn-cmd-main vn-cmd-rmain" data-r="open">Receipts<small>' + (n ? n + ' saved. Each is matched to its bank line.' : 'Snap one and it’s matched to its bank line.') + '</small></button><button type="button" class="vn-cmd-ghost vn-cmd-radd" data-r="add">Add</button></div>';
      if (rr.__h !== h) { rr.__h = h; rr.innerHTML = h; }
    } catch(e){ console.warn('[VN money] receipts row', e); }
  }
  /* Build 857: the tiles said "Months of cash left: —, more comes in than
     goes out" (the past 90 days on average) right above "Cash runs out the
     week of Jan 23" (the bills and payments ahead). When the calendar has
     cash running out, the tile says how long until then, and the monthly
     figure says it's the past 90 days. Display only. */
  function agreeTiles(body){
    const d = body.__vnLo;
    $$('.ag-stat', body).forEach(st => {
      const l = $('.ag-stat-l', st), v = $('.ag-stat-v', st), sub = $('.ag-stat-s', st);
      const lt = txt(l);
      if (/^(Left over|Losing) per month$/.test(lt) && sub && !sub.children.length) {
        const t = (sub.textContent || '').replace(/^90d avg, trading only/, 'past 90 days on average, before the bills ahead');
        if (sub.textContent !== t) sub.textContent = t;
      }
      // Build 879: when the tile counts weeks to when cash runs out, its
      // label says so ("Cash lasts: About 6 weeks", not "Months of cash left").
      if ((lt === 'Months of cash left' || lt === 'Cash lasts') && d && d.neg && v && sub) {
        if (lt !== 'Cash lasts') l.textContent = 'Cash lasts';
        const wk = Math.max(0, Math.round((new Date(String(d.neg).slice(0, 10) + 'T12:00:00') - Date.now()) / (7 * 864e5)));
        const val = wk <= 1 ? 'Under 2 weeks' : wk < 13 ? 'About ' + wk + ' weeks' : 'About ' + Math.round(wk / 4.35) + ' months';
        const s2 = 'until the week of ' + shortDate(d.neg) + ', with the bills ahead';
        if (txt(v) !== val) v.textContent = val;
        if (!v.classList.contains('vn-late')) v.classList.add('vn-late');
        if (sub.textContent !== s2) sub.textContent = s2;
      } else if (lt === 'Months of cash left' && d && !d.neg && v && /^[—–-]$/.test(txt(v))) {
        // The cash calendar stays above zero for the next 90 days.
        l.textContent = 'Cash lasts';
        v.textContent = 'Past the next 90 days';
        if (sub && !sub.children.length) sub.textContent = 'with the bills and payments ahead';
      }
    });
  }
  /* Build 857: dates the classic pages print as 2026-11-18 (or with a time)
     read as Nov 18 (Nov 18, 12:45 PM), with the year only when it isn't this
     year. Text nodes only; fields and menus keep their values. */
  const ISO_RE = /\b(20\d\d)-(\d\d)-(\d\d)(?:[ T](\d\d):(\d\d))?\b/g;
  function isoNice(m, y, mo, d, h, mi){
    const dt = new Date(+y, +mo - 1, +d, h != null ? +h : 12, mi != null ? +mi : 0);
    if (isNaN(dt)) return m;
    const o = { month: 'short', day: 'numeric' }; if (+y !== new Date().getFullYear()) o.year = 'numeric';
    let out = dt.toLocaleDateString('en-US', o);
    if (h != null) out += ', ' + dt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    return out;
  }
  function niceDates(root){
    if (!root) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => {
      const p = n.parentNode; if (!p || /^(OPTION|SCRIPT|STYLE|TEXTAREA)$/.test(p.nodeName)) return NodeFilter.FILTER_REJECT;
      return /20\d\d-\d\d-\d\d/.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP; } });
    const todo = []; let n; while ((n = w.nextNode())) todo.push(n);
    todo.forEach(n => { const v = n.nodeValue.replace(ISO_RE, isoNice); if (v !== n.nodeValue) n.nodeValue = v; });
  }
  /* ── Build 772: the ledger opens on what needs sorting ──────────────────
     With the classic filter at its default (All, no category, no search),
     the bank lines show only the ones with no category, ten at a time, and
     one "Show every transaction" row brings back the classic list as drawn.
     A bank line also reads as a short name ("PayPal · Apple.com bill") with
     the bank's own text in its tooltip and in the category sheet. Display
     only: the stored description is never changed, and rows are hidden with
     a class, never removed. */
  const LG = { all: false, n: 10 };
  const BRAND = { PAYPAL: 'PayPal', SHOPIFY: 'Shopify', STRIPE: 'Stripe', 'APPLE.COM': 'Apple.com', ZELLE: 'Zelle', VENMO: 'Venmo', AMAZON: 'Amazon', GOOGLE: 'Google', ADOBE: 'Adobe', UBER: 'Uber', USPS: 'USPS', UPS: 'UPS', FEDEX: 'FedEx', DHL: 'DHL' };
  const word = (w) => BRAND[w.toUpperCase()] || (w.length <= 2 ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
  const titleCase = (t) => /[a-z]/.test(t) ? t : t.split(/(\s+)/).map(w => /\s/.test(w) ? w : word(w)).join('');
  const strip = (t) => String(t || '').replace(/\+?\d[\d\-]{5,}/g, ' ').replace(/\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/g, ' ').replace(/\b[A-Z]{2}\s+\d{3,5}\b/g, ' ')
    .replace(/\b\d{4,}\b/g, ' ').replace(/\s*#\s*/g, ' ').replace(/\s{2,}/g, ' ').trim();
  window.vnBankName = (raw) => cleanDesc(raw);   // Build 983: production links read bank lines the same way
  function cleanDesc(raw){
    const t = String(raw || '').replace(/\s+/g, ' ').trim(); if (!t) return '';
    // ACH lines: "ORIG CO NAME:PAYPAL ... CO ENTRY DESCR:PURCHASE ... IND ID:APPLE.COM BILL ..."
    if (/ORIG CO NAME:/i.test(t)) {
      const f = (k) => { const m = new RegExp(k + ':\\s*(.*?)(?=\\s+[A-Z][A-Z .#]{1,14}:|$)', 'i').exec(t); return m ? m[1].trim() : ''; };
      const name = titleCase(f('ORIG CO NAME'));
      const ind = f('IND ID'), descr = f('CO ENTRY DESCR');
      const second = ind && /[A-Za-z]{3,}/.test(ind) && !/\d{3,}/.test(ind) && !/^[A-Z]{1,3}-/.test(ind) ? ind : descr;
      return [name, second ? titleCase(second).replace(/^./, c => c.toUpperCase()) : ''].filter(Boolean).join(' · ');
    }
    let s = t.replace(/^(POS DEBIT|POS PURCHASE|DEBIT CARD PURCHASE|CHECKCARD|PURCHASE AUTHORIZED ON \S+|RECURRING PAYMENT)\s+/i, '');
    const star = /^([A-Za-z0-9.&' ]+?)\s*\*\s*(.*)$/.exec(s);
    if (star) {
      const a = titleCase(star[1].trim()), b = strip(star[2]);
      return /[A-Za-z]{3,}/.test(b) ? a + ' · ' + titleCase(b) : a;
    }
    s = strip(s);
    return s.length >= 3 ? titleCase(s) : t;
  }
  function tidyLedger(body){
    const sels = $$(CAT_SEL, body); if (!sels.length) return;
    const rows = sels.map(s => s.closest('div[style*="grid-template-columns"]')).filter(Boolean);
    if (!rows.length) return;
    // short names (the first text node of the description span)
    rows.forEach(r => {
      const sp = [...r.children].find(c => c.tagName === 'SPAN'); if (!sp) return;
      const tn = [...sp.childNodes].find(n => n.nodeType === 3); if (!tn) return;
      if (sp.dataset.vnRaw == null) sp.dataset.vnRaw = tn.nodeValue.trim();
      const raw = sp.dataset.vnRaw, nice = cleanDesc(raw) || raw;
      const want = nice + (tn.nextSibling ? ' ' : '');
      if (tn.nodeValue !== want) tn.nodeValue = want;
      if (nice !== raw && sp.title !== raw) sp.title = raw;
    });
    const f = safe(() => FIN_TX_FILTER, null);
    const plainView = !!f && !f.q && !f.cat && f.mode === 'all';
    const need = rows.filter(r => { const s = $(CAT_SEL, r); return s && !s.value; });
    const sorting = plainView && !LG.all && need.length > 0;
    const keep = sorting ? need.slice(0, LG.n) : rows;
    if (body.classList.contains('vn-cmd-sorting') !== sorting) body.classList.toggle('vn-cmd-sorting', sorting);
    rows.forEach(r => { const off = keep.indexOf(r) < 0; if (r.classList.contains('vn-cmd-txoff') !== off) r.classList.toggle('vn-cmd-txoff', off); });
    const box = rows[0].parentElement;
    let head = $(':scope > .vn-cmd-txhead', box), more = $(':scope > .vn-cmd-txmore', box);
    if (!plainView) { if (head) head.remove(); if (more) more.remove(); return; }
    if (!head) { head = document.createElement('div'); head.className = 'vn-cmd-txhead'; }
    if (rows[0].previousElementSibling !== head) rows[0].insertAdjacentElement('beforebegin', head);
    const n = unfiled();
    const ht = sorting ? (n || need.length) + ' to sort' : 'Every transaction';
    if (head.textContent !== ht) head.textContent = ht;
    if (!more) {
      more = document.createElement('button'); more.type = 'button'; more.className = 'vn-row vn-cmd-txmore';
      more.addEventListener('click', () => { const a = more.dataset.a; if (a === 'next') LG.n += 10; else if (a === 'all') LG.all = true; else { LG.all = false; LG.n = 10; } VN.schedule(); });
    }
    const last = rows[rows.length - 1];
    if (last.nextElementSibling !== more) last.insertAdjacentElement('afterend', more);
    const leftN = need.length - keep.length;
    const a = sorting ? (leftN > 0 ? 'next' : 'all') : (need.length ? 'sort' : '');
    const label = a === 'next' ? 'Show ' + Math.min(10, leftN) + ' more to sort' : a === 'all' ? 'Show every transaction' : a === 'sort' ? 'Show only the ones to sort' : '';
    if (!label) { more.remove(); return; }
    more.dataset.a = a;
    const mh = '<span>' + esc(label) + '</span><span class="vn-chev" aria-hidden="true">›</span>';
    if (more.__h !== mh) { more.__h = mh; more.innerHTML = mh; }
    // with more still to sort, a second way to see everything
    let all2 = $(':scope > .vn-cmd-txall', box);
    if (a === 'next') {
      if (!all2) { all2 = document.createElement('button'); all2.type = 'button'; all2.className = 'vn-row vn-cmd-txmore vn-cmd-txall'; all2.innerHTML = '<span>Show every transaction</span><span class="vn-chev" aria-hidden="true">›</span>'; all2.addEventListener('click', () => { LG.all = true; VN.schedule(); }); }
      if (more.nextElementSibling !== all2) more.insertAdjacentElement('afterend', all2);
    } else if (all2) all2.remove();
  }
  function pickCat(sel){
    if (!sel || !sel.isConnected) return;
    const row = sel.closest('div[style*="grid-template-columns"]');
    const dsp = row ? [...row.children].find(c => c.tagName === 'SPAN') : null;
    const what = dsp ? (dsp.dataset.vnRaw || txt(dsp)) : '';
    const box = document.createElement('div');
    box.innerHTML = (what ? '<div class="vn-cmd-note2">' + esc(what) + '</div>' : '')
      + '<div class="vn-list">' + [...sel.options].map((o, i) => '<button type="button" class="vn-row' + (i === sel.selectedIndex ? ' on' : '') + '" data-i="' + i + '">'
        + '<span>' + esc(o.value ? o.text : 'No category') + '</span>' + (i === sel.selectedIndex ? '<span class="vn-cmd-chk" aria-hidden="true">✓</span>' : '') + '</button>').join('') + '</div>';
    box.addEventListener('click', ev => {
      const b = ev.target.closest('[data-i]'); if (!b) return;
      const i = +b.dataset.i; VN.closeSheet();
      if (!sel.isConnected || i === sel.selectedIndex) return;
      sel.selectedIndex = i;
      sel.dispatchEvent(new Event('change', { bubbles: true }));   // runs the row's own bankSetCategory
      VN.schedule();
    });
    VN.sheet('Category', box);
  }
  const moreBtn = (re) => $$('#cmd-bank-body .fin-more-menu button').find(b => re.test(txt(b))) || null;
  const onCash = () => section() === 'cmd-bank';
  const cashMore = (label, re) => ({ label, when: () => onCash() && !!moreBtn(re), go: () => { const b = moreBtn(re); if (b) b.click(); } });

  /* ── Build 780: plain words, by exact text (display only) ───────────────
     Only whole text nodes that match exactly are swapped, inside the
     classic section they belong to, so user data (names, categories, plan
     text) is never touched. Idempotent: no new text is itself a key. */
  function relabel(root, map, res){
    if (!root) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const todo = [];
    let n; while ((n = w.nextNode())) {
      const v = n.nodeValue, t = v.trim(); if (!t) continue;
      if (Object.prototype.hasOwnProperty.call(map, t)) { todo.push([n, v.replace(t, map[t])]); continue; }
      if (res) for (const r of res) { if (r[0].test(v)) { todo.push([n, v.replace(r[0], r[1])]); break; } }
    }
    todo.forEach(([n, v]) => { if (n.nodeValue !== v) n.nodeValue = v; });
  }
  const CASH_WORDS = { 'Uncategorized': 'Not sorted', 'Owed (cards + loans)': 'Owed on cards and loans', 'Cash calendar · next 90 days': 'Cash calendar, next 90 days',
    'Dated items': 'Bills and payments with a date', 'Not yet categorized': 'Not sorted yet' };
  const CASH_RES = [[/\bthe CFO agent real expenses, burn, and runway\b/, 'Money your real spending and how many months of cash you have left'],
    [/^\s*Tick rows to set a category on several at once — or just tell the CFO in chat,/, 'Tick rows to set a category on several at once, or ask Enigma in plain words,']];
  function calHead(){ return $$('#cmd-bank-body .ag-sec-head').find(h => /^Cash calendar/.test(txt(h))) || null; }
  /* "12-11" reads "Dec 11" in the calendar (its weeks start today, so a
     month earlier than this one is next year). */
  function mdNice(md){
    const m = /^(\d{2})-(\d{2})$/.exec(md); if (!m) return md;
    const now = new Date(), mo = +m[1];
    const y = now.getFullYear() + (mo < now.getMonth() + 1 ? 1 : 0);
    return shortDate(y + '-' + m[1] + '-' + m[2]);
  }
  function paintCalendar(body){
    const h = calHead(); if (!h) return;
    const box = h.nextElementSibling;
    if (box) {
      if (!box.classList.contains('vn-cmd-calbox')) box.classList.add('vn-cmd-calbox');
      $$('td, span', box).forEach(el => {
        if (el.children.length) return;
        const t = (el.textContent || '').trim();
        if (el.dataset.vnMd == null && /^\d{2}-\d{2}$/.test(t)) el.dataset.vnMd = t;
        if (el.dataset.vnMd != null) { const want = mdNice(el.dataset.vnMd); if (el.textContent !== want) el.textContent = want; }
      });
    }
    // A short way to it near the top: the lowest point of the same 90 days.
    const stats = $(':scope > .ag-stats', body); if (!stats) return;
    const first = body.firstElementChild;
    if (!first.__vnCal) {
      first.__vnCal = true;
      body.__vnLo = safe(() => { const c = finCashCalendar(90); const neg = (c.weeks || []).findIndex(w => w.endCash < 0); return { lo: lowest(c), neg: neg >= 0 ? c.weeks[neg].start : '' }; }, null);
    }
    const d = body.__vnLo;
    let row = $(':scope > .vn-cmd-calrow', body);
    if (!d || !d.lo) { if (row) row.style.display = 'none'; return; }
    if (!row) {
      row = document.createElement('button'); row.type = 'button'; row.className = 'vn-row vn-cmd-calrow';
      row.addEventListener('click', () => { const hh = calHead(); if (hh) hh.scrollIntoView({ block: 'start', behavior: 'smooth' }); });
    }
    if (row.style.display) row.style.display = '';
    if (stats.nextElementSibling !== row) stats.insertAdjacentElement('afterend', row);
    const lo = 'Lowest ' + money(d.lo.endCash) + ', ' + weekOf(d.lo);
    const t = d.neg ? 'Cash runs out the week of ' + shortDate(d.neg) + '. ' + lo : lo;
    const html = '<span class="vn-cmd-main">Next 90 days<small' + (d.neg || d.lo.endCash < 0 ? ' class="vn-late"' : '') + '>' + esc(t + '.') + '</small></span><span class="vn-cmd-calgo">Cash calendar</span><span class="vn-cmd-chev" aria-hidden="true">›</span>';
    if (row.__h !== html) { row.__h = html; row.innerHTML = html; }
  }

  /* ── Profit (the classic P&L) and Plan, in plain words ────────────────── */
  const PL_WORDS = {
    'Revenue YTD': 'Sales this year', 'Real COGS YTD': 'Cost of goods this year', 'landed cost × units sold': 'what the items sold cost to make and ship',
    'Operating expense YTD': 'Running costs this year', 'Operating YTD': 'Profit or loss this year', 'Operating YTD, before COGS': 'Profit or loss, before cost of goods',
    'revenue − COGS − operating expense': 'sales, minus cost of goods and running costs', 'revenue − operating expense; cost of goods not counted': 'sales minus running costs; cost of goods not counted',
    'P&L — this year': 'Profit and loss this year', 'Accounts receivable — open invoices': 'Who owes us', 'Pipeline — not yet revenue': 'Quotes, not sales yet',
    'Style profitability — needs Shopify': 'Profit by product (needs Shopify)', 'Style profitability': 'Profit by product',
    'DTC revenue': 'Online store sales', 'Booked this year': 'Wholesale booked', 'Wholesale collected': 'Wholesale paid to us',
    'Operating expense': 'Running costs', 'Operating': 'Profit or loss', 'Operating, before cost of goods': 'Profit or loss, before cost of goods', 'Not yet categorized': 'Not sorted yet'
  };
  const PL_RES = [[/ is still uncategorized, so operating is flattered by up to that much\. File it in Cash →/, ' isn’t sorted yet, so the profit figure may look better than it is by up to that much. Sort it in Spending ›'],
    [/· left out of operating until filed in Cash/, '· left out until sorted in Spending'], [/still open — see AR below$/, 'still open, see Who owes us']];
  const PLAN_WORDS = {
    'Money Watch': 'Money alerts', 'Runway floor': 'Months of cash, at least', 'Burn spike': 'Spending jump', '30d spend above the 90d average': 'Last 30 days above the 90-day average',
    'Margin floor': 'Lowest margin', 'Flag styles under this wholesale margin': 'Flag products under this wholesale margin',
    'Uncategorized limit': 'Unsorted limit', 'Warn that burn is an estimate past': 'Warn that spending is a guess past',
    'Surface money alerts in Today + morning push': 'Show money alerts in Today and the morning notification',
    'Write a weekly money brief (once a week, automatically)': 'Write a money summary once a week'
  };
  const PLAN_RES = [[/^\s*Alerts join your Today brief and the 7 AM push, so you hear about money without going looking\. Set the lines that matter to you — nothing here is a default opinion about your business\.\s*$/, 'Alerts show in Today and in the 7 AM notification. Set the lines that matter to you.'],
    [/^(\s*)The CFO builds a month-by-month plan from your live data — revenue by channel, COGS from real landed costs,/, '$1The assistant builds a month-by-month plan from your live numbers: sales by channel, cost of goods from real product costs,']];
  /* Build 913: cost of goods worked from rough costs (no cost sheet, the
     product's own guess) reads as an estimate, as product margins do (881). */
  function roughShare(){
    const ss = ((window.STATE || {}).styles || []).filter(s => s && s.status !== 'archived' && parseFloat(s.retail) > 0);
    if (!ss.length || typeof VN.roughCost !== 'function') return 0;
    return ss.filter(s => { try { return VN.roughCost(s); } catch(e){ return false; } }).length / ss.length;
  }
  function paintPL(){
    const b = document.getElementById('cmd-money-body'); if (!b) return;
    const est = roughShare() > 0.5;
    relabel(b, Object.assign({}, PL_WORDS, est ? { '· landed × units sold': '· an estimate, from rough costs', '· landed × order units': '· an estimate, from rough costs' }
      : { '· landed × units sold': '· what the items sold cost to make', '· landed × order units': '· what the orders cost to make' }), PL_RES);
    const host = b.parentElement; if (!host) return;
    let lede = $(':scope > .vn-cmd-lede', host);
    if (!lede) { lede = document.createElement('div'); lede.className = 'vn-cmd-lede'; lede.innerHTML = 'What came in, what it cost and what is left, this year. <small>Also called P&amp;L.</small>'; }
    if (b.previousElementSibling !== lede) host.insertBefore(lede, b);
  }
  /* Build 857: Plan was four tools on one long page (a financial plan, the
     alerts, goals and a budget) under a row of jump buttons. Now it opens on
     a list of the four, each with where it stands; tap one and it shows
     alone, with "‹ Plan" to go back (rule 1, one screen one job; rule 3,
     list then one view). Which part is open is view state only. */
  const PLAN = { v: null };
  function planParts(){
    // Tag the plan body's two parts (Financial plan, Money alerts) on every
    // paint, since the classic page redraws itself after each change.
    const b = document.getElementById('cmd-plan-body'); if (!b) return;
    let part = 'plan';
    Array.from(b.children).forEach(el => {
      if (el.classList.contains('ag-sec-head') && /money (watch|alerts)/i.test(txt(el))) part = 'watch';
      if (el.dataset.vnPart !== part) el.dataset.vnPart = part;
    });
  }
  function planRows(){
    const ST = window.STATE || {};
    const job = ST.finPlanJob || null, fp = ST.finPlan || null;
    let plan, late = false;
    if (job && job.status === 'running') plan = 'Being built now';
    else if (fp && fp.at) plan = 'Built ' + niceDate(String(fp.at).slice(0, 10)) + (fp.plan && fp.plan.horizon_months ? ', ' + fp.plan.horizon_months + ' months ahead' : '');
    else if (job && job.status === 'error') { plan = 'The last try, ' + niceDate(String(job.at || '').slice(0, 10)) + ', didn’t finish'; late = true; }
    else plan = 'Not built yet';
    const cfg = safe(() => finWatchCfg(), null);
    const watch = !cfg ? '' : cfg.on === false ? 'Off' : 'Alert under ' + money(cfg.cashFloor) + ' or ' + cfg.runwayMo + ' months of cash';
    const goals = safe(() => revGetGoals(), []) || [];
    let bud = 0; safe(() => { const d = JSON.parse(localStorage.getItem('venia_budget') || '{}') || {}; Object.values(d).forEach(r => { bud += parseFloat(r && r.budget) || 0; }); return 1; }, 0);
    return [
      { k: 'plan', t: 'Financial plan', s: plan, late },
      { k: 'watch', t: 'Money alerts', s: watch },
      { k: 'goals', t: 'Goals', s: goals.length ? goals.length + ' goal' + (goals.length === 1 ? '' : 's') : 'None yet' },
      { k: 'budget', t: 'Budget', s: bud ? money(bud) + ' a month for marketing' : 'Not set yet' }
    ];
  }
  function paintPlan(sc){
    const b = document.getElementById('cmd-plan-body'); if (!b) return;
    relabel(b, PLAN_WORDS, PLAN_RES);
    planWords(b);
    planParts();
    const host = b.parentElement; if (!host) return;
    const old = $(':scope > .vn-cmd-jump', host); if (old) old.remove();
    let box = $(':scope > .vn-cmd-plist', host);
    if (!box) {
      box = document.createElement('div'); box.className = 'vn-cmd-plist';
      box.addEventListener('click', ev => {
        const r = ev.target.closest('[data-p]'); if (!r) return;
        PLAN.v = r.dataset.p === 'list' ? null : r.dataset.p;
        VN.schedule();
        try { (document.getElementById('cp-screen-cmd') || document.documentElement).scrollIntoView({ block: 'start' }); window.scrollTo(0, 0); } catch(e){}
      });
    }
    if (b.previousElementSibling !== box) host.insertBefore(box, b);
    const v = PLAN.v || 'list';
    if (sc && sc.dataset.vnPlan !== v) sc.dataset.vnPlan = v;
    let html;
    if (!PLAN.v) {
      html = '<p class="vn-cmd-plede">Plan ahead, one part at a time.</p><div class="vn-list">' + planRows().map(r =>
        '<button type="button" class="vn-row" data-p="' + r.k + '"><span class="vn-cmd-main">' + esc(r.t)
        + '<small' + (r.late ? ' class="vn-late"' : '') + '>' + esc(r.s) + '</small></span><span class="vn-cmd-chev" aria-hidden="true">›</span></button>').join('') + '</div>';
    } else {
      html = '<button type="button" class="vn-cmd-pback" data-p="list">‹ Plan</button>';
    }
    if (box.__h !== html) { box.__h = html; box.innerHTML = html; }
  }
  /* The plan's own words, plainly (the classic text, replaced in place). */
  function planWords(b){
    $$('div', b).forEach(d => {
      if (d.__vnW || d.children.length > 1) return;
      const t = txt(d);
      if (/adversarial self-review/i.test(t)) { d.__vnW = 1; d.textContent = 'Enigma builds a month-by-month plan from your sales, product costs and bank spending, then checks its own sums before you see it. It runs on the server, so you can close the app while it works.'; }
      else if (/^Four passes:/.test(t) || /Four passes: baseline analysis/.test(t)) { d.__vnW = 1; d.textContent = 'This takes a few minutes and runs on the server, so you can close the app. You’ll get a notification when it’s ready.'; }
      else if (/^Last run failed — /.test(t)) {
        d.__vnW = 1;
        const job = (window.STATE || {}).finPlanJob || {};
        const day = job.at ? niceDate(String(job.at).slice(0, 10)) : '';
        d.textContent = 'The last try' + (day ? ', on ' + day + ',' : '') + ' didn’t finish. Build the plan to try again.';
      }
    });
    $$('button', b).forEach(x => { if (/^Build the plan\s*→$/.test(txt(x))) { x.textContent = 'Build the plan'; x.classList.add('vn-cmd-pbuild'); } });
    const g = document.getElementById('cmd-revenue');
    if (g) relabel(g, GOAL_WORDS, null);
  }
  const GOAL_WORDS = { 'Set targets, track progress, get AI-recommended next moves.': 'What you’re aiming for, and how far along each goal is.',
    '▶ AI Next Moves': 'Suggest next moves', 'Set / Update Goal': 'Add or change a goal', 'AI Revenue Strategy': 'Suggested next moves' };

  /* ── Build 913: sort spending one at a time ─────────────────────────────
     Keeter Dec 13: relook at Money with the guiding principles. Each bank
     line not sorted yet, newest first, one at a time: what it was, the
     category its payee was given before (if any) as one button, the other
     categories, Skip. A pick is the classic bankSetCategory for that one
     line, exactly as the Spending list's own picker does; the last pick can
     be undone. Nothing is filed in bulk. */
  const SORT = { skip: new Set(), last: null };
  function sortQueue(){
    return ((window.STATE || {}).finTxns || []).filter(t => t && t.status !== 'void' && !SORT.skip.has(t.id) && !safe(() => finTxnCat(t), ''))
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  }
  function suggestFor(t){
    const k = safe(() => finMerchantKey(t.desc), ''); if (!k) return '';
    const n = {};
    // Build 1091: only this payee's lines going the same way count, so money
    // going out is never suggested as Income because the payee usually pays in.
    const out = (t.amount || 0) < 0;
    ((window.STATE || {}).finTxns || []).forEach(x => {
      if (!x || x === t || x.status === 'void') return;
      if (((x.amount || 0) < 0) !== out) return;
      const c = safe(() => finTxnCat(x), ''); if (!c) return;
      if (safe(() => finMerchantKey(x.desc), '') !== k) return;
      n[c] = (n[c] || 0) + 1;
    });
    const best = Object.keys(n).sort((a, b) => n[b] - n[a])[0] || '';
    return best ? { c: best, n: n[best] } : '';
  }
  const catL = c => safe(() => finCatLabel(c), c);
  // The bank account's own name ("Chase ••1234"), never its connection id.
  const acctName = id => {
    const a = (((window.STATE || {}).finBank || {}).accounts || []).find(x => x && x.id === id);
    if (a) return safe(() => bankAcctLabel(a), a.name || '');
    return /^fca_/.test(String(id || '')) ? '' : String(id || '');
  };
  function sorterHTML(){
    const q = sortQueue(), t = q[0];
    let h = '';
    if (SORT.last) h += '<div class="vn-cmd-sortlast"><span>' + esc(SORT.last.what + ': ' + catL(SORT.last.cat)) + '</span><button type="button" class="vn-cmd-link" data-s="undo">Undo</button></div>';
    if (!t) return h + '<div class="vn-cmd-sortdone"><b>Nothing left to sort</b><small>' + (SORT.skip.size ? SORT.skip.size + ' skipped for now.' : 'Every bank line has a category.') + '</small></div>';
    const amt = t.amount || 0;
    const sug = suggestFor(t);
    const cats = safe(() => finAllCats(), []).filter(c => !sug || c !== sug.c);
    h += '<p class="vn-cmd-sortn">' + q.length.toLocaleString() + ' left to sort</p>'
      + '<div class="vn-cmd-sortcard"><b>' + esc(t.desc || 'Bank line') + '</b><small>' + esc([niceDate(t.date), acctName(t.acct)].filter(Boolean).join(' · ')) + '</small>'
      + '<span class="vn-cmd-sortamt' + (amt < 0 ? '' : ' in') + '">' + esc((amt < 0 ? '−' : '+') + money(Math.abs(amt))) + '</span></div>'
      + (sug ? '<button type="button" class="vn-pri vn-cmd-sortsug" data-c="' + esc(sug.c) + '">' + esc(catL(sug.c)) + '</button><p class="vn-cmd-sorthint">Suggested: this payee was ' + esc(catL(sug.c)) + ' ' + (sug.n === 1 ? 'once' : sug.n + ' times') + ' before.</p>' : '')
      + '<div class="vn-cmd-sortcats">' + cats.map(c => '<button type="button" data-c="' + esc(c) + '">' + esc(catL(c)) + '</button>').join('') + '</div>'
      + '<button type="button" class="vn-cmd-link vn-cmd-sortskip" data-s="skip">Skip for now</button>';
    return h;
  }
  function sorter(){
    if (!has('bankSetCategory')) { if (has('finReviewOpen')) finReviewOpen(); return; }
    SORT.last = null;
    const body = VN.sheet('Sort spending', '<div class="vn-cmd-sort">' + sorterHTML() + '</div>');
    const w = body.closest('.vn-sheet') || body;
    const box = $('.vn-cmd-sort', w);
    const redraw = () => { if (box) box.innerHTML = sorterHTML(); };
    w.addEventListener('click', ev => {
      const c = ev.target.closest('[data-c]'), s2 = ev.target.closest('[data-s]');
      if (c && box && box.contains(c)) {
        const t = sortQueue()[0]; if (!t) return;
        bankSetCategory(t.id, c.dataset.c);
        if (safe(() => finTxnCat(t), '') === c.dataset.c) SORT.last = { id: t.id, cat: c.dataset.c, what: (t.desc || 'Bank line').slice(0, 40) };
        redraw(); VN.schedule(); return;
      }
      if (!s2 || !box || !box.contains(s2)) return;
      if (s2.dataset.s === 'skip') { const t = sortQueue()[0]; if (t) SORT.skip.add(t.id); redraw(); return; }
      if (s2.dataset.s === 'undo' && SORT.last) {
        const id = SORT.last.id; SORT.last = null;
        window.__lastCatSet = null;   // the classic guard against a stray clear within 600 ms
        bankSetCategory(id, '');
        redraw(); VN.schedule();
      }
    });
  }
  VN.moneySort = () => sorter();

  /* ── Build 1000: Today's one cash line ─────────────────────────────────
     The same 90-day cash calendar (finCashCalendar) and floor (finWatchCfg)
     that the Cash page's "Next 90 days" row and the "Cash lasts" tile read.
     No bank connected (so no forecast): null, and Today shows nothing.
     Read only; worked out at most once a minute, or when the bank lines,
     the last sync or the floor change. open() goes to Cash with the
     calendar in view. Whether Money is on for this person is Today's check
     (veniaModOn('money')), as for its other Money rows. */
  let cashMemo = null;
  function cashLine(){
    if (!has('finCashCalendar') || !has('finBankData')) return null;
    const S = window.STATE || {}, fb = S.finBank || {};
    const floor = safe(() => finWatchCfg().cashFloor || 0, 0);
    const key = [new Date().toDateString(), (S.finTxns || []).length, fb.lastSync || '', (fb.accounts || []).length, floor].join('|');
    if (cashMemo && cashMemo.key === key && Date.now() - cashMemo.at < 60000) return cashMemo.v;
    let v = null;
    const bk = safe(() => finBankData(), null);
    const c = bk && bk.connected ? safe(() => finCashCalendar(90), null) : null;
    if (c && Array.isArray(c.weeks) && c.weeks.length) {
      const neg = c.weeks.find(w => w.endCash < 0), lo = lowest(c);
      const sub = 'Lowest ' + money(lo.endCash) + (lo.i < 0 ? ' today' : ', ' + weekOf(lo));
      if (neg) v = { text: 'Cash runs out the week of ' + shortDate(neg.start), sub, tone: 'bad' };
      else if (c.floorBreach) v = { text: 'Cash dips below ' + money(floor) + ' the week of ' + shortDate(c.floorBreach.start), sub, tone: 'warn' };
      else v = { text: floor > 0 ? 'Cash stays above ' + money(floor) + ' for 90 days' : 'Cash lasts past the next 90 days', sub, tone: '' };
    }
    cashMemo = { key, at: Date.now(), v };
    return v;
  }
  function openCash(){
    // Money opens on the page asked for (home() reads VN.__cmdOpen once).
    if (VN.current && VN.current() === 'cmd') show('cmd-bank');
    else {
      VN.__cmdOpen = 'cmd-bank';
      try { if (has('cmdGoMoney')) cmdGoMoney(); else if (has('cpGoto')) cpGoto('cmd'); } catch(e){ console.warn('[VN money] open cash', e); }
    }
    // Then the cash calendar in view, once the page has drawn it.
    let n = 0;
    const look = () => { const h = section() === 'cmd-bank' && calHead(); if (h) h.scrollIntoView({ block: 'start', behavior: 'smooth' }); else if (++n < 25) setTimeout(look, 300); };
    setTimeout(look, 450);
  }
  VN.moneyCash = { line: cashLine, open: openCash };

  /* ── the one main action ──────────────────────────────────────────────── */
  /* Build 794: "Receipt" sits beside the main action on every Money page, so
     a receipt can be snapped the moment it's in hand. */
  function receiptBtn(act){
    // Wrapped, so the frame's one-action rule leaves it showing.
    let w = $(':scope > .vn-cmd-rcpt-w', act);
    if (!window.vnReceipts) { if (w) w.remove(); return; }
    if (!w) {
      w = document.createElement('span'); w.className = 'vn-cmd-rcpt-w';
      const r = document.createElement('button'); r.type = 'button'; r.className = 'ag-btn ag-btn-ghost ag-btn-sm vn-cmd-rcpt';
      r.textContent = 'Add receipt'; r.title = 'Snap or upload a receipt; it is read, itemized and matched to its bank line';
      r.addEventListener('click', () => window.vnReceipts.capture());
      w.appendChild(r);
      act.insertBefore(w, act.firstChild);
    }
  }
  function primary(act){
    receiptBtn(act);
    const n = unfiled();
    let b = $(':scope > .vn-cmd-file', act);
    if (!n) { if (b) b.remove(); return null; }
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.className = 'ag-btn ag-btn-primary ag-btn-sm vn-cmd-file';
      b.title = 'Sort each bank line, one at a time, with a suggested category';
      b.addEventListener('click', () => sorter());
      act.insertBefore(b, $(':scope > .vn-cmd-rcpt-w', act) || act.firstChild);
    }
    const t = 'Sort ' + n.toLocaleString() + ' transaction' + (n === 1 ? '' : 's');
    if (b.textContent !== t) b.textContent = t;
    return b;
  }

  /* The classic bodies re-render on their own (a category change, a sync);
     follow them so the next-design parts come back at once. */
  let watched = false;
  function watch(){
    if (watched) return;
    const a = document.getElementById('cmd-bank-body'), b = classicBody();
    if (!a || !b) return;
    watched = true;
    const mo = new MutationObserver(() => VN.schedule());
    mo.observe(a, { childList: true }); mo.observe(b, { childList: true });
  }

  function after(sc){
    if (!sc) return;
    watch();
    const s = section();
    if (sc.dataset.vnCmd !== s) sc.dataset.vnCmd = s;
    if (s === 'cmd-cfo') paintOverview();
    if (s === 'cmd-bank') paintCash();
    if (s === 'cmd-money') paintPL();
    if (s === 'cmd-plan') paintPlan(sc); else if (PLAN.v) PLAN.v = null;
    try { niceDates(sc); } catch(e){ console.warn('[VN money] dates', e); }
  }

  VN.module('cmd', {
    title: 'Money',
    views: [
      { label: 'Overview', nav: "'cmd-cfo'", also: ["'cmd-overview'"] },
      { label: 'Spending', nav: "'cmd-bank'" },
      { label: 'Profit', nav: "'cmd-money'" }
    ],
    more: [
      { label: 'Sync bank', when: () => has('bankSyncTxns') && safe(() => finBankData().connected, false), go: () => bankSyncTxns() },
      cashMore('Refresh balances', /refresh balances/i),
      cashMore('Add an account', /add an account/i),
      cashMore('Import a statement', /import a statement/i),
      cashMore('Export the ledger', /export the ledger/i),
      cashMore('Manage categories', /manage categories/i),
      cashMore('Sort them with the assistant', /ask the cfo/i),
      { label: 'Ask about your money', when: () => !!$('#cmd-cfo-body .ag-wf'), go: cfoSheet },
      { label: 'Connect your bank', when: () => has('bankConnect') && !bankOn(), go: connectBank },
      /* Build 794: receipts for expensing (receipts.js). */
      { label: 'Add a receipt', when: () => !!window.vnReceipts, go: () => window.vnReceipts.capture() },
      { get label(){ const n = window.vnReceipts ? window.vnReceipts.count() : 0; return 'Receipts' + (n ? ' (' + n + ')' : ''); }, when: () => !!window.vnReceipts, go: () => window.vnReceipts.open() },
      { head: 'Pages' },
      /* Build 913: the plan, alerts, goals and budget, one page from "…". */
      { label: 'Plan ahead: plan, alerts, goals, budget', nav: "'cmd-plan'" },
      { label: 'Past summaries and plans', nav: "'cmd-briefs'" },
      { label: 'Online orders', nav: "'cmd-orders'" }
    ],
    primary,
    // Money opens on Overview, unless another screen asked for a page (Sales
    // opens "Online orders" this way; VN.__cmdOpen is read once, then cleared).
    home(){
      const want = VN.__cmdOpen || 'cmd-cfo'; VN.__cmdOpen = null;
      setTimeout(() => { if (section() !== want) { const n = navEl(want); if (want === 'cmd-cfo' || !n) show('cmd-cfo'); else n.click(); } VN.schedule(); }, 200);
    },
    after
  });
})();
