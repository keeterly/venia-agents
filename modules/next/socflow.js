/* Builds 945-948: Social with fewer steps (new design only).
   Keeter, Dec 15: "audit social and see what can be improved trimmed
   streamlined so that we can output more and do less", then on the fixes:
   1 "is fine, but sometimes we block out posts but don't have a photo yet",
   2 yes, 3 yes, 5 yes, "Calendar needs to show image preview. Also calendar
   should have view options".

   945  + New post starts from photos: Upload from device or Choose from
        Photos makes the post with them and opens it, on the next free day,
        titled from its pieces. "Block out a day" keeps a place for a post
        with no photo yet (day, format, a few words). No title is required.
   946  The post sheet saves as you go: title, caption, day and format save a
        moment after you stop typing, like photos and tags already do, so
        closing never loses words. Save becomes Done. A second post on the
        same day is said in a line, not a pop-up. A "Check your copy" warning
        from the weekly plan clears itself once the caption has no words to
        avoid.
   947  After Ready to post hands the photos over, coming back to the app reads
        Instagram again, so the post can mark itself posted without Refresh.
   948  Calendar: a List or Month view (Month: a picture for each post, tap an
        empty day to block it out). The row pictures, plain words and one
        Add photo are in voice.js and today.js.
   Every write is one change with one Undo, through the Social records.

   Build 1011 (Keeter, Dec 16: "We also need social to be able to plan stories
   posts for us as well"): + New post asks Post or Story. A story has frames
   (photos or videos) and a note for each frame, keeps its own row of circles
   above the grid instead of a grid tile, and sits beside posts on the
   calendar. A story on the same day as a post is normal, so only two stories
   or two posts on one day are named as a clash.

   Build 1015 (Keeter, Dec 15: "Build fix 4"; earlier, on fix 4: "don't we
   need format? Or is it automatically understood"): a shorter post sheet.
   Platform goes (Instagram is the only one in use; the record keeps it).
   Format shows only where it can't be told from the photos: a day blocked
   out with no photo yet, a story or a document. Otherwise one photo is a
   single post, one video a reel and two or more a carousel, set as photos
   change (socphotos.js). The status and version line goes; Enigma's reason
   stays as one grey line. Archive no longer asks first: it archives and
   shows Undo. */
(function(){
  if (window.__vnSocFlow) return; window.__vnSocFlow = true;
  const H = document.documentElement;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const on = () => H.classList.contains('vn-on');
  const toast = (m) => { try { showToast(m); } catch(e){ try { window.toast(m); } catch(_){} } };
  const val = (s) => String(s == null ? '' : s).trim();
  const has = (n) => typeof window[n] === 'function';
  const ok = () => typeof mkSocialTx === 'function' && typeof mkFind === 'function' && window.STATE;
  const post = (id) => ok() ? mkFind('mkPosts', id) : null;
  const asset = (id) => ok() ? mkFind('mkAssets', id) : null;
  const posts = () => ((window.STATE && STATE.mkPosts) || []).filter(Boolean);
  const api = () => window.__vnSocPhotosApi || {};
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const when = (p) => { try { return String(socWhen(p) || ''); } catch(e){ return ''; } };
  const dayWord = (k) => { const d = new Date(k + 'T12:00:00'); return isNaN(d) ? '' : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); };
  const isStory = (p) => !!p && p.kind === 'story';
  // Build 1011: posts clash with posts and stories with stories, never with each other.
  const taken = (d, except, story) => posts().filter(p => p.id !== except && p.status !== 'archived' && when(p) === d && isStory(p) === !!story).length;
  const clashWords = (n, d, story) => (n === 1 ? 'Another ' + (story ? 'story is' : 'post is') : n + ' other ' + (story ? 'stories are' : 'posts are')) + ' planned for ' + dayWord(d);
  function nextFree(story){
    const d = new Date(); d.setHours(12, 0, 0, 0);
    for (let i = 0; i < 60; i++) { const k = ymd(d); if (!taken(k, null, story)) return k; d.setDate(d.getDate() + 1); }
    return ymd(new Date());
  }
  function styleNames(ids){
    const all = (function(){ try { return window.VeniaOS ? VeniaOS.get('core.catalog') : null; } catch(e){ return null; } })() || (window.STATE && STATE.styles) || [], out = [];   // Build 1095: the catalogue, so list products are named too
    ids.forEach(a => { const r = asset(a); ((r && r.styleIds) || []).forEach(s => { const st = all.find(x => x && x.id === s); const n = st && val(st.name || st.title); if (n && out.indexOf(n) < 0) out.push(n); }); });
    return out;
  }
  const titleCase = (s) => s.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase());

  /* ── 945: + New post ─────────────────────────────────────────────────── */
  // One change, one Undo: any new photo records and the post that uses them.
  function makePost(fields, added){
    const day = fields.date || '';
    const ids = (fields.assetIds || []).slice(0, 10);
    const vids = ids.filter(a => { const r = asset(a) || (added || []).find(x => x.id === a); return r && r.mediaType === 'video'; });
    const kind = fields.kind || (ids.length > 1 ? 'carousel' : vids.length ? 'reel' : 'single');
    const story = kind === 'story';
    const names = styleNames(ids);
    const title = val(fields.title) || (story ? 'Story: ' : '') + (names.length ? titleCase(names.slice(0, 2).join(' & ')) : (story ? (day ? dayWord(day) : 'later') : 'Post for ' + (day ? dayWord(day) : 'later')));
    const now = typeof mkNow === 'function' ? mkNow() : new Date().toISOString();
    const v = { platform: 'instagram', enabled: true, format: kind, caption: '', timezone: 'America/Los_Angeles', publishMode: 'manual' };
    if (day) v.scheduledAt = day;
    if (story) v.multiCaptions = true;   // a story's notes are one per frame
    let made = null;
    try {
      mkSocialTx(fields.label || (ids.length ? 'New ' + (story ? 'story' : 'post') + ' from ' + ids.length + ' photo' + (ids.length === 1 ? '' : 's') : 'Block out ' + (day ? dayWord(day) : (story ? 'a story' : 'a post'))), (added && added.length) ? ['mkAssets', 'mkPosts'] : ['mkPosts'], function(){
        (added || []).forEach(a => STATE.mkAssets.push(a));
        const seq = posts().filter(p => p.status !== 'archived' && p.status !== 'published' && typeof p.sequenceOrder === 'number').length;
        const p = {
          id: typeof mkSocialId === 'function' ? mkSocialId('PST') : 'PST_' + Date.now(),
          kind, title: title.slice(0, 90), assetIds: ids, variants: { instagram: v },
          styleIds: [], status: 'draft', blockingIssues: ids.length ? [] : ['No asset assigned'],
          sequenceOrder: (day && !story) ? seq : undefined, version: 1, createdAt: now, updatedAt: now,
        };
        ids.forEach(a => { const r = asset(a) || (added || []).find(x => x.id === a); ((r && r.styleIds) || []).forEach(s => { if (p.styleIds.indexOf(s) < 0) p.styleIds.push(s); }); });
        if (kind === 'carousel' && ids.length) p.carousel = { slides: ids.map((a, n) => ({ id: (typeof mkSocialId === 'function' ? mkSocialId('SLD') : 'SLD_' + Date.now()) + n, assetId: a, order: n })) };
        STATE.mkPosts.push(p); made = p;
        return p;
      });
    } catch(e) { toast((e && e.message) || 'That did not save'); return null; }
    try { if (has('socRender')) socRender(); } catch(e){}
    return made;
  }
  function openNew(id){ try { VN.closeSheet(); } catch(e){} try { if (window.SOC) SOC.sel = []; } catch(e){} if (has('socOpenPost')) socOpenPost(id); }
  function fromDevice(kind){
    const a = api(); if (!a.pickFiles) { toast('Photo upload is not available here'); return; }
    const story = kind === 'story';
    // the picker opens inside this tap; the post is made only once files are chosen
    a.pickFiles(null, (files) => {
      const p = makePost({ date: nextFree(story), kind: story ? 'story' : undefined, label: story ? 'New story from this device' : 'New post from this device' }); if (!p) return;
      openNew(p.id);
      setTimeout(() => { try { a.upload(p.id, files); } catch(e){} }, 60);
    });
  }
  function fromLibrary(kind){
    const a = api(); if (!a.library) return;
    const story = kind === 'story';
    a.library(null, { onPick: (ids, added) => {
      if (!ids.length) return;
      const p = makePost({ date: nextFree(story), assetIds: ids, kind: story ? 'story' : undefined }, added); if (p) openNew(p.id);
    } });
  }
  const KINDS = [['single', 'Single photo'], ['carousel', 'Carousel'], ['reel', 'Reel'], ['story', 'Story']];
  function blockOut(day, kind0){
    if (!window.VN || !VN.sheet) return;
    const body = document.createElement('div'); body.className = 'vn-sf-blk';
    const k0 = KINDS.some(k => k[0] === kind0) ? kind0 : 'single';
    const d0 = day || nextFree(k0 === 'story');
    body.innerHTML = '<p class="vn-sub">Keep a place for a post or story before you have the photo. It shows on the calendar as needing a photo.</p>'
      + '<label class="vn-pp-f"><span>Day</span><input type="date" data-sf="date" value="' + esc(d0) + '"></label>'
      + '<div class="vn-pp-f"><span>Format</span><div class="vn-sf-kinds" role="radiogroup">' + KINDS.map(k => '<button type="button" role="radio" aria-checked="' + (k[0] === k0) + '" class="vn-sf-kind' + (k[0] === k0 ? ' on' : '') + '" data-k="' + k[0] + '">' + k[1] + '</button>').join('') + '</div></div>'
      + '<label class="vn-pp-f"><span>What it is (optional)</span><input type="text" data-sf="title" maxlength="90" placeholder="For example: coat in motion, studio"></label>'
      + '<p class="vn-sub vn-sf-clash" aria-live="polite"></p>';
    const kindNow = () => (($('.vn-sf-kind.on', body) || {}).dataset || {}).k || 'single';
    const clash = () => { const d = $('[data-sf="date"]', body).value, st = kindNow() === 'story'; const n = d ? taken(d, null, st) : 0; $('.vn-sf-clash', body).textContent = n ? clashWords(n, d, st) + '.' : ''; };
    body.addEventListener('click', ev => { const b = ev.target.closest('.vn-sf-kind'); if (!b) return; $$('.vn-sf-kind', body).forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); }); clash(); });
    body.addEventListener('change', ev => { if (ev.target.matches('[data-sf="date"]')) clash(); });
    VN.sheet('Block out a day', body, { action: { label: 'Block out', run: () => {
      const date = $('[data-sf="date"]', body).value;
      const p = makePost({ date, kind: kindNow(), title: $('[data-sf="title"]', body).value });
      if (!p) return;
      try { VN.closeSheet(); } catch(e){}
      toast(date ? 'Blocked out ' + dayWord(date) : 'Saved with no day');
      try { VN.schedule(); } catch(e){}
    } } });
    clash();
  }
  function newPost(kind0){
    if (!window.VN || !VN.sheet) return false;
    const body = document.createElement('div'); body.className = 'vn-sf-new';
    let kind = kind0 === 'story' ? 'story' : 'post';
    const paint = () => {
      const st = kind === 'story', d = nextFree(st);
      body.innerHTML = '<div class="vn-sf-ptog" role="tablist">'
        + '<button type="button" role="tab" data-pk="post" aria-selected="' + !st + '"' + (st ? '' : ' class="on"') + '>Post</button>'
        + '<button type="button" role="tab" data-pk="story" aria-selected="' + st + '"' + (st ? ' class="on"' : '') + '>Story</button></div>'
        + '<p class="vn-sub">' + (st
          ? 'Start from photos or videos and the story goes on ' + esc(dayWord(d)) + ', the next day with no story. Each photo is one frame, with a note for what to add on it.'
          : 'Start from photos and the post goes on ' + esc(dayWord(d)) + ', the next free day. You can change anything on it.') + '</p>'
        + '<div class="vn-list">'
        + '<button type="button" class="vn-row vn-sf-opt" data-sf="device"><span>Upload from device<small>' + (st ? 'Photos or videos from this phone or computer' : 'Photos or one video from this phone or computer') + '</small></span><span class="vn-chev" aria-hidden="true">›</span></button>'
        + '<button type="button" class="vn-row vn-sf-opt" data-sf="lib"><span>Choose from Photos<small>Your product photos, uploads and the linked Drive folder</small></span><span class="vn-chev" aria-hidden="true">›</span></button>'
        + '<button type="button" class="vn-row vn-sf-opt" data-sf="block"><span>Block out a day<small>No photo yet: keep the day' + (st ? '' : ' and the format') + '</small></span><span class="vn-chev" aria-hidden="true">›</span></button>'
        + '</div>';
      const t = body.closest('.vn-sheet') && $('.vn-sheet-title, h2, h3', body.closest('.vn-sheet'));
      if (t && /^New (post|story)$/.test(t.textContent || '')) t.textContent = st ? 'New story' : 'New post';
    };
    body.addEventListener('click', ev => {
      const pk = ev.target.closest('[data-pk]'); if (pk) { kind = pk.dataset.pk; paint(); return; }
      const b = ev.target.closest('[data-sf]'); if (!b) return;
      const k = b.dataset.sf, sk = kind === 'story' ? 'story' : undefined;
      if (k === 'device') { try { VN.closeSheet(); } catch(e){} fromDevice(sk); }
      else if (k === 'lib') { try { VN.closeSheet(); } catch(e){} fromLibrary(sk); }
      else if (k === 'block') blockOut(null, sk);
    });
    paint();
    VN.sheet(kind === 'story' ? 'New story' : 'New post', body);
    return true;
  }
  (function wrapNew(){
    if (!has('socNewPost')) { setTimeout(wrapNew, 800); return; }
    if (window.socNewPost.__vn945) return;
    const o = window.socNewPost;
    const w = function(){ if (on() && newPost()) return; return o.apply(this, arguments); };
    w.__vn945 = true; window.socNewPost = w;
    setTimeout(wrapNew, 3000);    // put back if the classic script defines it again
  })();

  /* ── 946: the post sheet saves as you go ─────────────────────────────── */
  const FIELDS = ['soc-p-title', 'soc-p-cap', 'soc-p-date', 'soc-p-kind', 'soc-p-plat'];
  let pend = null, timer = 0;
  const fval = (id) => { const e = document.getElementById(id); return e ? e.value : null; };
  function avoidHits(t){ try { return window.VN && typeof VN.brandAvoidHits === 'function' ? VN.brandAvoidHits(t) : []; } catch(e){ return []; } }
  function flush(){
    clearTimeout(timer); timer = 0;
    const id = pend; pend = null;
    if (!id || !on()) return;
    const p = post(id); if (!p || p.status === 'published' || p.status === 'archived') return;
    if (fval('soc-p-cap') === null) return;
    const date = fval('soc-p-date') || '', plat = fval('soc-p-plat') || 'instagram', kind = fval('soc-p-kind') || p.kind;
    const title = fval('soc-p-title'), cap = fval('soc-p-cap');
    const old = (has('socVariant') ? socVariant(p) : null) || {};
    let extra = {}; try { extra = has('socSaveExtra') ? (window.socSaveExtra(id) || {}) : {}; } catch(e){ extra = {}; }
    const same = title === (p.title || '') && cap === (old.caption || '') && date === when(p) && kind === p.kind && plat === (old.platform || 'instagram')
      && JSON.stringify(extra) === JSON.stringify(Object.keys(extra).reduce((m, k) => { m[k] = old[k]; return m; }, {}));
    // the weekly plan's warning, checked again against the words now there
    let bi = null;
    const cc = (p.blockingIssues || []).filter(b => /^Check your copy/.test(String(b)));
    if (cc.length) {
      const hits = avoidHits([cap].concat(extra.multiCaptions && extra.photoCaptions ? Object.keys(extra.photoCaptions).map(k => extra.photoCaptions[k]) : []).join('\n'));
      const keep = (p.blockingIssues || []).filter(b => !/^Check your copy/.test(String(b)));
      bi = hits.length ? keep.concat(['Check your copy: words to avoid (' + hits.join(', ') + ')']) : keep;
      if (JSON.stringify(bi) === JSON.stringify(p.blockingIssues || [])) bi = null;
    }
    if (same && !bi) return;
    const patch = {};
    if (!same) {
      const variants = JSON.parse(JSON.stringify(p.variants || {}));
      Object.keys(variants).forEach(k => { if (variants[k]) variants[k].enabled = false; });
      variants[plat] = Object.assign({}, old, { platform: plat, enabled: true, format: kind, caption: cap,
        timezone: old.timezone || 'America/Los_Angeles', publishMode: old.publishMode || 'manual' }, extra);
      if (date) variants[plat].scheduledAt = date; else delete variants[plat].scheduledAt;
      Object.assign(patch, { title, kind, variants });
    }
    if (bi) patch.blockingIssues = bi;
    const movedDay = date && date !== when(p);
    try { mkPostUpdate(id, patch); } catch(e){ toast((e && e.message) || 'That did not save'); return; }
    if (movedDay) { const st = kind === 'story'; const n = taken(date, id, st); if (n) toast(clashWords(n, date, st) + ' too'); }
    if (bi && !bi.some(b => /^Check your copy/.test(String(b)))) toast('The caption has no words to avoid now');
    mark();
    try { if (has('socRender')) socRender(); } catch(e){}
    try { VN.schedule(); } catch(e){}
  }
  function mark(){
    const m = document.getElementById('soc-post-modal'); const t = m && $('.modal-title', m); if (!t) return;
    let s = $('.vn-sf-saved', m.querySelector('.modal-head') || m);
    if (!s) { s = document.createElement('span'); s.className = 'vn-sf-saved'; t.insertAdjacentElement('afterend', s); }
    s.textContent = 'Saved'; s.classList.add('on'); clearTimeout(s.__t); s.__t = setTimeout(() => s.classList.remove('on'), 1600);
  }
  function idOf(m){ const b = $('.modal-body', m); return b ? ((/socSavePost\('([^']+)'\)/.exec(b.innerHTML) || [])[1] || '') : ''; }
  function queue(m, fast){ const id = idOf(m); if (!id) return; if (pend && pend !== id) flush(); pend = id; clearTimeout(timer); timer = setTimeout(flush, fast ? 0 : 700); }
  function dress(m){
    if (!on()) return;
    const id = idOf(m); if (!id) return;
    const btns = $$('.modal-body button', m);
    const save = btns.find(b => /^socSavePost\(/.test(b.getAttribute('onclick') || ''));
    if (save && save.textContent !== 'Done') { save.textContent = 'Done'; save.classList.add('vn-sf-done'); }
    const cancel = btns.find(b => /socSheetClose\('soc-post-modal'\)/.test(b.getAttribute('onclick') || '') && /cancel/i.test(b.textContent || ''));
    if (cancel) cancel.classList.add('vn-sf-off');
    try { shorten(m, id); } catch(e){ console.warn('[VN socflow]', e); }
    // Build 1011: a story's words are notes for the frames, not a caption
    const cap = document.getElementById('soc-p-cap');
    const lt = cap && cap.previousElementSibling;
    if (lt && !lt.children.length) {
      if (!lt.__vnCap) lt.__vnCap = lt.textContent;
      const st = (fval('soc-p-kind') || (post(id) || {}).kind) === 'story';
      const want = st ? 'Notes (optional)' : lt.__vnCap;
      if (lt.textContent !== want) lt.textContent = want;
    }
  }
  (function watch(){
    if (!document.body) { setTimeout(watch, 800); return; }
    const hook = () => {
      const m = document.getElementById('soc-post-modal');
      if (m && !m.__vnSf) {
        m.__vnSf = true;
        new MutationObserver(() => dress(m)).observe(m, { childList: true });
        m.addEventListener('input', ev => { if (on() && FIELDS.indexOf(ev.target.id) >= 0) queue(m, false); });
        m.addEventListener('change', ev => { if (on() && (FIELDS.indexOf(ev.target.id) >= 0 || ev.target.closest('.vn-sp-caps'))) queue(m, ev.target.id !== 'soc-p-cap' && ev.target.id !== 'soc-p-title'); if (ev.target.id === 'soc-p-kind') dress(m); });
        // Done and ✕ save what is there first; Done then just closes.
        m.addEventListener('click', ev => {
          if (!on()) return;
          const b = ev.target.closest('button'); if (!b) return;
          const oc = b.getAttribute('onclick') || '';
          if (/^socSavePost\(/.test(oc)) { ev.preventDefault(); ev.stopImmediatePropagation(); if (!pend) pend = idOf(m); flush(); if (has('socSheetClose')) socSheetClose('soc-post-modal'); return; }
          if (/socSheetClose\('soc-post-modal'\)/.test(oc) || b.classList.contains('modal-close')) { if (!pend) pend = idOf(m); flush(); }
        }, true);
      }
      if (m) dress(m);
    };
    new MutationObserver(hook).observe(document.body, { childList: true });
    hook();
  })();
  /* ── 1015: a shorter post sheet ──────────────────────────────────────── */
  const setOff = (el, off) => { if (el && el.classList.contains('vn-sf-off') !== !!off) el.classList.toggle('vn-sf-off', !!off); };
  function shorten(m, id){
    const p = post(id); if (!p) return;
    const body = $('.modal-body', m); if (!body) return;
    const plat = document.getElementById('soc-p-plat'), kind = document.getElementById('soc-p-kind');
    const pf = plat && plat.parentElement, kf = kind && kind.parentElement;
    setOff(pf, true);
    const k = (kind && kind.value) || p.kind || 'single';
    const showKind = p.status !== 'published' && (!(p.assetIds || []).length || k === 'story' || k === 'document');
    setOff(kf, !showKind);
    const row = kf && kf.parentElement;
    if (row && row !== body) { setOff(row, !showKind); if (!row.classList.contains('vn-sf-one')) row.classList.add('vn-sf-one'); }
    const st = $$(':scope > div', body).find(el => el.firstChild && el.firstChild.nodeType === 3 && /^Status\s*$/.test(el.firstChild.data));
    setOff(st, true);
    // Enigma's reason, once the weekly plan's bar (which shows it) is gone
    const want = p.agentRationale && p.status !== 'proposed' ? 'Enigma’s reason: ' + String(p.agentRationale).slice(0, 400) : '';
    let why = $(':scope > .vn-sf-why', body);
    if (!want) { if (why) why.remove(); }
    else {
      if (!why) { why = document.createElement('p'); why.className = 'vn-sub vn-sf-why'; }
      if (why.textContent !== want) why.textContent = want;
      if (st && why.previousElementSibling !== st) st.insertAdjacentElement('afterend', why);
    }
  }
  function dressNow(){ const m = document.getElementById('soc-post-modal'); if (m) try { dress(m); } catch(e){} }
  // Archive: no pop-up; the post goes and Undo is offered.
  (function wrapArchive(){
    if (!has('socArchivePost')) { setTimeout(wrapArchive, 800); return; }
    if (window.socArchivePost.__vn1015) return;
    const o = window.socArchivePost;
    const w = function(id){
      if (!on() || !window.VN || typeof VN.undoBar !== 'function') return o.apply(this, arguments);
      const p = post(id); if (!p || p.status === 'published') return o.apply(this, arguments);
      if (pend === id) flush();
      try { mkPostUpdate(id, { status: 'archived' }); } catch(e){ toast((e && e.message) || 'That did not save'); return; }
      try { if (window.SOC && Array.isArray(SOC.sel)) SOC.sel = SOC.sel.filter(x => x !== id); } catch(e){}
      try { if (has('socSheetClose')) socSheetClose('soc-post-modal'); } catch(e){}
      try { if (has('socRender')) socRender(); } catch(e){}
      VN.undoBar('Archived: ' + (p.title || (isStory(p) ? 'story' : 'post')), () => { if (has('mkSocialUndo') && mkSocialUndo()) { try { socRender(); } catch(e){} VN.schedule(); } });
      VN.schedule();
    };
    w.__vn1015 = true; window.socArchivePost = w;
    setTimeout(wrapArchive, 3000);
  })();
  // however the sheet closes, what was typed is saved first
  (function wrapClose(){
    if (!has('socSheetClose')) { setTimeout(wrapClose, 800); return; }
    if (window.socSheetClose.__vn946) return;
    const o = window.socSheetClose;
    const w = function(id){ if (id === 'soc-post-modal' && pend) flush(); return o.apply(this, arguments); };
    w.__vn946 = true; window.socSheetClose = w;
  })();
  // leaving the page or putting the phone away keeps what was typed
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && pend) flush(); });
  window.addEventListener('pagehide', () => { if (pend) flush(); });

  /* ── 947: back from Instagram, read it again ─────────────────────────── */
  let lastRead = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !on() || !has('socIgRecheck')) return;
    const shared = window.__vnSharedAt && Date.now() - window.__vnSharedAt < 3 * 36e5;
    const inSocial = !!$('#cp-screen-mk.vn-active');
    if (!shared && !inSocial) return;
    if (Date.now() - lastRead < 60000) return;
    lastRead = Date.now();
    setTimeout(() => { try { socIgRecheck(); } catch(e){} }, 400);
  });

  /* ── 948: Calendar views ─────────────────────────────────────────────── */
  const CKEY = 'vn-soc-cal';
  let calView = 'list', monthAt = null;
  try { calView = localStorage.getItem(CKEY) === 'month' ? 'month' : 'list'; } catch(e){}
  const pic = (p) => { try { return has('socThumb') ? String(socThumb(p) || '') : ''; } catch(e){ return ''; } };
  function monthHTML(){
    const base = monthAt || (() => { const d = new Date(); d.setDate(1); d.setHours(12, 0, 0, 0); return d; })();
    monthAt = base;
    const y = base.getFullYear(), mo = base.getMonth();
    // Build 999: each picture's label says the post's state in the shared word (VN.socPostWord).
    const first = new Date(y, mo, 1, 12), days = new Date(y, mo + 1, 0).getDate();
    const lead = (first.getDay() + 6) % 7, today = ymd(new Date());
    const by = {};
    posts().forEach(p => { if (p.status === 'archived') return; const d = when(p) || (p.status === 'published' && p.publishedAt ? (has('socLocalDay') ? socLocalDay(p.publishedAt) : String(p.publishedAt).slice(0, 10)) : ''); if (d) (by[d] = by[d] || []).push(p); });
    let h = '<div class="vn-sf-mhead"><button type="button" class="vn-sf-nav" data-m="-1" aria-label="Previous month">‹</button><b>' + esc(first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })) + '</b><button type="button" class="vn-sf-nav" data-m="1" aria-label="Next month">›</button></div>'
      + '<div class="vn-sf-mgrid" role="grid">' + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(w => '<span class="vn-sf-wd">' + w + '</span>').join('');
    for (let i = 0; i < lead; i++) h += '<span class="vn-sf-cell vn-sf-pad"></span>';
    for (let n = 1; n <= days; n++) {
      const k = y + '-' + pad(mo + 1) + '-' + pad(n), list = by[k] || [];
      const past = k < today;
      h += '<div class="vn-sf-cell' + (k === today ? ' vn-sf-today' : '') + (past ? ' vn-sf-past' : '') + '" role="gridcell" data-day="' + k + '"><span class="vn-sf-n">' + n + '</span>'
        + list.slice(0, 2).map(p => { const u = pic(p); return '<button type="button" class="vn-sf-pt' + (p.status === 'published' ? ' vn-sf-live' : '') + (u ? '' : ' vn-sf-none') + (isStory(p) ? ' vn-sf-story' : '') + '" data-id="' + esc(p.id) + '" aria-label="' + esc((p.title || 'Post') + ', ' + ((VN.socPostWord && VN.socPostWord(p)) || (p.status === 'published' ? 'Posted' : 'Planned')).toLowerCase()) + '">' + (u ? '<img src="' + esc(u) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '<i>No photo</i>') + '</button>'; }).join('')
        + (list.length > 2 ? '<span class="vn-sf-more">+' + (list.length - 2) + '</span>' : '')
        + '</div>';
    }
    return h + '</div><p class="vn-sub vn-sf-mnote">Tap a picture to open the post. Tap an empty day to block it out.</p>';
  }
  function calendar(sc){
    const agenda = $('.soc-agenda', sc);
    let tog = $('.vn-sf-ctog', sc), month = $('.vn-sf-month', sc);
    const isCal = (() => { try { return SOC.view === 'calendar'; } catch(e){ return false; } })();
    const empty = $$('.soc-empty', sc).find(e => /No post carries a date/.test(e.textContent || ''));
    const anchor = agenda || empty;
    sc.classList.toggle('vn-sf-monthon', !!(isCal && anchor && calView === 'month'));
    if (!isCal || !anchor) { if (tog) tog.remove(); if (month) month.remove(); return; }
    if (empty) empty.classList.add('vn-sf-empty');
    if (!tog) {
      tog = document.createElement('div'); tog.className = 'vn-sf-ctog vn-seg'; tog.setAttribute('role', 'tablist');
      tog.addEventListener('click', ev => {
        const b = ev.target.closest('[data-cv]'); if (!b) return;
        calView = b.dataset.cv; try { localStorage.setItem(CKEY, calView); } catch(e){}
        VN.schedule();
      });
    }
    const th = '<button type="button" role="tab" data-cv="list" aria-selected="' + (calView === 'list') + '"' + (calView === 'list' ? ' class="on"' : '') + '>List</button><button type="button" role="tab" data-cv="month" aria-selected="' + (calView === 'month') + '"' + (calView === 'month' ? ' class="on"' : '') + '>Month</button>';
    if (tog.__h !== th) { tog.__h = th; tog.innerHTML = th; }
    if (anchor.previousElementSibling !== tog && !(month && anchor.previousElementSibling === month && month.previousElementSibling === tog)) anchor.insertAdjacentElement('beforebegin', tog);
    if (calView !== 'month') { if (month) month.remove(); return; }
    if (!month) {
      month = document.createElement('div'); month.className = 'vn-sf-month';
      month.addEventListener('click', ev => {
        const nv = ev.target.closest('[data-m]');
        if (nv) { const d = new Date(monthAt); d.setMonth(d.getMonth() + (+nv.dataset.m)); monthAt = d; month.__h = ''; VN.schedule(); return; }
        const pt = ev.target.closest('[data-id]');
        if (pt) { if (has('socOpenPost')) socOpenPost(pt.dataset.id); return; }
        const cell = ev.target.closest('[data-day]');
        if (cell && !$('[data-id]', cell)) blockOut(cell.dataset.day);
      });
    }
    if (tog.nextElementSibling !== month) tog.insertAdjacentElement('afterend', month);
    const html = monthHTML();
    if (month.__h !== html) { month.__h = html; month.innerHTML = html; }
  }
  /* ── 1011: a row of planned stories above the grid ───────────────────── */
  function storiesHTML(){
    const today = ymd(new Date());
    const list = posts().filter(p => isStory(p) && p.status !== 'archived' && p.status !== 'published' && (!when(p) || when(p) >= today))
      .sort((a, b) => (when(a) || '9999').localeCompare(when(b) || '9999'));
    return '<div class="vn-sf-strow" role="list">'
      + '<button type="button" class="vn-sf-sadd" data-sadd="1"><span aria-hidden="true">+</span><small>Story</small></button>'
      + list.map(p => {
        const u = pic(p), d = when(p), n = (p.assetIds || []).length;
        const lab = (d ? (d === today ? 'Today' : dayWord(d).replace(/^\w+, /, '')) : 'No day');
        return '<button type="button" role="listitem" class="vn-sf-sc' + (u ? '' : ' vn-sf-none') + '" data-id="' + esc(p.id) + '" aria-label="' + esc((p.title || 'Story') + ', ' + (d ? dayWord(d) : 'no day') + ', ' + (n ? n + ' frame' + (n === 1 ? '' : 's') : 'no photo yet')) + '">'
          + '<span class="vn-sf-ring">' + (u ? '<img src="' + esc(u) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '<i>No photo</i>') + '</span>'
          + '<small>' + esc(lab) + '</small></button>';
      }).join('')
      + '</div>';
  }
  function storiesRow(sc){
    const grid = $('#soc-grid', sc);
    let row = $('.vn-sf-stories', sc);
    if (!grid) { if (row) row.remove(); return; }
    if (!row) {
      row = document.createElement('div'); row.className = 'vn-sf-stories';
      row.addEventListener('click', ev => {
        if (ev.target.closest('[data-sadd]')) { newPost('story'); return; }
        const b = ev.target.closest('[data-id]'); if (b && has('socOpenPost')) socOpenPost(b.dataset.id);
      });
    }
    if (grid.previousElementSibling !== row) grid.insertAdjacentElement('beforebegin', row);
    const html = storiesHTML();
    if (row.__h !== html) { row.__h = html; row.innerHTML = html; }
  }
  (function hookAfter(){
    const m = window.VN && VN.mods && VN.mods.mk;
    if (!m) { setTimeout(hookAfter, 800); return; }
    if (m.after && m.after.__vn948) return;
    const o = m.after;
    const w = function(sc){ if (typeof o === 'function') o(sc); try { if (sc) calendar(sc); } catch(e){ console.warn('[VN socflow]', e); } try { if (sc) storiesRow(sc); } catch(e){ console.warn('[VN socflow]', e); } };
    w.__vn948 = true; m.after = w;
    VN.schedule();
  })();

  window.VN = window.VN || {};
  VN.socFlow = { newPost, blockOut, nextFree, flush, dressNow, _t: { makePost, fromDevice, fromLibrary, monthHTML, storiesHTML, queue, taken } };
})();
