/* Builds 939-940: what each post is testing, and help getting it out.
   Keeter asked for the growth plan's Phase 2 ("Build Phase 2", Dec 15).
   The plan said: tag posts so results can be compared, test trial reels and
   collaborations, and let Enigma draft the caption and alt text in place.

   On a post's sheet (new design only), under the caption:
     Series     one of the brand's recurring series (Brand › Series), or a new name
     Partners   up to 3 Instagram handles invited as collaborators
     Trial reel reels only: share it to non-followers first
     Alt text   one line per photo, for people who use a screen reader
   Each field saves when it changes, on its own, with one Undo. A published
   post can still be given its series, partners and trial mark, because they
   describe what was tested (saved as reconciliation, the classic rule for
   published posts). Nothing is posted from VENIA OS: Ready to post lists
   what to set in Instagram, with Copy buttons.

   ✦ Draft caption writes into the caption box only. Nothing saves until Save,
   and "Put back" returns the old words. ✦ Draft alt text fills the boxes in
   the alt text sheet the same way. Both send the post's photos (small copies)
   to Enigma with the brand's voice.

   Data, all additive on the post record (mkPosts):
     series: string, partners: ['handle'], trialReel: bool, altText: {assetId: text}
   Brand keeps the list of series in brPrefs.series (array of names). */
(function(){
  if (window.__vnPostPlus) return; window.__vnPostPlus = true;
  const H = document.documentElement;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const on = () => H.classList.contains('vn-on');
  const toast = (m) => { try { showToast(m); } catch(e){ try { window.toast(m); } catch(_){} } };
  const ok = () => typeof mkFind === 'function' && window.STATE;
  const post = (id) => ok() ? mkFind('mkPosts', id) : null;
  const asset = (id) => ok() ? mkFind('mkAssets', id) : null;
  const val = (s) => String(s == null ? '' : s).trim();
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const live = (p) => p && p.status === 'published';
  const isVideo = (a) => !!a && a.mediaType === 'video';

  /* ── the plan's eight series, offered in Brand, never written unasked ── */
  const SUGGESTED = ['Material Studies', 'Design Notes', 'In Context', 'Objects', 'Atelier', 'Archive', 'Collection', 'Worn By'];
  function seriesList(){
    const p = (window.STATE && STATE.brPrefs) || {};
    const s = Array.isArray(p.series) ? p.series : [];
    return s.map(val).filter(Boolean);
  }
  // The brand's list first, then any other name a post already uses.
  function seriesNames(){
    const out = seriesList();
    ((window.STATE && STATE.mkPosts) || []).forEach(p => { const s = val(p && p.series); if (s && !out.some(x => x.toLowerCase() === s.toLowerCase())) out.push(s); });
    return out;
  }
  function partnerNames(){
    const out = [];
    ((window.STATE && STATE.mkPosts) || []).forEach(p => ((p && p.partners) || []).forEach(h => { if (h && out.indexOf(h) < 0) out.push(h); }));
    return out;
  }
  // "@a, b  @c" -> ['a', 'b', 'c'], at most three (Instagram's limit).
  function handles(s){
    const seen = [];
    String(s || '').split(/[\s,;]+/).map(h => h.replace(/^@+/, '').replace(/[^A-Za-z0-9._]/g, '').slice(0, 30)).filter(Boolean)
      .forEach(h => { if (seen.map(x => x.toLowerCase()).indexOf(h.toLowerCase()) < 0) seen.push(h); });
    return seen;
  }

  /* ── the one write ───────────────────────────────────────────────────── */
  function setPost(id, patch, label){
    const p = post(id); if (!p || typeof mkPostUpdate !== 'function') return false;
    try { mkPostUpdate(id, patch, live(p) ? { reconciliation: true } : undefined); }
    catch(e) { toast((e && e.message) || 'That did not save'); return false; }
    try { if (typeof socRender === 'function') socRender(); } catch(e){}
    toast(label || 'Saved');
    paintAll();
    return true;
  }

  /* ── the block on the post's sheet ──────────────────────────────────── */
  function postIdOf(m){
    const b = $('.modal-body', m); if (!b) return '';
    return (/socSavePost\('([^']+)'\)/.exec(b.innerHTML) || [])[1] || window.__vnSocOpen || '';
  }
  function imagesOf(p){ return (p.assetIds || []).map(asset).filter(a => a && !isVideo(a)); }
  function isReel(p){
    const k = document.getElementById('soc-p-kind');
    return (k && !k.disabled ? k.value : p.kind) === 'reel';
  }
  function html(p){
    const pub = live(p);
    const imgs = imagesOf(p), alt = p.altText || {};
    const nAlt = imgs.filter(a => val(alt[a.id])).length;
    const sl = seriesNames(), pl = partnerNames();
    let h = '<div class="vn-pp-h"><b>What this post tests</b><span>Tag it so Insights can compare results.</span></div>'
      + '<label class="vn-pp-f"><span>Series</span><input type="text" data-pp="series" list="vn-pp-series" placeholder="' + (sl.length ? 'Pick or type a series' : 'For example: Atelier') + '" value="' + esc(p.series || '') + '" maxlength="60" autocomplete="off"></label>'
      + '<datalist id="vn-pp-series">' + sl.map(s => '<option value="' + esc(s) + '">').join('') + '</datalist>'
      + '<label class="vn-pp-f"><span>' + (p.kind === 'story' ? 'Mentions' : 'Partners') + '</span><input type="text" data-pp="partners" list="vn-pp-partners" placeholder="@handle, up to 3" value="' + esc((p.partners || []).map(x => '@' + x).join(', ')) + '" autocomplete="off" autocapitalize="off" spellcheck="false"></label>'
      + '<datalist id="vn-pp-partners">' + pl.map(s => '<option value="@' + esc(s) + '">').join('') + '</datalist>';
    if (isReel(p) || p.trialReel) h += '<label class="vn-sp-csw vn-pp-sw"><span><b>Trial reel</b><small>Shown to people who don’t follow you first</small></span>'
      + '<input type="checkbox" role="switch" data-pp="trial"' + (p.trialReel ? ' checked' : '') + '><i aria-hidden="true"></i></label>';
    // Build 944: a posted post gathers what its partners need.
    if (pub && (p.assetIds || []).some(a => asset(a))) h += '<button type="button" class="vn-row vn-pp-alt" data-pp="kit"><span>Share kit<small>' + ((p.partners || []).length ? 'Photos, link, credits and a message for ' + p.partners.map(x => '@' + x).join(', ') : 'Photos, link and credits to send to anyone who was part of it') + '</small></span><span class="vn-chev" aria-hidden="true">›</span></button>';
    if (!pub && imgs.length && p.kind !== 'story') h += '<button type="button" class="vn-row vn-pp-alt" data-pp="alt"><span>Alt text<small>' + (nAlt ? nAlt + ' of ' + imgs.length + ' written' : 'Describes each photo for people who use a screen reader') + '</small></span><span class="vn-chev" aria-hidden="true">›</span></button>';
    return h;
  }
  function wire(box){
    box.addEventListener('change', ev => {
      const t = ev.target, k = t.dataset && t.dataset.pp, id = box.dataset.id, p = post(id); if (!k || !p) return;
      if (k === 'series') {
        const s = val(t.value).slice(0, 60);
        const known = seriesNames().find(x => x.toLowerCase() === s.toLowerCase());
        const v = known || s;
        if (v === val(p.series)) { t.value = v; return; }
        setPost(id, { series: v || undefined }, v ? 'Series: ' + v : 'Series removed');
      } else if (k === 'partners') {
        const hs = handles(t.value), cut = hs.length > 3;
        const v = hs.slice(0, 3);
        t.value = v.map(x => '@' + x).join(', ');
        if (JSON.stringify(v) === JSON.stringify(p.partners || [])) return;
        setPost(id, { partners: v.length ? v : undefined }, cut ? 'Instagram takes 3 partners, so the first 3 are kept' : v.length ? 'Partners saved' : 'Partners removed');
      } else if (k === 'trial') {
        setPost(id, { trialReel: t.checked || undefined }, t.checked ? 'Marked as a trial reel' : 'Not a trial reel');
      }
    });
    box.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.matches('input[type="text"]')) { ev.preventDefault(); ev.target.blur(); } });
    box.addEventListener('click', ev => {
      if (ev.target.closest('[data-pp="alt"]')) altSheet(box.dataset.id);
      if (ev.target.closest('[data-pp="kit"]')) { const api = window.__vnSocPhotosApi; if (api && api.readyToPost) api.readyToPost(box.dataset.id); }
    });
  }
  function paint(m){
    const body = $('.modal-body', m); if (!body) return;
    let box = $(':scope > .vn-pp', body);
    const id = on() ? postIdOf(m) : '';
    const p = id ? post(id) : null;
    const cap = $('#soc-p-cap', body), field = cap && cap.parentElement;
    if (!p || !field || field.parentElement !== body) { if (box) box.remove(); capPaint(body, null); return; }
    if (!box) { box = document.createElement('div'); box.className = 'vn-pp'; wire(box); }
    // after the caption, or after the photo captions that sit under it
    const caps = $(':scope > .vn-sp-caps', body);
    const after = caps && caps.previousElementSibling === field ? caps : field;
    if (after.nextElementSibling !== box) after.insertAdjacentElement('afterend', box);
    capPaint(body, p);
    const k = document.getElementById('soc-p-kind');
    const sig = JSON.stringify([p.id, p.status, p.series, p.partners, p.trialReel, p.altText, p.assetIds, k && k.value, seriesNames()]);
    if (box.__sig === sig && box.dataset.id === p.id) return;
    // don't redraw over a field someone is typing in
    if (box.contains(document.activeElement) && box.dataset.id === p.id && document.activeElement.matches('input[type="text"]')) return;
    box.dataset.id = p.id; box.__sig = sig; box.innerHTML = html(p);
  }
  function paintAll(){ const m = document.getElementById('soc-post-modal'); if (m) paint(m); }

  /* ── ✦ Draft caption, into the caption box ──────────────────────────── */
  function capPaint(body, p){
    const cap = $('#soc-p-cap', body);
    let bar = $('.vn-pp-capbar', body);
    if (!p || !cap || cap.disabled || live(p)) { if (bar) bar.remove(); return; }
    if (!bar) {
      bar = document.createElement('div'); bar.className = 'vn-pp-capbar';
      bar.innerHTML = '<button type="button" class="vn-sp-link" data-cap-draft>✦ Draft caption</button><button type="button" class="vn-sp-link" data-cap-back hidden>Put back</button><span class="vn-pp-capst" aria-live="polite"></span>';
      bar.addEventListener('click', ev => {
        if (ev.target.closest('[data-cap-draft]')) draftCaption(bar);
        else if (ev.target.closest('[data-cap-back]')) {
          const c = document.getElementById('soc-p-cap'); if (!c || bar.__old == null) return;
          c.value = bar.__old; bar.__old = null; ev.target.hidden = true; $('.vn-pp-capst', bar).textContent = '';
          c.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
    }
    bar.dataset.id = p.id;
    if (cap.nextElementSibling !== bar) cap.insertAdjacentElement('afterend', bar);
  }
  const has = (n) => typeof window[n] === 'function' || (typeof globalThis[n] === 'function');
  function voice(){
    let v = '';
    try { if (typeof veniaVoiceText === 'function') v += veniaVoiceText('mk'); } catch(e){}
    try { if (typeof veniaBrandIdentityText === 'function') v += veniaBrandIdentityText('mk'); } catch(e){}
    return v;
  }
  function styleNames(p){
    const S = window.STATE || {}, all = (function(){ try { return window.VeniaOS ? VeniaOS.get('core.catalog') : null; } catch(e){ return null; } })() || (S.product && S.product.styles) || S.styles || [];   // Build 1095: the catalogue, so list products are named too
    return (p.styleIds || []).map(id => { const s = Array.isArray(all) ? all.find(x => x && x.id === id) : null; return s ? val(s.name || s.title) : ''; }).filter(Boolean);
  }
  function recentCaptions(exceptId){
    const out = [];
    ((window.STATE && STATE.mkPosts) || []).filter(p => p && p.id !== exceptId && p.status === 'published')
      .sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')))
      .forEach(p => { const v = (typeof socVariant === 'function' ? socVariant(p) : null) || {}; const c = val(v.caption); if (c && out.length < 5) out.push(c.slice(0, 600)); });
    return out;
  }
  async function smallJpeg(a, side){
    const api = window.__vnSocPhotosApi;
    if (!api || typeof api.blobOf !== 'function') throw new Error('photos are not available');
    const blob = await api.blobOf(a);
    const bmp = await createImageBitmap(blob);
    const k = Math.min(1, side / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); if (bmp.close) bmp.close();
    const out = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.82));
    const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(out); });
    return { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } };
  }
  async function photoBlocks(list, max){
    const out = [];
    for (const a of list.slice(0, max)) { try { out.push(await smallJpeg(a, 900)); } catch(e){} }
    return out;
  }
  function postFacts(p){
    const kind = (document.getElementById('soc-p-kind') || {}).value || p.kind;
    const title = val((document.getElementById('soc-p-title') || {}).value || p.title);
    return [
      title ? 'Post: ' + title : '',
      'Format: ' + kind,
      val(p.series) ? 'Series: ' + p.series : '',
      (p.partners || []).length ? 'Made with: ' + p.partners.map(h => '@' + h).join(', ') : '',
      styleNames(p).length ? 'Pieces in it: ' + styleNames(p).join(', ') : '',
      p.trialReel ? 'A trial reel, shown to non-followers first.' : ''
    ].filter(Boolean).join('\n');
  }
  async function draftCaption(bar){
    const id = bar.dataset.id, p = post(id), c = document.getElementById('soc-p-cap'), st = $('.vn-pp-capst', bar);
    if (!p || !c) return;
    if (!has('callClaude')) { toast('Enigma is not connected on this device'); return; }
    const btn = $('[data-cap-draft]', bar); btn.disabled = true; st.textContent = 'Drafting…';
    try {
      const imgs = await photoBlocks(imagesOf(p), 4);
      const old = recentCaptions(id);
      const sys = 'You write Instagram captions for a brand, in its own voice.' + voice()
        + '\n\nWrite ONE caption for the post described, from what the photos show and the facts given. Never invent a fact, a price, a date, a place or a person. '
        + 'Match the length and manner of the brand\'s recent captions when they are given. No hashtags unless the recent captions use them. '
        + 'Return only the caption text, no quotes, no notes, no options.';
      const text = postFacts(p) + (old.length ? '\n\nRecent captions on this account, for its manner:\n- ' + old.join('\n- ') : '')
        + (val(c.value) ? '\n\nThe caption box now says (improve on it, keep any facts in it):\n' + val(c.value) : '')
        + (imgs.length ? '' : '\n\nNo photos could be attached.');
      const out = await callClaude(sys, null, [{ role: 'user', content: [{ type: 'text', text }].concat(imgs) }], undefined, { noAction: true });
      const draft = val(String(out || '').replace(/^["“]|["”]$/g, ''));
      if (!draft) throw new Error('the draft came back empty');
      if (bar.__old == null) bar.__old = c.value;
      c.value = draft.slice(0, 2200);
      c.dispatchEvent(new Event('input', { bubbles: true }));
      $('[data-cap-back]', bar).hidden = false;
      st.textContent = 'Drafted. Save keeps it.';
    } catch(e) { st.textContent = ''; toast('Couldn’t draft a caption: ' + ((e && e.message) || 'try again')); }
    btn.disabled = false;
  }

  /* ── alt text, one line per photo ───────────────────────────────────── */
  function pic(a){
    try { if (typeof window.socDrivePic === 'function') { const u = window.socDrivePic(a); if (u) return u; } } catch(e){}
    return (a && (a.thumbUrl || a.sourceUrl)) || '';
  }
  function altSheet(id){
    const p = post(id); if (!p || !window.VN || !VN.sheet) return;
    const imgs = imagesOf(p), alt = p.altText || {};
    const body = document.createElement('div'); body.className = 'vn-pp-alts';
    body.innerHTML = '<p class="vn-sub">Instagram reads this aloud to people who can’t see the photo. One plain sentence on what is in it. You paste each into Instagram’s Advanced settings › Accessibility when you post.</p>'
      + '<div class="vn-pp-altbar"><button type="button" class="vn-sp-link" data-alt-draft>✦ Draft alt text</button><span class="vn-pp-capst" aria-live="polite"></span></div>'
      + imgs.map((a, k) => '<div class="vn-sp-crow"><div class="vn-sp-cth"><img src="' + esc(pic(a)) + '" alt="" loading="lazy" referrerpolicy="no-referrer"><span class="vn-sp-n">' + (k + 1) + '</span></div>'
        + '<textarea rows="2" maxlength="100" data-alt="' + esc(a.id) + '" placeholder="Photo ' + (k + 1) + ': what is in it">' + esc(alt[a.id] || '') + '</textarea></div>').join('');
    const save = () => {
      const q = post(id); if (!q) return;
      const map = Object.assign({}, q.altText || {});
      $$('[data-alt]', body).forEach(t => { const v = val(t.value).slice(0, 100); if (v) map[t.dataset.alt] = v; else delete map[t.dataset.alt]; });
      if (JSON.stringify(map) === JSON.stringify(q.altText || {})) { VN.closeSheet ? VN.closeSheet() : $('.vn-sheet-wrap .vn-sheet-x').click(); return; }
      if (setPost(id, { altText: Object.keys(map).length ? map : undefined }, 'Alt text saved')) { const x = $('.vn-sheet-wrap .vn-sheet-x'); if (x) x.click(); }
    };
    VN.sheet('Alt text', body, { action: { label: 'Save', run: save } });
    body.addEventListener('click', async ev => {
      const b = ev.target.closest('[data-alt-draft]'); if (!b) return;
      if (!has('callClaude')) { toast('Enigma is not connected on this device'); return; }
      const st = $('.vn-pp-capst', body); b.disabled = true; st.textContent = 'Looking at the photos…';
      try {
        const blocks = await photoBlocks(imgs, 10);
        if (!blocks.length) throw new Error('the photos could not be read');
        const sys = 'You write alt text for Instagram photos. For each photo, in order, write one plain sentence of at most 100 characters describing what is in it '
          + '(the garment, its colour and material if visible, the setting, any person by what they wear and do, never by guessed identity, age or body). '
          + 'No "image of" or "photo of". Return ONLY a JSON array of strings, one per photo, in order.';
        const out = await callClaude(sys, null, [{ role: 'user', content: [{ type: 'text', text: postFacts(p) + '\n\n' + blocks.length + ' photos follow, in order.' }].concat(blocks) }], undefined, { noAction: true });
        const s = String(out || ''), a = s.indexOf('['), z = s.lastIndexOf(']');
        const list = a >= 0 && z > a ? JSON.parse(s.slice(a, z + 1)) : [];
        const boxes = $$('[data-alt]', body);
        let n = 0;
        boxes.forEach((t, k) => { const v = val(list[k]); if (v && !val(t.value)) { t.value = v.slice(0, 100); n++; } });
        st.textContent = n ? 'Drafted ' + plural(n, 'line') + '. Read them, then Save.' : 'Every photo already has alt text, so nothing was changed.';
      } catch(e) { st.textContent = ''; toast('Couldn’t draft alt text: ' + ((e && e.message) || 'try again')); }
      b.disabled = false;
    });
  }

  /* ── Ready to post: what to set in Instagram ────────────────────────── */
  // Read by socphotos.js readyToPost. Returns { html, texts } where each
  // [data-rp="copyx"][data-k] button copies texts[k].
  window.socReadyExtra = function(p, list){
    if (!p) return null;
    const texts = [], rows = [];
    const copy = (t) => { texts.push(t); return '<button type="button" class="vn-sp-link" data-rp="copyx" data-k="' + (texts.length - 1) + '">Copy</button>'; };
    if (p.trialReel && p.kind === 'reel') rows.push('<div class="vn-sp-rpmr vn-pp-rr"><p><b>Trial reel.</b> Turn on Trial before you share, so it goes to people who don’t follow you first.</p></div>');
    if ((p.partners || []).length && p.kind === 'story') {
      const t = p.partners.map(h => '@' + h).join(' ');
      rows.push('<div class="vn-sp-rpmr vn-pp-rr"><p><b>Mentions.</b> Add a mention sticker for ' + esc(t) + ' so they can share it.</p>' + copy(t) + '</div>');
    } else if ((p.partners || []).length) {
      const t = p.partners.map(h => '@' + h).join(' ');
      rows.push('<div class="vn-sp-rpmr vn-pp-rr"><p><b>Invite collaborators.</b> In Tag people › Invite collaborator: ' + esc(t) + '. It shows on their profile once they accept.</p>' + copy(t) + '</div>');
    }
    const alt = p.altText || {};
    const al = (list || []).map((a, k) => ({ a, k, t: val(alt[a.id]) })).filter(x => x.t && !isVideo(x.a));
    if (al.length) rows.push('<div class="vn-sp-rpmr vn-pp-rr"><p><b>Alt text.</b> In Advanced settings › Accessibility, paste each under its photo.</p></div>'
      + al.map(x => '<div class="vn-sp-rpmr"><div class="vn-sp-cth"><img src="' + esc(pic(x.a)) + '" alt="" referrerpolicy="no-referrer"><span class="vn-sp-n">' + (x.k + 1) + '</span></div><p>' + esc(x.t) + '</p>' + copy(x.t) + '</div>').join(''));
    if (!rows.length) return null;
    return { html: '<div class="vn-sp-rpc vn-sp-rpm"><div class="vn-sp-rpch"><b>Set in Instagram</b></div>' + rows.join('') + '</div>', texts };
  };

  /* ── Build 944: the share kit ────────────────────────────────────────
     On a posted post: the photos (shared or downloaded by socphotos.js), the
     post's link, a credits line, and a short message for each partner to
     edit and copy. Nothing is sent from VENIA OS. When a message is copied
     and a Press contact has that Instagram handle, the contact records when
     and what was shared (lastShared). */
  function brandHandle(){
    try { const D = VN.insights && VN.insights.data(); const u = D && D.account && D.account.username; return u ? '@' + u : ''; } catch(e){ return ''; }
  }
  function styleNames(p){
    const all = (function(){ try { return window.VeniaOS ? VeniaOS.get('core.catalog') : null; } catch(e){ return null; } })() || (window.STATE && STATE.styles) || [];   // Build 1095
    return (p.styleIds || []).map(id => { const s = all.find(x => x && x.id === id); return s ? val(s.name || s.title) : ''; }).filter(Boolean);
  }
  function contactFor(h){
    const want = String(h || '').toLowerCase();
    return ((window.STATE && STATE.prEditors) || []).find(e => e && val(e.instagram).replace(/^@+/, '').toLowerCase() === want) || null;
  }
  function markShared(h, p){
    const e = contactFor(h); if (!e) return;
    e.lastShared = { at: new Date().toISOString(), postId: p.id, link: p.igPermalink || '' };
    try { if (typeof window.save === 'function') window.save(); } catch(x){}
  }
  window.socShareKit = function(p){
    if (!p || p.status !== 'published') return null;
    const texts = [];
    const copy = (t) => { texts.push(t); return '<button type="button" class="vn-sp-link" data-rp="copyx" data-k="' + (texts.length - 1) + '">Copy</button>'; };
    const link = val(p.igPermalink);
    const me = brandHandle();
    const partners = (p.partners || []).map(x => '@' + x);
    const sn = styleNames(p);
    const credits = [[me].concat(partners).filter(Boolean).join(' × '), sn.length ? 'Wearing ' + sn.join(', ') : ''].filter(Boolean).join(' · ');
    let h = '<div class="vn-sp-rpc"><div class="vn-sp-rpch"><b>Post link</b>' + (link ? copy(link) : '') + '</div><p class="vn-sp-rpct">' + (link ? esc(link) : 'This post was marked posted by hand, so there’s no link. Open it on Instagram and copy the link there.') + '</p></div>';
    if (credits) h += '<div class="vn-sp-rpc"><div class="vn-sp-rpch"><b>Credits</b>' + copy(credits) + '</div><p class="vn-sp-rpct">' + esc(credits) + '</p></div>';
    if (partners.length) {
      h += '<div class="vn-sp-rpc vn-sp-rpm"><div class="vn-sp-rpch"><b>A message for each partner</b></div><p class="vn-sp-rpmh">Change anything, then Copy and send it yourself with the photos.</p>'
        + (p.partners || []).map(x => {
          const msg = 'Hi @' + x + ', our post together is up' + (link ? ': ' + link : '') + '. Thank you for making it with us. The photos are attached if you’d like to share them too.';
          const c = contactFor(x);
          return '<div class="vn-sp-rpmr vn-pp-msg"><textarea rows="4">' + esc(msg) + '</textarea><span class="vn-pp-msgr"><button type="button" class="vn-sp-link" data-rp="copyta" data-h="' + esc(x) + '">Copy</button>'
            + (c && c.lastShared && c.lastShared.at ? '<small>Last shared ' + esc(new Date(c.lastShared.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })) + '</small>' : '') + '</span></div>';
        }).join('') + '</div>';
    } else h += '<p class="vn-sp-rpmh vn-pp-nopart">No partners on this post. Add them under What this post tests to get a message for each.</p>';
    return { html: h, texts, copied: (handle) => markShared(handle, p) };
  };

  /* ── Brand › Series ─────────────────────────────────────────────────── */
  function saveSeries(list){
    const S = window.STATE; if (!S) return false;
    if (!S.brPrefs || typeof S.brPrefs !== 'object' || Array.isArray(S.brPrefs)) S.brPrefs = {};
    const next = [];
    list.map(val).filter(Boolean).forEach(s => { if (!next.some(x => x.toLowerCase() === s.toLowerCase())) next.push(s.slice(0, 60)); });
    if (JSON.stringify(next) === JSON.stringify(seriesList())) return false;
    S.brPrefs.series = next;
    try { if (typeof window.dbSet === 'function') window.dbSet('brPrefs', S.brPrefs); } catch(e){}
    try { if (typeof window.save === 'function') window.save(); } catch(e){}
    return true;
  }
  function seriesCounts(){
    const n = {};
    ((window.STATE && STATE.mkPosts) || []).forEach(p => { const s = val(p && p.series); if (s && p.status !== 'archived') n[s.toLowerCase()] = (n[s.toLowerCase()] || 0) + 1; });
    return n;
  }
  function openSeries(){
    if (!window.VN || !VN.sheet) return;
    const cur = seriesList(), n = seriesCounts();
    const body = document.createElement('div'); body.className = 'vn-pp-ser';
    body.innerHTML = '<p class="vn-sub">The kinds of post you come back to. Each post can belong to one, and Social › Insights shows how each series does against your usual.</p>'
      + '<textarea rows="8" data-ser placeholder="One series per line">' + esc(cur.join('\n')) + '</textarea>'
      + (cur.length ? '<p class="vn-sub vn-pp-sern">' + esc(cur.map(s => s + ' · ' + plural(n[s.toLowerCase()] || 0, 'post')).join('   ')) + '</p>'
        : '<div class="vn-pp-sugg"><p class="vn-sub">A starting set for a fashion label: ' + esc(SUGGESTED.join(', ')) + '.</p><button type="button" class="vn-btn" data-ser-use>Use these</button></div>');
    body.addEventListener('click', ev => {
      if (!ev.target.closest('[data-ser-use]')) return;
      const t = $('[data-ser]', body); t.value = SUGGESTED.join('\n'); t.focus();
      ev.target.closest('.vn-pp-sugg').innerHTML = '<p class="vn-sub">Change or remove any, then Save.</p>';
    });
    VN.sheet('Series', body, { action: { label: 'Save', run: () => {
      const list = $('[data-ser]', body).value.split(/\n+/);
      if (saveSeries(list)) toast('Series saved');
      const x = $('.vn-sheet-wrap .vn-sheet-x'); if (x) x.click();
      try { VN.schedule(); } catch(e){}
      paintAll();
    } } });
  }
  function seriesRowValue(){
    const s = seriesList();
    return s.length ? esc(s.slice(0, 5).join(' · ') + (s.length > 5 ? ' · +' + (s.length - 5) : '')) : '';
  }
  window.VN = window.VN || {};
  VN.series = { list: seriesList, names: seriesNames, open: openSeries, rowValue: seriesRowValue, SUGGESTED };

  /* ── what Insights compares: tagged posts that went out ─────────────── */
  VN.postTags = function(){
    return ((window.STATE && STATE.mkPosts) || []).filter(p => p && p.status === 'published' && p.igMediaId)
      .map(p => ({ igId: String(p.igMediaId), series: val(p.series), partners: (p.partners || []).slice(), trial: !!p.trialReel, kind: p.kind }));
  };

  (function watch(){
    if (!document.body) { setTimeout(watch, 800); return; }
    const hook = () => {
      const m = document.getElementById('soc-post-modal');
      if (m && !m.__vnPp) {
        m.__vnPp = true;
        new MutationObserver(() => paint(m)).observe(m, { childList: true, subtree: true });
        m.addEventListener('change', ev => { if (ev.target && ev.target.id === 'soc-p-kind') { const b = $('.vn-pp', m); if (b) b.__sig = ''; paint(m); } });
      }
      if (m) paint(m);
    };
    new MutationObserver(hook).observe(document.body, { childList: true });
    new MutationObserver(paintAll).observe(H, { attributes: true, attributeFilter: ['class'] });
    hook();
  })();
})();
