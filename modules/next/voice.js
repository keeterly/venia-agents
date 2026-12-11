/* VENIA OS next design: the voice modules, Press · Social · Brand (Build 758).
   This file's VN.module('pr' | 'mk' | 'br') replace the quick configs in
   next.js (it loads after it).
   PRESENTATION ONLY. Nothing here writes STATE, calls save() or keeps storage.
   Every button clicks the classic element it stands for (or, in a sheet, a
   copy of the classic block whose inline handlers are the app's own); classic
   parts that give way are hidden with classes under html.vn-on.
   - Press opens on Pulls with the list first: Out · Returned · All drives the
     classic filter pills; the stat strip, garment-tag bar, stories pointer and
     press kit block move into "…" and one quiet line under the list.
   - Social: Grid · Calendar · Assets are the app's own Feed / Calendar /
     Assets views (Create, Launch, Writer in "…").
   - Brand: Voice is home, with one health line in place of the explainer box;
     the word lists, phrases and boilerplate fold into rows that open in place. */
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
        if (r.target.closest && r.target.closest('.vn-pr-pane, .vn-br-row')) continue;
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
    .replace(/\bpieces\b/gi, 'items').replace(/\bpiece\b/gi, 'item').replace(/\bworking pull\b/gi, 'working send').replace(/\bpulls\b/g, 'sends').replace(/\bpull\b/g, 'send');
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
  function pullRow(card){
    const id = (/prOpenDetail\('([^']+)'\)/.exec(card.getAttribute('onclick') || '') || [])[1];
    const p = pulls().find(x => x.id === id); if (!p) return '';
    const n = (p.items || []).length, back = (p.items || []).filter(i => i && i.returned).length;
    const late = safe(() => pullIsOverdue(p), false), left = safe(() => pullDaysLeft(p), null);
    const rt = p.status === 'returned' ? 'Returned'
      : p.status === 'draft' ? 'Draft'
      : late ? Math.abs(left) + ' days late'
      : p.returnDate ? 'Back ' + prDate(p.returnDate) : 'Out';
    const working = safe(() => STATE.workingPullId === p.id, false) && (p.status === 'active' || p.status === 'draft');
    const sub = [p.contact, (p.pullType || 'Editorial'), n ? (p.status === 'active' && back ? back + ' of ' + n + ' back' : n + ' item' + (n === 1 ? '' : 's')) : '', working ? 'item tag taps log here' : ''].filter(Boolean).join(' · ');
    const dots = $$('button[onclick]', card).length;
    return '<div class="vn-row vn-pr-row" role="button" tabindex="0" data-id="' + esc(p.id) + '">'
      + '<div class="vn-pr-main">' + esc(p.client || 'Untitled') + '<small>' + esc(sub) + '</small></div>'
      + '<div class="vn-rt vn-pr-rt' + (late ? ' vn-late' : '') + '">' + esc(rt) + '</div>'
      + (dots ? '<button type="button" class="vn-pr-dots" aria-label="Actions for ' + esc(p.client || 'these samples') + '" data-dots="' + esc(p.id) + '">…</button>' : '')
      + '</div>';
  }
  function pressHTML(c){
    const all = pulls(), f = pullFilter(c);
    const out = all.filter(p => p.status === 'active').length, ret = all.filter(p => p.status === 'returned').length;
    const drafts = all.filter(p => p.status === 'draft').length, late = all.filter(p => safe(() => pullIsOverdue(p), false)).length;
    const opts = [['active', 'Out', out]].concat(drafts ? [['draft', 'Drafts', drafts]] : [], [['returned', 'Returned', ret]], late ? [['overdue', 'Late', late]] : [], [['all', 'All', all.length]]);
    let h = '<div class="vn-pr-filter" role="tablist">' + opts.map(o => '<button type="button" role="tab" aria-selected="' + (o[0] === f) + '" class="' + (o[0] === f ? 'on' : '') + '" data-f="' + o[0] + '">'
      + esc(o[1]) + (o[0] === 'all' ? '' : ' <span>' + o[2] + '</span>') + '</button>').join('') + '</div>';
    const cards = $$('#ag-pr-pulls-list .pr-pull-card', c);
    if (cards.length) h += '<div class="vn-list">' + cards.map(pullRow).join('') + '</div>';
    else {
      const empty = !all.length ? 'No samples out yet. Use + Send samples when you lend or gift items to press or stylists.'
        : f === 'active' ? 'Nothing is out right now.' : 'Nothing here.';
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
      + '<p class="vn-pr-p vn-pr-dim">Taps log to one send of samples: set it from its row’s “…”.</p>';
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
  function prAfter(sc){
    watch('pr');
    $$('.ag-actions button[onclick^="openPrCart"]', sc).forEach(b => { if (b.getAttribute('aria-label') !== '+ Send samples') b.setAttribute('aria-label', '+ Send samples'); });
    const s = section('pr');
    if (sc.dataset.vnPr !== s) sc.dataset.vnPr = s;
    tidyPress(sc, s);
    if (s === 'hits') { const c = content(sc); if (c) covDots(c); return; }
    if (s !== 'pulls') return;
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
    /* Press opens on Samples out, on the filter that has records in it;
       with no samples out at all it opens on Pitches (its own nav item). */
    home(){
      if (!pulls().length) { VN.clickNav('pr', "'pitches'"); VN.schedule(); return; }
      VN.clickNav('pr', "'pulls'");
      setTimeout(() => {
        try {
          const all = pulls();
          if (all.length && !all.some(p => p.status === 'active')) setPullFilter(prC(), 'all');
        } catch(e){}
        VN.schedule();
      }, 150);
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
  function mkAfter(sc){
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
    // Instagram's state reads as one quiet line; its retry stays a button.
    const ig = $('.soc-ig', sc);
    if (ig && !ig.classList.contains('vn-mk-ig')) ig.classList.add('vn-mk-ig');
  }
  VN.module('mk', {
    title: 'Social',
    views: [
      { label: 'Grid', go: () => socTo('feed'), is: socIs('feed') },
      { label: 'Calendar', go: () => socTo('calendar'), is: socIs('calendar') },
      { label: 'Assets', go: () => socTo('assets'), is: socIs('assets') }
    ],
    more: [
      { label: 'Plan campaigns', go: () => socTo('create') },
      { label: 'Plan a launch', nav: 'mkShowLaunch' },
      { label: 'Write a pitch or email', nav: 'mkShowWriter', when: () => !!$('#cp-screen-mk .ag-nav-item[onclick*="mkShowWriter"]') },
      { label: 'Social overview', nav: "'overview'" },
      { label: 'Social settings', nav: "'mk-prefs'" }
    ],
    primary: (act, btns) => btns.find(b => /new post/i.test(txt(b))) || btns.find(b => b.classList.contains('ag-btn-primary')) || null,
    home(){ setTimeout(() => { if (section('mk') !== 'social') VN.clickNav('mk', "'social'"); VN.schedule(); }, 80); },
    after: (sc) => { if (sc) mkAfter(sc); }
  });

  /* ═══ BRAND ═══════════════════════════════════════════════════════════ */
  const OPEN = new Set();            // which folded rows are open: this page view only
  function brBlocks(c){
    const kids = [...c.children].filter(k => !k.classList.contains('vn-br-row') && !k.classList.contains('vn-br-health'));
    const find = (fn) => kids.find(fn) || null;
    return {
      intro: find(k => /voice ships with the app/i.test(txt(k).slice(0, 200)) || !!classicBtn(k, 'brEditToneDoc')),
      words: find(k => /approved vocabulary/i.test(txt(k)) && /words to avoid/i.test(txt(k))),
      phrases: find(k => /example phrases/i.test(txt(k).slice(0, 80))),
      guard: find(k => !!$('#br-toneGuard', k)),
      boiler: find(k => k.id === 'br-boilerplate')
    };
  }
  function countLine(block, re){
    // "None yet" lists read as none; otherwise count the words/phrases shown.
    if (!block) return '';
    const cols = $$(':scope > div', block);
    const n = (col) => { const items = $$('span, li, .ag-tone-chip, [data-word]', col).filter(x => !x.querySelector('*') && txt(x) && !/^(none yet|\+ ?add.*)$/i.test(txt(x))); return /none yet/i.test(txt(col)) && !items.length ? 0 : items.length; };
    return re(cols, n);
  }
  function foldRow(c, key, block, title, sub){
    if (!block) return;
    let r = block.previousElementSibling;
    if (!r || !r.classList.contains('vn-br-row') || r.dataset.k !== key) {
      r = document.createElement('button'); r.type = 'button'; r.className = 'vn-row vn-br-row'; r.dataset.k = key;
      r.innerHTML = '<span class="vn-br-main"><span class="vn-br-t"></span><small></small></span><span class="vn-br-chev" aria-hidden="true">›</span>';
      r.addEventListener('click', () => { if (OPEN.has(key)) OPEN.delete(key); else OPEN.add(key); VN.schedule(); });
      block.insertAdjacentElement('beforebegin', r);
    }
    setTxt($('.vn-br-t', r), title); setTxt($('small', r), sub);
    const open = OPEN.has(key);
    if (r.getAttribute('aria-expanded') !== String(open)) r.setAttribute('aria-expanded', String(open));
    setCls(r, 'open', open);
    setCls(block, 'vn-br-fold', true); setCls(block, 'vn-br-open', open);
    // the first and last folded rows round the group's corners
  }
  function brAfter(sc){
    watch('br');
    const s = section('br');
    if (sc.dataset.vnBr !== s) sc.dataset.vnBr = s;
    if (s !== 'tone') return;
    const c = content(sc); if (!c) return;
    const b = brBlocks(c);
    // One health line in place of the explainer box (kept, hidden).
    if (b.intro) {
      setCls(b.intro, 'vn-br-intro', true);
      let hl = b.intro.previousElementSibling;
      if (!hl || !hl.classList.contains('vn-br-health')) {
        hl = document.createElement('div'); hl.className = 'vn-br-health';
        hl.innerHTML = '<span class="vn-br-dot" aria-hidden="true"></span><span class="vn-br-ht"></span><span class="vn-br-acts"></span>';
        hl.addEventListener('click', ev => { const a = ev.target.closest('[data-oc]'); if (!a) return; const t = classicBtn(b.intro.isConnected ? b.intro : brBlocks(content(sc)).intro, a.dataset.oc); if (t) t.click(); VN.schedule(); });
        b.intro.insertAdjacentElement('beforebegin', hl);
      }
      const bad = $$('span', b.intro).find(x => /●/.test(txt(x)));
      const rest = bad && bad.nextElementSibling;
      let line;
      const why = txt(rest).replace(/^—\s*/, '');
      if (bad && /empty/i.test(why)) line = 'Your tone document is empty, so drafts use the built-in voice.';
      else if (bad) line = (txt(bad).replace(/^●\s*/, '').replace(/\bNOT\b/, 'not') + ': ' + why).trim();
      else line = 'Your tone document is in use. Every draft writes with it.';
      setTxt($('.vn-br-ht', hl), line.charAt(0).toUpperCase() + line.slice(1));
      setCls(hl, 'warn', !!bad);
      const acts = $('.vn-br-acts', hl);
      const others = $$('button[onclick]', b.intro).filter(x => !/brEditToneDoc/.test(x.getAttribute('onclick')));
      const sig = others.map(x => txt(x)).join('|');
      if (acts.__sig !== sig) {
        acts.__sig = sig;
        acts.innerHTML = others.map(x => '<button type="button" class="vn-br-pill" data-oc="' + esc((/^([a-zA-Z]+)\(/.exec(x.getAttribute('onclick')) || [])[1] || '') + '">' + esc(txt(x)) + '</button>').join('');
      }
    }
    const words = countLine(b.words, (cols, n) => { const a = cols[0] ? n(cols[0]) : 0, v = cols[1] ? n(cols[1]) : 0; return a || v ? a + ' to use · ' + v + ' to avoid' : 'None yet'; });
    foldRow(c, 'words', b.words, 'Words to use and avoid', words);
    const ph = b.phrases ? (/none yet/i.test(txt(b.phrases)) ? 'None yet' : 'Phrases the drafts can lean on') : '';
    foldRow(c, 'phrases', b.phrases, 'Example phrases', ph);
    const g = b.guard && $('#br-toneGuard', b.guard);
    foldRow(c, 'guard', b.guard, 'Tone guard', g && g.options[g.selectedIndex] ? txt(g.options[g.selectedIndex]) : '');
    const bp = b.boiler ? $$('#boilerplate-blocks > div input', b.boiler).map(i => i.value).filter(Boolean) : [];
    foldRow(c, 'boiler', b.boiler, 'Ready-made blurbs', bp.length ? bp.length + ' blurbs: ' + bp.slice(0, 3).join(', ') + (bp.length > 3 ? '…' : '') : 'Bio, signature, press kit text');
    // group the folded rows: mark first/last for the rounded inset group
    const rows = $$(':scope > .vn-br-row', c);
    rows.forEach((r, i) => { setCls(r, 'first', i === 0); setCls(r, 'last', i === rows.length - 1); });
  }
  const onTone = () => section('br') === 'tone';
  VN.module('br', {
    title: 'Brand',
    views: [
      { label: 'Voice', nav: "'tone'" },
      { label: 'Identity', nav: "'br-prefs'" },
      { label: 'Library', nav: "'library'", also: ['brShowWatch'] }
    ],
    more: [
      { label: 'Brand overview', nav: "'overview'" },
      { label: 'Competitors', nav: 'brShowWatch' }
    ],
    home(){ setTimeout(() => { VN.clickNav('br', "'tone'"); VN.schedule(); }, 120); },
    primary: (act, btns) => {
      if (onTone()) {
        const c = content($('#cp-screen-br'));
        const t = c && classicBtn(c, 'brEditToneDoc');
        return ownPrimary(act, 'vn-br-edit', 'Edit', t);
      }
      ownPrimary(act, 'vn-br-edit', '', null);
      return btns.find(b => /check|edit/i.test(txt(b)) && !/board/i.test(txt(b))) || null;
    },
    after: (sc) => { if (sc) brAfter(sc); }
  });
})();
