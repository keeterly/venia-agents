/* Build 943: this week's posts, proposed from what you already have.
   Growth plan Phase 3 (Keeter: "Build Phase 3", Dec 15). From Monday, Today
   offers "Plan this week's posts". One tap asks Enigma for about three posts:
   each uses photos that haven't been posted or planned, names its series
   and concept where there are any, and comes with a caption, alt text, a
   day this week and, only from partners you've already worked with, its
   partners. One of the three is a test (a trial reel, a partner post, or a
   format you post less). A three-line note says how last week went.

   Nothing is posted or sent. The posts land in Social as proposals (status
   "proposed"), all in one change with one Undo. On each one's sheet a bar
   says Enigma proposed it, with Keep (it becomes an ordinary draft) and
   Delete (archived, with Undo). Today then shows "Review this week's posts"
   until each has been kept or deleted. A caption with words to avoid
   (Brand › Voice) gets a "Check before it goes out" line.

   It runs on a tap, not by itself: a run costs a few cents of Enigma and
   writes posts, so it waits for the person, and two devices can't both make
   one. Data: ordinary mkPosts records with planWeek (that Monday, YYYY-MM-DD)
   and planNote. No new table or key.

   Build 1012 (Keeter, Dec 16: "We also need social to be able to plan
   stories posts for us as well"): the same tap also proposes 2 to 4 stories.
   A story has 1 to 3 frames from the same unposted photos, a note for each
   frame (what text, link, poll or mention to add in Instagram) and a day;
   stories may share a day with a post. They are proposals like the posts:
   Keep or Delete, nothing is posted. */
(function(){
  if (window.__vnWeekPlan) return; window.__vnWeekPlan = true;
  const H = document.documentElement;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const on = () => H.classList.contains('vn-on');
  const toast = (m) => { try { showToast(m); } catch(e){ try { window.toast(m); } catch(_){} } };
  const val = (s) => String(s == null ? '' : s).trim();
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const S = () => window.STATE || {};
  const posts = () => (Array.isArray(S().mkPosts) ? S().mkPosts : []).filter(Boolean);
  const assets = () => (Array.isArray(S().mkAssets) ? S().mkAssets : []).filter(Boolean);
  const find = (k, id) => typeof mkFind === 'function' ? mkFind(k, id) : null;

  /* ── the week, on this device's clock ───────────────────────────────── */
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  function monday(d){ const x = new Date(d || Date.now()); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
  const weekOf = (d) => ymd(monday(d));
  function weekDays(wk){ const m = new Date(wk + 'T12:00:00'); return Array.from({ length: 7 }, (_, i) => { const x = new Date(m); x.setDate(m.getDate() + i); return ymd(x); }); }
  const WD = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const dayName = (d) => WD[(new Date(d + 'T12:00:00').getDay() + 6) % 7];

  const thisWeek = () => posts().filter(p => p.planWeek === weekOf() && p.status !== 'archived');
  const waiting = () => thisWeek().filter(p => p.status === 'proposed');
  // A week counts as planned once a run made posts, even if all were deleted, so it isn't offered (and paid for) twice.
  const hasPlan = () => posts().some(p => p.planWeek === weekOf());

  /* ── what Enigma may use ─────────────────────────────────────────────── */
  function pic(a){
    try { if (typeof window.socDrivePic === 'function') { const u = window.socDrivePic(a); if (u) return u; } } catch(e){}
    if (a && a.mediaType === 'video') return a.thumbUrl || '';
    return (a && (a.thumbUrl || a.sourceUrl)) || '';
  }
  function styleName(id){ const s = ((function(){ try { return window.VeniaOS ? VeniaOS.get('core.catalog') : null; } catch(e){ return null; } })() || S().styles || []).find(x => x && x.id === id); return s ? val(s.name || s.title) : ''; }   // Build 1095: the catalogue
  // Photos not in a live post and not in a post still planned.
  function candidates(max){
    const posted = typeof window.socPostedPhotos === 'function' ? window.socPostedPhotos() : {};
    const inPlan = new Set();
    posts().forEach(p => { if (p.status !== 'archived') (p.assetIds || []).forEach(a => inPlan.add(a)); });
    return assets().filter(a => a.status !== 'archived' && a.mediaType !== 'video' && !posted[a.id] && !inPlan.has(a.id) && pic(a))
      .sort((x, y) => String(y.createdAt || y.updatedAt || '').localeCompare(String(x.createdAt || x.updatedAt || '')))
      .slice(0, max);
  }
  function seriesList(){ return window.VN && VN.series ? VN.series.names() : []; }
  function knownPartners(){
    const out = [];
    posts().forEach(p => (p.partners || []).forEach(h => { if (h && out.indexOf(h) < 0) out.push(h); }));
    (S().prEditors || []).forEach(e => { const h = val(e && e.instagram).replace(/^@+/, '').replace(/[^A-Za-z0-9._]/g, ''); if (h && out.indexOf(h) < 0) out.push(h); });
    return out.slice(0, 40);
  }
  function concepts(){
    try { const c = window.veniaConcepts && window.veniaConcepts.active ? window.veniaConcepts.active() : []; return (c || []).map(x => val(x && (x.name || x.title))).filter(Boolean).slice(0, 10); } catch(e){ return []; }
  }
  // Last week from Instagram's own numbers: each post's reach against the
  // median of its format in the last 30 posts.
  function lastWeek(){
    const D = window.VN && VN.insights && VN.insights.data ? VN.insights.data() : null;
    if (!D || !Array.isArray(D.media)) return '';
    const prev = new Date(monday()); prev.setDate(prev.getDate() - 7);
    const a = prev.getTime(), b = monday().getTime();
    const med = (v) => { v = v.filter(x => typeof x === 'number' && isFinite(x)).sort((p, q) => p - q); if (!v.length) return null; const m = Math.floor(v.length / 2); return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
    const by = {}; D.media.forEach(m => { (by[m.kind] = by[m.kind] || []).push(m.reach); });
    const wk = D.media.filter(m => { const t = Date.parse(m.at) - 12 * 36e5; return t >= a && t < b; });
    if (!wk.length) return 'Last week: no posts.';
    return 'Last week (' + wk.length + ' posts): ' + wk.map(m => {
      const u = med(by[m.kind] || []);
      return String(m.kind || 'post').toLowerCase() + ' on ' + new Date(m.at).toLocaleDateString('en-US', { weekday: 'short' })
        + (typeof m.reach === 'number' ? ', reached ' + m.reach + (u ? ' (' + (m.reach / u).toFixed(1) + '× usual)' : '') : '')
        + (typeof m.saved === 'number' ? ', ' + m.saved + ' saves' : '') + (typeof m.shares === 'number' ? ', ' + m.shares + ' shares' : '');
    }).join('; ');
  }
  function voice(){
    let v = '';
    try { if (typeof veniaVoiceText === 'function') v += veniaVoiceText('mk'); } catch(e){}
    try { if (typeof veniaBrandIdentityText === 'function') v += veniaBrandIdentityText('mk'); } catch(e){}
    return v;
  }

  /* ── one run ─────────────────────────────────────────────────────────── */
  let running = false;
  async function plan(){
    if (running) return;
    if (typeof callClaude !== 'function') { toast('Enigma is not connected on this device'); return; }
    if (hasPlan()) { toast('This week already has its plan'); open(); return; }
    const cand = candidates(24);
    if (!cand.length) { toast('Every photo has been posted or planned. Add photos in Social first.'); return; }
    running = true;
    const body = document.createElement('div'); body.className = 'vn-wp';
    body.innerHTML = '<p class="vn-wp-st" aria-live="polite">Looking at ' + plural(cand.length, 'photo') + ' you haven’t posted…</p>';
    if (window.VN && VN.sheet) VN.sheet('This week’s plan', body, { onClose: () => {} });
    const st = $('.vn-wp-st', body);
    const wk = weekOf(), days = weekDays(wk), today = ymd(new Date());
    const free = days.filter(d => d >= today && !posts().some(p => p.status !== 'archived' && typeof socWhen === 'function' && socWhen(p) === d));
    try {
      const api = window.__vnSocPhotosApi;
      const blocks = [], okIds = [];
      for (const a of cand) {
        try {
          const blob = await api.blobOf(a);
          const bmp = await createImageBitmap(blob);
          const k = Math.min(1, 512 / Math.max(bmp.width, bmp.height));
          const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
          c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); if (bmp.close) bmp.close();
          const out = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.8));
          const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(out); });
          blocks.push({ type: 'text', text: 'Photo ' + a.id + (a.filename ? ' "' + String(a.filename).slice(0, 40) + '"' : '') + ((a.styleIds || []).length ? ' · ' + a.styleIds.map(styleName).filter(Boolean).join(', ') : '') });
          blocks.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } });
          okIds.push(a.id);
        } catch(e){}
      }
      if (!okIds.length) throw new Error('the photos could not be opened');
      if (st.isConnected) st.textContent = 'Enigma is choosing three posts and a few stories…';
      const sl = seriesList(), pl = knownPartners(), cc = concepts();
      const ins = window.VN && VN.insights && VN.insights.context ? VN.insights.context() : '';
      const sdays = days.filter(d => d >= today);
      const sys = 'You plan a small brand\'s Instagram week. You propose posts and stories for a person to review; you never post anything.' + voice()
        + '\n\nPropose exactly 3 posts and 2 to 4 stories for this week from the photos given. Rules for posts:'
        + '\n· Use only the photo ids given (the text line before each image). Never reuse a photo across posts. A carousel uses 2 to 6 photos that belong together.'
        + '\n· Kind is "single" or "carousel" (reels need video, which you do not have).'
        + '\n· Each post gets a day from this list: ' + (free.length ? free.join(', ') : days.join(', ')) + '. Prefer the best times in the insights. One post a day.'
        + '\n· Exactly one of the three is a test, and says what it tests in "test": a partner post, a format posted less often, or a series not posted lately.'
        + '\n· series: one of [' + sl.join(', ') + '] or empty. concept: one of [' + cc.join(', ') + '] or empty. Never invent one.'
        + '\n· partners: only handles from [' + pl.join(', ') + '], or none. Never invent a handle.'
        + '\n· caption: in the brand\'s voice, from what the photos show. Never invent a fact, price, date, place or person.'
        + '\n· altText: one plain sentence (at most 100 characters) per photo, in the order of assetIds, describing what is in it; never guess anyone\'s identity, age or body.'
        + '\n· note: three short lines on how last week went and what this week tries, from the numbers given only.'
        + '\nRules for stories:'
        + '\n· Each story has 1 to 3 frames, each frame one photo id given. Never use a photo already in a post or another story.'
        + '\n· Each story gets a day from this list: ' + (sdays.length ? sdays : days).join(', ') + '. A story may share a day with a post; at most one story a day.'
        + '\n· frameNotes: one short line per frame, in the order of assetIds, saying what to add on it in Instagram: a few words of text, a link sticker, a poll or a question, or a mention from the partners list. Never invent a fact, price, date, place, person or handle.'
        + '\nReturn ONLY one JSON object, no prose and no code fence: {"note":"line1\\nline2\\nline3","posts":[{"title","kind","date","assetIds":[],"series","concept","partners":[],"test":"","why":"one sentence","caption","altText":[]}],"stories":[{"title","date","assetIds":[],"frameNotes":[],"why":"one sentence"}]}';
      const text = (ins ? 'Account numbers:' + ins + '\n' : '') + lastWeek() + '\n\nThis week starts Monday ' + wk + '. ' + plural(okIds.length, 'photo') + ' not posted or planned follow.';
      const out = await callClaude(sys, null, [{ role: 'user', content: [{ type: 'text', text }].concat(blocks) }], undefined, { noAction: true });
      const s = String(out || ''), i0 = s.indexOf('{'), i1 = s.lastIndexOf('}');
      if (i0 < 0 || i1 <= i0) throw new Error('the plan came back empty');
      const j = JSON.parse(s.slice(i0, i1 + 1));
      const made = save(j, new Set(okIds), days, wk);
      running = false;
      if (!made.length) throw new Error('none of the proposed posts used the photos it was given');
      try { if (typeof socRender === 'function') socRender(); } catch(e){}
      try { VN.schedule(); } catch(e){}
      open();
    } catch(e) {
      running = false;
      if (st.isConnected) st.textContent = 'Couldn’t make this week’s plan: ' + ((e && e.message) || 'try again') + '. Nothing was saved.';
      else toast('Couldn’t make this week’s plan. Nothing was saved.');
    }
  }
  // Checked, then written as one change with one Undo.
  function save(j, okIds, days, wk){
    const sl = seriesList().map(x => x.toLowerCase()), pl = knownPartners().map(x => x.toLowerCase());
    const used = new Set();
    const note = String(j.note || '').split(/\n+/).map(val).filter(Boolean).slice(0, 3).join('\n').slice(0, 600);
    const list = (Array.isArray(j.posts) ? j.posts : []).slice(0, 4).map(p => {
      const raw = (Array.isArray(p.assetIds) ? p.assetIds : []).map(String);
      const alts0 = Array.isArray(p.altText) ? p.altText : [];
      const altBy = {}; raw.forEach((a, k) => { if (!altBy[a]) altBy[a] = alts0[k]; });
      const ids = raw.filter(a => okIds.has(a) && !used.has(a)).slice(0, 6);
      ids.forEach(a => used.add(a));
      if (!ids.length) return null;
      const kind = ids.length > 1 ? 'carousel' : 'single';
      const date = days.indexOf(String(p.date || '').slice(0, 10)) >= 0 ? String(p.date).slice(0, 10) : '';
      const series = sl.indexOf(val(p.series).toLowerCase()) >= 0 ? seriesList().find(x => x.toLowerCase() === val(p.series).toLowerCase()) : '';
      const partners = (Array.isArray(p.partners) ? p.partners : []).map(h => val(h).replace(/^@+/, '')).filter(h => pl.indexOf(h.toLowerCase()) >= 0).slice(0, 3);
      const altText = {}; ids.forEach(a => { const t = val(altBy[a]).slice(0, 100); if (t) altText[a] = t; });
      const caption = val(p.caption).slice(0, 2200);
      const hits = window.VN && typeof VN.brandAvoidHits === 'function' ? VN.brandAvoidHits(caption) : [];
      const why = [val(p.test) ? 'Test: ' + val(p.test) : '', val(p.why), val(p.concept) && concepts().map(x => x.toLowerCase()).indexOf(val(p.concept).toLowerCase()) >= 0 ? 'Concept: ' + val(p.concept) : ''].filter(Boolean).join(' · ').slice(0, 400);
      return { ids, kind, date, series, partners, altText, caption, hits, why, title: val(p.title).slice(0, 90) || 'Post for ' + (date ? dayName(date) : 'this week'), test: !!val(p.test) };
    }).filter(Boolean);
    // Build 1012: stories, from photos the posts above didn't take
    const today = ymd(new Date());
    const sdayList = [];
    const stories = (Array.isArray(j.stories) ? j.stories : []).slice(0, 4).map(st => {
      const raw = (Array.isArray(st.assetIds) ? st.assetIds : []).map(String);
      const notes0 = Array.isArray(st.frameNotes) ? st.frameNotes : [];
      const noteBy = {}; raw.forEach((a, k) => { if (!noteBy[a]) noteBy[a] = notes0[k]; });
      const ids = raw.filter(a => okIds.has(a) && !used.has(a)).slice(0, 3);
      ids.forEach(a => used.add(a));
      if (!ids.length) return null;
      let date = days.indexOf(String(st.date || '').slice(0, 10)) >= 0 ? String(st.date).slice(0, 10) : '';
      if (date && (date < today || sdayList.indexOf(date) >= 0)) date = '';
      if (date) sdayList.push(date);
      const caps = {}; ids.forEach(a => { const t = val(noteBy[a]).slice(0, 300); if (t) caps[a] = t; });
      const all = Object.keys(caps).map(k => caps[k]).join('\n');
      const hits = window.VN && typeof VN.brandAvoidHits === 'function' ? VN.brandAvoidHits(all) : [];
      const t0 = val(st.title).replace(/^story:\s*/i, '').slice(0, 80);
      return { story: true, ids, kind: 'story', date, caps, hits, why: val(st.why).slice(0, 400), title: 'Story: ' + (t0 || (date ? dayName(date) : 'this week')) };
    }).filter(Boolean);
    const nPosts = list.length;
    stories.forEach(x => list.push(x));
    if (!list.length || typeof mkSocialTx !== 'function') return [];
    const now = typeof mkNow === 'function' ? mkNow() : new Date().toISOString();
    const made = [];
    try {
      mkSocialTx('Plan this week: ' + [nPosts ? plural(nPosts, 'post') : '', stories.length ? plural(stories.length, 'story').replace(/storys$/, 'stories') : ''].filter(Boolean).join(' and '), ['mkPosts'], function(){
        list.forEach((x, n) => {
          const v = { platform: 'instagram', enabled: true, format: x.kind, caption: x.story ? '' : x.caption, timezone: 'America/Los_Angeles', publishMode: 'manual' };
          if (x.date) v.scheduledAt = x.date;
          if (x.story) { v.multiCaptions = true; if (Object.keys(x.caps).length) v.photoCaptions = x.caps; }
          const p = {
            id: typeof mkSocialId === 'function' ? mkSocialId('PST') : 'PST_' + Date.now() + n,
            kind: x.kind, title: x.title, assetIds: x.ids.slice(), variants: { instagram: v }, styleIds: [],
            status: 'proposed', agentRationale: x.why || undefined,
            blockingIssues: x.hits.length ? ['Check your copy: words to avoid (' + x.hits.join(', ') + ')'] : [],
            series: x.series || undefined, partners: x.partners && x.partners.length ? x.partners : undefined,
            altText: x.altText && Object.keys(x.altText).length ? x.altText : undefined,
            planWeek: wk, planNote: note || undefined, planTest: x.test || undefined,
            version: 1, createdAt: now, updatedAt: now,
          };
          if (x.kind === 'carousel') p.carousel = { slides: x.ids.map((a, k) => ({ id: (typeof mkSocialId === 'function' ? mkSocialId('SLD') : 'SLD_' + Date.now()) + k, assetId: a, order: k })) };
          // the styles in its photos, so the post knows what it shows
          x.ids.forEach(a => { const as = find('mkAssets', a); ((as && as.styleIds) || []).forEach(s => { if (p.styleIds.indexOf(s) < 0) p.styleIds.push(s); }); });
          STATE.mkPosts.push(p); made.push(p);
        });
        return made;
      });
    } catch(e) { toast((e && e.message) || 'That plan did not save'); return []; }
    try { if (typeof logActivity === 'function') logActivity('Enigma proposed ' + plural(nPosts, 'post') + (stories.length ? ' and ' + stories.length + (stories.length === 1 ? ' story' : ' stories') : '') + ' for the week of ' + wk); } catch(e){}
    return made;
  }

  /* ── reviewing it ────────────────────────────────────────────────────── */
  function openPost(id){
    try { VN.closeSheet(); } catch(e){}
    try { window.cpGoto('mk'); } catch(e){}
    setTimeout(() => { try { window.agNavGo('mk', 'social'); } catch(e){} setTimeout(() => { try { window.socOpenPost(id); } catch(e){} }, 220); }, 150);
  }
  function keep(id){
    const p = find('mkPosts', id); if (!p || p.status !== 'proposed') return false;
    try { mkPostUpdate(id, { status: 'draft' }); } catch(e){ toast((e && e.message) || 'That did not save'); return false; }
    try { if (typeof socRender === 'function') socRender(); } catch(e){}
    toast('Kept as a draft'); VN.schedule(); return true;
  }
  function drop(id){
    const p = find('mkPosts', id); if (!p || p.status === 'published') return false;
    try { mkPostUpdate(id, { status: 'archived' }); } catch(e){ toast((e && e.message) || 'That did not save'); return false; }
    try { if (typeof socRender === 'function') socRender(); } catch(e){}
    toast('Deleted. Undo is in Social.'); VN.schedule(); return true;
  }
  function open(){
    if (!window.VN || !VN.sheet) return;
    const list = thisWeek().slice().sort((a, b) => String((a.variants && a.variants.instagram && a.variants.instagram.scheduledAt) || '').localeCompare(String((b.variants && b.variants.instagram && b.variants.instagram.scheduledAt) || '')));
    const note = (list.find(p => p.planNote) || {}).planNote || '';
    const body = document.createElement('div'); body.className = 'vn-wp';
    const draw = () => {
      const L = thisWeek().slice().sort((a, b) => list.indexOf(a) - list.indexOf(b));
      body.innerHTML = (note ? '<div class="vn-wp-note">' + note.split('\n').map(l => '<p>' + esc(l) + '</p>').join('') + '</div>' : '')
        + (L.length ? '<div class="vn-list">' + L.map(p => {
          const v = (p.variants && p.variants.instagram) || {}, a = find('mkAssets', (p.assetIds || [])[0]);
          const when = v.scheduledAt ? dayName(v.scheduledAt) : 'No day yet';
          const tags = [p.series, p.planTest ? 'Test' : '', (p.partners || []).length ? 'with ' + p.partners.map(h => '@' + h).join(' ') : ''].filter(Boolean).join(' · ');
          return '<div class="vn-row vn-wp-row" data-id="' + esc(p.id) + '">'
            + (a && pic(a) ? '<img src="' + esc(pic(a)) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '<i></i>')
            + '<span class="vn-wp-m"><b>' + esc(p.title || 'Post') + '</b><small>' + esc(when + ' · ' + plural((p.assetIds || []).length, p.kind === 'story' ? 'frame' : 'photo') + (tags ? ' · ' + tags : '')) + '</small>'
            + (p.agentRationale ? '<small class="vn-wp-why">' + esc(p.agentRationale) + '</small>' : '') + '</span>'
            + '<span class="vn-wp-acts">' + (p.status === 'proposed' ? '<button type="button" class="vn-btn" data-wp="keep">Keep</button><button type="button" class="vn-btn" data-wp="drop">Delete</button>' : '<span class="vn-wp-kept">Kept</span>')
            + '<button type="button" class="vn-sp-link" data-wp="open">Open</button></span></div>';
        }).join('') + '</div>' : '<p class="vn-sub">All of this week’s proposals were deleted.</p>')
        + '<p class="vn-sub vn-wp-foot">Nothing is posted. Kept posts and stories are drafts in Social; edit any of them there.</p>';
    };
    draw();
    body.addEventListener('click', ev => {
      const b = ev.target.closest('[data-wp]'); if (!b) return;
      const id = b.closest('[data-id]').dataset.id;
      if (b.dataset.wp === 'open') openPost(id);
      else if (b.dataset.wp === 'keep') { if (keep(id)) draw(); }
      else if (b.dataset.wp === 'drop') { if (drop(id)) draw(); }
    });
    VN.sheet('This week’s plan', body);
  }

  /* ── the bar on a proposed post's sheet ─────────────────────────────── */
  function paint(m){
    const body = $('.modal-body', m); if (!body) return;
    let bar = $(':scope > .vn-wp-bar', body);
    const id = on() ? ((/socSavePost\('([^']+)'\)/.exec(body.innerHTML) || [])[1] || window.__vnSocOpen || '') : '';
    const p = id ? find('mkPosts', id) : null;
    if (!p || p.status !== 'proposed' || !p.planWeek) { if (bar) bar.remove(); return; }
    if (!bar) {
      bar = document.createElement('div'); bar.className = 'vn-wp-bar';
      bar.addEventListener('click', ev => {
        const b = ev.target.closest('[data-wpb]'); if (!b) return;
        const ok = b.dataset.wpb === 'keep' ? keep(bar.dataset.id) : drop(bar.dataset.id);
        if (ok && b.dataset.wpb === 'drop') { try { socSheetClose('soc-post-modal'); } catch(e){} }
        else if (ok) bar.remove();
      });
    }
    bar.dataset.id = p.id;
    const html = '<div><b>Enigma proposed this for the week</b>' + (p.agentRationale ? '<small>' + esc(p.agentRationale) + '</small>' : '') + '</div>'
      + '<span><button type="button" class="vn-btn" data-wpb="keep">Keep</button><button type="button" class="vn-btn" data-wpb="drop">Delete</button></span>';
    if (bar.__h !== html) { bar.__h = html; bar.innerHTML = html; }
    if (body.firstElementChild !== bar) body.insertBefore(bar, body.firstChild);
  }
  (function watch(){
    if (!document.body) { setTimeout(watch, 800); return; }
    const hook = () => {
      const m = document.getElementById('soc-post-modal');
      if (m && !m.__vnWp) { m.__vnWp = true; new MutationObserver(() => paint(m)).observe(m, { childList: true }); }
      if (m) paint(m);
    };
    new MutationObserver(hook).observe(document.body, { childList: true });
    hook();
  })();

  /* ── Today's one item ────────────────────────────────────────────────── */
  function canPlan(){
    if (typeof mkSocialTx !== 'function' || typeof callClaude !== 'function') return false;
    try { if (typeof agentCanWriteModule === 'function' && !agentCanWriteModule('growth')) return false; } catch(e){}
    // Build 1087: VN.modOn never existed, so this check never ran and the row
    // showed in workspaces without Social. veniaModOn is the app's own answer.
    try { if (typeof window.veniaModOn === 'function' && !window.veniaModOn('social')) return false; } catch(e){}
    return true;
  }
  function today(){
    if (!canPlan()) return null;
    const all = thisWeek(), w = waiting();
    if (w.length) return { key: 'wp-review', title: 'Review this week’s plan', sub: plural(w.length, 'proposal') + ' from Enigma to keep or delete', run: open };
    if (all.length || hasPlan()) return null;
    if (!candidates(1).length) return null;
    return { key: 'wp-plan', title: 'Plan this week’s posts and stories', sub: 'Enigma proposes about 3 posts and a few stories from photos you haven’t posted', run: plan };
  }
  window.VN = window.VN || {};
  VN.weekPlan = { today, plan, open, keep, drop, weekOf, candidates, _t: { save } };
})();
