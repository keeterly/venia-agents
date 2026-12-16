/* Build 856: the last four pages that still looked classic, in the new
   design. Keeter, Dec 12: "Build both" (restyle the pages that still look
   classic, after "Default for everyone" made the new design the default).
   They open from Product's "…" under Connections and templates:
     · Activity log: what changed, newest first, grouped by day, times only;
       a search; 50 at a time. "Clear the log" moved into "…" (it still asks).
     · Drive and integrations (Google Drive): one row each for the Google
       account, the picker key and the upload folder; ONE black button, the
       first thing still missing (else Upload a file); the setup steps sit
       behind ⓘ; Test the picker in "…".
     · CLO3D (only while CLO Connect is off, Build 1013): a list, not a wall of empty "No CLO3D file" tiles. Linked files
       first, then the rest; tap a product opens it (as before); "…" on a row
       links or updates the file and adds the render picture.
     · Care label: one title, the explanation behind ⓘ, one column on a phone,
       the preview beside the fields on a computer, sentence-case labels.
   (SKUs already became Production's Stock tab in Build 799.)
   Presentation only: every button calls the classic handler it called
   before (linkClo, cloUploadThumb, clearActivity, driveChooseFolder,
   driveUploadFromInput, careDefaultsSet ...). Nothing here writes data
   itself. The classic design is unchanged. Rule from 829: nothing here
   touches document.body at load. */
(function(){
  if (window.__vnConnections) return; window.__vnConnections = true;
  const H = document.documentElement;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const on = () => H.classList.contains('vn-on');
  const fn = n => typeof window[n] === 'function' ? window[n] : null;
  const ST = () => window.STATE || {};
  const VNx = () => window.VN || null;
  /* Text of a classic log line, without its markup (some lines carry tags). */
  const plain = (html) => { try { return new DOMParser().parseFromString(String(html == null ? '' : html), 'text/html').body.textContent || ''; } catch(e){ return String(html || ''); } };

  /* ── a page head: title, one line, ⓘ, "…" ─────────────────────────────── */
  function head(page, key, title, sub, info, more){
    let h = $(':scope > .vn-cx-head', page);
    if (!h) { h = document.createElement('div'); h.className = 'vn-cx-head'; page.insertBefore(h, page.firstChild); }
    const sig = key + '|' + title + '|' + sub + '|' + (more ? more.length : 0);
    if (h.__sig === sig) return h;
    h.__sig = sig;
    h.innerHTML = '<div class="vn-cx-ht"><div class="vn-cx-title">' + esc(title) + '</div>' + (sub ? '<div class="vn-cx-sub">' + esc(sub) + '</div>' : '') + '</div>'
      + '<div class="vn-cx-hb">' + (info ? '<button type="button" class="vn-cx-i" aria-label="How this works">ⓘ</button>' : '')
      + (more && more.length ? '<button type="button" class="vn-dots vn-cx-more" aria-label="More" aria-haspopup="menu">…</button>' : '') + '</div>';
    const ib = $('.vn-cx-i', h); if (ib) ib.addEventListener('click', () => { const V = VNx(); if (V) V.sheet(info.title, info.html); });
    const mb = $('.vn-cx-more', h); if (mb) mb.addEventListener('click', ev => { ev.stopPropagation(); const V = VNx(); if (V) V.menu(mb, more); });
    return h;
  }

  /* ── Activity log ──────────────────────────────────────────────────────── */
  const act = { q: '', n: 50 };
  function dayLabel(d){
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const x = new Date(d); x.setHours(0, 0, 0, 0);
    const diff = Math.round((t - x) / 864e5);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Yesterday';
    const o = { weekday: 'short', month: 'short', day: 'numeric' };
    if (x.getFullYear() !== t.getFullYear()) o.year = 'numeric';
    return x.toLocaleDateString('en-US', o);
  }
  function paintActivity(){
    const page = document.getElementById('page-activity'); if (!page) return;
    const classic = document.getElementById('activity-content'); if (classic) classic.classList.add('vn-cx-gone');
    const log = Array.isArray(ST().activityLog) ? ST().activityLog : [];
    head(page, 'activity', 'Activity log', log.length ? 'What changed, newest first' : '', null,
      log.length ? [{ label: 'Clear the log…', danger: true, run: () => { const f = fn('clearActivity'); if (f) f(); } }] : null);
    let box = $(':scope > .vn-cx-act', page);
    if (!box) {
      box = document.createElement('div'); box.className = 'vn-cx-act';
      box.innerHTML = '<input type="search" class="vn-cx-search" placeholder="Search the log" aria-label="Search the log"><div class="vn-cx-actlist"></div>';
      page.appendChild(box);
      const s = $('.vn-cx-search', box);
      s.addEventListener('input', () => { act.q = s.value.trim().toLowerCase(); act.n = 50; listActivity(box); });
    }
    const s = $('.vn-cx-search', box); if (s.value.trim().toLowerCase() !== act.q) s.value = act.q;
    s.style.display = log.length > 8 ? '' : 'none';
    listActivity(box);
  }
  function listActivity(box){
    const out = $('.vn-cx-actlist', box);
    const log = Array.isArray(ST().activityLog) ? ST().activityLog : [];
    if (!log.length) { out.innerHTML = '<div class="vn-cx-empty">Nothing has been recorded yet.</div>'; return; }
    const rows = log.map(e => ({ ts: e && e.ts, t: plain(e && e.msg) })).filter(e => !act.q || e.t.toLowerCase().indexOf(act.q) >= 0);
    if (!rows.length) { out.innerHTML = '<div class="vn-cx-empty">Nothing in the log matches “' + esc(act.q) + '”.</div>'; return; }
    const shown = rows.slice(0, act.n);
    let html = '', day = null;
    shown.forEach(e => {
      const d = e.ts ? new Date(e.ts) : null, ok = d && !isNaN(d);
      const dl = ok ? dayLabel(d) : 'Undated';
      if (dl !== day) { if (day !== null) html += '</div>'; day = dl; html += '<div class="vn-sec">' + esc(dl) + '</div><div class="vn-list">'; }
      html += '<div class="vn-row vn-cx-arow"><span class="vn-cx-at">' + esc(e.t) + '</span><span class="vn-rt">' + (ok ? esc(d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })) : '') + '</span></div>';
    });
    if (day !== null) html += '</div>';
    if (rows.length > shown.length) html += '<button type="button" class="vn-btn vn-cx-older">Show older (' + (rows.length - shown.length) + ')</button>';
    out.innerHTML = html;
    const b = $('.vn-cx-older', out); if (b) b.addEventListener('click', () => { act.n += 100; listActivity(box); });
  }

  /* ── Google Drive ──────────────────────────────────────────────────────── */
  const classicBtn = (root, re) => root ? ($$('button, label', root).find(b => re.test((b.getAttribute('onclick') || '') + ' ' + b.textContent)) || null) : null;
  function paintDrive(){
    const page = document.getElementById('page-gdrive'); if (!page) return;
    const classic = document.getElementById('gdrive-content'); if (!classic || !classic.innerHTML.trim()) return;
    classic.classList.add('vn-cx-gone');
    const g = n => { const f = fn(n); try { return f ? f() : null; } catch(e){ return null; } };
    const hasClient = !!g('googleClientId'), hasKey = !!g('driveApiKey');
    const folder = ST().driveFolder || null, hasFolder = !!(folder && folder.id);
    let gOn = true; try { if (typeof window.googleLinkedFor === 'function') gOn = !!window.googleLinkedFor('drive.file'); } catch(e){}
    const acct = ST().googleAccount || '';
    // The classic page's own controls, clicked where they are.
    const upInput = $('input[type=file]', classic);
    const cls = {
      settings: () => { const f = fn('cpGoto'); if (f) f('set'); },
      google: () => { const b = classicBtn(classic, /setGotoGoogle/); if (b) b.click(); else { const f = fn('setGotoGoogle'); if (f) f(); } },
      folder: () => { const b = classicBtn(classic, /driveChooseFolder/); if (b) b.click(); else { const f = fn('driveChooseFolder'); if (f) f(); } },
      upload: () => { if (upInput) upInput.click(); },
      test: () => { const b = classicBtn(classic, /drivePick/); if (b) b.click(); }
    };
    // ONE main button: the first thing still missing, else Upload a file.
    let main;
    if (!hasClient || !hasKey) main = { label: hasClient ? 'Add the picker key' : 'Add the Google Client ID', run: cls.settings };
    else if (!gOn) main = { label: 'Connect Google', run: cls.google };
    else if (!hasFolder) main = { label: 'Choose the folder', run: cls.folder };
    else main = { label: 'Upload a file', run: cls.upload };
    const more = [];
    if (main.run !== cls.upload && upInput) more.push({ label: 'Upload a file', run: cls.upload });
    more.push({ label: 'Test the picker', run: cls.test });
    if (hasFolder) more.push({ label: 'Change the folder', run: cls.folder });
    more.push({ label: 'Google settings', run: cls.settings });
    const ready = hasClient && hasKey && gOn && hasFolder;
    head(page, 'gdrive', 'Google Drive', ready ? 'Ready: uploads go to “' + (folder.name || 'your folder') + '”' : 'Where tech pack files are picked from and uploaded to',
      { title: 'Google Drive', html: '<p class="vn-body">You can pick files from anywhere you can see in Drive, Shared Drives included. Uploads go only to the folder chosen here, never anywhere else.</p>'
        + '<div class="vn-sec">One-time setup</div><ol class="vn-cx-ol"><li>In the Google Cloud project that has your Client ID, turn on the Google Picker API and the Drive API (APIs &amp; Services › Library).</li>'
        + '<li>Make an API key (Credentials › Create credentials › API key) and save it in Settings › Connections › Advanced.</li>'
        + '<li>Choose the Shared Drive folder here. The tech pack’s Attach link buttons then open the picker.</li></ol>' }, more);
    let box = $(':scope > .vn-cx-drive', page);
    if (!box) { box = document.createElement('div'); box.className = 'vn-cx-drive'; page.appendChild(box); }
    const row = (ok, t, sub, btn) => '<div class="vn-row vn-cx-drow' + (btn ? '' : ' vn-cx-static') + '"' + (btn ? ' data-go="' + btn + '"' : '') + '><span class="vn-cx-dot ' + (ok ? 'ok' : '') + '" aria-hidden="true">' + (ok ? '✓' : '') + '</span>'
      + '<span class="vn-cx-dt">' + esc(t) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>' + (btn ? '<span class="vn-chev">›</span>' : '') + '</div>';
    box.innerHTML = '<div class="vn-list">'
      + (hasClient ? '' : row(false, 'Google Client ID', 'Missing: add it in Settings', 'settings'))
      + row(gOn, gOn ? 'Google account' : 'Google not connected', gOn ? (acct || 'Connected') : 'Drive uses the account connected in Settings', gOn ? '' : 'google')
      + row(hasKey, 'Picker key', hasKey ? 'Added in Settings' : 'Needed to pick files from Drive', 'settings')
      + row(hasFolder, 'Upload folder', hasFolder ? (folder.name || 'Chosen') : 'Not chosen yet', 'folder')
      + '</div><div class="vn-cx-actrow"><button type="button" class="vn-pri vn-cx-main">' + esc(main.label) + '</button></div>';
    $('.vn-cx-main', box).addEventListener('click', () => main.run());
    $$('[data-go]', box).forEach(r => r.addEventListener('click', () => { const k = r.getAttribute('data-go'); if (cls[k]) cls[k](); }));
  }

  /* ── CLO3D ─────────────────────────────────────────────────────────────── */
  const clo = { f: 'all' };
  const STAT = { draft: 'Draft render', review: 'In review', approved: 'Approved' };
  function paintClo(){
    const page = document.getElementById('page-clo3d'); if (!page) return;
    // Build 1013: with CLO Connect on, this page IS CLO Connect (Build 954):
    // Get CLO plug-in, how to install it, and every version sent from CLO,
    // linked or not, with earlier typed links folded underneath. The typed-link
    // list below hid all of that in the new design; it now shows only while
    // CLO Connect is off.
    const cloOn = (() => { try { return typeof window.veniaModOn === 'function' && window.veniaModOn('cloconnect'); } catch(e){ return false; } })();
    if (cloOn) {
      page.classList.remove('vn-cx-clo');
      const old = $(':scope > .vn-cx-clolist', page); if (old) old.remove();
      head(page, 'clo3d-connect', '3D', 'Every version sent from CLO, newest first',
        { title: '3D', html: '<p class="vn-body">Get the CLO plug-in here once, add it in CLO under Plugins, and pair it with the code it shows. Each computer that runs CLO pairs once.</p>'
          + '<p class="vn-body">Everything sent from CLO is listed here, newest first: All, On a product, or Not linked yet. Each product’s own 3D row shows just its versions.</p>' }, null);
      return;
    }
    page.classList.add('vn-cx-clo');
    const styles = (ST().styles || []).filter(s => s && s.status !== 'archived');
    const linked = styles.filter(s => s.cloFile), rest = styles.filter(s => !s.cloFile);
    head(page, 'clo3d', '3D', linked.length ? linked.length + ' of ' + styles.length + ' products linked to a CLO3D file' : 'No product is linked to a CLO3D file yet',
      { title: '3D', html: '<p class="vn-body">Link a product to its CLO3D project file (.zprj), named like <b>stylename_v3.zprj</b>, from “…” on its row.</p>'
        + '<p class="vn-body">Add a render picture the same way. A file moves from Draft render to In review to Approved, and approved renders go into the tech pack alongside the materials and measurements.</p>' }, null);
    let box = $(':scope > .vn-cx-clolist', page);
    if (!box) { box = document.createElement('div'); box.className = 'vn-cx-clolist'; page.appendChild(box); }
    const seg = [['all', 'All'], ['linked', 'Linked'], ['unlinked', 'Not linked']];
    const rowH = s => {
      const st = s.cloFile ? (STAT[s.cloStatus] || 'Linked') : '';
      const meta = [s.styleId, s.cloFile || ''].filter(Boolean).join(' · ');
      return '<div class="vn-row vn-cx-crow" data-id="' + esc(s.id) + '">'
        + '<span class="vn-cx-thumb">' + (s.cloThumbUrl ? '<img src="' + esc(s.cloThumbUrl) + '" alt="" loading="lazy">' : '<span aria-hidden="true">⬡</span>') + '</span>'
        + '<span class="vn-cx-ct">' + esc(s.name || 'Untitled') + (meta ? '<small>' + esc(meta) + '</small>' : '') + '</span>'
        + (st ? '<span class="vn-rt">' + esc(st) + '</span>' : '')
        + '<button type="button" class="vn-dots vn-cx-cmore" aria-label="More for ' + esc(s.name || 'this product') + '" aria-haspopup="menu">…</button></div>';
    };
    const list = (arr, cap) => arr.length ? '<div class="vn-list">' + arr.map(rowH).join('') + '</div>' : '<div class="vn-cx-empty">' + cap + '</div>';
    // Nothing linked yet: no filter and no heading, just the products.
    if (!linked.length) clo.f = 'all';
    let body = linked.length ? '<div class="vn-cx-seg" role="tablist">' + seg.map(x => '<button type="button" role="tab" data-f="' + x[0] + '" class="' + (clo.f === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div>' : '';
    if (!linked.length) body += list(rest, 'No products yet.');
    else if (clo.f === 'linked') body += list(linked, 'No product is linked yet. Use “…” on a product to link its file.');
    else if (clo.f === 'unlinked') body += list(rest, 'Every product is linked.');
    else {
      if (linked.length) body += '<div class="vn-sec">Linked</div>' + list(linked, '');
      if (rest.length) body += '<div class="vn-sec">Not linked</div>' + list(rest, '');
    }
    box.innerHTML = body;
    $$('.vn-cx-seg [data-f]', box).forEach(b => b.addEventListener('click', () => { clo.f = b.getAttribute('data-f'); paintClo(); }));
    $$('.vn-cx-crow', box).forEach(r => {
      const id = r.getAttribute('data-id');
      r.addEventListener('click', ev => { if (ev.target.closest('.vn-cx-cmore')) return; const f = fn('openDp'); if (f) f(id); });
      $('.vn-cx-cmore', r).addEventListener('click', ev => {
        ev.stopPropagation();
        const s = (ST().styles || []).find(x => x && x.id === id) || {};
        const V = VNx(); if (!V) return;
        V.menu(ev.currentTarget, [
          { label: s.cloFile ? 'Update the CLO3D file' : 'Link a CLO3D file', run: () => { const f = fn('linkClo'); if (f) f(id); } },
          { label: s.cloThumbUrl ? 'Change the render picture' : 'Add a render picture', run: () => { const f = fn('cloUploadThumb'); if (f) f(id); } },
          { label: 'Open the product', run: () => { const f = fn('openDp'); if (f) f(id); } }
        ]);
      });
    });
  }

  /* ── Care label ────────────────────────────────────────────────────────── */
  function paintCare(){
    const page = document.getElementById('page-carelabel'); if (!page) return;
    const wrap = $$(':scope > div', page).find(d => !d.classList.contains('sec-head') && !d.classList.contains('vn-cx-head'));
    if (!wrap) return;
    head(page, 'carelabel', 'Care label', 'What every product’s care label starts with. Changes save as you go.',
      { title: 'Care label', html: '<p class="vn-body">These are the brand’s defaults for every product’s care label. A product can still set its own origin, size and symbol standard in its tech pack, under Care label and legal.</p>' }, null);
    if (wrap.__vnCx) return; wrap.__vnCx = true;
    page.classList.add('vn-cx-care'); wrap.classList.add('vn-cx-cwrap');
    const kids = Array.from(wrap.children);
    // [0] "Care Label Template" caption, [1] the explanation: both said by the head now.
    if (kids[0]) kids[0].classList.add('vn-cx-gone');
    if (kids[1]) kids[1].classList.add('vn-cx-gone');
    if (kids[2]) kids[2].classList.add('vn-cx-cgrid');
    if (kids[3]) kids[3].classList.add('vn-cx-csec');
    if (kids[4]) kids[4].classList.add('vn-cx-cgrid');
    // Labels in sentence case, said the way the rest of the app says them.
    const WORDS = { 'Brand Name': 'Brand name', 'RN Number': 'RN number', 'Default Country of Origin': 'Default country of origin',
      'Symbol Standard': 'Symbol standard', 'Default Fold': 'Default fold', 'Size Preset': 'Size preset' };
    $$('.tpl', wrap).forEach(t => { if (t.children.length === 0 && WORDS[t.textContent.trim()]) t.textContent = WORDS[t.textContent.trim()]; });
    const prev = document.getElementById('cd-preview');
    const pb = prev && prev.parentNode; if (pb) pb.classList.add('vn-cx-cprev');
  }

  /* ── when to paint ─────────────────────────────────────────────────────── */
  const PAINT = { activity: paintActivity, gdrive: paintDrive, clo3d: paintClo, carelabel: paintCare };
  function paintNow(){
    if (!on()) return;
    const p = ST().currentPage;
    try { if (PAINT[p]) PAINT[p](); } catch(e){ console.warn('[VN connections]', p, e); }
  }
  // After the classic page draws itself, draw ours over it.
  function wrapAfter(name, page){
    const f = window[name];
    if (typeof f !== 'function' || f.__vnCx) return;
    const w = function(){ const r = f.apply(this, arguments); try { if (on()) PAINT[page](); } catch(e){ console.warn('[VN connections]', name, e); } return r; };
    w.__vnCx = true; window[name] = w;
  }
  function hook(){
    wrapAfter('renderActivity', 'activity');
    wrapAfter('renderGDrivePage', 'gdrive');
    wrapAfter('renderClo3d', 'clo3d');
    wrapAfter('careDefaultsFillForm', 'carelabel');
    const g = window.goTo;
    if (typeof g === 'function' && !g.__vnCxGo) {
      const w = function(){ const r = g.apply(this, arguments); setTimeout(paintNow, 60); setTimeout(paintNow, 400); return r; };
      for (const k in g) { try { w[k] = g[k]; } catch(e){} }
      w.__vnCxGo = true; window.goTo = w;
    }
  }
  function boot(){ hook(); setTimeout(hook, 1500); setTimeout(hook, 5000); setTimeout(paintNow, 800); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  // The log changes while you look at it (a save logs a line): redraw it then.
  window.addEventListener('venia:saved', () => { if (on() && ST().currentPage === 'activity') try { paintActivity(); } catch(e){} });
})();
