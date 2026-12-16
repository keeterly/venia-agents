/* Build 793: a post's photos, in the new design.
   The post's sheet gets a Photos strip: upload straight from the device
   (several at once, or dropped onto the strip), choose from the Photos
   library, drag to change the order, remove one, and preview the post as a
   carousel you can swipe through. Uploads go to VENIA's own photo storage,
   the same place Boards and tech pack photos go, so nothing has to be in
   Drive first. Nothing is written when the sheet opens; every change is one
   tap, saved through the same Social records the classic design uses, with
   one Undo each. The classic design is unchanged. */
(function(){
  if (window.__vnSocPhotos) return; window.__vnSocPhotos = true;
  const H = document.documentElement;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const on = () => H.classList.contains('vn-on');
  const toast = (m) => { try { showToast(m); } catch(e){} };
  const ok = () => typeof mkSocialTx === 'function' && typeof mkFind === 'function' && window.STATE;
  const post = (id) => ok() ? mkFind('mkPosts', id) : null;
  const asset = (id) => ok() ? mkFind('mkAssets', id) : null;
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  function pic(a){
    if (!a) return '';
    try { if (typeof window.socDrivePic === 'function') { const u = window.socDrivePic(a); if (u) return u; } } catch(e){}
    // Build 942: a video shows its still; with none, nothing (never the video file in an <img>).
    if (a.mediaType === 'video') return a.thumbUrl || '';
    return a.thumbUrl || a.sourceUrl || '';
  }
  function ratio(){
    const g = document.getElementById('soc-grid');
    const r = (g && g.dataset.ratio) || '4:5';
    const m = /^(\d+):(\d+)$/.exec(r);
    return m ? (+m[1]) + ' / ' + (+m[2]) : '4 / 5';
  }
  const touchy = () => !!(window.matchMedia && window.matchMedia('(hover: none)').matches);
  const busy = {};            // postId -> photos still uploading

  /* ── the one write: a post's photos, in order ───────────────────────── */
  function setPhotos(id, ids, label, added){
    const p = post(id); if (!p) return false;
    if (p.status === 'published') { toast('A published post cannot be changed'); return false; }
    try {
      mkSocialTx(label, added && added.length ? ['mkAssets', 'mkPosts'] : ['mkPosts'], function(){
        (added || []).forEach(a => STATE.mkAssets.push(a));
        const q = mkFind('mkPosts', id);
        q.assetIds = ids.slice();
        q.blockingIssues = (q.blockingIssues || []).filter(b => !/^No asset/.test(b));
        if (q.status === 'needs_asset' && ids.length) q.status = 'draft';
        // Build 942: one video on a single post makes it a reel.
        const one = ids.length === 1 ? mkFind('mkAssets', ids[0]) || (added || []).find(a => a.id === ids[0]) : null;
        if (one && one.mediaType === 'video' && (!q.kind || q.kind === 'single')) {
          q.kind = 'reel';
          Object.keys(q.variants || {}).forEach(k => { const v = q.variants[k]; if (v && (!v.format || v.format === 'single')) v.format = 'reel'; });
        }
        // Two or more photos is a carousel; a story, reel or document keeps its format.
        if (ids.length > 1 && (!q.kind || q.kind === 'single')) {
          q.kind = 'carousel';
          Object.keys(q.variants || {}).forEach(k => { const v = q.variants[k]; if (v && (!v.format || v.format === 'single')) v.format = 'carousel'; });
        }
        // Build 1015: the sheet no longer shows Format for a post with photos,
        // so the photos decide it both ways: 2+ carousel, one video a reel,
        // one photo a single post. A story or a document keeps its format.
        if (ids.length && ['single', 'carousel', 'reel', ''].indexOf(q.kind || '') >= 0) {
          const want = ids.length > 1 ? 'carousel' : (one && one.mediaType === 'video') ? 'reel' : 'single';
          if (q.kind !== want) {
            q.kind = want;
            Object.keys(q.variants || {}).forEach(k => { const v = q.variants[k]; if (v && ['single', 'carousel', 'reel', '', undefined].indexOf(v.format) >= 0) v.format = want; });
          }
        }
        if (q.kind === 'carousel') {
          const old = {};
          ((q.carousel && q.carousel.slides) || []).forEach(s => { if (s && s.assetId && !old[s.assetId]) old[s.assetId] = s; });
          q.carousel = Object.assign({}, q.carousel || {}, {
            slides: ids.map((a, n) => Object.assign({}, old[a] || { id: (typeof mkSocialId === 'function' ? mkSocialId('SLD') : 'SLD_' + Date.now() + n), assetId: a }, { order: n }))
          });
        }
        return typeof mkPostTouch === 'function' ? mkPostTouch(q, true) : q;
      });
    } catch(e) { toast((e && e.message) || 'That did not save'); return false; }
    const k = document.getElementById('soc-p-kind'); const q = post(id);
    if (k && q && k.value !== q.kind && !k.disabled) k.value = q.kind;
    try { if (typeof socRender === 'function') socRender(); } catch(e){}
    paintAll();
    try { if (window.VN && VN.socFlow && VN.socFlow.dressNow) VN.socFlow.dressNow(); } catch(e){}   // Build 1015
    return true;
  }

  /* ── uploading from the device ──────────────────────────────────────── */
  // Build 945: onFiles, when given, receives the chosen files instead (a new
  // post is made only once there are files, so a cancelled picker makes nothing).
  function pickFiles(id, onFiles){
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*,video/*'; inp.multiple = true;
    inp.style.display = 'none'; document.body.appendChild(inp);
    inp.addEventListener('change', () => { const fs = Array.from(inp.files || []); inp.remove(); if (!fs.length) return; if (onFiles) onFiles(fs); else upload(id, fs); });
    inp.click();
  }
  /* Build 942: a video goes up as it is, beside a still taken from it that
     the strip, the grid and Choose from Photos show. Same storage as photos. */
  const VIDEO_MAX = 50 * 1024 * 1024;
  function poster(file){
    return new Promise(res => {
      let u = '';
      try { u = URL.createObjectURL(file); } catch(e){ res(null); return; }
      const v = document.createElement('video');
      const done = (b) => { try { URL.revokeObjectURL(u); } catch(e){} v.removeAttribute('src'); try { v.load(); } catch(e){} res(b || null); };
      const t = setTimeout(() => done(null), 15000);
      v.muted = true; v.playsInline = true; v.preload = 'auto'; v.setAttribute('playsinline', '');
      v.addEventListener('loadeddata', () => { try { v.currentTime = Math.min(0.5, (v.duration || 1) / 4); } catch(e){ clearTimeout(t); done(null); } }, { once: true });
      v.addEventListener('seeked', () => {
        try {
          const k = Math.min(1, 1440 / Math.max(v.videoWidth || 1, v.videoHeight || 1));
          const c = document.createElement('canvas'); c.width = Math.max(1, Math.round((v.videoWidth || 720) * k)); c.height = Math.max(1, Math.round((v.videoHeight || 1280) * k));
          c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
          c.toBlob(b => { clearTimeout(t); done(b); }, 'image/jpeg', 0.85);
        } catch(e){ clearTimeout(t); done(null); }
      }, { once: true });
      v.addEventListener('error', () => { clearTimeout(t); done(null); }, { once: true });
      v.src = u;
    });
  }
  function uploadVideo(id, k, f, cb){
    const cl = window.__sbClient;
    if (!cl || !cl.storage) { cb(null); return; }
    if (f.size > VIDEO_MAX) { cb(null, 'big'); return; }
    (async () => {
      try {
        const ext = (/\.([a-z0-9]{2,4})$/i.exec(f.name || '') || [])[1] || (/quicktime/.test(f.type) ? 'mov' : 'mp4');
        const path = 'social-video-' + id + '-' + k + '-' + Date.now() + '.' + ext.toLowerCase();
        const up = await cl.storage.from('venia-photos').upload(path, f, { upsert: false, contentType: f.type || 'video/mp4' });
        if (up.error) throw up.error;
        const url = cl.storage.from('venia-photos').getPublicUrl(path).data.publicUrl;
        const still = await poster(f);
        if (!still || typeof window.veniaUploadBlob !== 'function') { cb({ url, path, thumb: '' }); return; }
        window.veniaUploadBlob('social-video-still-' + id + '-' + k, still, function(turl){ cb({ url, path, thumb: turl || '' }); });
      } catch(e){ cb(null, /too large|exceed|413|size/i.test(String(e && (e.message || e.statusCode))) ? 'big' : ''); }
    })();
  }
  function upload(id, files){
    const list = Array.prototype.filter.call(files || [], f => f && /^(image|video)\//.test(f.type || ''));
    if (!list.length) { toast('Choose photos or videos to add'); return; }
    if (typeof window.veniaUploadBlob !== 'function') { toast('Photo upload is not available here'); return; }
    const p = post(id); if (!p || p.status === 'published') return;
    busy[id] = (busy[id] || 0) + list.length; paintAll();
    const nv = list.filter(f => /^video\//.test(f.type)).length;
    toast('Uploading ' + (nv && nv === list.length ? plural(nv, 'video') : nv ? plural(list.length, 'file') : plural(list.length, 'photo')) + '…');
    const got = [];
    let i = 0, failed = 0, big = 0;
    (function next(){
      if (i >= list.length) return finish();
      const k = i++, f = list[k];
      if (/^video\//.test(f.type)) {
        uploadVideo(id, k, f, function(r, why){
          busy[id] = Math.max(0, (busy[id] || 1) - 1);
          if (r) got.push({ url: r.url, path: r.path, thumb: r.thumb, video: true, name: f.name || ('Video ' + (k + 1)) }); else { failed++; if (why === 'big') big++; }
          paintAll(); next();
        });
        return;
      }
      window.veniaUploadBlob('social-' + id + '-' + k, f, function(url, path){
        busy[id] = Math.max(0, (busy[id] || 1) - 1);
        if (url) got.push({ url, path, name: f.name || ('Photo ' + (k + 1)) }); else failed++;
        paintAll(); next();
      });
    })();
    function finish(){
      busy[id] = 0;
      const bigMsg = big ? (big === 1 ? 'A video is over 50 MB, so it wasn’t added. Export a smaller copy and try again.' : big + ' videos are over 50 MB, so they weren’t added. Export smaller copies and try again.') : '';
      if (!got.length) { paintAll(); toast(bigMsg || (failed ? 'Those did not upload. Check your connection and try again.' : 'Nothing was added')); return; }
      const now = typeof mkNow === 'function' ? mkNow() : new Date().toISOString();
      const added = got.map((g, n) => ({
        id: typeof mkSocialId === 'function' ? mkSocialId('AST') + n : 'AST_' + Date.now() + n,
        source: 'upload', mediaType: g.video ? 'video' : 'image', filename: String(g.name).slice(0, 120),
        sourceUrl: g.url, thumbUrl: g.video && g.thumb ? g.thumb : undefined, storagePath: g.path || undefined, styleIds: [], tags: [],
        rights: { status: 'owned', note: 'Uploaded from your device' },
        variants: [], useHistory: [], status: 'available', createdAt: now, updatedAt: now,
      }));
      const q = post(id); if (!q) return;
      const ids = (q.assetIds || []).filter(a => asset(a)).concat(added.map(a => a.id));
      const word = added.every(a => a.mediaType === 'video') ? 'video' : added.some(a => a.mediaType === 'video') ? 'file' : 'photo';
      if (setPhotos(id, ids, 'Add ' + plural(added.length, word), added))
        toast(bigMsg || ((added.length === 1 ? word[0].toUpperCase() + word.slice(1) + ' added' : added.length + ' ' + word + 's added') + (failed ? ', ' + failed + ' did not upload' : '')));
    }
  }

  /* ── choosing from the Photos library ───────────────────────────────── */
  /* Build 810: Choose from Photos browses the way Photos does (Keeter: "It
     should be easily filterable so we don't have to scroll to the very
     bottom"). Folders first as tiles, tap in, a path back, a search over file
     and folder names, newest first or by name, and it opens in the last
     folder used on this device. What is already in the workspace (uploads and
     imports) is one more folder at the top. A Drive photo gets its record only
     when it is added, in the same change as the add, so one Undo takes both. */
  const LIB_STEP = 120;
  const OWN = 'Uploaded and imported';
  const thumb = (u) => String(u || '').replace(/=s\d+(-[a-z0-9-]+)?$/i, '=s400');
  function libItems(have){
    const drive = (typeof window.socDrivePhotos === 'function' ? window.socDrivePhotos() : [])
      .filter(x => !have.has(x.aid))
      .map(x => ({ aid: x.aid, name: x.name, src: thumb(x.thumb), thumb: x.thumb, segs: x.segs || (x.path ? String(x.path).split(' / ') : []), modified: x.modified || '' }));
    const inDrive = new Set(drive.map(d => d.aid));
    const own = (STATE.mkAssets || []).filter(a => a && a.status !== 'archived' && !have.has(a.id) && !inDrive.has(a.id) && pic(a))
      .map(a => ({ aid: a.id, name: a.filename || 'Photo', src: pic(a), thumb: pic(a), segs: [OWN], modified: a.createdAt || a.updatedAt || '' }));
    return own.concat(drive);
  }
  // Build 938: which photos have already gone out, from the posts that are
  // live (derived, nothing stored), so Choose from Photos can mark them and
  // a weekly plan can prefer photos not posted yet. { asset id: ISO date }.
  function postedPhotos(){
    const out = Object.create(null);
    (STATE.mkPosts || []).forEach(p => {
      if (!p || p.status !== 'published') return;
      const at = String(p.publishedAt || '');
      const ids = (p.assetIds || []).concat(p.coverAssetId ? [p.coverAssetId] : [])
        .concat(((p.carousel && p.carousel.slides) || []).map(s => s && s.assetId).filter(Boolean));
      ids.forEach(a => { if (!out[a] || at > out[a]) out[a] = at; });
    });
    return out;
  }
  window.socPostedPhotos = postedPhotos;
  const shortDay = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
  // Build 945: with no post id and opts.onPick, the chosen photos go to
  // onPick(ids, newRecords) instead, so a new post can start from them.
  function library(id, opts){
    opts = opts || {};
    const p = id ? post(id) : null; if (id && !p) return;
    if (!id && typeof opts.onPick !== 'function') return;
    try { if (typeof window.socDriveEnsure === 'function') window.socDriveEnsure(); } catch(e){}
    const have = new Set((p && p.assetIds) || []);
    const picked = [];
    const saved = typeof window.socDriveViewState === 'function' ? window.socDriveViewState() : { path: [], sort: 'new' };
    const st = { path: saved.path, sort: saved.sort, q: '', show: LIB_STEP };
    const folder = () => { try { return (STATE.mkSocialPrefs && STATE.mkSocialPrefs.driveFolder) || null; } catch(e){ return null; } };
    const reading = () => { try { return !!(SOC_DRIVE && SOC_DRIVE.reading); } catch(e){ return false; } };
    const folders = () => { try { return (SOC_DRIVE && SOC_DRIVE.folders) || []; } catch(e){ return []; } };
    const body = document.createElement('div');
    body.className = 'vn-sp-lib';
    body.innerHTML = '<div class="vn-sp-bar"><input type="search" class="vn-sp-q" autocomplete="off" placeholder="Search by name or folder"><button type="button" class="vn-sp-sort"></button></div><div class="vn-sp-res"></div>';
    const res = $('.vn-sp-res', body), qEl = $('.vn-sp-q', body), sortEl = $('.vn-sp-sort', body);
    function render(){
      sortEl.textContent = st.sort === 'name' ? 'By name' : 'Newest first';
      const items = libItems(have);
      if (!items.length) {
        res.innerHTML = '<p class="vn-sp-libp">' + (reading() ? 'Reading your Drive folder…' : 'Nothing else in Photos yet. Upload from your device instead.') + '</p>';
        return;
      }
      const b = typeof window.socDriveBrowse === 'function' ? window.socDriveBrowse(items, folders(), st.path, st.q, st.sort) : { path: [], search: false, folders: [], photos: items };
      st.path = b.path;
      const root = (folder() || {}).name || 'Photos';
      let h = '';
      if (b.search) h += '<div class="vn-sp-crumbs"><span>' + (b.folders.length ? b.folders.length + ' folder' + (b.folders.length === 1 ? '' : 's') + ' and ' : '') + b.photos.length + ' photo' + (b.photos.length === 1 ? '' : 's') + ' found</span></div>';
      else h += '<div class="vn-sp-crumbs"><button type="button" data-go="[]">' + esc(root) + '</button>'
        + b.path.map((s, i) => '<span>/</span><button type="button" data-go="' + esc(JSON.stringify(b.path.slice(0, i + 1))) + '">' + esc(s) + '</button>').join('') + '</div>';
      if (b.folders.length) h += '<div class="vn-sp-folds">' + b.folders.map(t => '<button type="button" class="vn-sp-fold" data-go="' + esc(JSON.stringify(t.segs)) + '">'
        + '<span class="vn-sp-fimg">' + (t.cover ? '<img src="' + esc(thumb(t.cover.thumb)) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '') + '</span>'
        + '<span class="vn-sp-fname">' + esc(t.name) + '</span><span class="vn-sp-fn">' + t.n + ' photo' + (t.n === 1 ? '' : 's') + '</span></button>').join('') + '</div>';
      const shown = b.photos.slice(0, st.show);
      const posted = postedPhotos();
      if (shown.length) {
        h += '<div class="vn-sp-libg">' + shown.map(x => { const k = picked.indexOf(x.aid), was = posted[x.aid]; return '<button type="button" class="vn-sp-libt' + (k >= 0 ? ' on' : '') + '" data-aid="' + esc(x.aid) + '" aria-label="' + esc(x.name + (was ? ', posted ' + shortDay(was) : '')) + '"><img src="' + esc(x.src) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"><span class="vn-sp-libn">' + (k >= 0 ? k + 1 : '') + '</span>' + (was ? '<span class="vn-sp-used">Posted ' + esc(shortDay(was)) + '</span>' : '') + '</button>'; }).join('') + '</div>';
        if (b.photos.length > shown.length) h += '<div class="vn-sp-libmore"><button type="button" class="vn-sp-more" data-more="1">Show more (' + (b.photos.length - shown.length) + ' left)</button></div>';
      } else if (!b.folders.length) h += '<p class="vn-sp-libp">' + (b.search ? 'Nothing matches that.' : 'No photos in this folder.') + '</p>';
      // Build 815: the reading note goes last, so nothing above it moves when it goes.
      // Build 819: a kept list is checked quietly, so no note then.
      if (reading() && !(function(){ try { return !!SOC_DRIVE.cached; } catch(e){ return false; } })()) h += '<p class="vn-sp-libp vn-sp-libr">Still reading your Drive folder…</p>';
      paintRes(h);
    }
    /* Build 815: Keeter, Dec 11: "Choose from photos bounces around due to
       the amount of images on screen". The sheet redrew all of its photos
       whenever Drive reported in (the folder walk, and since 813 each batch
       of post pictures), which reloaded every image and moved the scroll.
       Now a redraw that changes nothing is skipped, and one that does keeps
       the place, unless the person moved somewhere (a folder, a search). */
    let lastHtml = '', jump = false;
    function paintRes(h){
      if (h === lastHtml) return;
      const sc = body.closest('.vn-sheet-body') || body.parentElement;
      const y = sc ? sc.scrollTop : 0;
      lastHtml = h; res.innerHTML = h;
      if (sc) sc.scrollTop = jump ? 0 : y;
      jump = false;
    }
    const remember = () => { try { if (typeof window.socDriveRemember === 'function' && (!st.path.length || st.path[0] !== OWN)) window.socDriveRemember(st.path, st.sort); } catch(e){} };
    const add = () => {
      if (!picked.length) { toast('Tap the photos to add'); return; }
      const q = id ? post(id) : null; if (id && !q) return;
      const added = [];
      picked.forEach(a => {
        if (asset(a)) return;
        const f = typeof window.socDriveFile === 'function' ? window.socDriveFile(a) : null;
        const r = f && typeof window.socDriveRecord === 'function' ? window.socDriveRecord(f) : null;
        if (r) added.push(r);
      });
      const okIds = new Set(added.map(r => r.id));
      if (!id) {
        const x = $('.vn-sheet-wrap .vn-sheet-x'); if (x) x.click();
        opts.onPick(picked.filter(a => asset(a) || okIds.has(a)), added);
        return;
      }
      const ids = (q.assetIds || []).filter(a => asset(a)).concat(picked.filter(a => asset(a) || okIds.has(a)));
      if (setPhotos(id, ids, 'Add ' + plural(picked.length, 'photo'), added)) {
        const x = $('.vn-sheet-wrap .vn-sheet-x'); if (x) x.click();
        toast(picked.length === 1 ? 'Photo added' : picked.length + ' photos added');
      }
    };
    let qt = 0;
    qEl.addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(() => { st.q = qEl.value; st.show = LIB_STEP; jump = true; render(); }, 150); });
    sortEl.addEventListener('click', () => { st.sort = st.sort === 'name' ? 'new' : 'name'; st.show = LIB_STEP; remember(); jump = true; render(); });
    res.addEventListener('click', ev => {
      const go = ev.target.closest('[data-go]');
      if (go) { try { st.path = JSON.parse(go.dataset.go) || []; } catch(e){ st.path = []; } st.q = ''; qEl.value = ''; st.show = LIB_STEP; remember(); jump = true; render(); return; }
      if (ev.target.closest('[data-more]')) { st.show += LIB_STEP; render(); return; }
      const t = ev.target.closest('.vn-sp-libt'); if (!t) return;
      const a = t.dataset.aid, n = picked.indexOf(a);
      if (n >= 0) picked.splice(n, 1); else picked.push(a);
      $$('.vn-sp-libt', res).forEach(b => { const k = picked.indexOf(b.dataset.aid); b.classList.toggle('on', k >= 0); $('.vn-sp-libn', b).textContent = k >= 0 ? String(k + 1) : ''; });
      const btn = $('.vn-sheet-wrap .vn-sheet-act .vn-pri'); if (btn) btn.textContent = picked.length ? 'Add ' + picked.length : 'Add';
    });
    render();
    // The folder may still be being read: fill the sheet in when it finishes.
    const later = () => { if (body.isConnected) render(); else window.removeEventListener('soc-drive', later); };
    window.addEventListener('soc-drive', later);
    if (window.VN && VN.sheet) VN.sheet('Choose from Photos', body, { action: { label: 'Add', run: add } });
  }

  /* ── Build 812: Ready to post ─────────────────────────────────────────
     Keeter, Dec 11: "a post button that gathers all assets then readies it
     to post to Instagram" (Ready to post, chosen over publishing from here).
     It gathers the post's photos in order at full size, copies the caption,
     and hands them over: the share sheet on a phone (Save to Photos, or
     straight to Instagram), numbered downloads on a computer. Nothing is
     posted from VENIA OS and nothing about the post changes. */
  const LONG_SIDE = 2160;
  const slug = (t) => String(t || 'post').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'post';
  async function blobOf(a){
    if (a.source === 'drive' && a.driveId && typeof window.socDriveBlob === 'function') return window.socDriveBlob(a.driveId);
    const u = a.sourceUrl || a.thumbUrl || pic(a);
    if (!u) throw new Error('no picture');
    const r = await fetch(u, { mode: 'cors' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.blob();
  }
  async function asJpeg(blob){
    if (!/^image\//.test(blob.type || 'image/jpeg') || typeof createImageBitmap !== 'function') return blob;
    try {
      const bmp = await createImageBitmap(blob);
      const k = Math.min(1, LONG_SIDE / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      if (bmp.close) bmp.close();
      const out = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.92));
      return out || blob;
    } catch(e){ return blob; }
  }
  const canShareFiles = (files) => { try { return !!(navigator.canShare && navigator.share && navigator.canShare({ files })); } catch(e){ return false; } };
  function readyToPost(id){
    const p = post(id); if (!p) return;
    const list = (p.assetIds || []).map(asset).filter(Boolean);
    if (!list.length) { toast('Add a photo first'); return; }
    // Build 944: on a posted post the same gathering is the share kit for
    // partners (postplus.js writes its link, credits and messages).
    let kit = null;
    if (p.status === 'published') { try { kit = typeof window.socShareKit === 'function' ? window.socShareKit(p, list) : null; } catch(e){} if (!kit) return; }
    const v = (typeof socVariant === 'function' ? socVariant(p) : null) || {};
    const caption = String(v.caption || '').trim();
    // Build 814: each photo's own caption, when Multiple captions is on.
    const pcs = capsOf(p);
    const all = pcs.on && (list.length > 1 || pcs.story) ? list.map((a, k) => ({ a, k, t: String(pcs.map[a.id] || '').trim() })) : [];
    const per = all.some(x => x.t) ? all : [];
    let extra = kit; if (!kit) try { extra = typeof window.socReadyExtra === 'function' ? window.socReadyExtra(p, list) : null; } catch(e){}
    const files = [], missed = [];
    let done = false;
    const body = document.createElement('div'); body.className = 'vn-sp-rp';
    body.innerHTML = '<p class="vn-sp-rpst">Getting ' + plural(list.length, 'photo') + ' ready…</p>'
      + '<div class="vn-sp-rps">' + list.map((a, k) => '<div class="vn-sp-rpt"><img src="' + esc(pic(a)) + '" alt="" referrerpolicy="no-referrer"><span>' + (k + 1) + '</span></div>').join('') + '</div>'
      + (kit ? kit.html : (pcs.story && !caption ? '' : '<div class="vn-sp-rpc"><div class="vn-sp-rpch"><b>' + (pcs.story ? 'Notes' : 'Caption') + '</b>' + (caption ? '<button type="button" class="vn-sp-link" data-rp="copy">Copy</button>' : '') + '</div>'
      + '<p class="vn-sp-rpct">' + (caption ? esc(caption) : 'No caption on this post yet.') + '</p></div>')
      + (per.length ? '<div class="vn-sp-rpc vn-sp-rpm"><div class="vn-sp-rpch"><b>' + (pcs.story ? 'On each frame' : 'Multiple captions') + '</b></div>'
          + '<p class="vn-sp-rpmh">' + (pcs.story ? 'In Instagram, add the frames to your story in this order, then add what is noted on each.' : 'In Instagram, turn on Multiple captions and paste each one under its photo.') + '</p>'
          + per.map(x => '<div class="vn-sp-rpmr"><div class="vn-sp-cth"><img src="' + esc(pic(x.a)) + '" alt="" referrerpolicy="no-referrer"><span class="vn-sp-n">' + (x.k + 1) + '</span></div>'
              + '<p>' + (x.t ? esc(x.t) : '<span class="vn-sp-rpmno">' + (pcs.story ? 'Nothing to add' : 'No caption') + '</span>') + '</p>'
              + (x.t ? '<button type="button" class="vn-sp-link" data-rp="copy1" data-k="' + x.k + '">Copy</button>' : '') + '</div>').join('')
          + '</div>' : '')
      // Build 940: trial reel, collaborators and alt text to set in Instagram (postplus.js).
      + (extra ? extra.html : ''));
    const st = $('.vn-sp-rpst', body);
    const copy = () => { if (!caption || kit || pcs.story) return Promise.resolve(false); try { return navigator.clipboard.writeText(caption).then(() => true, () => false); } catch(e){ return Promise.resolve(false); } };
    body.addEventListener('click', ev => {
      if (ev.target.closest('[data-rp="copy"]')) copy().then(ok => toast(ok ? 'Caption copied' : 'Couldn’t copy. Select the caption and copy it.'));
      const cx = ev.target.closest('[data-rp="copyx"]');
      if (cx && extra) {
        const t = extra.texts[+cx.dataset.k]; if (!t) return;
        let pr; try { pr = navigator.clipboard.writeText(t).then(() => true, () => false); } catch(e){ pr = Promise.resolve(false); }
        pr.then(ok => { toast(ok ? 'Copied' : 'Couldn’t copy. Select it and copy it.'); if (ok) { cx.textContent = 'Copied'; cx.classList.add('vn-sp-done'); } });
      }
      // Build 944: a message that can be edited first copies what the box says now.
      const ct = ev.target.closest('[data-rp="copyta"]');
      if (ct) {
        const ta = ct.closest('.vn-sp-rpmr') && ct.closest('.vn-sp-rpmr').querySelector('textarea'); const t = ta ? ta.value.trim() : ''; if (!t) return;
        let pr; try { pr = navigator.clipboard.writeText(t).then(() => true, () => false); } catch(e){ pr = Promise.resolve(false); }
        pr.then(ok => { toast(ok ? 'Message copied. Send it yourself.' : 'Couldn’t copy. Select it and copy it.'); if (ok) { ct.textContent = 'Copied'; ct.classList.add('vn-sp-done'); if (kit && kit.copied) try { kit.copied(ct.dataset.h); } catch(e){} } });
      }
      const one = ev.target.closest('[data-rp="copy1"]');
      if (one) {
        const x = per[+one.dataset.k]; if (!x || !x.t) return;
        let pr; try { pr = navigator.clipboard.writeText(x.t).then(() => true, () => false); } catch(e){ pr = Promise.resolve(false); }
        pr.then(ok => { toast(ok ? 'Caption for photo ' + (x.k + 1) + ' copied' : 'Couldn’t copy. Select the caption and copy it.'); if (ok) { one.textContent = 'Copied'; one.classList.add('vn-sp-done'); } });
      }
    });
    const go = () => {
      if (!done || !files.length) { toast('Still getting the photos ready'); return; }
      // Both start inside the tap, which is what iPhone needs for each.
      const copied = copy();
      // Build 947: coming back after this, Social reads Instagram again so the post marks itself posted.
      if (!kit) try { window.__vnSharedAt = Date.now(); } catch(e){}
      if (canShareFiles(files)) {
        navigator.share({ files }).then(() => copied.then(ok => toast(kit ? 'Shared' : ok ? 'Caption copied. Paste it in Instagram.' : 'Shared. Copy the caption from here.')))
          .catch(e => { if (!e || e.name !== 'AbortError') toast('Sharing didn’t work: ' + ((e && e.message) || 'try again')); });
      } else {
        files.forEach((f, k) => setTimeout(() => {
          const u = URL.createObjectURL(f), a = document.createElement('a');
          a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(u), 4000);
        }, k * 350));
        copied.then(ok => toast(plural(files.length, 'photo') + ' downloading' + (ok ? '. Caption copied.' : '.')));
      }
    };
    VN.sheet(kit ? 'Share kit' : pcs.story ? 'Ready to post a story' : 'Ready to post', body, { action: { label: 'Share photos', run: go } });
    const btn = $('.vn-sheet-wrap .vn-sheet-act .vn-pri'); if (btn) btn.disabled = true;
    (async () => {
      for (let k = 0; k < list.length; k++) {
        const a = list[k];
        try {
          let b = await blobOf(a);
          const video = /^video\//.test(b.type || '') || a.mediaType === 'video';
          if (!video) b = await asJpeg(b);
          const ext = video ? ((/quicktime/.test(b.type) ? 'mov' : 'mp4')) : 'jpg';
          files.push(new File([b], String(k + 1).padStart(2, '0') + '-' + slug(p.title) + '.' + ext, { type: video ? (b.type || 'video/mp4') : 'image/jpeg' }));
        } catch(e) { missed.push(k + 1); }
        if (st.isConnected) st.textContent = 'Getting photo ' + Math.min(k + 2, list.length) + ' of ' + list.length + '…';
      }
      done = true;
      if (!st.isConnected) return;
      const share = canShareFiles(files);
      st.textContent = files.length
        ? plural(files.length, 'photo') + ' ready, in this order.' + (missed.length ? ' Photo ' + missed.join(', ') + ' couldn’t be fetched.' : '')
          + (kit ? (share ? ' Share sends them on, for example to a partner in Messages or Mail.' : ' They download numbered, to attach to your message.')
            : share ? ' Share saves them to Photos or sends them to Instagram, and copies the caption.' : ' They download numbered, and the caption is copied.')
        : 'None of the photos could be fetched. Try again in a moment.';
      if (btn) { btn.disabled = !files.length; btn.textContent = share ? 'Share photos' : 'Download photos'; }
    })();
  }

  /* ── preview: the post as it will swipe ─────────────────────────────── */
  function preview(id, start){
    const p = post(id); if (!p) return;
    const shown = (p.assetIds || []).map(asset).filter(a => a && pic(a));
    const shots = shown.map(pic);
    if (!shots.length) { toast('Add a photo first'); return; }
    let at = Math.max(0, Math.min(shots.length - 1, start || 0));
    const w = document.createElement('div');
    w.className = 'vn-sp-pv'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-label', 'Preview');
    w.innerHTML = '<div class="vn-sp-pvbox">'
      + '<div class="vn-sp-pvtop"><span class="vn-sp-pvn"></span><button type="button" class="vn-sp-pvx">Done</button></div>'
      + '<div class="vn-sp-pvframe" style="aspect-ratio:' + (p.kind === 'story' ? '9 / 16' : ratio()) + '"><div class="vn-sp-pvtrack">'
      + shots.map(s => '<div class="vn-sp-pvs"><img src="' + esc(s) + '" alt="" referrerpolicy="no-referrer" draggable="false"></div>').join('')
      + '</div>'
      + (shots.length > 1 ? '<button type="button" class="vn-sp-pva vn-sp-pvl" aria-label="Previous photo">‹</button><button type="button" class="vn-sp-pva vn-sp-pvr" aria-label="Next photo">›</button>' : '')
      + '</div>'
      + (shots.length > 1 ? '<div class="vn-sp-pvdots">' + shots.map(() => '<i></i>').join('') + '</div>' : '')
      + '<div class="vn-sp-pvcap"></div>'
      + (p.status === 'published' ? '' : '<button type="button" class="vn-sp-pvrm">Remove this photo</button>')
      + '</div>';
    const v = (typeof socVariant === 'function' ? socVariant(p) : null) || {};
    $('.vn-sp-pvcap', w).textContent = String(v.caption || '').slice(0, 400);
    const pcs = capsOf(p);
    const track = $('.vn-sp-pvtrack', w);
    const show = (n, anim) => {
      at = Math.max(0, Math.min(shots.length - 1, n));
      track.style.transition = anim === false ? 'none' : '';
      track.style.transform = 'translateX(' + (-100 * at) + '%)';
      $('.vn-sp-pvn', w).textContent = shots.length > 1 ? (at + 1) + ' of ' + shots.length : '';
      // Build 814: with Multiple captions on, each photo shows its own.
      const own = pcs.on && shots.length > 1 ? String(pcs.map[(shown[at] || {}).id] || '').trim() : '';
      $('.vn-sp-pvcap', w).textContent = (own || String(v.caption || '')).slice(0, 400);
      $$('.vn-sp-pvdots i', w).forEach((d, k) => d.classList.toggle('on', k === at));
      const l = $('.vn-sp-pvl', w), r = $('.vn-sp-pvr', w);
      if (l) l.hidden = at === 0; if (r) r.hidden = at === shots.length - 1;
    };
    const close = () => { document.removeEventListener('keydown', key, true); w.remove(); };
    const key = (ev) => {
      if (ev.key === 'Escape') { ev.stopPropagation(); ev.preventDefault(); close(); }
      else if (ev.key === 'ArrowRight') show(at + 1); else if (ev.key === 'ArrowLeft') show(at - 1);
    };
    document.addEventListener('keydown', key, true);
    w.addEventListener('click', ev => {
      if (ev.target === w || ev.target.closest('.vn-sp-pvx')) return close();
      if (ev.target.closest('.vn-sp-pvl')) return show(at - 1);
      if (ev.target.closest('.vn-sp-pvr')) return show(at + 1);
      if (ev.target.closest('.vn-sp-pvrm')) {
        const q = post(id); if (!q) return;
        const ids = (q.assetIds || []).filter(a => asset(a) && pic(asset(a)));
        const gone = ids[at]; if (!gone) return;
        close();
        if (setPhotos(id, (q.assetIds || []).filter(x => x !== gone), 'Remove a photo')) {
          toast('Photo removed');
          if (ids.length > 1) preview(id, Math.min(at, ids.length - 2));
        }
      }
    });
    // swipe
    const fr = $('.vn-sp-pvframe', w);
    let sx = null, dx = 0;
    fr.addEventListener('pointerdown', ev => { if (ev.target.closest('.vn-sp-pva')) return; sx = ev.clientX; dx = 0; track.style.transition = 'none'; try { fr.setPointerCapture(ev.pointerId); } catch(e){} });
    fr.addEventListener('pointermove', ev => { if (sx == null) return; dx = ev.clientX - sx; track.style.transform = 'translateX(calc(' + (-100 * at) + '% + ' + dx + 'px))'; });
    const up = () => { if (sx == null) return; sx = null; const wdt = fr.clientWidth || 1; show(at + (dx < -wdt * 0.15 ? 1 : dx > wdt * 0.15 ? -1 : 0)); };
    fr.addEventListener('pointerup', up); fr.addEventListener('pointercancel', up);
    document.body.appendChild(w);
    show(at, false);
  }

  /* ── drag to change the order (mouse or finger) ─────────────────────── */
  let drag = null;
  function dragStart(ev, sec){
    const t = ev.target.closest('.vn-sp-t'); if (!t || ev.target.closest('.vn-sp-x')) return;
    if (ev.button != null && ev.button !== 0) return;
    drag = { sec, t, id: sec.dataset.id, x: ev.clientX, y: ev.clientY, on: false, pid: ev.pointerId };
    // A finger holds still for a moment to pick a photo up, so a swipe still scrolls.
    if (ev.pointerType === 'touch') {
      drag.wait = true;
      drag.timer = setTimeout(() => { if (drag && drag.wait) { drag.wait = false; drag.armed = true; drag.t.classList.add('vn-sp-arm'); try { navigator.vibrate && navigator.vibrate(8); } catch(e){} } }, 260);
    }
    document.addEventListener('pointermove', dragMove, true);
    document.addEventListener('pointerup', dragEnd, true);
    document.addEventListener('pointercancel', dragCancel, true);
  }
  function dragMove(ev){
    if (!drag) return;
    const mx = ev.clientX - drag.x, my = ev.clientY - drag.y;
    if (drag.wait) { if (Math.abs(mx) + Math.abs(my) > 8) dragCancel(); return; }
    if (!drag.on) {
      if (Math.abs(mx) + Math.abs(my) < 6) return;
      drag.on = true; drag.t.classList.add('vn-sp-drag'); drag.sec.classList.add('vn-sp-dragging');
    }
    ev.preventDefault();
    drag.t.style.transform = 'translate(' + mx + 'px,' + my + 'px)';
    const tiles = $$('.vn-sp-t', drag.sec).filter(x => x !== drag.t);
    let best = null, bd = 1e9, after = false;
    tiles.forEach(x => { const r = x.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2; const d = Math.hypot(ev.clientX - cx, ev.clientY - cy); if (d < bd) { bd = d; best = x; after = ev.clientX > cx; } });
    tiles.forEach(x => x.classList.remove('vn-sp-ins-a', 'vn-sp-ins-b'));
    drag.to = best ? { aid: best.dataset.aid, after } : null;
    if (best) best.classList.add(after ? 'vn-sp-ins-a' : 'vn-sp-ins-b');
  }
  function dragClean(){
    document.removeEventListener('pointermove', dragMove, true);
    document.removeEventListener('pointerup', dragEnd, true);
    document.removeEventListener('pointercancel', dragCancel, true);
    if (!drag) return;
    clearTimeout(drag.timer); drag.t.classList.remove('vn-sp-arm');
    drag.t.style.transform = ''; drag.t.classList.remove('vn-sp-drag'); drag.sec.classList.remove('vn-sp-dragging');
    $$('.vn-sp-t', drag.sec).forEach(x => x.classList.remove('vn-sp-ins-a', 'vn-sp-ins-b'));
  }
  function dragEnd(){
    const d = drag; dragClean(); drag = null;
    if (!d) return;
    if (!d.on) { const ids = (post(d.id) || {}).assetIds || []; preview(d.id, ids.indexOf(d.t.dataset.aid)); return; }
    d.sec.__ate = Date.now();
    if (!d.to) return;
    const q = post(d.id); if (!q) return;
    const ids = (q.assetIds || []).slice(), from = d.t.dataset.aid;
    ids.splice(ids.indexOf(from), 1);
    let at = ids.indexOf(d.to.aid); if (at < 0) return;
    if (d.to.after) at++;
    ids.splice(at, 0, from);
    if (ids.join() === (q.assetIds || []).join()) return;
    setPhotos(d.id, ids, 'Reorder photos');
  }
  function dragCancel(){ dragClean(); drag = null; }
  document.addEventListener('touchmove', ev => { if (drag && (drag.armed || drag.on)) ev.preventDefault(); }, { passive: false });


  /* ── Build 814: a caption for each photo ──────────────────────────────
     Keeter, Dec 11: "What about multiple captions like this" (Instagram's
     Multiple captions, one per photo in a carousel), then "Build it". The
     switch and the captions sit under the post's caption and save with it.
     Captions are kept by photo, so reordering keeps each with its photo, and
     turning the switch off hides them without deleting them. */
  function capsOf(p){
    const v = (typeof socVariant === 'function' ? socVariant(p) : null) || {};
    // Build 1011: a story's frames always carry their own notes (text, link, poll).
    return { on: p && p.kind === 'story' ? v.multiCaptions !== false : !!v.multiCaptions, map: Object.assign({}, v.photoCaptions || {}), story: !!(p && p.kind === 'story') };
  }
  function capsHTML(p, d){
    const live = p.status === 'published';
    const ids = (p.assetIds || []).filter(a => asset(a));
    const story = p.kind === 'story';
    return (story ? '<div class="vn-sp-csw vn-sp-csst"><span><b>On each frame</b><small>Text, a link or a poll to add in Instagram</small></span><input type="checkbox" data-cap="on" checked hidden></div>'
      : '<label class="vn-sp-csw"><span><b>Multiple captions</b><small>A caption for each photo</small></span>'
      + '<input type="checkbox" role="switch" data-cap="on"' + (d.on ? ' checked' : '') + (live ? ' disabled' : '') + '><i aria-hidden="true"></i></label>')
      + (d.on ? '<div class="vn-sp-clist">' + ids.map((a, k) => '<div class="vn-sp-crow">'
          + '<div class="vn-sp-cth"><img src="' + esc(pic(asset(a))) + '" alt="" loading="lazy" referrerpolicy="no-referrer"><span class="vn-sp-n">' + (k + 1) + '</span></div>'
          + '<textarea rows="2" data-cap-aid="' + esc(a) + '" placeholder="' + (story ? 'Frame ' + (k + 1) + ': text, link or poll' : 'Caption for photo ' + (k + 1)) + '"' + (live ? ' disabled' : '') + '>' + esc(d.map[a] || '') + '</textarea></div>').join('') + '</div>' : '');
  }
  function capsRead(box){
    if (!box || !box.__d) return;
    const sw = $('[data-cap="on"]', box); if (sw) box.__d.on = !!sw.checked;
    $$('[data-cap-aid]', box).forEach(t => { box.__d.map[t.dataset.capAid] = t.value; });
  }
  function capsPaint(m, p){
    const body = $('.modal-body', m); if (!body) return;
    let box = $('.vn-sp-caps', body);
    const ids = p ? (p.assetIds || []).filter(a => asset(a)) : [];
    const cap = $('#soc-p-cap', body), field = cap && cap.parentElement;
    if (!p || ids.length < (p.kind === 'story' ? 1 : 2) || !field) { if (box) box.remove(); return; }
    if (!box || box.dataset.id !== p.id) {
      if (box) box.remove();
      box = document.createElement('div'); box.className = 'vn-sp-caps'; box.dataset.id = p.id;
      box.__d = capsOf(p);
      box.addEventListener('input', () => capsRead(box));
      box.addEventListener('change', ev => {
        if (!ev.target.matches('[data-cap="on"]')) return;
        capsRead(box); box.__sig = ''; capsPaint(m, post(box.dataset.id));
        if (box.__d.on) { const t = $('[data-cap-aid]', box); if (t && !touchy()) t.focus(); }
      });
    }
    if (field.nextElementSibling !== box) field.insertAdjacentElement('afterend', box);
    const sig = JSON.stringify([ids, box.__d.on, p.status, ratio()]);
    if (box.__sig === sig) return;
    capsRead(box);
    box.__sig = sig; box.innerHTML = capsHTML(p, box.__d);
  }
  // Read by the classic Save, so the captions save with the rest of the post.
  window.socSaveExtra = function(id){
    if (!on()) return {};
    const box = document.querySelector('#soc-post-modal .vn-sp-caps');
    if (!box || box.dataset.id !== id || !box.__d) return {};
    capsRead(box);
    const p = post(id); if (!p) return {};
    const map = capsOf(p).map;                      // photos no longer in the post keep theirs
    Object.keys(box.__d.map).forEach(a => { const t = String(box.__d.map[a] || '').trim(); if (t) map[a] = t.slice(0, 2200); else delete map[a]; });
    return { multiCaptions: !!box.__d.on, photoCaptions: map };
  };

  /* ── the strip on the post's sheet ──────────────────────────────────── */
  function postIdOf(m){
    const b = $('.modal-body', m); if (!b) return '';
    const btn = $$('button', b).find(x => /^socSavePost\('/.test(x.getAttribute('onclick') || ''));
    if (btn) return (/socSavePost\('([^']+)'\)/.exec(btn.getAttribute('onclick')) || [])[1] || '';
    return (/socSavePost\('([^']+)'\)/.exec(b.innerHTML) || [])[1] || '';
  }
  function html(p){
    const live = p.status === 'published';
    const ids = (p.assetIds || []).filter(a => asset(a));
    const n = ids.length, up = busy[p.id] || 0;
    const story = p.kind === 'story';
    const kind = story ? 'Story' : n > 1 ? 'Carousel' : n === 1 ? 'Single photo' : '';
    return '<div class="vn-sp-h"><b>' + (story ? 'Frames' : 'Photos') + '</b><span>' + (n ? plural(n, story ? 'frame' : 'photo') + (kind ? ' · ' + kind : '') : 'None yet') + '</span>'
      + (n ? '<button type="button" class="vn-sp-link" data-sp="pv">Preview</button>' : '')
      + (n && !live ? '<button type="button" class="vn-sp-link vn-sp-ready" data-sp="ready">Ready to post</button>' : '')+ '</div>'
      + '<div class="vn-sp-strip" style="--vn-sp-r:' + (story ? '9 / 16' : ratio()) + '">'
      + ids.map((a, k) => '<div class="vn-sp-t" role="button" tabindex="0" aria-label="Photo ' + (k + 1) + (live ? '' : ', drag to move') + '" data-aid="' + esc(a) + '" title="' + (live ? 'Tap to preview' : 'Drag to move, tap to preview') + '">'
          + '<img src="' + esc(pic(asset(a))) + '" alt="" loading="lazy" referrerpolicy="no-referrer" draggable="false">'
          + '<span class="vn-sp-n">' + (k + 1) + '</span>'
          + ((asset(a) || {}).mediaType === 'video' ? '<span class="vn-sp-vid" aria-label="Video">▶</span>' : '')
          + (live ? '' : '<button type="button" class="vn-sp-x" data-sp="rm" aria-label="Remove photo ' + (k + 1) + '">×</button>')
          + '</div>').join('')
      + (up ? Array.from({ length: Math.min(up, 6) }).map(() => '<div class="vn-sp-t vn-sp-wait"><span class="vn-sp-spin"></span></div>').join('') : '')
      // Build 883: with no photos yet the two buttons below say it; the + tile only adds more.
      + (live || !ids.length ? '' : '<button type="button" class="vn-sp-add" data-sp="up" aria-label="Upload photos"><span>+</span><small>Upload</small></button>')
      + '</div>'
      + (live ? '' : '<div class="vn-sp-acts"><button type="button" class="vn-sp-btn" data-sp="up">Upload from device</button>'
          + '<button type="button" class="vn-sp-btn" data-sp="lib">Choose from Photos</button></div>'
          + '<div class="vn-sp-hint">' + (up ? 'Uploading ' + plural(up, 'photo') + '…'
            : story ? 'Each photo or video is one frame of the story, shown in this order. ' + (n > 1 ? (touchy() ? 'Hold one, then drag to change the order.' : 'Drag to change the order.') : 'Add more for more frames.')
            : n > 1 ? (touchy() ? 'Hold a photo, then drag to change the order. Tap one to see it or remove it. The first is the cover.' : 'Drag to change the order. The first photo is the cover.')
            : touchy() ? 'Add several photos for a carousel, or one video for a reel.' : 'Add several photos for a carousel, or one video for a reel. You can also drop them here.') + '</div>');
  }
  function paint(m){
    const body = $('.modal-body', m); if (!body) return;
    let sec = $(':scope > .vn-sp', body);
    const id = on() ? postIdOf(m) : '';
    const p = id ? post(id) : null;
    const img = $(':scope > img', body);
    const repl = $$('button', body).find(b => /^socReplaceOpen\(/.test(b.getAttribute('onclick') || ''));
    if (!p) {
      capsPaint(m, null);
      if (sec) sec.remove();
      if (img) img.classList.remove('vn-sp-off'); if (repl) repl.classList.remove('vn-sp-off');
      return;
    }
    if (img) img.classList.add('vn-sp-off');
    if (repl) repl.classList.add('vn-sp-off');
    const sig = JSON.stringify([p.id, p.status, p.kind, p.assetIds, busy[p.id] || 0, ratio()]);
    if (!sec) {
      sec = document.createElement('div'); sec.className = 'vn-sp'; sec.dataset.id = p.id;
      wire(sec);
    }
    const nx = $(':scope > .vn-mk-sheetnext', body);
    const want = nx ? nx.nextElementSibling : body.firstElementChild;
    if (sec !== want) { if (nx) nx.insertAdjacentElement('afterend', sec); else body.insertBefore(sec, body.firstChild); }
    capsPaint(m, p);
    if (sec.__sig === sig && sec.dataset.id === p.id) return;
    sec.dataset.id = p.id; sec.__sig = sig; sec.innerHTML = html(p);
  }
  function wire(sec){
    sec.addEventListener('click', ev => {
      const b = ev.target.closest('[data-sp]'); if (!b) return;
      const id = sec.dataset.id, a = b.dataset.sp;
      if (a === 'up') pickFiles(id);
      else if (a === 'lib') library(id);
      else if (a === 'pv') preview(id, 0);
      else if (a === 'ready') readyToPost(id);
      else if (a === 'rm') {
        const t = b.closest('.vn-sp-t'); const q = post(id); if (!t || !q) return;
        setPhotos(id, (q.assetIds || []).filter(x => x !== t.dataset.aid), 'Remove a photo');
        toast('Photo removed');
      }
    });
    // a photo is a real button, so a fingertip lands on it and not on its ×
    sec.addEventListener('keydown', ev => { const t = ev.target.closest && ev.target.closest('.vn-sp-t'); if (t && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); const q = post(sec.dataset.id); preview(sec.dataset.id, ((q && q.assetIds) || []).indexOf(t.dataset.aid)); } });
    sec.addEventListener('pointerdown', ev => { const id = sec.dataset.id, q = post(id); if (q && q.status !== 'published') dragStart(ev, sec); else if (ev.target.closest('.vn-sp-t:not(.vn-sp-wait)')) { const ids = (q && q.assetIds) || []; preview(id, ids.indexOf(ev.target.closest('.vn-sp-t').dataset.aid)); } });
    // drop photos from the computer onto the strip
    sec.addEventListener('dragover', ev => { if (ev.dataTransfer && Array.from(ev.dataTransfer.types || []).indexOf('Files') >= 0) { ev.preventDefault(); sec.classList.add('vn-sp-over'); } });
    sec.addEventListener('dragleave', ev => { if (!sec.contains(ev.relatedTarget)) sec.classList.remove('vn-sp-over'); });
    sec.addEventListener('drop', ev => {
      sec.classList.remove('vn-sp-over');
      const f = ev.dataTransfer && ev.dataTransfer.files; if (!f || !f.length) return;
      ev.preventDefault(); const q = post(sec.dataset.id); if (q && q.status !== 'published') upload(sec.dataset.id, f);
    });
  }
  function paintAll(){ const m = document.getElementById('soc-post-modal'); if (m) paint(m); }

  // "Add photo" on the sheet's top panel uploads from the device.
  document.addEventListener('click', ev => {
    if (!on()) return;
    const b = ev.target.closest('#soc-post-modal .vn-mk-sheetnext [data-act="next"]'); if (!b) return;
    if (!/add photo/i.test(b.textContent || '')) return;
    const sec = $('#soc-post-modal .vn-sp'); if (!sec) return;
    ev.stopPropagation(); ev.preventDefault();
    pickFiles(sec.dataset.id);
  }, true);

  (function watch(){
    if (!document.body) { setTimeout(watch, 800); return; }
    const hook = () => {
      const m = document.getElementById('soc-post-modal');
      if (m && !m.__vnSp) { m.__vnSp = true; new MutationObserver(() => paint(m)).observe(m, { childList: true }); }
      if (m) paint(m);
    };
    new MutationObserver(hook).observe(document.body, { childList: true });
    new MutationObserver(paintAll).observe(H, { attributes: true, attributeFilter: ['class'] });
    hook();
  })();
  window.__vnSocPhotosApi = { setPhotos, upload, preview, library, blobOf, readyToPost, pickFiles };
})();
