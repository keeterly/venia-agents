/* Build 794: receipts, for expensing (new design, Money).
   Snap or upload a receipt (a photo or a PDF). Enigma reads it: who it was
   from, the day, the total, and each line with a category. VENIA then looks
   for the bank line it belongs to and shows the likely ones; a tap matches
   it. The receipt, its lines and its file are kept on their own record
   (STATE.finReceipts, Money's data) pointing at the bank line, so a bank sync
   or a trim of old lines can never lose one. A receipt with no bank line yet
   (the bank stopped sending lines after Nov 18) waits, and is offered again
   when the line arrives. Files go to a private storage bucket, read back
   through short-lived links. Nothing is written until Save; a bank line's
   category is only filled in when it has none and the box is ticked. */
(function(){
  if (window.vnReceipts) return;
  const H = document.documentElement;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = (m, k) => { try { showToast(m, k); } catch(e){} };
  const has = (n) => typeof window[n] === 'function';
  const BUCKET = 'venia-receipts';
  const S = () => window.STATE || {};
  const list = () => (S().finReceipts || []).filter(r => r && !r.deleted);
  const txns = () => S().finTxns || [];           // to find one line by id
  const lines = () => { try { return finLedger(); } catch(e){ return txns(); } };   // to offer: one line per payment
  const money = (n, cur) => {
    const v = Math.round((+n || 0) * 100) / 100;
    if (cur && cur !== 'USD') { try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: cur }).format(v); } catch(e){ return cur + ' ' + v.toFixed(2); } }
    return '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };
  const day = (iso) => { if (!iso) return ''; const d = new Date(String(iso).slice(0, 10) + 'T12:00:00'); return isNaN(d) ? String(iso) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); };
  const cats = () => { try { return finAllCats().filter(c => ['income', 'transfer', 'owner_invest', 'loan'].indexOf(c) < 0); } catch(e){ return ['fabric', 'production', 'contractors', 'rent', 'software', 'shipping', 'marketing', 'rnd', 'fees', 'taxes', 'other']; } };
  const catLabel = (c) => { try { return finCatLabel(c); } catch(e){ return c; } };
  const newId = () => 'RCPT_' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();
  const now = () => new Date().toISOString();
  const sb = () => window.__sbClient || null;

  /* ── files: a private bucket, short-lived links ─────────────────────── */
  const linkCache = {};
  async function fileLink(path){
    if (!path) return '';
    const c = linkCache[path]; if (c && c.until > Date.now()) return c.url;
    const cl = sb(); if (!cl) return '';
    try {
      const r = await cl.storage.from(BUCKET).createSignedUrl(path, 3600);
      const url = r && r.data && r.data.signedUrl; if (!url) return '';
      linkCache[path] = { url, until: Date.now() + 50 * 60 * 1000 };
      return url;
    } catch(e){ return ''; }
  }
  async function putFile(path, blob, type){
    const cl = sb(); if (!cl) throw new Error('not signed in to the cloud');
    const up = await cl.storage.from(BUCKET).upload(path, blob, { upsert: false, contentType: type });
    if (up.error) throw up.error;
    return path;
  }
  async function shrink(file){
    // A phone photo of a receipt reads fine at 2000px; PDFs go up as they are.
    try {
      const bmp = await createImageBitmap(file);
      const MAX = 2000, sc = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
      const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(bmp.width * sc)); cv.height = Math.max(1, Math.round(bmp.height * sc));
      cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
      const b = await new Promise(res => cv.toBlob(res, 'image/jpeg', 0.86));
      return b || file;
    } catch(e){ return file; }
  }
  const b64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(blob); });

  /* ── reading: Enigma turns the receipt into fields ──────────────────── */
  async function read(blob, type){
    if (!has('callClaude')) throw new Error('Enigma is not connected on this device');
    const data = await b64(blob);
    const block = type === 'application/pdf'
      ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } }
      : { type: 'image', source: { type: 'base64', media_type: /png|webp|gif/.test(type) ? type : 'image/jpeg', data } };
    const cl = cats();
    const sys = 'You read receipts and invoices for the bookkeeping of ' + ((() => { try { return typeof window.veniaIsVenia !== 'function' || window.veniaIsVenia(); } catch(e){ return true; } })() ? 'VENIA, a small fashion label' : (() => { try { return (typeof window.veniaBrandName === 'function' && window.veniaBrandName()) || 'VENIA'; } catch(e){ return 'VENIA'; } })() + ', a small business') + '. '
      + 'Read the attached receipt exactly as printed and return ONLY one JSON object, no prose and no code fence, with these keys: '
      + '"merchant" (the business name as printed), "date" (YYYY-MM-DD, the purchase date), "currency" (ISO code, USD unless another is printed), '
      + '"subtotal", "tax", "tip", "shipping", "discount", "total" (numbers, null if not printed; total is what was charged), '
      + '"paidWith" (card brand and last 4 digits if printed, else null), '
      + '"items" (an array of {"name", "qty", "amount", "category"} where amount is the line total as a number, one entry per printed line item; '
      + 'leave tax, tip and shipping out of items), '
      + '"category" (the one category that best fits the whole receipt), "readable" (false if this is not a receipt or cannot be read). '
      + 'Each category must be one of: ' + cl.join(', ') + '. '
      + 'Fabric, trims and notions are fabric; garment making, sampling and factories are production; postage and couriers are shipping; '
      + 'apps and subscriptions are software; photography, models, ads and events are marketing. Never invent a value that is not printed.';
    const out = await callClaude(sys, null, [{ role: 'user', content: [{ type: 'text', text: 'Receipt to read.' }, block] }]);
    const s = String(out || ''); const a = s.indexOf('{'), z = s.lastIndexOf('}');
    if (a < 0 || z < a) throw new Error('the reading came back empty');
    const j = JSON.parse(s.slice(a, z + 1));
    const num = (v) => { if (v == null || v === '') return null; const n = +String(v).replace(/[^0-9.\-]/g, ''); return isFinite(n) ? Math.round(n * 100) / 100 : null; };
    const okCat = (c) => cl.indexOf(String(c || '').toLowerCase()) >= 0 ? String(c).toLowerCase() : '';
    const items = (Array.isArray(j.items) ? j.items : []).slice(0, 80).map(i => ({
      name: String((i && i.name) || '').slice(0, 120), qty: num(i && i.qty), amount: num(i && i.amount), category: okCat(i && i.category)
    })).filter(i => i.name || i.amount != null);
    return {
      readable: j.readable !== false,
      merchant: String(j.merchant || '').slice(0, 120), date: /^\d{4}-\d{2}-\d{2}$/.test(String(j.date || '')) ? String(j.date) : '',
      currency: /^[A-Z]{3}$/.test(String(j.currency || '').toUpperCase()) ? String(j.currency).toUpperCase() : 'USD',
      subtotal: num(j.subtotal), tax: num(j.tax), tip: num(j.tip), shipping: num(j.shipping), discount: num(j.discount), total: num(j.total),
      paidWith: j.paidWith ? String(j.paidWith).slice(0, 40) : '', items, category: okCat(j.category) || (items[0] && items[0].category) || ''
    };
  }

  /* ── matching: which bank line is this? ─────────────────────────────── */
  const words = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w.length >= 3 && !/^(pos|debit|card|purchase|the|inc|llc|ltd|com|www|and|store|shop|recurring|payment|online|ach|visa|checkcard)$/.test(w) && !/^\d+$/.test(w));
  const daysBetween = (a, b) => { const x = new Date(String(a).slice(0, 10) + 'T12:00:00'), y = new Date(String(b).slice(0, 10) + 'T12:00:00'); return isNaN(x) || isNaN(y) ? null : Math.round((x - y) / 86400000); };
  const taken = (exceptId) => { const t = {}; list().forEach(r => { if (r.txnId && r.id !== exceptId) t[r.txnId] = r.id; }); return t; };
  function score(t, r){
    const amt = Math.abs(+t.amount || 0), tot = +r.total || 0;
    if (!(t.amount < 0) || !tot) return 0;
    const diff = Math.abs(amt - tot), fx = r.currency && r.currency !== 'USD';
    let s = 0;
    if (!fx && diff <= 0.01) s += 50; else if (!fx && diff <= 1) s += 38;
    else if (diff / tot <= (fx ? 0.15 : 0.25) && amt >= tot) s += fx ? 30 : 18;   // a tip, or a currency change
    else return 0;
    const dd = r.date ? daysBetween(t.date, r.date) : null;
    if (dd != null) { if (dd >= 0 && dd <= 5) s += 30 - dd * 3; else if (dd >= -2 && dd <= 12) s += 8; else if (Math.abs(dd) > 45) return 0; }
    const mw = words(r.merchant), dw = words(t.desc);
    const hit = mw.filter(w => dw.some(d => d === w || (w.length >= 5 && (d.indexOf(w) === 0 || w.indexOf(d) === 0) && d.length >= 4))).length;
    s += Math.min(40, hit * 20);
    return s;
  }
  function candidates(r, n){
    const tk = taken(r.id);
    return lines().filter(t => t && t.id && !tk[t.id] && t.status !== 'void')
      .map(t => ({ t, s: score(t, r) })).filter(x => x.s >= 45)
      .sort((a, b) => b.s - a.s).slice(0, n || 3);
  }
  const strong = (c) => c && c.length && c[0].s >= 85 && (c.length === 1 || c[0].s - c[1].s >= 15);
  function matchable(){ return list().filter(r => !r.txnId && candidates(r, 1).length).length; }

  /* ── saving ─────────────────────────────────────────────────────────── */
  function store(rec, fileTxnCat){
    const st = S(); if (!st) return false;
    if (!Array.isArray(st.finReceipts)) st.finReceipts = [];
    const i = st.finReceipts.findIndex(x => x && x.id === rec.id);
    rec.updatedAt = now();
    if (i >= 0) st.finReceipts[i] = rec; else st.finReceipts.unshift(rec);
    if (rec.txnId && fileTxnCat) { const t = txns().find(x => x && x.id === rec.txnId); if (t && !t.category && rec.category) t.category = rec.category; }
    try { save(); } catch(e){ toast('Saved on this device; it will sync when it can', 'warning'); }
    try { if (has('cmdRenderBank')) cmdRenderBank(); } catch(e){}
    try { if (window.VN && VN.schedule) VN.schedule(); } catch(e){}
    try { if (has('logActivity')) logActivity('Receipt ' + (i >= 0 ? 'updated' : 'added') + ': ' + (rec.merchant || 'receipt') + ' ' + money(rec.total, rec.currency) + (rec.txnId ? ', matched to a bank line' : '')); } catch(e){}
    return true;
  }
  function remove(id){
    const st = S(); const r = (st.finReceipts || []).find(x => x && x.id === id); if (!r) return;
    st.finReceipts = st.finReceipts.filter(x => x && x.id !== id);
    try { save(); } catch(e){}
    if (r.file && r.file.path) { const cl = sb(); if (cl) { try { cl.storage.from(BUCKET).remove([r.file.path]); } catch(e){} } }
    try { if (has('logActivity')) logActivity('Receipt deleted: ' + (r.merchant || 'receipt') + ' ' + money(r.total, r.currency)); } catch(e){}
  }

  /* ── capture ─────────────────────────────────────────────────────────── */
  function capture(){
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*,application/pdf'; inp.style.display = 'none';
    document.body.appendChild(inp);
    inp.addEventListener('change', () => { const f = inp.files && inp.files[0]; inp.remove(); if (f) start(f); });
    inp.click();
  }
  async function start(file){
    const pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');
    if (!pdf && !/^image\//.test(file.type || '')) { toast('Choose a photo or a PDF of the receipt', 'warning'); return; }
    if (pdf && file.size > 9 * 1024 * 1024) { toast('That PDF is too large. Try a photo of the receipt instead.', 'warning'); return; }
    const id = newId();
    const blob = pdf ? file : await shrink(file);
    const type = pdf ? 'application/pdf' : (blob.type || 'image/jpeg');
    const path = 'receipts/' + id + (pdf ? '.pdf' : '.jpg');
    const preview = pdf ? '' : URL.createObjectURL(blob);
    const job = { id, blob, type, path, preview, name: file.name || '', up: null, upErr: null };
    job.up = putFile(path, blob, type).then(() => true, (e) => { job.upErr = e; return false; });
    const body = sheet('Reading the receipt', '<div class="vn-rc-wait">' + (preview ? '<img src="' + esc(preview) + '" alt="">' : '<div class="vn-rc-pdf">PDF</div>') + '<p><span class="vn-rc-spin"></span>Enigma is reading it…</p></div>');
    let data;
    try { data = await read(blob, type); }
    catch(e) {
      data = { readable: false, merchant: '', date: '', currency: 'USD', total: null, items: [], category: '', err: String((e && e.message) || e) };
    }
    if (!body.isConnected) { job.up.then(ok => { if (ok) { const cl = sb(); if (cl) try { cl.storage.from(BUCKET).remove([path]); } catch(e){} } }); return; }   // closed while reading
    const rec = Object.assign({ id, createdAt: now(), by: who(), file: { path, type, name: String(job.name).slice(0, 120), size: blob.size }, txnId: null }, data);
    delete rec.readable; delete rec.err;
    review(rec, { job, note: data.err ? 'Enigma couldn’t read it (' + data.err + '). Fill in what you can see.' : data.readable === false ? 'This doesn’t look like a receipt Enigma can read. Fill in what you can see.' : '' });
  }
  function who(){ try { return (getGConfig().authorName) || ''; } catch(e){ return ''; } }

  /* ── the review sheet: fields, lines, the bank line ─────────────────── */
  function sheet(title, html, opts){ if (!(window.VN && VN.sheet)) return document.createElement('div'); return VN.sheet(title, html, opts || {}); }
  function closeSheet(){ const x = $('.vn-sheet-wrap .vn-sheet-x'); if (x) x.click(); }
  function catSel(cur, cls){
    return '<select class="' + cls + '"><option value="">No category</option>' + cats().map(c => '<option value="' + esc(c) + '"' + (c === cur ? ' selected' : '') + '>' + esc(catLabel(c)) + '</option>').join('') + '</select>';
  }
  function itemRow(i){
    return '<div class="vn-rc-it"><input class="vn-rc-in vn-rc-iname" value="' + esc(i.name || '') + '" placeholder="Item">'
      + '<input class="vn-rc-in vn-rc-iamt" inputmode="decimal" value="' + (i.amount == null ? '' : esc(i.amount)) + '" placeholder="0.00">'
      + catSel(i.category || '', 'vn-rc-in vn-rc-icat') + '<button type="button" class="vn-rc-ix" aria-label="Remove line">×</button></div>';
  }
  function txnRow(t, on, s){
    return '<label class="vn-rc-tx' + (on ? ' on' : '') + '"><input type="radio" name="vn-rc-tx" value="' + esc(t.id) + '"' + (on ? ' checked' : '') + '>'
      + '<span class="vn-rc-txm"><b>' + esc(day(t.date)) + ' · ' + esc(money(Math.abs(t.amount))) + '</b><small>' + esc(String(t.desc || '').slice(0, 70)) + (t.category ? ' · ' + esc(catLabel(t.category)) : '') + '</small></span>'
      + (s >= 85 ? '<i>Best match</i>' : '') + '</label>';
  }
  function review(rec, ctx){
    ctx = ctx || {};
    const isNew = !list().some(r => r.id === rec.id);
    const cand = candidates(rec, 3);
    const pick = rec.txnId || (strong(cand) ? cand[0].t.id : '');
    const cur = rec.txnId ? txns().find(t => t.id === rec.txnId) : null;
    const dup = isNew ? list().find(r => r.merchant && r.merchant === rec.merchant && r.date === rec.date && +r.total === +rec.total) : null;
    const lastDay = (() => { let d = ''; txns().forEach(t => { if (t && t.date > d) d = t.date; }); return d; })();
    const after = rec.date && lastDay && rec.date > lastDay;
    const html = '<div class="vn-rc">'
      + (ctx.note ? '<p class="vn-rc-note">' + esc(ctx.note) + '</p>' : '')
      + (dup ? '<p class="vn-rc-note">This looks like a receipt you already added (' + esc(dup.merchant) + ', ' + esc(day(dup.date)) + ').</p>' : '')
      + '<div class="vn-rc-top"><button type="button" class="vn-rc-photo" data-rc="file" aria-label="Open the receipt">' + (ctx.job && ctx.job.preview ? '<img src="' + esc(ctx.job.preview) + '" alt="">' : '<span class="vn-rc-pdf">' + (rec.file && /pdf/.test(rec.file.type || '') ? 'PDF' : '…') + '</span>') + '</button>'
      + '<div class="vn-rc-fields">'
      +   '<label>From<input class="vn-rc-in" data-f="merchant" value="' + esc(rec.merchant || '') + '" placeholder="Business name"></label>'
      +   '<div class="vn-rc-2"><label>Date<input class="vn-rc-in" type="date" data-f="date" value="' + esc(rec.date || '') + '"></label>'
      +   '<label>Total' + (rec.currency && rec.currency !== 'USD' ? ' (' + esc(rec.currency) + ')' : '') + '<input class="vn-rc-in" inputmode="decimal" data-f="total" value="' + (rec.total == null ? '' : esc(rec.total)) + '" placeholder="0.00"></label></div>'
      +   '<label>Category' + catSel(rec.category || '', 'vn-rc-in vn-rc-mcat') + '</label>'
      + '</div></div>'
      + ([rec.subtotal != null ? 'Subtotal ' + money(rec.subtotal, rec.currency) : '', rec.tax ? 'Tax ' + money(rec.tax, rec.currency) : '', rec.shipping ? 'Shipping ' + money(rec.shipping, rec.currency) : '', rec.tip ? 'Tip ' + money(rec.tip, rec.currency) : '', rec.discount ? 'Discount ' + money(rec.discount, rec.currency) : '', rec.paidWith ? 'Paid with ' + rec.paidWith : ''].filter(Boolean).length
          ? '<p class="vn-rc-sub">' + esc([rec.subtotal != null ? 'Subtotal ' + money(rec.subtotal, rec.currency) : '', rec.tax ? 'Tax ' + money(rec.tax, rec.currency) : '', rec.shipping ? 'Shipping ' + money(rec.shipping, rec.currency) : '', rec.tip ? 'Tip ' + money(rec.tip, rec.currency) : '', rec.discount ? 'Discount ' + money(rec.discount, rec.currency) : '', rec.paidWith ? 'Paid with ' + rec.paidWith : ''].filter(Boolean).join(' · ')) + '</p>' : '')
      + '<div class="vn-rc-h">Items</div><div class="vn-rc-items">' + (rec.items || []).map(itemRow).join('') + '</div>'
      + '<button type="button" class="vn-rc-link" data-rc="addline">+ Add a line</button>'
      + '<div class="vn-rc-h">Bank line</div>'
      + '<div class="vn-rc-txs">'
      +   (cur && !cand.some(c => c.t.id === cur.id) ? txnRow(cur, true, 0) : '')
      +   cand.map(c => txnRow(c.t, c.t.id === pick, c.s)).join('')
      +   '<label class="vn-rc-tx' + (!pick ? ' on' : '') + '"><input type="radio" name="vn-rc-tx" value=""' + (!pick ? ' checked' : '') + '><span class="vn-rc-txm"><b>No bank line yet</b><small>'
      +   (after ? 'The bank’s newest line is from ' + esc(day(lastDay)) + '. It waits and is offered again when the bank catches up.' : 'It waits here and is offered again when a matching line arrives.') + '</small></span></label>'
      + '</div>'
      + '<button type="button" class="vn-rc-link" data-rc="find">Find another bank line</button><div class="vn-rc-find" hidden><input class="vn-rc-in vn-rc-q" placeholder="Search by name or amount"><div class="vn-rc-res"></div></div>'
      + '<label class="vn-rc-chk" hidden><input type="checkbox" class="vn-rc-filecat" checked> <span></span></label>'
      + (isNew ? '' : '<div class="vn-rc-foot"><button type="button" class="vn-rc-del" data-rc="del">Delete receipt</button></div>')
      + '</div>';
    const body = sheet(isNew ? 'Check the receipt' : 'Receipt', html, { action: { label: 'Save', run: () => doSave() } });
    const el = $('.vn-rc', body) || body;
    // the photo, from storage once it has one
    if (!(ctx.job && ctx.job.preview) && rec.file && rec.file.path && !/pdf/.test(rec.file.type || '')) fileLink(rec.file.path).then(u => { const b = $('.vn-rc-photo', el); if (u && b) b.innerHTML = '<img src="' + esc(u) + '" alt="">'; });
    const chk = () => {
      const v = ($('input[name="vn-rc-tx"]:checked', el) || {}).value || '';
      const t = v ? txns().find(x => x.id === v) : null;
      const c = ($('.vn-rc-mcat', el) || {}).value || '';
      const box = $('.vn-rc-chk', el);
      const show = !!(t && !t.category && c);
      box.hidden = !show; if (show) $('span', box).textContent = 'File this bank line under ' + catLabel(c) + ' too';
      $$('.vn-rc-tx', el).forEach(l => l.classList.toggle('on', !!$('input:checked', l)));
    };
    el.addEventListener('change', chk);
    chk();
    el.addEventListener('click', ev => {
      const b = ev.target.closest('[data-rc], .vn-rc-ix'); if (!b) return;
      if (b.classList.contains('vn-rc-ix')) { b.closest('.vn-rc-it').remove(); return; }
      const a = b.dataset.rc;
      if (a === 'addline') { $('.vn-rc-items', el).insertAdjacentHTML('beforeend', itemRow({ category: ($('.vn-rc-mcat', el) || {}).value || '' })); }
      else if (a === 'find') { const f = $('.vn-rc-find', el); f.hidden = !f.hidden; if (!f.hidden) { $('.vn-rc-q', f).focus(); search(''); } }
      else if (a === 'file') openFile(rec, ctx);
      else if (a === 'del') {
        if (!confirm('Delete this receipt and its photo? The bank line stays as it is.')) return;
        remove(rec.id); closeSheet(); toast('Receipt deleted'); setTimeout(openList, 200);
      }
    });
    const search = (q) => {
      q = String(q || '').toLowerCase().trim();
      const tk = taken(rec.id), n = +q.replace(/[^0-9.]/g, '');
      const rows = lines().filter(t => t && t.amount < 0 && !tk[t.id] && (!q || String(t.desc || '').toLowerCase().indexOf(q) >= 0 || (n && Math.abs(Math.abs(t.amount) - n) < 1)))
        .sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 12);
      $('.vn-rc-res', el).innerHTML = rows.length ? rows.map(t => '<button type="button" class="vn-rc-r" data-id="' + esc(t.id) + '"><b>' + esc(day(t.date)) + ' · ' + esc(money(Math.abs(t.amount))) + '</b><small>' + esc(String(t.desc || '').slice(0, 70)) + '</small></button>').join('') : '<p class="vn-rc-sub">No bank line matches that.</p>';
    };
    el.addEventListener('input', ev => { if (ev.target.classList.contains('vn-rc-q')) search(ev.target.value); });
    el.addEventListener('click', ev => {
      const r = ev.target.closest('.vn-rc-r'); if (!r) return;
      const t = txns().find(x => x.id === r.dataset.id); if (!t) return;
      const box = $('.vn-rc-txs', el);
      const ex = $('input[value="' + CSS.escape(t.id) + '"]', box);
      if (ex) ex.checked = true; else { box.insertAdjacentHTML('afterbegin', txnRow(t, true, 0)); }
      $('.vn-rc-find', el).hidden = true; chk();
    });
    let saving = false;
    async function doSave(){
      if (saving) return; saving = true;
      try {
        const g = (f) => ($('[data-f="' + f + '"]', el) || {}).value || '';
        const num = (v) => { const n = +String(v).replace(/[^0-9.\-]/g, ''); return String(v).trim() && isFinite(n) ? Math.round(n * 100) / 100 : null; };
        const out = Object.assign({}, rec, {
          merchant: g('merchant').trim(), date: g('date'), total: num(g('total')),
          category: ($('.vn-rc-mcat', el) || {}).value || '',
          items: $$('.vn-rc-it', el).map(r => ({ name: $('.vn-rc-iname', r).value.trim(), amount: num($('.vn-rc-iamt', r).value), category: $('.vn-rc-icat', r).value })).filter(i => i.name || i.amount != null),
          txnId: ($('input[name="vn-rc-tx"]:checked', el) || {}).value || null,
        });
        if (out.total == null) { toast('Add the total first', 'warning'); return; }
        if (out.txnId !== rec.txnId) out.matchedAt = out.txnId ? now() : null;
        if (ctx.job) {
          const btn = $('.vn-sheet-wrap .vn-sheet-act .vn-pri'); if (btn) btn.textContent = 'Saving…';
          let ok = await ctx.job.up;
          if (!ok) { ctx.job.upErr = null; ctx.job.up = putFile(ctx.job.path, ctx.job.blob, ctx.job.type).then(() => true, (e) => { ctx.job.upErr = e; return false; }); ok = await ctx.job.up; }
          if (btn) btn.textContent = 'Save';
          if (!ok) { toast('The receipt photo didn’t upload, so nothing was saved. Check that you’re signed in and online, then Save again.', 'error'); return; }
        }
        const fileCat = !$('.vn-rc-chk', el).hidden && $('.vn-rc-filecat', el).checked;
        if (store(out, fileCat)) {
          closeSheet();
          if (ctx.job && ctx.job.preview) { try { URL.revokeObjectURL(ctx.job.preview); } catch(e){} }
          toast(out.txnId ? 'Receipt saved and matched' : 'Receipt saved. It waits for its bank line.', 'success');
        }
      } finally { saving = false; }
    }
  }
  async function openFile(rec, ctx){
    if (ctx && ctx.job && ctx.job.preview) { window.open(ctx.job.preview, '_blank'); return; }
    const u = rec.file && await fileLink(rec.file.path);
    if (u) window.open(u, '_blank'); else toast('The file couldn’t be opened here', 'warning');
  }

  /* ── the list ────────────────────────────────────────────────────────── */
  function openList(){
    const all = list().slice().sort((a, b) => String(b.date || b.createdAt).localeCompare(String(a.date || a.createdAt)));
    const wait = all.filter(r => !r.txnId), done = all.filter(r => r.txnId);
    const row = (r) => {
      const t = r.txnId ? txns().find(x => x.id === r.txnId) : null;
      const c = !r.txnId ? candidates(r, 1)[0] : null;
      return '<div class="vn-rc-row" data-id="' + esc(r.id) + '"><button type="button" class="vn-rc-rowm" data-open="' + esc(r.id) + '"><span class="vn-rc-th" data-path="' + esc((r.file && !/pdf/.test(r.file.type || '') && r.file.path) || '') + '">' + (r.file && /pdf/.test(r.file.type || '') ? 'PDF' : '') + '</span>'
        + '<span class="vn-rc-rowt"><b>' + esc(r.merchant || 'Receipt') + '</b><small>' + esc([day(r.date), money(r.total, r.currency), r.category ? catLabel(r.category) : '', (r.items || []).length ? (r.items.length + ' line' + (r.items.length === 1 ? '' : 's')) : ''].filter(Boolean).join(' · ')) + '</small>'
        + (t ? '<small class="vn-rc-ok">Matched: ' + esc(day(t.date)) + ' · ' + esc(String(t.desc || '').slice(0, 48)) + '</small>' : c ? '<small class="vn-rc-maybe">Likely: ' + esc(day(c.t.date)) + ' · ' + esc(money(Math.abs(c.t.amount))) + ' · ' + esc(String(c.t.desc || '').slice(0, 40)) + '</small>' : r.txnId ? '<small>Its bank line is no longer in the ledger</small>' : '') + '</span></button>'
        + (c ? '<button type="button" class="vn-rc-go" data-match="' + esc(r.id) + '" data-tx="' + esc(c.t.id) + '">Match</button>' : '') + '</div>';
    };
    const html = '<div class="vn-rcl"><button type="button" class="vn-pri vn-rc-add" data-rc="add">Add a receipt</button>'
      + (all.length ? '' : '<p class="vn-rc-sub">Take a photo of a receipt, or upload a photo or PDF. Enigma reads the lines and finds the bank line it belongs to.</p>')
      + (wait.length ? '<div class="vn-rc-h">Waiting for a bank line (' + wait.length + ')</div><div class="vn-rc-list">' + wait.map(row).join('') + '</div>' : '')
      + (done.length ? '<div class="vn-rc-h">Matched (' + done.length + ')</div><div class="vn-rc-list">' + done.slice(0, 60).map(row).join('') + '</div>' : '')
      + '</div>';
    const body = sheet('Receipts', html);
    $$('.vn-rc-th[data-path]', body).forEach(s => { const p = s.dataset.path; if (p) fileLink(p).then(u => { if (u) s.innerHTML = '<img src="' + esc(u) + '" alt="">'; }); });
    body.addEventListener('click', ev => {
      if (ev.target.closest('[data-rc="add"]')) { closeSheet(); capture(); return; }
      const m = ev.target.closest('[data-match]');
      if (m) {
        const r = list().find(x => x.id === m.dataset.match), t = txns().find(x => x.id === m.dataset.tx); if (!r || !t) return;
        store(Object.assign({}, r, { txnId: t.id, matchedAt: now() }), false);
        toast('Matched to ' + day(t.date) + ', ' + money(Math.abs(t.amount)));
        closeSheet(); setTimeout(openList, 120); return;
      }
      const o = ev.target.closest('[data-open]');
      if (o) { const r = list().find(x => x.id === o.dataset.open); if (r) { closeSheet(); setTimeout(() => review(JSON.parse(JSON.stringify(r)), {}), 120); } }
    });
  }

  window.vnReceipts = { capture, open: openList, matchable, count: () => list().length, waiting: () => list().filter(r => !r.txnId).length, _score: score, _candidates: candidates, _start: start };
})();
