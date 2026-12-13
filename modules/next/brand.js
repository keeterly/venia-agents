/* VENIA OS next design: Brand, refined (Build 784). Before 784 Brand lived in
   voice.js beside Press and Social; it has its own file now, loaded after
   voice.js from next.js's file list, so Press and Social are untouched.
   Build 886: the home's sheets write, only on their own Save, through the
   app's own stores (see "ONE BRAND HOME" below). Everything else here is
   presentation only.
   It reads STATE.brPrefs, STATE.brTone, the brand documents and the
   ready-made blurbs (bpGet, which only reads). Every button opens a classic
   page, row or field (agNav through the app's own nav items, brOpenDoc,
   agentSend, cpGoto) and only on a tap; classic parts that give way are
   hidden with classes under html.vn-on.
   - Kit is home (the classic Overview page, whose stat strip, cards and lists
     are hidden): one "Next step" saying what is still missing from the brand
     kit, then the six things people come for, each one tap away: colours,
     fonts, logo, voice, description, library.
   - Voice keeps its folded rows; its status line now tells the truth when no
     tone document is installed (the built-in voice is running).
   - Identity and Library read in plain words, one heading each.
   Logo and font FILES have no store in the app: the kit points to a
   ready-made blurb named "Logo" or "Fonts" (a classic tool with its own Copy)
   until a classic file store exists. */
(function(){
  'use strict';
  if (!window.VN || VN.__vnBrand) return;
  VN.__vnBrand = true;
  const esc = VN.esc, $ = VN.$, $$ = VN.$$;
  const safe = (f, d) => { try { const v = f(); return v == null ? d : v; } catch(e){ return d; } };
  const txt = (el) => el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : '';
  const setTxt = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };
  const setCls = (el, c, on) => { if (el && el.classList.contains(c) !== !!on) el.classList.toggle(c, !!on); };
  const SC = () => $('#cp-screen-br');

  function section(){
    const a = $('#cp-screen-br .ag-nav-item.active');
    const oc = a ? (a.getAttribute('onclick') || '') : '';
    const m = /agNav\('[a-z]+','([^']+)'/.exec(oc);
    if (m) return m[1];
    const f = /^([a-zA-Z]+)\(/.exec(oc);
    return f ? f[1] : 'overview';
  }
  const content = (sc) => sc && ($$(':scope .ag-work > .ag-content', sc).find(c => c.offsetParent !== null) || $(':scope .ag-work > .ag-content', sc));
  const classicBtn = (root, frag) => root ? $$('button', root).find(b => (b.getAttribute('onclick') || '').indexOf(frag) >= 0) || null : null;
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
  /* Classic content re-renders inside .ag-work; follow it. Our own nodes are
     ignored, so painting never feeds itself. */
  function watch(){
    const sc = SC(); if (!sc || sc.__vnBrandWatch) return;
    const work = $(':scope .ag-work', sc); if (!work) return;
    sc.__vnBrandWatch = true;
    let t = 0;
    const ours = (n) => n.nodeType !== 1 || (n.className && typeof n.className === 'string' && /(^|\s)vn-/.test(n.className));
    new MutationObserver(list => {
      if (!sc.classList.contains('vn-active')) return;
      for (const r of list) {
        if (r.target.closest && r.target.closest('.vn-br-row, .vn-br-kit, .vn-br-libtop, .vn-br-health')) continue;
        const nodes = [...r.addedNodes, ...r.removedNodes];
        if (!nodes.length || nodes.every(ours)) continue;
        if (!t) t = setTimeout(() => { t = 0; VN.schedule(); }, 60);
        return;
      }
    }).observe(work, { childList: true, subtree: true });
  }

  /* ── what the kit reads (read only) ──────────────────────────────────── */
  const prefs = () => safe(() => { const p = (window.VeniaOS && VeniaOS.get('core.brand.prefs')) || STATE.brPrefs; return p && typeof p === 'object' && !Array.isArray(p) ? p : {}; }, {});
  const tone = () => safe(() => { const t = STATE.brTone; return t && typeof t === 'object' && !Array.isArray(t) ? t : {}; }, {});
  const blurbs = () => safe(() => { const b = typeof window.bpGet === 'function' ? window.bpGet() : null; return Array.isArray(b) ? b.filter(x => x && typeof x === 'object') : []; }, []);
  const docs = () => safe(() => typeof window.brLibraryDocs === 'function' ? window.brLibraryDocs() : [], []);
  const val = (s) => String(s == null ? '' : s).trim();
  const blurb = (re) => blurbs().find(b => re.test(val(b.title))) || null;
  const descBlurb = () => {
    const all = blurbs();
    return all.find(b => b.id === 'bp2' && val(b.text)) || all.find(b => b.id === 'bp1' && val(b.text))
      || all.find(b => /brand description/i.test(val(b.title)) && val(b.text))
      || all.find(b => b.id === 'bp2') || all.find(b => /brand description/i.test(val(b.title))) || null;
  };
  const FONT = /\b(fonts?|typefaces?|type)\b/i, LOGO = /\blogos?\b/i;

  /* Colours from the notes box: "Ink #141414, bone #EDE6DA, slate". A swatch
     only for a real code or a colour name the browser knows. */
  function colours(text){
    const raw = val(text == null ? prefs().palette : text); if (!raw) return [];
    return raw.split(/[,;\n·|/]+|\s+and\s+/i).map(s => s.trim()).filter(Boolean).slice(0, 8).map(part => {
      const hx = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})\b/i.exec(part);
      const name = part.replace(hx ? hx[0] : '', '').replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
      let fill = hx ? hx[0] : '';
      if (!fill && /^[a-z]{3,20}$/i.test(name) && window.CSS && CSS.supports && CSS.supports('color', name.toLowerCase())) fill = name.toLowerCase();
      return { name: name || (hx ? hx[0].toUpperCase() : part), code: hx ? hx[0].toUpperCase() : '', fill };
    });
  }

  /* ── Build 886: ONE BRAND HOME ───────────────────────────────────────────
     Keeter, Dec 12: Brand "should be the branding hub and central core
     component that helps guide the other modules", easy to use, and it is
     for any brand on coreOS (VENIA is the test client), so nothing here names
     VENIA or assumes clothing. Kit and Identity are one page now:
     - who you are at the top (name, one-liner, who it is for),
     - one next step while the kit is missing something,
     - one row per part of the kit, each saying where the other modules use
       it. A tap opens one sheet to change it (design rule 3); Save writes
       through the app's own stores only on that tap:
         identity fields -> STATE.brPrefs (dbSet + save, as brSavePrefs does,
                            one field at a time, never the whole form),
         the business name -> careDefaultsSet('brand') (Settings' own field),
         fonts, logo, description -> the ready-made blurbs (bpGet / bpSave).
     The classic Identity form stays reachable from "…" (All identity fields). */
  const toneDoc = () => safe(() => { const d = window.veniaToneDoc && window.veniaToneDoc(); return d && typeof window.veniaToneDocCheck === 'function' && window.veniaToneDocCheck(d.body, d.title).ok ? d : null; }, null);
  const bizName = () => safe(() => { const S = window.STATE || {}; const cd = S.careDefaults || (S.product && S.product.careDefaults) || {}; return val(cd.brand); }, '');
  const toast = (m) => { try { (window.toast || window.showToast)(m); } catch(e){} };
  function savePrefs(obj){
    const S = window.STATE; if (!S) return false;
    if (!S.brPrefs || typeof S.brPrefs !== 'object' || Array.isArray(S.brPrefs)) S.brPrefs = {};
    let changed = false;
    Object.keys(obj).forEach(k => { const v = val(obj[k]); if (val(S.brPrefs[k]) !== v) { S.brPrefs[k] = v; changed = true; } });
    if (!changed) return false;
    try { if (typeof window.dbSet === 'function') window.dbSet('brPrefs', S.brPrefs); } catch(e){}
    try { if (typeof window.save === 'function') window.save(); } catch(e){}
    return true;
  }
  function saveBlurb(b, title, text){
    if (typeof window.bpGet !== 'function' || typeof window.bpSave !== 'function') return false;
    const all = window.bpGet(); if (!Array.isArray(all)) return false;
    text = val(text);
    const i = b ? all.findIndex(x => x && x.id === b.id) : -1;
    if (i < 0) { if (!text) return false; all.push({ id: 'bp' + Date.now(), title: title, text: text }); }
    else { if (val(all[i].text) === text) return false; all[i].text = text; }
    window.bpSave(all);
    try { if (typeof window.bpRender === 'function') window.bpRender(); } catch(e){}
    return true;
  }
  /* Colours are kept in the one notes field the Identity form also edits (a
     single-line box there), so lines in the sheet are saved joined by ", ". */
  const palLines = (s) => val(s).split(/\s*[,;\n]\s*/).filter(Boolean).join('\n');
  const palJoin = (s) => val(s).split(/\s*\n\s*/).filter(Boolean).join(', ');

  /* Where each part is used, in the words a new teammate would understand. */
  const USED = {
    who: 'Enigma reads this before every draft, in every module',
    colours: 'Enigma reads these; the codes are here for decks and posts',
    fonts: 'Your design system, decks, posts and print',
    system: 'One look for every module, deck and page; Copy as CSS for the web',
    logo: 'For anyone making a deck, a post or something printed',
    look: 'Enigma reads this before every draft, in every module',
    voice: 'Every caption, pitch, email and product description',
    desc: 'Your press kit, and the paragraph editors paste'
  };

  /* The parts of a finished kit, in the order to do them. */
  /* Build 887: a new workspace (nothing made or sold yet, setup not run on
     this device) starts here: the setup questions, then the modules that fit. */
  const setupDue = () => safe(() => {
    if (typeof VN.aboutBusiness !== 'function' || localStorage.getItem('venia_next_about')) return false;
    const S = window.STATE || {}, n = (a) => Array.isArray(a) ? a.filter(Boolean).length : 0;
    return !n(S.styles) && !n(S.slBuyers) && !n(S.goodsItems);
  }, false);
  function parts(){
    const p = prefs(), t = tone(), fb = blurb(FONT), lb = blurb(LOGO), db = descBlurb(), td = toneDoc();
    const n = (k) => Array.isArray(t[k]) ? t[k].length : 0;
    return [
      ...(setupDue() ? [{ k: 'setup', done: false, setup: true, text: 'Set up your brand', sub: 'A few questions about what you make and who it is for, then the modules that fit.', label: 'Start', go: () => VN.aboutBusiness() }] : []),
      { k: 'oneliner', done: !!val(p.oneliner), text: 'Add a one-line description', sub: 'The sentence that says what you make or do.', label: 'Add it', go: () => sheetWho('oneliner') },
      { k: 'customer', done: !!val(p.customer), text: 'Say who it is for', sub: 'The person you make it for, in a line.', label: 'Add it', go: () => sheetWho('customer') },
      { k: 'colours', done: !!val(p.palette), text: 'Add your colours', sub: 'By name and code, so decks and posts match.', label: 'Add colours', go: sheetColours },
      { k: 'voice', done: !!val(p.voice) || !!td, text: 'Describe your voice in three words', sub: 'So every draft, and every new writer, sounds like you.', label: 'Add them', go: sheetVoice },
      { k: 'words', done: (n('approved') > 0 && n('avoid') > 0) || !!td, text: 'Add words to use and avoid', sub: 'Every draft is checked against them.', label: 'Add words', go: () => toRow('words') },
      { k: 'desc', done: !!(db && val(db.text)), text: 'Write your brand description', sub: 'The paragraph editors paste. The press kit uses it.', label: 'Write it', go: sheetDesc },
      { k: 'fonts', done: !!(fb && val(fb.text)) || files('font').length > 0 || !!val(p.fontHead), text: 'Choose your fonts', sub: 'Pick a pairing to start, or add your own font files.', label: 'Choose fonts', go: sheetFonts },
      { k: 'logo', done: !!(lb && val(lb.text)) || files('logo').length > 0, text: 'Add your logo', sub: 'The files, so anyone can download the right one.', label: 'Add it', go: sheetLogo }
    ];
  }

  /* ── where a tap goes ─────────────────────────────────────────────────── */
  const OPEN = new Set();            // which folded Voice rows are open: this page view only
  function toRow(key){ VN.closeSheet(); OPEN.add(key); VN.clickNav('br', "'tone'"); VN.schedule(); }
  const toLib = () => VN.clickNav('br', "'library'");
  const clip = (s, n) => { s = val(s).replace(/\s+/g, ' '); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

  /* ── the sheets: one per part, Save on the sheet ─────────────────────── */
  const fld = (id, label, value, opts) => {
    opts = opts || {};
    const ph = opts.ph ? ' placeholder="' + esc(opts.ph) + '"' : '';
    const input = opts.rows
      ? '<textarea class="vn-br-in" id="' + id + '" rows="' + opts.rows + '"' + ph + '>' + esc(value || '') + '</textarea>'
      : '<input class="vn-br-in" id="' + id + '" value="' + esc(value || '') + '"' + ph + '>';
    return '<label class="vn-br-f"><span>' + esc(label) + '</span>' + input + (opts.hint ? '<small>' + esc(opts.hint) + '</small>' : '') + '</label>';
  };
  const usedLine = (k) => '<p class="vn-br-used">' + esc(USED[k]) + '</p>';
  function sheet(title, html, onSave, more, focus){
    const body = VN.sheet(title, '<div class="vn-br-form">' + html + '</div>', {
      action: { label: 'Save', run: () => { const ok = onSave(body); VN.closeSheet(); if (ok) toast('Saved'); VN.schedule(); } },
      more: more
    });
    if (!VN.isPhone()) setTimeout(() => { const el = (focus && body.querySelector('#' + focus)) || body.querySelector('.vn-br-in'); if (el) try { el.focus(); } catch(e){} }, 60);
    return body;
  }
  const v = (body, id) => { const el = body.querySelector('#' + id); return el ? el.value : ''; };
  function sheetWho(focus){
    const p = prefs(), canName = typeof window.careDefaultsSet === 'function';
    sheet('Who you are',
      (canName ? fld('vbr-name', 'Name', bizName(), { ph: 'Your brand name' }) : '')
      + fld('vbr-oneliner', 'One-line description', p.oneliner, { ph: 'What you make or do, in one sentence' })
      + fld('vbr-customer', 'Who it is for', p.customer, { ph: 'The person you make it for' })
      + fld('vbr-manifesto', 'What you stand for', p.manifesto, { rows: 4, ph: 'A few sentences on what the brand believes' })
      + usedLine('who'),
      (body) => {
        let ok = savePrefs({ oneliner: v(body, 'vbr-oneliner'), customer: v(body, 'vbr-customer'), manifesto: v(body, 'vbr-manifesto') });
        const nm = val(v(body, 'vbr-name'));
        if (canName && nm && nm !== bizName()) { try { window.careDefaultsSet('brand', nm); ok = true; } catch(e){} }
        return ok;
      }, null, focus ? 'vbr-' + focus : '');
  }
  function swatchHTML(cs){
    return cs.length ? '<span class="vn-br-sws">' + cs.map(c => '<span class="vn-br-sw"><span class="vn-br-chip' + (c.fill ? '' : ' blank') + '"' + (c.fill ? ' style="background:' + esc(c.fill) + '"' : '') + '></span>'
      + '<span class="vn-br-swt">' + esc(clip(c.name, 18)) + (c.code && c.code.toLowerCase() !== c.name.toLowerCase() ? '<small>' + esc(c.code) + '</small>' : '') + '</span></span>').join('') + '</span>' : '';
  }
  function sheetColours(){
    const body = sheet('Colours',
      fld('vbr-palette', 'One colour per line, by name and code', palLines(prefs().palette), { rows: 6, ph: 'Stone #D8D2C4\nInk #141414' })
      + '<div class="vn-br-prev"></div>' + usedLine('colours'),
      (b) => savePrefs({ palette: palJoin(v(b, 'vbr-palette')) }));
    const ta = body.querySelector('#vbr-palette'), pv = body.querySelector('.vn-br-prev');
    // Build 888: each colour with its own Copy (the code, or the name when there's no code).
    const paint = () => {
      const cs = colours(palJoin(ta.value));
      pv.innerHTML = cs.length ? '<div class="vn-list vn-br-cols">' + cs.map((c, i) => '<div class="vn-row vn-br-col"><span class="vn-br-chip' + (c.fill ? '' : ' blank') + '"' + (c.fill ? ' style="background:' + esc(c.fill) + '"' : '') + '></span>'
        + '<span class="vn-br-km"><span class="vn-br-kt">' + esc(c.name) + '</span>' + (c.code ? '<small>' + esc(c.code) + '</small>' : '') + '</span>'
        + '<button type="button" class="vn-br-pill" data-i="' + i + '">Copy</button></div>').join('') + '</div>' : '';
      pv.__cs = cs;
    };
    pv.addEventListener('click', ev => {
      const b = ev.target.closest('[data-i]'); if (!b || !pv.__cs) return;
      const c = pv.__cs[+b.dataset.i]; if (!c) return;
      try { navigator.clipboard.writeText(c.code || c.name).then(() => toast('Copied ' + (c.code || c.name))); } catch(e){}
    });
    ta.addEventListener('input', paint); paint();
  }
  function blurbSheet(title, re, newTitle, label, ph, usedKey, rows){
    const b = blurb(re);
    sheet(title, fld('vbr-blurb', label, b ? b.text : '', { rows: rows || 4, ph: ph }) + usedLine(usedKey),
      (body) => saveBlurb(b, newTitle, v(body, 'vbr-blurb')));
  }
  /* ── Build 888: logo and font FILES ───────────────────────────────────
     Kept in a private storage bucket (venia-brand), read back through
     short-lived links; anyone with access can download, anyone who can edit
     Brand can add. The list is a new optional field, brPrefs.files
     [{id, kind:'logo'|'font', name, path, type, size, at, removed}], so a
     removed file is only hidden (with Undo) and its stored copy is kept. */
  const BUCKET = 'venia-brand', MAXB = 25 * 1024 * 1024;
  const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', svg: 'image/svg+xml', webp: 'image/webp', gif: 'image/gif', pdf: 'application/pdf',
    ai: 'application/postscript', eps: 'application/postscript', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf', zip: 'application/zip' };
  const ACCEPT = { logo: '.png,.jpg,.jpeg,.svg,.webp,.gif,.pdf,.ai,.eps,.zip', font: '.woff,.woff2,.ttf,.otf,.zip' };
  const sbc = () => window.__sbClient || null;
  const files = (kind) => safe(() => { const f = prefs().files; return Array.isArray(f) ? f.filter(x => x && x.path && !x.removed && (!kind || x.kind === kind)) : []; }, []);
  function setFiles(next){
    const S = window.STATE; if (!S) return;
    if (!S.brPrefs || typeof S.brPrefs !== 'object' || Array.isArray(S.brPrefs)) S.brPrefs = {};
    S.brPrefs.files = next;
    try { if (typeof window.dbSet === 'function') window.dbSet('brPrefs', S.brPrefs); } catch(e){}
    try { if (typeof window.save === 'function') window.save(); } catch(e){}
  }
  const allFiles = () => { const f = prefs().files; return Array.isArray(f) ? f.slice() : []; };
  const size = (n) => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  async function upload(kind, file){
    const ext = String(file.name || '').split('.').pop().toLowerCase();
    const type = TYPES[ext];
    if (!type || ACCEPT[kind].split(',').indexOf('.' + ext) < 0) { toast('That kind of file can’t be kept here'); return false; }
    if (file.size > MAXB) { toast('Files up to 25 MB'); return false; }
    const cl = sbc(); if (!cl) { toast('Sign in to keep files'); return false; }
    const safeName = String(file.name).replace(/[^\w.\- ]+/g, '').replace(/\s+/g, '-').slice(-80) || ('file.' + ext);
    const path = 'main/' + kind + '/' + Date.now().toString(36) + '-' + safeName;
    try {
      const up = await cl.storage.from(BUCKET).upload(path, file, { upsert: false, contentType: type });
      if (up && up.error) throw up.error;
    } catch(e){ console.warn('[VN brand] upload', e); toast('The file didn’t upload. Try again in a moment'); return false; }
    const all = allFiles();
    all.push({ id: 'BF' + Date.now().toString(36), kind, name: String(file.name).slice(0, 120), path, type, size: file.size, at: new Date().toISOString() });
    setFiles(all);
    return true;
  }
  async function download(f){
    const cl = sbc(); if (!cl) { toast('Sign in to download'); return; }
    try {
      const r = await cl.storage.from(BUCKET).createSignedUrl(f.path, 600, { download: f.name });
      const url = r && r.data && r.data.signedUrl; if (!url) throw new Error('no link');
      const a = document.createElement('a'); a.href = url; a.rel = 'noopener'; a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
    } catch(e){ console.warn('[VN brand] download', e); toast('The file didn’t download. Try again in a moment'); }
  }
  function removeFile(id, again){
    const before = allFiles(), i = before.findIndex(x => x && x.id === id); if (i < 0) return;
    const name = before[i].name;
    const next = before.map(x => x && x.id === id ? Object.assign({}, x, { removed: true }) : x);
    setFiles(next); again(); VN.schedule();
    if (VN.undoBar) VN.undoBar('Removed ' + clip(name, 40), () => { setFiles(allFiles().map(x => x && x.id === id ? Object.assign({}, x, { removed: false }) : x)); again(); });
  }
  function fileList(kind, box){
    const fs = files(kind);
    box.innerHTML = (fs.length ? '<div class="vn-list vn-br-files">' + fs.map(f => '<div class="vn-row vn-br-file" data-id="' + esc(f.id) + '">'
        + '<span class="vn-br-km"><span class="vn-br-kt">' + esc(f.name) + '</span><small>' + esc(size(+f.size || 0)) + '</small></span>'
        + '<button type="button" class="vn-br-pill" data-act="get">Download</button><button type="button" class="vn-dots vn-br-fmore" data-act="more" aria-label="More">…</button></div>').join('') + '</div>' : '')
      + '<label class="vn-br-add"><input type="file" accept="' + ACCEPT[kind] + '" hidden><span>' + (fs.length ? 'Add another file' : (kind === 'logo' ? 'Add a logo file' : 'Add a font file')) + '</span></label>';
    const again = () => fileList(kind, box);
    box.onclick = (ev) => {
      const b = ev.target.closest('[data-act]'); if (!b) return;
      const f = files(kind).find(x => x.id === b.closest('.vn-br-file').dataset.id); if (!f) return;
      if (b.dataset.act === 'get') download(f);
      else VN.menu(b, [{ label: 'Download', run: () => download(f) }, { label: 'Remove', run: () => removeFile(f.id, again) }]);
    };
    const inp = box.querySelector('input[type=file]');
    inp.onchange = async () => {
      const list = Array.from(inp.files || []); if (!list.length) return;
      const lab = box.querySelector('.vn-br-add span'); if (lab) lab.textContent = 'Uploading…';
      let n = 0; for (const f of list) { if (await upload(kind, f)) n++; }
      if (n) toast(n === 1 ? 'File kept' : n + ' files kept');
      again(); VN.schedule();
    };
  }
  function kitSheet(title, kind, re, newTitle, label, ph, usedKey, rows){
    const b = blurb(re);
    const body = sheet(title, '<div class="vn-br-f"><span>Files</span><div class="vn-br-fbox"></div></div>'
      + fld('vbr-blurb', label, b ? b.text : '', { rows: rows || 3, ph: ph }) + usedLine(usedKey),
      (bd) => saveBlurb(b, newTitle, v(bd, 'vbr-blurb')));
    fileList(kind, body.querySelector('.vn-br-fbox'));
  }
  /* ── Build 891: choose fonts, and a design system to start from ────────
     Keeter, Dec 12: "allow users to select a font from a series of choices.
     It should be easy to approach and build out design systems from it".
     A short list of free fonts (all open-licensed, served by Google Fonts,
     which the app already loads its own type from), loaded only while a
     sheet or the home shows them. Choices are new optional text fields in
     brPrefs: fontHead, fontBody, typeScale, colText, colBg, colAccent.
     veniaBrandSystem() hands the whole system to any module, and "Copy as
     CSS" gives it to a web designer or developer. */
  const FONTS = [
    ['Inter', 'sans'], ['DM Sans', 'sans'], ['Manrope', 'sans'], ['Work Sans', 'sans'], ['Space Grotesk', 'sans'], ['IBM Plex Sans', 'sans'],
    ['Fraunces', 'serif'], ['Playfair Display', 'serif'], ['Cormorant Garamond', 'serif'], ['Libre Caslon Text', 'serif'], ['DM Serif Display', 'serif'], ['Source Serif 4', 'serif'],
    ['IBM Plex Mono', 'mono'], ['JetBrains Mono', 'mono']
  ];
  const PAIRS = [['Quiet', 'Manrope', 'Manrope'], ['Classic', 'Cormorant Garamond', 'Inter'], ['Editorial', 'Playfair Display', 'Source Serif 4'],
    ['Warm', 'Fraunces', 'DM Sans'], ['Modern', 'Space Grotesk', 'Inter'], ['Technical', 'IBM Plex Sans', 'IBM Plex Mono']];
  const SCALES = { compact: ['Compact', 1.2], standard: ['Standard', 1.25], bold: ['Bold', 1.333] };
  const kindOf = (f) => (FONTS.find(x => x[0] === f) || [f, 'sans'])[1];
  const stack = (f) => f ? "'" + String(f).replace(/['\\]/g, '') + "', " + (kindOf(f) === 'serif' ? 'Georgia, serif' : kindOf(f) === 'mono' ? 'ui-monospace, monospace' : 'system-ui, sans-serif') : 'inherit';
  const loaded = new Set();
  function loadFonts(list){
    const want = [...new Set(list.filter(f => f && FONTS.some(x => x[0] === f) && !loaded.has(f)))];
    if (!want.length) return;
    want.forEach(f => loaded.add(f));
    const l = document.createElement('link'); l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?' + want.map(f => 'family=' + f.replace(/ /g, '+') + ':wght@400;600').join('&') + '&display=swap';
    document.head.appendChild(l);
  }
  function system(){
    const p = prefs(), sc = SCALES[p.typeScale] ? p.typeScale : 'standard', r = SCALES[sc][1], base = 16;
    const size = (n) => Math.round(base * Math.pow(r, n));
    const out = { fonts: { heading: val(p.fontHead), body: val(p.fontBody) }, scale: sc, ratio: r,
      sizes: { h1: size(4), h2: size(3), h3: size(2), h4: size(1), body: base, small: Math.round(base / r) },
      colours: { text: val(p.colText), background: val(p.colBg), accent: val(p.colAccent) } };
    const css = [':root {'];
    if (out.fonts.heading) css.push('  --font-heading: ' + stack(out.fonts.heading) + ';');
    if (out.fonts.body) css.push('  --font-body: ' + stack(out.fonts.body) + ';');
    Object.keys(out.sizes).forEach(k => css.push('  --size-' + k + ': ' + out.sizes[k] + 'px;'));
    Object.keys(out.colours).forEach(k => { if (out.colours[k]) css.push('  --colour-' + k + ': ' + out.colours[k] + ';'); });
    css.push('}');
    out.css = css.join('\n');
    return out;
  }
  window.veniaBrandSystem = () => safe(system, null);
  function fontPicker(id, cur){
    return '<div class="vn-br-fpick" id="' + id + '" role="listbox">' + FONTS.map(f => '<button type="button" class="vn-br-fopt' + (f[0] === cur ? ' on' : '') + '" data-f="' + esc(f[0]) + '" role="option" aria-selected="' + (f[0] === cur) + '" style="font-family:' + esc(stack(f[0])) + '">' + esc(f[0]) + '</button>').join('') + '</div>';
  }
  function previewHTML(head, body, sys){
    const p = prefs(), c = sys.colours;
    const name = bizName() || 'Your brand', line = val(p.oneliner) || 'One sentence that says what you make or do.';
    return '<div class="vn-br-pv" style="' + (c.background ? 'background:' + esc(c.background) + ';' : '') + (c.text ? 'color:' + esc(c.text) + ';' : '') + '">'
      + '<div class="vn-br-pv-h" style="font-family:' + esc(stack(head)) + ';font-size:' + Math.min(sys.sizes.h2, 34) + 'px">' + esc(name) + '</div>'
      + '<div class="vn-br-pv-b" style="font-family:' + esc(stack(body)) + '">' + esc(clip(line, 140)) + '</div>'
      + (c.accent ? '<span class="vn-br-pv-a" style="background:' + esc(c.accent) + '"></span>' : '') + '</div>';
  }
  function sheetFonts(){
    const p = prefs(), b = blurb(FONT);
    let head = val(p.fontHead), body = val(p.fontBody);
    loadFonts(FONTS.map(f => f[0]));
    const bd = sheet('Fonts',
      '<div class="vn-br-f"><span>Start from a pairing</span><div class="vn-br-pairs">' + PAIRS.map((x, i) => '<button type="button" class="vn-br-pill" data-pair="' + i + '">' + esc(x[0]) + '</button>').join('') + '</div></div>'
      + '<div class="vn-br-prevslot"></div>'
      + '<div class="vn-br-f"><span>Headings</span>' + fontPicker('vbr-fh', head) + '</div>'
      + '<div class="vn-br-f"><span>Body text</span>' + fontPicker('vbr-fb', body) + '</div>'
      + '<div class="vn-br-f"><span>Your own font files</span><div class="vn-br-fbox"></div></div>'
      + fld('vbr-blurb', 'Notes, like where each font is used', b ? b.text : '', { rows: 2, ph: 'Headings in caps, body at 16px' }) + usedLine('fonts'),
      (x) => { const a = savePrefs({ fontHead: head, fontBody: body }); const c = saveBlurb(b, 'Fonts', v(x, 'vbr-blurb')); return a || c; });
    const slot = bd.querySelector('.vn-br-prevslot');
    const paint = () => {
      slot.innerHTML = previewHTML(head, body, system());
      [['#vbr-fh', head], ['#vbr-fb', body]].forEach(([sel, cur]) => bd.querySelectorAll(sel + ' .vn-br-fopt').forEach(o => { const on = o.dataset.f === cur; o.classList.toggle('on', on); o.setAttribute('aria-selected', String(on)); }));
    };
    bd.addEventListener('click', ev => {
      const pr = ev.target.closest('[data-pair]'), op = ev.target.closest('.vn-br-fopt');
      if (pr) { const x = PAIRS[+pr.dataset.pair]; head = x[1]; body = x[2]; paint(); }
      else if (op) { if (op.parentElement.id === 'vbr-fh') head = op.dataset.f; else body = op.dataset.f; paint(); }
    });
    paint();
    fileList('font', bd.querySelector('.vn-br-fbox'));
  }
  function sheetSystem(){
    const p = prefs(), cs = colours().filter(c => c.code || c.fill);
    let pick = { text: val(p.colText), background: val(p.colBg), accent: val(p.colAccent) }, sc = SCALES[p.typeScale] ? p.typeScale : 'standard';
    const sys = system(); loadFonts([sys.fonts.heading, sys.fonts.body]);
    const roleRow = (k, label) => '<div class="vn-br-f"><span>' + esc(label) + '</span><div class="vn-br-roles" data-role="' + k + '">'
      + (cs.length ? cs.map(c => { const code = c.code || c.fill; return '<button type="button" class="vn-br-role' + (pick[k] && pick[k].toLowerCase() === String(code).toLowerCase() ? ' on' : '') + '" data-c="' + esc(code) + '" title="' + esc(c.name) + '"><span class="vn-br-chip" style="background:' + esc(c.fill || code) + '"></span>' + esc(clip(c.name, 14)) + '</button>'; }).join('')
        : '<span class="vn-br-none">Add your colours first</span>') + '</div></div>';
    const bd = sheet('Design system',
      '<div class="vn-br-prevslot"></div>'
      + roleRow('text', 'Text colour') + roleRow('background', 'Background') + roleRow('accent', 'Accent, for buttons and links')
      + '<div class="vn-br-f"><span>Type sizes</span><div class="vn-br-pairs" data-scale>' + Object.keys(SCALES).map(k => '<button type="button" class="vn-br-pill' + (k === sc ? ' on' : '') + '" data-s="' + k + '">' + SCALES[k][0] + '</button>').join('') + '</div><small class="vn-br-sizes"></small></div>'
      + '<p class="vn-br-used">Fonts are chosen in Fonts. Other modules and Enigma read this system, and Copy as CSS hands it to a web designer.</p>',
      () => savePrefs({ colText: pick.text, colBg: pick.background, colAccent: pick.accent, typeScale: sc }),
      [{ label: 'Copy as CSS', run: () => { const css = system().css; try { navigator.clipboard.writeText(css).then(() => toast('Copied')); } catch(e){} } },
       { label: 'Choose fonts', run: () => sheetFonts() }]);
    const paint = () => {
      const r = SCALES[sc][1], sz = [4, 3, 2, 1].map(n => Math.round(16 * Math.pow(r, n)));
      const s2 = system(); s2.colours = pick; s2.sizes.h2 = sz[1];
      bd.querySelector('.vn-br-prevslot').innerHTML = previewHTML(s2.fonts.heading, s2.fonts.body, s2);
      bd.querySelector('.vn-br-sizes').textContent = 'Headings ' + sz.join(', ') + ' · body 16 · small ' + Math.round(16 / r) + ' (pixels)';
      bd.querySelectorAll('[data-role]').forEach(g => g.querySelectorAll('.vn-br-role').forEach(b => b.classList.toggle('on', !!pick[g.dataset.role] && pick[g.dataset.role].toLowerCase() === b.dataset.c.toLowerCase())));
      bd.querySelectorAll('[data-s]').forEach(b => b.classList.toggle('on', b.dataset.s === sc));
    };
    bd.addEventListener('click', ev => {
      const r = ev.target.closest('.vn-br-role'), s = ev.target.closest('[data-s]');
      if (r) { const k = r.parentElement.dataset.role; pick[k] = pick[k] === r.dataset.c ? '' : r.dataset.c; paint(); }
      else if (s) { sc = s.dataset.s; paint(); }
    });
    paint();
  }
  const sheetLogo = () => kitSheet('Logo', 'logo', LOGO, 'Logo', 'Notes, like where the full set lives', 'A link or a folder', 'logo', 2);
  function sheetDesc(){
    const db = descBlurb();
    sheet('Description', fld('vbr-desc', 'The paragraph about your brand', db ? db.text : '', { rows: 7, ph: 'Who you are, what you make and why, in a short paragraph' }) + usedLine('desc'),
      (body) => saveBlurb(db, 'Brand Description', v(body, 'vbr-desc')));
  }
  function sheetLook(){
    const p = prefs();
    sheet('Look and feel',
      fld('vbr-aesthetic', 'Look and feel', p.aesthetic, { ph: 'A few words, like quiet, textured, bright' })
      + fld('vbr-refs', 'References', p.refs, { ph: 'Brands, artists, films or places you look to' })
      + usedLine('look'),
      (body) => savePrefs({ aesthetic: v(body, 'vbr-aesthetic'), refs: v(body, 'vbr-refs') }));
  }
  function sheetVoice(){
    const td = toneDoc(), t = tone();
    const ap = Array.isArray(t.approved) ? t.approved.length : 0, av = Array.isArray(t.avoid) ? t.avoid.length : 0;
    const state = td ? 'Your tone document is in use for every draft.' : 'Drafts use the built-in voice until you add your own on Voice.';
    sheet('Voice',
      fld('vbr-voice', 'Your voice in three words', prefs().voice, { ph: 'Like calm, exact, warm' })
      + '<p class="vn-br-used">' + esc(state) + (ap || av ? ' ' + esc(ap + ' words to use, ' + av + ' to avoid.') : '') + '</p>'
      + usedLine('voice'),
      (body) => savePrefs({ voice: v(body, 'vbr-voice') }),
      [{ label: 'Words to use and avoid', run: () => toRow('words') }, { label: 'Open Voice', run: () => { VN.closeSheet(); VN.clickNav('br', "'tone'"); VN.schedule(); } }]);
  }
  const SHEET = { who: () => sheetWho(), colours: sheetColours, fonts: sheetFonts, system: sheetSystem, logo: sheetLogo, look: sheetLook, voice: sheetVoice, desc: sheetDesc };

  /* ── the home page ────────────────────────────────────────────────────── */
  /* Build 889: once the kit is complete, one small prompt that keeps the
     brand looked after, a different one each week (no storage). */
  const CARE = [
    { k: 'who', text: 'Does your one-liner still say what you make?', sub: 'Brands drift. Read it once with this season’s work in mind.', label: 'Read it' },
    { k: 'desc', text: 'Read your description as an editor would', sub: 'It goes in the press kit. Is anything in it out of date?', label: 'Read it' },
    { k: 'words', text: 'Any new words to use or avoid?', sub: 'Add the ones you caught yourself or Enigma using this week.', label: 'Open words' },
    { k: 'colours', text: 'Check your colours against your newest work', sub: 'Add a colour you keep using, or retire one you don’t.', label: 'Open colours' }
  ];
  const weekNo = () => Math.floor((Date.now() / 86400000 + 3) / 7);
  function careHTML(){
    const c = CARE[weekNo() % CARE.length];
    return '<div class="vn-br-next vn-br-care"><div class="vn-br-next-t"><span>Your kit is complete · this week</span><b>' + esc(c.text) + '</b><small>' + esc(c.sub) + '</small></div>'
      + '<button type="button" class="vn-br-next-b vn-br-next-q" data-go="care" data-care="' + c.k + '">' + esc(c.label) + '</button></div>';
  }
  function nextHTML(all){
    const n = all.find(x => !x.done);
    all = all.filter(x => !x.setup);
    const done = all.filter(x => x.done).length;
    if (!n) return careHTML();
    const bar = '<span class="vn-br-bar" aria-hidden="true"><i style="width:' + Math.round(done / all.length * 100) + '%"></i></span>';
    return '<div class="vn-br-next"><div class="vn-br-next-t"><span>' + (done === 0 ? 'Start your brand kit' : done + ' of ' + all.length + ' in place') + '</span>'
      + '<b>' + esc(n.text) + '</b><small>' + esc(n.sub) + '</small>' + bar + '</div>'
      + '<button type="button" class="vn-br-next-b" data-go="next">' + esc(n.label) + '</button></div>';
  }
  const none = (s) => '<span class="vn-br-none">' + esc(s || 'Not added yet') + '</span>';
  function row(key, title, value, empty){
    return '<button type="button" class="vn-row vn-br-krow vn-g-row' + (empty ? ' vn-br-kempty' : '') + '" data-go="' + key + '">'
      + '<span class="vn-br-km"><span class="vn-br-kt">' + esc(title) + '</span><span class="vn-br-kv">' + value + '</span><small>' + esc(USED[key]) + '</small></span>'
      + '<span class="vn-br-chev" aria-hidden="true">›</span></button>';
  }
  // Build 891: the chosen pair, each name in its own face.
  const fontsLine = (p) => [...new Set([val(p.fontHead), val(p.fontBody)].filter(Boolean))].map(f => '<span style="font-family:' + esc(stack(f)) + '">' + esc(f) + '</span>').join(' / ');
  function systemMini(p){
    const sys = system(); loadFonts([sys.fonts.heading, sys.fonts.body]);
    if (!(sys.fonts.heading || sys.colours.text || sys.colours.accent)) return '<span class="vn-br-none">Pick fonts and colour roles to start one</span>';
    return previewHTML(sys.fonts.heading, sys.fonts.body, sys);
  }
  const withFiles = (text, n) => [text, n ? esc(plural(n, 'file')) : ''].filter(Boolean).join(' · ');
  function homeHTML(){
    const all = parts(), p = prefs(), t = tone(), cs = colours(), fb = blurb(FONT), lb = blurb(LOGO), db = descBlurb(), td = toneDoc();
    const nm = bizName();
    const hero = '<button type="button" class="vn-br-hero" data-go="who">'
      + '<span class="vn-br-hero-n">' + esc(nm || 'Your brand') + '</span>'
      + (val(p.oneliner) ? '<span class="vn-br-hero-l">' + esc(clip(p.oneliner, 160)) + '</span>' : '<span class="vn-br-hero-l vn-br-none">Add the sentence that says what you make or do</span>')
      + (val(p.customer) ? '<span class="vn-br-hero-f">For ' + esc(clip(p.customer, 120)) + '</span>' : '')
      + '<small>' + esc(USED.who) + '</small></button>';
    const lines = (s, n) => esc(val(s).split(/\n+/).map(x => x.trim()).filter(Boolean).slice(0, n).join(' · '));
    const ap = Array.isArray(t.approved) ? t.approved.length : 0, av = Array.isArray(t.avoid) ? t.avoid.length : 0;
    const voiceV = val(p.voice) ? esc(clip(p.voice, 60)) + (td ? ' · tone document in use' : '') : td ? 'Tone document in use' : (ap || av) ? esc(ap + ' words to use · ' + av + ' to avoid') : '';
    const look = [val(p.aesthetic), val(p.refs)].filter(Boolean).join(' · ');
    const dtext = db && val(db.text);
    return hero + nextHTML(all)
      + '<div class="vn-br-sec">Your kit</div>'
      + '<div class="vn-list vn-br-klist">'
      + row('colours', 'Colours', cs.length ? swatchHTML(cs.slice(0, 6)) : none(), !cs.length)
      + row('fonts', 'Fonts', withFiles(fontsLine(p) || (fb && val(fb.text) ? lines(fb.text, 3) : ''), files('font').length) || none(), !fontsLine(p) && !(fb && val(fb.text)) && !files('font').length)
      + row('system', 'Design system', systemMini(p), !(val(p.fontHead) || val(p.colText) || val(p.colAccent)))
      + row('logo', 'Logo', withFiles(lb && val(lb.text) ? lines(lb.text, 2) : '', files('logo').length) || none(), !(lb && val(lb.text)) && !files('logo').length)
      + row('look', 'Look and feel', look ? esc(clip(look, 120)) : none(), !look)
      + row('voice', 'Voice', voiceV || none(), !voiceV)
      + row('desc', 'Description', dtext ? esc(clip(dtext, 140)) : none(), !dtext)
      + '</div>';
  }
  function kit(c){
    let k = $(':scope > .vn-br-kit', c);
    if (!k) {
      k = document.createElement('div'); k.className = 'vn-br-kit';
      k.addEventListener('click', ev => {
        const b = ev.target.closest('[data-go]'); if (!b) return;
        const g = b.dataset.go;
        if (g === 'next') { const n = parts().find(x => !x.done); if (n) n.go(); }
        else if (g === 'care') { const k = b.dataset.care; if (k === 'words') toRow('words'); else if (SHEET[k]) SHEET[k](); }
        else if (SHEET[g]) SHEET[g]();
        VN.schedule();
      });
      c.insertBefore(k, c.firstChild);
    } else if (c.firstElementChild !== k) c.insertBefore(k, c.firstChild);
    const h = homeHTML();
    if (k.__sig !== h) { k.__sig = h; k.innerHTML = h; }
  }
  /* Rule 6: hold a kit row for the same short menu on every list. These rows
     have no order and no "finished" or "later", so they don't drag or swipe. */
  function copyText(key){
    const p = prefs(), fb = blurb(FONT), lb = blurb(LOGO), db = descBlurb();
    const t = key === 'system' ? system().css : key === 'colours' ? palJoin(palLines(p.palette)) : key === 'fonts' ? (fb && fb.text) : key === 'logo' ? (lb && lb.text) : key === 'look' ? [p.aesthetic, p.refs].filter(x => val(x)).join('\n') : key === 'voice' ? p.voice : key === 'desc' ? (db && db.text) : '';
    return val(t);
  }
  /* gestures.js loads after this file, so the list registers on first paint. */
  let gRegd = false;
  function regGestures(){
    if (gRegd || !VN.gestures || !VN.gestures.register) return;
    gRegd = true;
    VN.gestures.register({
      row: (el) => el.closest && el.closest('#cp-screen-br .vn-br-krow'),
      id: (r) => r.dataset.go,
      menu: (r) => {
        const k = r.dataset.go, t = copyText(k), items = [{ label: 'Open', run: () => SHEET[k] && SHEET[k]() }];
        if (t) items.push({ label: 'Copy', run: () => { try { navigator.clipboard.writeText(t).then(() => toast('Copied')); } catch(e){} } });
        return items;
      }
    });
  }

  /* ── Voice: the folded rows (Build 758) and a truthful status line ───── */
  function brBlocks(c){
    const kids = [...c.children].filter(k => !k.classList.contains('vn-br-row') && !k.classList.contains('vn-br-health') && !k.classList.contains('vn-br-check'));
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
  }
  /* Build 889: paste any text and see what's off-voice, before it goes out.
     The same words the tone guard watches (your words to avoid and the
     built-in list), all of them, whatever the guard's sensitivity; then one
     tap asks Enigma to rewrite it in your voice. Nothing is saved. */
  function avoidHits(text){
    const t = String(text || ''); if (!t.trim()) return [];
    const own = safe(() => (tone().avoid || []).map(x => String(x).trim().toLowerCase()).filter(Boolean), []);
    const house = safe(() => (window.VENIA_AVOID || []).map(x => String(x).toLowerCase()), []);
    const seen = {}, hits = [];
    own.concat(house).forEach(k => {
      if (!k || seen[k]) return; seen[k] = 1;
      const re = new RegExp('(^|[^a-z0-9-])' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z0-9-]|$)', 'i');
      if (re.test(t)) hits.push(k);
    });
    return hits;
  }
  function checkBox(c){
    let box = $(':scope > .vn-br-check', c);
    if (!box) {
      box = document.createElement('div'); box.className = 'vn-br-check';
      box.innerHTML = '<div class="vn-br-check-h">Check your copy</div>'
        + '<textarea class="vn-br-in" rows="3" placeholder="Paste a caption, email or product description"></textarea>'
        + '<div class="vn-br-check-r" aria-live="polite"></div>'
        + '<div class="vn-br-check-b"><button type="button" class="vn-br-pill" data-act="check">Check</button><button type="button" class="vn-br-pill" data-act="rewrite">Rewrite with Enigma</button></div>';
      const ta = $('textarea', box), out = $('.vn-br-check-r', box);
      box.addEventListener('click', ev => {
        const b = ev.target.closest('[data-act]'); if (!b) return;
        const t = ta.value.trim();
        if (!t) { out.textContent = 'Paste some text first.'; return; }
        if (b.dataset.act === 'check') {
          const h = avoidHits(t);
          out.textContent = h.length ? 'Words to avoid: ' + h.join(', ') + '.' : 'No words to avoid found.';
          setCls(out, 'warn', h.length > 0);
        } else VN.askEnigma('Rewrite this in our brand voice, keeping every fact as it is:\n\n' + t);
      });
      c.insertBefore(box, c.firstChild);
    } else if (c.firstElementChild !== box) c.insertBefore(box, c.firstChild);
  }
  function voice(sc, c){
    checkBox(c);
    const b = brBlocks(c);
    if (b.intro) {
      setCls(b.intro, 'vn-br-intro', true);
      let hl = b.intro.previousElementSibling;
      if (!hl || !hl.classList.contains('vn-br-health')) {
        hl = document.createElement('div'); hl.className = 'vn-br-health';
        hl.innerHTML = '<span class="vn-br-dot" aria-hidden="true"></span><span class="vn-br-ht"></span><span class="vn-br-acts"></span>';
        hl.addEventListener('click', ev => { const a = ev.target.closest('[data-oc]'); if (!a) return; const t = classicBtn(b.intro.isConnected ? b.intro : brBlocks(content(sc)).intro, a.dataset.oc); if (t) t.click(); VN.schedule(); });
        b.intro.insertAdjacentElement('beforebegin', hl);
      }
      const installed = safe(() => !!window.veniaToneDoc(), !!classicBtn(b.intro, 'brEditToneDoc'));
      const bad = $$('span', b.intro).find(x => /●/.test(txt(x)) && /not/i.test(txt(x)));
      const rest = bad && bad.nextElementSibling;
      const why = txt(rest).replace(/^—\s*/, '');
      let line, state;
      const venia = safe(() => typeof window.veniaIsVenia !== 'function' || window.veniaIsVenia(), true);
      // Build 890: another brand writes its own tone document (Edit); VENIA's install is VENIA's.
      if (!installed) { line = venia ? 'You are using the built-in voice. Install the tone system to make it your own.' : 'Drafts use a plain built-in voice. Write your own tone document with Edit.'; state = 'base'; }
      else if (bad && /empty/i.test(why)) { line = 'Your tone document is empty, so drafts use the built-in voice.'; state = 'warn'; }
      else if (bad) { line = (txt(bad).replace(/^●\s*/, '').replace(/\bNOT\b/, 'not') + ': ' + why).trim(); state = 'warn'; }
      else { line = 'Your tone document is in use. Every draft writes with it.'; state = 'ok'; }
      setTxt($('.vn-br-ht', hl), line.charAt(0).toUpperCase() + line.slice(1));
      setCls(hl, 'warn', state === 'warn'); setCls(hl, 'base', state === 'base');
      const acts = $('.vn-br-acts', hl);
      const others = $$('button[onclick]', b.intro).filter(x => !/brEditToneDoc/.test(x.getAttribute('onclick')) && (venia || !/brInstallVeniaTone/.test(x.getAttribute('onclick'))));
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
    const rows = $$(':scope > .vn-br-row', c);
    rows.forEach((r, i) => { setCls(r, 'first', i === 0); setCls(r, 'last', i === rows.length - 1); });
  }

  /* ── Identity: plain labels on the classic form (text only) ──────────── */
  const LABEL = {
    'brp-oneliner': 'One-line description', 'brp-customer': 'Who it is for', 'brp-manifesto': 'What you stand for',
    'brp-aesthetic': 'Look and feel', 'brp-palette': 'Colours, by name or code', 'brp-refs': 'References (brands, artists, films)',
    'brp-voice': 'Your voice in three words', 'brp-agentNotes': 'Anything else the assistant should know'
  };
  const CARD = { 'Brand Identity': 'About the brand', 'Visual Direction': 'Look', 'Voice Character': 'Voice' };
  function identity(c){
    Object.keys(LABEL).forEach(id => { const i = document.getElementById(id); const l = i && i.previousElementSibling; if (l && l.classList.contains('ag-pref-label')) setTxt(l, LABEL[id]); });
    $$('.ag-pref-card-title', c).forEach(t => { const w = CARD[txt(t)]; if (w) setTxt(t, w); });
    // Build 826: Save and Cancel only once something changed.
    const save = classicBtn(c, 'brSavePrefs'), row = save && save.parentElement;
    if (row && !row.classList.contains('vn-br-saverow')) {
      row.classList.add('vn-br-saverow');
      const form = row.parentElement;
      const mark = () => { if (!row.classList.contains('vn-br-dirty')) { setCls(row, 'vn-br-dirty', true); VN.schedule(); } };
      if (form && !form.__vnDirty) { form.__vnDirty = true; form.addEventListener('input', mark); form.addEventListener('change', mark); }
      // Once saved, the title's Save goes until the next change.
      save.addEventListener('click', () => setTimeout(() => { setCls(row, 'vn-br-dirty', false); VN.schedule(); }, 0));
    }
    const ptr = classicBtn(c, "agNavGo('br','tone')"), pl = ptr && ptr.parentElement;
    if (pl && !pl.classList.contains('vn-br-off')) pl.classList.add('vn-br-off');
  }

  /* ── Library: a way in when it is empty, one heading ─────────────────── */
  function library(c){
    const nDocs = docs().length;
    setCls(c, 'vn-br-fewdocs', nDocs < 6);
    let top = $(':scope > .vn-br-libtop', c);
    // Build 826: with documents saved, the list is the page; drafting is in "…".
    if (nDocs) { if (top) top.remove(); return; }
    if (!top) {
      top = document.createElement('div'); top.className = 'vn-br-libtop';
      top.innerHTML = '<span class="vn-br-libt"></span><button type="button" class="vn-br-pill">Draft with Enigma</button>';
      $('button', top).addEventListener('click', () => VN.askEnigma('Draft our brand guidelines (colours, fonts, logo use and voice) and save them to the Brand library.'));
      c.insertBefore(top, c.firstChild);
    } else if (c.firstElementChild !== top) c.insertBefore(top, c.firstChild);
    const n = docs().length;
    setTxt($('.vn-br-libt', top), n ? plural(n, 'document') + ' saved. Guidelines, briefs and notes the assistant writes land here.' : 'Guidelines, briefs and notes the assistant writes land here. Ask it to draft your brand guidelines to start.');
  }

  /* Title-bar words, read from the classic buttons in "…". */
  function barWords(sc){
    $$('.ag-actions > button', sc).forEach(b => {
      if (b.children.length) return;
      const t = b.textContent, w = t === 'Brand Check' ? 'Brand check' : t === '+ New Board' ? '+ New board' : t;
      if (w !== t) b.textContent = w;
    });
  }

  function brAfter(sc){
    watch(); regGestures();
    const s = section();
    if (sc.dataset.vnBr !== s) sc.dataset.vnBr = s;
    barWords(sc);
    const c = content(sc); if (!c) return;
    if (s === 'overview') kit(c);
    else if (s === 'tone') voice(sc, c);
    else if (s === 'br-prefs') identity(c);
    else if (s === 'library') library(c);
  }

  /* The two assistant prompts the Overview cards sent (agentSend with the
     app's own prompt text), kept in "…". */
  function prompt(title){
    try { const w = (typeof WORKFLOWS !== 'undefined' && WORKFLOWS.br && WORKFLOWS.br[title]) || title; if (typeof window.agentSend === 'function') window.agentSend('br', w); } catch(e){}
  }
  const onTone = () => section() === 'tone';
  VN.module('br', {
    title: 'Brand',
    // Build 886: Kit and Identity are one page; the full form is in "…".
    views: [
      { label: 'Brand', nav: "'overview'" },
      { label: 'Voice', nav: "'tone'" },
      { label: 'Library', nav: "'library'" }
    ],
    more: [
      { label: 'All identity fields', nav: "'br-prefs'" },
      { label: 'Competitors', nav: 'brShowWatch' },
      '-',
      { head: 'Ask the assistant' },
      { label: 'Check copy for tone', go: () => prompt('Tone Review') },
      { label: 'Update the guidelines', go: () => prompt('Guidelines Update') },
      { label: 'Draft brand guidelines', go: () => VN.askEnigma('Draft our brand guidelines (colours, fonts, logo use and voice) and save them to the Brand library.') }
    ],
    home(){ setTimeout(() => { if (section() !== 'overview') VN.clickNav('br', "'overview'"); VN.schedule(); }, 120); },
    primary: (act, btns) => {
      if (onTone()) {
        const c = content(SC());
        const t = c && classicBtn(c, 'brEditToneDoc');
        return ownPrimary(act, 'vn-br-edit', 'Edit', t);
      }
      ownPrimary(act, 'vn-br-edit', '', null);
      // Build 826: Identity's Save sits in the title once something changed.
      if (section() === 'br-prefs') {
        const c = content(SC()), sv = c && classicBtn(c, 'brSavePrefs'), dirty = !!(sv && sv.parentElement && sv.parentElement.classList.contains('vn-br-dirty'));
        return ownPrimary(act, 'vn-br-save', 'Save', dirty ? sv : null);
      }
      ownPrimary(act, 'vn-br-save', '', null);
      return null;
    },
    after: (sc) => { if (sc) brAfter(sc); }
  });
})();
