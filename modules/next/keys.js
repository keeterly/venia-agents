/* Builds 967-970: coreOS keys and one Connections page.
   Keeter, Dec 15: "There are now a lot of different api and accounts that
   need logging in because of the modules. How can we reduced the complexity
   of this and simplify it so onboarding later on is not cumbersome", and a
   yes to the coreOS connections plan (builds 967 to 970).

   This file holds the coreOS side; Settings (spaces.js) draws the page.
     · VN.coreKeys.load()   reads which keys are set (venia_platform_key_status,
                            and the platform-keys edge function for what the
                            server already holds). Never a key's value.
     · VN.coreKeys.sheet(k) the sheet for one coreOS key, for the platform
                            owner: Gemini (secure field, saved straight into
                            Supabase Vault by venia_platform_key_set, then a
                            free test), Google Cloud (the two public values,
                            saved for every brand and through the classic
                            Save handlers), Meta app (read only: it lives in
                            the server's function secrets).
     · Build 969: a brand that has no Google Cloud values of its own uses
       coreOS's, on this device only (localStorage, which googleClientId and
       driveApiKeyRaw already read after STATE). STATE is never written here.
   Nothing runs a key through chat, a toast or the console. Rule from 829:
   nothing here touches document.body at load. */
(function(){
  'use strict';
  if (window.__vnKeys) return; window.__vnKeys = true;
  const VN = window.VN; if (!VN) return;
  const esc = VN.esc, $ = VN.$;
  const fn = (n) => (typeof window[n] === 'function' ? window[n] : null);
  const safe = (f, d) => { try { const v = f(); return v === undefined ? d : v; } catch(e){ return d; } };
  const cl = () => window.__sbClient || null;

  const K = { status: null, env: null, at: 0, busy: null, err: '' };
  function load(force){
    if (K.busy) return K.busy;
    if (!force && K.at && Date.now() - K.at < 60000) return Promise.resolve(K);
    const c = cl(); if (!c || !window.veniaAuthUser) return Promise.resolve(K);
    K.busy = Promise.resolve(c.rpc('venia_platform_key_status')).then(r => {
      if (r && r.error) { K.err = 'unavailable'; return K; }
      K.err = ''; K.status = (r && r.data) || null;
      adoptPublic();
      if (K.status && K.status.admin) {
        return Promise.resolve(c.functions.invoke('platform-keys', { body: { action: 'env' } })).then(e => {
          K.env = (e && e.data && e.data.ok && e.data.env) || K.env;
        }).catch(() => {});
      }
    }).catch(() => { K.err = 'unavailable'; }).then(() => {
      K.at = Date.now(); K.busy = null; try { VN.schedule(); } catch(e){}
      return K;
    });
    return K.busy;
  }
  const admin = () => !!(K.status && K.status.admin);
  const keyRow = (n) => (K.status && K.status.keys && K.status.keys[n]) || null;
  const pub = (n) => String((K.status && K.status.public && K.status.public[n]) || '');

  // Build 969: coreOS's Google Cloud values for a brand without its own.
  function adoptPublic(){
    try {
      const S = window.STATE || {};
      const cid = pub('google_client_id'), pk = pub('google_picker_key');
      if (cid && !S.googleClientId && !localStorage.getItem('venia-google-client-id')) localStorage.setItem('venia-google-client-id', cid);
      if (pk && !S.googleApiKey && !localStorage.getItem('venia-google-apikey')) localStorage.setItem('venia-google-apikey', pk);
    } catch(e){}
  }

  const niceDay = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };

  // The rows Settings shows under coreOS keys (platform owner only).
  function rows(modsOn){
    if (!admin()) return [];
    const out = [];
    const g = keyRow('gemini'), envG = !!(K.env && K.env.gemini);
    let gs;
    if (g && g.set) gs = g.test_ok === false ? { w: 'Didn’t work in the last test', tone: 'bad' } : { w: g.test_ok ? 'Working' : 'Set', tone: 'ok' };
    else if (envG) gs = { w: 'Set on the server', tone: 'ok' };
    else gs = { w: 'Not added', tone: modsOn('boards') ? 'bad' : '' };
    out.push({ k: 'key-gemini', part: 'core', name: 'Gemini', what: 'Render in Boards', st: gs, fix: g && g.set ? 'Open' : 'Add key', core: 'gemini' });
    const hasC = !!safe(() => fn('googleClientId') && window.googleClientId(), ''), hasP = !!safe(() => fn('driveApiKey') && window.driveApiKey(), '');
    const saved = !!(pub('google_client_id') && pub('google_picker_key'));
    out.push({ k: 'key-gcloud', part: 'core', name: 'Google Cloud', what: 'What Connect Google runs on, for every brand',
      st: saved ? { w: 'Set for every brand', tone: 'ok' } : (hasC && hasP) ? { w: 'Set on this brand only', tone: 'warn' } : { w: 'Not set up', tone: 'bad' },
      fix: saved ? 'Open' : 'Set up', core: 'gcloud' });
    if (modsOn('social')) {
      const m = K.env && K.env.meta, all = !!(m && m.app_id && m.secret && m.redirect);
      out.push({ k: 'key-meta', part: 'core', name: 'Meta app', what: 'What Connect Instagram runs on', st: !K.env ? { w: 'Not checked yet', tone: '' } : all ? { w: 'Set on the server', tone: 'ok' } : { w: 'Not set up', tone: 'bad' }, fix: 'Open', core: 'meta' });
    }
    return out;
  }

  /* ── sheets ─────────────────────────────────────────────────────────── */
  function line(t, cls){ return '<p class="vn-set-p' + (cls ? ' ' + cls : '') + '">' + t + '</p>'; }
  function geminiSheet(){
    const g = keyRow('gemini'), envG = !!(K.env && K.env.gemini);
    const el = document.createElement('div'); el.className = 'vn-keys';
    const stat = () => {
      const r = keyRow('gemini');
      if (r && r.set) return '<span class="vn-set-ok">Set</span>, ends in ' + esc(r.last4 || '····') + (r.set_at ? ', saved ' + esc(niceDay(r.set_at)) : '')
        + (r.tested_at ? '<br>' + (r.test_ok ? '<span class="vn-set-ok">' : '<span class="vn-set-bad">') + esc(r.test_note || (r.test_ok ? 'Works' : 'Didn’t work')) + '</span>' : '');
      if (envG) return '<span class="vn-set-ok">Set on the server.</span> Saving one here replaces it for Render.';
      return '<span class="vn-set-bad">Not added yet.</span> Render in Boards stays off until it is.';
    };
    el.innerHTML = line('', 'vn-keys-st')
      + line('Boards uses this key to render a fabric onto a sketch. Brands never see it, and once it’s saved nobody can read it back, you included.')
      + '<label class="vn-set-field"><span>' + (g && g.set ? 'Replace the key' : 'Gemini API key') + '</span>'
      + '<input type="password" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-1p-ignore data-lpignore="true" placeholder="Paste the key here"></label>'
      + line('Make one in Google AI Studio under Get API key. Making pictures may need billing turned on for that Google project.', 'vn-keys-fine')
      + '<p class="vn-set-p vn-keys-msg" role="status"></p>';
    const st = $('.vn-keys-st', el), inp = $('input', el), msg = $('.vn-keys-msg', el);
    st.innerHTML = stat();
    const say = (t, bad) => { msg.textContent = t || ''; msg.className = 'vn-set-p vn-keys-msg' + (bad ? ' vn-set-bad' : ''); };
    const test = () => {
      const c = cl(); if (!c) { say('Sign in first.', true); return Promise.resolve(); }
      say('Testing…');
      return Promise.resolve(c.functions.invoke('platform-keys', { body: { action: 'test', name: 'gemini' } })).then(r => {
        const d = (r && r.data) || {};
        say(d.note || d.message || (d.ok ? 'Works' : 'The test didn’t run. Try again.'), !d.ok);
        return load(true).then(() => { st.innerHTML = stat(); });
      }).catch(() => say('The test didn’t run. Try again in a minute.', true));
    };
    const saveKey = () => {
      const v = String(inp.value || '').trim();
      if (!v) { if ((keyRow('gemini') || {}).set || envG) return test(); inp.focus(); return; }
      const c = cl(); if (!c) { say('Sign in first.', true); return; }
      say('Saving…');
      Promise.resolve(c.rpc('venia_platform_key_set', { n: 'gemini', v: v })).then(r => {
        if (r && r.error) { say(String(r.error.message || 'It didn’t save. Try again.'), true); return; }
        inp.value = ''; K.status = r.data || K.status; st.innerHTML = stat();
        return test();
      }).catch(() => say('It didn’t save. Try again.', true));
    };
    inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); saveKey(); } });
    VN.sheet('Gemini', el, { action: { label: 'Save', run: saveKey },
      more: (g && g.set) || envG ? [{ label: 'Test the key', run: test }] : null, onClose: () => { inp.value = ''; } });
    setTimeout(() => { try { inp.focus(); } catch(e){} }, 80);
  }
  function gcloudSheet(){
    const el = document.createElement('div'); el.className = 'vn-keys';
    const curC = pub('google_client_id') || safe(() => window.googleClientId(), '') || '';
    const curP = pub('google_picker_key') || safe(() => window.driveApiKey(), '') || '';
    el.innerHTML = line('The Google project that Connect Google runs on. Both values are public by design, so every brand on coreOS gets them and none of them pastes anything.')
      + '<label class="vn-set-field"><span>OAuth client ID</span><input type="text" class="vn-k-cid" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="…apps.googleusercontent.com"></label>'
      + '<label class="vn-set-field"><span>Picker key</span><input type="text" class="vn-k-pk" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="AIza…"></label>'
      + line('Found in Google Cloud Console under APIs and Services, Credentials.', 'vn-keys-fine')
      + '<p class="vn-set-p vn-keys-msg" role="status"></p>';
    const ci = $('.vn-k-cid', el), pi = $('.vn-k-pk', el), msg = $('.vn-keys-msg', el);
    ci.value = curC; pi.value = curP;
    const say = (t, bad) => { msg.textContent = t || ''; msg.className = 'vn-set-p vn-keys-msg' + (bad ? ' vn-set-bad' : ''); };
    const saveBoth = async () => {
      const c = cl(); if (!c) { say('Sign in first.', true); return; }
      const cid = String(ci.value || '').trim(), pk = String(pi.value || '').trim();
      if (!cid || !pk) { say('Both values are needed.', true); return; }
      say('Saving…');
      for (const [n, v] of [['google_client_id', cid], ['google_picker_key', pk]]) {
        if (v === pub(n)) continue;
        const r = await Promise.resolve(c.rpc('venia_platform_key_set', { n, v })).catch(e => ({ error: e }));
        if (r && r.error) { say(String((r.error && r.error.message) || 'It didn’t save. Try again.'), true); return; }
        K.status = r.data || K.status;
      }
      // This brand too, through the classic Save handlers (same as Advanced).
      try {
        if (cid !== safe(() => window.googleClientId(), '')) { const f = document.getElementById('set-google-clientid'); if (f && fn('setGoogleClient')) { f.value = cid; window.setGoogleClient(); } }
        if (pk !== safe(() => window.driveApiKey(), '') && fn('setDriveApiKey')) window.setDriveApiKey(pk);
      } catch(e){}
      say('Saved for every brand.');
      setTimeout(() => { VN.closeSheet(); VN.schedule(); }, 700);
    };
    VN.sheet('Google Cloud', el, { action: { label: 'Save', run: saveBoth } });
  }
  function metaSheet(){
    const m = (K.env && K.env.meta) || {};
    const have = (b) => b ? '<span class="vn-set-ok">Set</span>' : '<span class="vn-set-bad">Missing</span>';
    VN.sheet('Meta app', line('The Meta app that Connect Instagram runs on. It lives in the server’s function secrets, so it never reaches a browser.')
      + '<div class="vn-list vn-keys-list">'
      + '<div class="vn-row vn-keys-r"><span>App ID</span><span class="vn-rt">' + have(m.app_id) + '</span></div>'
      + '<div class="vn-row vn-keys-r"><span>App secret</span><span class="vn-rt">' + have(m.secret) + '</span></div>'
      + '<div class="vn-row vn-keys-r"><span>Return address</span><span class="vn-rt">' + have(m.redirect) + '</span></div></div>'
      + line('Before brands outside VENIA can connect Instagram, Meta has to review the app.', 'vn-keys-fine'));
  }
  function sheet(k){
    if (!admin()) return;
    if (k === 'gemini') geminiSheet(); else if (k === 'gcloud') gcloudSheet(); else if (k === 'meta') metaSheet();
  }
  // What Settings' Next step shows for coreOS (platform owner only).
  function steps(modsOn){
    if (!admin()) return [];
    const g = keyRow('gemini'), envG = !!(K.env && K.env.gemini);
    if (modsOn('boards') && !(g && g.set) && !envG && K.env)
      return [{ k: 'gemini', text: 'Add the Gemini key', sub: 'Render in Boards stays off until you do. Only you see this.', label: 'Add key', run: () => sheet('gemini') }];
    return [];
  }

  VN.coreKeys = { load, rows, sheet, steps, admin, state: K };
  // Load once signed in, so Google values are adopted early (969).
  setTimeout(() => { load(); }, 2500);
})();
