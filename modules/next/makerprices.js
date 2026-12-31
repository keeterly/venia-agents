/* coreOS, Cut and sew prices (Build 1100).

   What each contractor quotes to cut, sew, or cut and sew a style: the day,
   the style, the work, the quantity and the price, one record a quote, so a
   price can be checked against the last one.

   - Records are STATE.makerPrices (owned by Product, saved in its row):
     { id, vendorId, vendor, styleId, style, season, work:'cut'|'sew'|'both',
       units, each, total, basis:'each'|'job', cur, date, note, runId, at, by,
       updatedAt, removed }. Removing marks one removed; nothing is deleted.
   - LIKE FOR LIKE. A price is only called up or down against an earlier one
     from the same contractor, for the same style, the same work, in the same
     currency and for about the same quantity (the larger is at most a quarter
     more than the smaller). The same style name in another season is the same
     style (a carry-over); two of one name in one season are two versions
     (another fabric), so they are listed together and not compared. When
     nothing matches, the closest earlier price is named, with its quantity,
     and no verdict is given.
   - Where it shows: Sourcing > Cut & sew, a supplier's sheet, a run's Who
     makes it, and a product's cost sheet. All of them read these records and
     open the same two sheets (history, log).
   - It never writes a run, a cost sheet or a product. A price already typed
     on a run or a cost sheet is offered in the log sheet, one tap, so it
     isn't typed twice.
   - This file adds nothing to the page at load (it can run before <body>). */
(function(){
  'use strict';
  const VN = window.VN;
  if (!VN || VN.makerPrices) return;
  const esc = VN.esc, $ = VN.$, $$ = VN.$$;
  const trim = v => String(v == null ? '' : v).trim();
  const low = v => trim(v).toLowerCase();
  const S = () => { try { return (typeof STATE !== 'undefined' && STATE) || window.STATE || {}; } catch(e){ return window.STATE || {}; } };
  const fn = n => typeof window[n] === 'function' ? window[n] : null;
  const toast = (m, t) => { try { if (fn('showToast')) window.showToast(m, t || 'info'); } catch(e){} };
  const now = () => new Date().toISOString();
  const today = () => { const f = fn('veniaYmd'); if (f) return f(); const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const day = d => { try { return window.veniaDate(d); } catch(e){ return String(d || ''); } };
  const money = (n, cur) => { const v = Math.round((Number(n) || 0) * 100) / 100; try { return window.veniaMoney(v, { cur: cur || 'USD', cents: true }); } catch(e){ return '$' + v.toFixed(2); } };
  const count = n => (Number(n) || 0).toLocaleString('en-US');
  const units = n => count(n) + (Number(n) === 1 ? ' unit' : ' units');
  // "48", "$1,250.50" and "12,50" (a decimal comma) all read right.
  const num = v => { let t = String(v == null ? '' : v).replace(/[^0-9.,]/g, ''); if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.'); else t = t.replace(/,/g, ''); const n = parseFloat(t); return isFinite(n) && n > 0 ? n : 0; };
  const WORK = { both: 'Cut and sew', cut: 'Cut', sew: 'Sew' };
  const canEdit = () => { try { return !fn('moduleWritable') || !!window.moduleWritable('product'); } catch(e){ return true; } };

  /* ── the records ──────────────────────────────────────────────────────── */
  const vendors = () => (Array.isArray(S().vendors) ? S().vendors : []).filter(v => v && v.id);
  const styles = () => (Array.isArray(S().styles) ? S().styles : []).filter(s => s && s.id);
  const styleOf = id => styles().find(s => s.id === id) || null;
  const vendorOf = p => (p.vendorId && vendors().find(v => v.id === p.vendorId)) || (p.vendor && vendors().find(v => low(v.name) === low(p.vendor))) || null;
  // Names as they are now, falling back to what was saved with the price.
  const vendorName = p => { const v = vendorOf(p); return (v && v.name) || p.vendor || 'Contractor'; };
  const styleName = p => { const s = styleOf(p.styleId); return trim(s && s.name) || p.style || 'Style'; };
  const seasonOf = p => { const s = styleOf(p.styleId); return trim(s ? s.season : p.season); };
  const vkey = p => { const v = vendorOf(p); return v ? v.id : low(p.vendor); };
  const newest = (a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.at || '').localeCompare(String(a.at || ''));
  const all = () => (Array.isArray(S().makerPrices) ? S().makerPrices : []).filter(p => p && p.id && !p.removed && Number(p.each) > 0).sort(newest);
  const find = id => (Array.isArray(S().makerPrices) ? S().makerPrices : []).find(p => p && p.id === id) || null;

  /* ── like for like ────────────────────────────────────────────────────── */
  const sameStyle = (a, b) => a.styleId === b.styleId || (low(styleName(a)) === low(styleName(b)) && seasonOf(a) !== seasonOf(b));
  const nearQty = (a, b) => { const x = Number(a.units) || 0, y = Number(b.units) || 0; return x > 0 && y > 0 && Math.max(x, y) <= Math.min(x, y) * 1.25; };
  const cur = p => String(p.cur || 'USD').toUpperCase();
  const isLike = (a, b) => vkey(a) === vkey(b) && a.work === b.work && cur(a) === cur(b) && sameStyle(a, b) && nearQty(a, b);
  const before = (p, list) => list.filter(q => q.id !== p.id && newest(p, q) < 0);   // earlier than p, newest first
  // { prev, first, diff, pct, dir } against like prices, or { near } when none is alike.
  function compare(p, list){
    const old = before(p, list || all());
    const like = old.filter(q => isLike(p, q));
    if (like.length) {
      const mk = q => { const d = Math.round(p.each * 100) / 100 - Math.round(q.each * 100) / 100; return { p: q, diff: d, pct: Math.round(d / q.each * 1000) / 10, dir: Math.abs(d) < 0.005 ? 'same' : d > 0 ? 'up' : 'down' }; };
      const last = mk(like[0]);
      return { prev: last.p, diff: last.diff, pct: last.pct, dir: last.dir, first: like.length > 1 ? mk(like[like.length - 1]) : null, n: like.length + 1 };
    }
    const near = old.find(q => vkey(p) === vkey(q) && low(styleName(p)) === low(styleName(q)));
    return near ? { near } : null;
  }
  const pctTxt = n => { const a = Math.abs(n); return (a >= 10 ? Math.round(a) : a) + '%'; };
  const moved = (c, p) => c.dir === 'same' ? 'No change' : (c.dir === 'up' ? 'Up ' : 'Down ') + money(Math.abs(c.diff), cur(p)) + ' (' + pctTxt(c.pct) + ')';
  // The full sentence, for the sheets.
  function verdict(p, c){
    if (!c) return '';
    if (c.near) { const q = c.near; return 'Earlier: ' + money(q.each, cur(q)) + ' each for ' + units(q.units) + (q.work !== p.work ? ', ' + low(WORK[q.work]) : '') + ' on ' + day(q.date) + '. Not compared, because it’s ' + (cur(p) !== cur(q) ? 'in another currency' : p.work !== q.work ? 'for different work' : !sameStyle(p, q) ? 'another version of the style' : 'a different quantity') + '.'; }
    const base = moved(c, p) + ' since ' + day(c.prev.date) + (c.dir === 'same' ? '' : ', when it was ' + money(c.prev.each, cur(c.prev)) + (Number(c.prev.units) !== Number(p.units) ? ' for ' + units(c.prev.units) : ''));
    return base + '.' + (c.first && c.first.dir !== 'same' && c.first.p.id !== c.prev.id ? ' ' + (c.first.dir === 'up' ? 'Up ' : 'Down ') + pctTxt(c.first.pct) + ' since the first, ' + day(c.first.p.date) + '.' : '');
  }
  const tone = c => c && !c.near ? c.dir : 'none';

  // A name more than one product carries is told apart by season and colour.
  function version(p){
    const s = styleOf(p.styleId), n = low(styleName(p));
    if (styles().filter(x => low(x.name) === n).length < 2) return '';
    return s ? styleBits(s) : trim(p.season);
  }
  function styleBits(s){
    let c = trim(Array.isArray(s.colors) ? s.colors.join(', ') : (s.colors || s.color));
    if (c.length > 34) c = c.slice(0, 33).trim() + '…';
    return [trim(s.season), c].filter(Boolean).join(' · ');
  }

  function commit(msg){
    try { window.save(); } catch(e){ console.warn('[makerprices] save', e); }
    try { if (msg && fn('logActivity')) window.logActivity(msg); } catch(e){}
    try { paint(); } catch(e){}
    try { VN.schedule(); } catch(e){}
  }

  /* ── one list row ─────────────────────────────────────────────────────── */
  function right(p, c){
    return '<span class="vn-rt vn-mp-rt"><b>' + esc(money(p.each, cur(p))) + '</b>'
      + (c && !c.near ? '<small class="vn-mp-' + c.dir + '">' + esc(moved(c, p)) + '</small>' : '<small>each</small>') + '</span>';
  }
  function rowHtml(p, o){
    o = o || {};
    const c = compare(p), ver = version(p);
    const line = [WORK[p.work] || '', units(p.units), day(p.date)].filter(Boolean).join(' · ');
    const head = o.by === 'date' ? day(p.date) : styleName(p);
    const sub = o.by === 'date' ? [o.vendor ? vendorName(p) : '', WORK[p.work] || '', units(p.units)].filter(Boolean).join(' · ') : line;
    return '<button type="button" class="vn-row vn-mp-row' + (o.by === 'date' ? '' : ' vn-g-row') + '" data-mp="' + esc(p.id) + '"><span class="vn-mp-nm"><b>' + esc(head) + '</b><small>' + esc(sub) + '</small>'
      + (ver ? '<small>' + esc(ver) + '</small>' : '')
      + (o.by === 'date' && p.note ? '<small class="vn-mp-note">' + esc(p.note) + '</small>' : '')
      + (o.by === 'date' && p.basis === 'job' ? '<small>' + esc(money(p.total, cur(p)) + ' for the job') + '</small>' : '')
      + '</span>' + right(p, c) + '<i class="vn-src-chev" aria-hidden="true"></i></button>';
  }
  // The newest of each run of like prices: a 10-unit price and a 50-unit one
  // both stay in view, and the price a newer one replaced moves to history.
  function latest(list){
    const out = [];
    list.forEach(p => { if (!out.some(q => isLike(q, p))) out.push(p); });
    return out;
  }

  /* ── Sourcing > Cut & sew ─────────────────────────────────────────────── */
  let q = '';
  function groups(rows){
    const by = [], at = {};
    rows.forEach(p => { const k = vkey(p); if (!(k in at)) { at[k] = by.length; by.push({ name: vendorName(p), rows: [] }); } by[at[k]].rows.push(p); });
    return by;
  }
  function listHtml(){
    const rows = latest(all()), t = low(q);
    const hit = t ? rows.filter(p => (low(styleName(p)) + ' ' + low(vendorName(p)) + ' ' + low(version(p))).indexOf(t) >= 0) : rows;
    if (!hit.length) return '<p class="vn-src-note">No price matches “' + esc(q) + '”.</p>';
    return groups(hit).map(g => '<div class="vn-src-h">' + esc(g.name) + '</div><div class="vn-list">' + g.rows.map(p => rowHtml(p)).join('') + '</div>').join('');
  }
  const HOW = 'A price is compared with the last one from the same contractor for the same style, the same work and about the same quantity (within a quarter). If the quantity, the work or the version of the style is different, both prices are listed but not compared.';
  function headHtml(){
    const rows = latest(all()), cs = rows.map(p => compare(p)).filter(c => c && !c.near);
    const up = cs.filter(c => c.dir === 'up').length, down = cs.filter(c => c.dir === 'down').length;
    const head = !cs.length ? (rows.length === 1 ? '1 price logged' : rows.length + ' prices logged')
      : up ? (up === 1 ? '1 price went up' : up + ' prices went up') : down ? (down === 1 ? '1 price came down' : down + ' prices came down') : 'No price has changed';
    const sub = cs.length ? 'Compared with the last quote for the same style, work and quantity' : 'Log the next quote for a style and you’ll see if it moved';
    return '<div class="vn-src-head"><b>' + esc(head) + '</b><span>' + esc(sub) + '</span></div>';
  }
  function emptyHtml(){
    return '<div class="vn-src-empty"><b>No cut and sew prices yet</b><p>When a contractor quotes you, log the style, the quantity and the price here. The next time they quote it, you’ll see whether it went up or down.</p>'
      + (canEdit() ? '<div class="vn-src-empty-b"><button type="button" class="vn-pri" data-a="log">+ Log a price</button></div>' : '') + '</div>';
  }
  function paint(){
    const pane = document.querySelector('#cp-screen-src .src-pane[data-pane="prices"]'); if (!pane || !pane.classList.contains('on')) return;
    let host = pane.querySelector(':scope > .vn-mp');
    if (!host) {
      host = document.createElement('div'); host.className = 'vn-mp'; pane.appendChild(host);
      host.addEventListener('click', ev => {
        if (ev.target.closest('[data-a="log"]')) { log(); return; }
        const b = ev.target.closest('[data-mp]'); if (b) { const p = find(b.dataset.mp); if (p) history({ vendor: vkey(p), styleId: p.styleId, focus: p.id }); }
      });
      host.addEventListener('input', ev => { if (!ev.target.matches('.vn-mp-q')) return; q = ev.target.value; const l = $('.vn-mp-list', host); if (l) { l.innerHTML = listHtml(); l.__h = l.innerHTML; } });
    }
    const n = latest(all()).length, kind = !n ? 'empty' : n > 8 ? 'search' : 'list';
    if (host.dataset.k !== kind) {
      host.dataset.k = kind; if (kind !== 'search') q = '';
      host.innerHTML = kind === 'empty' ? emptyHtml()
        : '<div class="vn-mp-head"></div>' + (kind === 'search' ? '<input type="search" class="vn-input vn-mp-q" placeholder="Find a style or contractor" aria-label="Find a style or contractor" value="' + esc(q) + '">' : '')
          + '<div class="vn-mp-list"></div><details class="vn-src-how"><summary><span class="vn-src-i" aria-hidden="true">ⓘ</span> How prices are compared</summary><p>' + esc(HOW) + '</p></details>';
    }
    if (kind === 'empty') return;
    const set = (sel, h) => { const el = $(sel, host); if (el && el.__src !== h) { el.__src = h; el.innerHTML = h; } };
    set('.vn-mp-head', headHtml()); set('.vn-mp-list', listHtml());
  }

  /* ── history: one style, from one contractor or from everyone ─────────── */
  function history(o){
    const ref = o.styleId ? { styleId: o.styleId, style: o.style || '' } : {};
    const name = low(styleName(ref));
    const list = all().filter(p => low(styleName(p)) === name && (!o.vendor || vkey(p) === o.vendor));
    if (!list.length) { log({ vendor: o.vendor, styleId: o.styleId, done: o.done }); return; }
    // It leads with the price that was tapped (or just logged), else the newest.
    const top = list.find(p => p.id === o.focus) || list[0], many = !o.vendor && list.some(p => vkey(p) !== vkey(top));
    const c = compare(top), v = verdict(top, c);
    const h = '<div class="vn-src-sub">' + esc(many ? 'Every contractor' : vendorName(top)) + '</div>'
      + (many ? '' : '<div class="vn-mp-now"><b>' + esc(money(top.each, cur(top))) + '</b><span>each · ' + esc((WORK[top.work] || '') + ' · ' + units(top.units) + ' · ' + day(top.date)) + '</span>'
        + (v ? '<p class="vn-mp-' + tone(c) + '">' + esc(v) + '</p>' : '<p>The first price logged. The next quote will be compared with it.</p>') + '</div>')
      + '<div class="vn-sec">' + (list.length === 1 ? 'Logged' : 'Every price, newest first') + '</div><div class="vn-list">' + list.map(p => rowHtml(p, { by: 'date', vendor: many })).join('') + '</div>';
    const again = rec => history(rec && rec.id ? Object.assign({}, o, { focus: rec.id }) : o);
    const body = VN.sheet(styleName(top), h, canEdit() ? { action: { label: '+ Log', run: () => log({ vendor: o.vendor || (many ? '' : vkey(top)), styleId: o.styleId || top.styleId, work: top.work, done: again }) }, onClose: o.onClose } : { onClose: o.onClose });
    body.classList.add('vn-mp-sheet');
    body.addEventListener('click', ev => { const b = ev.target.closest('[data-mp]'); if (!b) return; const p = find(b.dataset.mp); if (p) log({ edit: p, done: again }); });
  }

  /* ── a price already typed somewhere, so it isn't typed twice ─────────── */
  function typed(vk, styleId, work){
    const v = vendors().find(x => x.id === vk); if (!v || !styleId) return null;
    const mine = (id, name) => id ? id === v.id : low(name) === low(v.name);
    const had = n => all().some(p => vkey(p) === v.id && p.styleId === styleId && p.work === work && Math.abs(p.each - n) < 0.005);
    const pick = (cut, sew, both, from) => { const n = work === 'cut' ? cut : work === 'sew' ? sew : (both || (cut > 0 && sew > 0 ? cut + sew : 0)); return n > 0 && !had(n) ? { each: Math.round(n * 100) / 100, from } : null; };
    let hit = null;
    let draft = null; try { draft = typeof RS_DRAFT !== 'undefined' && document.getElementById('rs-modal') ? RS_DRAFT : null; } catch(e){}
    const runs = (draft ? [draft] : []).concat((Array.isArray(S().pos) ? S().pos : []).slice().sort((a, b) => String((b && b.updatedAt) || '').localeCompare(String((a && a.updatedAt) || ''))));
    runs.some(r => {
      if (!r || !Array.isArray(r.work) || (r.styleId || ((r.items || [])[0] || {}).styleId) !== styleId) return false;
      const rate = k => { const w = r.work.find(x => x && x.step === k && mine(x.vendorId, x.vendor)); return w ? num(w.rate) : 0; };
      hit = pick(rate('cut'), rate('sew'), 0, 'the rate on its run'); return !!hit;
    });
    if (hit) return hit;
    try {
      const d = (JSON.parse(localStorage.getItem('venia-cost-sheets') || '{}') || {})[styleId];
      const ls = ((d && d.laborLines) || []).filter(l => l && mine('', l.contractor));
      const at = re => { const l = ls.find(x => re.test(String(x.op || ''))); return l ? num(l.price) : 0; };
      hit = pick(at(/^\s*cut(ting)?\s*$/i), at(/^\s*sew(ing)?\s*$/i), at(/cut.*sew/i), 'the cost sheet');
    } catch(e){}
    return hit;
  }

  /* ── log a price, or change one ───────────────────────────────────────── */
  const MAKER = /factory|cut|sew|contract|atelier|manufactur|workshop|maker/i;
  function vendorOptions(sel){
    const live = vendors().filter(v => v.name && (v.id === sel || !(fn('vendorArchived') && window.vendorArchived(v)))).sort((a, b) => String(a.name).localeCompare(String(b.name)));
    const used = {}; all().forEach(p => { used[vkey(p)] = 1; });
    const mk = live.filter(v => used[v.id] || MAKER.test(v.type || '')), rest = live.filter(v => mk.indexOf(v) < 0);
    const opt = v => '<option value="' + esc(v.id) + '"' + (v.id === sel ? ' selected' : '') + '>' + esc(v.name) + '</option>';
    return '<option value="">Choose a contractor</option>' + mk.map(opt).join('') + '<option value="__new"' + (sel === '__new' ? ' selected' : '') + '>+ New contractor</option>'
      + (rest.length ? '<optgroup label="Other suppliers">' + rest.map(opt).join('') + '</optgroup>' : '');
  }
  // Styles to pick from: what this contractor is making first, then by name.
  function styleHits(t, vk){
    const s = styles(), w = low(t);
    if (w) return s.filter(x => (low(x.name) + ' ' + low(x.styleId) + ' ' + low(styleBits(x))).indexOf(w) >= 0)
      .sort((a, b) => (low(b.name).indexOf(w) === 0) - (low(a.name).indexOf(w) === 0) || (a.status === 'archived') - (b.status === 'archived') || String(a.name).localeCompare(String(b.name))).slice(0, 8);
    const ids = [];
    if (vk && vk !== '__new') (Array.isArray(S().pos) ? S().pos : []).forEach(r => {
      if (!r || ['received', 'cancelled'].indexOf(r.status) >= 0) return;
      const sid = r.styleId || ((r.items || [])[0] || {}).styleId;
      if (sid && ids.indexOf(sid) < 0 && (r.vendorId === vk || (r.work || []).some(x => x && x.vendorId === vk && (x.step === 'cut' || x.step === 'sew')))) ids.push(sid);
    });
    return ids.map(styleOf).filter(Boolean).slice(0, 6);
  }
  function log(o){
    o = o || {};
    if (!canEdit()) { toast('You can look at prices here but not add them', 'warning'); return; }
    const e = o.edit || null;
    const lastV = all()[0];
    const f = e ? { vendor: vkey(e), newVendor: '', styleId: e.styleId, find: '', work: e.work, units: e.units, price: e.basis === 'job' ? e.total : e.each, basis: e.basis || 'each', date: e.date, note: e.note || '', more: !!e.note }
      : { vendor: o.vendor != null ? o.vendor : (lastV ? vkey(lastV) : ''), newVendor: '', styleId: o.styleId || '', find: '', work: o.work || 'both', units: o.units || '', price: o.price || '', basis: 'each', date: today(), note: '', more: false };
    if (f.price) f.price = String(Math.round(f.price * 100) / 100);
    const v0 = () => vendors().find(v => v.id === f.vendor) || null;
    const curNow = () => e ? cur(e) : String((v0() && v0().currency) || 'USD').toUpperCase();
    let body = null;
    const eachOf = () => { const u = Math.round(num(f.units)), p = num(f.price); return !(u > 0 && p > 0) ? 0 : f.basis === 'job' ? p / u : p; };
    // The record this form would save, for the live comparison.
    const draft = () => { const v = v0(), s = styleOf(f.styleId), u = Math.round(num(f.units)), each = eachOf();
      return { id: e ? e.id : '__new', vendorId: v ? v.id : (e ? e.vendorId : ''), vendor: v ? v.name : (e ? e.vendor : trim(f.newVendor)), styleId: f.styleId, style: trim(s && s.name) || (e ? e.style : ''), season: trim(s ? s.season : (e ? e.season : '')),
        work: f.work, units: u, each: Math.round(each * 10000) / 10000, total: Math.round((f.basis === 'job' ? num(f.price) : each * u) * 100) / 100, basis: f.basis, cur: curNow(), date: f.date, at: e ? e.at : now() }; };
    const seg = (k, opts) => '<div class="vn-mp-seg" role="group">' + opts.map(x => '<button type="button" data-seg="' + k + '" data-v="' + x[0] + '" aria-pressed="' + (f[k] === x[0]) + '" class="' + (f[k] === x[0] ? 'on' : '') + '">' + esc(x[1]) + '</button>').join('') + '</div>';
    const hitsHtml = () => { const h = styleHits(f.find, f.vendor);
      return (h.length ? (trim(f.find) ? '' : '<small class="vn-mp-hint">They’re making these now</small>') + '<div class="vn-list">' + h.map(s => '<button type="button" class="vn-row vn-mp-pick" data-style="' + esc(s.id) + '"><span class="vn-mp-nm"><b>' + esc(s.name || 'Untitled') + '</b><small>' + esc([styleBits(s), s.styleId].filter(Boolean).join(' · ')) + '</small></span></button>').join('') + '</div>'
        : trim(f.find) ? '<small class="vn-mp-hint">No style by that name. Add it in Product first.</small>' : ''); };
    const styleHtml = () => { const s = styleOf(f.styleId);
      if (f.styleId) return '<button type="button" class="vn-mp-chosen" data-a="restyle"><span class="vn-mp-nm"><b>' + esc((s && s.name) || (e && e.style) || 'Style') + '</b>' + (s ? '<small>' + esc([styleBits(s), s.styleId].filter(Boolean).join(' · ')) + '</small>' : '') + '</span><em>Change</em></button>';
      return '<input type="search" class="vn-input" id="vn-mp-find" placeholder="Search your styles" autocomplete="off" value="' + esc(f.find) + '"><div class="vn-mp-hits">' + hitsHtml() + '</div>'; };
    // What the numbers come to, and against the last price.
    const sayHtml = () => {
      const d = draft(), t = !num(f.price) && f.vendor && f.styleId ? typed(f.vendor, f.styleId, f.work) : null;
      if (t) return '<button type="button" class="vn-mp-use" data-a="use" data-n="' + t.each + '">Use ' + esc(money(t.each, 'USD')) + ' each, ' + esc(t.from) + '</button>';
      const c = f.styleId && (f.vendor && f.vendor !== '__new') ? compare(d.each > 0 ? d : Object.assign(d, { each: 1, units: d.units || 1 }), all().filter(p => !e || p.id !== e.id)) : null;
      if (!eachOf()) { const l = c && (c.prev || c.near); return l ? '<p>Last: ' + esc(money(l.each, cur(l)) + ' each for ' + units(l.units) + (l.work !== f.work ? ', ' + low(WORK[l.work]) : '') + ' on ' + day(l.date)) + '</p>' : ''; }
      const line = f.basis === 'job' ? money(d.each, d.cur) + ' each' : money(d.total, d.cur) + ' for ' + units(d.units);
      return '<p><b>' + esc(line) + '</b></p>' + (c ? '<p class="vn-mp-' + tone(c) + '">' + esc(verdict(d, c)) + '</p>' : '');
    };
    const draw = () => '<div class="vn-mp-form">'
      + '<label class="vn-mp-f"><span>Contractor</span><select class="vn-input" id="vn-mp-vendor">' + vendorOptions(f.vendor) + '</select></label>'
      + (f.vendor === '__new' ? '<label class="vn-mp-f"><span>Their name</span><input class="vn-input" id="vn-mp-newv" maxlength="80" autocomplete="off" value="' + esc(f.newVendor) + '" placeholder="They’ll be added to Suppliers"></label>' : '')
      + '<div class="vn-mp-f"><span>Style</span>' + styleHtml() + '</div>'
      + '<div class="vn-mp-f"><span>Price is for</span>' + seg('work', [['both', 'Cut and sew'], ['cut', 'Cut'], ['sew', 'Sew']]) + '</div>'
      + '<div class="vn-mp-2"><label class="vn-mp-f"><span>Quantity</span><input class="vn-input" id="vn-mp-units" inputmode="numeric" maxlength="7" autocomplete="off" placeholder="Units" value="' + esc(f.units) + '"></label>'
      + '<label class="vn-mp-f"><span>Date quoted</span><input class="vn-input" id="vn-mp-date" type="date" max="' + today() + '" value="' + esc(f.date) + '"></label></div>'
      + '<div class="vn-mp-f"><span>Price' + (curNow() !== 'USD' ? ' <small>' + esc(curNow()) + '</small>' : '') + '</span><div class="vn-mp-price"><input class="vn-input" id="vn-mp-price" inputmode="decimal" maxlength="12" autocomplete="off" placeholder="0.00" aria-label="Price" value="' + esc(f.price) + '">' + seg('basis', [['each', 'Each'], ['job', 'Whole job']]) + '</div></div>'
      + '<div class="vn-mp-say" aria-live="polite">' + sayHtml() + '</div>'
      + (f.more ? '<label class="vn-mp-f"><span>Note</span><input class="vn-input" id="vn-mp-note" maxlength="200" autocomplete="off" placeholder="Includes pressing, trims are ours" value="' + esc(f.note) + '"></label>' : '<button type="button" class="vn-mp-link" data-a="more">Add a note</button>')
      + '</div>';
    const read = () => { [['newVendor', 'newv'], ['find', 'find'], ['units', 'units'], ['date', 'date'], ['price', 'price'], ['note', 'note']].forEach(x => { const el = $('#vn-mp-' + x[1], body); if (el) f[x[0]] = el.value; }); };
    const redraw = focus => { const y = body.scrollTop; body.innerHTML = draw(); body.scrollTop = y; if (focus) { const el = $(focus, body); if (el) try { el.focus(); } catch(x){} } };
    const say = () => { const s = $('.vn-mp-say', body); if (s) s.innerHTML = sayHtml(); };
    const miss = (m, sel) => { toast(m, 'warning'); const el = $(sel, body); if (el) try { el.focus(); } catch(x){} };
    const submit = () => {
      read();
      if (!f.vendor && !e) return miss('Choose the contractor first', '#vn-mp-vendor');
      if (f.vendor === '__new' && !trim(f.newVendor)) return miss('Type the contractor’s name', '#vn-mp-newv');
      if (!f.styleId) return miss('Pick the style this price is for', '#vn-mp-find');
      if (!(Math.round(num(f.units)) > 0)) return miss('Add the quantity they quoted for', '#vn-mp-units');
      if (!(num(f.price) > 0)) return miss('Add the price', '#vn-mp-price');
      if (!/^\d{4}-\d\d-\d\d$/.test(f.date)) return miss('Add the day they quoted it', '#vn-mp-date');
      if (f.date > today()) return miss('That date is still ahead. Use the day they quoted it', '#vn-mp-date');
      const st = S();
      if (f.vendor === '__new') {
        const nm = trim(f.newVendor);
        let v = vendors().find(x => low(x.name) === low(nm));
        if (!v) {   // the same record a run's Work orders makes for a new name
          v = { id: 'VEN' + Date.now() + Math.floor(Math.random() * 90 + 10), name: nm, type: f.work === 'cut' ? 'Cutter' : f.work === 'sew' ? 'Sewing Contractor' : 'Factory', country: '', city: '', contact: '', email: '', phone: '', moq: '', rating: '', notes: '', currency: 'USD', incoterm: '', lead: 0, dutyRate: null, createdAt: now(), updatedAt: now() };
          (st.vendors = st.vendors || []).push(v);
        }
        f.vendor = v.id;
      }
      const d = draft(); delete d.id; delete d.at; d.note = trim(f.note); d.updatedAt = now();
      let rec;
      if (e) {
        rec = find(e.id);   // the live record: a sync may have replaced the one this sheet opened with
        if (!rec || rec.removed) { toast('That price is no longer on file', 'warning'); VN.closeSheet(); return; }
        Object.assign(rec, d);
      } else {
        const twin = all().find(p => vkey(p) === f.vendor && p.styleId === d.styleId && p.work === d.work && p.units === d.units && p.date === d.date && Math.abs(p.each - d.each) < 0.005);
        if (twin) { toast('That price is already logged for ' + day(twin.date), 'warning'); return; }
        rec = Object.assign({ id: 'MPR' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase(), at: now(), by: (() => { try { return window.veniaWho() || ''; } catch(x){ return ''; } })() }, d);
        if (o.runId) rec.runId = o.runId;
        if (!Array.isArray(st.makerPrices)) st.makerPrices = [];
        st.makerPrices.push(rec);
      }
      const c = compare(rec);
      VN.closeSheet();
      commit((e ? 'Cut and sew price changed: ' : 'Cut and sew price logged: ') + vendorName(rec) + ', ' + styleName(rec) + ', ' + low(WORK[rec.work]) + ', ' + units(rec.units) + ', ' + money(rec.each, cur(rec)) + ' each');
      toast(e ? 'Saved' : 'Logged' + (c && !c.near ? '. ' + moved(c, rec) + ' since ' + day(c.prev.date) : ''), 'success');
      if (typeof o.done === 'function') o.done(rec);
    };
    const more = e ? [{ label: 'Remove this price', danger: true, run: () => { VN.closeSheet(); remove(e.id, o.done); } }] : [];
    body = VN.sheet(e ? 'Edit price' : 'Log a price', draw(), { action: { label: e ? 'Save' : 'Log it', run: submit }, more });
    body.classList.add('vn-mp-sheet');
    body.addEventListener('click', ev => {
      const g = ev.target.closest('[data-seg]'); if (g) { read(); f[g.dataset.seg] = g.dataset.v; $$('[data-seg="' + g.dataset.seg + '"]', body).forEach(b => { const on = b === g; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); say(); return; }
      const s = ev.target.closest('[data-style]'); if (s) { read(); f.styleId = s.dataset.style; f.find = ''; redraw(num(f.units) ? '' : '#vn-mp-units'); return; }
      const a = ev.target.closest('[data-a]'); if (!a) return;
      read();
      if (a.dataset.a === 'restyle') { f.styleId = ''; redraw('#vn-mp-find'); }
      if (a.dataset.a === 'more') { f.more = true; redraw('#vn-mp-note'); }
      if (a.dataset.a === 'use') { f.price = a.dataset.n; f.basis = 'each'; redraw(num(f.units) ? '' : '#vn-mp-units'); }
    });
    body.addEventListener('change', ev => { if (ev.target.id === 'vn-mp-vendor') { read(); f.vendor = ev.target.value; redraw(f.vendor === '__new' ? '#vn-mp-newv' : ''); } else if (ev.target.id === 'vn-mp-date') { read(); say(); } });
    body.addEventListener('input', ev => { read(); if (ev.target.id === 'vn-mp-find') { const h = $('.vn-mp-hits', body); if (h) h.innerHTML = hitsHtml(); } else say(); });
    body.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.tagName === 'INPUT' && ev.target.id !== 'vn-mp-find') { ev.preventDefault(); submit(); } });
  }
  function remove(id, done){
    const set = on => { const r = find(id); if (!r || !canEdit()) return; if (on) r.removed = true; else delete r.removed; r.updatedAt = now(); commit('Cut and sew price ' + (on ? 'removed' : 'put back') + ': ' + vendorName(r) + ', ' + styleName(r)); };
    set(true);
    if (VN.undoBar) VN.undoBar('Price removed', () => set(false)); else toast('Price removed', 'success');
  }

  /* ── the other places it shows ────────────────────────────────────────── */
  // A supplier's sheet (sourcing.js): their newest prices and Log a price.
  function vendorHtml(v){
    if (!v) return '';
    const mine = latest(all().filter(p => vkey(p) === v.id));
    if (!mine.length && (!MAKER.test(v.type || '') || !canEdit())) return '';
    return '<div class="vn-sec">Cut and sew prices</div><div class="vn-list vn-mp-in">' + mine.slice(0, 6).map(p => rowHtml(p)).join('')
      + (mine.length > 6 ? '<button type="button" class="vn-row" data-mpall="1"><span>See all ' + mine.length + '</span><i class="vn-src-chev" aria-hidden="true"></i></button>' : '')
      + (canEdit() ? '<button type="button" class="vn-row vn-mp-add" data-mplog="1"><span>+ Log a price</span></button>' : '') + '</div>';
  }
  function vendorTap(ev, v, reopen){
    if (ev.target.closest('[data-mplog]')) { log({ vendor: v.id, done: reopen }); return true; }
    if (ev.target.closest('[data-mpall]')) { VN.closeSheet(); q = v.name; try { window.srcNav('prices'); } catch(e){} return true; }
    const b = ev.target.closest('[data-mp]'); if (!b) return false;
    const p = find(b.dataset.mp); if (p) history({ vendor: v.id, styleId: p.styleId, focus: p.id });
    return true;
  }
  // A run's Who makes it (runpage.js): the newest price of each contractor
  // that cuts or sews it, and Log a price filled in from the run.
  function runBlock(m, d){
    const at = $('#rs-work', m) || (() => { const s = $('#rs-factory', m); return s && s.closest('.rs-sec'); })();
    let box = $('.vn-mp-run', m);
    const sid = d && (d.styleId || ((d.items || [])[0] || {}).styleId);
    const cmt = d && d.maker === 'cmt';
    const who = !d ? [] : cmt ? (d.work || []).filter(w => w && w.vendorId && (w.step === 'cut' || w.step === 'sew')).map(w => w.vendorId) : (d.vendorId ? [d.vendorId] : []);
    const ids = who.filter((x, i) => who.indexOf(x) === i);
    if (!at || !sid || !ids.length) { if (box) box.remove(); return; }
    const name = low(styleName({ styleId: sid })), list = all().filter(p => low(styleName(p)) === name);
    const rows = ids.map(id => {
      const p = list.find(x => vkey(x) === id && x.work === workOf(d, id)) || list.find(x => vkey(x) === id), v = vendors().find(x => x.id === id);
      return p ? '<button type="button" class="vn-row vn-mp-row" data-mp="' + esc(p.id) + '"><span class="vn-mp-nm"><b>' + esc(vendorName(p)) + '</b><small>' + esc([WORK[p.work], units(p.units), day(p.date)].join(' · ')) + '</small></span>' + right(p, compare(p)) + '<i class="vn-src-chev" aria-hidden="true"></i></button>'
        : canEdit() && !inHouse(v) ? '<button type="button" class="vn-row vn-mp-row" data-mpnew="' + esc(id) + '"><span class="vn-mp-nm"><b>' + esc((v && v.name) || 'Contractor') + '</b><small>No price logged yet</small></span><span class="vn-rt vn-mp-do">Log a price</span></button>' : '';
    }).join('');
    if (!rows) { if (box) box.remove(); return; }
    const html = '<div class="vn-mp-runh">What they’ve quoted for this style</div><div class="vn-list">' + rows + '</div>';
    if (!box) {
      box = document.createElement('div'); box.className = 'vn-mp-run';
      box.addEventListener('click', ev => {
        let dd = null; try { dd = RS_DRAFT; } catch(e){} if (!dd) return;
        const rsid = dd.styleId || ((dd.items || [])[0] || {}).styleId, again = () => { const mm = document.getElementById('rs-modal'); if (mm) runBlock(mm, dd); };
        const n = ev.target.closest('[data-mpnew]'); if (n) { const id = n.dataset.mpnew; log({ vendor: id, styleId: rsid, work: workOf(dd, id), units: dd.qty || dd.units || '', runId: dd.id || '', done: again }); return; }
        const b = ev.target.closest('[data-mp]'); if (b) { const p = find(b.dataset.mp); if (p) history({ vendor: vkey(p), styleId: rsid, focus: p.id, onClose: again }); }
      });
      at.appendChild(box);
    }
    if (box.__h !== html) { box.__h = html; box.innerHTML = html; }
  }
  // Your own workroom doesn't quote you (the same test the run page uses), so
  // it isn't asked for a price; one can still be logged for it.
  const inHouse = v => /in[\s-]?house|atelier/i.test((v && v.name) || '');
  // What a run has a contractor doing: a factory makes it whole.
  function workOf(d, id){ if (d.maker !== 'cmt') return 'both'; const k = (d.work || []).filter(w => w && w.vendorId === id).map(w => w.step); return k.indexOf('cut') >= 0 ? (k.indexOf('sew') >= 0 ? 'both' : 'cut') : 'sew'; }
  // A product's cost sheet (product.js): one row under Labor.
  function costRow(el, s){
    const after = el && $('#cs-labor-lines', el); if (!after || !s) return;
    let b = $('.vn-mp-cost', el);
    const n = low(s.name), list = all().filter(p => low(styleName(p)) === n), p = list.find(x => x.work === 'both') || list[0];
    if (!p && !canEdit()) { if (b) b.remove(); return; }
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.className = 'vn-mp-cost'; after.insertAdjacentElement('afterend', b);
      b.addEventListener('click', () => { const st = styleOf(b.dataset.sid); if (!st) return; const again = () => costRow(el, st);
        if (all().some(x => low(styleName(x)) === low(st.name))) history({ styleId: st.id, focus: b.dataset.mpid, onClose: again }); else log({ styleId: st.id, vendor: st.vendorId || '', done: again }); });
    }
    b.dataset.sid = s.id;
    b.dataset.mpid = p ? p.id : '';
    const h = '<span>Cut and sew quotes</span><em>' + esc(p ? money(p.each, cur(p)) + ' ' + low(WORK[p.work]) + ', ' + vendorName(p) : 'Log a price') + '</em><i class="vn-src-chev" aria-hidden="true"></i>';
    if (b.__h !== h) { b.__h = h; b.innerHTML = h; }
  }

  function hold(){
    if (!VN.gestures) return;
    VN.gestures.register({
      row: el => el.closest('.vn-mp .vn-mp-row[data-mp]'), id: r => r.dataset.mp,
      menu: r => { const p = find(r.dataset.mp); if (!p) return []; const o = { vendor: vkey(p), styleId: p.styleId, focus: p.id };
        return [{ label: 'See every price', run: () => history(o) }].concat(canEdit() ? [{ label: 'Log a new price', run: () => log(Object.assign({ work: p.work }, o)) }, { label: 'Edit this price', run: () => log({ edit: p }) }] : []); }
    });
  }
  VN.makerPrices = { all, latest, compare, verdict, paint, log, history, vendorHtml, vendorTap, runBlock, costRow, count: () => all().length };
  hold();
  try { VN.schedule(); } catch(e){}
})();
