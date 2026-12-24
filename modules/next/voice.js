/* VENIA OS next design: the voice modules, Press · Social (Build 758; Brand is in brand.js
   from 784). This file's VN.module('pr' | 'mk') replace the quick configs in
   next.js (it loads after it).
   PRESENTATION ONLY. Nothing here writes STATE, calls save() or keeps storage.
   Every button clicks the classic element it stands for (or, in a sheet, a
   copy of the classic block whose inline handlers are the app's own); classic
   parts that give way are hidden with classes under html.vn-on.
   - Press opens on Pulls with the list first: Out · Returned · All drives the
     classic filter pills; the stat strip, garment-tag bar, stories pointer and
     press kit block move into "…" and one quiet line under the list.
   - Social: Grid · Calendar · Photos · Campaigns are the app's own Feed /
     Calendar / Assets / Create views (Launch, Writer, Settings in "…").
     Build 781: one "Next step" and a short list of what goes out next, each
     post saying what it still needs (photo, caption, date).
   - Brand: in brand.js from Build 784 (the Kit home, Voice's folded rows). */
(function(){
  'use strict';
  if (!window.VN || VN.__vnVoice) return;
  VN.__vnVoice = true;
  const esc = VN.esc, $ = VN.$, $$ = VN.$$;
  const has = (n) => typeof window[n] === 'function';
  const safe = (f, d) => { try { const v = f(); return v == null ? d : v; } catch(e){ return d; } };
  const txt = (el) => el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : '';
  const setTxt = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };
  const setCls = (el, c, on) => { if (el && el.classList.contains(c) !== !!on) el.classList.toggle(c, !!on); };

  function section(key){
    const a = $('#cp-screen-' + key + ' .ag-nav-item.active');
    const oc = a ? (a.getAttribute('onclick') || '') : '';
    const m = /agNav\('[a-z]+','([^']+)'/.exec(oc);
    if (m) return m[1];
    const f = /^([a-zA-Z]+)\(/.exec(oc);
    return f ? f[1] : 'overview';
  }
  const content = (sc) => sc && ($$(':scope .ag-work > .ag-content', sc).find(c => c.offsetParent !== null) || $(':scope .ag-work > .ag-content', sc));
  const classicBtn = (root, frag) => root ? $$('button', root).find(b => (b.getAttribute('onclick') || '').indexOf(frag) >= 0) || null : null;
  /* An own main action in the title bar that clicks a classic button. */
  function ownPrimary(act, cls, label, target){
    let b = $(':scope > .' + cls, act);
    if (!target) { if (b) b.remove(); return null; }
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.className = 'ag-btn ag-btn-primary ag-btn-sm ' + cls;
      b.addEventListener('click', () => { const t = b.__target; if (t && t.isConnected) t.click(); });
      act.insertBefore(b, act.firstChild);
    }
    b.__target = target; setTxt(b, label);
    return b;
  }

  /* Classic content re-renders inside .ag-content (an added word, a filter);
     follow it so the next-design parts come back at once. Our own nodes are
     ignored, so painting never feeds itself. */
  function watch(key){
    const sc = $('#cp-screen-' + key); if (!sc || sc.__vnVoiceWatch) return;
    const work = $(':scope .ag-work', sc); if (!work) return;
    sc.__vnVoiceWatch = true;
    let t = 0;
    const ours = (n) => n.nodeType !== 1 || (n.className && typeof n.className === 'string' && /(^|\s)vn-/.test(n.className));
    new MutationObserver(list => {
      if (!sc.classList.contains('vn-active')) return;
      for (const r of list) {
        if (r.target.closest && r.target.closest('.vn-pr-pane, .vn-br-row, .vn-mk-pane')) continue;
        const nodes = [...r.addedNodes, ...r.removedNodes];
        if (!nodes.length || nodes.every(ours)) continue;
        if (!t) t = setTimeout(() => { t = 0; VN.schedule(); }, 60);
        return;
      }
    }).observe(work, { childList: true, subtree: true });
  }

  /* ═══ PRESS ═══════════════════════════════════════════════════════════ */
  const pulls = () => ((window.STATE && STATE.prPulls) || []).filter(Boolean);
  const prDate = (iso) => safe(() => veniaDate(iso), String(iso || '').slice(0, 10));
  /* Build 761: Press in plain words. A "pull" (items lent to a stylist) reads
     as samples out; garment tags are item tags. Display only: the classic
     records, filters and handlers are unchanged. */
  const plainPr = (t) => String(t || '')
    .replace(/garments?/gi, (m) => (m[0] === 'G' ? 'Item' : 'item') + (/s$/i.test(m) ? 's' : ''))
    .replace(/\bpieces\b/gi, 'items').replace(/\bpiece\b/gi, 'item').replace(/\bworking pull\b/gi, 'working loan').replace(/\bpulls\b/g, 'loans').replace(/\bpull\b/g, 'loan');
  function pullFilter(c){
    const on = c && $('.ag-sec-head .ag-pill.ag-pill-active[onclick^="agPrPullsFilter"]', c);
    const m = on && /agPrPullsFilter\('([a-z]+)'/.exec(on.getAttribute('onclick'));
    if (m) return m[1];
    try { return AG_PR_PULLS_FILTER; } catch(e){ return 'active'; }   // the classic filter's own variable
  }
  function setPullFilter(c, f){
    const pill = c && $('.ag-pill[onclick^="agPrPullsFilter(\'' + f + '\'"]', c);
    if (pill) pill.click(); else if (has('agPrPullsFilter')) agPrPullsFilter(f, null);
    VN.schedule();
  }
  /* ── Build 779: what is out and when it is due back ───────────────────
     Read only. Each loan's figures come from its record (items, return
     date) and the classic pullIsOverdue / pullDaysLeft; the rows still
     follow the classic filter's cards, sorted here by when they are due. */
  const cap = (s) => { s = String(s || ''); return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; };
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : (many || one + 's'));
  const itemsOf = (p) => ((p && p.items) || []).filter(Boolean);
  const stillOut = (p) => itemsOf(p).filter(i => !i.returned);
  const isLate = (p) => safe(() => pullIsOverdue(p), false);
  const daysLeft = (p) => safe(() => pullDaysLeft(p), null);
  const money0 = (n) => '$' + Math.round(n).toLocaleString('en-US');
  const outValue = (p) => stillOut(p).reduce((a, i) => a + (parseFloat(i.retail) || 0), 0);
  const inDays = (d) => d === 0 ? 'today' : d === 1 ? 'tomorrow' : d > 1 ? 'in ' + d + ' days' : '';
  const signed = (p) => !!(p && p.signature);
  /* Build 1081: a loan reads as back on the day its last piece came back,
     not the day it was marked returned (Emmy's: pieces Sep 12, marked Nov 20). */
  function backDay(p){
    const t = itemsOf(p).map(i => String(i.returnedAt || '')).filter(x => !isNaN(Date.parse(x))).sort();
    return t.length && itemsOf(p).every(i => i.returned) ? t[t.length - 1] : (p && p.returnedAt) || '';
  }
  /* late first (most late first), then out by soonest return date, then
     drafts, then returned (latest first) */
  function dueRank(p){
    if (p.status === 'active') { const d = daysLeft(p); return isLate(p) ? [0, d] : [1, d == null ? 9e6 : d]; }
    if (p.status === 'draft') return [2, 0];
    return [3, -(Date.parse(backDay(p) || p.updatedAt || p.createdAt || 0) || 0)];
  }
  const byDue = (a, b) => { const x = dueRank(a), y = dueRank(b); return x[0] - y[0] || x[1] - y[1]; };
  function rowRt(p){
    const d = daysLeft(p);
    if (p.status === 'returned') { const bd = backDay(p); return ['Returned', bd ? prDate(bd) : '', '']; }
    if (p.status === 'draft') return ['Draft', 'not out yet', ''];
    if (isLate(p)) return [plural(Math.abs(d), 'day') + ' late', p.returnDate ? 'was due ' + prDate(p.returnDate) : '', ' vn-late'];
    if (p.returnDate) return ['Due ' + prDate(p.returnDate), inDays(d), d != null && d <= 3 ? ' vn-pr-soon' : ''];
    return ['Out', 'no return date', ''];
  }
  function pullRow(p, card){
    const n = itemsOf(p).length, left = stillOut(p).length;
    const rt = rowRt(p);
    const working = safe(() => STATE.workingPullId === p.id, false) && (p.status === 'active' || p.status === 'draft');
    const count = !n ? '' : p.status === 'active' && left < n ? left + ' of ' + n + ' items still out' : plural(n, 'item');
    const sub = [p.contact, cap(p.pullType || 'editorial'), count, working ? 'item tag taps log here' : ''].filter(Boolean).join(' · ');
    const dots = card ? $$('button[onclick]', card).length : 0;
    return '<div class="vn-row vn-pr-row vn-g-row" role="button" tabindex="0" data-id="' + esc(p.id) + '">'
      + '<div class="vn-pr-main">' + esc(p.client || 'Untitled') + '<small>' + esc(sub) + '</small></div>'
      + '<div class="vn-rt vn-pr-rt' + rt[2] + '">' + esc(rt[0]) + (rt[1] ? '<small>' + esc(rt[1]) + '</small>' : '') + '</div>'
      + (dots ? '<button type="button" class="vn-pr-dots" aria-label="Actions for ' + esc(p.client || 'these samples') + '" data-dots="' + esc(p.id) + '">…</button>' : '')
      + '</div>';
  }
  function outHead(all){
    const act = all.filter(p => p.status === 'active');
    const items = act.reduce((a, p) => a + stillOut(p).length, 0);
    const late = act.filter(isLate), val = act.reduce((a, p) => a + outValue(p), 0);
    const drafts = all.filter(p => p.status === 'draft').length;
    if (!items) {
      const sub = drafts ? plural(drafts, 'draft') + ' not sent yet' : all.length ? 'Everything you lent is back' : '';
      return '<div class="vn-pr-head"><b>Nothing out right now</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</div>';
    }
    const who = new Set(act.filter(p => stillOut(p).length).map(p => (p.client || p.id).toLowerCase())).size;
    const next = act.filter(p => !isLate(p) && p.returnDate).sort(byDue)[0];
    const sub = [val > 0 ? money0(val) + ' retail' : '', late.length ? late.length + ' late' : '', next ? 'next back ' + prDate(next.returnDate) : ''].filter(Boolean);
    return '<div class="vn-pr-head"><b>' + esc(plural(items, 'item') + ' out with ' + plural(who, 'borrower')) + '</b>'
      + (sub.length ? '<span' + (late.length ? ' class="late"' : '') + '>' + esc(sub.join(' · ')) + '</span>' : '') + '</div>';
  }
  /* One next step for the list: the call to make first. Each button opens
     the classic sheet or form (prOpenDetail, openPrCart) on a tap. */
  let prNext = null, prAutoAll = false, prOpts = [];
  function nextPull(all){
    const act = all.filter(p => p.status === 'active').sort(byDue);
    const late = act.filter(isLate)[0];
    const who = (p) => p.client || p.contact || 'the borrower';
    const reach = (p) => [p.contact && p.contact !== p.client ? p.contact : '', p.email].filter(Boolean).join(', ');
    if (late) {
      const n = stillOut(late).length, d = Math.abs(daysLeft(late));
      return { text: 'Get ' + plural(n, 'item') + ' back from ' + who(late),
        sub: ['Due back ' + prDate(late.returnDate) + ', ' + plural(d, 'day') + ' late', outValue(late) > 0 ? money0(outValue(late)) + ' retail' : '', reach(late)].filter(Boolean).join(' · '),
        label: 'See items', run: () => prOpenDetail(late.id), late: true };
    }
    const soon = act.find(p => { const d = daysLeft(p); return d != null && d <= 3 && stillOut(p).length; });
    if (soon) {
      const d = daysLeft(soon);
      return { text: plural(stillOut(soon).length, 'item') + ' from ' + who(soon) + ' due back ' + (d <= 1 ? inDays(d) : prDate(soon.returnDate)),
        sub: [d > 1 ? cap(inDays(d)) : '', 'Tap Return on each item as it comes back'].filter(Boolean).join('. ') + '.', label: 'See items', run: () => prOpenDetail(soon.id) };
    }
    const uns = act.find(p => !signed(p));
    if (uns) return { text: 'Get the loan terms signed by ' + who(uns), sub: 'Nothing records that they accepted the terms for these ' + plural(itemsOf(uns).length, 'item') + '.', label: 'Open', run: () => prOpenDetail(uns.id) };
    const dr = all.filter(p => p.status === 'draft').sort((a, b) => (Date.parse(b.createdAt || 0) || 0) - (Date.parse(a.createdAt || 0) || 0))[0];
    if (dr) return { text: 'Finish the draft for ' + who(dr), sub: 'It is saved but not out yet. Mark it as out when the samples leave.', label: 'Finish it', run: () => openPrCart(dr.id) };
    const nx = act.find(p => p.returnDate);
    if (nx) return { text: 'Nothing due back this week', sub: 'Next back: ' + who(nx) + ', ' + prDate(nx.returnDate) + '.' };
    // Build 824 (design rules): nothing out is said once, by the line under
    // it; "+ Pull" is the title's one black button.
    return null;
  }
  function nextPanel(n, cls){
    return '<div class="vn-pr-next' + (cls ? ' ' + cls : '') + (n.late ? ' late' : '') + '"><div class="vn-pr-next-t"><span>' + esc(n.head || (n.run ? 'Next step' : 'Where it stands')) + '</span><b>' + esc(n.text) + '</b>' + (n.sub ? '<small>' + esc(n.sub) + '</small>' : '') + '</div>'
      + (n.run ? '<button type="button" class="vn-pr-next-b' + (n.quiet ? ' vn-pr-next-q' : '') + '" data-act="next">' + esc(n.label) + '</button>' : '') + '</div>';
  }
  const anyPress = () => safe(() => (STATE.prPitches || []).length + (STATE.prCoverage || []).length + (STATE.prEditors || []).length, 0) > 0;
  /* An empty workspace: what Press is for, in three steps. */
  function startHTML(){
    return '<div class="vn-pr-start"><b>Keep track of press</b><p>The samples you lend, the stories you pitch and the coverage that runs, in one place.</p>'
      + '<ol class="vn-pr-first">'
      + '<li><b>Loan samples</b><span>Who has which items, and the date they come back.</span></li>'
      + '<li><b>Pitch a story</b><span>To an editor or writer, with a date to follow up.</span></li>'
      + '<li><b>Log coverage</b><span>When the story runs, with its link.</span></li>'
      + '</ol><div class="vn-pr-start-b"><button type="button" class="vn-pri" data-act="send">+ Loan samples</button>'
      + '<button type="button" class="vn-pr-ghost" data-act="pitch">+ New pitch</button>'
      + '<button type="button" class="vn-pr-ghost" data-act="cov">+ Log coverage</button></div></div>';
  }
  function pressHTML(c){
    const all = pulls(), f = pullFilter(c);
    if (!all.length && !anyPress()) { prNext = null; return startHTML(); }
    const out = all.filter(p => p.status === 'active').length, ret = all.filter(p => p.status === 'returned').length;
    const drafts = all.filter(p => p.status === 'draft').length, late = all.filter(isLate).length;
    const opts = [['active', 'Out', out]].concat(late ? [['overdue', 'Late', late]] : [], drafts ? [['draft', 'Drafts', drafts]] : [], [['returned', 'Returned', ret]], [['all', 'All', all.length]]);
    prNext = nextPull(all);
    // Build 824: with nothing out, the list opens on everything lent (once a visit).
    if (!out && !late && !drafts && f === 'active' && all.length && !prAutoAll) { prAutoAll = true; setTimeout(() => setPullFilter(c, 'all'), 0); }
    let h = (prNext ? nextPanel(prNext) : '') + outHead(all);
    // Build 975: the page's tabs are the only tabs. Which sends show is one
    // pill under the line that says what is out, opening a short menu.
    const fo = opts.find(o => o[0] === f) || opts[opts.length - 1];
    h += '<div class="vn-pr-fbar"><button type="button" class="vn-pr-fpill' + (fo[0] === 'all' ? '' : ' on') + '" data-fmenu="1" aria-haspopup="menu">'
      + esc(fo[0] === 'all' ? 'All loans' : fo[1]) + ' <span>' + fo[2] + '</span></button></div>';
    prOpts = opts.map(o => ({ label: (o[0] === 'all' ? 'All loans' : o[1]) + '  ' + o[2], on: o[0] === f, k: o[0] }));
    const cards = $$('#ag-pr-pulls-list .pr-pull-card', c);
    const rows = cards.map(card => {
      const id = (/prOpenDetail\('([^']+)'\)/.exec(card.getAttribute('onclick') || '') || [])[1];
      const p = pulls().find(x => x.id === id);
      return p ? { p, card } : null;
    }).filter(Boolean).sort((a, b) => byDue(a.p, b.p));
    if (rows.length) h += '<div class="vn-list">' + rows.map(r => pullRow(r.p, r.card)).join('') + '</div>';
    else {
      const empty = !all.length ? 'No samples out yet. Use + Loan samples when you loan or gift items to press or stylists.'
        : f === 'active' ? 'Nothing is out right now.' : f === 'overdue' ? 'Nothing is late.' : 'Nothing here.';
      h += '<div class="vn-pr-quiet">' + esc(empty)
        + (f !== 'all' && all.length ? ' <button type="button" class="vn-pr-link" data-f="all">Show all ' + all.length + '</button>' : '') + '</div>';
    }
    // Build 761: Item tags, Press kit and the stories to pitch are in "…"
    // only (they were also a line of links here).
    return h;
  }
  /* "3 stories to pitch", read from the classic pointer above the list. */
  function storiesN(c){
    const st = txt($('#ag-pr-moments span', c));
    return +((/^(\d+)\s+stor/.exec(st) || [])[1] || 0);
  }
  function tagsSheet(c){
    const bar = c && $('.ag-pulls-nfc-bar', c); if (!bar) return;
    const box = document.createElement('div'); box.className = 'vn-pr-sheet';
    const lede = $$('.ag-nfc-lede div', bar).filter(d => !d.querySelector('div'));
    box.innerHTML = '<p class="vn-pr-p"><b>' + esc(plainPr(txt(lede[1]).replace(/^TAP A GARMENT TAG/i, 'Tap an item tag'))) + '</b><br>' + esc(plainPr(txt(lede[2])).replace(/ below so /, ' so ')) + '</p>'
      + '<div class="vn-list">' + $$('.ag-nfc-actions button', bar).map((b, i) => '<button type="button" class="vn-row" data-i="' + i + '">' + esc(txt(b).replace(/^🏷\s*/, '')) + '<span class="vn-pr-chev" aria-hidden="true">›</span></button>').join('') + '</div>'
      + '<p class="vn-pr-p vn-pr-dim">Taps log to one loan: set it from its row’s “…”.</p>';
    box.addEventListener('click', ev => { const r = ev.target.closest('[data-i]'); if (!r) return; const b = $$('.ag-nfc-actions button', bar)[+r.dataset.i]; VN.closeSheet(); if (b) b.click(); VN.schedule(); });
    VN.sheet('Item tags', box);
  }
  /* A copy of the classic press kit block: its inline onclick handlers are
     the app's own (Export the page, Open Boilerplate). */
  function kitSheet(c){
    const kit = c && $('#ag-pr-kit', c); if (!kit) return;
    const box = document.createElement('div'); box.className = 'vn-pr-kit'; box.innerHTML = kit.innerHTML;
    $$('button', box).forEach(b => { if (/boilerplate/i.test(b.textContent)) b.textContent = b.textContent.trim().replace(/boilerplate/gi, 'ready-made blurbs'); });
    box.addEventListener('click', ev => { if (ev.target.closest('button')) setTimeout(VN.closeSheet, 0); });
    VN.sheet('Press kit', box);
  }
  function pressStats(c){
    const s = c && $(':scope > div:first-child', c);
    if (!s || !(s.nextElementSibling && s.nextElementSibling.classList.contains('ag-pulls-nfc-bar'))) return '';
    return $$(':scope > div', s).map(d => { const k = $$(':scope > div', d); return txt(k[0]) + ' ' + txt(k[1]).toLowerCase(); }).join(' · ');
  }
  function wirePress(p){
    if (p.__vnWired) return; p.__vnWired = true;
    const act = (ev) => {
      const c = p.closest('.ag-content');
      const d = ev.target.closest('.vn-pr-dots');
      if (d) {
        ev.stopPropagation();
        const card = $$('#ag-pr-pulls-list .pr-pull-card', c).find(k => (k.getAttribute('onclick') || '').indexOf("'" + d.dataset.dots + "'") >= 0);
        const items = [{ label: 'Open', run: () => prOpenDetail(d.dataset.dots) }].concat(card ? $$('button[onclick]', card).map(b => {
          const oc = b.getAttribute('onclick') || '';
          return { label: /prSetWorkingPull/.test(oc) ? 'Log item tag taps here' : /prDeletePull/.test(oc) ? 'Delete this draft' : plainPr(b.title || txt(b)), danger: /Delete/.test(oc), run: () => b.click() };
        }) : []);
        VN.menu(d, items); return;
      }
      const a = ev.target.closest('[data-act]');
      if (a) {
        const k = a.dataset.act;
        if (k === 'next') { if (prNext && prNext.run) prNext.run(); }
        else if (k === 'send' && has('openPrCart')) openPrCart();
        else if (k === 'pitch' && has('openPitchModal')) openPitchModal();
        else if (k === 'cov' && has('openCoverageModal')) openCoverageModal();
        VN.schedule(); return;
      }
      const fm = ev.target.closest('[data-fmenu]');
      if (fm) { ev.stopPropagation(); if (document.querySelector('.vn-menu')) { document.querySelectorAll('.vn-menu').forEach(m => m.remove()); return; }
        VN.menu(fm, prOpts.map(o => ({ label: o.label, on: o.on, run: () => setPullFilter(c, o.k) })));
        const m = document.querySelector('.vn-menu'), r = fm.getBoundingClientRect(); if (m) { m.style.right = 'auto'; m.style.left = Math.max(8, Math.min(r.left, window.innerWidth - m.offsetWidth - 8)) + 'px'; }
        return; }
      const f = ev.target.closest('[data-f]'); if (f) { setPullFilter(c, f.dataset.f); return; }
      const t = ev.target.closest('[data-tool]');
      if (t) {
        const k = t.dataset.tool;
        if (k === 'tags') tagsSheet(c);
        else if (k === 'kit') kitSheet(c);
        else if (k === 'stories') { const b = classicBtn($('#ag-pr-moments', c), "agNavGo('pr','pitches')"); if (b) b.click(); }
        VN.schedule(); return;
      }
      const r = ev.target.closest('.vn-pr-row'); if (r && has('prOpenDetail')) prOpenDetail(r.dataset.id);
    };
    p.addEventListener('click', act);
    p.addEventListener('keydown', ev => { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.classList.contains('vn-pr-row')) { ev.preventDefault(); act(ev); } });
  }
  /* Coverage cards: Leverage, Draft social post and Delete fold into one
     "…" per card; each line clicks the card's own button. */
  function covDots(c){
    $$('#ag-coverage-list .ag-cov-card', c).forEach(card => {
      if ($(':scope > .vn-pr-cdots', card)) return;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'vn-pr-dots vn-pr-cdots'; b.textContent = '…';
      b.setAttribute('aria-label', 'Actions for ' + txt($('.ag-cov-headline', card) || card).slice(0, 60));
      b.addEventListener('click', ev => {
        ev.stopPropagation();
        const items = $$('button[onclick]', card).filter(x => !x.classList.contains('vn-pr-dots')).map(x => {
          const oc = x.getAttribute('onclick') || '';
          const del = /prDeleteCoverage/.test(oc);
          return { label: del ? 'Delete this coverage' : txt(x).replace(/^◆\s*/, ''), danger: del, run: () => x.click(), del: del ? 1 : 0 };
        }).sort((a, z) => a.del - z.del);
        VN.menu(b, items);
      });
      card.appendChild(b);
    });
  }
  /* ── Build 772: Press tidy ─────────────────────────────────────────────
     Pitches and Coverage: figures that are 0 or "—" step aside (the whole
     row of tiles when every one is empty), and the filter chips read in
     sentence case (they scroll in one row on a phone, next.css). Text and
     classes only, and only when they differ. */
  const PILL_WORD = [[/\bIn Flight\b/, 'In flight'], [/\bFollow-Up Due\b/, 'Follow-up due']];
  function tidyPress(sc, s){
    if (s !== 'pitches' && s !== 'hits') return;
    const c = content(sc); if (!c) return;
    $$('.ag-stats', c).forEach(box => {
      const st = $$(':scope > .ag-stat', box); let shown = 0;
      st.forEach(x => { const v = txt($('.ag-stat-v', x)); const empty = /^(0|0%|—|-|\$0|\$0\.0k)$/.test(v); setCls(x, 'vn-empty-stat', empty); if (!empty) shown++; });
      setCls(box, 'vn-empty-stats', st.length > 0 && !shown);
    });
    $$('.ag-pill', c).forEach(p => {
      if (p.children.length) return;
      let w = p.textContent; PILL_WORD.forEach(r => { w = w.replace(r[0], r[1]); });
      if (w !== p.textContent) p.textContent = w;
    });
    $$('button', c).forEach(b => { if (!b.children.length && b.textContent === 'Mark Sent') b.textContent = 'Mark sent'; });
    // Build 779: "1 put down: show" reads "1 hidden: show" (same classic link).
    $$('.pr-sug-link', c).forEach(b => { if (b.children.length) return; const w = b.textContent.replace(/\bput down\b/g, 'hidden'); if (w !== b.textContent) b.textContent = w; });
  }
  /* The sample sheet (prOpenDetail) ended in six or more stacked buttons.
     It shows one: the sheet's own primary (Return all, Mark complete, or
     Sign when unsigned), else Edit; every other button is in "More", each
     line clicking the classic button it stands for (hidden, still in the
     sheet). Close is the sheet's ✕; the footer's Re-sign is left out of
     "More" while the sheet already shows its own Re-sign. */
  const POCK = (b) => b.getAttribute('onclick') || '';
  const PULL_WORD = [[/^Edit Pull$/, 'Edit'], [/^Re-send Sheet$/, 'Re-send the sheet'], [/^Pull Sheet PDF$/, 'Sheet as a PDF'], [/^Delete Pull$/, 'Delete'],
    [/^Update Payment$/, 'Update payment'], [/^NFC Return$/, 'Return by tag'], [/^Send to sign$/, 'Send to sign']];
  const pullLabel = (b) => { let t = txt(b).replace(/^[^A-Za-z0-9]+/, '').trim(); PULL_WORD.forEach(r => { t = t.replace(r[0], r[1]); }); return t || 'Action'; };
  function pullFoot(){
    const foot = document.getElementById('pr-detail-foot'); if (!foot) return;
    const row = foot.firstElementChild; if (!row) return;
    const btns = $$(':scope > button:not(.vn-pr-more)', row);
    if (!btns.length) return;
    const sig = btns.map(POCK).join('|');
    if (row.__vnSig === sig && $(':scope > .vn-pr-more', row)) return;
    row.__vnSig = sig;
    const isClose = (b) => /^closeModal\('pr-detail-modal'\)$/.test(POCK(b));
    const pri = btns.find(b => b.classList.contains('btn-gold')) || btns.find(b => !isClose(b) && !/prDeletePull/.test(POCK(b))) || null;
    btns.forEach(b => { setCls(b, 'vn-pr-off', b !== pri); setCls(b, 'vn-pr-pri', b === pri); });
    if (pri) { const tn = [...pri.childNodes].reverse().find(n => n.nodeType === 3 && n.nodeValue.trim()); if (tn) { const w = pullLabel(pri); if (tn.nodeValue.trim() !== w) tn.nodeValue = ' ' + w; } }
    let more = $(':scope > .vn-pr-more', row);
    if (!more) {
      more = document.createElement('button'); more.type = 'button'; more.className = 'btn btn-ghost btn-sm vn-pr-more'; more.textContent = 'More'; more.setAttribute('aria-haspopup', 'menu');
      more.addEventListener('click', ev => {
        ev.stopPropagation();
        const all = $$(':scope > button:not(.vn-pr-more)', row);
        const p = all.find(b => b.classList.contains('vn-pr-pri'));
        const modal = document.getElementById('pr-detail-modal');
        const bodySign = !!modal && $$('button', modal).some(b => !foot.contains(b) && /^prSignOpen\(/.test(POCK(b)));
        const items = all.filter(b => b !== p && !isClose(b) && !(bodySign && /^prSignOpen\(/.test(POCK(b))));
        const del = items.filter(b => /prDeletePull/.test(POCK(b))), rest = items.filter(b => del.indexOf(b) < 0);
        const menu = rest.map(b => ({ label: pullLabel(b), run: () => b.click() }));
        if (del.length) { menu.push('-'); del.forEach(b => menu.push({ label: pullLabel(b), danger: true, run: () => b.click() })); }
        if (menu.length) VN.menu(more, menu);
      });
    }
    if (row.lastElementChild !== more) row.appendChild(more);
  }
  (function watchPull(){
    const foot = document.getElementById('pr-detail-foot');
    if (!foot) { setTimeout(watchPull, 1500); return; }
    if (foot.__vnWatch) return; foot.__vnWatch = true;
    new MutationObserver(() => pullFoot()).observe(foot, { childList: true });
    pullFoot();
  })();
  /* ── Build 779: the sample sheet opens with where the loan stands ──────
     One panel at the top of #pr-detail-body (redrawn by the classic app on
     every open or return; the panel follows it, once per state). Its button
     only scrolls to the first item still out, or clicks the sheet's own
     classic Edit button for a draft. Under html.vn-on only (next.css). */
  /* Build 882: the sample sheet says each thing once, in plain dates. The
     title is the client (the code stays once, top right); the client's name
     isn't repeated under it; "Sheet emailed" and "Signed" read as dates, not
     8/29/2026, 10:23:07 PM; the alias note goes (the From address says who
     it came from). Text only, under html.vn-on; the classic page redraws it
     on every open. */
  function tidySheet(body, p){
    const t = document.getElementById('pr-detail-title');
    if (t && p.client && p.invoiceNo && (t.textContent || '').trim() === p.invoiceNo + ' — ' + p.client) t.textContent = p.client;
    const nm = $$('div', body).find(d => !d.children.length && (d.textContent || '').trim() === String(p.client || '').trim() && /Archivo/.test(d.getAttribute('style') || ''));
    if (nm && !nm.classList.contains('vn-pr-dupe')) nm.classList.add('vn-pr-dupe');
    $$('div', body).forEach(d => {
      const tx = (d.textContent || '').trim();
      if (/^✉ Sheet emailed /.test(tx) && !d.__vn882) {
        d.__vn882 = true;
        d.textContent = 'Sheet emailed ' + prDate(p.emailedAt) + (p.email ? ' to ' + p.email : '') + (p.emailedFrom ? ', from ' + p.emailedFrom : '') + (p.emailedCc ? ', cc ' + p.emailedCc : '');
      }
      if (/^Return by:/.test(tx) && p.returnDate) { const b = $('strong', d); if (b && (b.textContent || '').trim() === p.returnDate) b.textContent = prDate(p.returnDate); }
    });
    const g = p.signature;
    if (g && g.at) $$('span', body).forEach(sp => {
      const tx = (sp.textContent || '').trim();
      if (/^· \d{1,2}\/\d{1,2}\/\d{4}/.test(tx)) sp.textContent = '· ' + prDate(g.at) + (g.remote ? ' · remotely' : '');
    });
  }
  /* Build 1083: Log coverage from a loan whose samples are back. The
     classic form opens with the outlet, the type and the pieces filled in;
     window.__prCovPull tells its Save which loan the story came from (kept
     as pullId on the new entry). Nothing is saved until Save. */
  function covFromLoan(p){
    try { closeModal('pr-detail-modal'); } catch(e){}
    openCoverageModal();
    window.__prCovPull = p.id;
    setTimeout(() => {
      const put = (id, v) => { const el = document.getElementById(id); if (el && v && !el.value) el.value = v; };
      put('cov-outlet', p.publication || p.client || '');
      put('cov-styles', [...new Set(itemsOf(p).map(i => String(i.name || i.styleName || '').trim()).filter(Boolean))].join(', '));
      const ty = document.getElementById('cov-type');
      if (ty && /celeb/i.test(p.pullType || '')) ty.value = 'celebrity';
      const o = document.getElementById('cov-headline'); if (o) try { o.focus(); } catch(e){}
    }, 0);
  }
  /* Build 1082: the payment line under a loan says it once ("Paid $257 by
     Stripe, Aug 30") and its buttons sit in "…". Display only: each line of
     "…" clicks the sheet's own classic button, kept hidden. While something
     is still to do (unpaid, a hold to release) its main button stays out. */
  const PAY_DONE = ['paid', 'void', 'waived', 'uncollectible', 'released', 'captured'];
  function payTidy(body, p){
    const blk = $$(':scope > div', body).filter(d => $('button[onclick^="prOpenPayment("]', d)).pop();
    if (!blk) return;
    const pay = p.payment || {}, done = PAY_DONE.includes(pay.status || 'none');
    setCls(blk, 'vn-pr-pay', true);
    const line = blk.firstElementChild, btnBox = line && line.nextElementSibling;
    if (line && pay.status === 'paid' && !line.__vn1082) {
      line.__vn1082 = true;
      const amt = pay.amountPaid != null ? Number(pay.amountPaid) : (pay.amount || p.feeAmount || 0);
      const how = pay.paidAt ? 'by Stripe' : pay.method ? 'by ' + cap(pay.method) : '';
      const when = pay.paidAt ? prDate(pay.paidAt) : '';
      line.innerHTML = '<span class="vn-pr-paid">Paid ' + esc(money0(amt)) + '</span>' + ((how || when) ? ' <span class="vn-pr-payw">' + esc([how, when].filter(Boolean).join(', ')) + '</span>' : '');
    } else if (line) $$('span', line).forEach(sp => { if (/^\s*·\s*checked /.test(sp.textContent || '')) sp.remove(); });
    if (!btnBox) return;
    const btns = $$(':scope > button:not(.vn-pr-paymore)', btnBox);
    const keep = done ? null : btns.find(b => /^prOpenPayment\(/.test(b.getAttribute('onclick') || ''));
    btns.forEach(b => setCls(b, 'vn-pr-off', b !== keep));
    const rest = btns.filter(b => b !== keep);
    let more = $(':scope > .vn-pr-paymore', btnBox);
    if (!rest.length) { if (more) more.remove(); return; }
    if (!more) {
      more = document.createElement('button'); more.type = 'button'; more.className = 'vn-pr-paymore'; more.textContent = '…'; more.setAttribute('aria-label', 'Payment actions');
      more.addEventListener('click', ev => {
        ev.stopPropagation();
        const list = $$(':scope > button.vn-pr-off', btnBox);
        VN.menu(more, list.map(b => ({ label: txt(b).replace(/^[^A-Za-z0-9]+/, '').replace(/^Update Payment$/, 'Update payment'), run: () => b.click() })));
      });
      btnBox.appendChild(more);
    }
  }
  function sheetPanel(){
    const body = document.getElementById('pr-detail-body'); if (!body) return;
    const H = document.documentElement;
    const old = $(':scope > .vn-pr-next', body);
    if (!H.classList.contains('vn-on')) { if (old) old.remove(); return; }
    const foot = document.getElementById('pr-detail-foot');
    const ids = [...((body.innerHTML + (foot ? foot.innerHTML : '')).matchAll(/pr[A-Za-z]+\('(PR[^']+)'/g))].map(m => m[1]);
    const p = ids.length ? pulls().find(x => x.id === ids[0]) : null;
    if (!p) { if (old) old.remove(); return; }
    const n = itemsOf(p).length, left = stillOut(p).length, d = daysLeft(p);
    let st;
    if (p.status === 'returned' || (p.status === 'active' && n && !left)) {
      const bd = backDay(p);
      const ran = safe(() => (STATE.prCoverage || []).some(c => c && c.pullId === p.id), false);
      st = { text: n ? 'All ' + plural(n, 'item') + ' are back' : 'These samples are back', sub: bd ? 'Back ' + prDate(bd) + '.' : '' };
      // Build 1083: did it run? Log the story against this loan.
      if (!ran && has('openCoverageModal')) { st.sub = (st.sub ? st.sub + ' ' : '') + 'Did it run? Log the story here when it does.'; st.label = 'Log coverage'; st.act = 'cov'; }
    }
    else if (p.status === 'draft') st = { text: 'This draft is not out yet', sub: 'Finish it and mark it as out when the samples leave.', label: 'Finish it', act: 'edit' };
    else if (isLate(p)) st = { text: plural(left, 'item') + ' ' + (left === 1 ? 'is ' : 'are ') + plural(Math.abs(d), 'day') + ' late', sub: 'Due back ' + prDate(p.returnDate) + (left < n ? ', ' + (n - left) + ' of ' + n + ' back so far' : '') + '. Tap Return on each item as it comes back.', label: 'Go to items', act: 'items', late: true };
    else if (p.returnDate) st = { text: plural(left, 'item') + ' due back ' + prDate(p.returnDate), sub: [cap(inDays(d)), left < n ? (n - left) + ' of ' + n + ' back so far' : '', 'Tap Return on each item as it comes back.'].filter(Boolean).join('. ').replace('..', '.'), label: 'Go to items', act: 'items' };
    else st = { text: plural(left, 'item') + ' out, no return date', sub: 'Add a return date with Edit in More.', label: 'Go to items', act: 'items' };
    try { tidySheet(body, p); } catch(e){ console.warn('[VN press] tidy sheet', e); }
    try { payTidy(body, p); } catch(e){ console.warn('[VN press] payment', e); }
    try { backOnRow(body, p, left); } catch(e){ console.warn('[VN press] back on', e); }
    if (p.pullDate && st.sub !== undefined && left) st.sub = 'Went out ' + prDate(p.pullDate) + '. ' + st.sub;
    const sig = p.id + '|' + JSON.stringify(st);
    if (old && old.__sig === sig && old === body.firstElementChild) return;
    if (old) old.remove();
    const el = document.createElement('div');
    el.innerHTML = nextPanel({ text: st.text, sub: st.sub, label: st.label, run: st.act ? 1 : 0, late: st.late }, 'vn-pr-sheetnext');
    const panel = el.firstElementChild; panel.__sig = sig;
    panel.addEventListener('click', ev => {
      if (!ev.target.closest('[data-act="next"]')) return;
      if (st.act === 'items') {
        const b = $$('#pr-detail-body button[onclick^="prReturnItem("]')[0];
        if (b) { b.scrollIntoView({ block: 'center', behavior: 'smooth' }); try { b.focus({ preventScroll: true }); } catch(e){} }
      } else if (st.act === 'cov') {
        covFromLoan(p);
      } else if (st.act === 'edit') {
        const f = document.getElementById('pr-detail-foot');
        const b = f && $$('button', f).find(x => (x.getAttribute('onclick') || '').indexOf("openPrCart('" + p.id + "')") >= 0);
        if (b) b.click();
      }
    });
    body.insertBefore(panel, body.firstChild);
  }
  /* Build 1032: the day the pieces came back. Returns used to be stamped
     with the moment they were ticked, so a loan checked in on Monday read
     "Returned Monday" for pieces back on Friday. One date box, today by
     default, sits above the items while any are out; Return and All back
     use it. It only changes what the next tap stamps. */
  let backFor = '';
  function backOnRow(body, p, left){
    // Build 1090: the row sits inside the sheet's inner block, so look there
    // too; looking only at the top level added a second row on every repaint.
    let row = $('.vn-pr-backon', body);
    if (!(p.status === 'active' && left)) { if (row) row.remove(); if (backFor === p.id) { window.__prBackOn = ''; backFor = ''; } return; }
    if (backFor !== p.id) { backFor = p.id; window.__prBackOn = ''; }
    const today = (() => { try { return veniaYmd(); } catch(e){ return new Date().toISOString().slice(0, 10); } })();
    if (!row) {
      row = document.createElement('label'); row.className = 'vn-pr-backon';
      row.innerHTML = '<span>Came back on</span><input type="date">';
      row.querySelector('input').addEventListener('change', ev => { const v = ev.target.value; window.__prBackOn = v && v < today ? v : ''; if (!window.__prBackOn) ev.target.value = today; });
    }
    const inp = row.querySelector('input');
    if (inp.max !== today) inp.max = today;
    const want = window.__prBackOn || today;
    if (document.activeElement !== inp && inp.value !== want) inp.value = want;
    // Right above the list of pieces, under its "Sample Items" heading's spot.
    const head = $$('div', body).find(d => !d.children.length && /^sample items$/i.test((d.textContent || '').trim()));
    if (head && head.parentElement) { if (row.nextElementSibling !== head) head.parentElement.insertBefore(row, head); }
    else if (row.parentElement !== body) body.appendChild(row);
  }
  (function watchSheet(){
    const body = document.getElementById('pr-detail-body');
    if (!body) { setTimeout(watchSheet, 1500); return; }
    if (body.__vnWatch) return; body.__vnWatch = true;
    new MutationObserver(() => sheetPanel()).observe(body, { childList: true });
    sheetPanel();
  })();
  /* The sample form reads as the button that opens it ("Pull");
     the title gets a data attribute next.css shows in place of its words
     (the classic text, set on each open, is left as it is). */
  function cartTitle(){
    const t = document.getElementById('pr-cart-title'); if (!t) return;
    const w = (t.textContent || '').trim();
    const m = /^Edit Pull\s*[—-]\s*(.+)$/.exec(w);
    const want = w === 'New Press Pull' ? 'Loan samples' : m ? 'Edit loan for ' + m[1] : '';
    if ((t.getAttribute('data-vn-t') || '') !== want) { if (want) t.setAttribute('data-vn-t', want); else t.removeAttribute('data-vn-t'); }
  }
  (function watchCart(){
    const t = document.getElementById('pr-cart-title');
    if (!t) { setTimeout(watchCart, 1500); return; }
    if (t.__vnWatch) return; t.__vnWatch = true;
    new MutationObserver(cartTitle).observe(t, { childList: true, characterData: true, subtree: true });
    cartTitle();
  })();
  /* Pitches: one next step above the list (a follow-up that is due, else a
     draft to send); its button opens the classic pitch form. */
  let pitchNx = null;
  function nextPitch(){
    const all = safe(() => (STATE.prPitches || []).filter(Boolean), []);
    const now = Date.now();
    const pub = (p) => p.publication || p.contact || 'this outlet';
    const fu = all.filter(p => ['sent', 'opened', 'replied'].includes(p.status) && p.followUpDate && Date.parse(p.followUpDate) <= now)
      .sort((a, b) => Date.parse(a.followUpDate) - Date.parse(b.followUpDate))[0];
    if (fu) return { text: 'Follow up with ' + pub(fu), sub: [fu.subject || '', 'follow-up was due ' + prDate(fu.followUpDate)].filter(Boolean).join(' · '), label: 'Open', run: () => openPitchModal(fu.id) };
    const dr = all.filter(p => p.status === 'draft').sort((a, b) => (Date.parse(b.updatedAt || b.createdAt || 0) || 0) - (Date.parse(a.updatedAt || a.createdAt || 0) || 0))[0];
    // Build 1085: a draft with no address can't be sent yet; say what it needs.
    if (dr && !String(dr.email || '').trim()) return { text: 'Add who the ' + pub(dr) + ' pitch goes to', sub: (dr.subject ? dr.subject + '. ' : '') + 'It has no email address yet.', label: 'Open', run: () => openPitchModal(dr.id) };
    if (dr) return { text: 'Send the ' + pub(dr) + ' pitch', sub: (dr.subject ? dr.subject + '. ' : '') + 'It is a draft: once it has gone, tap Mark sent.', label: 'Open', run: () => openPitchModal(dr.id) };
    const live = all.filter(p => ['sent', 'opened'].includes(p.status)).length;
    if (live) return { text: 'Waiting on ' + plural(live, 'reply', 'replies'), sub: 'Follow-up dates show here when they come due.' };
    return null;
  }
  function pitchPanel(sc){
    const c = content(sc); if (!c) return;
    let el = $(':scope > .vn-pr-pnext', c);
    pitchNx = nextPitch();
    if (!pitchNx) { if (el) el.remove(); return; }
    const html = nextPanel(pitchNx);
    if (!el) {
      el = document.createElement('div'); el.className = 'vn-pr-pnext';
      el.addEventListener('click', ev => { if (ev.target.closest('[data-act="next"]') && pitchNx && pitchNx.run) pitchNx.run(); });
      c.insertBefore(el, c.firstChild);
    }
    if (el.__html !== html) { el.__html = html; el.innerHTML = html; }
  }
  /* ── Build 824: Press follows the design rules ─────────────────────────
     Display only: every step is the app's own handler (prUpdatePitchStatus,
     openPitchModal, prDraftFollowUp, openCoverageModal, prLeverageHit,
     prDeleteCoverage) run from one sheet. */
  const PSTEP = { draft: ['sent', 'Mark sent'], sent: ['opened', 'Mark opened'], opened: ['replied', 'Got a reply'], replied: ['published', 'Mark published'] };
  const PSTAT = { draft: 'Draft', sent: 'Sent', opened: 'Opened', replied: 'Replied', published: 'Published', passed: 'Passed' };
  function pitchSheet(id){
    const p = safe(() => (STATE.prPitches || []).find(x => x && x.id === id), null); if (!p) { if (has('openPitchModal')) openPitchModal(id); return; }
    const row = (k, v) => v ? '<div class="vn-row vn-pr-fact"><span>' + esc(k) + '</span><span class="vn-rt">' + esc(v) + '</span></div>' : '';
    let h = '<div class="vn-pr-sub">' + esc([PSTAT[p.status] || cap(p.status || ''), p.subject || ''].filter(Boolean).join(' · ')) + '</div>';
    h += '<div class="vn-list">' + row('Contact', p.contact || '') + row('Email', p.email || (p.status === 'draft' ? 'None yet' : '')) + row('Sent', p.sentAt ? prDate(p.sentAt) : '') + row('Follow up', p.followUpDate ? prDate(p.followUpDate) : '') + '</div>';
    const st = PSTEP[p.status];
    const more = [{ label: 'Open the pitch', run: () => { VN.closeSheet(); if (has('openPitchModal')) openPitchModal(id); } }];
    if (['sent', 'opened'].includes(p.status)) more.push({ label: 'Draft a follow-up', run: () => { VN.closeSheet(); if (has('prDraftFollowUp')) prDraftFollowUp(id); } });
    if (['sent', 'opened'].includes(p.status)) more.push({ label: 'They passed', run: () => { VN.closeSheet(); if (has('prUpdatePitchStatus')) prUpdatePitchStatus(id, 'passed'); } });
    const opts = { more };
    if (st) opts.action = { label: st[1], run: () => { VN.closeSheet(); if (has('prUpdatePitchStatus')) prUpdatePitchStatus(id, st[0]); } };
    VN.sheet(p.publication || 'Pitch', h, opts);
  }
  function pitchRows(sc){
    const c = content(sc); if (!c) return;
    const list = $('#ag-pitches-list', c);
    if (list && !list.__vnTap) {
      list.__vnTap = true;
      list.addEventListener('click', ev => {
        const card = ev.target.closest('.ag-pitch-card'); if (!card || ev.target.closest('a')) return;
        const id = (/openPitchModal\('([^']+)'\)/.exec(card.getAttribute('onclick') || '') || [])[1]; if (!id) return;
        ev.stopPropagation(); ev.preventDefault(); pitchSheet(id);
      }, true);
    }
    if (list) $$('.ag-pitch-card', list).forEach(k => setCls(k, 'vn-g-row', true));   // Build 868: gestures
    // Build 1085: a follow-up day that has passed reads as late, while the
    // pitch is still open (not published or passed).
    if (list) $$('.ag-pitch-card', list).forEach(k => {
      const id = (/openPitchModal\('([^']+)'\)/.exec(k.getAttribute('onclick') || '') || [])[1];
      const pt = id && safe(() => (STATE.prPitches || []).find(x => x && x.id === id), null);
      const due = pt && pt.followUpDate && !['published', 'passed'].includes(pt.status) && Date.parse(pt.followUpDate + (String(pt.followUpDate).length === 10 ? 'T23:59:59' : '')) < Date.now();
      $$('*', k).forEach(el => {
        if (el.children.length) return;
        const t = (el.textContent || '').trim();
        if (/^Follow-up /.test(t) && due) { const w = 'Follow-up was due ' + prDate(pt.followUpDate); if (t !== w) el.textContent = w; setCls(el, 'vn-pr-late', true); }
      });
    });
    // Filters that fit: only the ones with something in them (and the one chosen).
    const all = safe(() => (STATE.prPitches || []).filter(Boolean), []), now = Date.now();
    const n = { all: all.length, active: all.filter(p => ['sent', 'opened', 'replied'].includes(p.status)).length, draft: all.filter(p => p.status === 'draft').length,
      followup: all.filter(p => p.followUpDate && Date.parse(p.followUpDate) <= now && ['sent', 'opened'].includes(p.status)).length,
      published: all.filter(p => p.status === 'published').length, passed: all.filter(p => p.status === 'passed').length };
    const WORD = { all: 'All', active: 'Sent', draft: 'Drafts', followup: 'Follow up', published: 'Published', passed: 'Passed' };
    $$('.ag-pill[onclick^="agPitchFilter("]', c).forEach(b => {
      const k = (/agPitchFilter\('([a-z]+)'/.exec(b.getAttribute('onclick') || '') || [])[1]; if (!k) return;
      const on = b.classList.contains('ag-pill-active');
      setCls(b, 'vn-pr-off', k !== 'all' && !on && !n[k]);
      if (!b.children.length && WORD[k] && b.textContent !== WORD[k]) b.textContent = WORD[k];
    });
    // Story ideas: one row that opens them, not a block per idea.
    const sug = $('.pr-sug', c);
    let row = $(':scope > .vn-pr-ideas', c);
    const cnt = sug ? parseInt(txt($('.pr-sug-n', sug)), 10) || $$('.pr-sug-row', sug).length : 0;
    if (!sug || !cnt) { if (row) row.remove(); return; }
    if (!row) {
      row = document.createElement('button'); row.type = 'button'; row.className = 'vn-row vn-pr-ideas';
      row.addEventListener('click', () => ideasSheet(sc));
    }
    const at = list ? list.parentElement === c ? list : list : null;
    if (at && at.nextElementSibling !== row) at.insertAdjacentElement('afterend', row);
    else if (!at && row.parentElement !== c) c.appendChild(row);
    const label = plural(cnt, 'story idea') + '<small>From your own records: samples out, coverage and orders.</small>';
    if (row.__h !== label) { row.__h = label; row.innerHTML = '<span class="vn-pr-main">' + esc(plural(cnt, 'story idea')) + '<small>From your own records: samples out, coverage and orders.</small></span><span class="vn-pr-chev" aria-hidden="true">›</span>'; }
  }
  function ideasSheet(sc){
    const c = content(sc), sug = c && $('.pr-sug', c); if (!sug) return;
    const box = sug.cloneNode(true);
    box.classList.add('vn-pr-sugsheet');
    const kinds = new Set($$('.pr-sug-kind', box).map(k => txt(k)));
    if (kinds.size === 1) setCls(box, 'vn-pr-onekind', true);
    // Its buttons are the app's own; the list redraws behind, so the sheet closes after one.
    box.addEventListener('click', ev => { if (ev.target.closest('button')) setTimeout(() => VN.closeSheet(), 0); });
    // Build 1080: the ideas speak of loans, like the rest of Press.
    const tw = document.createTreeWalker(box, NodeFilter.SHOW_TEXT); const tn = [];
    while (tw.nextNode()) tn.push(tw.currentNode);
    tn.forEach(t => { const w = plainPr(t.data); if (w !== t.data) t.data = w; });
    const n = $$('.pr-sug-row', box).length;
    VN.sheet(plural(n, 'story idea'), box);
  }
  /* Build 865: Contacts was empty though the sample pulls name the people
     VENIA lends to. The names on pulls that aren't contacts yet are listed
     under it; Add opens the New contact form filled in with that name, the
     outlet and (when the pull names one person) its email. Nothing is
     saved until Save is tapped there. */
  function pullNames(){
    const norm = s => String(s || '').trim().toLowerCase();
    const have = new Set(safe(() => (STATE.prEditors || []).map(e => norm(e.name)), []));
    const seen = new Set(), out = [];
    safe(() => STATE.prPulls || [], []).forEach(p => {
      if (!p || p.status === 'deleted') return;
      let names = String(p.contact || '').split(/\s*[\/,;]\s*/).map(s => s.trim()).filter(Boolean);
      if (!names.length && p.client && !/^@/.test(String(p.client).trim())) names = [String(p.client).trim()];
      const outlet = String(p.publication || p.client || '').trim();
      names.forEach(n => {
        if (has('isInternal') && safe(() => isInternal(n), false)) return;
        const k = norm(n); if (!k || have.has(k) || seen.has(k)) return;
        seen.add(k);
        out.push({ name: n, outlet: outlet && norm(outlet) !== k ? outlet : '', email: names.length === 1 ? String(p.email || '').trim() : '', ig: '' });
      });
    });
    return out;
  }
  function pullNamesPane(c, named){
    const all = $$('.vn-pr-named', c);
    all.slice(1).forEach(x => x.remove());
    let pane = all[0] || null;
    if (!named.length || !has('prOpenEditorModal')) { if (pane) pane.remove(); return; }
    const anchor = $('#pr-editors-list', c);
    if (!pane) {
      pane = document.createElement('div'); pane.className = 'vn-pr-named';
      pane.addEventListener('click', ev => {
        const b = ev.target.closest('[data-i]'); if (!b) return;
        const x = (pane.__named || [])[+b.dataset.i]; if (!x) return;
        prOpenEditorModal(null);
        setTimeout(() => {
          const put = (id, v) => { const el = document.getElementById(id); if (el && v && !el.value) el.value = v; };
          put('pr-editor-name', x.name); put('pr-editor-publication', x.outlet); put('pr-editor-email', x.email);
        }, 0);
      });
    }
    if (anchor && pane.previousElementSibling !== anchor) anchor.insertAdjacentElement('afterend', pane);
    else if (!anchor && pane.parentElement !== c) c.appendChild(pane);
    pane.__named = named;
    const html = '<div class="vn-pr-namedh">Named on your sample loans</div><div class="vn-list">'
      + named.map((x, i) => '<div class="vn-row vn-pr-namedr"><span class="vn-pr-main">' + esc(x.name)
        + (x.outlet ? '<small>' + esc(x.outlet) + '</small>' : '') + '</span>'
        + '<button type="button" class="vn-pr-add" data-i="' + i + '">Add</button></div>').join('') + '</div>';
    if (pane.__h !== html) { pane.__h = html; pane.innerHTML = html; }
  }
  function contactsTidy(sc){
    const c = content(sc); if (!c) return;
    const none = !safe(() => (STATE.prEditors || []).length, 0) && !safe(() => prWatchlist().length, 0);
    setCls(c, 'vn-pr-nocontacts', none);
    const em = $('#pr-editors-list > div', c);
    const named = pullNames();
    if (none && em && !em.children.length) setTxt(em, named.length
      ? 'No contacts yet. The people below are named on your sample loans. Add the ones you want to keep.'
      : 'No contacts yet. Add the editors and stylists you work with.');
    pullNamesPane(c, named);
    $$('.pr-ed-bar .ag-pill', c).forEach(b => {
      if (b.children.length) return;
      const m = /^(.+?) \((\d+)\)$/.exec(b.textContent.trim()); if (!m) return;
      const on = b.classList.contains('ag-pill-active');
      setCls(b, 'vn-pr-off', m[1] !== 'All' && !on && m[2] === '0');
      const w = m[2] === '0' ? m[1] : m[1] + ' ' + m[2];
      b.dataset.vnW = w;
    });
  }
  function covSheet(id){
    const cv = safe(() => (STATE.prCoverage || []).find(x => x && x.id === id), null); if (!cv) { if (has('openCoverageModal')) openCoverageModal(id); return; }
    const row = (k, v) => v ? '<div class="vn-row vn-pr-fact"><span>' + esc(k) + '</span><span class="vn-rt">' + esc(v) + '</span></div>' : '';
    const reach = cv.reachEstimate >= 1e6 ? (cv.reachEstimate / 1e6).toFixed(1) + 'M' : cv.reachEstimate >= 1000 ? Math.round(cv.reachEstimate / 1000) + 'k' : '';
    let h = '<div class="vn-pr-sub"><b class="vn-pr-hl">' + esc(cv.headline || '') + '</b>' + (cv.journalist ? esc(cv.journalist) : '') + '</div>';
    h += '<div class="vn-list">' + row('Type', cap(cv.type || '')) + row('Published', cv.publishDate ? prDate(cv.publishDate) : '') + row('Reach', reach)
      + row('Featured', (cv.stylesFeature || []).join(', ')) + row('Celebrity', cv.celebRef || '')
      + row('From the loan to', cv.pullId ? safe(() => { const pl = pulls().find(x => x.id === cv.pullId); return pl ? (pl.client || pl.invoiceNo || '') : ''; }, '') : '') + '</div>';
    const url = /^https?:\/\//.test(String(cv.url || '')) ? String(cv.url) : '';
    const more = [{ label: 'Edit', run: () => { VN.closeSheet(); if (has('openCoverageModal')) openCoverageModal(id); } },
      { label: 'Draft follow-on pitches', run: () => { VN.closeSheet(); if (has('prLeverageHit')) prLeverageHit(id); } },
      { label: 'Draft a social post', run: () => { VN.closeSheet(); if (has('agentSend')) agentSend('pr', 'Draft an Instagram caption for @veniacollection celebrating this press hit: ' + (cv.outlet || '') + ' — "' + (cv.headline || '') + '". VENIA voice: editorial, spare, no emojis. Include a link-in-bio CTA.'); } },
      '-', { label: 'Delete this coverage', danger: true, run: () => { VN.closeSheet(); if (has('prDeleteCoverage')) prDeleteCoverage(id); } }];
    const opts = { more };
    if (url) opts.action = { label: 'Open the story', run: () => { try { window.open(url, '_blank', 'noopener'); } catch(e){} } };
    VN.sheet(cv.outlet || 'Coverage', h, opts);
  }
  function covRows(c){
    const list = $('#ag-coverage-list', c);
    if (list && !list.__vnTap) {
      list.__vnTap = true;
      list.addEventListener('click', ev => {
        const card = ev.target.closest('.ag-cov-card'); if (!card) return;
        const id = (/openCoverageModal\('([^']+)'\)/.exec(card.getAttribute('onclick') || '') || [])[1]; if (!id) return;
        ev.stopPropagation(); ev.preventDefault(); covSheet(id);
      }, true);
    }
    $$('.ag-stat-l', c).forEach(l => { if (l.children.length) return; const w = l.textContent.replace(/\b(Coverage|Reach|Value|Links)\b/g, m => m.toLowerCase()); if (w !== l.textContent) l.textContent = w; });
    // Build 865: the duplicates note is a rounded panel like the rest, in plain
    // words. Merge duplicates stays Keeter's to press.
    const mb = $('button[onclick^="prCovMergeDuplicates"]', c), dup = mb && mb.parentElement;
    if (dup) {
      setCls(dup, 'vn-pr-dup', true);
      const sp = $(':scope > span', dup);
      if (sp) [...sp.childNodes].forEach(n => {
        if (n.nodeType !== 3) return;
        const w = n.data.replace(/\s+—\s+the totals above count (it|them) more than once\./, (m, w1) => '. The total above counts ' + (w1 === 'it' ? 'each copy' : 'every copy') + '.');
        if (w !== n.data) n.data = w;
      });
    }
  }
  function prAfter(sc){
    wireGestures();
    watch('pr');
    $$('.ag-actions button[onclick^="openPrCart"]', sc).forEach(b => { if (b.getAttribute('aria-label') !== '+ Loan samples') b.setAttribute('aria-label', '+ Loan samples'); });
    const s = section('pr');
    if (sc.dataset.vnPr !== s) sc.dataset.vnPr = s;
    tidyPress(sc, s);
    if (s === 'hits') { const c = content(sc); if (c) covRows(c); return; }
    if (s === 'pitches') { pitchPanel(sc); pitchRows(sc); return; }
    if (s === 'editors') contactsTidy(sc);
    if (s !== 'pulls') { const c = content(sc), st = c && $(':scope > .vn-pr-pane', c); if (st) st.remove(); return; }
    const c = content(sc); const list = c && $('#ag-pr-pulls-list', c);
    if (!list) return;
    let p = $(':scope > .vn-pr-pane', c);
    if (!p || p.previousElementSibling !== list) { if (p) p.remove(); p = document.createElement('div'); p.className = 'vn-pr-pane'; list.insertAdjacentElement('afterend', p); wirePress(p); }
    const html = pressHTML(c);
    if (p.__html !== html) { p.__html = html; p.innerHTML = html; }
  }
  const onPulls = () => section('pr') === 'pulls';
  const prC = () => content($('#cp-screen-pr'));
  /* The pitch "Draft ▾" menu in the title bar and the agent cards on
     Contacts: each line clicks the classic button or card it stands for. */
  const draftBtn = (frag) => $$('#cp-screen-pr .ag-actions .pr-draft-pop button').find(b => (b.getAttribute('onclick') || '').indexOf(frag) >= 0) || null;
  const prDraft = (label, frag) => ({ label, when: () => section('pr') === 'pitches' && !!draftBtn(frag), go: () => { const b = draftBtn(frag); if (b) b.click(); } });
  function cardsSheet(title, cards){
    if (!cards.length) return;
    const box = document.createElement('div');
    box.innerHTML = '<div class="vn-list">' + cards.map((c, i) => '<button type="button" class="vn-row" data-i="' + i + '"><span class="vn-pr-main">' + esc(txt($('.ag-wf-title', c)) || txt(c))
      + (txt($('.ag-wf-desc', c)) ? '<small>' + esc(txt($('.ag-wf-desc', c))) + '</small>' : '') + '</span><span class="vn-pr-chev" aria-hidden="true">›</span></button>').join('') + '</div>';
    box.addEventListener('click', ev => { const b = ev.target.closest('[data-i]'); if (!b) return; VN.closeSheet(); const c = cards[+b.dataset.i]; if (c) c.click(); });
    VN.sheet(title, box);
  }
  const prCards = () => $$('.ag-workflows .ag-wf', prC() || document.createElement('div'));
  const covBtn = (frag) => classicBtn(prC(), frag);
  VN.module('pr', {
    title: 'Press',
    views: [
      { label: 'Samples out', nav: "'pulls'", also: ["'pull-intel'"] },
      { label: 'Pitches', nav: "'pitches'" },
      { label: 'Contacts', nav: "'editors'", also: ['prShowContacts'] },
      { label: 'Coverage', nav: "'hits'" }
    ],
    more: [
      { label: 'Item tags', when: onPulls, go: () => tagsSheet(prC()) },
      { label: 'Press kit', when: () => onPulls() && !!$('#ag-pr-kit', prC() || document.createElement('div')), go: () => kitSheet(prC()) },
      { label: 'Samples out this season', when: () => onPulls() && !!pressStats(prC()), go: () => VN.sheet('Samples out this season', '<p class="vn-pr-p">' + esc(plainPr(pressStats(prC()))) + '</p>') },
      { get label(){ const n = storiesN(prC()); return n + ' stor' + (n === 1 ? 'y' : 'ies') + ' to pitch'; }, when: () => onPulls() && storiesN(prC()) > 0,
        go: () => { const b = classicBtn($('#ag-pr-moments', prC()), "agNavGo('pr','pitches')"); if (b) b.click(); } },
      prDraft('Write a pitch', 'veniaWriteOpen'),
      prDraft('Story angles', 'cmdPRAngles'),
      prDraft('Cold pitch', 'cmdPRPitch('),
      prDraft('Cold pitch queue', 'cmdPRFollowUp'),
      { label: 'Ask about contacts', when: () => section('pr') === 'editors' && prCards().length > 0, go: () => cardsSheet('Ask about contacts', prCards()) },
      { label: 'Coverage one-pager', when: () => section('pr') === 'hits' && !!covBtn('prCoverageOnePager'), go: () => { const b = covBtn('prCoverageOnePager'); if (b) b.click(); } },
      { label: 'Samples out history', nav: "'pull-intel'" },
      { label: 'Celebrity moments', nav: "'celebs'" },
      { label: 'Press overview', nav: "'overview'" },
      { label: 'Press settings', nav: "'pr-prefs'" }
    ],
    /* Press opens on Samples out, on the filter that has records in it.
       A workspace with pitches or coverage but no samples opens on Pitches;
       an empty one on Samples out, with its first steps. Build 779: the
       move waits until the classic app has kept its overview page (wireAgent
       at 60 ms), so "Press overview" in "…" is the overview again. */
    home(){
      let n = 0;
      const go = () => {
        if (!safe(() => AGENTS.pr._overview, null) && n++ < 10) { setTimeout(go, 50); return; }
        if (!pulls().length && anyPress()) { VN.clickNav('pr', "'pitches'"); VN.schedule(); return; }
        VN.clickNav('pr', "'pulls'");
        setTimeout(() => {
          try {
            const all = pulls();
            if (all.length && !all.some(p => p.status === 'active')) setPullFilter(prC(), 'all');
          } catch(e){}
          VN.schedule();
        }, 150);
      };
      setTimeout(go, 80);
    },
    after: (sc) => { if (sc) prAfter(sc); }
  });

  /* ═══ SOCIAL ══════════════════════════════════════════════════════════ */
  const socView = (sc) => { const b = sc && $('.soc-views .soc-view.active', sc); const m = b && /socGo\('([a-z]+)'/.exec(b.getAttribute('onclick') || ''); return m ? m[1] : ''; };
  function socTo(v){
    const sc = $('#cp-screen-mk');
    const tap = () => { const b = sc && $('.soc-views .soc-view[onclick*="socGo(\'' + v + '\')"]', sc); if (b) b.click(); else if (has('socGo')) socGo(v); VN.schedule(); };
    if (section('mk') !== 'social') { VN.clickNav('mk', "'social'"); setTimeout(tap, 120); } else tap();
  }
  const socIs = (v) => () => section('mk') === 'social' && socView($('#cp-screen-mk')) === v;
  /* ── Build 781: what goes out next, and what it still needs ─────────────
     Read only. Each post's date, caption and photo come from the classic
     readers (socWhen, socVariant, socThumb) over STATE.mkPosts; nothing is
     written and no Instagram call is made. Every button opens the classic
     sheet it stands for (socOpenPost, socReplaceOpen, socDraftsOpen,
     socNewPost, socImportOpen), on a tap only. */
  const pad2 = (n) => (n < 10 ? '0' : '') + n;
  const todayKey = () => { const d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); };
  const dayNo = (k) => { const t = Date.parse(k + 'T12:00:00Z'); return isNaN(t) ? null : Math.round(t / 864e5); };
  const daysTo = (k) => { const a = dayNo(k), b = dayNo(todayKey()); return a == null || b == null ? null : a - b; };
  const socDay = (k) => { const x = new Date(k + 'T12:00:00'); return isNaN(x) ? '' : x.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); };
  const socShort = (k) => { const x = new Date(k + 'T12:00:00'); return isNaN(x) ? '' : x.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
  const relDay = (k) => { const n = daysTo(k); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n > 1 && n <= 14 ? 'in ' + n + ' days' : n < -1 ? n * -1 + ' days ago' : ''; };
  const KIND = { single: 'Single image', carousel: 'Carousel', reel: 'Reel', story: 'Story', document: 'Document' };
  const PLAT = { instagram: 'Instagram', tiktok: 'TikTok', linkedin: 'LinkedIn', facebook: 'Facebook', pinterest: 'Pinterest', youtube: 'YouTube', threads: 'Threads' };
  const socPosts = () => safe(() => (STATE.mkPosts || []).filter(Boolean), []);
  const socCampId = () => safe(() => SOC.campaign || '', '');   // the classic campaign filter (view state)
  const whenOf = (p) => String(safe(() => socWhen(p), '') || '');
  const capOf = (p) => String(safe(() => (socVariant(p) || {}).caption, '') || '').trim();
  const picOf = (p) => String(safe(() => socThumb(p), '') || '');
  const platOf = (p) => String(safe(() => socPlatform(p), 'instagram') || 'instagram');
  const postName = (p) => String((p && p.title) || 'Untitled post');
  function needs(p){
    const out = [];
    if (!picOf(p)) out.push({ k: 'photo', w: 'a photo' });
    if (!capOf(p) && p.kind !== 'story') out.push({ k: 'caption', w: 'a caption' });
    if (!whenOf(p)) out.push({ k: 'date', w: 'a date' });
    (p.blockingIssues || []).filter(b => b && !/^No asset/i.test(String(b))).forEach(b => out.push({ k: 'issue', w: String(b) }));
    return out;
  }
  const andList = (a) => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  function needsLine(n){
    const w = n.filter(x => x.k !== 'issue').map(x => x.w), iss = n.filter(x => x.k === 'issue').map(x => x.w);
    return [w.length ? 'Needs ' + andList(w) : '', iss.join('. ')].filter(Boolean).join('. ');
  }
  // Build 1000: Today names a post going out today in the words its sheet uses.
  VN.socPostState = (p) => safe(() => p.status === 'published' ? 'Posted'
    : liveOf(p.id) ? 'Live on Instagram, mark it posted' : (needsLine(needs(p)) || 'Ready to post'), '');
  function socPlan(){
    const camp = socCampId();
    const all = socPosts().filter(p => !camp || p.campaignId === camp);
    const open = all.filter(p => p.status !== 'archived' && p.status !== 'published');
    const planned = open.filter(p => typeof p.sequenceOrder === 'number' || whenOf(p));
    const loose = open.filter(p => planned.indexOf(p) < 0);           // drafts and ideas with no date
    const byDay = {};
    socPosts().filter(p => p.status !== 'archived' && p.status !== 'published' && p.kind !== 'story').forEach(p => { const d = whenOf(p); if (d && (typeof p.sequenceOrder === 'number' || d)) (byDay[d] = byDay[d] || []).push(p.id); });
    const t = todayKey();
    const key = (p) => whenOf(p) || ('9999-' + String(1e6 + (typeof p.sequenceOrder === 'number' ? p.sequenceOrder : 0)));
    const items = planned.slice().sort((a, b) => key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0).map(p => {
      const d = whenOf(p);
      return { p, d, late: !!d && d < t, clash: d && (byDay[d] || []).length > 1 ? byDay[d].length : 0, n: needs(p) };
    });
    const camps = safe(() => (STATE.mkCampaigns || []).filter(Boolean), []);
    const cn = camp ? ((camps.find(c => c.id === camp) || {}).name || '') : '';
    return { all, planned: items, loose, posted: all.filter(p => p.status === 'published').length, camp: cn };
  }
  const trouble = (x) => x.late || x.n.length > 0 || x.clash > 0;
  /* Build 999: one word for where a post stands, read by the post's sheet,
     the calendar list, the grid and Today, so a post never reads "Ready" in
     one place and "draft" in another. Display only; the stored status stays. */
  function postWord(p, x){
    if (!p) return '';
    if (p.status === 'published') return 'Posted';
    if (p.status === 'archived') return 'Archived';
    if (p.status === 'proposed') return 'Suggested';
    return (x && x.n ? x.n : needs(p)).length ? 'Planned' : 'Ready';
  }
  VN.socPostWord = (p) => safe(() => postWord(p), '');
  const openCap = (id) => { socOpenPost(id); setTimeout(() => { const t = document.getElementById('soc-p-cap'); if (t) try { t.focus(); } catch(e){} }, 80); };
  let mkNx = null;
  /* Build 817: planned posts that went live on Instagram (paired by caption,
     type and day in the classic socLiveMatches), for the campaign in view. */
  const liveMatches = (pl) => { const ids = new Set(pl.planned.map(x => x.p.id)); return safe(() => socLiveMatches(), []).filter(m => ids.has(m.post.id)); };
  const liveOf = (id) => safe(() => socLiveMatches(), []).find(m => m.post.id === id) || null;
  /* Build 819: a sure pairing (caption, type and day all fit) is marked
     posted by itself, once each time the live feed is read; the panel says
     so with Undo while that change is still the last one. A pairing found by
     day alone still asks below. */
  let autoAt = 0, autoDone = null;
  function autoMark(){
    const at = safe(() => (SOC_LIVE && !SOC_LIVE.error && SOC_LIVE.at) || 0, 0);
    if (!at || at === autoAt || !has('socAutoMarkPosted')) return false;
    autoAt = at;
    const done = safe(() => socAutoMarkPosted(), []) || [];
    if (!done.length) return false;
    autoDone = { label: safe(() => window.socAutoMarkLabel, ''), list: done };
    if (has('socRender')) setTimeout(() => safe(() => socRender()), 0);
    return true;
  }
  function autoPanel(){
    if (!autoDone || safe(() => mkSocialUndoAvailable(), '') !== autoDone.label) return null;
    const l = autoDone.list, m = l[0];
    return { head: 'Marked as posted', quiet: true, label: 'Undo', run: () => socUndo(),
      text: l.length === 1 ? postName(m.post) + ' is live on Instagram' : plural(l.length, 'planned post') + ' are live on Instagram',
      sub: (l.length === 1 ? 'Posted ' + socDay(socLocalDay(m.live.at)) + '. ' : '') + 'Photos and captions are kept, and the grid shows ' + (l.length === 1 ? 'it' : 'each') + ' once.' };
  }
  function nextPost(pl){
    const auto = autoPanel(); if (auto) return auto;
    const went = liveMatches(pl);
    if (went.length === 1) { const m = went[0];
      return { text: postName(m.post) + ' is live on Instagram', sub: 'Posted ' + socDay(socLocalDay(m.live.at)) + '. Mark it posted so it shows once.', label: 'Mark posted', run: () => socMarkPostedMany(went) }; }
    if (went.length > 1) return { text: plural(went.length, 'planned post') + ' are live on Instagram', sub: andList(went.slice(0, 3).map(m => postName(m.post))) + (went.length > 3 ? ' and more' : '') + '.', label: 'Mark ' + went.length + ' posted', run: () => socMarkPostedMany(went) };
    const late = pl.planned.find(x => x.late);
    if (late) return { text: 'Post or move ' + postName(late.p), sub: 'It was planned for ' + socDay(late.d) + '. If it went out, mark it posted. If not, open it and pick a new day.', label: 'Mark posted', run: () => socMarkPosted(late.p.id), late: true };
    const gap = pl.planned.find(trouble);
    if (gap) {
      const id = gap.p.id, nm = postName(gap.p), f = gap.n[0];
      const when = gap.d ? 'Goes out ' + socDay(gap.d) + (relDay(gap.d) ? ', ' + relDay(gap.d) : '') : 'No date yet';
      const rest = gap.n.slice(1).filter(x => x.k !== 'issue').map(x => x.w);
      const sub = when + (rest.length ? '. Also needs ' + andList(rest) : '') + '.';
      // Build 948: Add photo does what the post's own Add photo does: open it and pick from the device.
      if (f && f.k === 'photo') return { text: 'Add a photo to ' + nm, sub, label: 'Add photo', run: () => { socOpenPost(id); const api = window.__vnSocPhotosApi; if (api && api.pickFiles) api.pickFiles(id); else socReplaceOpen(id); } };
      if (f && f.k === 'caption') return { text: 'Write the caption for ' + nm, sub, label: 'Write caption', run: () => openCap(id) };
      if (f && f.k === 'date') return { text: 'Pick a date for ' + nm, sub: 'It holds a place on the grid but has no day yet.', label: 'Open', run: () => socOpenPost(id) };
      if (f && f.k === 'issue') return { text: 'Check ' + nm + ' before it goes out', sub: f.w, label: 'Open', run: () => socOpenPost(id) };
      return { text: plural(gap.clash, 'post') + ' on ' + socDay(gap.d), sub: 'Move one if you meant one post a day.', label: 'Open', run: () => socOpenPost(id) };
    }
    const nx = pl.planned[0];
    if (nx) return { text: 'Next out: ' + postName(nx.p) + (nx.d ? ', ' + (relDay(nx.d) && daysTo(nx.d) <= 1 ? relDay(nx.d) : socDay(nx.d)) : ''), sub: 'Every planned post has a photo, a caption and a date.' };
    if (pl.loose.length) return { text: 'Give a draft a date', sub: plural(pl.loose.length, 'draft') + ' waiting with no date. A date puts it on the grid.', label: 'See drafts', run: () => socDraftsOpen() };
    return null;
  }
  function socHead(pl){
    const n = pl.planned.length;
    const last = pl.planned.map(x => x.d).filter(Boolean).sort().pop();
    const todo = pl.planned.filter(trouble).length;
    const b = n ? plural(n, 'post') + ' planned' + (last ? ' through ' + socShort(last) : '') : 'Nothing planned yet';
    const bits = [pl.camp ? 'In ' + pl.camp : '', n ? (todo ? todo + ' still need' + (todo === 1 ? 's' : '') + ' something' : 'All ready to go') : '', pl.posted ? pl.posted + ' posted' : ''].filter(Boolean);
    // Build 805/806: one line ("7 posts planned through Dec 11 · 7 still need something").
    const more = bits.length || pl.loose.length;
    return '<div class="vn-pr-head vn-mk-head vn-mk-one"><b>' + esc(b) + '</b>' + (more ? '<span class="vn-mk-sep" aria-hidden="true"> · </span>' : '') + '<span' + (todo ? ' class="vn-mk-todo"' : '') + '>' + esc(bits.join(' · '))
      + (pl.loose.length ? (bits.length ? ' · ' : '') + '<button type="button" class="vn-pr-link" data-act="drafts">' + esc(plural(pl.loose.length, 'draft') + ' with no date') + '</button>' : '') + '</span></div>';
  }
  function postRow(x){
    const p = x.p, pic = picOf(p);
    const note = x.late ? 'Was due, not marked as posted' : x.n.length ? needsLine(x.n) + (x.clash ? '. Same day as another post' : '') : x.clash ? 'Same day as another post' : 'Ready';
    const meta = [KIND[p.kind] || 'Post', PLAT[platOf(p)] || cap(platOf(p))].join(' · ');
    const rt = x.d ? socDay(x.d) : 'No date', rs = x.d ? relDay(x.d) : '';
    return '<div class="vn-row vn-mk-row" role="button" tabindex="0" data-id="' + esc(p.id) + '">'
      + (pic ? '<img class="vn-mk-th" src="' + esc(pic) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">' : '<span class="vn-mk-th vn-mk-th-none" aria-hidden="true">No photo</span>')
      + '<div class="vn-mk-main">' + esc(postName(p)) + '<small class="' + (trouble(x) ? 'vn-mk-need' : 'vn-mk-ok') + '">' + esc(note) + '</small><small>' + esc(meta) + '</small></div>'
      + '<div class="vn-rt vn-mk-rt' + (x.late ? ' vn-late' : '') + '">' + esc(rt) + (rs ? '<small>' + esc(rs) + '</small>' : '') + '</div></div>';
  }
  /* An empty workspace: what Social is for, in three steps. */
  function socStart(){
    return '<div class="vn-pr-start vn-mk-start"><b>Plan your posts</b><p>Lay out the next posts as they will look on your grid, see what each one still needs, and keep your photos in one place.</p>'
      + '<ol class="vn-pr-first">'
      + '<li><b>Add a post</b><span>A title and a day. The photo and caption can come later.</span></li>'
      + '<li><b>Bring in photos</b><span>From your product photos or a link to an image.</span></li>'
      + '<li><b>Check what is missing</b><span>Each post shows whether it still needs a photo, a caption or a date.</span></li>'
      + '</ol><div class="vn-pr-start-b"><button type="button" class="vn-pr-ghost" data-act="new">+ New post</button>'
      + '<button type="button" class="vn-pr-ghost" data-act="import">Import photos</button></div></div>';
  }
  function paneHTML(pl, v){
    if (!pl.all.length && !pl.camp && !socPosts().length) { mkNx = null; return socStart(); }
    mkNx = nextPost(pl);
    let h = (mkNx ? nextPanel(mkNx) : '') + socHead(pl);
    if (v !== 'feed' || !pl.planned.length) return h;
    // Build 783: on a phone the grid itself is the list (each tile shows its
    // day and what it needs), so the rows wait in Calendar.
    const max = VN.isPhone() ? 0 : 6, rows = pl.planned.slice(0, max);
    if (rows.length) h += '<div class="vn-list vn-mk-list">' + rows.map(postRow).join('') + '</div>';
    // Build 806: no "See all N in Calendar" here; Calendar is the tab beside Grid.
    return h;
  }
  function wireSoc(p){
    if (p.__vnWired) return; p.__vnWired = true;
    const act = (ev) => {
      const a = ev.target.closest('[data-act]');
      if (a) {
        const k = a.dataset.act;
        if (k === 'next') { if (mkNx && mkNx.run) mkNx.run(); }
        else if (k === 'drafts' && has('socDraftsOpen')) socDraftsOpen();
        else if (k === 'cal') socTo('calendar');
        else if (k === 'new' && has('socNewPost')) socNewPost();
        else if (k === 'import' && has('socImportOpen')) socImportOpen();
        VN.schedule(); return;
      }
      const r = ev.target.closest('.vn-mk-row'); if (r && has('socOpenPost')) socOpenPost(r.dataset.id);
    };
    p.addEventListener('click', act);
    p.addEventListener('keydown', ev => { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.classList.contains('vn-mk-row')) { ev.preventDefault(); act(ev); } });
  }
  function socPane(sc, v){
    const wrap = $('.ag-content .soc-wrap', sc);
    let p = wrap && $(':scope > .vn-mk-pane', wrap);
    if (!wrap || (v !== 'feed' && v !== 'calendar')) { if (p) p.remove(); return null; }
    const pl = socPlan();
    const views = $(':scope > .soc-views', wrap);
    if (!p) { p = document.createElement('div'); p.className = 'vn-mk-pane'; wireSoc(p); }
    if (views ? p.previousElementSibling !== views : wrap.firstElementChild !== p) { if (views) views.insertAdjacentElement('afterend', p); else wrap.insertBefore(p, wrap.firstChild); }
    const html = paneHTML(pl, v);
    if (p.__html !== html) { p.__html = html; p.innerHTML = html; }
    setCls(p, 'vn-mk-first', !!$(':scope > .vn-mk-start', p));
    return pl;
  }
  /* Grid tiles say what they still need in words ("No photo") in place of
     the "!" and "⚠" chips; the calendar's rows say it too, and past days
     step back. Attributes and our own small spans only. */
  function tileWord(x){
    // Build 806: a late post's date turns red (data-vn-late) instead of a "Late" badge.
    if (x.late) return '';
    const f = x.n[0];
    if (f && f.k === 'photo') return 'No photo';
    if (f && f.k === 'caption') return 'No caption';
    if (f && f.k === 'issue') return 'Check';
    if (x.clash) return 'Same day';
    return '';
  }
  // Build 788: the post type in a word ("Reel"), in place of the small glyph
  // the classic tile draws, so the grid says what each post is.
  const TYPE_WORD = { '\u25A3': 'Photo', '\u2750': 'Carousel', '\u25B6': 'Reel', '\u25CD': 'Story', '\u25A4': 'Document' };
  function socTiles(sc, pl){
    const m = {}; pl.planned.forEach(x => { m[x.p.id] = x; });
    $$('.soc-grid .soc-tile[data-plan="1"]', sc).forEach(t => {
      const x = m[t.dataset.id], w = x ? tileWord(x) : '';
      if ((t.getAttribute('data-vn-miss') || '') !== w) { if (w) t.setAttribute('data-vn-miss', w); else t.removeAttribute('data-vn-miss'); }
      // Build 999: a ready tile says "Ready", the word its sheet, the calendar and Today use.
      const rd = !!(x && !w && !x.late && postWord(x.p, x) === 'Ready');
      if (t.hasAttribute('data-vn-ready') !== rd) { if (rd) t.setAttribute('data-vn-ready', ''); else t.removeAttribute('data-vn-ready'); }
      const lt = !!(x && x.late);
      if (t.hasAttribute('data-vn-late') !== lt) { if (lt) t.setAttribute('data-vn-late', ''); else t.removeAttribute('data-vn-late'); }
      const k = $('.soc-tile-bot > .soc-chip:first-child', t);
      if (k && !k.children.length) {
        const g = k.textContent.trim(), word = TYPE_WORD[g];
        if (word) { k.textContent = word; k.classList.add('vn-mk-type'); }
        if (k.classList.contains('vn-mk-type')) {
          const lab = k.textContent + ': ' + (t.getAttribute('title') || '') + '. Opens the post.';
          if (t.getAttribute('aria-label') !== lab) t.setAttribute('aria-label', lab);
        }
      }
    });
  }
  /* Build 788: tapping a planned post opens it; the square at its top left
     still selects it for the bar (Earlier, Later, Replace and the rest).
     Dragging still swaps two posts, now with a finger too: once a press has
     held long enough to lift the tile, the page stops scrolling under it,
     so the move reaches the classic drag instead of being taken as a scroll.
     The classic handlers do the work (socOpenPost, socToggle through the
     classic click, socSwap through the classic drag); nothing is written here. */
  const inGrid = (el) => el && el.closest && el.closest('html.vn-on #cp-screen-mk #soc-grid');
  /* Build 791: dragging with a mouse moves a post to where you drop it.
     The post follows the pointer, a bar shows where it will land (before or
     after the post under the pointer), and on release the plan's order is
     written once through the classic mkSequenceReorder (one step, one Undo
     in the bar), the same call the classic swap makes. A press that barely
     moves is still a click, so it opens the post. Fingers keep the classic
     press-and-hold swap. */
  let MD = null, mdAte = false;
  const planTiles = (g) => $$(':scope > .soc-tile[data-plan="1"]', g);
  function mdClear(){
    if (!MD) return;
    if (MD.ghost) MD.ghost.remove();
    if (MD.tile) MD.tile.classList.remove('vn-mk-lift');
    if (MD.mark) MD.mark.classList.remove('vn-mk-ins-b', 'vn-mk-ins-a');
    document.documentElement.classList.remove('vn-mk-dragging');
    MD = null;
  }
  function mdTarget(x, y){
    const g = MD.grid;
    const ts = planTiles(g).filter(t => t !== MD.tile);
    if (!ts.length) return null;
    // the planned post under the pointer, or the nearest one when it is over a gap or a posted tile
    let best = null, bd = Infinity;
    ts.forEach(t => {
      const r = t.getBoundingClientRect();
      const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
      const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = t; }
    });
    if (!best) return null;
    const r = best.getBoundingClientRect();
    return { tile: best, after: x > r.left + r.width / 2 };
  }
  function mdMove(ev){
    if (!MD) return;
    const dx = ev.clientX - MD.x, dy = ev.clientY - MD.y;
    if (!MD.on) {
      if (dx * dx + dy * dy < 36) return;
      MD.on = true;
      const r = MD.tile.getBoundingClientRect();
      // A plain picture of the post: its photo if it has one, else its title and type.
      const gh = document.createElement('div'); gh.className = 'vn-mk-ghost';
      const img = $('img', MD.tile), ty = $('.vn-mk-type', MD.tile);
      gh.innerHTML = (img ? '<img src="' + esc(img.getAttribute('src') || '') + '" alt="">' : '<span class="vn-mk-ghost-t">' + esc(String(MD.tile.getAttribute('title') || '').split(' · ')[0].slice(0, 48)) + '</span>')
        + (ty ? '<span class="vn-mk-ghost-k">' + esc(ty.textContent) + '</span>' : '');
      gh.style.width = r.width + 'px'; gh.style.height = r.height + 'px';
      MD.ox = MD.x - r.left; MD.oy = MD.y - r.top;
      document.body.appendChild(gh); MD.ghost = gh;
      MD.tile.classList.add('vn-mk-lift');
      document.documentElement.classList.add('vn-mk-dragging');
    }
    ev.preventDefault();
    MD.ghost.style.transform = 'translate(' + (ev.clientX - MD.ox) + 'px,' + (ev.clientY - MD.oy) + 'px)';
    const tg = mdTarget(ev.clientX, ev.clientY);
    if (MD.mark && (!tg || MD.mark !== tg.tile)) MD.mark.classList.remove('vn-mk-ins-b', 'vn-mk-ins-a');
    MD.to = tg;
    if (tg) { MD.mark = tg.tile; tg.tile.classList.toggle('vn-mk-ins-a', tg.after); tg.tile.classList.toggle('vn-mk-ins-b', !tg.after); }
    // keep the grid scrolling under the pointer near the top or bottom edge
    const sc = MD.scroller;
    if (sc) {
      const sr = sc.getBoundingClientRect();
      if (ev.clientY < sr.top + 60) sc.scrollTop -= 14; else if (ev.clientY > sr.bottom - 60) sc.scrollTop += 14;
    }
  }
  function mdUp(){
    document.removeEventListener('pointermove', mdMove, true);
    document.removeEventListener('pointerup', mdUp, true);
    document.removeEventListener('pointercancel', mdCancel, true);
    if (!MD) return;
    const was = MD;
    if (!was.on) { MD = null; return; }      // a click: it opens the post
    mdAte = true; setTimeout(() => { mdAte = false; }, 400);
    const tg = was.to;
    const shown = planTiles(was.grid).map(t => t.dataset.id);
    mdClear();
    if (!tg || !has('mkSequenceReorder')) return;
    const id = was.id, rest = shown.filter(x => x !== id);
    let at = rest.indexOf(tg.tile.dataset.id); if (at < 0) return;
    if (tg.after) at += 1;
    rest.splice(at, 0, id);
    if (rest.join(',') === shown.join(',')) return;
    // The grid shows the plan with the last post first, as Instagram does,
    // so the plan's own order is the reverse of what is on screen.
    const order = rest.slice().reverse();
    try { mkSequenceReorder(order); } catch(e){ try { if (has('socFail')) socFail(e); } catch(_){} return; }
    try { if (has('socRender')) socRender(); } catch(e){}
    VN.schedule();
  }
  function mdCancel(){ document.removeEventListener('pointermove', mdMove, true); document.removeEventListener('pointerup', mdUp, true); document.removeEventListener('pointercancel', mdCancel, true); mdClear(); }
  document.addEventListener('pointerdown', ev => {
    if (ev.pointerType !== 'mouse' || ev.button !== 0) return;
    const t = ev.target.closest && ev.target.closest('.soc-tile[data-plan="1"]');
    if (!t || !inGrid(t) || ev.target.closest('.soc-sel')) return;
    ev.stopPropagation();                    // the classic swap is for fingers now
    mdClear(); mdAte = false;
    MD = { id: t.dataset.id, tile: t, grid: t.parentElement, x: ev.clientX, y: ev.clientY, on: false, to: null, mark: null,
      scroller: t.closest('.ag-content') || document.scrollingElement };
    document.addEventListener('pointermove', mdMove, true);
    document.addEventListener('pointerup', mdUp, true);
    document.addEventListener('pointercancel', mdCancel, true);
  }, true);
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && MD) mdCancel(); });
  document.addEventListener('click', ev => {
    const t = ev.target.closest && ev.target.closest('.soc-tile[data-plan="1"]');
    if (mdAte && (!t || inGrid(t))) { mdAte = false; ev.preventDefault(); ev.stopPropagation(); return; }   // a mouse drag just ended
    if (!t || !inGrid(t) || ev.target.closest('.soc-sel')) return;
    if (safe(() => SOC_ATE_CLICK, false)) return;          // a finger drag just ended: the classic handler eats it
    if (safe(() => (SOC.sel || []).length, 0)) return;     // while picking several, a tap adds or removes one
    if (!has('socOpenPost')) return;
    ev.preventDefault(); ev.stopPropagation();
    socOpenPost(t.dataset.id);
  }, true);
  document.addEventListener('touchmove', ev => {
    if (!inGrid(ev.target)) return;
    const d = safe(() => SOC_DRAG, null);
    if (d && d.armed && ev.cancelable) ev.preventDefault();
  }, { passive: false, capture: true });
  function socAgenda(sc, pl){
    const m = {}; pl.planned.forEach(x => { m[x.p.id] = x; });
    const t = todayKey();
    $$('.soc-agenda .soc-day', sc).forEach(day => {
      let key = '';
      $$('.soc-ag', day).forEach(b => {
        setCls(b, 'vn-g-row', true);   // Build 868: gestures
        const id = (/socOpenPost\('([^']+)'\)/.exec(b.getAttribute('onclick') || '') || [])[1];
        const p = id && socPosts().find(q => q.id === id);
        if (p && !key) key = whenOf(p);
        const x = id && m[id];
        // Build 948: each row shows its picture, and its state in plain words.
        if (p) {
          const pic = picOf(p);
          let th = $(':scope > .vn-mk-agth', b);
          if (!th) { th = document.createElement('span'); th.className = 'vn-mk-agth'; b.insertBefore(th, b.firstChild); }
          const want = pic ? '<img src="' + esc(pic) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '<i>No photo</i>';
          if (th.__h !== want) { th.__h = want; th.innerHTML = want; }
          const chips = $$(':scope > .soc-chip', b), st = chips[chips.length - 1];
          const word = postWord(p, x);   // Build 999: the shared word
          if (st && st !== chips[0] && st.textContent !== word) st.textContent = word;
        }
        const w = x && trouble(x) ? (x.late ? 'Was due, not marked as posted' : x.n.length ? needsLine(x.n) : 'Same day as another post') : '';
        let s = $(':scope > .vn-mk-miss', b);
        if (!w) { if (s) s.remove(); return; }
        if (!s) { s = document.createElement('span'); s.className = 'vn-mk-miss'; const last = b.lastElementChild; b.insertBefore(s, last); }
        setTxt(s, w);
      });
      setCls(day, 'vn-mk-past', !!key && key < t);
    });
  }
  /* ── Build 783: the grid reads like the profile ────────────────────────
     One continuous grid, the way Instagram draws it: the planned posts
     first, the one going out last at top left (Instagram shows newest
     first), then what is already posted, with no section break and no grey
     filler. Presentation only: the planned tiles are the app's own buttons
     (moved, never rebuilt, so select, drag and the keyboard still work);
     the posted tiles are drawn here from the feed the app already holds in
     memory (socLiveItems), as plain links to the post on Instagram. A reel
     set to the Reels tab only is left out, as on the profile. Nothing is
     fetched, written or kept. */
  const IG_ICON = {
    reel: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3.5 8.5h17M9 3.5l3 5M14.5 3.5l3 5" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M10 11.5v6l5-3z" fill="currentColor"/></svg>',
    video: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z" fill="currentColor"/></svg>',
    carousel: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7.5" y="3" width="13.5" height="13.5" rx="2.5" fill="currentColor"/><path d="M4.5 7.5v10a2.5 2.5 0 0 0 2.5 2.5h10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
  };
  const KIND_WORD = { reel: 'Reel', video: 'Video', carousel: 'Carousel', single: 'Photo' };
  const igLink = (u) => /^https:\/\/(www\.)?instagram\.com\//.test(String(u || '')) ? String(u) : '';
  // Build 819: a live post that came from a plan opens that plan (photos,
  // captions, Open on Instagram) instead of jumping straight to Instagram.
  const planOfLive = (id) => safe(() => (STATE.mkPosts || []).find(p => p && p.status === 'published' && String(p.igMediaId || '') === String(id)), null);
  // Build 937: how a posted tile compares with your usual, once a week old.
  const ratioOf = (id) => safe(() => (window.VN && VN.insights && VN.insights.ratioWord) ? VN.insights.ratioWord(id) : '', '') || '';
  function liveTile(m, first){
    const when = String(m.at || '').slice(0, 10);
    const plan = m.id ? planOfLive(m.id) : null;
    const rw = m.id ? ratioOf(m.id) : '';
    const label = [KIND_WORD[m.kind] || 'Post', when ? socShort(when) : '', rw ? 'reached ' + rw + ' your usual' : '', String(m.caption || '').replace(/\s+/g, ' ').slice(0, 90)].filter(Boolean).join(' · ');
    const href = igLink(m.permalink);
    const tag = href ? 'a' : 'span';
    return '<' + tag + ' class="vn-mk-lt' + (first ? ' vn-mk-lt0' : '') + '"' + (href ? ' href="' + esc(href) + '" target="_blank" rel="noopener noreferrer"' : '')
      + (plan ? ' data-vn-plan="' + esc(plan.id) + '"' : '')
      + ' title="' + esc(label) + '" aria-label="' + esc(label) + '">'
      + (m.mediaUrl ? '<img src="' + esc(m.mediaUrl) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">' : '<span class="vn-mk-lt-t">' + esc(String(m.caption || 'Posted').slice(0, 48)) + '</span>')
      + (IG_ICON[m.kind] ? '<span class="vn-mk-lt-i">' + IG_ICON[m.kind] + '</span>' : '')
      + (first ? '<span class="vn-mk-lt-p">Posted</span>' : '')
      + (rw ? '<span class="vn-mk-lt-r" aria-hidden="true">' + esc(rw) + '</span>' : '')
      + '</' + tag + '>';
  }
  document.addEventListener('click', ev => {
    if (!document.documentElement.classList.contains('vn-on')) return;
    const t = ev.target.closest && ev.target.closest('.vn-mk-lt[data-vn-plan]');
    if (!t || !has('socOpenPost') || ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
    ev.preventDefault(); socOpenPost(t.getAttribute('data-vn-plan'));
  });
  const dropAll = (list) => list.forEach(n => n.parentNode && n.parentNode.removeChild(n));
  /* Build 822: the grid holds its pictures while it updates. Keeter, Dec 11
     7:22 PM: "Why are these photos missing now" (Dec 12 and Dec 13 blank;
     their photos were on file and reached the phone). Every classic redraw
     (a Drive picture arriving, the photo list check, a post marked posted)
     rebuilds the grid with new picture elements, and the phone shows each
     one blank until it has loaded and decoded again. A tile whose picture
     is the same as before now keeps the one already shown. A picture that
     fails to load is asked for once more. Display only. */
  const GRID_PICS = new Map();
  function holdPics(g){
    const now = new Map();
    $$(':scope > .soc-tile img', g).forEach(im => {
      const src = im.dataset.vnSrc || im.getAttribute('src') || '';
      if (!src) return;
      const old = GRID_PICS.get(src);
      if (old && old !== im && !old.isConnected && old.complete && old.naturalWidth > 0) { im.replaceWith(old); im = old; }
      if (!im.dataset.vnSrc) im.dataset.vnSrc = src;
      if (!im.__vnRetry) {
        im.__vnRetry = true;
        im.addEventListener('error', () => {
          if (im.__vnTried) return; im.__vnTried = true;
          setTimeout(() => { if (im.isConnected) im.src = src + (src.indexOf('?') >= 0 ? '&' : '?') + 'vnr=1'; }, 1200);
        });
      }
      now.set(src, im);
    });
    GRID_PICS.clear(); now.forEach((v, k) => GRID_PICS.set(k, v));
  }
  function socGrid(sc){
    const g = $('#soc-grid', sc); if (!g) return;
    holdPics(g);
    setCls(g, 'vn-mk-g', true);
    // planned: last out at top left. Once per classic render (a new grid
    // element comes with every render, so the flag goes with it).
    if (!g.__vnRev) {
      g.__vnRev = true;
      const ps = $$(':scope > .soc-tile[data-plan="1"]', g);
      if (ps.length > 1) { const at = ps[ps.length - 1].nextSibling; ps.slice().reverse().forEach(t => g.insertBefore(t, at)); }
    }
    const live = safe(() => socLiveItems(), null);
    const feed = g.parentElement;
    let note = '';
    if (Array.isArray(live)) {
      const shown = live.filter(m => m && m.onGrid !== false && !(m.kind === 'reel' && m.sharedToFeed === false));
      const hid = live.length - shown.length;
      const sig = shown.map(m => m.id + '|' + String(m.mediaUrl || '').length + '|' + m.kind + '|' + ((planOfLive(m.id) || {}).id || '') + '|' + ratioOf(m.id)).join(',');
      const mine = $$(':scope > .vn-mk-lt', g);
      if (g.__vnLiveSig !== sig || mine.length !== shown.length) {
        dropAll(mine);
        g.insertAdjacentHTML('beforeend', shown.map((m, i) => liveTile(m, i === 0)).join(''));
        g.__vnLiveSig = sig;
      }
      setCls(g, 'vn-mk-own', true);
      // the Instagram line counts what the grid shows
      const ig = $('.soc-ig', sc);
      const sp = ig && $$(':scope > span', ig).find(x => !x.children.length && /^\d+ (live|posts?)\b/.test(x.textContent));
      if (sp) setTxt(sp, sp.textContent.replace(/^\d+ (live|posts?)\b/, plural(shown.length, 'post')));
      note = (hid ? plural(hid, 'reel') + ' set to show in the Reels tab only ' + (hid === 1 ? 'is' : 'are') + ' left out, as on Instagram. ' : '')
        + 'Collab posts started from another account don’t come through Instagram’s connection, so they aren’t shown here.';
    } else {
      dropAll($$(':scope > .vn-mk-lt', g)); g.__vnLiveSig = '';
      setCls(g, 'vn-mk-own', false);
      $$(':scope > .soc-tile[data-plan="0"]', g).forEach((t, i) => { const want = i === 0; if (t.hasAttribute('data-vn-p0') !== want) { if (want) t.setAttribute('data-vn-p0', ''); else t.removeAttribute('data-vn-p0'); } });
      const bs = $('.soc-bound-s', g);
      if (bs) note = txt(bs).replace(/ · not editable$/, '').replace(/ · unverified$/, ', not checked with Instagram') + '.';
    }
    const n0 = feed && $(':scope > .vn-mk-gnote', feed);
    if (!note) { if (n0) dropAll([n0]); return; }
    const n = n0 || document.createElement('p');
    if (!n0) n.className = 'vn-mk-gnote';
    if (n.previousElementSibling !== g) g.insertAdjacentElement('afterend', n);
    setTxt(n, note);
  }
  /* The bar for a selected post floats at the foot of the screen; its
     arrows pointed the old way round, so the words say it instead. */
  const BAR_WORD = [[/^← Earlier$/, 'Earlier'], [/^Later →$/, 'Later']];
  function socBarWords(sc){ $$('.soc-bar > .ag-btn', sc).forEach(b => reword(b, BAR_WORD)); }
  /* Plain words on the classic parts that stay: the Instagram line, the
     posted boundary, the campaign page. Text only, and only when it differs. */
  const IG_WORD = [[/^Could not check Instagram just now:.*$/, 'Can’t reach Instagram right now'], [/^not connected$/, 'Not connected']];
  const BOUND_WORD = [[/^(\d+) from your calendar( of \d+)? · unverified · not editable$/, '$1 from your calendar$2, not checked with Instagram'], [/^(\d+) from Instagram · not editable$/, '$1 from Instagram']];
  const CREATE_WORD = [[/^\+ New Campaign$/, '+ New campaign'], [/^Add to the sequence$/, 'Add to the plan'], [/^New Post$/, 'New post'], [/^Import Imagery$/, 'Import photos'], [/^Read My Sequence$/, 'Read my plan'], [/^Propose 12 Posts$/, 'Suggest 12 posts']];
  const reword = (el, list) => { if (!el || el.children.length) return; const t = el.textContent; let w = t.trim(); list.forEach(r => { w = w.replace(r[0], r[1]); }); if (w !== t.trim()) el.textContent = w; };
  function socWords(sc, v){
    const ig = $('.soc-ig', sc);
    if (ig) {
      setCls(ig, 'vn-mk-ig', true); setCls(ig, 'vn-mk-igact', ig.classList.contains('soc-ig-act'));
      $$(':scope > span', ig).forEach(s => { if (!s.children.length) { if (!s.title && /^Could not check/.test(s.textContent)) s.title = s.textContent; reword(s, IG_WORD); } });
    }
    reword($('.soc-bound-l', sc), [[/^Published$/, 'Already posted']]);
    reword($('.soc-bound-s', sc), BOUND_WORD);
    if (v === 'create') {
      const c = content(sc);
      if (c) $$('.ag-sec-title, .ag-sec-head > button, .ag-wf-title', c).forEach(el => reword(el, CREATE_WORD));
      if (c) socCreateTidy(c);
    }
    if (v === 'assets') socPhotosTidy(sc);
  }
  /* Build 863: Campaigns has one black button (+ New post, at the top);
     "+ New campaign" is a quiet one. "Add to the plan" said the same as
     + New post and Photos' Import, so it goes; the Enigma tiles keep their
     words without the small labels. The empty line says what a campaign is. */
  const CAMP_EMPTY = 'No campaigns yet. A campaign gathers posts around one story, like a launch or a season.';
  function socCreateTidy(c){
    const nb = $$('.ag-sec-head > button', c).find(b => /socCampaignOpen\(null\)/.test(b.getAttribute('onclick') || ''));
    setCls(nb, 'vn-mk-quiet', true);
    const em = $$('.soc-empty', c).find(e => /the reason a sequence exists/.test(e.textContent));
    if (em && em.textContent !== CAMP_EMPTY) em.textContent = CAMP_EMPTY;
    $$('.ag-sec-head', c).forEach(h => {
      const t = txt($('.ag-sec-title', h));
      if (!/^Add to the (plan|sequence)$/i.test(t)) return;
      setCls(h, 'vn-mk-off', true);
      const w = h.nextElementSibling;
      if (w && w.classList.contains('ag-workflows')) setCls(w, 'vn-mk-off', true);
    });
  }
  /* Build 863: Photos' Drive line had the folder, its state, Sync and Unlink
     on one line, so on a phone the state was cut short and Unlink ran off the
     edge. The folder and Sync share the first line, the state reads whole
     under them, and Unlink is in "…". "assets" reads "photos"; "0 open
     requests" is left out. */
  function socPhotosTidy(sc){
    const row = $$('.soc-ig', sc).find(r => $('button[onclick^="socDriveSync"]', r));
    setCls(row, 'vn-mk-drv', !!row);
    const plan = $('.soc-plan', sc);
    if (!plan) return;
    $$(':scope > .soc-plan-f', plan).forEach(s => {
      const b = $('b', s), tn = b && b.nextSibling;
      if (!b || !tn || tn.nodeType !== 3) return;
      const n = parseInt(b.textContent, 10) || 0;
      if (/^\s*(assets?|photos?)$/.test(tn.data)) {
        const w = n === 1 ? ' photo' : ' photos';
        if (tn.data !== w) tn.data = w;
      } else if (/^\s*open requests?$/.test(tn.data)) setCls(s, 'vn-mk-off', n === 0);
    });
  }
  /* ── the post's sheet opens with what it still needs ───────────────── */
  function socSheets(){
    const on = document.documentElement.classList.contains('vn-on');
    const retitle = (id, from, to) => {
      const el = $('#' + id + ' .modal-title'); if (!el) return;
      const want = on && txt(el) === from ? to : '';
      if ((el.getAttribute('data-vn-t') || '') !== want) { if (want) el.setAttribute('data-vn-t', want); else el.removeAttribute('data-vn-t'); }
    };
    retitle('soc-new-modal', 'New Post', 'New post');
    retitle('soc-drafts-modal', 'Unscheduled', 'Drafts with no date');
    retitle('soc-repl-modal', 'Replace Photo', 'Choose a photo');
    const m = document.getElementById('soc-post-modal'); if (!m) return;
    const body = $('.modal-body', m); if (!body) return;
    const old = $(':scope > .vn-mk-sheetnext', body);
    // A published post's sheet has no Save, so its id comes from the open itself (Build 817).
    const id = (/socSavePost\('([^']+)'\)/.exec(body.innerHTML) || [])[1] || window.__vnSocOpen || '';
    const p = on && id ? socPosts().find(q => q.id === id) : null;
    if (!p) { if (old) old.remove(); return; }
    const x = socPlan().planned.find(q => q.p.id === id) || { p, d: whenOf(p), late: false, clash: 0, n: needs(p) };
    const f = x.n[0], when = x.d ? socDay(x.d) + (relDay(x.d) ? ', ' + relDay(x.d) : '') : '';
    const rest = x.n.slice(1).filter(q => q.k !== 'issue').map(q => q.w);
    const also = rest.length ? 'Also needs ' + andList(rest) + '.' : '';
    let st;
    const went = p.status === 'published' ? null : liveOf(p.id);
    const noun = p.kind === 'story' ? 'story' : 'post';   // Build 1011
    if (p.status === 'published') st = { text: 'Posted' + (p.publishedAt ? ' ' + socDay(socLocalDay(p.publishedAt)) : ''), sub: p.igPermalink ? 'On Instagram.' : 'Marked as posted.', label: p.igPermalink ? 'Open on Instagram' : '', act: p.igPermalink ? 'ig' : '' };
    else if (went) st = { text: 'This is live on Instagram', sub: 'Posted ' + socDay(socLocalDay(went.live.at)) + '.', label: 'Mark posted', act: 'posted' };
    else if (f && f.k === 'photo') st = { text: 'This ' + noun + ' needs a photo', sub: [when ? 'Goes out ' + when + '.' : '', also].filter(Boolean).join(' '), label: 'Add photo', act: 'photo' };
    else if (f && f.k === 'caption') st = { text: 'This post needs a caption', sub: [when ? 'Goes out ' + when + '.' : '', also].filter(Boolean).join(' '), label: 'Write caption', act: 'cap' };
    else if (f && f.k === 'date') st = { text: 'This ' + noun + ' has no date', sub: 'Pick a day under Scheduled for, then Save.', label: 'Pick a date', act: 'date' };
    else if (f && f.k === 'issue') st = { text: 'Check before it goes out', sub: f.w };
    else if (x.late) st = { text: 'This was planned for ' + socDay(x.d), sub: 'If it went out, mark it posted. If not, pick a new day and Save.', label: 'Mark posted', act: 'posted', late: true };
    else if (x.clash) st = { text: 'Another post is planned for ' + socDay(x.d), sub: 'Pick another day if you meant one post a day.', label: 'Pick a date', act: 'date' };
    // Build 947: a ready post's main button is Ready to post.
    else st = { text: 'Ready for ' + when, sub: p.kind === 'story' ? 'It has its frames and a date.' : 'It has a photo, a caption and a date.', label: 'Ready to post', act: 'ready' };
    // the classic "Blocked: No asset assigned" box says the same thing
    // Build 817: the panel above says it is posted; the classic note about it goes.
    // Build 999: the classic "Status draft" line says the shared word ("Ready", "Planned", "Posted").
    const stLine = $$(':scope > div', body).find(el => el.firstChild && el.firstChild.nodeType === 3 && /^Status\s*$/.test(el.firstChild.data) && el.querySelector(':scope > b'));
    const stB = stLine && stLine.querySelector(':scope > b'), stW = postWord(p, x);
    if (stB && stW && stB.textContent !== stW) stB.textContent = stW;
    const pubNote = $$(':scope > .soc-empty', body).find(b => /^This post is already published/.test(txt(b)));
    if (pubNote) setCls(pubNote, 'vn-mk-off', true);
    const box = $$(':scope > .soc-empty', body).find(b => /^Blocked/.test(txt(b)));
    if (box) setCls(box, 'vn-mk-off', (p.blockingIssues || []).every(b => /^No asset/i.test(String(b))));
    const rb = $$('button', body).find(b => /^socReplaceOpen\(/.test(b.getAttribute('onclick') || ''));
    if (rb && !rb.children.length) { const w = picOf(p) ? 'Change photo' : 'Add photo'; if (rb.textContent !== w) rb.textContent = w; }
    // Build 817: Mark posted is always one tap away on the sheet (in the
    // foot, beside Archive), for a post Instagram did not report.
    const foot = $$('button', body).find(b => /^socArchivePost\(/.test(b.getAttribute('onclick') || ''));
    if (foot && p.status !== 'published' && !$('.vn-mk-markp', foot.parentElement)) {
      const mb = document.createElement('button'); mb.type = 'button'; mb.className = 'btn btn-ghost btn-sm vn-mk-markp'; mb.textContent = 'Mark posted';
      mb.addEventListener('click', () => { const w = liveOf(p.id); if (socMarkPosted(p.id, w && w.live)) socSheetClose('soc-post-modal'); });
      foot.insertAdjacentElement('afterend', mb);
    }
    if (p.status === 'published' && p.publishedFrom && !$('.vn-mk-unpost', body)) {
      const ub = document.createElement('button'); ub.type = 'button'; ub.className = 'vn-mk-unpost'; ub.textContent = 'Not posted? Put it back in the plan';
      ub.addEventListener('click', () => { if (socUnmarkPosted(p.id)) socSheetClose('soc-post-modal'); });
      body.appendChild(ub);
    }
    // Build 937: a posted post shows how it did (day 2, day 7, now), from
    // the numbers Social › Insights reads. Read only.
    const ig = p.status === 'published' && p.igMediaId ? String(p.igMediaId) : '';
    if (ig) safe(() => VN.insights && VN.insights.ensure && VN.insights.ensure(), null);
    const res = ig ? (safe(() => VN.insights && VN.insights.postResultHtml ? VN.insights.postResultHtml(ig) : '', '') || '') : '';
    const sig = id + '|' + JSON.stringify(st) + '|' + res;
    if (old && old.__sig === sig && old === body.firstElementChild) return;
    if (old) old.remove();
    const oldRes = $(':scope > .vn-ins-pr', body); if (oldRes) oldRes.remove();
    const el = document.createElement('div');
    el.innerHTML = nextPanel({ text: st.text, sub: st.sub, label: st.label, run: st.act ? 1 : 0, late: st.late }, 'vn-mk-sheetnext');
    const panel = el.firstElementChild; panel.__sig = sig;
    panel.addEventListener('click', ev => {
      if (!ev.target.closest('[data-act="next"]')) return;
      if (st.act === 'posted') { const w = liveOf(p.id); if (socMarkPosted(p.id, w && w.live)) socSheetClose('soc-post-modal'); }
      else if (st.act === 'ready') { const api = window.__vnSocPhotosApi; if (api && api.readyToPost) api.readyToPost(p.id); }
      else if (st.act === 'ig') { if (p.igPermalink) window.open(p.igPermalink, '_blank', 'noopener'); }
      else if (st.act === 'photo') { const b = $$('#soc-post-modal button').find(q => /^socReplaceOpen\(/.test(q.getAttribute('onclick') || '')); if (b) b.click(); }
      else { const f2 = document.getElementById(st.act === 'cap' ? 'soc-p-cap' : 'soc-p-date'); if (f2) { f2.scrollIntoView({ block: 'center', behavior: 'smooth' }); try { f2.focus({ preventScroll: true }); } catch(e){} } }
    });
    body.insertBefore(panel, body.firstChild);
    if (res) panel.insertAdjacentHTML('afterend', res);
  }
  // Build 937: when Insights' numbers arrive, an open sheet and the grid show them.
  window.addEventListener('vn:insights', () => { try { socSheets(); } catch(e){} try { VN.schedule(); } catch(e){} });
  (function keepOpenId(){
    if (typeof window.socOpenPost !== 'function') { setTimeout(keepOpenId, 800); return; }
    if (window.socOpenPost.__vn817) return;
    const o = window.socOpenPost;
    const w = function(id){ window.__vnSocOpen = id; return o.apply(this, arguments); };
    w.__vn817 = true; window.socOpenPost = w;
  })();
  (function watchSocSheets(){
    if (!document.body) { setTimeout(watchSocSheets, 1500); return; }
    const IDS = ['soc-post-modal', 'soc-new-modal', 'soc-drafts-modal', 'soc-repl-modal'];
    const hook = () => IDS.forEach(id => { const m = document.getElementById(id); if (m && !m.__vnWatch) { m.__vnWatch = true; new MutationObserver(socSheets).observe(m, { childList: true }); socSheets(); } });
    new MutationObserver(hook).observe(document.body, { childList: true });
    hook();
  })();

  /* ── Build 868: Press and Social take the coreOS gestures (rule 6) ─────
     Samples out (a pull that is out): swipe right marks every piece still
     out returned in good condition, as Mark all returned does, without its
     question; swipe left moves its return date a week later. A pull with a
     fee or deposit has no swipe, so money is never settled by a gesture.
     Pitches: swipe right takes the pitch's next step (Mark sent, opened,
     reply, published: records only, nothing is emailed); swipe left moves
     its follow-up a week later. Social's calendar list: swipe right marks
     a post posted, swipe left moves it to the next day. Hold opens each
     row's menu. Every swipe shows the Undo bar. Rows never drag here. */
  const isoIn = (base, n) => { const d = new Date((base || todayKey()) + 'T12:00:00'); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); };
  const pullOf = (id) => pulls().find(x => x.id === id) || null;
  const hasFee = (p) => !!(p && p.feeType && p.feeType !== 'none') || Number(p && p.feeAmount) > 0;
  const pullOut = (p) => !!(p && p.status === 'active' && stillOut(p).length);
  const repaintPr = () => { try { if (has('prRepaintLists')) prRepaintLists(); } catch(e){} VN.schedule(); };
  function pullItems(id){
    const c = prC();
    const card = c && $$('#ag-pr-pulls-list .pr-pull-card', c).find(k => (k.getAttribute('onclick') || '').indexOf("'" + id + "'") >= 0);
    const p = pullOf(id);
    const items = [{ label: 'Open', run: () => prOpenDetail(id) }];
    if (pullOut(p) && !hasFee(p)) items.push({ label: 'All back', run: () => pullBack(id) }, { label: 'Due back a week later', run: () => pullLater(id) });
    return items.concat(card ? $$('button[onclick]', card).map(b => {
      const oc = b.getAttribute('onclick') || '';
      return { label: /prSetWorkingPull/.test(oc) ? 'Log item tag taps here' : /prDeletePull/.test(oc) ? 'Delete this draft' : plainPr(b.title || txt(b)), danger: /Delete/.test(oc), run: () => b.click() };
    }) : []);
  }
  function pullBack(id){
    const p = pullOf(id); if (!pullOut(p) || hasFee(p)) return;
    const was = VN.keep(p), wasWorking = safe(() => STATE.workingPullId, null), now = new Date().toISOString();
    itemsOf(p).forEach(i => { if (!i.returned) { i.returned = true; i.returnedAt = now; i.returnCondition = 'good'; } });
    p.status = 'returned'; p.returnedAt = now; p.updatedAt = now;
    if (wasWorking === id) STATE.workingPullId = null;
    try { window.save(); } catch(e){}
    try { logActivity('PR Pull complete: ' + (p.client || '') + ', all back (swipe)'); } catch(e){}
    repaintPr();
    VN.undoBar('All back: ' + (p.client || 'samples'), () => { VN.putBack(STATE.prPulls, was); if (wasWorking === id) STATE.workingPullId = id; try { window.save(); } catch(e){} repaintPr(); });
  }
  function pullLater(id){
    const p = pullOf(id); if (!pullOut(p) || hasFee(p) || !has('prPullSetReturnDate')) return;
    const old = String(p.returnDate || ''), t = todayKey();
    const when = isoIn(old && old > t ? old.slice(0, 10) : t, 7);
    prPullSetReturnDate(id, when); repaintPr();
    VN.undoBar('Due back ' + socDay(when) + ': ' + (p.client || 'samples'), () => { prPullSetReturnDate(id, old); repaintPr(); });
  }
  const pitchOf = (id) => safe(() => (STATE.prPitches || []).find(x => x && x.id === id), null);
  const pitchIdOf = (card) => (/openPitchModal\('([^']+)'\)/.exec(card.getAttribute('onclick') || '') || [])[1] || '';
  function pitchStep(id){
    const p = pitchOf(id), st = p && PSTEP[p.status]; if (!st || !has('prUpdatePitchStatus')) return;
    const was = VN.keep(p);
    VN.quiet(() => prUpdatePitchStatus(id, st[0])); VN.schedule();
    VN.undoBar(st[1].replace(/^Mark /, '').replace(/^./, c => c.toUpperCase()) + ': ' + (p.publication || 'pitch'), () => { VN.putBack(STATE.prPitches, was); try { agRenderPitches(); } catch(e){} });
  }
  const pitchLive = (p) => !!(p && ['sent', 'opened'].includes(p.status));
  function pitchLater(id){
    const p = pitchOf(id); if (!pitchLive(p)) return;
    const was = VN.keep(p), t = todayKey(), old = String(p.followUpDate || '').slice(0, 10);
    p.followUpDate = isoIn(old && old > t ? old : t, 7); p.updatedAt = new Date().toISOString();
    try { window.save(); } catch(e){}
    try { agRenderPitches(); } catch(e){}
    VN.schedule();
    VN.undoBar('Follow up ' + socDay(p.followUpDate) + ': ' + (p.publication || 'pitch'), () => { VN.putBack(STATE.prPitches, was); try { agRenderPitches(); } catch(e){} });
  }
  function pitchItems(id){
    const p = pitchOf(id); if (!p) return [];
    const st = PSTEP[p.status];
    const items = [{ label: 'Open', run: () => pitchSheet(id) }];
    if (st) items.push({ label: st[1], run: () => pitchStep(id) });
    if (pitchLive(p)) {
      items.push({ label: 'Follow up a week later', run: () => pitchLater(id) });
      items.push({ label: 'Draft a follow-up', run: () => { if (has('prDraftFollowUp')) prDraftFollowUp(id); } });
      items.push({ label: 'They passed', run: () => { if (has('prUpdatePitchStatus')) prUpdatePitchStatus(id, 'passed'); } });
    }
    return items;
  }
  const postIdOf = (b) => (/socOpenPost\('([^']+)'\)/.exec(b.getAttribute('onclick') || '') || [])[1] || '';
  const postOpen = (p) => !!(p && p.status !== 'published' && p.status !== 'archived');
  function postDone(id){
    const p = socPosts().find(q => q.id === id); if (!postOpen(p)) return;
    if (has('socMarkPostedMany') && VN.quiet(() => socMarkPostedMany([{ post: { id }, live: null }]))) {
      VN.undoBar('Posted: ' + postName(p), () => { if (has('mkSocialUndo') && mkSocialUndo()) { try { socRender(); } catch(e){} } });
    }
  }
  function postLater(id){
    const p0 = socPosts().find(q => q.id === id); if (!postOpen(p0) || !has('mkSocialTx')) return;
    const from = whenOf(p0); if (!from) return;
    const to = isoIn(from, 1);
    try {
      mkSocialTx('Moved ' + postName(p0) + ' to ' + socDay(to), ['mkPosts'], () => {
        const p = mkFind('mkPosts', id); if (!p) return;
        const v = socVariant(p); if (!v) return;
        v.scheduledAt = to;
        try { mkPostTouch(p, false); } catch(e){ p.updatedAt = new Date().toISOString(); }
      });
    } catch(e){ return; }
    try { socRender(); } catch(e){}
    VN.undoBar('Moved to ' + socDay(to) + ': ' + postName(p0), () => { if (has('mkSocialUndo') && mkSocialUndo()) { try { socRender(); } catch(e){} } });
  }
  function wireGestures(){
    const G = VN.gestures; if (!G || wireGestures.done) return; wireGestures.done = true;
    G.register({
      row: el => el.closest('#cp-screen-pr .vn-pr-pane .vn-pr-row[data-id]'),
      id: t => t.dataset.id,
      menu: t => pullItems(t.dataset.id),
      swipe: t => { const p = pullOf(t.dataset.id); return pullOut(p) && !hasFee(p) ? { right: 'All back', left: 'A week later' } : null; },
      onSwipe: (t, dir) => { if (dir === 'right') pullBack(t.dataset.id); else pullLater(t.dataset.id); }
    });
    G.register({
      row: el => el.closest('#cp-screen-pr #ag-pitches-list .ag-pitch-card'),
      id: t => pitchIdOf(t),
      menu: t => pitchItems(pitchIdOf(t)),
      swipe: t => { const p = pitchOf(pitchIdOf(t)); if (!p) return null; const st = PSTEP[p.status]; const o = {}; if (st) o.right = st[1].replace(/^Mark /, '').replace(/^./, c => c.toUpperCase()); if (pitchLive(p)) o.left = 'A week later'; return (o.right || o.left) ? o : null; },
      onSwipe: (t, dir) => { const id = pitchIdOf(t); if (dir === 'right') pitchStep(id); else pitchLater(id); }
    });
    G.register({
      row: el => el.closest('#cp-screen-mk .soc-agenda .soc-ag'),
      ok: t => !!postIdOf(t),
      id: t => postIdOf(t),
      menu: t => {
        const id = postIdOf(t), p = socPosts().find(q => q.id === id);
        const items = [{ label: 'Open', run: () => socOpenPost(id) }];
        if (postOpen(p)) items.push({ label: 'Mark posted', run: () => postDone(id) }, { label: 'Move to the next day', run: () => postLater(id) });
        return items;
      },
      swipe: t => postOpen(socPosts().find(q => q.id === postIdOf(t))) ? { right: 'Posted', left: 'Next day' } : null,
      onSwipe: (t, dir) => { const id = postIdOf(t); if (dir === 'right') postDone(id); else postLater(id); }
    });
  }
  function mkAfter(sc){
    wireGestures();
    watch('mk');
    const s = section('mk'), v = s === 'social' ? socView(sc) : '';
    const want = s + (v ? ':' + v : '');
    if (sc.dataset.vnMk !== want) sc.dataset.vnMk = want;
    // Build 761: the launch page is "Plan a launch", not the internal "Launch
    // Machine" (that label stays in the page, hidden).
    if (s === 'mkShowLaunch') {
      const ml = $$('#cmd-launch .micro-label', sc).find(x => /launch machine/i.test(txt(x)));
      if (ml) {
        setCls(ml, 'vn-mk-off', true);
        const prev = ml.previousElementSibling;
        if (!prev || !prev.classList.contains('vn-mk-h')) { const h = document.createElement('div'); h.className = 'vn-mk-h'; h.textContent = 'Plan a launch'; ml.insertAdjacentElement('beforebegin', h); }
      }
    }
    if (s !== 'social') return;
    autoMark();
    const pl = socPane(sc, v);
    if (pl && v === 'feed') socTiles(sc, pl);
    if (v === 'feed') { socGrid(sc); socBarWords(sc); }
    setCls(sc, 'vn-mk-autoundo', v === 'feed' && !!autoPanel());   // Build 819: Undo said once, in the panel
    if (pl && v === 'calendar') socAgenda(sc, pl);
    socWords(sc, v);
    socSheets();
  }
  VN.module('mk', {
    title: 'Social',
    views: [
      { label: 'Grid', go: () => socTo('feed'), is: socIs('feed') },
      { label: 'Calendar', go: () => socTo('calendar'), is: socIs('calendar') },
      { label: 'Photos', go: () => socTo('assets'), is: socIs('assets') },
      { label: 'Campaigns', go: () => socTo('create'), is: socIs('create') }
    ],
    /* Build 781: "Social overview" is gone from here: Social has had no
       overview page since Build 708, so the line did nothing. */
    more: [
      { get label(){ return 'Drafts with no date (' + socPlan().loose.length + ')'; }, when: () => has('socDraftsOpen') && socPlan().loose.length > 0, go: () => socDraftsOpen() },
      { label: 'Plan a launch', nav: 'mkShowLaunch' },
      { label: 'Write a pitch or email', nav: 'mkShowWriter', when: () => !!$('#cp-screen-mk .ag-nav-item[onclick*="mkShowWriter"]') },
      { label: 'Social settings', nav: "'mk-prefs'" },
      // Build 863: Unlink moved here from the Photos line (it still asks first).
      { label: 'Unlink the Drive folder', when: () => socIs('assets')() && has('socDriveForget') && !!$('#cp-screen-mk .soc-ig button[onclick^="socDriveForget"]'), go: () => socDriveForget() },
      // Build 806: the tile shape switch lives here, not above the grid.
      { head: 'Tile shape', when: () => socIs('feed')() && has('socSetRatio') },
      ...['1:1', '4:5', '3:4'].map(r => ({ label: r === '1:1' ? 'Square (1:1)' : r === '4:5' ? 'Portrait (4:5)' : 'Tall (3:4)',
        when: () => socIs('feed')() && has('socSetRatio'),
        is: () => { const on = $('#cp-screen-mk .soc-ratio.on'); return !!on && on.textContent.trim() === r; },
        go: () => { socSetRatio(r); VN.schedule(); } }))
    ],
    primary: (act, btns) => btns.find(b => /new post/i.test(txt(b))) || btns.find(b => b.classList.contains('ag-btn-primary')) || null,
    home(){ setTimeout(() => { if (section('mk') !== 'social') VN.clickNav('mk', "'social'"); VN.schedule(); }, 80); },
    after: (sc) => { if (sc) mkAfter(sc); }
  });

  /* Brand moved to brand.js in Build 784 (its own file, loaded after this one). */
})();
