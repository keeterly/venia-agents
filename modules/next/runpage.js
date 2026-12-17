/* Build 799: a run's page, simpler, in the new design.
   Keeter: "This page needs relooking to as it's confusing" (HAMLET CLOAK's
   run on a phone: five buttons with two black ones, a clipped step strip, a
   red late box full of explanation, then a "Next · 1 of 3" box repeating
   the same blockers).
     · The head: name, one status line, one main button (Place the run while
       it's a draft, else Save), Save beside it, Close as ✕, Delete in "…".
     · The steps read as small chips on a phone, each with a coloured dot.
     · Late: one line with where it lands and the two fixes; the explanation
       is behind ⓘ. "Holding it up" moves into the list below.
     · What's left: one checklist ("To settle · 3"), every item with its own
       button, the run page's own rsGuide and rsGo.
   Build 804: Keeter on a phone, the Antigone run: "This pages UI is still
   broken". The step strip ran off the right edge, the facts wrapped over
   four lines and Save sat beside the main button. Now:
     · The facts are one line ("We run it (LA) · 6 units · 0 in stock"),
       and "No in-stock date" is said once, by the "Not dated yet" pill.
     · Save shows only once something has been changed, so a run that is
       ready shows one button.
     · On a phone the strip is one button, "Step 1 of 9 · Style and tech
       pack", that opens the steps as a list (list, tap, one sheet).
   Presentation only: the page is the classic rsRender; every button calls
   the classic handler it called before. The classic design is unchanged. */
(function(){
  if (window.__vnRunPage) return; window.__vnRunPage = true;
  const H = document.documentElement;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const on = () => H.classList.contains('vn-on');
  const fn = n => typeof window[n] === 'function' ? window[n] : null;
  const rsd = () => { try { return typeof RS_DRAFT !== 'undefined' ? RS_DRAFT : null; } catch(e){ return null; } };   // classic, not on window

  function paint(){
    if (!on()) return;
    const m = document.getElementById('rs-modal'); if (!m || m.__vnRp === m.innerHTML.length) return;
    const d = rsd(); if (!d) return;
    head(m, d); late(m); todo(m, d); orders(m, d); steps(m); saveState(m, d);
    m.__vnRp = m.innerHTML.length;
  }

  /* the head: ✕, status line, one main button, "…" */
  function head(m, d){
    const hd = $('.rs-page-head', m); if (!hd || hd.__vn) return; hd.__vn = true;
    hd.classList.add('vn-rp-head');
    const acts = hd.children[1]; if (!acts) return;
    acts.classList.add('vn-rp-acts');
    const btns = $$('button', acts);
    const del = btns.find(b => /rsDelete/.test(b.getAttribute('onclick') || ''));
    const close = btns.find(b => /closeModal/.test(b.getAttribute('onclick') || ''));
    const place = $('#rs-place', acts), save = $('#rs-save', acts);
    if (close) close.classList.add('vn-rp-hide');
    if (del) del.classList.add('vn-rp-hide');
    if (place && save) { save.classList.add('vn-rp-ghost'); place.classList.add('vn-rp-pri'); acts.insertBefore(save, place); }
    else if (save) save.classList.add('vn-rp-pri');
    const pill = $('span', acts);
    const meta = hd.children[0];
    const facts = meta && Array.from(meta.children).find(el => el.tagName === 'DIV' && el.children.length >= 2 && Array.from(el.children).every(c => c.tagName === 'SPAN'));
    if (facts) {
      facts.classList.add('vn-rp-facts');
      if (pill && /not dated/i.test(pill.textContent || '')) $$('span', facts).forEach(sp => { if (/^No in-stock date$/i.test((sp.textContent || '').trim())) sp.classList.add('vn-rp-hide'); });
    }
    if (pill) { pill.classList.add('vn-rp-pill'); if (facts) facts.after(pill); else if (meta) meta.appendChild(pill); }
    // Build 915: a run with no season says so, one quiet line.
    try {
      if (d && meta && (d.oneOff || !String(d.season || '').trim())) {
        const o = document.createElement('div'); o.className = 'vn-rp-for vn-rp-one';
        o.innerHTML = '<span>No season</span><em>' + (d.oneOff && d.oneOff.who ? 'for ' + VN.esc(d.oneOff.who) + ', ' : '') + 'outside the season plan</em>';
        meta.appendChild(o);
      }
    } catch(e){}
    // Build 853: the Brainstorm goals this run is for, one quiet line.
    try {
      const rid0 = del && (/rsDelete\('([^']+)'/.exec(del.getAttribute('onclick') || '') || [])[1];
      const gs = rid0 && typeof window.vnBsGoalsFor === 'function' ? window.vnBsGoalsFor('run', rid0) : [];
      if (gs.length && meta) {
        const f = document.createElement('div'); f.className = 'vn-rp-for';
        f.innerHTML = '<span>For</span>' + gs.slice(0, 3).map(g => '<button type="button" data-g="' + VN.esc(g.id) + '">' + VN.esc(g.t) + '</button>').join('');
        f.addEventListener('click', ev => { const b = ev.target.closest('[data-g]'); if (!b) return; try { closeModal('rs-modal'); } catch(e){} window.vnBsOpenGoalFrom(b.getAttribute('data-g')); });
        meta.appendChild(f);
      }
    } catch(e){}
    const x = document.createElement('button'); x.type = 'button'; x.className = 'vn-rp-x'; x.setAttribute('aria-label', 'Close'); x.textContent = '✕';
    x.addEventListener('click', () => {
      // Build 992: closing with a change not saved asks first.
      const mm = document.getElementById('rs-modal'), sv = mm && $('#rs-save', mm);
      if (mm && mm.__vnDirty && sv && !sv.classList.contains('vn-rp-saveoff')) {
        const b = VN.sheet('Keep your changes?', '<p class="vn-rp-ask">This run has a change you haven\u2019t saved, such as a new plan date.</p><div class="vn-list"><button type="button" class="vn-row" data-drop="1"><span>Close without saving</span></button></div>',
          { action: { label: 'Save', run: () => { VN.closeSheet(); sv.click(); } } });
        b.addEventListener('click', ev => { if (ev.target.closest('[data-drop]')) { VN.closeSheet(); try { closeModal('rs-modal'); } catch(e){} } });
        return;
      }
      try { closeModal('rs-modal'); } catch(e){}
    });
    hd.appendChild(x);
    if (del) {
      // Build 1048: the "…" is the round button used everywhere (dots centred)
      // and opens the shared menu right under itself, not at the far edge.
      const more = document.createElement('button'); more.type = 'button'; more.className = 'vn-dots vn-rp-more'; more.setAttribute('aria-label', 'More'); more.setAttribute('aria-haspopup', 'menu'); more.textContent = '…';
      more.addEventListener('click', ev => {
        ev.stopPropagation();
        // Build 853: a run can be tracked by a Brainstorm goal.
        const rid = (/rsDelete\('([^']+)'/.exec(del.getAttribute('onclick') || '') || [])[1] || ((rsd() || {}).id);
        const items = [];
        if (rid && typeof window.vnBsTrack === 'function') items.push({ label: 'Add to a goal', run: () => window.vnBsTrack('run', rid, '') });
        items.push({ label: 'Delete this run', danger: true, run: () => del.click() });
        if (window.VN && VN.menu) VN.menu(more, items);
      });
      acts.appendChild(more);
    }
    // Build 1050: the status pill sits beside the name, filled softly in its
    // own colour; on a computer the colour and the facts read as one line.
    try {
      const title = meta && $('.modal-title', meta);
      if (pill && title) { title.classList.add('vn-rp-title'); title.appendChild(pill); }
      const ver = meta && $('.sv-ver', meta), vrow = ver && ver.parentElement;
      if (vrow && facts && vrow !== facts) { vrow.classList.add('vn-rp-ver'); vrow.appendChild(facts); }
    } catch(e){}
  }

  /* late: one line and two fixes; the why behind ⓘ */
  function late(m){
    const box = $('#rs-delivery', m); if (!box || box.__vn) return; box.__vn = true;
    box.classList.add('vn-rp-late');
    $$(':scope > div', box).forEach(el => { if (/^Holding it up:/.test((el.textContent || '').trim())) el.classList.add('vn-rp-hide'); });
    const why = $$('span', box).find(sp => /^Plan from today moves/.test((sp.textContent || '').trim()));
    if (why) {
      why.classList.add('vn-rp-why');
      const i = document.createElement('button'); i.type = 'button'; i.className = 'vn-rp-i'; i.setAttribute('aria-label', 'What these do'); i.textContent = 'ⓘ';
      i.addEventListener('click', () => why.classList.toggle('open'));
      why.parentElement.insertBefore(i, why);
    }
  }

  /* Build 833: the buyers' orders this run is making (its style on an open
     order); each opens the order. Read-only. */
  function orders(m, d){
    const sid = d.styleId || ((d.items || [])[0] || {}).styleId; if (!sid) return;
    const ords = ((window.STATE && STATE.slOrders) || []).filter(o => o && ['cancelled', 'delivered'].indexOf(o.status) < 0 && (o.items || []).some(i => i && i.styleId === sid));
    let box = $('.vn-rp-ords', m);
    if (!ords.length) { if (box) box.remove(); return; }
    const dt = (v) => { try { return window.veniaDate ? window.veniaDate(v) : String(v || '').slice(0, 10); } catch(e){ return String(v || '').slice(0, 10); } };
    const rows = ords.map(o => {
      const n = (o.items || []).filter(i => i && i.styleId === sid).reduce((a, i) => a + (Number(i.qty) || 0), 0);
      const due = o.deliveryDate || o.shipStart || '';
      return '<button type="button" class="vn-row vn-rp-ord" data-ord="' + esc(o.id) + '"><span><b>' + esc(o.account || 'Order') + '</b><small>' + esc(n + (n === 1 ? ' piece' : ' pieces') + (due ? ' · due ' + dt(due) : '')) + '</small></span><i aria-hidden="true">›</i></button>';
    }).join('');
    const html = '<div class="vn-rp-oh">For ' + (ords.length === 1 ? '1 order' : ords.length + ' orders') + '</div><div class="vn-list">' + rows + '</div>';
    if (!box) {
      box = document.createElement('div'); box.className = 'vn-rp-ords';
      box.addEventListener('click', ev => { const b = ev.target.closest('.vn-rp-ord'); if (b && fn('slOpenOrderDetail')) window.slOpenOrderDetail(b.dataset.ord); });
      const after = $('#rs-missing', m) || $('.rs-page-head', m);
      if (after) after.insertAdjacentElement('afterend', box); else return;
    }
    if (box.__html !== html) { box.__html = html; box.innerHTML = html; }
  }

  /* what's left: one checklist, a button on every item */
  function todo(m, d){
    const box = $('#rs-missing', m); if (!box || box.__vn) return; box.__vn = true;
    let g = []; try { g = fn('rsGuide') ? window.rsGuide(d) : []; } catch(e){ g = []; }
    if (!g.length) { box.classList.add('vn-rp-done'); return; }
    const fresh = $$('div', box).find(el => /hasn't been made through VENIA OS before/.test(el.textContent || ''));
    const cmt = fn('rsMaker') && window.rsMaker(d) === 'cmt';
    const row = (x, i) => '<div class="vn-rp-item"><span class="vn-rp-n">' + (i + 1) + '</span><span class="vn-rp-t">' + esc(x.text) + '</span>'
      + (x.go === '@place' ? '<button type="button" class="vn-rp-go vn-rp-pri" data-place="1">Confirm</button>' : '<button type="button" class="vn-rp-go" data-go="' + esc(x.go) + '">' + esc(goLabel(x.text)) + '</button>') + '</div>';
    box.classList.add('vn-rp-todo');
    box.innerHTML = '<div class="vn-rp-th"><b>To settle</b><span>' + g.length + '</span>' + (fresh ? '<button type="button" class="vn-rp-i" data-why="1" aria-label="Why these are empty">ⓘ</button>' : '') + '</div>'
      + g.map(row).join('') + (fresh ? '<p class="vn-rp-why">' + esc(fresh.textContent.trim()) + '</p>' : '');
    box.addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.why) { const w = $('.vn-rp-why', box); if (w) w.classList.toggle('open'); return; }
      if (b.dataset.place) { try { rsPlace(); } catch(e){} return; }
      if (b.dataset.go) { try { rsGo(b.dataset.go); } catch(e){} }
    });
  }
  function goLabel(t){
    if (/^(Pick|Choose)/i.test(t)) return 'Pick';
    if (/^(Add|Name|Enter|Set)/i.test(t)) return 'Add';
    if (/^Decide/i.test(t)) return 'Decide';
    if (/^Order/i.test(t)) return 'Order';
    return 'Go';
  }

  /* steps: chips with a dot on a phone */
  function steps(m){
    const rail = $('.rs-rail', m); if (!rail || rail.__vn) return; rail.__vn = true;
    rail.classList.add('vn-rp-rail');
    $$('.rs-stage', rail).forEach(b => {
      const st = $('.rs-sts', b); const col = st ? (st.style.color || '') : '';
      if (st && !$('.vn-rp-dot', b)) { const dot = document.createElement('span'); dot.className = 'vn-rp-dot'; dot.style.background = col || '#c9c9c4'; b.insertBefore(dot, b.firstChild); }
    });
    // Build 804: on a phone the strip is one button that opens the steps.
    const bar = document.createElement('button');
    bar.type = 'button'; bar.className = 'vn-rp-stepbar'; bar.setAttribute('aria-haspopup', 'dialog');
    rail.parentNode.insertBefore(bar, rail);
    // Which step is on screen: the last section whose top has reached the bar.
    const curIdx = () => {
      const all = $$('.rs-stage', rail); let k = -1;
      const lim = bar.getBoundingClientRect().bottom + 24;
      all.forEach((b, i) => { const sec = document.getElementById('rs-st-' + b.dataset.go); if (sec && sec.getClientRects().length && sec.getBoundingClientRect().top <= lim) k = i; });
      if (k < 0) k = Math.max(0, all.findIndex(b => b.getAttribute('aria-current') === 'true'));
      return k;
    };
    const label = () => {
      if (!bar.isConnected) return;
      const all = $$('.rs-stage', rail);
      const cur = all[curIdx()]; if (!cur) return;
      const dot = $('.vn-rp-dot', cur), t = $('.rs-stt', cur);
      bar.innerHTML = '<span class="vn-rp-dot" style="background:' + esc(dot ? dot.style.background : '#c9c9c4') + '"></span>'
        + '<span class="vn-rp-sbn">Step ' + (all.indexOf(cur) + 1) + ' of ' + all.length + '</span>'
        + '<span class="vn-rp-sbt">' + esc(t ? t.textContent : '') + '</span><span class="vn-rp-sbc" aria-hidden="true">⌄</span>';
    };
    label();
    try { new MutationObserver(label).observe(rail, { subtree: true, attributes: true, attributeFilter: ['aria-current'] }); } catch(e){}
    if (!m.__vnStepScroll) {
      m.__vnStepScroll = true; let raf = 0;
      m.addEventListener('scroll', () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; const b = $('.vn-rp-stepbar', m); if (b && b.__label) b.__label(); }); }, { capture: true, passive: true });
    }
    bar.__label = label;
    bar.addEventListener('click', () => {
      const VN = window.VN, all = $$('.rs-stage', rail);
      if (!VN || !VN.sheet) { rail.classList.toggle('vn-rp-railopen'); return; }
      const now = curIdx();
      const rows = all.map((b, i) => {
        const dot = $('.vn-rp-dot', b), t = $('.rs-stt', b), st = $('.rs-sts', b);
        return '<button type="button" class="vn-row vn-rp-srow' + (i === now ? ' on' : '') + '" data-i="' + i + '">'
          + '<span class="vn-rp-dot" style="background:' + esc(dot ? dot.style.background : '#c9c9c4') + '"></span>'
          + '<span class="vn-rp-st"><b>' + (i + 1) + '  ' + esc(t ? t.textContent : '') + '</b><small>' + esc(st ? st.textContent : '') + '</small></span></button>';
      }).join('');
      const body = VN.sheet('Steps', '<div class="vn-list vn-rp-slist">' + rows + '</div>');
      body.addEventListener('click', ev => {
        const r = ev.target.closest('[data-i]'); if (!r) return;
        const b = all[+r.dataset.i]; VN.closeSheet();
        if (b) setTimeout(() => b.click(), 60);
      });
    });
  }

  /* Save shows once something has changed (Build 804). The page reads its
     fields when you save, so "changed" is the fields and the draft together,
     compared with how they stood when the run opened or was last saved. */
  let justSaved = false;
  // Build 992: the starting point lives here, by run, not on the page element.
  // "Fit to" and "Plan from today" rebuild #rs-modal, and a base kept on the
  // old element was taken again from the new page, so the change read as
  // "nothing to save" and closing threw it away.
  const BASE = {};
  function snap(m, d){
    let v = '';
    try { v = $$('input, select, textarea', m).map(el => (el.type === 'checkbox' || el.type === 'radio') ? (el.checked ? '1' : '0') : String(el.value)).join('\u0001'); } catch(e){}
    let j = ''; try { j = JSON.stringify(d); } catch(e){}
    return v + '\u0002' + j;
  }
  function snapDraft(d){ try { return JSON.stringify(d); } catch(e){ return ''; } }
  function saveState(m, d){
    const place = $('#rs-place', m), save = $('#rs-save', m);
    if (!place || !save) { if (save) save.classList.remove('vn-rp-saveoff'); return; }
    const saved = d.id && (fn('poList') ? window.poList().some(p => p && p.id === d.id) : true);
    const key = d.id || 'new';
    if (justSaved || BASE[key] == null) { BASE[key] = snapDraft(d); justSaved = false; }
    const dirty = !saved || snapDraft(d) !== BASE[key] || (m.__vnFields != null && snap(m, d) !== m.__vnFields);
    if (m.__vnFields == null) m.__vnFields = snap(m, d);
    m.__vnDirty = !!(saved && dirty);
    save.classList.toggle('vn-rp-saveoff', !dirty);
    if (!m.__vnWatch) {
      m.__vnWatch = true;
      const re = () => setTimeout(() => { const dd = rsd(); if (dd && on()) saveState(m, dd); }, 0);
      m.addEventListener('input', re, true); m.addEventListener('change', re, true); m.addEventListener('click', re, true);
    }
  }

  function wrap(name, after){
    const f = window[name]; if (typeof f !== 'function' || f.__vnRp) return;
    const g = function(){ const r = f.apply(this, arguments); try { after(); } catch(e){ console.warn('[VN runpage]', e); } return r; };
    g.__vnRp = true; window[name] = g;
  }
  function hook(){
    wrap('rsRender', () => { const m = document.getElementById('rs-modal'); if (m) m.__vnRp = 0; paint(); });
    const sv = window.rsSave;
    if (typeof sv === 'function' && !sv.__vnRpSave) { const g = function(){ justSaved = true; return sv.apply(this, arguments); }; g.__vnRpSave = true; window.rsSave = g; }
    const op = window.rsOpen;
    if (typeof op === 'function' && !op.__vnRpOpen) { const g = function(){ for (const k in BASE) delete BASE[k]; return op.apply(this, arguments); }; g.__vnRpOpen = true; window.rsOpen = g; }
  }
  hook();
  if (document.readyState !== 'complete') window.addEventListener('load', hook);
})();
