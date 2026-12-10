/* VENIA OS next design: the tech pack, as a checklist (Build 759).
   Presentation only. Nothing here writes STATE, calls save() or keeps storage
   of its own. It draws a card above the classic tech pack in the style
   panel's Tech pack tab:
   - what a factory still needs, read from the classic tpReadiness() (the same
     eleven checks the classic "8 to go" chip and the readiness board count);
   - the pack's four steps (Design, Make, Fit and pattern, Factory) as rows,
     one per classic section, each saying what it is missing;
   - one next step. A row opens THAT classic section on its own (the classic
     tpJump opens and draws it; the other sections step aside with a class),
     so every field is the classic field and every edit its handler;
   - "Preview" is the classic Print mode; Download PDF, Share, Send to
     factory and Import are the tech pack page's own buttons, clicked.
   The rest of the pack is one tap away: "Show the whole pack" in "…". */
(function(){
  'use strict';
  if (!window.VN || window.__vnTechpack) return;
  window.__vnTechpack = true;
  const VN = window.VN, $ = VN.$, $$ = VN.$$, esc = VN.esc;

  const call = (name, ...a) => { const f = window[name]; if (typeof f === 'function') { try { return f.apply(window, a); } catch(e){ console.warn('[VN techpack]', name, e); } } };
  const styleById = id => ((window.STATE || {}).styles || []).find(x => x && x.id === id) || null;
  const tpMode = () => { try { return TP_MODE; } catch(e){ return 'work'; } };   // classic, not stored
  const btn = id => document.getElementById(id);

  /* The classic working view's four steps and their sections (TP_STEPS), in
     the order a designer works. Names are the sections' own, in sentence case. */
  const STEPS = [
    { k: 'design',  n: 'Design',          secs: [['ov', 'Overview', 'Name, fabric, sizes, factory'], ['sk', 'Flats and callouts', 'Front and back sketches']] },
    { k: 'make',    n: 'Make',            secs: [['con', 'Construction', 'Seams, sewing operations, dye'], ['care', 'Care label and origin', 'Fibre, origin, care symbols']] },
    { k: 'fit',     n: 'Fit and pattern', secs: [['pom', 'Measurements', 'Base size and grading'], ['pat', 'Pattern card', 'Pieces, yield, pattern file']] },
    { k: 'factory', n: 'Factory',         secs: [['bom', 'Bill of materials', 'Fabric, trims, usage'], ['cost', 'Sign-offs and sending', 'Approvals, notes, revisions']] }
  ];
  const SEC_NAME = {}; STEPS.forEach(st => st.secs.forEach(x => { SEC_NAME[x[0]] = x[1]; }));

  /* view state for the open panel only (not stored): which section is open on
     its own ('' = the checklist, 'all' = the whole classic pack). */
  const V = { sid: null, focus: '' };

  function readiness(s){ try { return window.tpReadiness(s); } catch(e){ return { items: [], missing: 0 }; } }
  function revLine(s){
    let last = null, pend = [];
    try { last = window.tpIssueLast(s); } catch(e){}
    try { pend = last ? (window.tpIssuePending(s) || []) : []; } catch(e){}
    const rev = 'Rev ' + (s.rev || 1);
    if (!last) return rev + ', not sent to a factory yet';
    let when = ''; try { when = window.veniaDate(last.at); } catch(e){ when = String(last.at || '').slice(0, 10); }
    return rev + ', sent ' + when + (pend.length ? ', with ' + pend.length + ' change' + (pend.length > 1 ? 's' : '') + ' since' : '');
  }
  const issueBtn = () => $('#dpanel #techpack-content .tpbar button[onclick^="tpIssue"]');

  function cardHtml(s){
    const r = readiness(s), items = r.items || [];
    const total = items.length, ok = items.filter(i => i.ok).length, miss = items.filter(i => !i.ok);
    const mode = tpMode();
    if (mode === 'print') {
      return '<div class="vn-tp-card vn-tp-print">'
        + '<div class="vn-tp-top"><div><div class="vn-tp-h">Factory copy</div><div class="vn-tp-sub">What the factory sees. Costs, prices and internal notes are left out. ' + esc(revLine(s)) + '.</div></div></div>'
        + '<div class="vn-tp-acts">' + (btn('tp-print-btn') ? '<button type="button" class="vn-pri" data-a="pdf">Download PDF</button>' : '')
        + '<button type="button" class="vn-tp-b" data-a="share">Share link</button><button type="button" class="vn-tp-b" data-a="work">Back to editing</button>'
        + '<button type="button" class="vn-dots vn-tp-dots" aria-label="More" data-a="more">…</button></div></div>';
    }
    if (V.focus && V.focus !== 'all') {
      const mine = items.filter(i => i.sec === V.focus), left = mine.filter(i => !i.ok);
      const nx = miss.find(i => i.sec !== V.focus);
      return '<div class="vn-tp-card vn-tp-focus">'
        + '<div class="vn-tp-fbar"><button type="button" class="vn-tp-back" data-a="list">‹ Checklist</button>'
        + '<div class="vn-tp-ft"><b>' + esc(SEC_NAME[V.focus] || 'Section') + '</b><small>' + esc(!mine.length ? 'Optional for the factory' : left.length ? 'Still needs: ' + left.map(i => i.label.toLowerCase()).join(', ') : 'Done') + '</small></div>'
        + (nx ? '<button type="button" class="vn-tp-b" data-a="go" data-sec="' + esc(nx.sec) + '">Next: ' + esc(SEC_NAME[nx.sec] || nx.label) + '</button>' : '<button type="button" class="vn-tp-b" data-a="list">Done</button>')
        + '</div></div>';
    }
    const pctW = total ? Math.round(ok / total * 100) : 0;
    const head = miss.length ? ok + ' of ' + total + ' ready for a factory' : 'Ready for a factory';
    const first = miss[0];
    const pri = first
      ? '<button type="button" class="vn-pri" data-a="go" data-sec="' + esc(first.sec) + '">Next: ' + esc(first.label) + '</button>'
      : (issueBtn() ? '<button type="button" class="vn-pri" data-a="issue">Send to factory</button>' : '');
    let h = '<div class="vn-tp-card">'
      + '<div class="vn-tp-top"><div><div class="vn-tp-h">' + esc(head) + '</div><div class="vn-tp-sub">' + esc(revLine(s)) + '</div></div></div>'
      + '<div class="vn-tp-bar' + (miss.length ? '' : ' good') + '"><span style="width:' + pctW + '%"></span></div>'
      + '<div class="vn-tp-acts">' + pri + '<button type="button" class="vn-tp-b" data-a="preview">Preview</button>'
      + '<button type="button" class="vn-dots vn-tp-dots" aria-label="More tech pack actions" aria-haspopup="menu" data-a="more">…</button></div></div>';
    if (V.focus === 'all') {
      return h + '<button type="button" class="vn-tp-back vn-tp-allbk" data-a="list">‹ Back to the checklist</button>';
    }
    STEPS.forEach((st, i) => {
      const its = items.filter(x => st.secs.some(y => y[0] === x.sec));
      const left = its.filter(x => !x.ok).length;
      h += '<div class="vn-tp-step"><div class="vn-tp-sh"><span class="vn-tp-n' + (its.length && !left ? ' done' : '') + '">' + (its.length && !left ? '✓' : (i + 1)) + '</span>'
        + '<span>' + esc(st.n) + '</span><em>' + (its.length ? (left ? left + ' to do' : 'Done') : '') + '</em></div><div class="vn-list">';
      st.secs.forEach(x => {
        const sec = x[0], m = items.filter(y => y.sec === sec), l = m.filter(y => !y.ok);
        const state = !m.length ? '<span class="vn-tp-opt">Optional</span>' : l.length ? '<span class="vn-tp-todo">' + l.length + ' to do</span>' : '<span class="vn-tp-ok">✓</span>';
        const sub = l.length ? 'Needs ' + l.map(y => y.label.toLowerCase()).join(', ') : x[2];
        h += '<button type="button" class="vn-row vn-tp-row" data-a="go" data-sec="' + sec + '"><span class="vn-tp-rn"><b>' + esc(x[1]) + '</b><small' + (l.length ? ' class="warn"' : '') + '>' + esc(sub) + '</small></span><span class="vn-rt">' + state + '</span><i aria-hidden="true">›</i></button>';
      });
      h += '</div></div>';
    });
    return h;
  }

  function moreItems(s){
    const items = [];
    const mode = tpMode();
    if (mode !== 'print') items.push({ label: 'Preview the factory copy', run: () => act('preview') });
    items.push({ label: 'Download PDF', run: () => act('pdf') });
    if (btn('tp-share-btn')) items.push({ label: 'Share a link with the factory', run: () => act('share') });
    if (mode !== 'print' && issueBtn()) items.push({ label: 'Send to factory (issue a revision)', run: () => act('issue') });
    if (btn('tp-import-btn')) items.push({ label: 'Import a pack (Sheet or PDF)', run: () => act('import') });
    items.push('-');
    if (mode !== 'print') items.push(V.focus === 'all' ? { label: 'Back to the checklist', run: () => act('list') } : { label: 'Show the whole pack', run: () => act('all') });
    items.push({ label: 'Readiness of every style', run: () => act('board') });
    if (btn('tp-save-btn') && mode === 'work') items.push({ label: 'Save now', run: () => act('save') });
    return items;
  }

  let host = null, pane = null;
  function act(a, sec){
    const s = styleById(V.sid); if (!s) return;
    const P = document.getElementById('dpanel');
    const toTop = (any) => {
      if (!P || !host) return;
      const bar = P.querySelector(':scope > .vn-dptabs');
      const y = Math.max(0, host.getBoundingClientRect().top - P.getBoundingClientRect().top + P.scrollTop - (bar ? bar.offsetHeight : 0) - 8);
      if (any ? Math.abs(P.scrollTop - y) > 4 : P.scrollTop > y) P.scrollTop = y;
    };
    if (a === 'go' && sec) {
      if (tpMode() === 'print') { const w = btn('tp-mode-work'); if (w) w.click(); }
      V.focus = sec; mark();
      call('tpJump', sec);          // classic: opens that section and draws the pack
      // tpJump scrolls its section into view (smoothly, after two frames); the
      // section sits right under the card here, so bring the card back up.
      [60, 300, 650].forEach(t => setTimeout(() => { repaint(); toTop(true); }, t));
      return;
    }
    if (a === 'list') { V.focus = ''; mark(); repaint(); toTop(); return; }
    if (a === 'all') { V.focus = 'all'; mark(); repaint(); return; }
    if (a === 'preview') { const b = btn('tp-mode-print'); if (b) b.click(); V.focus = ''; mark(); setTimeout(repaint, 60); toTop(); return; }
    if (a === 'work') { const b = btn('tp-mode-work'); if (b) b.click(); V.focus = ''; mark(); setTimeout(repaint, 60); return; }
    if (a === 'pdf') {
      if (tpMode() !== 'print') { const b = btn('tp-mode-print'); if (b) b.click(); mark(); setTimeout(repaint, 60); }
      setTimeout(() => { const p = btn('tp-print-btn'); if (p) p.click(); }, 250);
      return;
    }
    if (a === 'share') { const b = btn('tp-share-btn'); if (b) b.click(); return; }
    if (a === 'import') { const b = btn('tp-import-btn'); if (b) b.click(); return; }
    if (a === 'save') { const b = btn('tp-save-btn'); if (b) b.click(); return; }
    if (a === 'issue') { const b = issueBtn(); if (b) b.click(); setTimeout(repaint, 300); return; }
    if (a === 'board') {
      // The tech pack page's Board: close the panel (which hands the pack back)
      // and tap the rail's Tech packs, then the page's own Board pill.
      call('closeDp');
      const nav = document.querySelector('.sidebar .nav-item[data-page="techpack"]');
      if (nav) nav.click(); else call('goTo', 'techpack', null);
      setTimeout(() => { const b = btn('tp-mode-board'); if (b) b.click(); VN.schedule(); }, 160);
    }
  }

  function mark(){
    if (!pane) return;
    const f = tpMode() === 'print' ? 'print' : (V.focus || 'list');
    if (pane.dataset.vnTp !== f) pane.dataset.vnTp = f;
  }
  function repaint(){
    if (!host || !host.isConnected) return;
    const s = styleById(V.sid); if (!s) return;
    let el = $(':scope > .vn-tp', host);
    if (!el) {
      el = document.createElement('div'); el.className = 'vn-tp';
      el.addEventListener('click', ev => {
        const t = ev.target.closest('[data-a]'); if (!t || !el.contains(t)) return;
        if (t.dataset.a === 'more') { ev.stopPropagation(); if ($('.vn-menu')) { $$('.vn-menu').forEach(m => m.remove()); return; } VN.menu(t, moreItems(styleById(V.sid))); return; }
        act(t.dataset.a, t.dataset.sec);
      });
      host.appendChild(el);
    }
    mark();
    const h = cardHtml(s);
    if (el.__h !== h) { el.__h = h; el.innerHTML = h; }
  }

  /* Called by product.js each time the Tech pack tab draws. head = the tab's
     own slot above the lent #techpack-content, box = the pane holding both. */
  let mo = null, chg = null;
  function paint(head, box, s){
    if (!head || !box || !s) return;
    if (V.sid !== s.id) { V.sid = s.id; V.focus = ''; }
    host = head; pane = box;
    head.innerHTML = '';
    repaint();
    // The classic pack redraws itself after most edits; follow it.
    const tc = document.getElementById('techpack-content');
    if (tc && (!mo || mo.__el !== tc)) {
      if (mo) mo.disconnect();
      let q = 0;
      mo = new MutationObserver(() => { if (q) return; q = 1; setTimeout(() => { q = 0; repaint(); }, 30); });
      mo.observe(tc, { childList: true }); mo.__el = tc;
    }
    // A field edit saves without a redraw; re-read readiness after it.
    if (!box.__vnTpChg) { box.__vnTpChg = true; box.addEventListener('change', () => { clearTimeout(chg); chg = setTimeout(repaint, 120); }); }
  }
  VN.techpack = { paint, repaint };
})();
