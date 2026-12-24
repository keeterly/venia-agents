/* coreOS, What you sell (Build 1095).

   A brand that runs neither Product (clothing, with tech packs and
   production) nor Goods (made things, with materials and batches) still
   sells something: a shop's stock, a studio's pieces, a service. Sales,
   Press and Social all read the catalogue (VeniaOS.get('core.catalog')),
   and for such a brand it was empty, so a quote was typed by hand, a line
   sheet could not be built and a loan had nothing to pick.

   This is the plain list that fills it: a name, a price, a photo, and a few
   optional details. One product at a time, on a tap.

   - Records are STATE.sellItems (owned by the Today row, which is core, so
     it is always saved and everyone with access reads it). They carry the
     same field names a style does (id, name, styleId, wholesale, retail,
     sizes, colors, photoUrl, status), marked source:'list', so every reader
     of the catalogue takes them without knowing the difference.
   - Offered only where the workspace runs neither Product nor Goods (its
     plan and switches, not one person's access). A brand that runs either
     (VENIA) never sees this, and with nothing on the list the catalogue is
     exactly Product's styles, as before. A list someone started stays
     reachable from Brand if the brand later turns Product or Goods on.
   - Removing a product archives it (status 'archived', as Product does), so
     a quote or loan that names it keeps its name and photo. Put back undoes.
   - Never reads or writes another module's keys. Saves through the app's own
     save(), only on a person's tap.
   - This file adds nothing to the page at load (it can run before <body>). */
(function(){
  'use strict';
  const VN = window.VN;
  if (!VN || VN.sell) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const $ = (s, r) => (r || document).querySelector(s);
  const trim = v => String(v == null ? '' : v).trim();
  const S = () => { try { return (typeof STATE !== 'undefined' && STATE) || window.STATE || {}; } catch(e){ return window.STATE || {}; } };
  const fn = n => typeof window[n] === 'function';
  const toast = (m, t) => { try { if (fn('showToast')) window.showToast(m, t || 'info'); } catch(e){} };
  const modOn = id => { try { return fn('veniaModOn') ? !!window.veniaModOn(id) : true; } catch(e){ return true; } };
  const uid = () => 'SELL' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();
  const who = () => { try { return fn('veniaWho') ? window.veniaWho() : ''; } catch(e){ return ''; } };
  const money = n => { try { return fn('veniaMoney') ? window.veniaMoney(n, { cents: 'auto' }) : '$' + n; } catch(e){ return '$' + n; } };
  // "12.50", "$1,250", "12,50" (a decimal comma) and "1.250,00" all read right.
  const num = v => {
    let t = String(v == null ? '' : v).replace(/[^0-9.,]/g, '');
    if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.'); else t = t.replace(/,/g, '');
    const n = parseFloat(t); return isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
  };
  // Is there a number in it at all? ("free" is not a price of 0.)
  const hasNum = v => /\d/.test(String(v == null ? '' : v));
  // "Small, Large ,  " -> "Small, Large": one tidy comma list, no repeats.
  const tidy = v => { const out = []; String(v || '').split(',').forEach(x => { x = trim(x); if (x && out.map(y => y.toLowerCase()).indexOf(x.toLowerCase()) < 0) out.push(x); }); return out.join(', '); };

  /* ── what is on the list ──────────────────────────────────────────────── */
  function all(){ const a = S().sellItems; return Array.isArray(a) ? a.filter(x => x && x.id != null) : []; }
  function list(){ return all().filter(x => x.status !== 'archived'); }
  function removed(){ return all().filter(x => x.status === 'archived'); }
  function find(id){ return all().find(x => String(x.id) === String(id)) || null; }
  function isListItem(s){ return !!(s && s.source === 'list'); }
  // Offered where the WORKSPACE has no product module of its own: its plan and
  // switches (veniaModuleEntitled), never what this one person was granted. A
  // teammate with Sales alone in a brand that runs Product is not in a list
  // brand. Unknown means on there, so a slow read never offers the list.
  const runs = id => { try { return fn('veniaModuleEntitled') ? !!window.veniaModuleEntitled(id) : true; } catch(e){ return true; } };
  function offered(){ return !runs('product') && !runs('goods'); }
  // A list someone started stays reachable (to open, change and remove) from
  // Brand and the catalogue even after the brand turns Product or Goods on.
  function reachable(){ return offered() || all().length > 0; }
  // Where a product from this list can be used, by the modules that are on.
  function usesText(){
    const u = [modOn('sales') ? 'a quote and your catalogue' : '', modOn('press') ? 'a sample loan' : '', modOn('social') ? 'a post' : ''].filter(Boolean);
    return u.length > 1 ? u.slice(0, -1).join(', ') + ' or ' + u[u.length - 1] : (u[0] || '');
  }
  // Two active products may not share a name and code: a quote finds a product by them.
  const labelOf = (name, code) => (trim(code) + '|' + trim(name)).toLowerCase();
  function clash(name, code, selfId){ const l = labelOf(name, code); return list().find(x => String(x.id) !== String(selfId || '') && labelOf(x.name, x.styleId) === l) || null; }
  // The Today row is the one this list is saved in.
  function canEdit(){ try { return !fn('moduleWritable') || !!window.moduleWritable('home'); } catch(e){ return true; } }
  // What a line of a quote or an order is counted in: the product's own
  // options ("Small, Large"), split on commas only, or Each when it has none.
  function options(s){ return String((s && s.sizes) || '').split(',').map(trim).filter(Boolean); }
  function tell(s){
    if (!s) return '';
    const o = options(s);
    return [Number(s.retail) > 0 ? money(s.retail) : (Number(s.wholesale) > 0 ? money(s.wholesale) + ' wholesale' : 'No price yet'),
      o.length ? o.join(', ') : '', trim(s.category)].filter(Boolean).join(' · ');
  }

  function commit(){
    try { window.save(); } catch(e){ console.warn('[sell] save', e); }
    try { if (fn('agNavSl') && document.querySelector('#cp-screen-sl.active .ag-nav-item.active[onclick*="linesheets"]')) window.agNavSl('linesheets'); } catch(e){}
    try { VN.schedule(); } catch(e){}
  }
  function log(t){ try { if (fn('logActivity')) window.logActivity(t); } catch(e){} }

  /* ── one product: add or change ───────────────────────────────────────── */
  const fld = (id, label, val, o) => { o = o || {};
    return '<label class="vn-sell-f"><span>' + esc(label) + (o.opt ? ' <small>' + esc(o.opt) + '</small>' : '') + '</span>'
      + (o.rows ? '<textarea class="vn-sell-in" id="' + id + '" rows="' + o.rows + '" maxlength="' + (o.max || 400) + '" placeholder="' + esc(o.ph || '') + '">' + esc(val == null ? '' : val) + '</textarea>'
        : '<input class="vn-sell-in" id="' + id + '" value="' + esc(val == null ? '' : val) + '" autocomplete="off" maxlength="' + (o.max || 120) + '" placeholder="' + esc(o.ph || '') + '"' + (o.money ? ' inputmode="decimal"' : '') + '>')
      + '</label>'; };

  function productSheet(it, opts){
    opts = opts || {};
    const isNew = !it;
    if (isNew && !canEdit()) { toast('Only an owner of this workspace can add to what you sell', 'warning'); return; }
    const ro = !isNew && !canEdit();
    const f = { name: it ? it.name : trim(opts.name), retail: it && Number(it.retail) ? it.retail : '', wholesale: it && Number(it.wholesale) ? it.wholesale : '',
      photo: it ? trim(it.photoUrl) : '', code: it ? trim(it.styleId) : '', sizes: it ? trim(it.sizes) : '', colors: it ? trim(it.colors) : '',
      category: it ? trim(it.category) : '', desc: it ? trim(it.desc) : '', more: false };
    // The wholesale price matters where Sales is on (quotes and line sheets
    // read it); elsewhere it shows only if one was already entered.
    const showWs = modOn('sales') || !!f.wholesale;
    f.more = !isNew && !!(f.code || f.sizes || f.colors || f.category || f.desc);
    let body = null;
    const draw = () => {
      if (ro) {
        return '<div class="vn-sell-ro">'
          + (f.photo ? '<img class="vn-sell-ph" src="' + esc(f.photo) + '" alt="">' : '')
          + '<div class="vn-list">'
          + [['Price', Number(f.retail) > 0 ? money(f.retail) : ''], ['Wholesale price', Number(f.wholesale) > 0 ? money(f.wholesale) : ''], ['Code', f.code], ['Options', f.sizes], ['Colours', f.colors], ['Category', f.category], ['About it', f.desc]]
            .filter(x => trim(x[1])).map(x => '<div class="vn-row vn-sell-fact"><span>' + esc(x[0]) + '</span><span class="vn-rt">' + esc(x[1]) + '</span></div>').join('')
          + '</div><p class="vn-sell-hint">An owner of this workspace can change this.</p></div>';
      }
      return '<div class="vn-sell-form">'
        + fld('vn-sell-name', 'Name', f.name, { ph: 'Soy candle, or Brand strategy day' })
        + '<div class="vn-sell-2">' + fld('vn-sell-retail', 'Price', f.retail, { money: 1, ph: '0.00', max: 12, opt: 'What a customer pays' })
        + (showWs ? fld('vn-sell-ws', 'Wholesale price', f.wholesale, { money: 1, ph: '0.00', max: 12, opt: 'What a shop pays you' }) : '') + '</div>'
        + '<div class="vn-sell-f"><span>Photo <small>Optional</small></span>'
        + (f.photo ? '<div class="vn-sell-photo"><img src="' + esc(f.photo) + '" alt=""><button type="button" class="vn-sell-btn" data-a="rmphoto">Remove photo</button></div>'
          : '<button type="button" class="vn-sell-btn" data-a="upload">Add a photo</button>')
        + '</div>'
        + (f.more
          ? fld('vn-sell-sizes', 'Sizes or options', f.sizes, { ph: 'Small, Large', max: 200, opt: 'Separate with commas' })
            + fld('vn-sell-colors', 'Colours', f.colors, { ph: 'Sage, Clay', max: 200, opt: 'Separate with commas' })
            + fld('vn-sell-cat', 'Category', f.category, { ph: 'Candles', max: 40 })
            + fld('vn-sell-code', 'Code', f.code, { ph: 'Your own number for it', max: 40 })
            + fld('vn-sell-desc', 'About it', f.desc, { rows: 2, ph: 'One or two lines a buyer would read', max: 400 })
          : '<button type="button" class="vn-sell-link" data-a="more">Add sizes, colours or a description</button>')
        + '</div>';
    };
    const read = () => {
      if (ro || !body) return;
      const g = id => { const el = $('#' + id, body); return el ? el.value : null; };
      const set = (k, id) => { const v = g(id); if (v != null) f[k] = v; };
      set('name', 'vn-sell-name'); set('retail', 'vn-sell-retail'); set('wholesale', 'vn-sell-ws');
      set('sizes', 'vn-sell-sizes'); set('colors', 'vn-sell-colors'); set('category', 'vn-sell-cat'); set('code', 'vn-sell-code'); set('desc', 'vn-sell-desc');
    };
    const redraw = () => { if (body && body.isConnected) body.innerHTML = draw(); };
    const submit = () => {
      read();
      const name = trim(f.name);
      if (!name) { toast('Give it a name first', 'warning'); const n = $('#vn-sell-name', body); if (n) n.focus(); return; }
      if (clash(name, f.code, it && it.id)) { toast('You already sell a ' + name + '. Give this one another name, or a code of its own', 'warning'); const n = $('#vn-sell-name', body); if (n) n.focus(); return; }
      const now = new Date().toISOString();
      const st = S();
      const vals = { name: name, retail: num(f.retail), wholesale: num(f.wholesale), photoUrl: trim(f.photo), styleId: trim(f.code),
        sizes: tidy(f.sizes), colors: tidy(f.colors), category: trim(f.category), desc: trim(f.desc) };
      let rec;
      if (isNew) {
        // Same field names as a style, so the catalogue's readers take it as is.
        rec = Object.assign({ id: uid(), source: 'list', season: '', status: 'active', createdAt: now, updatedAt: now, by: who() }, vals);
        if (!Array.isArray(st.sellItems)) st.sellItems = [];
        st.sellItems.push(rec);
        log('Added to what you sell: ' + name);
      } else {
        // The record as the app holds it now: a sync may have replaced the
        // one this sheet opened with, and an edit must land on the live one.
        rec = find(it.id);
        if (!rec) { toast('That product is no longer on your list', 'warning'); VN.closeSheet(); return; }
        Object.assign(rec, vals); rec.updatedAt = now;
        log('What you sell: ' + name + ' updated');
      }
      VN.closeSheet(); commit();
      toast(isNew ? name + ' added' : 'Saved', 'success');
      if (typeof opts.done === 'function') { try { opts.done(rec); } catch(e){ console.warn('[sell] done', e); } }
    };
    const more = [];
    if (!isNew && !ro) {
      if (it.status === 'archived') more.push({ label: 'Put back on the list', run: () => { setArchived(it, false); VN.closeSheet(); } });
      else more.push({ label: 'Remove from what you sell', danger: true, run: () => { VN.closeSheet(); remove(it); } });
    }
    body = VN.sheet(isNew ? 'New product' : (ro ? it.name : 'Product details'), draw(), ro ? {} : { action: { label: isNew ? 'Add' : 'Save', run: submit }, more: more });
    body.classList.add('vn-sell-sheet');
    if (ro) return;
    body.addEventListener('click', ev => {
      const b = ev.target.closest('[data-a]'); if (!b) return;
      const a = b.dataset.a;
      if (a === 'more') { read(); f.more = true; redraw(); const n = $('#vn-sell-sizes', body); if (n) n.focus(); return; }
      if (a === 'rmphoto') { read(); f.photo = ''; redraw(); return; }
      if (a === 'upload') {
        read();
        if (!fn('veniaUploadImage')) { toast('Photo upload isn’t available here yet', 'warning'); return; }
        window.veniaUploadImage('sell-' + (it ? it.id : 'new'), url => { if (!url) return; f.photo = url; redraw(); });
      }
    });
    body.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target && ev.target.tagName === 'INPUT') { ev.preventDefault(); submit(); } });
    if (isNew) setTimeout(() => { try { const n = $('#vn-sell-name', body); if (n) n.focus(); } catch(e){} }, 60);
  }

  function setArchived(it, on){
    if (!it || !canEdit()) return;
    it.status = on ? 'archived' : 'active';
    it.updatedAt = new Date().toISOString();
    log('What you sell: ' + (it.name || '') + (on ? ' removed' : ' put back'));
    commit();
  }
  // Removing archives it: a quote, an order or a loan that names it keeps its
  // name and photo, and one tap puts it back.
  function remove(it){
    if (!it || !canEdit()) return;
    setArchived(it, true);
    if (VN.undoBar) VN.undoBar((it.name || 'Product') + ' removed from what you sell', () => { setArchived(it, false); });
    else toast((it.name || 'Product') + ' removed', 'success');
  }

  /* ── the list itself ──────────────────────────────────────────────────── */
  const thumb = s => s && s.photoUrl ? '<img class="vn-sell-th" src="' + esc(s.photoUrl) + '" alt="" loading="lazy">' : '<span class="vn-sell-th vn-sell-th0" aria-hidden="true"></span>';
  const rowHtml = s => '<button type="button" class="vn-row vn-sell-row" data-sell="' + esc(s.id) + '">' + thumb(s)
    + '<span class="vn-sell-b"><span class="vn-sell-t">' + esc(s.name || 'Untitled') + '</span><small>' + esc(tell(s)) + '</small></span>'
    + '<span class="vn-sell-chev" aria-hidden="true">›</span></button>';
  function listSheet(){
    const st = { showRemoved: false };
    let body = null;
    const draw = () => {
      const l = list(), r = removed();
      return (l.length ? '<div class="vn-list vn-sell-list">' + l.map(rowHtml).join('') + '</div>'
          : '<p class="vn-body vn-sell-empty">' + esc(canEdit() ? 'Nothing here yet. Add what you sell' + (usesText() ? ', and it can go on ' + usesText() : '') + '.' : 'Nothing here yet. An owner of this workspace adds what you sell.') + '</p>')
        + (r.length ? '<button type="button" class="vn-sell-link" data-a="removed">' + (st.showRemoved ? 'Hide removed' : r.length + ' removed') + '</button>'
          + (st.showRemoved ? '<div class="vn-list vn-sell-list vn-sell-gone">' + r.map(rowHtml).join('') + '</div>' : '') : '');
    };
    const reopen = () => listSheet();
    body = VN.sheet('What you sell', draw(), canEdit() ? { action: { label: '+ Add', run: () => productSheet(null, { done: reopen }) } } : {});
    body.classList.add('vn-sell-sheet');
    body.addEventListener('click', ev => {
      const a = ev.target.closest('[data-a="removed"]'); if (a) { st.showRemoved = !st.showRemoved; body.innerHTML = draw(); return; }
      const b = ev.target.closest('[data-sell]'); if (!b) return;
      const it = find(b.dataset.sell); if (it) productSheet(it, { done: reopen });
    });
  }

  /* ── for Enigma (Build 1096): the same records, made the same way ────────
     Each of these runs only after the person has agreed to Enigma's list of
     changes (its Do it card). Nothing here saves; the caller does, once. */
  const FIELDS = { name: 'name', price: 'retail', retail: 'retail', wholesale: 'wholesale', sizes: 'sizes', options: 'sizes', colors: 'colors', colours: 'colors', category: 'category', code: 'styleId', desc: 'desc', about: 'desc' };
  const clean = (k, v) => (k === 'retail' || k === 'wholesale') ? num(v) : (k === 'sizes' || k === 'colors') ? tidy(v) : trim(v).slice(0, k === 'desc' ? 400 : 120);
  const byName = n => { const q = trim(n).toLowerCase(); return q ? list().filter(x => trim(x.name).toLowerCase() === q || (trim(x.styleId) && trim(x.styleId).toLowerCase() === q)) : []; };
  // rows: [{name, price, wholesale, sizes, colors, category, code, desc}].
  // A name already on the list is skipped, never overwritten.
  function addMany(rows, by){
    const st = S(), now = new Date().toISOString(), built = [], skipped = [];
    if (!canEdit()) return { built, skipped, locked: true };
    (Array.isArray(rows) ? rows : []).forEach(x => {
      const name = trim(x && x.name).slice(0, 120); if (!name) return;
      if (byName(name).length || built.some(b => b.name.toLowerCase() === name.toLowerCase())) { skipped.push(name); return; }
      if (trim(x.code) && byName(x.code).length) { skipped.push(name); return; }
      const rec = { id: uid(), source: 'list', season: '', status: 'active', createdAt: now, updatedAt: now, by: by || who(), name: name,
        retail: 0, wholesale: 0, photoUrl: '', styleId: '', sizes: '', colors: '', category: '', desc: '' };
      Object.keys(x).forEach(k => { const f = FIELDS[String(k).toLowerCase()]; if (f && f !== 'name') rec[f] = clean(f, x[k]); });
      if (rec.category.length > 40) rec.category = rec.category.slice(0, 40);
      built.push(rec);
    });
    if (built.length) { if (!Array.isArray(st.sellItems)) st.sellItems = []; built.forEach(r => st.sellItems.push(r)); }
    return { built, skipped };
  }
  // Take back products just added (Enigma's Undo): they leave the list whole.
  function takeBack(ids){
    const st = S(); if (!Array.isArray(st.sellItems) || !canEdit()) return 0;
    const set = {}; (ids || []).forEach(i => { set[String(i)] = 1; });
    const n0 = st.sellItems.length;
    st.sellItems = st.sellItems.filter(x => !(x && set[String(x.id)]));
    return n0 - st.sellItems.length;
  }
  // updates: [{name, set:{price, wholesale, sizes, colors, category, code, desc, name}, remove}].
  // Returns what changed and, for Undo, each changed field as it was and as
  // it was set: {id, fields:{field:[was, now]}}.
  const WORD = { styleId: 'code', retail: 'price', desc: 'description', sizes: 'options', colors: 'colours', status: 'removed' };
  function patchMany(updates){
    const now = new Date().toISOString(), done = [], missed = [], before = [];
    if (!canEdit()) return { done, missed, before, locked: true };
    (Array.isArray(updates) ? updates : []).forEach(u => {
      const hits = byName(u && u.name);
      if (hits.length !== 1) { missed.push(trim(u && u.name) + (hits.length > 1 ? ' (more than one by that name)' : '')); return; }
      const it = hits[0], fields = {};
      Object.keys((u && u.set) || {}).forEach(k => {
        const f = FIELDS[String(k).toLowerCase()]; if (!f) return;
        const raw = u.set[k];
        // A price with no number in it ("free", "ask") is not a price of 0: left as it is.
        if ((f === 'retail' || f === 'wholesale') && trim(raw) && !hasNum(raw)) return;
        let v = clean(f, raw); if (f === 'name' && !v) return; if (f === 'category') v = v.slice(0, 40);
        if (it[f] === v) return;
        // Not onto a name and code another product already has.
        if ((f === 'name' && clash(v, it.styleId, it.id)) || (f === 'styleId' && clash(it.name, v, it.id))) return;
        fields[f] = [it[f], v]; it[f] = v;
      });
      if (u && u.remove === true && it.status !== 'archived') { fields.status = [it.status, 'archived']; it.status = 'archived'; }
      const ks = Object.keys(fields);
      if (!ks.length) return;
      it.updatedAt = now; before.push({ id: it.id, fields: fields });
      done.push({ id: it.id, name: it.name, changed: ks.map(f => WORD[f] || f) });
    });
    return { done, missed, before };
  }
  // Undo: each field goes back only if it still holds what Enigma set, so a
  // change a person made since (a photo, a new price) is never undone with it.
  function putBack(before){
    if (!canEdit()) return 0; let n = 0; const now = new Date().toISOString();
    (before || []).forEach(w => {
      const it = w && find(w.id); if (!it) return; let any = false;
      Object.keys(w.fields || {}).forEach(f => { const p = w.fields[f]; if (it[f] === p[1]) { it[f] = p[0]; any = true; } });
      if (any) { it.updatedAt = now; n++; }
    });
    return n;
  }

  VN.sell = {
    addMany: addMany, takeBack: takeBack, patchMany: patchMany, putBack: putBack, refresh: commit,
    reachable: reachable, usesText: usesText, all: all,
    offered: offered, canEdit: canEdit, list: list, removed: removed, find: find, isListItem: isListItem, options: options, tell: tell,
    count: () => list().length,
    add: (opts) => productSheet(null, opts),
    open: (id, opts) => { const it = find(id); if (it) productSheet(it, opts); },
    sheet: listSheet,
    // One line for a row that points at the list (Brand, Today).
    rowValue: () => { const n = list().length; return n ? n + (n === 1 ? ' product' : ' products') : ''; }
  };
  // The classic screens call these by name (the catalogue page's rows and button).
  window.sellAdd = (opts) => VN.sell.add(opts);
  window.sellOpen = (id) => VN.sell.open(id);
  window.sellSheet = () => VN.sell.sheet();
})();
