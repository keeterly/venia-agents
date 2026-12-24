/* VENIA OS, Goods (Build 763): a second product module for businesses that
   don't make clothing (skincare, candles, ceramics, food...).

   Product stays exactly as it is for apparel. Goods is separate:
   - its own records, under its own STATE keys, owned by the 'goods' module in
     MODULES (so they get their own venia_module_data row and the wipe guard
     covers them): goodsItems [{id, code, name, ...}], goodsBatches [{id,
     code, itemId, ...}] and goodsPrefs {codePrefix, categories, lastNo,
     lastBatch}. None of them exists until someone adds a Goods product.
   - it never reads or writes another module's keys. Sourcing's suppliers are
     read (names only, for a pick list) through VeniaOS.get('product.vendors').
   - every write is a person's tap, and goes through the app's own save().
   - OFF unless switched on: Settings > Modules writes moduleSwitches.goods
     (a Settings key) through goodsSetOn, on a tap. While off, this file adds
     nothing to any screen: the Goods screen is not even built.

   Works in the classic app (a cp-screen like Sourcing) and in the new design
   (modules/next/goods.js registers it with the frame and goods.css there
   restyles it to the mockup).

   Phase 2 (Build 768): Sales' catalogue, line sheets and quotes, Sourcing's
   "To buy" and Money's P&L read Goods through goodsLink, goodsLineSheetHtml,
   goodsToBuyHtml and goodsMoneyHtml below; each returns nothing while Goods
   is off. Their only writes are taps on Goods' own records (lsOff on a
   product, received on a batch). */
(function(){
  'use strict';
  if (window.goodsOpen) return;
  const H = document.documentElement;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const trim = v => String(v == null ? '' : v).trim();
  const S = () => { try { return (typeof STATE !== 'undefined' && STATE) || window.STATE || {}; } catch(e){ return window.STATE || {}; } };
  const items = () => { const a = S().goodsItems; return Array.isArray(a) ? a.filter(x => x && x.id) : []; };
  const batches = () => { const a = S().goodsBatches; return Array.isArray(a) ? a.filter(x => x && x.id) : []; };
  const prefs = () => { const p = S().goodsPrefs; return (p && typeof p === 'object' && !Array.isArray(p)) ? p : {}; };
  const toast = (m, t) => { try { if (typeof window.showToast === 'function') window.showToast(m, t || 'info'); } catch(e){} };
  const isVn = () => H.classList.contains('vn-on') && !!window.VN;
  const isPhone = () => !!(window.matchMedia && window.matchMedia('(max-width:900px)').matches);
  const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const who = () => { try { return typeof window.veniaWho === 'function' ? window.veniaWho() : ''; } catch(e){ return ''; } };

  /* ── on or off ──────────────────────────────────────────────────────────── */
  function on(){
    try { if (window.VeniaOS && typeof window.VeniaOS.enabled === 'function') return !!window.VeniaOS.enabled('goods'); } catch(e){}
    try { return typeof window.veniaModuleEntitled === 'function' && !!window.veniaModuleEntitled('goods'); } catch(e){ return false; }
  }
  // Only someone who can write the Settings row can keep a switch (founders).
  function canSwitch(){ try { return typeof window.moduleWritable !== 'function' || !!window.moduleWritable('settings'); } catch(e){ return true; } }
  function apply(){
    const o = on();
    if (H.classList.contains('goods-on') !== o) {
      H.classList.toggle('goods-on', o);
      try { if (window.VN && window.VN.schedule) window.VN.schedule(); } catch(e){}
    }
    return o;
  }
  // The Settings > Modules button (classic table and new-design card).
  window.goodsSwitchHtml = function(isOn){
    // Build 1088: no button where the plan says Goods is off.
    try { if (!isOn && window.goodsPlanOff && window.goodsPlanOff()) return ''; } catch(e){}
    return ' <button type="button" class="gd-switch' + (isOn ? ' on' : '') + '" onclick="goodsSetOn(' + (isOn ? 'false' : 'true') + ')"'
      + ' aria-pressed="' + (isOn ? 'true' : 'false') + '">' + (isOn ? 'Turn off' : 'Turn on') + '</button>';
  };
  // Build 1088: true only when the plan row itself says Goods is off.
  window.goodsPlanOff = function(){ try { const e = window.VENIA_ENTITLED; return !!(e && e.goods === false); } catch(e){ return false; } };
  // THE SWITCH. Only ever called from a tap on that button.
  window.goodsSetOn = function(want){
    want = !!want;
    if (!canSwitch()) { toast('Only the people who run this workspace can switch modules on or off.', 'warning'); return; }
    // Build 1088: where the plan says Goods is off, the switch can't turn it
    // on (veniaModuleEntitled reads the plan first), so say so and write nothing.
    if (want && window.goodsPlanOff()) { toast('Goods isn’t part of this workspace’s plan yet.', 'warning'); return; }
    const st = S();
    const prev = (st.moduleSwitches && typeof st.moduleSwitches === 'object' && !Array.isArray(st.moduleSwitches)) ? st.moduleSwitches : {};
    const mark = { on: want, at: new Date().toISOString(), by: who() };
    st.moduleSwitches = Object.assign({}, prev, { goods: mark });
    // Build 1097: the same answer where every member can read it (the Today
    // row), because the Settings row is sent only to those who hold Settings.
    const prevShared = (st.moduleSwitchesShared && typeof st.moduleSwitchesShared === 'object' && !Array.isArray(st.moduleSwitchesShared)) ? st.moduleSwitchesShared : {};
    st.moduleSwitchesShared = Object.assign({}, prevShared, { goods: Object.assign({}, mark) });
    try { window.save(); } catch(e){ console.warn('[goods] save', e); }
    apply();
    if (!want) { const sc = $('#cp-screen-gd'); if (sc && sc.classList.contains('active')) { try { window.cpGoto('cp'); } catch(e){} } }
    try { const sec = document.getElementById('set-modules'); if (sec && sec.style.display !== 'none' && window.veniaModulesRender) window.veniaModulesRender(); } catch(e){}
    try { if (typeof window.homeRender === 'function') window.homeRender(); } catch(e){}
    try { if (typeof window.buildTodayFocus === 'function') window.buildTodayFocus(); } catch(e){}
    try { if (window.VN && window.VN.schedule) window.VN.schedule(); } catch(e){}
    toast(want ? 'Goods is on. It is in your menu now.' : 'Goods is off. Nothing in it was deleted.', 'success');
  };

  /* ── numbers, units, money ───────────────────────────────────────────── */
  const UNITS = ['g', 'kg', 'ml', 'L', 'units'];
  const FAM = { g: ['m', 1], kg: ['m', 1000], ml: ['v', 1], L: ['v', 1000], units: ['c', 1] };
  const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; };
  function conv(amount, from, to){
    const a = FAM[from] || FAM.units, b = FAM[to] || a;
    if (a[0] !== b[0]) return null;
    return amount * a[1] / b[1];
  }
  const round = (n, d) => { const f = Math.pow(10, d == null ? 2 : d); return Math.round(n * f) / f; };
  function money(v){
    v = +v || 0;
    try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(v); } catch(e){ return '$' + v.toFixed(2); }
  }
  function amt(n, u){
    n = +n || 0;
    if (u === 'g' && n >= 1000) { n /= 1000; u = 'kg'; }
    if (u === 'ml' && n >= 1000) { n /= 1000; u = 'L'; }
    const s = (Math.round(n * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
    return s + ' ' + (u === 'units' ? (n === 1 ? 'unit' : 'units') : u);
  }
  function fmtDate(iso){
    if (!iso) return '';
    const d = new Date(String(iso).slice(0, 10) + 'T00:00:00');
    if (isNaN(d)) return '';
    const y = d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {};
    return d.toLocaleDateString('en-US', Object.assign({ month: 'short', day: 'numeric' }, y));
  }
  function daysTo(iso){
    const d = new Date(String(iso).slice(0, 10) + 'T00:00:00'); if (isNaN(d)) return null;
    const t = new Date(); t.setHours(0, 0, 0, 0);
    return Math.round((d - t) / 864e5);
  }

  /* ── one product: cost and readiness ──────────────────────────────────── */
  const mats = it => (Array.isArray(it.mats) ? it.mats : []).filter(Boolean);
  const variants = it => (Array.isArray(it.variants) ? it.variants : []).map(trim).filter(Boolean);
  // The amount of one material in one unit of a variant (falls back to the
  // amount for every variant).
  function amountFor(m, v){
    if (v && m.amounts && m.amounts[v] != null && m.amounts[v] !== '') return num(m.amounts[v]);
    return num(m.amount);
  }
  function lineCost(m, v){
    const price = num(m.price); if (!price) return null;
    const a = conv(amountFor(m, v), m.unit || 'units', m.priceUnit || m.unit || 'units');
    return a == null ? null : a * price;
  }
  function costOf(it, v){
    let materials = 0, missing = 0;
    mats(it).forEach(m => { const c = lineCost(m, v); if (c == null) missing++; else materials += c; });
    const making = num(it.making);
    return { materials: round(materials, 4), making, unit: round(materials + making, 4), missing };
  }
  const margin = (price, cost) => price > 0 ? Math.round((price - cost) / price * 100) : null;
  const LABEL_PARTS = { ingredients: 'ingredients', origin: 'origin', warnings: 'warnings' };
  function steps(it){
    const v = variants(it)[0] || '';
    const c = costOf(it, v), ms = mats(it);
    const ing = ms.filter(m => m.kind !== 'pack').length, pack = ms.length - ing;
    const ws = num(it.wholesale), shop = num(it.shop);
    const price = ws || shop, mg = margin(price, c.unit);
    const lab = it.label || {};
    const miss = Object.keys(LABEL_PARTS).filter(k => !trim(lab[k]));
    const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
    return [
      { k: 'photo', t: 'Photo or sketch', done: !!trim(it.photo), sub: trim(it.photo) ? 'Added' : 'Add a photo or a quick sketch' },
      { k: 'desc', t: 'Description', done: !!trim(it.desc), sub: trim(it.desc) || 'One line on what it is' },
      { k: 'mats', t: 'Materials list', done: ms.length > 0,
        sub: ms.length ? ing + (ing === 1 ? ' ingredient' : ' ingredients') + (pack ? ', ' + pack + ' packaging' : '') : 'What goes in it, and its packaging' },
      { k: 'cost', t: 'Cost', done: c.unit > 0 && price > 0,
        sub: c.unit > 0 ? money(c.unit) + ' each' + (mg != null ? ' · ' + mg + '% margin' : ' · add a price') : 'Prices for the materials, and a selling price' },
      { k: 'maker', t: 'Maker or supplier', done: !!trim(it.maker), sub: trim(it.maker) || 'Who makes it' },
      { k: 'label', t: 'Label details', done: !miss.length,
        sub: !miss.length ? 'Ingredients, origin and warnings' : miss.length === 3 ? 'Ingredients, origin and warnings' : 'Needs ' + list(miss.map(k => LABEL_PARTS[k])) }
    ];
  }
  function readyN(it){ return steps(it).filter(s => s.done).length; }
  function status(it){
    const n = readyN(it);
    return n === 6 ? { t: 'Ready', c: 'ready' } : n <= 1 ? { t: 'New', c: 'new' } : { t: n + ' of 6', c: 'part' };
  }
  const meta = it => [it.code, it.category, variants(it).join(', ')].filter(Boolean).join(' · ');
  const byId = id => items().find(x => x.id === id) || null;

  /* ── codes: PREFIX-NNN, next free number, never renumbered ─────────────── */
  function initials(name){
    const w = String(name || '').replace(/[^A-Za-z0-9 ]+/g, ' ').trim().split(/\s+/).filter(Boolean);
    if (!w.length) return 'GD';
    if (w.length === 1) return w[0].slice(0, 2).toUpperCase();
    return w.slice(0, 3).map(x => x[0]).join('').toUpperCase();
  }
  function brandName(){ try { const n = typeof window.veniaBrandName === 'function' ? window.veniaBrandName() : ''; return n === 'Your brand' ? '' : n; } catch(e){ return ''; } }
  function prefix(){ return trim(prefs().codePrefix) || initials(brandName()); }
  function nextNo(pfx){
    let n = num((prefs().lastNo || {})[pfx]);
    const re = new RegExp('^' + pfx.replace(/[^A-Za-z0-9]/g, '') + '-(\\d+)$');
    items().forEach(it => { const m = re.exec(String(it.code || '')); if (m) n = Math.max(n, +m[1]); });
    return n + 1;
  }
  const pad = n => String(n).padStart(3, '0');
  function nextBatchNo(){
    let n = num(prefs().lastBatch);
    batches().forEach(b => { const m = /^B-(\d+)$/.exec(String(b.code || '')); if (m) n = Math.max(n, +m[1]); });
    return n + 1;
  }
  function categories(){
    const out = [];
    (Array.isArray(prefs().categories) ? prefs().categories : []).forEach(c => { c = trim(c); if (c && out.indexOf(c) < 0) out.push(c); });
    items().forEach(it => { const c = trim(it.category); if (c && out.indexOf(c) < 0) out.push(c); });
    return out;
  }
  function suppliers(){
    const out = [];
    const add = n => { n = trim(n); if (n && out.indexOf(n) < 0) out.push(n); };
    try { (window.VeniaOS ? window.VeniaOS.get('product.vendors') || [] : []).forEach(v => v && add(v.name)); } catch(e){}
    items().forEach(it => { add(it.maker); mats(it).forEach(m => add(m.supplier)); });
    return out;
  }

  /* ── writes: every one is a tap, and goes through save() ──────────────── */
  function store(){ const st = S(); if (!Array.isArray(st.goodsItems)) st.goodsItems = []; return st.goodsItems; }
  function storeB(){ const st = S(); if (!Array.isArray(st.goodsBatches)) st.goodsBatches = []; return st.goodsBatches; }
  function setPrefs(patch){ const st = S(); st.goodsPrefs = Object.assign({}, prefs(), patch); }
  // Build 1097: Goods can be given to a teammate to look at only. Their save
  // never sends the Goods row, so a change would live on their device alone
  // and vanish; every way in to a change stops here and says so instead.
  function canWriteGoods(){ try { return typeof window.moduleWritable !== 'function' || !!window.moduleWritable('goods'); } catch(e){ return true; } }
  function locked(){
    if (canWriteGoods()) return false;
    toast('You can look at Goods but not change it. An owner can change that in Settings, under Team and access.', 'warning');
    return true;
  }
  function commit(){
    try { window.save(); } catch(e){ console.warn('[goods] save', e); }
    render();
    try { if (window.VN && window.VN.schedule) window.VN.schedule(); } catch(e){}
  }
  function touch(it){ it.updatedAt = new Date().toISOString(); }

  /* ── the screen ───────────────────────────────────────────────────────── */
  const ui = { tab: 'products', cat: 'all', item: null, itab: 'overview', v: '' };
  function ensure(){
    let sc = document.getElementById('cp-screen-gd');
    if (sc) return sc;
    sc = document.createElement('section');
    sc.className = 'cp-screen gd-screen'; sc.id = 'cp-screen-gd';
    sc.innerHTML = '<div class="ag-shell">'
      + '<aside class="ag-nav"><div class="ag-nav-head">'
      + '<button class="rail-toggle" onclick="railToggle()" title="Hide the navigation" aria-label="Hide navigation">‹</button>'
      + '<div class="ag-nav-eyebrow">Make</div><div class="ag-nav-name">Goods</div></div>'
      + '<div class="ag-nav-list"><div class="ag-nav-grp">'
      + '<div class="ag-nav-item active" data-tab="products" onclick="goodsNav(\'products\',this)">Products</div>'
      + '<div class="ag-nav-item" data-tab="batches" onclick="goodsNav(\'batches\',this)">Batches</div>'
      + '<div class="ag-nav-item" data-tab="settings" onclick="goodsNav(\'settings\',this)">Goods settings</div>'
      + '</div></div>'
      + '<div class="ag-nav-foot"><div class="ag-nav-back" onclick="cpGoto(\'cp\')">← Today</div></div></aside>'
      + '<main class="ag-work"><div class="ag-topbar" data-mx="Goods"><button class="ag-mob-menu" onclick="openDrawer()" aria-label="Open menu">☰</button>'
      + '<div class="ag-page-title">Goods</div>'
      + '<div class="ag-actions"><button class="ag-btn ag-btn-primary ag-btn-sm gd-add" onclick="goodsNewProduct()">+ Product</button></div></div>'
      + '<div class="ag-content gd-content" id="gd-content"></div></main></div>';
    const after = document.getElementById('cp-screen-src') || $$('.cp-screen').pop();
    if (after && after.parentNode) after.insertAdjacentElement('afterend', sc); else document.body.appendChild(sc);
    $('#gd-content', sc).addEventListener('click', onClick);
    $('#gd-content', sc).addEventListener('change', onChange);
    try { if (typeof window.veniaPhonePlace === 'function') window.veniaPhonePlace(); } catch(e){}
    return sc;
  }
  window.goodsEnsure = function(){ if (!on()) return null; return ensure(); };
  window.goodsOpen = function(tab){
    if (!on()) { try { window.cpGoto('gd'); } catch(e){} return; }   // cpGoto says it is off
    ensure();
    if (tab) ui.tab = tab;
    try { window.cpGoto('gd'); } catch(e){}
    render();
  };
  window.goodsNav = function(tab, el){
    ui.tab = tab === 'batches' || tab === 'settings' ? tab : 'products';
    if (ui.tab !== 'products') ui.item = null;
    render();
    const w = $('#cp-screen-gd .ag-work'); if (w) w.scrollTop = 0;
  };
  window.goodsOpenItem = function(id, tab){
    if (!on()) return;
    ensure();
    ui.tab = 'products'; ui.item = id; ui.itab = tab || 'overview';
    const sc = $('#cp-screen-gd');
    if (!sc || !sc.classList.contains('active')) { try { window.cpGoto('gd'); } catch(e){} }
    render();
    const w = $('#cp-screen-gd .ag-work'); if (w && isPhone()) w.scrollTop = 0;
  };
  window.goodsOpenBatch = function(id){
    if (!on()) return;
    ensure();
    ui.tab = 'batches'; ui.item = null;
    try { window.cpGoto('gd'); } catch(e){}
    render();
    setTimeout(() => batchSheet(id), 120);
  };

  function chips(list, cur, attr){
    return '<div class="gd-chips" role="tablist">' + list.map(c => '<button type="button" class="gd-chip' + (c.id === cur ? ' on' : '') + (c.ghost ? ' ghost' : '')
      + '" ' + attr + '="' + esc(c.id) + '">' + esc(c.label) + (c.n != null ? ' <span>' + c.n + '</span>' : '') + '</button>').join('') + '</div>';
  }
  function thumb(it, big){
    const p = trim(it.photo);
    if (p && /^(https?:|data:image\/|\/)/.test(p)) return '<span class="gd-thumb' + (big ? ' lg' : '') + '"><img src="' + esc(p) + '" alt=""></span>';
    const ic = typeof window.veniaModIcon === 'function' ? window.veniaModIcon('goods') : '';
    return '<span class="gd-thumb' + (big ? ' lg' : '') + ' gd-tone' + (Math.abs(hash(it.id)) % 5) + '" aria-hidden="true">' + ic + '</span>';
  }
  function hash(s){ let h = 0; s = String(s || ''); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }

  function productsHtml(){
    const all = items();
    if (!all.length) {
      return '<div class="gd-empty"><div class="gd-empty-ic">' + (typeof window.veniaModIcon === 'function' ? window.veniaModIcon('goods') : '') + '</div>'
        + '<h2 class="gd-h">No products yet</h2><p class="gd-p">Add anything you make or sell, from a balm to a candle. Each product gets its own code, '
        + 'and a six-step check tells you when it is ready to sell.</p>'
        + '<button type="button" class="gd-pri" data-new="1">+ Add your first product</button></div>';
    }
    const cats = categories();
    const notReady = all.filter(it => readyN(it) < 6);
    const list = all.filter(it => ui.cat === 'all' ? true : ui.cat === '__nr' ? readyN(it) < 6 : trim(it.category) === ui.cat);
    const chipList = [{ id: 'all', label: 'All', n: all.length }]
      .concat(cats.map(c => ({ id: c, label: c, n: all.filter(it => trim(it.category) === c).length })).filter(c => c.n))
      .concat(notReady.length ? [{ id: '__nr', label: 'Not ready', n: notReady.length, ghost: true }] : []);
    const ready = all.length - notReady.length;
    let h = '<p class="gd-sum">' + all.length + (all.length === 1 ? ' product' : ' products') + ' · ' + ready + ' ready to sell</p>';
    h += chips(chipList, ui.cat, 'data-cat');
    if (notReady.length && ui.cat !== '__nr') h += '<button type="button" class="gd-notice" data-cat="__nr"><span class="gd-dot" aria-hidden="true"></span><span>'
      + notReady.length + (notReady.length === 1 ? ' product isn’t' : ' products aren’t') + ' ready to sell yet</span><b>Show</b></button>';
    h += '<div class="gd-list">' + list.map(it => {
      const st = status(it), c = costOf(it, variants(it)[0] || '');
      return '<button type="button" class="gd-row gd-prow' + (ui.item === it.id ? ' sel' : '') + '" data-item="' + esc(it.id) + '">' + thumb(it)
        + '<span class="gd-rb"><span class="gd-rt">' + esc(it.name || 'Untitled') + '</span><span class="gd-rm">' + esc(meta(it)) + '</span></span>'
        + '<span class="gd-cost">' + (c.unit > 0 ? money(c.unit) + '<small>unit cost</small>' : '<small>No cost yet</small>') + '</span>'
        + '<span class="gd-pill ' + st.c + '">' + esc(st.t) + '</span></button>';
    }).join('') + (list.length ? '' : '<p class="gd-p gd-pad">Nothing in this group.</p>') + '</div>';
    const open = batches().filter(b => b.status !== 'done');
    if (open.length) h += '<div class="gd-sec">Batches <span>' + open.length + ' open</span></div><div class="gd-list">' + open.slice(0, 5).map(batchRow).join('') + '</div>';
    return h;
  }
  function batchRow(b){
    const it = byId(b.itemId);
    const st = { planned: 'Planned', making: 'Making', done: 'Done' }[b.status] || 'Planned';
    const d = daysTo(b.readyBy), late = b.status !== 'done' && d != null && d < 0;
    return '<button type="button" class="gd-row gd-brow" data-batch="' + esc(b.id) + '">'
      + '<span class="gd-rb"><span class="gd-rt">' + esc(b.code) + ' · ' + esc(it ? it.name : 'Deleted product') + (b.variant ? ', ' + esc(b.variant) : '') + '</span>'
      + '<span class="gd-rm">' + esc([num(b.qty) + ' to make', trim(b.maker), st].filter(Boolean).join(' · ')) + '</span></span>'
      + (b.readyBy ? '<span class="gd-when' + (late ? ' late' : '') + '">' + esc(fmtDate(b.readyBy)) + '<small>' + (late ? 'late' : 'ready by') + '</small></span>' : '')
      + '<span class="gd-chev" aria-hidden="true">›</span></button>';
  }
  function batchesHtml(){
    const all = batches().slice().sort((a, b) => String(a.readyBy || '9').localeCompare(String(b.readyBy || '9')));
    const open = all.filter(b => b.status !== 'done'), done = all.filter(b => b.status === 'done');
    if (!all.length) return '<div class="gd-empty"><h2 class="gd-h">No batches yet</h2><p class="gd-p">Open a product and tap Make a batch: say how many, who makes it and when, and the materials add up for you.</p>'
      + (items().length ? '' : '<button type="button" class="gd-pri" data-new="1">+ Add your first product</button>') + '</div>';
    let h = '<p class="gd-sum">' + open.length + ' open · ' + done.length + ' done</p>';
    if (open.length) h += '<div class="gd-sec">Open</div><div class="gd-list">' + open.map(batchRow).join('') + '</div>';
    if (done.length) h += '<div class="gd-sec">Done</div><div class="gd-list">' + done.slice().reverse().map(batchRow).join('') + '</div>';
    return h;
  }
  function settingsHtml(){
    const p = prefix(), cats = categories();
    return '<div class="gd-form gd-settings">'
      + '<div class="gd-sec">Product codes</div>'
      + '<label class="gd-f"><span class="gd-l">Code prefix</span><input class="gd-in" id="gd-set-prefix" maxlength="5" value="' + esc(p) + '" autocomplete="off"></label>'
      + '<p class="gd-hint">The next product gets ' + esc(p) + '-' + pad(nextNo(p)) + '. Codes already given never change.</p>'
      + '<div class="gd-sec">Categories</div>'
      + '<div class="gd-chips gd-catedit">' + cats.map(c => '<span class="gd-chip on">' + esc(c) + ' <button type="button" class="gd-chip-x" data-rmcat="' + esc(c) + '" aria-label="Remove ' + esc(c) + '">×</button></span>').join('')
      + (cats.length ? '' : '<span class="gd-hint">None yet. Add your own, like Balms or Candles.</span>') + '</div>'
      + '<div class="gd-addrow"><input class="gd-in" id="gd-set-cat" placeholder="New category" maxlength="40" autocomplete="off"><button type="button" class="gd-btn" data-addcat="1">Add</button></div>'
      + '<p class="gd-hint">Removing a category here leaves the products in it as they are.</p>'
      + '<div class="gd-acts"><button type="button" class="gd-pri" data-saveset="1">Save</button></div></div>';
  }

  /* ── one product's page ───────────────────────────────────────────────── */
  function itemHtml(it){
    const vs = variants(it);
    if (vs.length && vs.indexOf(ui.v) < 0) ui.v = vs[0];
    if (!vs.length) ui.v = '';
    const tabs = [['overview', 'Overview'], ['materials', 'Materials'], ['label', 'Label'], ['batches', 'Batches']];
    let h = '<div class="gd-item" data-id="' + esc(it.id) + '">'
      + '<div class="gd-ihead">' + thumb(it, true) + '<div class="gd-ihb"><h2 class="gd-ih">' + esc(it.name || 'Untitled') + '</h2><div class="gd-rm">' + esc(meta(it)) + '</div></div>'
      + '<button type="button" class="gd-x" data-close="1" aria-label="Close">×</button></div>'
      + '<div class="gd-tabs" role="tablist">' + tabs.map(t => '<button type="button" role="tab" class="' + (ui.itab === t[0] ? 'on' : '') + '" aria-selected="' + (ui.itab === t[0]) + '" data-itab="' + t[0] + '">' + t[1] + '</button>').join('') + '</div>';
    if (ui.itab === 'materials') h += materialsHtml(it);
    else if (ui.itab === 'label') h += labelHtml(it);
    else if (ui.itab === 'batches') h += itemBatchesHtml(it);
    else h += overviewHtml(it);
    return h + '</div>';
  }
  function overviewHtml(it){
    const ss = steps(it), n = ss.filter(s => s.done).length, next = ss.find(s => !s.done);
    const left = 6 - n;
    let h = '<div class="gd-ready"><div class="gd-ready-h">' + n + ' of 6 ready to sell</div>'
      + '<div class="gd-ready-s">' + (left === 0 ? 'Ready to sell. Every step is done.' : left === 1 ? 'One step left before it is ready to sell' : left + ' steps left before it is ready to sell') + '</div>'
      + '<div class="gd-bar" role="progressbar" aria-valuemin="0" aria-valuemax="6" aria-valuenow="' + n + '"><span style="width:' + Math.round(n / 6 * 100) + '%"></span></div>'
      + '<div class="gd-ready-acts">' + (next ? '<button type="button" class="gd-pri" data-step="' + next.k + '">Next: ' + esc(next.t) + '</button>' : '')
      + '<button type="button" class="gd-btn" data-mkbatch="1">Make a batch</button>'
      + '<button type="button" class="gd-dots" data-details="1" aria-label="Product details">…</button></div></div>';
    h += '<div class="gd-list">' + ss.map(s => '<button type="button" class="gd-row gd-step' + (s.done ? ' done' : '') + '" data-step="' + s.k + '">'
      + '<span class="gd-rb"><span class="gd-rt">' + esc(s.t) + '</span><span class="gd-rm' + (s.done ? '' : ' todo') + '">' + esc(s.sub) + '</span></span>'
      + (s.done ? '<span class="gd-ok" aria-label="Done">✓</span>' : '<span class="gd-todo">To do</span>')
      + '<span class="gd-chev" aria-hidden="true">›</span></button>').join('') + '</div>';
    const c = costOf(it, ui.v), ws = num(it.wholesale);
    if (c.unit > 0) {
      h += '<div class="gd-sec">Cost of one' + (ui.v ? ' ' + esc(ui.v) : '') + '</div><div class="gd-strip">'
        + cell('Materials', money(c.materials)) + '<span class="gd-op">+</span>' + cell('Making', money(c.making)) + '<span class="gd-op">=</span>'
        + cell('Unit cost', money(c.unit), 1) + (ws ? cell('Wholesale', money(ws)) + cell('Margin', margin(ws, c.unit) + '%') : '') + '</div>';
    }
    return h + '<p class="gd-note">Done steps can be opened and changed any time. The product stays in Goods whatever its count.</p>';
  }
  const cell = (l, v, big) => '<span class="gd-cell' + (big ? ' big' : '') + '"><small>' + esc(l) + '</small><b>' + esc(v) + '</b></span>';
  function materialsHtml(it){
    const vs = variants(it), v = ui.v, ms = mats(it);
    let h = '';
    if (vs.length) h += '<div class="gd-vrow">' + chips(vs.map(x => ({ id: x, label: x })), v, 'data-v') + '<span class="gd-hint">Amounts for one' + (vs.length > 1 ? ' ' + esc(v) : '') + '</span></div>';
    else h += '<p class="gd-hint">Amounts for one unit.</p>';
    const grp = (kind, title, add) => {
      const rows = ms.filter(m => (m.kind === 'pack') === (kind === 'pack'));
      return '<div class="gd-sec">' + title + ' <span>' + rows.length + '</span></div><div class="gd-list">'
        + rows.map(m => {
          const lc = lineCost(m, v), pu = m.priceUnit || m.unit || 'units';
          const sub = [trim(m.supplier), num(m.price) ? money(num(m.price)) + ' a ' + (pu === 'units' ? 'unit' : pu) : 'No price yet'].filter(Boolean).join(' · ');
          return '<button type="button" class="gd-row gd-mrow" data-mat="' + esc(m.id) + '"><span class="gd-rb"><span class="gd-rt">' + esc(m.name || 'Untitled') + '</span><span class="gd-rm">' + esc(sub) + '</span></span>'
            + '<span class="gd-amt"><b>' + esc(amt(amountFor(m, v), m.unit || 'units')) + '</b><small>' + (lc == null ? (num(m.price) ? 'unit doesn’t match' : '') : money(lc)) + '</small></span></button>';
        }).join('')
        + '<button type="button" class="gd-row gd-addln" data-addmat="' + kind + '"><span class="gd-plus" aria-hidden="true">+</span><span class="gd-rt">' + add + '</span></button></div>';
    };
    h += grp('ing', 'What goes in', 'Add an ingredient or material');
    h += grp('pack', 'Packaging', 'Add packaging');
    const c = costOf(it, v), shop = num(it.shop), ws = num(it.wholesale);
    h += '<div class="gd-sec">Cost of one' + (v ? ' ' + esc(v) : '') + '</div><div class="gd-strip">'
      + cell('Materials', money(c.materials)) + '<span class="gd-op">+</span>' + cell('Making', money(c.making)) + '<span class="gd-op">=</span>' + cell('Unit cost', money(c.unit), 1) + '</div>';
    if (c.missing) h += '<p class="gd-hint gd-warn">' + c.missing + (c.missing === 1 ? ' material has' : ' materials have') + ' no price yet (or a price in a different kind of unit), so the cost is not complete.</p>';
    const mg = p => p ? 'Margin ' + margin(p, c.unit) + '%' : 'Not set';
    h += '<div class="gd-list gd-mt">'
      + priceRow('making', 'Making', trim(it.makingNote) || 'Filling, labour and anything else per unit', it.making)
      + priceRow('shop', 'Shop price', shop ? mg(shop) : 'What a customer pays', it.shop)
      + priceRow('wholesale', 'Wholesale price', ws ? mg(ws) : 'What a shop pays you', it.wholesale) + '</div>';
    return h + '<p class="gd-note">Units: g, kg, ml, L or units. A price can be for a different amount, like $8 a L for an amount in ml.</p>';
  }
  function priceRow(k, t, sub, v){
    return '<button type="button" class="gd-row" data-price="' + k + '"><span class="gd-rb"><span class="gd-rt">' + t + '</span><span class="gd-rm">' + esc(sub) + '</span></span>'
      + '<span class="gd-amt"><b>' + (num(v) ? money(num(v)) : '—') + '</b></span><span class="gd-chev" aria-hidden="true">›</span></button>';
  }
  function labelHtml(it){
    const l = it.label || {};
    const ta = (k, t, ph, hint) => '<label class="gd-f"><span class="gd-l">' + t + '</span><textarea class="gd-in" rows="3" data-lab="' + k + '" placeholder="' + esc(ph) + '">' + esc(l[k] || '') + '</textarea>'
      + (hint ? '<span class="gd-hint">' + hint + '</span>' : '') + '</label>';
    return '<div class="gd-form gd-label">'
      + ta('ingredients', 'Ingredients or materials', 'Helianthus annuus seed oil, butyrospermum parkii butter, avena sativa kernel flour…', 'In the order the label lists them. <button type="button" class="gd-link" data-fillings="1">Fill from the materials list</button>')
      + ta('origin', 'Made in', 'Made in Portland, Oregon')
      + ta('warnings', 'Warnings and care', 'For external use only. Keep away from eyes. Store below 25°C.', 'Write “None” if there are none.')
      + '<div class="gd-acts"><button type="button" class="gd-pri" data-savelabel="1">Save label</button></div></div>';
  }
  function itemBatchesHtml(it){
    const bs = batches().filter(b => b.itemId === it.id);
    return '<div class="gd-acts gd-acts-top"><button type="button" class="gd-pri" data-mkbatch="1">Make a batch</button></div>'
      + (bs.length ? '<div class="gd-list">' + bs.slice().reverse().map(batchRow).join('') + '</div>'
        : '<p class="gd-p">No batches yet. A batch says how many to make, who makes it and when, and adds up the materials for you.</p>');
  }

  let lastSig = '';
  function render(){
    const sc = document.getElementById('cp-screen-gd'); if (!sc) return;
    const ct = $('#gd-content', sc); if (!ct) return;
    apply();
    if (ui.item && !byId(ui.item)) ui.item = null;
    $$('.ag-nav-item', sc).forEach(n => { const a = n.dataset.tab === ui.tab; if (n.classList.contains('active') !== a) n.classList.toggle('active', a); });
    const tt = $('.ag-page-title', sc);
    const title = ui.tab === 'batches' ? 'Batches' : ui.tab === 'settings' ? 'Goods settings' : 'Goods';
    if (tt && tt.textContent !== title) tt.textContent = title;
    const it = ui.tab === 'products' && ui.item ? byId(ui.item) : null;
    sc.classList.toggle('gd-item-open', !!it);
    let body;
    if (ui.tab === 'batches') body = batchesHtml();
    else if (ui.tab === 'settings') body = settingsHtml();
    else body = '<div class="gd-split' + (it ? ' has-item' : '') + '"><div class="gd-col gd-col-list">' + productsHtml() + '</div>'
      + (it ? '<div class="gd-col gd-col-item">' + itemHtml(it) + '</div>' : '') + '</div>';
    if (ct.__html !== body) { ct.innerHTML = body; ct.__html = body; }
    lastSig = sig();
  }
  window.goodsRender = render;
  const sig = () => { try { return JSON.stringify([S().goodsItems, S().goodsBatches, S().goodsPrefs]).length + ':' + hash(JSON.stringify([S().goodsItems, S().goodsBatches, S().goodsPrefs])); } catch(e){ return ''; } };

  /* ── taps ─────────────────────────────────────────────────────────────── */
  function onClick(ev){
    const b = ev.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.new) { window.goodsNewProduct(); return; }
    if (d.cat) { ui.cat = d.cat; render(); return; }
    if (d.item) { ui.item = d.item; ui.itab = 'overview'; render(); const w = $('#cp-screen-gd .ag-work'); if (w && isPhone()) w.scrollTop = 0; return; }
    if (d.close) { ui.item = null; render(); return; }
    if (d.itab) { ui.itab = d.itab; render(); return; }
    if (d.v) { ui.v = d.v; render(); return; }
    if (d.batch) { batchSheet(d.batch); return; }
    if ((d.addcat || d.rmcat || d.saveset || d.savelabel) && locked()) return;
    if (d.addcat) { const inp = $('#gd-set-cat'); const c = trim(inp && inp.value); if (!c) return; const cats = categories(); if (cats.indexOf(c) < 0) cats.push(c); setPrefs({ categories: cats }); commit(); return; }
    if (d.rmcat) { setPrefs({ categories: categories().filter(c => c !== d.rmcat) }); commit(); return; }
    if (d.saveset) {
      const p = trim(($('#gd-set-prefix') || {}).value).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
      if (!p) { toast('A code prefix needs at least one letter or number.', 'warning'); return; }
      setPrefs({ codePrefix: p }); commit(); toast('Saved. The next product gets ' + p + '-' + pad(nextNo(p)) + '.', 'success'); return;
    }
    const it = ui.item ? byId(ui.item) : null;
    if (!it) return;
    if (d.step) { runStep(it, d.step); return; }
    if (d.mkbatch) { batchSheet(null, it.id); return; }
    if (d.details) { productSheet(it); return; }
    if (d.mat) { matSheet(it, d.mat); return; }
    if (d.addmat) { matSheet(it, null, d.addmat); return; }
    if (d.price) { priceSheet(it, d.price); return; }
    if (d.fillings) {
      const ta = $('textarea[data-lab="ingredients"]');
      // Largest amount first, as labels list them (g and ml compared as like).
      const base = m => amountFor(m, ui.v) * ((FAM[m.unit] || FAM.units)[1]);
      const names = mats(it).filter(m => m.kind !== 'pack').slice().sort((a, b) => base(b) - base(a)).map(m => trim(m.name)).filter(Boolean);
      if (ta) ta.value = names.join(', ');
      return;
    }
    if (d.savelabel) {
      const lab = Object.assign({}, it.label || {});
      $$('textarea[data-lab]', $('#gd-content')).forEach(t => { lab[t.dataset.lab] = trim(t.value); });
      it.label = lab; touch(it); commit(); toast('Label saved', 'success'); return;
    }
  }
  function onChange(){ /* fields are read on Save, never on change */ }
  function runStep(it, k){
    if (k === 'photo') photoSheet(it);
    else if (k === 'desc' || k === 'maker') productSheet(it, k);
    else if (k === 'mats' || k === 'cost') { ui.itab = 'materials'; render(); }
    else if (k === 'label') { ui.itab = 'label'; render(); }
  }

  /* ── sheets: the new design's own sheet, or a plain classic one ───────── */
  function sheet(title, html, action){
    if (isVn() && typeof window.VN.sheet === 'function') {
      const body = window.VN.sheet(title, html, action ? { action: action } : {});
      body.classList.add('gd-sheet');
      return { body, close: () => window.VN.closeSheet() };
    }
    closeOwn();
    const w = document.createElement('div'); w.className = 'gd-modal-wrap';
    w.innerHTML = '<div class="gd-modal" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><div class="gd-modal-head">'
      + '<button type="button" class="gd-modal-x">Close</button><div class="gd-modal-t">' + esc(title) + '</div>'
      + (action ? '<button type="button" class="gd-modal-act">' + esc(action.label) + '</button>' : '<span></span>') + '</div>'
      + '<div class="gd-modal-body gd-sheet">' + html + '</div></div>';
    document.body.appendChild(w);
    w.addEventListener('click', e => { if (e.target === w) closeOwn(); });
    $('.gd-modal-x', w).addEventListener('click', closeOwn);
    if (action) $('.gd-modal-act', w).addEventListener('click', () => action.run());
    return { body: $('.gd-modal-body', w), close: closeOwn };
  }
  function closeOwn(){ $$('.gd-modal-wrap').forEach(x => x.remove()); }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeOwn(); });
  const field = (id, label, val, extra) => '<label class="gd-f"><span class="gd-l">' + label + '</span><input class="gd-in" id="' + id + '" value="' + esc(val == null ? '' : val) + '" autocomplete="off"' + (extra || '') + '></label>';
  const dlist = (id, list) => '<datalist id="' + id + '">' + list.map(x => '<option value="' + esc(x) + '"></option>').join('') + '</datalist>';

  /* New product: name, category, one line, optional sizes, optional photo. */
  window.goodsNewProduct = function(){
    if (!on()) return;
    ensure();
    const sc = $('#cp-screen-gd');
    if (!sc.classList.contains('active')) { try { window.cpGoto('gd'); } catch(e){} }
    productSheet(null);
  };
  function productSheet(it, focus){
    if (locked()) return;
    const isNew = !it;
    const f = { name: it ? it.name : '', category: it ? trim(it.category) : '', desc: it ? it.desc : '', variants: it ? variants(it) : [], photo: it ? trim(it.photo) : '', maker: it ? trim(it.maker) : '', newCat: false };
    const cats = categories();
    if (!f.category && isNew && cats.length) f.category = '';
    const p = prefix(), code = isNew ? p + '-' + pad(nextNo(p)) : it.code;
    let s = null;
    const draw = () => {
      const cs = categories(); if (f.category && cs.indexOf(f.category) < 0) cs.push(f.category);
      return field('gd-f-name', 'Name', f.name, ' maxlength="120" placeholder="Oat cleansing balm"')
        + '<div class="gd-f"><span class="gd-l">Category <small>Your own list</small></span><div class="gd-chips">'
        + cs.map(c => '<button type="button" class="gd-chip' + (c === f.category ? ' on' : '') + '" data-pcat="' + esc(c) + '">' + (c === f.category ? '✓ ' : '') + esc(c) + '</button>').join('')
        + (f.newCat ? '' : '<button type="button" class="gd-chip ghost" data-pnewcat="1">+ New category</button>') + '</div>'
        + (f.newCat ? '<div class="gd-addrow"><input class="gd-in" id="gd-f-newcat" placeholder="New category, like Balms" maxlength="40" autocomplete="off"><button type="button" class="gd-btn" data-paddcat="1">Add</button></div>' : '') + '</div>'
        + field('gd-f-desc', 'What is it? <small>One line</small>', f.desc, ' maxlength="200" placeholder="A gentle balm that melts off make-up"')
        + '<div class="gd-f"><span class="gd-l">Sizes or colours <small>Optional</small></span><div class="gd-chips">'
        + f.variants.map((v, i) => '<span class="gd-chip on">' + esc(v) + ' <button type="button" class="gd-chip-x" data-rmv="' + i + '" aria-label="Remove ' + esc(v) + '">×</button></span>').join('') + '</div>'
        + '<div class="gd-addrow"><input class="gd-in" id="gd-f-v" placeholder="Like 50 ml, or Sage" maxlength="40" autocomplete="off"><button type="button" class="gd-btn" data-addv="1">+ Add</button></div></div>'
        + (isNew ? '' : field('gd-f-maker', 'Maker or supplier', f.maker, ' list="gd-dl-sup" placeholder="Who makes it"') + dlist('gd-dl-sup', suppliers()))
        + '<div class="gd-f"><span class="gd-l">Photo or sketch <small>Optional</small></span>'
        + (f.photo ? '<div class="gd-photo"><img src="' + esc(f.photo) + '" alt=""><button type="button" class="gd-btn" data-rmphoto="1">Remove</button></div>'
          : '<button type="button" class="gd-btn gd-upl" data-upload="1">Add a photo</button>')
        + '<input class="gd-in" id="gd-f-photo" placeholder="Or paste a link to a photo" value="' + esc(/^data:/.test(f.photo) ? '' : f.photo) + '" autocomplete="off"></div>'
        + (isNew ? '<p class="gd-hint">It gets the code ' + esc(code) + '. Materials, cost and label come next.</p>'
          : '<p class="gd-hint">Code ' + esc(code) + ' stays the same.</p><div class="gd-danger"><button type="button" class="gd-btn gd-del" data-del="1">Delete this product</button></div>');
    };
    const read = () => {
      const g = id => { const el = s && $('#' + id, s.body); return el ? el.value : null; };
      if (g('gd-f-name') != null) f.name = g('gd-f-name');
      if (g('gd-f-desc') != null) f.desc = g('gd-f-desc');
      if (g('gd-f-maker') != null) f.maker = g('gd-f-maker');
      const ph = g('gd-f-photo'); if (ph != null && trim(ph)) f.photo = trim(ph);
      const v = trim(g('gd-f-v')); if (v && f.variants.indexOf(v) < 0) f.variants.push(v);
      const nc = trim(g('gd-f-newcat')); if (nc) { f.category = nc; f.newCat = false; }
    };
    const redraw = () => { read(); s.body.innerHTML = draw(); };
    const submit = () => {
      read();
      const name = trim(f.name);
      if (!name) { toast('Give the product a name first.', 'warning'); const n = $('#gd-f-name', s.body); if (n) n.focus(); return; }
      if (isNew) {
        const pf = prefix(), n = nextNo(pf);
        const rec = { id: uid('gd_'), code: pf + '-' + pad(n), name, category: trim(f.category), desc: trim(f.desc), variants: f.variants.slice(),
          photo: trim(f.photo), maker: '', mats: [], making: 0, shop: 0, wholesale: 0, label: {}, createdAt: new Date().toISOString(), by: who() };
        store().push(rec);
        const cats = categories(); if (rec.category && cats.indexOf(rec.category) < 0) cats.push(rec.category);
        setPrefs({ codePrefix: trim(prefs().codePrefix) || pf, lastNo: Object.assign({}, prefs().lastNo, { [pf]: n }), categories: cats });
        s.close();
        ui.tab = 'products'; ui.item = rec.id; ui.itab = 'overview'; ui.cat = 'all';
        commit();
        toast(rec.code + ' added', 'success');
      } else {
        it.name = name; it.category = trim(f.category); it.desc = trim(f.desc); it.variants = f.variants.slice(); it.photo = trim(f.photo); it.maker = trim(f.maker);
        touch(it);
        const cats = categories(); if (it.category && cats.indexOf(it.category) < 0) { cats.push(it.category); setPrefs({ categories: cats }); }
        s.close(); commit(); toast('Saved', 'success');
      }
    };
    s = sheet(isNew ? 'New product' : 'Product details', draw(), { label: isNew ? 'Add' : 'Save', run: submit });
    s.body.addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b) return;
      const d = b.dataset;
      if (d.pcat) { read(); f.category = f.category === d.pcat ? '' : d.pcat; s.body.innerHTML = draw(); return; }
      if (d.pnewcat) { read(); f.newCat = true; s.body.innerHTML = draw(); const n = $('#gd-f-newcat', s.body); if (n) n.focus(); return; }
      if (d.paddcat || d.addv) { redraw(); const n = $(d.addv ? '#gd-f-v' : '#gd-f-name', s.body); if (n && d.addv) n.focus(); return; }
      if (d.rmv != null && d.rmv !== '') { read(); f.variants.splice(+d.rmv, 1); s.body.innerHTML = draw(); return; }
      if (d.rmphoto) { read(); f.photo = ''; s.body.innerHTML = draw(); return; }
      if (d.upload) {
        read();
        if (typeof window.veniaUploadImage !== 'function') { toast('Photo upload isn’t available here. Paste a link instead.', 'warning'); return; }
        window.veniaUploadImage('goods-' + (it ? it.id : 'new'), url => { if (!url) return; f.photo = url; if (s.body.isConnected) s.body.innerHTML = draw(); });
        return;
      }
      if (d.del) {
        if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Tap again to delete it and its batches'; return; }
        const st = S();
        st.goodsItems = items().filter(x => x.id !== it.id);
        if (batches().some(x => x.itemId === it.id)) st.goodsBatches = batches().filter(x => x.itemId !== it.id);
        ui.item = null; s.close(); commit(); toast('Product deleted', 'success');
      }
    });
    s.body.addEventListener('keydown', ev => {
      if (ev.key !== 'Enter' || ev.target.tagName !== 'INPUT') return;
      if (ev.target.id === 'gd-f-v' || ev.target.id === 'gd-f-newcat') { ev.preventDefault(); redraw(); const n = $('#' + ev.target.id, s.body); if (n) n.focus(); }
    });
    if (focus) setTimeout(() => { const n = $(focus === 'maker' ? '#gd-f-maker' : '#gd-f-desc', s.body); if (n) n.focus(); }, 60);
    else if (isNew) setTimeout(() => { const n = $('#gd-f-name', s.body); if (n && !isPhone()) n.focus(); }, 60);
  }
  function photoSheet(it){
    if (locked()) return;
    let url = trim(it.photo), s = null;
    const draw = () => (url ? '<div class="gd-photo big"><img src="' + esc(url) + '" alt=""></div>' : '<p class="gd-p">A photo of the product, or a quick sketch of it.</p>')
      + '<div class="gd-acts"><button type="button" class="gd-btn" data-upload="1">' + (url ? 'Replace photo' : 'Add a photo') + '</button>' + (url ? '<button type="button" class="gd-btn" data-rm="1">Remove</button>' : '') + '</div>'
      + field('gd-ph-url', 'Or paste a link', /^data:/.test(url) ? '' : url, ' placeholder="https://…"');
    const done = () => { const v = trim(($('#gd-ph-url', s.body) || {}).value); if (v) url = v; it.photo = url; touch(it); s.close(); commit(); };
    s = sheet('Photo or sketch', draw(), { label: 'Save', run: done });
    s.body.addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.rm) { url = ''; s.body.innerHTML = draw(); }
      if (b.dataset.upload) {
        if (typeof window.veniaUploadImage !== 'function') { toast('Photo upload isn’t available here. Paste a link instead.', 'warning'); return; }
        window.veniaUploadImage('goods-' + it.id, u => { if (!u) return; url = u; if (s.body.isConnected) s.body.innerHTML = draw(); });
      }
    });
  }
  function matSheet(it, matId, kind){
    if (locked()) return;
    const m0 = matId ? mats(it).find(m => m.id === matId) : null;
    const vs = variants(it), v = ui.v;
    const m = m0 ? Object.assign({}, m0) : { kind: kind === 'pack' ? 'pack' : 'ing', unit: kind === 'pack' ? 'units' : 'g' };
    const unitSel = (id, cur) => '<select class="gd-in" id="' + id + '">' + UNITS.map(u => '<option' + (u === cur ? ' selected' : '') + '>' + u + '</option>').join('') + '</select>';
    const html = field('gd-m-name', 'Name', m.name, ' maxlength="80" placeholder="' + (m.kind === 'pack' ? 'Amber jar, 100 ml' : 'Shea butter') + '"')
      + '<div class="gd-f"><span class="gd-l">Kind</span><div class="gd-chips" data-kindsel="1">'
      + [['ing', 'Goes in it'], ['pack', 'Packaging']].map(k => '<button type="button" class="gd-chip' + (m.kind === k[0] || (!m.kind && k[0] === 'ing') ? ' on' : '') + '" data-kind="' + k[0] + '">' + k[1] + '</button>').join('') + '</div></div>'
      + '<div class="gd-two"><label class="gd-f"><span class="gd-l">Amount for one' + (vs.length > 1 ? ' ' + esc(v) : '') + '</span><input class="gd-in" id="gd-m-amt" inputmode="decimal" value="' + esc(m0 ? amountFor(m0, v) : '') + '" placeholder="25"></label>'
      + '<label class="gd-f"><span class="gd-l">Unit</span>' + unitSel('gd-m-unit', m.unit || 'g') + '</label></div>'
      + field('gd-m-sup', 'Supplier <small>Optional</small>', m.supplier, ' list="gd-dl-msup" placeholder="Who you buy it from"') + dlist('gd-dl-msup', suppliers())
      + '<div class="gd-two"><label class="gd-f"><span class="gd-l">Price</span><input class="gd-in" id="gd-m-price" inputmode="decimal" value="' + esc(m.price || '') + '" placeholder="14.00"></label>'
      + '<label class="gd-f"><span class="gd-l">For one</span>' + unitSel('gd-m-pu', m.priceUnit || (m.unit === 'g' ? 'kg' : m.unit === 'ml' ? 'L' : (m.unit || 'kg'))) + '</label></div>'
      + '<p class="gd-hint">Like $14 for one kg. The cost of the amount above is worked out for you.</p>'
      + (m0 ? '<div class="gd-danger"><button type="button" class="gd-btn gd-del" data-del="1">Remove from this product</button></div>' : '');
    let s = null;
    const submit = () => {
      const g = id => ($('#' + id, s.body) || {}).value;
      const name = trim(g('gd-m-name'));
      if (!name) { toast('Give the material a name first.', 'warning'); return; }
      const kindOn = $('[data-kind].on', s.body);
      const rec = m0 || { id: uid('gm_') };
      rec.name = name; rec.kind = kindOn ? kindOn.dataset.kind : 'ing';
      rec.unit = g('gd-m-unit') || 'units'; rec.supplier = trim(g('gd-m-sup')); rec.price = num(g('gd-m-price')); rec.priceUnit = g('gd-m-pu') || rec.unit;
      const a = num(g('gd-m-amt'));
      if (vs.length > 1 && v) {
        rec.amounts = Object.assign({}, rec.amounts || {}); rec.amounts[v] = a;
        if (!m0) rec.amount = a;      // a new row starts with the same amount for every size
      } else rec.amount = a;
      if (!m0) { if (!Array.isArray(it.mats)) it.mats = []; it.mats.push(rec); }
      touch(it); s.close(); commit();
    };
    s = sheet(m0 ? 'Edit material' : (m.kind === 'pack' ? 'Add packaging' : 'Add an ingredient'), html, { label: m0 ? 'Save' : 'Add', run: submit });
    s.body.addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.kind) { $$('[data-kind]', s.body).forEach(x => x.classList.toggle('on', x === b)); return; }
      if (b.dataset.del) {
        if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Tap again to remove it'; return; }
        it.mats = mats(it).filter(x => x.id !== m0.id); touch(it); s.close(); commit();
      }
    });
  }
  function priceSheet(it, k){
    if (locked()) return;
    const t = { making: 'Making cost for one', shop: 'Shop price', wholesale: 'Wholesale price' }[k];
    const html = field('gd-pr-v', t, num(it[k]) || '', ' inputmode="decimal" placeholder="0.00"')
      + (k === 'making' ? field('gd-pr-note', 'What it covers <small>Optional</small>', it.makingNote, ' placeholder="Filling and labour"') : '')
      + '<p class="gd-hint">' + (k === 'making' ? 'Labour, filling and anything else per unit that isn’t a material.' : k === 'shop' ? 'What a customer pays in your shop or online.' : 'What a shop pays you for one.') + '</p>';
    let s = null;
    s = sheet(t, html, { label: 'Save', run: () => {
      it[k] = round(num(($('#gd-pr-v', s.body) || {}).value), 2);
      if (k === 'making') it.makingNote = trim(($('#gd-pr-note', s.body) || {}).value);
      touch(it); s.close(); commit();
    } });
  }

  /* ── batches ──────────────────────────────────────────────────────────── */
  // What one batch needs: per-unit amount x quantity, no waste allowance.
  // Phase 2 reads this for Sourcing's "To buy".
  function batchNeeds(it, v, qty){
    return mats(it).map(m => ({ id: m.id, name: m.name, kind: m.kind, supplier: m.supplier, unit: m.unit || 'units',
      need: amountFor(m, v) * qty, cost: (lineCost(m, v) || 0) * qty, priced: lineCost(m, v) != null }));
  }
  window.goodsBatchNeeds = function(batchId){
    const b = batches().find(x => x.id === batchId); const it = b && byId(b.itemId);
    return it ? batchNeeds(it, b.variant || '', num(b.qty)) : [];
  };
  function batchSheet(batchId, itemId){
    // Build 1097: someone who can only look still opens a batch, to read what
    // it needs and what has come in; nothing in it can be changed.
    const ro = !canWriteGoods();
    if (ro && !batchId) { locked(); return; }
    const b0 = batchId ? batches().find(x => x.id === batchId) : null;
    if (ro && !b0) return;
    const it = byId(b0 ? b0.itemId : itemId);
    if (!b0 && !it) return;
    const vs = it ? variants(it) : [];
    const f = { variant: b0 ? b0.variant || '' : (ui.v || vs[0] || ''), qty: b0 ? num(b0.qty) : 100, maker: b0 ? trim(b0.maker) : trim(it && it.maker),
      readyBy: b0 ? b0.readyBy || '' : '', status: b0 ? b0.status || 'planned' : 'planned' };
    let s = null;
    // Build 768: what Sourcing marked received for this batch (its own
    // record, received {matId: amount}); shown only once something is in.
    const haveTxt = n => {
      const rec = b0 && b0.received && typeof b0.received === 'object' ? b0.received : null;
      if (!rec || !(num(rec[n.id]) > 0)) return '';
      const have = num(rec[n.id]), left = n.need - have;
      return ' · have ' + esc(amt(have, n.unit)) + (left > 0.0001 ? ', buy ' + esc(amt(left, n.unit)) : ', enough');
    };
    const needsHtml = () => {
      if (!it) return '<p class="gd-hint">This batch’s product was deleted.</p>';
      const ns = batchNeeds(it, f.variant, f.qty), c = costOf(it, f.variant);
      return '<div class="gd-sec">Materials needed <span>for ' + f.qty + '</span></div>'
        + (ns.length ? '<div class="gd-list">' + ns.map(n => '<div class="gd-row gd-nrow"><span class="gd-rb"><span class="gd-rt">' + esc(n.name) + '</span><span class="gd-rm">' + esc(n.supplier || '') + haveTxt(n) + '</span></span>'
          + '<span class="gd-amt"><b>' + esc(amt(n.need, n.unit)) + '</b><small>' + (n.priced ? money(n.cost) : '') + '</small></span></div>').join('') + '</div>'
          : '<p class="gd-hint">Add the materials on the product’s Materials tab and they add up here.</p>')
        + '<div class="gd-strip gd-mt">' + cell('Batch cost', money(c.unit * f.qty), 1) + cell('Each', money(c.unit)) + cell('Materials', String(ns.length)) + '</div>'
        + '<p class="gd-hint">Amounts are for ' + f.qty + ', with nothing added for waste.</p>';
    };
    const draw = () => (it ? '<p class="gd-sub">' + esc(it.name) + ' · ' + esc(it.code) + (b0 ? ' · ' + esc(b0.code) : '') + '</p>' : '')
      + (ro ? '<p class="gd-hint">You can look at this batch but not change it.</p>' : '')
      + (vs.length ? '<div class="gd-f"><span class="gd-l">Size</span><div class="gd-chips">' + vs.map(v => '<button type="button" class="gd-chip' + (v === f.variant ? ' on' : '') + '" data-bv="' + esc(v) + '">' + (v === f.variant ? '✓ ' : '') + esc(v) + '</button>').join('') + '</div></div>' : '')
      + '<div class="gd-f"><span class="gd-l">How many</span><div class="gd-step-in"><button type="button" class="gd-btn" data-q="-1" aria-label="Fewer">−</button>'
      + '<input class="gd-in" id="gd-b-qty" inputmode="numeric" value="' + f.qty + '" aria-label="How many"><button type="button" class="gd-btn" data-q="1" aria-label="More">+</button></div></div>'
      + '<div class="gd-two">' + field('gd-b-maker', 'Who makes it', f.maker, ' list="gd-dl-bsup" placeholder="You, or a maker"') + dlist('gd-dl-bsup', suppliers())
      + '<label class="gd-f"><span class="gd-l">Ready by</span><input class="gd-in" type="date" id="gd-b-date" value="' + esc(f.readyBy) + '"></label></div>'
      + (b0 ? '<div class="gd-f"><span class="gd-l">Status</span><div class="gd-chips">' + [['planned', 'Planned'], ['making', 'Making'], ['done', 'Done']].map(x => '<button type="button" class="gd-chip' + (f.status === x[0] ? ' on' : '') + '" data-bst="' + x[0] + '">' + x[1] + '</button>').join('') + '</div></div>' : '')
      + '<div class="gd-needs">' + needsHtml() + '</div>'
      + (b0 && !ro ? '<div class="gd-danger"><button type="button" class="gd-btn gd-del" data-del="1">Delete this batch</button></div>' : '');
    const read = () => {
      const g = id => { const el = $('#' + id, s.body); return el ? el.value : null; };
      const q = g('gd-b-qty'); if (q != null) f.qty = Math.max(1, Math.round(num(q)) || 1);
      if (g('gd-b-maker') != null) f.maker = trim(g('gd-b-maker'));
      if (g('gd-b-date') != null) f.readyBy = g('gd-b-date') || '';
    };
    const submit = () => {
      if (locked()) return;
      read();
      if (b0) {
        Object.assign(b0, { variant: f.variant, qty: f.qty, maker: f.maker, readyBy: f.readyBy, status: f.status, updatedAt: new Date().toISOString() });
        s.close(); commit(); toast(b0.code + ' saved', 'success'); return;
      }
      const n = nextBatchNo();
      const rec = { id: uid('gb_'), code: 'B-' + pad(n), itemId: it.id, variant: f.variant, qty: f.qty, maker: f.maker, readyBy: f.readyBy,
        status: 'planned', createdAt: new Date().toISOString(), by: who() };
      storeB().push(rec);
      setPrefs({ lastBatch: n });
      s.close(); commit(); toast(rec.code + ' planned', 'success');
    };
    s = sheet(b0 ? 'Batch ' + b0.code : 'Make a batch', draw(), ro ? null : { label: b0 ? 'Save' : 'Make batch', run: submit });
    if (ro) { s.body.querySelectorAll('input, button').forEach(x => { x.disabled = true; }); return; }
    s.body.addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b) return;
      const d = b.dataset;
      if (d.bv) { read(); f.variant = d.bv; s.body.innerHTML = draw(); return; }
      if (d.bst) { read(); f.status = d.bst; s.body.innerHTML = draw(); return; }
      if (d.q) { read(); f.qty = Math.max(1, f.qty + (+d.q) * (f.qty >= 100 ? 10 : 1)); const q = $('#gd-b-qty', s.body); if (q) q.value = f.qty; $('.gd-needs', s.body).innerHTML = needsHtml(); return; }
      if (d.del) {
        if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Tap again to delete it'; return; }
        S().goodsBatches = batches().filter(x => x.id !== b0.id); s.close(); commit(); toast('Batch deleted', 'success');
      }
    });
    s.body.addEventListener('input', ev => { if (ev.target.id === 'gd-b-qty') { read(); $('.gd-needs', s.body).innerHTML = needsHtml(); } });
  }

  /* ── Build 768: Goods in Sales, Sourcing and Money ─────────────────────
     Everything here is a read, except two taps that write Goods' OWN
     records through save(): "on the catalogue" (goodsItems[].lsOff) and
     "received" (goodsBatches[].received {matId: amount}). Sales, Sourcing
     and Money call these; with Goods off every one returns nothing ('' or
     []), so those screens are exactly as they were. */
  const isReady = it => readyN(it) === 6;
  const byCode = (a, b) => String(a.code || '').localeCompare(String(b.code || ''), undefined, { numeric: true });
  const sid = s => String(s == null ? '' : s).replace(/[^A-Za-z0-9_-]/g, '');
  // The step(s) a product still needs, in a few words, for "Not ready yet".
  function needsWords(it){
    const left = steps(it).filter(s => !s.done).map(s => s.t.toLowerCase());
    if (!left.length) return '';
    if (left.length > 2) return 'Needs ' + left.length + ' steps';
    return 'Needs ' + left.join(' and ');
  }
  // A catalogue / line sheet row, the same shape as slLsRowFrom's, tagged.
  function lsRow(it, withCost){
    const vs = variants(it), c = costOf(it, vs[0] || '');
    const r = { source: 'goods', goodsId: it.id, code: it.code || '', gender: '', name: it.name || '', category: trim(it.category) || 'Goods', season: '',
      fabric: '', colors: '', sizes: vs.join(', '), wholesale: num(it.wholesale) || 0, retail: num(it.shop) || 0, moq: '',
      photo: /^(https?:|data:image\/|\/)/.test(trim(it.photo)) ? trim(it.photo) : '', coo: trim((it.label || {}).origin), composition: '',
      vendor: '', drop: '', desc: trim(it.desc), bestSeller: false, carryOver: false };
    if (withCost) { r.cost = c.unit; r.costLanded = false; }
    return r;
  }
  window.goodsLink = {
    on: () => on(),
    find: id => (on() ? byId(id) : null),
    ready: () => (on() ? items().filter(isReady).sort(byCode) : []),
    // Build 1089: the ones still being set up, and what each still needs.
    notReady: () => (on() ? items().filter(it => !isReady(it)).sort(byCode) : []),
    needs: it => (it ? needsWords(it) : ''),
    // Rows for a NEW export or freeze. Published (frozen) sheets are never
    // touched: they keep the rows they were frozen with.
    lsRows: withCost => (on() ? items().filter(it => isReady(it) && it.lsOff !== true).sort(byCode).map(it => lsRow(it, !!withCost)) : []),
    label: it => (it ? [it.code, it.name].filter(Boolean).join(' — ') : ''),
    variants: it => (it ? variants(it) : []),
    wholesale: it => (it ? num(it.wholesale) : 0),
    // For a quote / order line's document: what the style record gives an
    // apparel line (code, name, photo, a second line).
    docStyle: id => { const it = on() ? byId(id) : null; if (!it) return null;
      return { styleId: it.code || '', name: it.name || '', photoUrl: lsRow(it).photo, fabric: trim(it.category), colors: '' }; }
  };
  // Sales > Wholesale catalogue (line sheet preview): the Goods group.
  window.goodsLineSheetHtml = function(canEdit){
    if (!on() || !items().length) return '';
    const ready = items().filter(isReady).sort(byCode), not = items().filter(it => !isReady(it)).sort(byCode);
    const onN = ready.filter(it => it.lsOff !== true).length;
    const ro = canEdit === false || !canWriteGoods();
    let h = '<div class="gd-ls" style="margin-top:22px"><div class="ag-sec-head"><h2 class="ag-sec-title">Goods</h2>'
      + '<div class="ag-sec-actions" style="font-size:10px;color:var(--muted)">' + ready.length + ' ready · from Goods</div></div>';
    if (ready.length) {
      h += '<div style="font-size:10.5px;color:var(--muted);margin:0 0 8px">' + onN + ' on the sheet. Ready products go on the next sheet you export or freeze; sheets already frozen stay as they were. Tick a product to put it on or take it off.</div>'
        + '<div class="ag-list"><div class="ag-list-row ag-list-row-h"><div>Product</div><div>Category</div><div>Wholesale</div><div>Sizes</div><div>Status</div></div>'
        + ready.map(it => { const o = it.lsOff !== true; return '<div class="ag-list-row"' + (o ? '' : ' style="opacity:.6"') + '>'
          + '<div style="display:flex;gap:8px;align-items:flex-start"><input type="checkbox" ' + (o ? 'checked' : '') + (ro ? ' disabled' : '')
          + ' onchange="goodsSetOnSheet(\'' + sid(it.id) + '\',this.checked)" aria-label="On the line sheet" style="margin-top:2px;flex:0 0 auto">'
          + '<div style="min-width:0"><div class="ag-lr-name">' + esc(it.code || '') + ' — ' + esc(it.name || '') + '</div><div class="ag-lr-sub">' + esc(trim(it.desc)) + (o ? '' : ' · <span style="color:var(--amber)">Taken off by hand</span>') + '</div></div></div>'
          + '<div class="ag-lr-mono" style="font-size:10px">' + esc(trim(it.category).toUpperCase() || 'GOODS') + '</div>'
          + '<div class="ag-lr-mono">' + (num(it.wholesale) ? money(num(it.wholesale)) : '—') + '</div>'
          + '<div class="ag-lr-mono" style="font-size:10px">' + esc(variants(it).join(', ') || '—') + '</div>'
          + '<div><span class="ag-badge ag-b-active">ready</span></div></div>'; }).join('') + '</div>';
    } else h += '<div style="padding:14px;border:1px dashed var(--border);font-size:10.5px;color:var(--muted)">No Goods product is ready yet. One joins the catalogue once all six steps are done.</div>';
    if (not.length) {
      h += '<div class="ag-sec-head" style="margin-top:16px"><h2 class="ag-sec-title" style="font-size:12px">Not ready yet</h2><div class="ag-sec-actions" style="font-size:10px;color:var(--muted)">' + not.length + ' · not shown to buyers</div></div>'
        + '<div class="ag-list">' + not.map(it => '<div class="ag-list-row" style="opacity:.7;cursor:pointer" onclick="goodsOpenItem(\'' + sid(it.id) + '\')">'
          + '<div><div class="ag-lr-name">' + esc(it.code || '') + ' — ' + esc(it.name || 'Untitled') + '</div><div class="ag-lr-sub" style="color:var(--amber)">' + esc(needsWords(it)) + '</div></div>'
          + '<div class="ag-lr-mono" style="font-size:10px">' + esc(trim(it.category).toUpperCase()) + '</div>'
          + '<div class="ag-lr-mono">' + (num(it.wholesale) ? money(num(it.wholesale)) : '—') + '</div>'
          + '<div class="ag-lr-mono" style="font-size:10px">' + readyN(it) + ' of 6</div>'
          + '<div><span class="ag-badge ag-b-draft">not ready</span></div></div>').join('') + '</div>';
    }
    return h + '</div>';
  };
  function after768(){
    try { const sl = document.getElementById('cp-screen-sl'); if (sl && sl.classList.contains('active') && typeof window.agNavSl === 'function') window.agNavSl('linesheets'); } catch(e){}
    try { if (typeof window.fnRender === 'function') window.fnRender(); } catch(e){}
    try { if (window.VN && window.VN.schedule) window.VN.schedule(); } catch(e){}
  }
  // A tap on the catalogue's tick box. Writes Goods' own record only.
  window.goodsSetOnSheet = function(id, want){
    const it = on() && byId(id); if (!it) return;
    if (locked()) return;
    if (want) delete it.lsOff; else it.lsOff = true;
    touch(it); commit(); after768();
    try { if (typeof window.logActivity === 'function') window.logActivity((want ? 'On the line sheet: ' : 'Off the line sheet: ') + (it.code || '') + ' ' + (it.name || '')); } catch(e){}
  };

  // Sourcing > To buy: what open batches are short of, per supplier.
  function costFor(m, amount){
    const price = num(m.price); if (!price) return null;
    const a = conv(amount, m.unit || 'units', m.priceUnit || m.unit || 'units');
    return a == null ? null : a * price;
  }
  function shortRows(){
    const out = [];
    batches().filter(b => b.status !== 'done').forEach(b => {
      const it = byId(b.itemId); if (!it) return;
      const rec = (b.received && typeof b.received === 'object') ? b.received : {};
      mats(it).forEach(m => {
        const need = round(amountFor(m, b.variant || '') * num(b.qty), 4);
        if (!(need > 0)) return;
        const have = Math.min(num(rec[m.id]), need), short = round(need - have, 4);
        out.push({ b, it, m, need, have, short, unit: m.unit || 'units', supplier: trim(m.supplier), cost: short > 0 ? costFor(m, short) : 0 });
      });
    });
    return out;
  }
  window.goodsToBuyHtml = function(){
    if (!on()) return '';
    const all = shortRows();
    if (!all.length) return '';
    const short = all.filter(r => r.short > 0), got = all.filter(r => r.have > 0);
    const bs = []; short.forEach(r => { if (bs.indexOf(r.b) < 0) bs.push(r.b); });
    const tot = short.reduce((a, r) => a + (r.cost || 0), 0), unpriced = short.filter(r => r.cost == null).length;
    let h = '<div class="gd-tobuy"><div class="gd-tb-head"><span class="gd-tb-dot" aria-hidden="true"></span><span><b>'
      + (short.length ? short.length + ' to buy for ' + (bs.length === 1 ? 'batch ' + esc(bs[0].code) : bs.length + ' batches') + (tot > 0 ? ', about ' + money(tot) : '')
        : 'Everything for open batches is in') + '</b>'
      + (unpriced ? '<small>' + unpriced + ' without a price, not counted</small>' : '') + '</span><span class="gd-tb-k">Goods</span></div>';
    const groups = {};
    short.forEach(r => { const k = r.supplier || ''; (groups[k] = groups[k] || []).push(r); });
    Object.keys(groups).sort((a, b) => ((!a) - (!b)) || a.localeCompare(b)).forEach(k => {
      h += '<div class="gd-tb-sup">' + esc(k || 'No supplier yet') + '</div><div class="gd-tb-list">' + groups[k].map(r =>
        '<div class="gd-tb-row"><button type="button" class="gd-tb-open" onclick="goodsOpenBatch(\'' + sid(r.b.id) + '\')">'
        + '<span class="gd-tb-nm"><b>' + esc(r.m.name || 'Material') + '</b><small>For ' + esc(r.it.code || r.it.name || '') + ' batch ' + esc(r.b.code) + (r.have > 0 ? ' · have ' + esc(amt(r.have, r.unit)) : '') + '</small></span>'
        + '<span class="gd-tb-amt"><b>' + esc(amt(r.short, r.unit)) + '</b><small>' + (r.cost != null ? money(r.cost) : 'no price') + '</small></span></button>'
        + '<button type="button" class="gd-tb-rcv" onclick="goodsMarkReceived(\'' + sid(r.b.id) + '\',\'' + sid(r.m.id) + '\',true)">Received</button></div>').join('') + '</div>';
    });
    if (got.length) h += '<details class="gd-tb-got"><summary>Received for open batches (' + got.length + ')</summary><div class="gd-tb-list">' + got.map(r =>
      '<div class="gd-tb-row"><span class="gd-tb-open"><span class="gd-tb-nm"><b>' + esc(r.m.name || 'Material') + '</b><small>' + esc(amt(r.have, r.unit)) + ' for batch ' + esc(r.b.code) + '</small></span></span>'
      + '<button type="button" class="gd-tb-rcv" onclick="goodsMarkReceived(\'' + sid(r.b.id) + '\',\'' + sid(r.m.id) + '\',false)">Undo</button></div>').join('') + '</div></details>';
    h += '<p class="gd-tb-how">Need = amount per unit × how many, with nothing added for waste, less what was received. Tap a row to open its batch.</p></div>';
    return h;
  };
  // A tap on "Received" (or "Undo"). Writes the batch's own record only.
  window.goodsMarkReceived = function(batchId, matId, got){
    const b = on() && batches().find(x => x.id === batchId); if (!b) return;
    if (locked()) return;
    const it = byId(b.itemId), m = it && mats(it).find(x => x.id === matId); if (!m) return;
    const rec = Object.assign({}, (b.received && typeof b.received === 'object') ? b.received : {});
    if (got) rec[matId] = round(amountFor(m, b.variant || '') * num(b.qty), 4); else delete rec[matId];
    if (Object.keys(rec).length) b.received = rec; else delete b.received;
    b.updatedAt = new Date().toISOString();
    commit(); after768();
    toast(got ? (m.name || 'Material') + ' received for ' + b.code : (m.name || 'Material') + ' is back on To buy', 'success');
  };

  // Money > P&L: what each Goods product costs and earns, read only.
  window.goodsMoneyHtml = function(){
    if (!on() || !items().length) return '';
    const mono = 'font-family:\'DM Mono\',monospace';
    const rows = items().slice().sort(byCode).map(it => {
      const c = costOf(it, variants(it)[0] || ''), ws = num(it.wholesale), shop = num(it.shop);
      return '<div class="ag-list-row" style="cursor:pointer" onclick="goodsOpenItem(\'' + sid(it.id) + '\')">'
        + '<div><b>' + esc(it.name || 'Untitled') + '</b><div style="font-size:10px;color:var(--muted)">' + esc([it.code, variants(it)[0]].filter(Boolean).join(' · ')) + (isReady(it) ? '' : ' · not ready') + '</div></div>'
        + '<div style="' + mono + '">' + (c.unit > 0 ? money(c.unit) : '—') + (c.missing ? '<div style="font-size:10px;color:var(--amber)">' + c.missing + ' without a price</div>' : '') + '</div>'
        + '<div style="' + mono + '">' + (ws ? money(ws) : '—') + (shop ? '<div style="font-size:10px;color:var(--muted)">shop ' + money(shop) + '</div>' : '') + '</div>'
        + '<div style="' + mono + '">' + (ws && c.unit > 0 ? margin(ws, c.unit) + '%' : '—') + (shop && c.unit > 0 ? '<div style="font-size:10px;color:var(--muted)">shop ' + margin(shop, c.unit) + '%</div>' : '') + '</div></div>';
    }).join('');
    return '<div class="ag-sec-head" style="margin-top:24px"><h2 class="ag-sec-title">Goods</h2><div class="ag-sec-actions" style="font-size:10px;color:var(--muted)">unit cost and margin, from Goods</div></div>'
      + '<div class="ag-list"><div class="ag-list-row ag-list-row-h"><div>Product</div><div>Unit cost</div><div>Wholesale</div><div>Margin</div></div>' + rows + '</div>'
      + '<div style="font-size:10px;color:var(--muted);margin:6px 0 24px">Unit cost is materials plus making for one, in its first size. Margin is on the wholesale price. Read only: change prices in Goods.</div>';
  };

  /* ── Today (classic buildTodayFocus calls this; the new design reads the
     same rows). Nothing at all while Goods is off. ───────────────────────── */
  window.goodsTodayItems = function(list){
    if (!Array.isArray(list) || !on()) return;
    if (!items().length && !H.classList.contains('vn')) {
      list.push({ key: 'goods|first', pri: 'med', sig: '', text: 'Add your first Goods product — Anything you make or sell, from a balm to a candle',
        act: "goodsOpen();setTimeout(function(){try{goodsNewProduct()}catch(e){}},250)" });
    }
    batches().forEach(b => {
      if (!b || b.status === 'done' || !b.readyBy) return;
      const d = daysTo(b.readyBy); if (d == null || d > 7) return;
      const it = byId(b.itemId);
      const when = d < 0 ? (-d) + 'd late' : d === 0 ? 'due today' : d === 1 ? 'due tomorrow' : 'due ' + fmtDate(b.readyBy);
      list.push({ key: 'goods|batch|' + b.id, pri: d <= 1 ? 'high' : 'med', sig: String(b.readyBy) + '|' + (b.status || ''),
        text: 'Batch ' + b.code + ', ' + (it ? it.name : 'a product') + (b.variant ? ' ' + b.variant : '') + ' — ' + num(b.qty) + ' to make' + (b.maker ? ' at ' + b.maker : '') + ', ' + when,
        meta: d < 0 ? 'overdue' : d === 0 ? 'today' : 'due ' + fmtDate(b.readyBy),
        act: "goodsOpenBatch('" + String(b.id).replace(/[^A-Za-z0-9_-]/g, '') + "')" });
    });
  };
  // For the new design's setup list.
  window.goodsCount = function(){ return items().length; };

  /* ── keep the switch and the screen current ───────────────────────────── */
  // A switch flipped on another device arrives by sync; this follows it.
  // Reads only, and only changes the page when something differs.
  function tick(){
    try {
      const o = apply();
      const sc = document.getElementById('cp-screen-gd');
      if (!sc) return;
      if (!o) { if (sc.classList.contains('active')) { try { window.cpGoto('cp'); } catch(e){} } return; }
      if (!sc.classList.contains('active')) return;
      if (sc.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
      if (sig() !== lastSig) render();
    } catch(e){}
  }
  function boot(){ apply(); setInterval(tick, 2500); }
  window.addEventListener('venia:booted', () => setTimeout(apply, 0));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(boot, 0)); else setTimeout(boot, 0);
})();
