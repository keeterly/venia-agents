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
    head(m, d); late(m); todo(m, d); orders(m, d); steps(m); try { if (VN.makerPrices) VN.makerPrices.runBlock(m, d); } catch(e){ console.warn('[VN runpage] prices', e); } try { tna(m, d); } catch(e){ console.warn('[VN runpage] tna', e); } saveState(m, d);
    m.__vnRp = m.innerHTML.length;
  }

  /* ── Builds 1075-1078: the T&A calendar ────────────────────────────────
     1075: a milestone with no owner shows who the run itself names for it,
     in grey (Work orders for marker/cut/sew/dye/finish, the factory on a
     factory run, the mill on the run's fabric order for fabric steps). It
     is shown, not stored, until someone picks an owner.
     1076: the owner cell is one tap: a menu right there, with that name
     first, then the people, then only suppliers who do that kind of work,
     then "Someone else". A pick goes through the milestone's own owner box
     and rsRefresh, so it is saved with the run, like a typed owner.
     1077: a click on an empty row of the calendar adds a 3-day block that
     ends on the day clicked (rsGanttDates, the bars' own setter); drag its
     edges after. Done milestones and switched-off steps take no block.
     1078: "+ Add a milestone" is a line at the foot of the calendar; it
     sends the classic Add form, which stays the only writer. */
  const WORK_OF = { marker: 'marker', cut: 'cut', sew: 'sew', dye: 'dye', finish: 'finish' };
  const FABRIC_STEPS = { sourced: 1, fabricOrd: 1, fabricIn: 1, atCutter: 1 };
  const FACTORY_STEPS = { techpack: 1, pp: 1, poPlaced: 1, cut: 1, dye: 1, top: 1, packed: 1, exf: 1, sew: 1, finish: 1, qc: 1 };
  const vendors = () => ((window.STATE && STATE.vendors) || []).filter(v => v && v.name && !v.archived);
  const vName = (id, name) => { const v = id && vendors().find(x => x.id === id); return (v && v.name) || String(name || '').trim(); };
  function suggestOwner(d, k){
    const step = WORK_OF[k];
    if (step && Array.isArray(d.work)) {
      const w = d.work.find(x => x && x.step === step && (x.vendorId || x.vendor));
      if (w) return { name: vName(w.vendorId, w.vendor), from: 'Work orders' };
    }
    if (k === 'dye' && d.dyeHouse && d.dyeHouse !== 'none' && d.dyeHouse !== 'factory') {
      const n = vName(d.dyeHouse, ''); if (n) return { name: n, from: 'the dye house' };
    }
    if (FABRIC_STEPS[k]) {
      const ids = d.fabricPoIds || [];
      const mills = ((window.STATE && STATE.pos) || []).filter(p => p && ids.indexOf(p.id) >= 0 && p.type === 'fabric' && p.vendor).map(p => String(p.vendor).trim());
      const uniq = mills.filter((x, i) => mills.indexOf(x) === i);
      if (uniq.length) return { name: uniq[0] + (uniq.length > 1 ? ' +' + (uniq.length - 1) : ''), pick: uniq[0], from: 'the fabric order' };
    }
    if (FACTORY_STEPS[k] && d.maker !== 'cmt') {
      const n = vName(d.vendorId, d.vendor); if (n) return { name: n, from: 'the factory' };
    }
    return null;
  }
  const kindFits = (v, k) => {
    const t = String(v.type || '');
    if (FABRIC_STEPS[k]) return /fabric|mill/i.test(t);
    if (k === 'trimsOrd') return /trim|label/i.test(t);
    if (k === 'dye') return /dye|wash/i.test(t);
    if (WORK_OF[k] || FACTORY_STEPS[k]) return /factory|manufactur|atelier|sew|cut|contract|finish|press|marker/i.test(t);
    return false;
  };
  function ownerItems(d, k, input){
    const set = (name) => {
      input.value = name;
      try { window.rsGanttOwnerChanged(input); } catch(e){}
      try { window.rsRefresh(); } catch(e){}
    };
    const items = [], seen = {};
    const add = (name, label) => { const n = String(name || '').trim(); if (!n || seen[n.toLowerCase()]) return; seen[n.toLowerCase()] = 1; items.push({ label: label || n, run: () => set(n) }); };
    const sug = suggestOwner(d, k);
    if (sug) add(sug.pick || sug.name, (sug.pick || sug.name) + ' · from ' + sug.from);
    (Array.isArray(d.work) ? d.work : []).forEach(w => { if (w && (w.vendorId || w.vendor)) add(vName(w.vendorId, w.vendor)); });
    const vset = {}; vendors().forEach(v => { vset[v.name.toLowerCase()] = 1; });
    let people = [];
    try { people = (window.rsOwnerNames ? window.rsOwnerNames(d) : []).filter(n => !vset[String(n).toLowerCase()]); } catch(e){}
    if (!people.length) people = ['Keeter', 'Christine'];
    people.forEach(n => add(n));
    vendors().filter(v => kindFits(v, k)).slice(0, 6).forEach(v => add(v.name));
    if (items.length) items.push('-');
    items.push({ label: 'Someone else…', run: () => {
      const box = document.createElement('div'); box.className = 'vn-rp-ownerbox';
      box.innerHTML = '<input type="text" class="vn-input" maxlength="80" placeholder="Name" aria-label="Owner">';
      const inp = $('input', box); inp.value = input.value || '';
      inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); const v = inp.value.trim(); VN.closeSheet(); if (v) set(v); } });
      VN.sheet('Who owns it', box, { action: { label: 'Save', run: () => { const v = inp.value.trim(); if (v) set(v); } } });
      setTimeout(() => { try { inp.focus(); } catch(e){} }, 60);
    } });
    if (String(input.value || '').trim()) items.push({ label: 'Clear the owner', run: () => set('') });
    return items;
  }
  const isoAdd = (iso, n) => { const x = new Date(iso + 'T12:00:00'); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  function tna(m, d){
    const g = $('.rs-gantt', m); if (!g || g.__vnTna) return; g.__vnTna = true;
    // 1075 + 1076: the owner cell.
    $$('.rs-g-owner', g).forEach(cell => {
      const k = String(cell.id || '').replace(/^rs-g-owner-/, ''); if (!k) return;
      const input = document.getElementById('rs-mso-' + k);
      if (!input) return;   // a step that's off has no owner box
      const has = String(input.value || '').trim();
      const sug = has ? null : suggestOwner(d, k);
      const b = document.createElement('button'); b.type = 'button'; b.className = 'rs-g-owner vn-rp-owner' + (sug ? ' vn-rp-owner-sug' : has ? '' : ' vn-rp-owner-none');
      b.id = cell.id;
      b.textContent = has || (sug ? sug.name : 'Add');
      b.title = sug ? 'From ' + sug.from + '. Tap to confirm or change' : 'Choose who owns it';
      b.setAttribute('aria-label', 'Owner: ' + (has || (sug ? sug.name + ', suggested' : 'none')));
      b.addEventListener('click', ev => { ev.stopPropagation(); VN.menu(b, ownerItems(d, k, input)); });
      cell.replaceWith(b);
    });
    // 1077: click an empty row to add a block.
    const tr = $('.rs-g-track', g);
    const first = tr && tr.dataset.first, span = tr && Number(tr.dataset.span);
    if (first && span > 0) {
      $$('.rs-g-axis', g).forEach(ax => {
        const row = ax.closest('.rs-g-row'); const nm = row && $('.rs-g-name', row);
        const k = nm && String(nm.id || '').replace(/^rs-g-edit-/, '');
        const date = document.getElementById('rs-ms-' + k), done = document.getElementById('rs-msd-' + k);
        if (!k || !date || date.disabled || (done && done.checked)) return;
        ax.classList.add('vn-rp-addable');
        ax.title = 'Click to add a time block';
        const ghost = document.createElement('i'); ghost.className = 'vn-rp-ghost'; ghost.setAttribute('aria-hidden', 'true');
        const dayW = 100 / span;
        ghost.style.width = (3 * dayW) + '%';
        ax.appendChild(ghost);
        const dayAt = ev => { const r = ax.getBoundingClientRect(); if (!r.width) return null; const x = Math.min(Math.max(ev.clientX - r.left, 0), r.width); return Math.round(x / r.width * span); };
        ax.addEventListener('pointermove', ev => { const n = dayAt(ev); if (n == null) return; ghost.style.left = Math.max(0, (n - 2) * dayW) + '%'; ghost.style.display = 'block'; });
        ax.addEventListener('pointerleave', () => { ghost.style.display = 'none'; });
        ax.addEventListener('click', ev => {
          const n = dayAt(ev); if (n == null) return;
          const end = isoAdd(first, n), start = isoAdd(end, -2);
          try { window.rsGanttDates(k, start, end); } catch(e){ console.warn('[VN runpage] block', e); }
        });
      });
    }
    // 1078: + Add a milestone at the foot of the calendar.
    const form = $('form[onsubmit^="rsGanttAdd"]', m), det = form && form.closest('details');
    const inner = $('.rs-g-in', g);
    if (form && inner && !$('.vn-rp-addms', inner)) {
      const row = document.createElement('div'); row.className = 'vn-rp-addms';
      row.innerHTML = '<input type="text" maxlength="100" placeholder="+ Add a milestone" aria-label="Add a milestone">';
      const inp = $('input', row);
      inp.addEventListener('keydown', ev => {
        if (ev.key !== 'Enter') return; ev.preventDefault();
        const v = inp.value.trim(); if (!v) return;
        const fi = $('input[name="name"]', form); if (!fi) return;
        fi.value = v;
        try { form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })); } catch(e){}
      });
      inner.appendChild(row);
      form.classList.add('vn-rp-hide');
      if (det) {
        const sm = $('summary', det);
        const hiddenOnes = $$('.rs-step', det).length;
        if (!hiddenOnes) det.classList.add('vn-rp-hide');
        else if (sm) sm.textContent = 'Restore a milestone (' + hiddenOnes + ')';
      }
    }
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
    if (typeof op === 'function' && !op.__vnRpOpen) { const g = function(id){
      for (const k in BASE) delete BASE[k];
      // Build 1056: opening some other run forgets the way back to an order.
      if (window.__vnRunBack && window.__vnRunBack.run !== id) window.__vnRunBack = null;
      return op.apply(this, arguments); }; g.__vnRpOpen = true; window.rsOpen = g; }
    // Build 1054: ticking Cut stamps the day and asks about the fabric.
    const tk = window.rsMsTick;
    if (typeof tk === 'function' && !tk.__vnRpTick) { const g = function(k, el){
      const r = tk.apply(this, arguments);
      if (on() && k === 'cut' && el && el.checked) { try { cutTicked(); } catch(e){ console.warn('[VN runpage] cut', e); } }
      return r; }; g.__vnRpTick = true; window.rsMsTick = g; }
    // Build 1056: a run opened from a buyer's order closes back to the order.
    const cm = window.closeModal;
    if (typeof cm === 'function' && !cm.__vnRpBack) { const g = function(id){
      const back = id === 'rs-modal' && on() ? window.__vnRunBack : null;
      const d = back ? rsd() : null;
      const r = cm.apply(this, arguments);
      if (back) {
        window.__vnRunBack = null;
        if (!d || !d.id || d.id === back.run) setTimeout(() => {
          try { if (fn('cpGoto')) window.cpGoto('sl'); } catch(e){}
          setTimeout(() => { try { if (fn('slOpenOrderDetail')) window.slOpenOrderDetail(back.order); } catch(e){} }, 250);
        }, 0);
      }
      return r; }; g.__vnRpBack = true; window.closeModal = g; }
  }

  /* Build 1054: Cut takes fabric off the rolls.
     Keeter's user tester ticked Cut and both rolls still read "5 of 5 yd
     left". The app takes fabric off stock on Cut only for orders made the
     858 way (fabCutApply); fabric from older orders or from stock never
     moved. Now ticking Cut on a saved run asks, one run at a time, how much
     of each such fabric the cut used, filled in from the run's materials
     list. "Take off stock" saves the run with Cut done, takes the amounts
     off the oldest rolls first (fabTake) and keeps them on the run as its
     cut (run.fabricCut, as 858 does), so untick Cut gives them back. Runs
     cut before this are never touched: nothing happens without the tap.
     The Cut row's finish date is filled with today when it is empty. */
  const fabR = (n) => Math.round((+n || 0) * 100) / 100;
  const iso = () => { const t = new Date(); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); };
  function cutTicked(){
    const dt = document.getElementById('rs-ms-cut');
    if (dt && !dt.value) { dt.value = iso(); try { dt.dispatchEvent(new Event('change', { bubbles: true })); } catch(e){} }
    const d = rsd(); if (!d || !d.id) return;
    const run = ((window.STATE && STATE.pos) || []).find(p => p && p.id === d.id);
    if (!run || run.kind !== 'restock') return;
    const asks = cutAsks(d, run); if (!asks.length) return;
    const row = (a) => '<div class="vn-rp-cutrow"><span class="vn-rp-cutn"><b>' + esc(a.m.name || 'Fabric') + '</b><small>'
      + esc(num(a.have) + ' ' + a.unit + ' on hand' + (a.rolls.length ? ' · ' + (a.rolls.length === 1 ? 'roll ' : 'rolls ') + a.rolls.slice(0, 4).join(', ') + (a.rolls.length > 4 ? '…' : '') : ''))
      + '</small></span><label class="vn-rp-cutq"><input type="number" inputmode="decimal" min="0" step="0.1" data-m="' + esc(a.m.id) + '" value="' + esc(num(Math.min(a.need, a.have))) + '"><span>' + esc(a.unit) + '</span></label></div>';
    const html = '<p class="vn-rp-ask">How much fabric did the cut use? Each amount is filled in from the materials list. It comes off the oldest roll first, and unticking Cut puts it back.</p>'
      + '<div class="vn-rp-cut">' + asks.map(row).join('') + '</div>';
    const b = VN.sheet('Fabric used', html, { action: { label: 'Take off stock', run: () => take(b, asks, d.id) } });
  }
  function cutAsks(d, run){
    const units = (() => { try { return window.fnUnitsLeft(d) || window.fnUnitsLeft(run); } catch(e){ return 0; } })();
    if (!(units > 0)) return [];
    let lines = [];
    try { lines = (window.fnRunBom ? window.fnRunBom(d) : (d.bom || [])).filter(l => l && l.matId && window.rsIsFabricLine(l)); } catch(e){ return []; }
    const tracked = new Set(); try { (window.fabRunOrders(run) || []).forEach(p => tracked.add(p.materialId)); } catch(e){}
    const by = {};
    lines.forEach(l => {
      if (tracked.has(l.matId) || (run.fabricCut && run.fabricCut[l.matId])) return;
      const m = ((window.STATE && STATE.materials) || []).find(x => x && x.id === l.matId); if (!m) return;
      const unit = m.unit || l.unit || 'yd';
      let need = 0; try { need = window.fnConvert(window.rsLineNeed(l, units, d.colour), l.unit || unit, unit); } catch(e){ need = 0; }
      const a = by[m.id] || (by[m.id] = { m, unit, need: 0 });
      a.need += need > 0 ? need : 0;
    });
    return Object.keys(by).map(k => by[k]).map(a => {
      a.need = fabR(a.need); a.have = Math.max(0, parseFloat(a.m.qtyOnHand) || 0);
      a.rolls = ((a.m.rolls || []).filter(r => r && (parseFloat(r.left) || 0) > 0.05)).map(r => String(r.rollNo || r.id || '').trim()).filter(Boolean);
      return a;
    }).filter(a => a.have > 0 && a.need > 0);
  }
  function take(body, asks, id){
    const amt = {};
    body.querySelectorAll('input[data-m]').forEach(i => { const v = parseFloat(i.value); if (v > 0) amt[i.dataset.m] = v; });
    VN.closeSheet();
    if (!Object.keys(amt).length) return;
    try { window.rsSave(false); } catch(e){ return; }          // the run, with Cut done, as the app saves it
    const run = ((window.STATE && STATE.pos) || []).find(p => p && p.id === id);
    let cut = false; try { cut = window.fabRunCut(run); } catch(e){}
    if (!run || !cut) return;
    const said = [];
    asks.forEach(a => {
      const v = amt[a.m.id]; if (!(v > 0) || (run.fabricCut && run.fabricCut[a.m.id])) return;
      const t = window.fabTake(a.m, v, []);
      run.fabricCut = run.fabricCut || {};
      run.fabricCut[a.m.id] = { used: fabR(v), plan: fabR(v), fromStock: 0, from: {}, took: t.yd, owe: 0, rolls: t.rolls, at: (() => { try { return window.fabNow(); } catch(e){ return new Date().toISOString(); } })(), asked: 1054 };
      said.push(num(t.yd) + ' ' + a.unit + ' of ' + (a.m.name || 'fabric'));
    });
    if (!said.length) return;
    const now = (() => { try { return window.fabNow(); } catch(e){ return new Date().toISOString(); } })(); run.updatedAt = now;
    try { window.save(); } catch(e){}
    try { window.logActivity('Cut: ' + said.join(', ') + ' taken off stock for ' + (window.fabRunLabel ? window.fabRunLabel(run) : run.id)); } catch(e){}
    try { window.rsOpen(id); } catch(e){}
    try { window.showToast('Taken off stock: ' + said.join(', '), 'success'); } catch(e){}
  }
  const num = (n) => { const r = Math.round((+n || 0) * 10) / 10; return r.toLocaleString('en-US', { maximumFractionDigits: 1 }); };
  hook();
  if (document.readyState !== 'complete') window.addEventListener('load', hook);
})();
