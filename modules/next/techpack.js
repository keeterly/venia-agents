/* VENIA OS next design: the tech pack, as a checklist (Build 759, 760).
   Presentation only. Nothing here writes STATE, calls save() or keeps storage
   of its own. It draws a card above the classic tech pack in two places that
   now look the same:
   - the style panel's Tech pack tab (product.js lends it #techpack-content);
   - the Tech packs page itself (Product › Styles › "…" › Tech packs).
   The card:
   - what a factory still needs, read from the classic tpReadiness() (the same
     eleven checks the classic "8 to go" chip and the readiness board count);
   - the pack's four steps (Design, Make, Fit and pattern, Factory) as grouped
     lists, one row per classic section, each saying what it is missing;
   - one next step. A row opens THAT classic section on its own (the classic
     tpJump opens and draws it; the other sections step aside with a class),
     so every field is the classic field and every edit its handler;
   - "Preview"/Print is the classic Print mode; Download PDF, Share, Send to
     factory, Import and Save are the tech pack page's own buttons, clicked.
   On the page, Working · Print · Board is a segmented control (it clicks the
   page's own Working, Print and Board pills) and the rest is in "…".
   The rest of the pack is one tap away: "Show the whole pack" in "…". */
(function(){
  'use strict';
  if (!window.VN || window.__vnTechpack) return;
  window.__vnTechpack = true;
  const VN = window.VN, $ = VN.$, $$ = VN.$$, esc = VN.esc;

  const call = (name, ...a) => { const f = window[name]; if (typeof f === 'function') { try { return f.apply(window, a); } catch(e){ console.warn('[VN techpack]', name, e); } } };
  const styleById = id => ((window.STATE || {}).styles || []).find(x => x && x.id === id) || null;
  const tpMode = () => { try { return TP_MODE; } catch(e){ return 'work'; } };          // classic, not stored
  const tpStyleId = () => { try { return TP_STYLE_ID; } catch(e){ return null; } };     // classic, not stored
  const btn = id => document.getElementById(id);

  /* The classic working view's four steps and their sections (TP_STEPS), in
     the order a designer works. Names are the sections' own, in sentence case. */
  const STEPS = [
    { k: 'design',  n: 'Design',          secs: [['ov', 'Overview', 'Name, fabric, sizes, factory'], ['sk', 'Flats and callouts', 'Front and back sketches']] },
    { k: 'make',    n: 'Make',            secs: [['con', 'Construction', 'Seams, stitching, labels, packing'], ['care', 'Care label and origin', 'Fibre, origin, care symbols']] },
    { k: 'fit',     n: 'Fit and pattern', secs: [['pom', 'Measurements', 'Base size and grading'], ['pat', 'Pattern card', 'Pieces, yield, pattern file']] },
    { k: 'factory', n: 'Factory',         secs: [['bom', 'Materials list', 'Fabric, trims, labels, how much each uses'], ['cost', 'Send to factory', 'Sign-offs, notes, revisions']] }
  ];
  /* Build 764: every "Next" follows the steps as they read on screen. */
  const SEC_ORDER = []; STEPS.forEach(st => st.secs.forEach(x => SEC_ORDER.push(x[0])));
  const secIdx = k => { const i = SEC_ORDER.indexOf(k); return i < 0 ? 99 : i; };
  const byStep = list => list.slice().sort((a, b) => secIdx(a.sec) - secIdx(b.sec));
  /* The next section with something missing, after `from` (wrapping round). */
  function nextMissing(miss, from){
    const m = byStep(miss);
    if (!from) return m[0] || null;
    const fi = secIdx(from);
    return m.find(i => secIdx(i.sec) > fi) || m.find(i => i.sec !== from) || null;
  }
  /* What the factory has: "Not sent", "Sent Dec 10", "2 changes since". */
  function sendState(s){
    let last = null, pend = [];
    try { last = window.tpIssueLast(s); } catch(e){}
    if (!last) return { t: 'Not sent', warn: true };
    try { pend = window.tpIssuePending(s) || []; } catch(e){}
    if (pend.length) return { t: pend.length + ' change' + (pend.length > 1 ? 's' : '') + ' since Rev ' + last.rev, warn: true };
    let when = ''; try { when = window.veniaDate(last.at); } catch(e){ when = String(last.at || '').slice(0, 10); }
    return { t: 'Rev ' + last.rev + ' sent ' + when, warn: false };
  }
  /* Build 761: the classic check names, in plain words (display only; the
     checks themselves are the classic tpReadiness). */
  const LBL = { 'Fabric on the BOM': 'Fabric on the materials list', 'Fabric yield per garment': 'Fabric used per item', 'Fiber content + origin': 'Fibre content and origin' };
  const lbl = t => LBL[t] || String(t || '').replace(/\bBOM\b/g, 'materials list');
  const SEC_NAME = {}; STEPS.forEach(st => st.secs.forEach(x => { SEC_NAME[x[0]] = x[1]; }));

  /* View state for what is on screen only (not stored): which style, and
     which section is open on its own ('' = the checklist, 'all' = the whole
     classic pack). The panel and the page never show at once (the panel
     borrows the page's #techpack-content), so they share it. */
  const V = { sid: null, focus: '' };
  /* Where the card is drawn now: kind 'panel' | 'page', host = the card's
     slot, pane = the element that carries data-vn-tp for the CSS. */
  const C = { kind: '', host: null, pane: null };

  function readiness(s){
    let r; try { r = window.tpReadiness(s); } catch(e){ r = null; }
    if (!r) return { items: [], missing: 0 };
    const items = (r.items || []).map(i => Object.assign({}, i, { label: lbl(i.label) }));
    // Build 996: open fit notes keep "Fit and pattern" open. One more item on
    // the Pattern card, only while the style has fit notes not marked done.
    const open = openFit(s);
    if (open) items.push({ sec: 'pat', label: 'Fit notes (' + open + ' open)', need: open + (open === 1 ? ' fit note still open' : ' fit notes still open'), ok: false, fit: true });
    return { missing: items.filter(i => !i.ok).length, items };
  }
  const plFit = n => n + (n === 1 ? ' fit note open' : ' fit notes open');
  /* Build 996: fit notes not marked done (the Fit tab's own records). */
  function openFit(s){ return ((s && s.fitNotes) || []).filter(n => n && n.status !== 'Resolved' && String(n.issue || n.note || '').trim()).length; }
  /* "Needs a, b" for a row; an open-fit item reads as its own phrase. */
  function needs(list){
    const plain = list.filter(i => !i.need), own = list.filter(i => i.need).map(i => i.need);
    return [plain.length ? 'Needs ' + plain.map(i => i.label.toLowerCase()).join(', ') : ''].concat(own).filter(Boolean).join(' · ');
  }
  function revLine(s){
    let last = null, pend = [];
    try { last = window.tpIssueLast(s); } catch(e){}
    try { pend = last ? (window.tpIssuePending(s) || []) : []; } catch(e){}
    const rev = 'Rev ' + (s.rev || 1);
    if (!last) return rev + ', not sent to a factory yet';
    let when = ''; try { when = window.veniaDate(last.at); } catch(e){ when = String(last.at || '').slice(0, 10); }
    return rev + ', sent ' + when + (pend.length ? ', with ' + pend.length + ' change' + (pend.length > 1 ? 's' : '') + ' since' : '');
  }
  /* Build 998: Measurements once the base size is in. The factory check
     (classic tpReadiness) still wants every size graded; the row says how
     far it got instead of "Needs base size measured, graded across…".
     Returns null while the base column is empty (the classic words stand). */
  function pomLine(s){
    const pr = VN.pomSheet && VN.pomSheet.progress ? VN.pomSheet.progress(s) : null;
    if (!pr || !pr.based) return null;
    const n = pr.left, setBase = !String(s.baseSize || '').trim();
    if (n) return 'Base size done, ' + n + (n === 1 ? ' size' : ' sizes') + ' to grade';
    return setBase ? 'All sizes graded. Set ' + pr.baseSz + ' as the base size on the pattern card' : 'All sizes graded';
  }
  const tc = () => document.getElementById('techpack-content');
  const issueBtn = () => { const t = tc(); return t ? $('.tpbar button[onclick^="tpIssue"]', t) : null; };
  const onPage = () => C.kind === 'page';

  /* Build 1044: the page and the tab say "Tech Pack" (Keeter's word). */
  const EYE = '<div class="vn-tp-eye">Tech Pack</div>';
  /* No product picked (or none yet): one line, one action. */
  function emptyHtml(){
    const any = ((window.STATE || {}).styles || []).some(x => x && x.status !== 'archived');
    return '<div class="vn-tp-card vn-tp-none">' + EYE
      + '<div class="vn-tp-h">Pick a product to see its tech pack</div>'
      + '<div class="vn-tp-sub">' + (any ? 'Choose one above. Its materials, measurements and making notes are here.' : 'No products yet. Add one and its tech pack starts here.') + '</div>'
      + '<div class="vn-tp-acts">' + (any ? '<button type="button" class="vn-pri" data-a="pick">Pick a product</button>' : '<button type="button" class="vn-pri" data-a="add">Add your first product</button>') + '</div></div>';
  }
  function cardHtml(s){
    const r = readiness(s), items = r.items || [];
    const total = items.length, ok = items.filter(i => i.ok).length, miss = items.filter(i => !i.ok);
    const mode = tpMode();
    // On the page the filter row has the one "…"; in the panel the card has it.
    const dots = onPage() ? '' : '<button type="button" class="vn-dots vn-tp-dots" aria-label="More tech pack actions" aria-haspopup="menu" data-a="more">…</button>';
    if (mode === 'print') {
      const inner = !!window.__vnTpInternal;
      return '<div class="vn-tp-card vn-tp-print">'
        + '<div class="vn-tp-top"><div>' + EYE + '<div class="vn-tp-h">' + (inner ? 'Internal copy' : 'Factory copy') + '</div><div class="vn-tp-sub">'
        + (inner ? 'With target cost, landed cost and material costs. Keep this one in house. ' : 'What the factory sees. Costs and prices are left out. ')
        + esc(revLine(s)) + '.</div></div></div>'
        // Build 1024: one main button and one quiet one; the rest is in "…".
        + '<div class="vn-tp-acts">' + (btn('tp-print-btn') ? '<button type="button" class="vn-pri" data-a="pdf">Download PDF</button>' : '')
        + (onPage() ? '' : '<button type="button" class="vn-tp-b" data-a="work">Back to editing</button>')
        + dots + '</div></div>';
    }
    if (V.focus && V.focus !== 'all') {
      const mine = items.filter(i => i.sec === V.focus), left = mine.filter(i => !i.ok);
      const nx = nextMissing(miss, V.focus);
      return '<div class="vn-tp-card vn-tp-focus">'
        + '<div class="vn-tp-fbar"><button type="button" class="vn-tp-back" data-a="list">‹ Checklist</button>'
        + '<div class="vn-tp-ft"><b>' + esc(SEC_NAME[V.focus] || 'Section') + '</b><small>' + esc(!mine.length ? 'Optional for the factory' : left.length ? ((V.focus === 'pom' && pomLine(s)) || needs(left).replace(/^Needs /, 'Still needs: ')) : 'Done') + '</small></div>'   // Builds 996 and 998
        + (nx ? '<button type="button" class="vn-tp-b" data-a="go" data-sec="' + esc(nx.sec) + '">Next: ' + esc(SEC_NAME[nx.sec] || nx.label) + '</button>' : '<button type="button" class="vn-tp-b" data-a="list">Done</button>')
        + '<button type="button" class="vn-dots vn-tp-dots vn-tp-fdots" aria-label="Preview, PDF and more" aria-haspopup="menu" data-a="more">…</button>'
        + '</div></div>';
    }
    const pctW = total ? Math.round(ok / total * 100) : 0;
    const head = miss.length ? ok + ' of ' + total + ' ready for a factory' : 'Ready for a factory';
    const first = nextMissing(miss, '');
    const pri = first
      ? '<button type="button" class="vn-pri" data-a="go" data-sec="' + esc(first.sec) + '">Next: ' + esc(first.label) + '</button>'
      : (issueBtn() ? '<button type="button" class="vn-pri" data-a="issue">Send to factory</button>' : '');
    // The page has Print in its segmented control; the panel keeps Preview.
    const second = onPage()
      ? (V.focus === 'all' ? '' : '<button type="button" class="vn-tp-b" data-a="all">Whole pack</button>')
      : '<button type="button" class="vn-tp-b" data-a="preview">Preview</button>';
    let h = '<div class="vn-tp-card">'
      + '<div class="vn-tp-top"><div>' + EYE + '<div class="vn-tp-h">' + esc(head) + '</div><div class="vn-tp-sub">' + esc(revLine(s)) + '</div></div></div>'
      + '<div class="vn-tp-bar' + (miss.length ? '' : ' good') + '"><span style="width:' + pctW + '%"></span></div>'
      + '<div class="vn-tp-acts">' + pri + second + dots + '</div></div>';
    if (V.focus === 'all') {
      return h + '<button type="button" class="vn-tp-back vn-tp-allbk" data-a="list">‹ Back to the checklist</button>';
    }
    h += '<div class="vn-tp-steps">';
    STEPS.forEach((st, i) => {
      const its = items.filter(x => st.secs.some(y => y[0] === x.sec));
      const left = its.filter(x => !x.ok).length;
      h += '<div class="vn-tp-step"><div class="vn-tp-sh"><span class="vn-tp-n' + (its.length && !left ? ' done' : '') + '">' + (its.length && !left ? '✓' : (i + 1)) + '</span>'
        + '<span>' + esc(st.n) + '</span><em>' + (its.length ? (left ? (left === 1 && its.some(x => x.fit) ? plFit(openFit(s)) : left + ' to do') : 'Done') : '') + '</em></div><div class="vn-list">';   // Build 996
      st.secs.forEach(x => {
        const sec = x[0], m = items.filter(y => y.sec === sec), l = m.filter(y => !y.ok);
        const snd = sec === 'cost' ? sendState(s) : null;
        // Build 998: Measurements with the base size in reads as started, not as not done.
        const pl = sec === 'pom' && l.length ? pomLine(s) : null;
        const state = snd ? '<span class="' + (snd.warn ? 'vn-tp-todo' : 'vn-tp-ok vn-tp-sent') + '">' + esc(snd.t) + '</span>'
          : !m.length ? '<span class="vn-tp-opt">Optional</span>' : pl ? '<span class="vn-tp-start">Started</span>' : l.length ? '<span class="vn-tp-todo">' + (l.length === 1 && l[0].fit ? openFit(s) + ' open' : l.length + ' to do') + '</span>' : '<span class="vn-tp-ok">✓</span>';   // Builds 996 and 998
        const sub = pl || (l.length ? needs(l) : x[2]);   // Build 996: needs() names open fit notes; Build 998: base size line
        h += '<button type="button" class="vn-row vn-tp-row" data-a="go" data-sec="' + sec + '"><span class="vn-tp-rn"><b>' + esc(x[1]) + '</b><small' + (l.length && !pl ? ' class="warn"' : '') + '>' + esc(sub) + '</small></span><span class="vn-rt">' + state + '</span><i aria-hidden="true">›</i></button>';
      });
      h += '</div></div>';
    });
    h += '</div>';
    return h + suggestHtml(s);
  }
  /* Build 1027: what the product already says, offered for the spec sheet.
     Each "Use" fills one field on this one product (the classic field's own
     handler), nothing more. Fibre content from its main fabric in Sourcing;
     care words from a saved care label template made for the same fabric. */
  function suggestions(s){
    const out = [];
    if (!s) return out;
    const cl = s.careLabel || {};
    const fibre = String(cl.fiber || s.fiberContent || '').trim();
    if (!fibre) {
      const f = fabricContent(s);
      if (f) out.push({ k: 'fibre', t: 'Fibre content', v: f.content, from: 'from ' + f.name });
    }
    const codes = (cl.codes || []).length;
    if (!codes) {
      const tp = (typeof window.careTemplateFor === 'function') ? window.careTemplateFor(s) : null;
      if (tp) out.push({ k: 'care', t: 'Care label', v: tp.name, from: 'your saved template', id: tp.id });
    }
    return out;
  }
  function fabricContent(s){
    let f = ''; try { f = window.deriveFiberContent(s.id) || ''; } catch(e){}
    return f ? { name: 'the fabrics on its materials list', content: f } : null;
  }
  function suggestHtml(s){
    const list = suggestions(s);
    if (!list.length) return '';
    return '<div class="vn-tp-sug"><div class="vn-tp-sug-h">From what you already have</div><div class="vn-list">'
      + list.map(x => '<div class="vn-row vn-tp-sug-r"><span class="vn-tp-rn"><b>' + esc(x.t) + ': ' + esc(x.v) + '</b><small>' + esc(x.from) + '</small></span>'
        + '<button type="button" class="vn-tp-use" data-a="use" data-k="' + esc(x.k) + '"' + (x.id ? ' data-id="' + esc(x.id) + '"' : '') + '>Use</button></div>').join('')
      + '</div></div>';
  }
  function useSuggestion(s, k, id){
    const x = suggestions(s).find(y => y.k === k); if (!x) return;
    if (k === 'fibre') { call('careDeriveFiber', s.id); }   // the classic "Pull from BOM"
    if (k === 'care' && typeof window.careTemplateApply === 'function') window.careTemplateApply(s.id, id || x.id);
    setTimeout(repaint, 30);
  }

  function moreItems(){
    const items = [];
    const mode = tpMode();
    // Build 1024: the factory copy's other actions live here.
    if (mode === 'print') {
      items.push({ label: window.__vnTpInternal ? 'Back to the factory copy' : 'Show costs (internal copy)', run: () => act('costs') });
    }
    if (!onPage() && mode !== 'print') items.push({ label: 'Preview the factory copy', run: () => act('preview') });
    if (mode !== 'board') items.push({ label: 'Download PDF', run: () => act('pdf') });
    if (btn('tp-share-btn')) items.push({ label: 'Share a link with the factory', run: () => act('share') });
    if (mode === 'work' && issueBtn()) items.push({ label: 'Send to factory (issue a revision)', run: () => act('issue') });
    if (btn('tp-import-btn')) items.push({ label: 'Import a pack (Sheet or PDF)', run: () => act('import') });
    if (mode === 'work' || !onPage()) items.push('-');
    if (mode === 'work') items.push(V.focus === 'all' ? { label: 'Back to the checklist', run: () => act('list') } : { label: 'Show the whole pack', run: () => act('all') });
    if (!onPage()) items.push({ label: 'Readiness of every product', run: () => act('board') });
    if (btn('tp-save-btn') && mode === 'work') items.push({ label: 'Save now', run: () => act('save') });
    return items;
  }

  /* The element that scrolls the card: the panel, or the page. */
  function scroller(){ return onPage() ? document.getElementById('page-techpack') : document.getElementById('dpanel'); }
  function stickyH(){
    if (onPage()) { const f = document.getElementById('tp-filters'); return f ? f.offsetHeight : 0; }
    const P = document.getElementById('dpanel'); const bar = P && P.querySelector(':scope > .vn-dptabs'); return bar ? bar.offsetHeight : 0;
  }
  function toTop(any){
    const S = scroller(), host = C.host;
    if (!S || !host || !host.isConnected) return;
    const y = Math.max(0, host.getBoundingClientRect().top - S.getBoundingClientRect().top + S.scrollTop - stickyH() - 8);
    if (any ? Math.abs(S.scrollTop - y) > 4 : S.scrollTop > y) S.scrollTop = y;
  }

  function act(a, sec){
    if (a === 'pick') { const sel = document.getElementById('tp-style-select'); if (sel) { sel.focus(); try { sel.showPicker(); } catch(e){} } return; }
    if (a === 'add') { call('openStyleModal'); return; }      // = "+ Product" (handleAdd on Styles)
    const s = styleById(V.sid); if (!s) return;
    if (a === 'go' && sec) {
      if (tpMode() !== 'work') { const w = btn('tp-mode-work'); if (w) w.click(); }
      V.focus = sec; mark();
      call('tpJump', sec);          // classic: opens that section and draws the pack
      // tpJump scrolls its section into view (smoothly, after two frames); the
      // section sits right under the card here, so bring the card back up.
      [60, 300, 650].forEach(t => setTimeout(() => { repaint(); toTop(true); }, t));
      return;
    }
    if (a === 'list') { V.focus = ''; mark(); repaint(); toTop(); return; }
    if (a === 'all') { V.focus = 'all'; mark(); repaint(); return; }
    if (a === 'preview') { window.__vnTpInternal = false; const b = btn('tp-mode-print'); if (b) b.click(); V.focus = ''; mark(); setTimeout(() => { repaint(); fitDoc(); }, 60); toTop(); return; }
    if (a === 'work') { const b = btn('tp-mode-work'); if (b) b.click(); V.focus = ''; mark(); setTimeout(repaint, 60); return; }
    if (a === 'pdf') {
      if (tpMode() !== 'print') { window.__vnTpInternal = false; V.focus = ''; const b = btn('tp-mode-print'); if (b) b.click(); mark(); setTimeout(repaint, 60); }
      setTimeout(() => { const p = btn('tp-print-btn'); if (p) p.click(); }, 250);
      return;
    }
    if (a === 'share') { const b = btn('tp-share-btn'); if (b) b.click(); return; }
    if (a === 'import') { const b = btn('tp-import-btn'); if (b) b.click(); return; }
    if (a === 'save') { const b = btn('tp-save-btn'); if (b) b.click(); return; }
    if (a === 'issue') { openSend(s); return; }
    if (a === 'use') { useSuggestion(s, sec && sec.k, sec && sec.id); return; }
    if (a === 'costs') { window.__vnTpInternal = !window.__vnTpInternal; call('renderTechPack', s.id); setTimeout(() => { repaint(); fitDoc(); }, 30); return; }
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
    const pane = C.pane; if (!pane) return;
    const m = tpMode();
    const f = m === 'print' ? 'print' : m === 'board' ? 'board' : (V.focus || 'list');
    if (pane.dataset.vnTp !== f) pane.dataset.vnTp = f;
  }
  function onCardClick(ev){
    const el = ev.currentTarget;
    const t = ev.target.closest('[data-a]'); if (!t || !el.contains(t)) return;
    if (t.dataset.a === 'more') { ev.stopPropagation(); if ($('.vn-menu')) { $$('.vn-menu').forEach(m => m.remove()); return; } VN.menu(t, moreItems()); return; }
    act(t.dataset.a, t.dataset.a === 'use' ? { k: t.dataset.k, id: t.dataset.id } : t.dataset.sec);
  }
  function repaint(){
    const host = C.host;
    if (!host || !host.isConnected) return;
    if (onPage()) { paintTools(); const sid = tpStyleId(); if (sid && V.sid !== sid) { V.sid = sid; V.focus = ''; } }
    const s = styleById(V.sid);
    let el = $(':scope > .vn-tp', host);
    const none = !s && onPage() && tpMode() !== 'board';
    if ((!s && !none) || (onPage() && tpMode() === 'board')) { if (el) el.remove(); mark(); return; }
    if (!el) {
      el = document.createElement('div'); el.className = 'vn-tp';
      el.addEventListener('click', onCardClick);
      host.appendChild(el);
    }
    mark();
    const h = none ? emptyHtml() : cardHtml(s);
    if (el.__h !== h) { el.__h = h; el.innerHTML = h; }
    fitDoc();
    // Build 998: the pack's measurement table gets the same plain sheet as Fit.
    if (VN.pomSheet && VN.pomSheet.decor) { try { VN.pomSheet.decor(tc()); } catch(e){ console.warn('[VN techpack] pom', e); } }
  }

  /* Build 764: on a narrow screen the factory copy (a 760px-wide document)
     is scaled to the width it has, so nothing is cut off; print is never
     scaled (the variable is read under @media screen only). */
  function fitDoc(){
    const d = document.getElementById('tp-doc'); if (!d) return;
    const wrap = d.parentElement; if (!wrap) return;
    const w = wrap.clientWidth;
    const z = (tpMode() === 'print' && w > 0 && w < 760) ? (Math.floor(w / 760 * 1000) / 1000) : 1;
    const want = z === 1 ? '' : String(z);
    if (wrap.style.getPropertyValue('--vn-tpz') !== want) { if (want) wrap.style.setProperty('--vn-tpz', want); else wrap.style.removeProperty('--vn-tpz'); }
  }
  let rz = 0;
  window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(fitDoc, 150); });

  /* ── Build 764: Send to factory, as a sheet ──────────────────────────────
     What is still missing, what changed since the factory's copy, and a note.
     Send calls the classic tpIssue with the note, so the issue (the frozen
     copy, the rev, the log line) is exactly the classic one, minus the
     browser prompt. Nothing is emailed. */
  function openSend(s){
    if (!s) return;
    let last = null, changes = [], r = { items: [] };
    try { last = window.tpIssueLast(s); } catch(e){}
    try { changes = window.tpIssueDiff(last, window.tpIssueSnapshot(s)) || []; } catch(e){ changes = []; }
    r = readiness(s);
    const miss = byStep((r.items || []).filter(i => !i.ok));
    const nextRev = last ? (Math.max(last.rev || 1, s.rev || 1) + 1) : (s.rev || 1);
    const same = !!last && !changes.length;
    let h = '<div class="vn-tp-send">';
    if (same) {
      h += '<p class="vn-tp-send-p">Nothing has changed since Rev ' + esc(last.rev) + ' was sent. The factory already has this copy.</p>';
    } else {
      if (miss.length) {
        h += '<div class="vn-sec">Still missing (' + miss.length + ')</div><div class="vn-list">'
          + miss.map(i => '<button type="button" class="vn-row vn-tp-row" data-go="' + esc(i.sec) + '"><span class="vn-tp-rn"><b>' + esc(i.label) + '</b><small>' + esc(SEC_NAME[i.sec] || '') + '</small></span><i aria-hidden="true">›</i></button>').join('')
          + '</div><p class="vn-tp-send-note">You can still send it. The factory will see these as blank.</p>';
      }
      h += '<div class="vn-sec">' + (last ? 'Rev ' + nextRev + ': what changed since Rev ' + esc(last.rev) + ' (' + changes.length + ')' : 'Rev ' + nextRev + ', the first copy for the factory') + '</div>';
      if (last) h += '<ul class="vn-tp-chg">' + changes.slice(0, 40).map(c => '<li>' + esc(c) + '</li>').join('') + (changes.length > 40 ? '<li>and ' + (changes.length - 40) + ' more</li>' : '') + '</ul>';
      else h += '<p class="vn-tp-send-p">From now on the factory link shows this copy, until you send the next one.</p>';
      h += '<label class="vn-sec" for="vn-tp-send-note">Note for the factory (optional)</label>'
        + '<textarea id="vn-tp-send-note" class="vn-tp-send-ta" rows="3" placeholder="e.g. Shortened the body by 1/2 inch after the SMS fitting"></textarea>'
        + '<p class="vn-tp-send-note">Nothing is emailed. You hand over the PDF or the link yourself.</p>';
    }
    h += '</div>';
    const body = VN.sheet('Send to factory', h, same ? {} : { action: { label: 'Send Rev ' + nextRev, run: () => {
      const ta = document.getElementById('vn-tp-send-note');
      const note = ta ? String(ta.value || '') : '';
      VN.closeSheet();
      call('tpIssue', s.id, note);
      setTimeout(() => { repaint(); fitDoc(); VN.schedule(); }, 120);
    } } });
    if (body) body.addEventListener('click', ev => {
      const g = ev.target.closest('[data-go]'); if (!g) return;
      VN.closeSheet(); act('go', g.dataset.go);
    });
  }

  /* Build 764: inside the style panel, "+ Add POM", "Manage POM", "+ Add BOM"
     and "Manage BOM" open the panel's own Fit or Materials tab instead of
     closing the style; the pack's "Send to factory" opens the sheet above.
     A capture listener runs before the button's own handler and only in the
     new design; anywhere else the classic handler runs as before. */
  document.addEventListener('click', ev => {
    if (!document.documentElement.classList.contains('vn-on')) return;
    const b = ev.target.closest && ev.target.closest('#techpack-content button[onclick]'); if (!b) return;
    const oc = b.getAttribute('onclick') || '';
    let run = null;
    if (/^\s*tpIssue\(/.test(oc)) { const s = styleById(V.sid) || styleById(tpStyleId()); if (s) run = () => openSend(s); }
    else if (b.closest('#dpanel') && VN.product && VN.product.setTab) {
      if (/goTo\('pom'/.test(oc)) run = () => VN.product.setTab('fit');
      else if (/goTo\('bom'/.test(oc)) run = () => VN.product.setTab('materials');
    }
    if (!run) return;
    ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation();
    run();
  }, true);

  /* The classic pack redraws itself after most edits; follow it. A field
     edit saves without a redraw; re-read readiness after it. */
  let mo = null, chg = null;
  function follow(box){
    const t = tc();
    if (t && (!mo || mo.__el !== t)) {
      if (mo) mo.disconnect();
      let q = 0;
      mo = new MutationObserver(() => { if (q) return; q = 1; setTimeout(() => { q = 0; repaint(); }, 30); });
      mo.observe(t, { childList: true }); mo.__el = t;
    }
    if (box && !box.__vnTpChg) { box.__vnTpChg = true; box.addEventListener('change', () => { clearTimeout(chg); chg = setTimeout(repaint, 120); }); }
  }

  /* Called by product.js each time the panel's Tech pack tab draws. head = the
     tab's own slot above the lent #techpack-content, box = the pane holding both. */
  function paint(head, box, s){
    wrapAll();
    if (!head || !box || !s) return;
    // Build 764: the tab always opens on the checklist.
    V.sid = s.id; V.focus = '';
    C.kind = 'panel'; C.host = head; C.pane = box;
    head.innerHTML = '';
    repaint();
    follow(box);
  }

  /* ── the Tech packs page ─────────────────────────────────────────────────
     Called by product.js after each repaint of Product (cheap, idempotent).
     on = the page is the one showing. The card goes in a slot of its own just
     above #techpack-content (outside it, so the classic redraws never touch
     it); the page itself becomes the scroller (CSS) so the card scrolls with
     the pack. The filter row keeps the classic style picker; the classic
     pills and buttons on its right step aside for a segmented control and "…". */
  function page(on){
    const pg = document.getElementById('page-techpack');
    if (!pg) return;
    if (!on || !pg.classList.contains('active')) { if (C.kind === 'page') { C.kind = ''; C.host = null; C.pane = null; } return; }
    const t = tc();
    if (!t || t.parentNode !== pg) return;            // lent to the panel just now
    let host = $(':scope > .vn-tp-pghost', pg);
    if (!host) { host = document.createElement('div'); host.className = 'vn-tp-pghost'; }
    if (host.nextElementSibling !== t) pg.insertBefore(host, t);
    const first = C.kind !== 'page' || C.host !== host;
    C.kind = 'page'; C.host = host; C.pane = pg;
    repaint();
    if (first) follow(pg);
  }
  /* Working · Print · Board, then "…", in the filter row. Each segment
     clicks the page's own pill (setTpMode). */
  const MODES = [['work', 'Working', 'tp-mode-work'], ['print', 'Print', 'tp-mode-print'], ['board', 'Board', 'tp-mode-board']];
  function paintTools(){
    const f = document.getElementById('tp-filters'); if (!f) return;
    let tools = $(':scope > .vn-tp-tools', f);
    if (!tools) {
      tools = document.createElement('div'); tools.className = 'vn-tp-tools';
      tools.innerHTML = '<div class="vn-seg-in vn-tp-seg" role="tablist" aria-label="Tech pack view">'
        + MODES.map(m => '<button type="button" role="tab" data-m="' + m[0] + '">' + esc(m[1]) + '</button>').join('') + '</div>'
        + '<button type="button" class="vn-dots vn-tp-pgdots" aria-label="More tech pack actions" aria-haspopup="menu">…</button>';
      tools.addEventListener('click', ev => {
        const d = ev.target.closest('.vn-tp-pgdots');
        if (d) { ev.stopPropagation(); if ($('.vn-menu')) { $$('.vn-menu').forEach(m => m.remove()); return; } VN.menu(d, moreItems()); return; }
        const b = ev.target.closest('[data-m]'); if (!b) return;
        const m = MODES.find(x => x[0] === b.dataset.m); if (!m || tpMode() === m[0]) return;
        const pill = btn(m[2]); if (pill) pill.click();
        if (m[0] !== 'work') V.focus = '';
        setTimeout(() => { repaint(); VN.schedule(); }, 60);
      });
      f.appendChild(tools);
    }
    const mode = tpMode();
    $$('[data-m]', tools).forEach(b => { const on = b.dataset.m === mode; if (b.classList.contains('on') !== on) { b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); } });
  }
  /* Build 1025: what a factory also needs to make the garment, from fields
     the spec sheet already has: trims and labels on the materials list,
     stitching (seam or stitch, and stitches per inch) and labels and packing
     (a label placement and the packing instructions). Every count reads the
     classic tpReadiness, so the wrap makes the panel, the board and the
     Overview's next step agree. New design only; nothing stored. */
  // Installed once the classic page has defined it (a module can load first),
  // and again if the page ever redefines it.
  function wrapReadiness(){
    const f = window.tpReadiness;
    if (typeof f !== 'function' || f.__vn1025) return;
    const blank = v => v === undefined || v === null || String(v).trim() === '';
    const TRIM = /^(trim|label|hardware|thread|packaging)$/i;
    const w = function(st){
      const r = f.apply(this, arguments);
      if (!r || !st || !document.documentElement.classList.contains('vn-on')) return r;
      const bom = (((window.STATE || {}).bom || {})[st.id]) || [];
      // Build 1092: a line added from the library carries only the material's
      // id, so look its type up there too.
      const mats = (window.STATE || {}).materials || [];
      const typeOf = b => { const m = b && b.matId ? mats.find(x => x && x.id === b.matId) : null; return m ? String(m.type || '') : ''; };
      const trims = bom.some(b => b && (TRIM.test(String(b.lineType || '')) || TRIM.test(String(b.matType || '')) || TRIM.test(typeOf(b))));
      const items = (r.items || []).concat([
        { sec: 'bom', label: 'Trims and labels', ok: trims },
        { sec: 'con', label: 'Stitching', ok: !(blank(st.stitchType) && blank(st.seamFinish)) && !blank(st.spi) },
        { sec: 'con', label: 'Labels and packing', ok: !(blank(st.labelPlace) && blank(st.carePlace)) && !blank(st.packaging) }
      ]);
      return Object.assign({}, r, { items, missing: items.filter(i => !i.ok).length });
    };
    w.__vn1025 = true;
    window.tpReadiness = w;
  }

  /* Build 1026: the factory copy carries what changed since the last copy
     sent and the colourways (Pantone, lot, approval) next to the materials.
     It adds two bands to the classic print; nothing stored. */
  function wrapPrint(){
    const f = window.renderTechPackPrint;
    if (typeof f !== 'function' || f.__vn1026) return;
    const w = function(st){
      const r = f.apply(this, arguments);
      try { if (document.documentElement.classList.contains('vn-on') && st) printBands(st); } catch(e){ console.warn('[VN techpack] print', e); }
      return r;
    };
    w.__vn1026 = true;
    window.renderTechPackPrint = w;
  }
  function wrapAll(){ try { wrapReadiness(); wrapPrint(); } catch(e){ console.warn('[VN techpack] wrap', e); } }
  wrapAll();
  document.addEventListener('DOMContentLoaded', wrapAll);
  window.addEventListener('load', wrapAll);
  VN.techpackWrap = wrapAll;
  const H7 = 'font-size:10px;letter-spacing:2px;text-transform:uppercase;color:#000;font-weight:700;margin-bottom:10px';
  function comment(root, text){
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_COMMENT);
    let n; while ((n = tw.nextNode())) if (String(n.nodeValue || '').trim().indexOf(text) === 0) return n;
    return null;
  }
  function printBands(st){
    const doc = document.getElementById('tp-doc'); if (!doc) return;
    // What changed: an issued copy says its own changes; a preview says what
    // has changed since the last copy that went to the factory.
    let lines = [], title = '';
    if (st._issued) { lines = st._issued.changes || []; title = 'Changes in Rev ' + st._issued.rev; }
    else {
      const live = styleById(st.id) || st;
      let last = null; try { last = window.tpIssueLast(live); } catch(e){}
      if (last) { try { lines = window.tpIssuePending(live) || []; } catch(e){} title = 'Changed since Rev ' + last.rev + ' was sent'; }
    }
    const idRow = doc.querySelector('.tpp-id');
    if (idRow && lines.length && !doc.querySelector('.vn-tpp-changes')) {
      const b = document.createElement('div'); b.className = 'vn-tpp-changes';
      b.setAttribute('style', 'padding:14px 28px;border-bottom:1px solid #e0e0e0;background:#fffbe9');
      b.innerHTML = '<div style="' + H7 + '">' + esc(title) + '</div><ul style="margin:0;padding-left:16px;font-size:10px;line-height:1.6;color:#000">'
        + lines.slice(0, 14).map(l => '<li>' + esc(l) + '</li>').join('') + (lines.length > 14 ? '<li>and ' + (lines.length - 14) + ' more</li>' : '') + '</ul>';
      idRow.insertAdjacentElement('afterend', b);
    }
    // Colourways, right before the materials.
    const cws = Array.isArray(st.colorways) && st.colorways.length ? st.colorways
      : String(st.colors || '').split(',').map(c => c.trim()).filter(Boolean).map(n => ({ name: n }));
    const bomC = comment(doc, 'BOM');
    if (cws.length && bomC && !doc.querySelector('.vn-tpp-cw')) {
      const td = 'padding:6px 8px;border-bottom:1px solid #f0f0f0;font-size:10px;color:#000';
      const th = 'padding:6px 8px;border-bottom:1px solid #000;font-size:7.5px;letter-spacing:1.5px;text-transform:uppercase;color:#666;text-align:left;font-weight:700';
      const b = document.createElement('div'); b.className = 'vn-tpp-cw';
      b.setAttribute('style', 'padding:18px 28px;border-bottom:1px solid #e0e0e0');
      b.innerHTML = '<div style="' + H7 + '">Colourways (' + cws.length + ')</div><table style="width:100%;border-collapse:collapse"><thead><tr>'
        + ['Colour', 'Pantone', 'Lot and dye', 'Approval'].map(x => '<th style="' + th + '">' + x + '</th>').join('') + '</tr></thead><tbody>'
        + cws.map(c => '<tr><td style="' + td + '"><span style="display:inline-block;width:10px;height:10px;border:1px solid #ccc;vertical-align:-1px;margin-right:6px;background:' + esc(/^#[0-9a-f]{3,8}$/i.test(c.hex || '') ? c.hex : '#fff') + '"></span>' + esc(c.name || 'Colour') + '</td>'
          + '<td style="' + td + '">' + esc(c.pantone || '—') + '</td><td style="' + td + '">' + esc([c.lotNo, c.dyeProcess].filter(Boolean).join(' · ') || '—') + '</td>'
          + '<td style="' + td + '">' + esc(c.status === 'approved' ? 'Approved' : c.status === 'rejected' ? 'Rejected' : 'Waiting') + '</td></tr>').join('')
        + '</tbody></table>';
      bomC.parentNode.insertBefore(b, bomC);
    }
  }

  /* ── Build 1029: the care label ──────────────────────────────────────
     Keeter: "there should be a template that can be saved so it's not
     manual each time" and "Brand logo should use the brand's logo".
     A template is the symbols, the extra line, the standard, fold and size
     of one product's label, saved under a name in careDefaults.templates
     (the one new stored list in this build). Using one fills this one
     product's label; nothing else changes. */
  const careTpls = () => { const d = (window.STATE || {}).careDefaults || {}; return Array.isArray(d.templates) ? d.templates.filter(t => t && t.id) : []; };
  const normFibre = v => String(v || '').toLowerCase().replace(/\s+/g, ' ').trim();
  window.careTemplateFor = function(st){
    const f = normFibre((st.careLabel && st.careLabel.fiber) || st.fiberContent || (typeof window.deriveFiberContent === 'function' ? window.deriveFiberContent(st.id) : ''));
    if (!f) return null;
    return careTpls().find(t => t.fiber && normFibre(t.fiber) === f) || null;
  };
  window.careTplBarHtml = function(st){
    if (!document.documentElement.classList.contains('vn-on')) return '';
    const ts = careTpls(), sid = esc(st.id);
    const chips = ts.map(t => '<button type="button" class="care-tpl-chip" onclick="careTemplateApply(\'' + sid + '\',\'' + esc(t.id) + '\')" title="' + esc((t.codes || []).length + ' symbols' + (t.fiber ? ' · made for ' + t.fiber : '')) + '">' + esc(t.name) + '</button>').join('');
    return '<div class="care-tpl"><div class="care-tpl-h">' + (ts.length ? 'Start from a template' : 'Templates') + '</div><div class="care-tpl-row">' + chips
      + '<button type="button" class="care-tpl-save" onclick="careTemplateSaveSheet(\'' + sid + '\')">Save as a template</button>'
      + (ts.length ? '<button type="button" class="care-tpl-man" onclick="careTemplateManage(\'' + sid + '\')" aria-label="Manage templates">…</button>' : '')
      + '</div></div>';
  };
  function careRedraw(sid){ call('careRefresh', sid); const st = styleById(sid); if (st) call('renderTechPack', sid); setTimeout(repaint, 40); }
  window.careTemplateApply = function(sid, tid){
    const st = styleById(sid), t = careTpls().find(x => x.id === tid); if (!st || !t) return;
    if (!st.careLabel) st.careLabel = window._careLabelDefault ? window._careLabelDefault() : {};
    const before = typeof _careBefore === 'function' ? _careBefore(st) : null;   // a top-level const in the classic page
    const cl = st.careLabel;
    cl.codes = (t.codes || []).slice();
    cl.additional = t.additional || '';
    ['standardOverride', 'format', 'sizePreset'].forEach(k => { cl[k] = t[k] || ''; });
    cl.labelW = +t.labelW || 0; cl.labelH = +t.labelH || 0;
    if (t.story && !String(cl.story || '').trim()) cl.story = t.story;
    if (typeof window._careSyncText === 'function') window._careSyncText(st, before);
    st.updatedAt = new Date().toISOString();
    call('save');
    careRedraw(sid);
    try { VN.toast && VN.toast('Used ' + t.name + ' on ' + (st.name || 'this product')); } catch(e){}
  };
  window.careTemplateSaveSheet = function(sid){
    const st = styleById(sid); if (!st) return;
    const cl = st.careLabel || {};
    if (!(cl.codes || []).length && !String(cl.additional || '').trim()) { try { VN.toast('Pick the care symbols first, then save them as a template.'); } catch(e){} return; }
    let fibre = String(cl.fiber || st.fiberContent || '').trim();
    if (!fibre) { try { fibre = String(window.deriveFiberContent(st.id) || '').trim(); } catch(e){} }
    const b = VN.sheet('Save as a template', '<p class="care-tpl-p">Saves this label\'s symbols, extra line, standard, fold and size. Products made of the same fabric get it offered on their tech pack.</p>'
      + '<label class="care-tpl-f"><span>Name</span><input class="care-tpl-name" maxlength="60" value="' + esc(fibre ? fibre.split(/[·,]/)[0].trim() : (st.name || '')) + '"></label>',
      { action: { label: 'Save', run: () => {
        const inp = b && b.querySelector('.care-tpl-name'); const name = String((inp && inp.value) || '').trim() || 'Care label';
        const d = typeof window.careDefaultsEnsure === 'function' ? window.careDefaultsEnsure() : null; if (!d) return;
        if (!Array.isArray(d.templates)) d.templates = [];
        d.templates.push({ id: 'ct' + Date.now().toString(36), name, fiber: fibre, codes: (cl.codes || []).slice(), additional: cl.additional || '',
          standardOverride: cl.standardOverride || '', format: cl.format || '', sizePreset: cl.sizePreset || '', labelW: +cl.labelW || 0, labelH: +cl.labelH || 0,
          story: cl.story || '', at: new Date().toISOString() });
        call('save'); try { VN.closeSheet(); } catch(e){}
        careRedraw(sid); try { VN.toast('Saved ' + name); } catch(e){}
      } } });
    setTimeout(() => { const i = b && b.querySelector('.care-tpl-name'); if (i) { i.focus(); i.select(); } }, 60);
  };
  window.careTemplateManage = function(sid){
    const draw = () => '<div class="vn-list">' + careTpls().map(t => '<div class="vn-row care-tpl-mr"><span class="vn-tp-rn"><b>' + esc(t.name) + '</b><small>'
      + esc(((t.codes || []).length + ' symbols') + (t.fiber ? ' · ' + t.fiber : '')) + '</small></span><button type="button" class="vn-tp-use" data-rm="' + esc(t.id) + '">Remove</button></div>').join('') + '</div>';
    const b = VN.sheet('Care label templates', draw());
    b.addEventListener('click', ev => {
      const r = ev.target.closest('[data-rm]'); if (!r) return;
      const d = (window.STATE || {}).careDefaults; if (!d || !Array.isArray(d.templates)) return;
      if (r.dataset.sure !== '1') { r.dataset.sure = '1'; r.textContent = 'Remove it'; return; }   // a second tap removes
      d.templates = d.templates.filter(t => t && t.id !== r.dataset.rm);
      call('save');
      const body = b.querySelector('.vn-list'); if (body) body.outerHTML = draw();
      if (!careTpls().length) { try { VN.closeSheet(); } catch(e){} }
      careRedraw(sid);
    });
  };
  // The brand's logo on the label: an uploaded logo, else the VENIA wordmark
  // for VENIA, else the name in type (the classic label's own text).
  window.careLogoBlock = function(){
    if (!document.documentElement.classList.contains('vn-on')) return null;
    let up = null; try { up = VN.brandLogo ? VN.brandLogo.data() : null; } catch(e){ up = null; }
    if (up && up.url) return { t: 'logo', img: up.url, ar: up.ar, gap: 6 };
    let isV = false; try { isV = typeof window.veniaIsVenia === 'function' && window.veniaIsVenia(); } catch(e){}
    if (isV && typeof window.brandMark === 'function') {
      const m = /<svg[^>]*>([\s\S]*)<\/svg>\s*$/.exec(window.brandMark(128) || '');
      if (m) return { t: 'logo', vb: '0 0 128 29', inner: m[1], ar: 29 / 128, gap: 6 };
    }
    return null;
  };
  window.addEventListener('vn-brand-logo', () => { const sid = V.sid; if (sid) call('careRefresh', sid); });

  VN.techpack = { paint, repaint, page, openSend };
})();
