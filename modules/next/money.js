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
  let cache = null;   // read once per classic render of #cmd-cfo-body
  function read(body){
    const stats = $$(':scope > .ag-stats .ag-stat', body).map(s => ({
      l: txt($('.ag-stat-l', s)), v: txt($('.ag-stat-v', s)), s: txt($('.ag-stat-s', s)),
      neg: /^[-−]/.test(txt($('.ag-stat-v', s)))
    }));
    const note = $(':scope > div[onclick*="cmd-bank"]', body);
    const fold = $(':scope > .fin-brief-fold', body);
    let brief = null;
    if (fold) {
      const b = $('button', fold);
      const head = $('.micro-label', fold);
      const bodyTxt = [...fold.querySelectorAll('div')].filter(d => !d.querySelector('div,button') && d !== head).map(txt).filter(Boolean)[0] || '';
      brief = { title: head ? txt(head).replace(/\s*·\s*unread$/i, '') : 'Money brief', unread: head ? /unread/i.test(txt(head)) : false,
        text: bodyTxt, stale: !head, btn: b ? txt(b) : '', disabled: !!(b && b.disabled) };
    }
    const wHead = $$(':scope > .ag-sec-head', body).find(h => /watching/i.test(txt(h)));
    const alerts = wHead && wHead.nextElementSibling ? $$(':scope > div', wHead.nextElementSibling).map(d => {
      const sp = $$('span', d); return { text: txt(sp[1] || d), high: /red/.test((sp[0] && sp[0].getAttribute('style')) || '') };
    }) : [];
    const ar = safe(() => cmdMoneyData().arOpen, []) || [];
    const bk = safe(() => finBankData(), null);
    return { stats, note: note ? txt(note).replace(/^⚠\s*/, '').replace(/\s*→\s*$/, '') : '', brief, alerts, ar,
      connected: !!(bk && bk.connected),
      sync: bk && bk.connected ? String(bk.lastSync || '').slice(0, 10) : null };
  }
  const daysAgo = (iso) => { const d = new Date(String(iso).slice(0, 10) + 'T00:00:00'); return isNaN(d) ? null : Math.round((Date.now() - d) / 86400000); };
  const niceDate = (iso) => safe(() => veniaDate(iso), String(iso || ''));

  function overviewHTML(c){
    const cash = c.stats[0], ops = c.stats[3], po = c.stats[2], arT = c.stats[1];
    let h = '';
    if (cash && !c.connected) {
      // No bank yet: no figure to show, one way to connect, no forecast alarm.
      h += '<div class="vn-cmd-hero vn-cmd-hero-off"><span class="vn-cmd-hl">Cash on hand</span>'
        + '<span class="vn-cmd-sub">Connect your bank to see your cash, what you spend and how many months of cash you have left. Read-only: nothing here can move money.</span></div>'
        + '<button type="button" class="vn-cmd-connect" data-act="connect">Connect your bank</button>';
    } else if (cash) {
      h += '<button type="button" class="vn-cmd-hero" data-go="cmd-bank"><span class="vn-cmd-hl">Cash on hand</span>'
        + '<span class="vn-cmd-big' + (cash.neg ? ' neg' : '') + '">' + esc(cash.v) + '</span>'
        + '<span class="vn-cmd-sub">' + esc(plain(cash.s)) + '</span></button>';
    }
    if (c.sync) {
      const n = daysAgo(c.sync);
      h += '<div class="vn-cmd-sync' + (n != null && n > 2 ? ' old' : '') + '">'
        + esc('Bank synced ' + niceDate(c.sync) + (n != null && n > 2 ? ', ' + n + ' days ago' : ''))
        + ' · <button type="button" class="vn-cmd-link" data-act="sync">Sync</button></div>';
    }
    if (c.note && c.connected) h += '<button type="button" class="vn-cmd-note" data-go="cmd-bank"><span>' + esc(plain(c.note)) + '</span><span class="vn-cmd-chev" aria-hidden="true">›</span></button>';

    // This week: the brief folded to one row, then what the watch flags.
    const rows = [];
    if (c.brief) {
      rows.push('<div class="vn-row vn-cmd-row">'
        + '<div class="vn-cmd-main">' + esc(c.brief.stale ? 'This week’s brief is out of date' : c.brief.title)
        + (c.brief.unread ? ' <span class="vn-cmd-dot" aria-label="unread"></span>' : '')
        + '<small>' + esc(plain(c.brief.stale ? c.brief.text.replace(/^The money brief for the week of [^:]+ is out of date:\s*/i, '') : c.brief.text)) + '</small></div>'
        + (c.brief.btn ? '<button type="button" class="vn-cmd-pill" data-act="brief"' + (c.brief.disabled ? ' disabled' : '') + '>' + esc(/read/i.test(c.brief.btn) ? 'Read' : c.brief.btn) + '</button>' : '')
        + '</div>');
    }
    c.alerts.forEach((a, i) => {
      if (c.sync && /^bank data from/i.test(a.text)) return;   // said once, above
      rows.push('<div class="vn-row vn-cmd-row" role="button" tabindex="0" data-alert="' + i + '"><div class="vn-cmd-main' + (a.high ? ' vn-late' : '') + '">' + esc(cap(plain(a.text))) + '</div><span class="vn-cmd-chev" aria-hidden="true">›</span></div>');
    });
    if (rows.length) h += '<h3 class="vn-cmd-sec">This week</h3><div class="vn-list">' + rows.join('') + '</div>';
    let r = '';

    // Who owes us: open receivables, oldest first, then one Draft chase emails row.
    if (c.ar.length) {
      r += '<h3 class="vn-cmd-sec">Who owes us' + (arT && c.ar.every(a => String(a.currency || 'USD').toUpperCase() === 'USD') ? ' <span class="vn-cmd-secn">' + esc(arT.v) + '</span>' : '') + '</h3><div class="vn-list">'
        + c.ar.map(a => {
          const amt = String(a.currency || 'USD').toUpperCase() !== 'USD' ? safe(() => slMoney(a.openNative, a.currency), '') : safe(() => veniaMoney(Math.round(a.open), { cents: 'auto' }), '$' + Math.round(a.open));
          const when = a.days > 0 ? a.days + ' days over' : a.days === 0 ? 'due today' : 'due in ' + (-a.days) + ' days';
          return '<div class="vn-row vn-cmd-row" role="button" tabindex="0" data-order="' + esc(a.id) + '">'
            + '<div class="vn-cmd-main">' + esc(a.account || 'Account') + '<small>' + esc(['#' + a.id, a.label ? a.label.toLowerCase() : '', when].filter(Boolean).join(' · ')) + '</small></div>'
            + '<span class="vn-cmd-amt' + (a.days > 30 ? ' vn-late' : '') + '">' + esc(amt) + '</span>'
            + '</div>';
        }).join('')
        // The classic AR Chase card drafts chase emails for EVERY open invoice,
        // so it is one action for the list, not a button on each row. Nothing is sent.
        + '<div class="vn-row vn-cmd-row" role="button" tabindex="0" data-act="chase"><div class="vn-cmd-main">Draft chase emails<small>For every open invoice. Nothing is sent.</small></div><span class="vn-cmd-chev" aria-hidden="true">›</span></div>'
        + '</div>';
    }

    // The year, as rows that open the page that explains each figure.
    const yr = [];
    if (ops) yr.push('<div class="vn-row vn-cmd-row" role="button" tabindex="0" data-go="cmd-money"><div class="vn-cmd-main">' + esc(plain(ops.l)) + '<small>' + esc(plain(ops.s)) + '</small></div><span class="vn-cmd-amt' + (ops.neg ? ' vn-late' : '') + '">' + esc(ops.v) + '</span><span class="vn-cmd-chev" aria-hidden="true">›</span></div>');
    if (po) yr.push('<div class="vn-row vn-cmd-row" role="button" tabindex="0" data-go="cmd-plan"><div class="vn-cmd-main">' + esc(plain(po.l)) + '<small>' + esc(plain(po.s)) + '</small></div><span class="vn-cmd-amt">' + esc(po.v) + '</span><span class="vn-cmd-chev" aria-hidden="true">›</span></div>');
    if (yr.length) r += '<h3 class="vn-cmd-sec">This year</h3><div class="vn-list">' + yr.join('') + '</div>';
    if (!h && !r) return '<div class="vn-cmd-quiet">Money is still loading.</div>';
    // Two columns on a wide desktop: cash and the week, then who owes us and the year.
    return '<div class="vn-cmd-cols"><div class="vn-cmd-col">' + h + '</div><div class="vn-cmd-col">' + r + '</div></div>';
  }

  function classicBody(){ return document.getElementById('cmd-cfo-body'); }
  function chaseCard(){ return $$('#cmd-cfo-body .ag-wf').find(w => /AR Chase List/i.test(txt($('.ag-wf-title', w)))) || null; }
  function wireOverview(p){
    if (p.__vnWired) return; p.__vnWired = true;
    const act = (ev) => {
      const t = ev.target;
      const a = t.closest('[data-act]');
      const body = classicBody();
      if (a) {
        ev.stopPropagation();
        const k = a.dataset.act;
        if (k === 'sync' && has('bankSyncTxns')) bankSyncTxns();
        else if (k === 'brief') { const b = body && $(':scope > .fin-brief-fold button', body); if (b && !b.disabled) b.click(); }
        else if (k === 'chase') { const c = chaseCard(); if (c) c.click(); }
        else if (k === 'connect') connectBank();
        VN.schedule(); return;
      }
      const g = t.closest('[data-go]'); if (g) { show(g.dataset.go); return; }
      const al = t.closest('[data-alert]');
      if (al && body) {
        const wHead = $$(':scope > .ag-sec-head', body).find(h => /watching/i.test(txt(h)));
        const d = wHead && wHead.nextElementSibling && $$(':scope > div', wHead.nextElementSibling)[+al.dataset.alert];
        if (d) d.click(); VN.schedule(); return;
      }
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
    // Re-read only when the app has rendered the classic Overview again.
    const first = body.firstElementChild;
    if (!cache || !first || !first.__vnSeen) { if (first) first.__vnSeen = true; cache = read(body); }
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

  /* ── the one main action ──────────────────────────────────────────────── */
  function primary(act){
    const n = unfiled();
    let b = $(':scope > .vn-cmd-file', act);
    if (!n) { if (b) b.remove(); return null; }
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.className = 'ag-btn ag-btn-primary ag-btn-sm vn-cmd-file';
      b.title = 'Group every unsorted bank line by who it was paid to, and sort each one in a tap';
      b.addEventListener('click', () => { if (has('finReviewOpen')) finReviewOpen(); });
      act.insertBefore(b, act.firstChild);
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
  }

  VN.module('cmd', {
    title: 'Money',
    views: [
      { label: 'Overview', nav: "'cmd-cfo'", also: ["'cmd-overview'"] },
      { label: 'Cash', nav: "'cmd-bank'" },
      { label: 'P&L', nav: "'cmd-money'" },
      { label: 'Plan', nav: "'cmd-plan'", also: ["'cmd-revenue'", "'cmd-budget'"] }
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
      { label: 'Past briefs', nav: "'cmd-briefs'" },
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
