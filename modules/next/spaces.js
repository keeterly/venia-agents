/* VENIA OS, next design (Build 758): the spaces around the modules.
   - Settings ('set'): an Apple-style grouped list home that drills into the
     classic sections, with a back button and the section's name as the one
     title. Build 786: one "Next step" for what needs attention, then six
     groups (Your business, Modules, People and access, Connections, Data and
     backups, About); each connection has a plain status and its own button.
   - Brainstorm (dumpOpen), Boards (veniaOpenBoards) and Dr4ft
     (veniaOpenPatternCad): their frame is restyled in spaces.css; the Boards
     and Dr4ft canvases are not touched.

   Reads only. Nothing here writes STATE, calls save() or keeps storage. Every
   row opens a classic section by clicking the classic rail item (its own
   onclick: setShowSection + the section's render), and the one switch it shows
   (the morning brief) calls the classic Today's own handler,
   todayDigestToggle, from a sheet the person confirms. */
(function(){
  'use strict';
  const VN = window.VN;
  if (!VN || VN.__spaces) return;
  VN.__spaces = true;
  const esc = VN.esc, $ = VN.$, $$ = VN.$$;
  const fn = (n) => (typeof window[n] === 'function' ? window[n] : null);
  const txt = (el) => el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : '';
  const cap = (t) => { t = String(t || '').trim(); return t ? t.charAt(0).toUpperCase() + t.slice(1).toLowerCase() : ''; };

  /* ── Settings ─────────────────────────────────────────────────────────── */
  const SECTIONS = [
    { id: 'set-connections', label: 'Connections' },
    { id: 'set-team', label: 'Team and access', sub: 'Who can open which modules' },
    { id: 'set-modules', label: 'Modules', sub: 'See what each module does' },
    { id: 'set-security', label: 'Security', sub: 'Face ID, password and sign-in' },
    { id: 'set-data', label: 'Data and backup', sub: 'Versions, export and restore' },
    { id: 'set-about', label: 'About' },
    { id: 'set-contacts', label: 'Media contacts' },
    { id: 'set-carelabel', label: 'Care label' }
  ];
  let home = true, inside = false;
  const scr = () => document.getElementById('cp-screen-set');
  function shown(){
    const s = $$('#cp-screen-set .set-section').find(x => x.style.display !== 'none');
    return s ? s.id : 'set-connections';
  }
  function secLabel(id){ const s = SECTIONS.find(x => x.id === id); return s ? s.label : 'Settings'; }
  // Open a classic section the way its rail item does (its own onclick).
  function openSection(id, thenEl){
    inside = true;
    try {
      const nav = $$('#cp-screen-set .ag-nav-item').find(n => (n.getAttribute('onclick') || '').indexOf("'" + id + "'") >= 0);
      if (nav) nav.click(); else if (fn('setShowSection')) window.setShowSection(id, null);
    } finally { inside = false; }
    home = false; VN.schedule();
    const sc = scr(), work = sc && $('.ag-work', sc);
    setTimeout(() => {
      const el = typeof thenEl === 'function' ? thenEl() : null;
      if (el) { try { el.scrollIntoView({ block: 'start' }); } catch(e){} }
      else if (work) work.scrollTop = 0;
    }, 60);
  }
  // A deep link from anywhere else (setShowSection called by the app, or a
  // rail item clicked by code) shows that section, not the home list.
  function hook(){
    const f = window.setShowSection;
    if (typeof f !== 'function' || f.__vnSpaces) return;
    const w = function(){ if (!inside) { home = false; VN.schedule(); } return f.apply(this, arguments); };
    w.__vnSpaces = true; w.__vn = f.__vn; window.setShowSection = w;
  }
  function digestOn(){ try { return localStorage.getItem('venia-digest-optin') !== 'off'; } catch(e){ return true; } }
  function claudeN(){ const p = document.getElementById('vci-pill'); if (!p) return 0; const m = (p.textContent || '').match(/(\d+)/); return m ? +m[1] : 0; }
  function row(attrs, name, sub, right, cls){
    return '<button type="button" class="vn-row vn-set-row' + (cls ? ' ' + cls : '') + '" ' + attrs + '>'
      + '<span class="vn-set-b"><span class="vn-set-n">' + esc(name) + '</span>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>'
      + (right ? '<span class="vn-rt">' + right + '</span>' : '')
      + '<span class="vn-chev" aria-hidden="true">›</span></button>';
  }

  /* ── Build 786: Settings, refined ─────────────────────────────────────────
     One page in six groups, like the phone's own Settings: Your business,
     Modules, People and access, Connections, Data and backups, About. Above
     them one "Next step" (the look of Sales 776 / Money 780) for whatever
     needs attention, one at a time. Each connection says where it stands in
     plain words and has its own button, which clicks the classic card's own
     button (or calls the exact handler that button calls), only on a tap.
     Everything here is read: the classic status labels, the classic Social
     and Money readers (bankLandingNow), STATE read only. */
  const safe = (f, d) => { try { const v = f(); return v === undefined ? d : v; } catch(e){ return d; } };
  const lbl = (k) => txt(document.getElementById('set-conn-' + k + '-label'));
  const cardOf = (k) => { const l = document.getElementById('set-conn-' + k + '-label'); return l ? l.closest('div[style*="padding:20px"]') : null; };
  const cardBtn = (k, re) => { const c = cardOf(k); return c ? $$('button', c).find(b => re.test(b.getAttribute('onclick') || '')) || null : null; };
  // The header pill's own test (veniaSyncPill): online, and no signed-in user.
  const signedOut = () => safe(() => navigator.onLine !== false && !window.veniaAuthUser, false);
  // A classic status word, said plainly. tone: ok / warn / bad / '' (unknown).
  function plainSt(t){
    t = String(t || '').trim();
    if (!t) return { w: 'Not checked yet', tone: '' };
    if (/unverified/i.test(t)) return { w: 'Sends from another address', tone: 'warn' };
    if (/^(connected|set)$|^sending as|^gmail ·/i.test(t)) return { w: 'Connected', tone: 'ok' };
    if (/not tested|checking/i.test(t)) return { w: 'Not checked yet', tone: '' };
    if (/netlify/i.test(t)) return { w: 'Not set up', tone: 'bad' };
    if (/not set|not connected/i.test(t)) return { w: 'Not connected', tone: 'bad' };
    return { w: cap(t), tone: '' };
  }
  // Instagram's line, read from Social's own connection row once Social has drawn it.
  function igRead(){
    const r = $('#cp-screen-mk .soc-ig');
    if (!r) return { w: 'Check in Social', tone: '', fix: 'Open', act: 'social' };
    const b = $$('button', r);
    const by = (re) => b.find(x => re.test(x.getAttribute('onclick') || ''));
    const con = by(/socIgConnect/), re = by(/socIgRecheck/), dis = by(/socIgDisconnect/);
    if (con && /reconnect/i.test(txt(con))) return { w: 'Needs reconnecting', tone: 'bad', fix: 'Reconnect', btn: con };
    if (re) return { w: 'Couldn’t check just now', tone: 'warn', fix: 'Try again', btn: re };
    if (con) return { w: 'Not connected', tone: 'bad', fix: 'Connect', btn: con };
    if (dis) return { w: 'Connected', tone: 'ok', fix: 'Open', act: 'social' };
    return { w: 'Check in Social', tone: '', fix: 'Open', act: 'social' };
  }
  function bankRead(){
    const fb = safe(() => (window.STATE || {}).finBank || {}, {});
    // Build 1098: an account counts once, however many times it was reconnected.
    const linked = safe(() => bankAccountsNow(), null) || (fb.accounts || []).filter(a => a && a.status !== 'disconnected');
    const n = linked.length;
    if (!n) return { w: 'Not connected', tone: 'bad', fix: 'Connect', act: 'bank-connect' };
    // Build 787: Stripe marks an account "inactive" when it can no longer read
    // it, and the sync skips those. With none active, Sync now can only answer
    // "up to date", so the fix is to reconnect, not to sync again.
    const live = linked.filter(a => a.status === 'active').length;
    const since = safe(() => window.bankDataDay ? window.bankDataDay(fb, (window.STATE || {}).finTxns || []) : '', '');
    if (!live) return { w: 'Stopped updating, needs reconnecting', tone: 'bad', fix: 'Reconnect', act: 'bank-connect', reconnect: true, since: since };
    const L = safe(() => window.bankLandingNow ? window.bankLandingNow() : null, null);
    // A sync that already ran today can't make the bank send more, so only an
    // actual missed sync (red) asks for Sync now; Money's Cash page explains a
    // bank that is slow to send (amber).
    const today = safe(() => window.bankPacificDay ? window.bankPacificDay() : '', '');
    const syncedToday = !!(fb.lastSync && today && safe(() => window.bankPacificDay(fb.lastSync), '') === today);
    if (L && L.action === 'sync' && (L.tone === 'red' || !syncedToday)) return { w: 'Behind, needs a sync', tone: 'warn', fix: 'Sync now', act: 'bank-sync' };
    const part = live < n ? ', ' + (n - live) + ' stopped updating' : '';
    return { w: (live === 1 ? 'Connected, 1 account' : 'Connected, ' + live + ' accounts') + part, tone: live < n ? 'warn' : 'ok', fix: live < n ? 'Reconnect' : 'Open', act: live < n ? 'bank-connect' : 'bank-open', partial: live < n };
  }
  // The connections, in the order a business owner meets them.
  function conns(){
    const out = [];
    // Google: "Set" means the app is set up; signed in on this device is the account box.
    const g = plainSt(lbl('google'));
    // (the same readers setGooglePaint uses for the card's account line)
    const gLive = safe(() => (window.googleScopesGranted ? window.googleScopesGranted() : []).length > 0, false);
    // Build 967: the business's Google (set up once) and this device's
    // sign-in are two rows, so "Connected" never hides a device that isn't.
    out.push({ k: 'google', part: 'biz', name: 'Google', what: 'Drive, Calendar and email for the business', st: g,
      fix: g.tone === 'ok' ? 'Open' : 'Set up' });
    if (g.tone === 'ok') out.push({ k: 'gdev', part: 'device', name: 'Google', what: 'Drive, Calendar and email on this device',
      st: gLive ? { w: 'Signed in', tone: 'ok' } : { w: 'Not signed in', tone: 'warn' },
      fix: gLive ? 'Open' : 'Sign in', btn: gLive ? null : cardBtn('google', /setGoogleConnect\(false\)/), card: 'google' });
    const mailErr = safe(() => { const e = (window.STATE || {}).mailLastError; return e && e.why ? String(e.why) : ''; }, '');
    const m = plainSt(lbl('mail'));
    if (mailErr) { m.w = 'Last email didn’t send'; m.tone = 'bad'; }
    out.push({ k: 'mail', part: 'biz', name: 'Email', what: 'Send emails as your business', st: m,
      fix: mailErr || m.tone === 'warn' ? 'See why' : m.tone === 'bad' ? 'Set up' : 'Check',
      btn: !mailErr && m.tone !== 'warn' && m.tone !== 'bad' ? cardBtn('mail', /setTestMail\(\)/) : null });
    const sh = plainSt(lbl('shopify'));
    /* Build 1087: 'production' is not a module the app knows, and unknown names answer on, so the card showed for everyone. */
    if (modsOn('sales') || modsOn('product') || modsOn('money')) out.push({ k: 'shopify', part: 'biz', name: 'Shopify', what: 'Orders, customers and stock', st: sh,
      fix: sh.tone === 'ok' ? 'Check' : 'Set up', btn: sh.tone === 'ok' ? cardBtn('shopify', /setTestShopify/) : null });
    const stp = plainSt(lbl('stripe'));
    if (modsOn('sales') || modsOn('money')) out.push({ k: 'stripe', part: 'biz', name: 'Stripe', what: 'Card payments and deposits', st: stp,
      fix: stp.tone === 'bad' ? 'Set up' : 'Check', btn: stp.tone === 'bad' ? null : cardBtn('stripe', /setTestStripe/) });
    if (modsOn('money')) { const b = bankRead(); out.push({ k: 'bank', part: 'biz', name: 'Bank', what: 'Cash and spending, read only', st: b, fix: b.fix, act: b.act, reconnect: b.reconnect, partial: b.partial, since: b.since }); }
    if (modsOn('social')) { const i = igRead(); out.push({ k: 'ig', part: 'biz', name: 'Instagram', what: 'Your posts and how they do', st: i, fix: i.fix, btn: i.btn || null, act: i.act }); }
    // On this device: Face ID, and (with Product on) the CLO plug-in.
    const fid = safe(() => !!localStorage.getItem('venia_faceid_cred'), false);
    out.push({ k: 'faceid', part: 'device', name: 'Face ID', what: 'Unlock with Face ID on this device', st: fid ? { w: 'On', tone: 'ok' } : { w: 'Off', tone: '' }, fix: 'Open', act: 'security' });
    // Build 1014: shown when CLO Connect is on; opens Product > 3D, where the plug-in, its install steps and every upload are.
    if (modsOn('product') && modsOn('cloconnect')) out.push({ k: 'clo', part: 'device', name: 'CLO plug-in', what: 'Get it, pair each computer that runs CLO, and see every upload', st: { w: 'Per computer', tone: '' }, fix: 'Open', act: 'clo' });
    // coreOS keys (Build 968): the platform owner's; brands never set these.
    const KS = VN.coreKeys;
    if (KS && KS.admin()) {
      const c = plainSt(lbl('claude'));
      out.push({ k: 'claude', part: 'core', name: 'Claude', what: 'Enigma, for every brand. Set on the server', st: c, fix: c.tone === 'ok' ? 'Open' : 'See how' });
      KS.rows(modsOn).forEach(r => out.push(r));
    }
    return out;
  }
  // The name the workspace set for itself (veniaBrandName's own source, read
  // only); '' when it was never set, so a new business doesn't read "VENIA".
  const ownName = () => safe(() => { const cd = window.VeniaOS && window.VeniaOS.get('product.careDefaults'); return cd && typeof cd === 'object' ? String(cd.brand || '').trim() : ''; }, '');
  // Build 787: the name is edited here, in Settings. It is still kept where
  // labels and drafts already read it (veniaBrandName), saved by the care
  // label form's own handler, only when the person taps Save.
  const usedName = () => { const n = ownName() || safe(() => window.veniaBrandName ? window.veniaBrandName() : '', '') || ''; return n === 'Your brand' ? '' : n; };   // Build 1094: the stand-in is never offered as the name
  function openName(){
    const cur = usedName();
    const body = document.createElement('div');
    body.innerHTML = '<p class="vn-set-p">Your labels, line sheets and every draft use this name.</p>'
      + '<label class="vn-set-field"><span>Business name</span><input type="text" autocomplete="organization" maxlength="80" value="' + esc(cur) + '" placeholder="Your business name"></label>'
      + (ownName() ? '' : '<p class="vn-set-p vn-set-note">' + (cur ? 'Nothing is saved yet, so ' + esc(cur) + ' is used for now.' : 'Nothing is saved yet.') + '</p>');
    const inp = body.querySelector('input');
    const save = () => {
      const v = String(inp.value || '').trim();
      if (!v) { inp.focus(); return; }
      if (v !== ownName() && fn('careDefaultsSet')) { try { window.careDefaultsSet('brand', v); } catch(e){} }
      VN.closeSheet(); lastHome = ''; setTimeout(VN.schedule, 50);
    };
    inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); save(); } });
    VN.sheet('Business name', body, { action: { label: 'Save', run: save } });
    setTimeout(() => { try { inp.focus(); inp.select(); } catch(e){} }, 60);
  }
  // What needs attention, most important first. Each: text, sub, label, run.
  function nextSteps(C){
    const out = [], by = (k) => C.find(x => x.k === k);
    if (signedOut()) out.push({ k: 'signin', late: true, text: 'You’re signed out on this device',
      sub: 'Your team, earlier versions and bank updates need you signed in. Changes stay on this device until you are.',
      label: 'Sign in', run: () => { if (fn('bankLandingAct')) window.bankLandingAct('signin'); else if (fn('veniaEnsureSignIn')) window.veniaEnsureSignIn(); } });
    const ig = by('ig');
    if (ig && ig.st.w === 'Needs reconnecting') out.push({ k: 'ig', late: true, text: 'Instagram needs reconnecting', sub: 'Posts and numbers in Social stop updating until you do.', label: 'Reconnect', run: () => fixConn(ig) });
    const ml = by('mail');
    if (ml && ml.st.w === 'Last email didn’t send') out.push({ k: 'mail', late: true, text: 'Your last email didn’t send', sub: 'The Email card says why and how to fix it.', label: 'See why', run: () => fixConn(ml) });
    else if (ml && ml.st.tone === 'warn') out.push({ k: 'mail', text: 'Email goes out from a different address', sub: 'Gmail is using your own address. The Email card says how to fix it.', label: 'See why', run: () => fixConn(ml) });
    const bk = by('bank');
    const niceDay = (d) => safe(() => window.veniaDate ? window.veniaDate(d) : d, d);
    if (bk && bk.reconnect) out.push({ k: 'bankr', late: true, text: 'Reconnect your bank', sub: 'Your bank stopped sending new transactions' + (bk.since ? ' after ' + niceDay(bk.since) : '') + ', so Sync now has nothing new to bring in. Reconnecting is read only.', label: 'Reconnect', run: () => fixConn(bk) });
    else if (bk && bk.partial) out.push({ k: 'bankr', text: 'Reconnect a bank account', sub: 'One or more accounts stopped sending new transactions. Reconnecting is read only.', label: 'Reconnect', run: () => fixConn(bk) });
    else if (bk && bk.st.tone === 'warn') out.push({ k: 'bank', text: 'Bank data is behind', sub: 'Cash and spending may be out of date until it syncs.', label: 'Sync now', run: () => fixConn(bk) });
    const go = by('gdev');
    if (go && go.st.tone === 'warn') out.push({ k: 'google', text: 'Sign in to Google on this device', sub: 'Drive, Calendar and Gmail work here once you do.', label: 'Sign in', run: () => fixConn(go) });
    // Build 968: a coreOS key that a switched-on module waits for (owner only).
    try { if (VN.coreKeys) VN.coreKeys.steps(modsOn).forEach(x => out.push(x)); } catch(e){}
    // The one setup item Today counts ("1 to set up" on the Settings tile).
    const nag = safe(() => JSON.parse(localStorage.getItem('venia-dismissed-nags') || '[]'), []);
    const sh = by('shopify');
    if (sh && sh.st.tone !== 'ok' && nag.indexOf('shopify') < 0) out.push({ k: 'shopify', text: 'Set up Shopify', sub: 'This is the 1 to set up that Today shows. It brings in your online orders and stock.', label: 'Set up', run: () => fixConn(sh) });
    if (bk && bk.st.tone === 'bad' && !bk.reconnect) out.push({ k: 'bankc', text: 'Connect your bank', sub: 'Read only, so nothing here can move money. Cash and spending then fill in on their own.', label: 'Connect', run: () => fixConn(bk) });

    return out;
  }
  // A connection's own button: the classic card's button, or its exact handler.
  function fixConn(c){
    if (!c) return;
    if (c.btn) { c.btn.click(); setTimeout(VN.schedule, 300); return; }
    if (c.act === 'social') { try { window.cpGoto('mk'); } catch(e){} return; }
    if (c.act === 'bank-connect') {
      const b = $$('#cmd-bank-body button[onclick*="bankConnect"]')[0];
      if (b) b.click(); else if (fn('bankConnect')) window.bankConnect();
      return;
    }
    if (c.act === 'bank-sync') { if (fn('bankLandingAct')) window.bankLandingAct('sync'); else if (fn('bankSyncTxns')) window.bankSyncTxns(); setTimeout(VN.schedule, 300); return; }
    if (c.act === 'bank-open') { openMoneyCash(); return; }
    if (c.core) { if (VN.coreKeys) VN.coreKeys.sheet(c.core); return; }
    if (c.act === 'security') { openSection('set-security'); return; }
    if (c.act === 'clo') { try { window.cpGoto('cloconnect'); } catch(e){} return; }
    openCard(c.card || c.k);
  }
  function openMoneyCash(){
    try { window.cpGoto('cmd'); } catch(e){ return; }
    setTimeout(() => { const n = $('#cp-screen-cmd .ag-nav-item[onclick*="cmd-bank"]'); if (n) n.click(); }, 120);
  }
  // Open the classic Connections page at one card.
  function openCard(k){
    if (k === 'bank') { openMoneyCash(); return; }
    if (k === 'ig') { try { window.cpGoto('mk'); } catch(e){} return; }
    openSection('set-connections', () => k === 'dev' ? openAdvanced() : cardOf(k));
  }
  function openAdvanced(){
    const d = document.getElementById('set-advanced');
    if (d && !d.open) { const sm = $('summary', d); if (sm) sm.click(); }
    return d;
  }
  let stepI = 0;   // which item the Next step panel shows (view state only)
  function stepHtml(list){
    if (!list.length) return '<div class="vn-set-next"><div class="vn-set-next-t"><span>Where it stands</span><b>Nothing here needs you right now</b></div></div>';
    if (stepI >= list.length) stepI = 0;
    const s = list[stepI];
    // Build 828 (design rules): the first thing only; every row below shows its own state.
    stepI = 0;
    return '<div class="vn-set-next' + (s.late ? ' late' : '') + '"><div class="vn-set-next-t"><span>Next step</span><b>' + esc(s.text) + '</b>'
      + (s.sub ? '<small>' + esc(s.sub) + '</small>' : '') + '</div>'
      + '<div class="vn-set-next-a"><button type="button" class="vn-set-next-b" data-step="1">' + esc(s.label) + '</button></div></div>';
  }
  const toneCls = (c) => c.st.tone === 'ok' ? 'vn-set-ok' : c.st.tone === 'bad' ? 'vn-set-bad' : c.st.tone === 'warn' ? 'vn-set-warn' : '';
  function connRow(c){
    // Build 828: no button on the row; its one action is in its sheet.
    return '<button type="button" class="vn-row vn-set-row vn-set-crow1" data-conn="' + esc(c.k) + '" aria-label="' + esc(c.name + ': ' + c.st.w) + '">'
      + '<span class="vn-set-b"><span class="vn-set-n">' + esc(c.name) + '</span></span>'
      + '<span class="vn-rt"><span class="' + toneCls(c) + '">' + esc(c.st.w) + '</span></span>'
      + '<span class="vn-chev" aria-hidden="true">›</span></button>';
  }
  function connSheet(k){
    const c = lastC.find(x => x.k === k); if (!c) return;
    if (c.core) { fixConn(c); return; }
    const body = '<p class="vn-set-p"><span class="' + toneCls(c) + '">' + esc(c.st.w) + '</span></p><p class="vn-set-p">' + esc(c.what) + '.</p>';
    const opts = {};
    opts.action = { label: c.fix, run: () => { VN.closeSheet(); fixConn(c); } };
    // Where its full settings live, unless the main button already goes there.
    if (!(c.fix === 'Open' && !c.btn && !c.act) && c.act !== 'security' && c.act !== 'clo') opts.more = [{ label: 'All ' + c.name + ' settings', run: () => { VN.closeSheet(); openCard(c.k); } }];
    VN.sheet(c.name, body, opts);
  }
  let lastC = [], lastSteps = [], lastSig = '';
  function homeHtml(){
    const C = conns(), steps = nextSteps(C);
    // A different list starts again at its first item.
    const sig = steps.map(x => x.k).join(',');
    if (sig !== lastSig) { stepI = 0; lastSig = sig; }
    lastC = C; lastSteps = steps;
    const n = claudeN();
    const M = (window.VENIA_MODS || []).filter(m => m && m.id);
    const onN = M.filter(m => modsOn(m.id)).length;
    const brand = ownName();
    const people = safe(() => (window.__teamPeople || []).length, 0);
    const build = safe(() => String(window.VENIA_BUILD || ''), '');
    const grp = (id, h, body) => '<section class="vn-set-grp" data-grp="' + id + '"' + (id === 'conns' ? ' id="vn-set-conns"' : '') + '><div class="vn-sec">' + esc(h) + '</div><div class="vn-list">' + body + '</div></section>';
    const biz = grp('biz', 'Your business',
      row('data-act="name"', 'Business name', 'On labels, line sheets and drafts', brand ? esc(brand) : usedName() ? esc(usedName()) : '<span class="vn-set-warn">Not set</span>')
      + row('data-act="brand"', 'Brand look and voice', '', '')
      + (fn('todayDigestToggle') ? row('data-digest="1"', 'Morning brief', '7:00 AM on this device', digestOn() ? 'On' : 'Off') : '')
      + (n ? row('data-claude="1"', 'Changes from Enigma', 'Nothing is applied until you say yes', '<span class="vn-set-bdg">' + n + '</span>') : ''));
    const mods = grp('mods', 'Modules',
      row('data-sec="set-modules"', 'Modules', (typeof window.goodsPlanOff === 'function' && window.goodsPlanOff()) ? 'See what each module does' : 'Turn tools on or off, Goods included', esc(onN + ' of ' + M.length + ' on')));
    const ppl = grp('ppl', 'People and access',
      row('data-sec="set-team"', 'Team and access', 'Who can open what', people ? esc(people + (people === 1 ? ' person' : ' people')) : '')
      + row('data-act="portal"', 'Sales agents', 'Their own sign-in', '')
      + row('data-sec="set-security"', 'Sign-in and security', 'Face ID on this device', signedOut() ? '<span class="vn-set-warn">Signed out</span>' : ''));
    // Build 967: one Connections page in three parts, by who sets each up.
    const part = (p) => C.filter(c => (c.part || 'biz') === p);
    const KS = VN.coreKeys; if (KS) KS.load();
    const cn = grp('conns', 'Business accounts', part('biz').map(connRow).join(''))
      + grp('dev', 'On this device', part('device').map(connRow).join(''))
      + (KS && KS.admin() ? grp('core', 'coreOS keys', part('core').map(connRow).join('')
          + row('data-card="dev"', 'Advanced', 'Older settings, kept for now', '')) : '');
    const data = grp('data', 'Data and backups',
      row('data-sec="set-data"', 'Export and restore', 'Everything as one file', '')
      + row('data-act="versions"', 'Earlier versions', 'The last 30 days', '')
      + row('data-act="tools"', 'More tools', 'Activity log, Drive, fit notes, CLO3D', ''));
    const about = grp('about', 'About',
      row('data-sec="set-about"', 'About this app', '', build ? esc('Build ' + build) : '')
      + row('data-act="design"', 'Design', 'New design on this device', 'New'));
    return stepHtml(steps) + '<div class="vn-set-cols"><div>' + biz + mods + ppl + '</div><div>' + cn + data + about + '</div></div>';
  }
  /* Build 772: Media contacts and Care label only point to where they live
     now, so each reads as one row that goes there (a tap clicks the
     section's own "Open …" button, setOpenContacts / setOpenCareLabel). */
  const GO = {
    'set-contacts': { btn: 'set-contacts-go', name: 'Media contacts', sub: 'They live in Press, under Contacts' },
    'set-carelabel': { btn: 'set-carelabel-go', name: 'Care label template', sub: 'It lives in Product, beside the tech packs' }
  };
  function paintGo(id){
    const g = GO[id], sec = document.getElementById(id), c = sec && $(':scope > .ag-content', sec);
    if (!g || !c) return;
    let box = $(':scope > .vn-set-go', c);
    if (!box) {
      box = document.createElement('div'); box.className = 'vn-set-go';
      box.innerHTML = '<div class="vn-list">' + row('data-go="1"', g.name, g.sub, '') + '</div>';
      box.addEventListener('click', ev => { if (!ev.target.closest('[data-go]')) return; const b = document.getElementById(g.btn); if (b) b.click(); });
      c.insertBefore(box, c.firstChild);
    }
  }
  /* Data and backup: plain words on the classic cards (text only, and only
     when it differs). */
  const DATA_WORD = [
    ['Export All Data', 'Export all data'], ['Download complete Command Center database as JSON', 'Download everything as one JSON file'],
    ['Import Data', 'Import data'], ['Clear Command Center Data', 'Clear press and sales data'],
    ['Clears leads, hits, pitches, watchlist — not PLM data', 'Clears leads, press hits, pitches and the watchlist. Your products stay.'],
    ['People & access', 'People and access'], ['Adding a person, team or sales-agent portal, now happens in one place: Team & Access.', 'Add a person, a team or a sales agent in Team and access.'],
    ['Open Team & Access →', 'Open Team and access'], ['↓ Export JSON', 'Export'], ['↑ Import JSON', 'Import'], ['⚠ Clear Data', 'Clear']
  ];
  function paintData(){
    const sec = document.getElementById('set-data'); if (!sec) return;
    $$('.ag-content div, .ag-content button', sec).forEach(el => {
      if (el.children.length) return;
      const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
      const w = DATA_WORD.find(x => x[0] === t);
      if (w && el.textContent !== w[1]) el.textContent = w[1];
    });
  }
  /* Build 786: Team and access says how to invite in three steps, in plain
     words; the classic notes on how access is enforced are hidden (CSS, under
     html.vn-on) and said once in one short line. A team list that didn't
     load says why it may be and offers "Try again" (teamRender, on a tap). */
  function paintTeam(){
    const sec = document.getElementById('set-team'), box = sec && $(':scope > .ag-content > div', sec);
    if (!box) return;
    if (!$(':scope > .vn-set-how', box)) {
      const h = document.createElement('div'); h.className = 'vn-set-how';
      h.innerHTML = '<p class="vn-set-p">Give someone access to only the parts they need. Only founders can give or take away access.</p>'
        + '<ol class="vn-set-steps"><li><b>Type their email and pick a role.</b><span>The role ticks the modules for them. Change the ticks if you like.</span></li>'
        + '<li><b>Tap Grant access.</b><span>Nothing is sent yet.</span></li>'
        + '<li><b>On their row, tap Email invite.</b><span>Or copy their sign-in link and send it yourself. It works once, for an hour.</span></li></ol>'
        + '<p class="vn-set-fine">They only ever receive the modules you tick, and Today. Sales shows your prices, never your costs. Enigma can do only what they can.</p>';
      const lab = $(':scope > .micro-label', box);
      if (lab) lab.insertAdjacentElement('afterend', h); else box.insertBefore(h, box.firstChild);
    }
    const list = document.getElementById('team-list');
    const bad = !!(list && list.children.length === 1 && /var\(--red\)/.test(list.firstElementChild.getAttribute('style') || ''));
    let note = $(':scope > .vn-set-tmerr', box);
    if (bad && !note && list) {
      note = document.createElement('div'); note.className = 'vn-set-tmerr';
      note.innerHTML = '<span>Your team didn’t load. You may be signed out or offline. Sign in under Sign-in and security, then try again.</span>'
        + '<button type="button" class="vn-btn">Try again</button>';
      $('button', note).addEventListener('click', () => { if (fn('teamRender')) window.teamRender(); setTimeout(VN.schedule, 400); });
      list.insertAdjacentElement('beforebegin', note);
    } else if (!bad && note) note.remove();
  }
  /* About: the way back to the classic design, beside the build. */
  function paintAbout(){
    const sec = document.getElementById('set-about'), c = sec && $(':scope > .ag-content > div', sec);
    if (!c || $(':scope > .vn-set-go', c)) return;
    const box = document.createElement('div'); box.className = 'vn-set-go vn-set-go-after';
    box.innerHTML = '<div class="vn-list">' + row('data-go="1"', 'Back to the classic design', 'Same tools and the same data, laid out as before', '') + '</div>';
    box.addEventListener('click', ev => { if (!ev.target.closest('[data-go]')) return;
      VN.sheet('Design', '<p class="vn-set-p">You’re trying the new design on this device only. The classic design has the same tools and the same data, laid out as before.</p>',
        { action: { label: 'Back to classic', run: () => { VN.closeSheet(); VN.classic(); } } }); });
    c.appendChild(box);
  }
  let lastHome = '';
  function paintSettings(sc){
    hook();
    if (!sc) return;
    const work = $('.ag-work', sc); if (!work) return;
    if (sc.classList.contains('vn-set-home') !== home) sc.classList.toggle('vn-set-home', home);
    let pane = $(':scope > .vn-set-pane', work);
    if (!pane) {
      pane = document.createElement('div'); pane.className = 'vn-set-pane';
      const tb = $(':scope > .ag-topbar', work);
      if (tb) tb.insertAdjacentElement('afterend', pane); else work.insertBefore(pane, work.firstChild);
      pane.addEventListener('click', onHomeClick);
      lastHome = '';
    }
    if (home) { const h = homeHtml(); if (h !== lastHome) { pane.innerHTML = h; lastHome = h; } }
    // Inside a section: a back button before the title.
    const tb = $(':scope > .ag-topbar', work);
    if (tb) {
      let back = $(':scope > .vn-back', tb);
      if (!home && !back) {
        back = document.createElement('button'); back.type = 'button'; back.className = 'vn-back'; back.setAttribute('aria-label', 'Back to Settings');
        back.innerHTML = '<span aria-hidden="true">‹</span><span class="vn-back-l">Settings</span>';
        back.addEventListener('click', () => { home = true; const w = $('.ag-work', scr()); if (w) w.scrollTop = 0; VN.schedule(); });
        tb.insertBefore(back, tb.firstChild);
      } else if (home && back) back.remove();
    }
    if (!home && shown() === 'set-modules') paintModules();
    if (!home && GO[shown()]) paintGo(shown());
    if (!home && shown() === 'set-data') paintData();
    if (!home && shown() === 'set-team') paintTeam();
    if (!home && shown() === 'set-about') paintAbout();
  }
  // An element of a classic section to scroll to, once it is shown.
  const near = (sel, up) => () => { const el = $(sel); return el && up ? el.closest(up) || el : el; };
  function onHomeClick(ev){
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.step) { const s = lastSteps[stepI]; if (s) s.run(); return; }
    if (b.dataset.stepnext) { stepI = stepI + 1 < lastSteps.length ? stepI + 1 : 0; lastHome = ''; VN.schedule(); return; }
    if (b.dataset.fix) { fixConn(lastC.find(c => c.k === b.dataset.fix)); return; }
    if (b.dataset.conn) { connSheet(b.dataset.conn); return; }
    if (b.dataset.card) { openCard(b.dataset.card); return; }
    if (b.dataset.sec) { openSection(b.dataset.sec); return; }
    const act = b.dataset.act;
    if (act === 'name') { openName(); return; }
    if (act === 'brand') { try { window.cpGoto('br'); } catch(e){} return; }
    if (act === 'portal') { openSection('set-team', near('#set-team-portal')); return; }
    if (act === 'versions') { openSection('set-data', near('#set-versions', 'div[style*="padding:20px"]')); return; }
    if (act === 'tools') { openSection('set-data', near('#set-data button[onclick*="activity"]', 'div[style*="padding:16px"]')); return; }
    if (act === 'design') {
      VN.sheet('Design', '<p class="vn-set-p">You’re trying the new design on this device only. The classic design has the same tools and the same data, laid out as before.</p>',
        { action: { label: 'Back to classic', run: () => { VN.closeSheet(); VN.classic(); } } });
      return;
    }
    if (b.dataset.claude) { const p = document.getElementById('vci-pill'); if (p) p.click(); else if (window.veniaClaudeInbox) window.veniaClaudeInbox.open(); return; }
    if (b.dataset.digest) {
      const on = digestOn();
      const body = '<p class="vn-set-p">' + (on
        ? 'Each morning at 7:00 AM this device gets a notification with what needs you today, even when the app is closed.'
        : 'Turn it on to get what needs you today as a notification at 7:00 AM on this device, even when the app is closed.') + '</p>';
      VN.sheet('Morning brief', body, { action: { label: on ? 'Turn off' : 'Turn on', run: () => { VN.closeSheet(); try { window.todayDigestToggle(); } catch(e){} setTimeout(VN.schedule, 50); } } });
    }
  }
  /* ── Settings > Modules (Build 761): plain cards in place of the developer
     table. Drawn from VENIA_MODS (read only): what each module is for, what
     rides on it ("Includes: Sourcing", as cpSpaceOff and the module list
     tie Sourcing to Product and Boards to Brainstorm), On or Off as
     veniaModOn says, and "Hide from my menu" (VN.setHidden, the one thing
     this design keeps on this device). The classic table stays in the page,
     behind "Technical detail". ─────────────────────────────────────────── */
  const MOD_WHAT = {
    today: 'What needs you today, from every module, in one list',
    sales: 'Keep track of the shops you sell to, your quotes and your orders',
    product: 'Keep every item you sell, what it costs and how it’s made',
    goods: 'Products that aren’t clothing, like skincare, candles or ceramics: what goes in each one, what it costs, its label and its batches',
    sourcing: 'Track the materials you buy and the suppliers you buy them from',
    press: 'Lend samples to press, send pitches and keep your coverage together',
    money: 'See your cash, what comes in and goes out, and what you make',
    social: 'Plan your social media posts and launches',
    boards: 'Collect pictures and ideas on visual boards',
    dr4ft: 'Draw sewing patterns and get them ready for a factory',
    brainstorm: 'Jot down ideas, set goals and plan your week',
    brand: 'Write down how your brand sounds, so every draft sounds like you',
    settings: 'Connect your accounts, invite your team and look after your data'
  };
  // What rides on what: the screen opens only when its parent module is on.
  const MOD_RIDES = { sourcing: 'product' };   // Build 849: Boards is its own module
  let techOpen = false, lastMods = '';
  const modsOn = (id) => { try { return typeof window.veniaModOn === 'function' ? !!window.veniaModOn(id) : true; } catch(e){ return true; } };
  const modIcon = (id) => { try { return window.veniaModIcon ? window.veniaModIcon(id) : ''; } catch(e){ return ''; } };
  function modsHtml(){
    const M = (window.VENIA_MODS || []).filter(m => m && m.id);
    const name = (id) => { const m = M.find(x => x.id === id); return m ? m.label : id; };
    const hid = VN.hidden ? VN.hidden() : [];
    const cards = M.map(m => {
      const on = modsOn(m.id), hide = hid.indexOf(m.id) >= 0;
      const inc = Object.keys(MOD_RIDES).filter(k => MOD_RIDES[k] === m.id).map(name);
      const what = MOD_WHAT[m.id] || m.idle || '';
      const st = !on ? 'Off' : hide ? 'On · hidden from your menu' : 'On';
      let btn = on && VN.canHide && VN.canHide(m.id)
        ? '<button type="button" class="vn-btn vn-mods-hide" data-hide="' + esc(m.id) + '" aria-pressed="' + hide + '">' + (hide ? 'Show in my menu' : 'Hide from my menu') + '</button>' : '';
      // Build 763: Goods is switched on and off here (goodsSetOn, on a tap).
      // Build 1088: no "Turn on" where the plan says Goods is off; it reads Off like any other.
      const goodsLocked = m.id === 'goods' && !on && typeof window.goodsPlanOff === 'function' && window.goodsPlanOff();
      if (m.id === 'goods' && typeof window.goodsSetOn === 'function' && !goodsLocked)
        btn = '<button type="button" class="' + (on ? 'vn-btn' : 'vn-pri') + ' vn-mods-sw" data-goods="' + (on ? '0' : '1') + '">' + (on ? 'Turn off' : 'Turn on') + '</button>' + btn;
      return '<div class="vn-mods-card' + (on ? '' : ' off') + (hide ? ' hid' : '') + '">'
        + '<div class="vn-mods-hd"><span class="vn-mods-ic" aria-hidden="true">' + modIcon(m.id) + '</span>'
        + '<span class="vn-mods-n">' + esc(m.label) + '</span>'
        + '<span class="vn-mods-st' + (on ? ' on' : '') + '">' + esc(st) + '</span></div>'
        + (what ? '<p class="vn-mods-what">' + esc(what) + '</p>' : '')
        + (inc.length ? '<p class="vn-mods-inc">Includes: ' + esc(inc.join(', ')) + '</p>' : '')
        + (MOD_RIDES[m.id] ? '<p class="vn-mods-inc">Comes with ' + esc(name(MOD_RIDES[m.id])) + '</p>' : '')
        + (btn ? '<div class="vn-mods-acts">' + btn + '</div>' : on && VN.canHide && !VN.canHide(m.id) ? '<p class="vn-mods-inc">Always in your menu</p>' : '')
        + '</div>';
    }).join('');
    return '<p class="vn-mods-intro">Each module adds a set of tools. Hide the ones you don’t use: they leave your menu on this device, and nothing in them is lost.</p>'
      + (VN.aboutBusiness ? '<button type="button" class="vn-btn vn-mods-about" data-about="1">Suggest modules for my business</button>' : '')
      + (M.some(m => !modsOn(m.id) && (m.id !== 'goods' || (typeof window.goodsPlanOff === 'function' && window.goodsPlanOff()))) ? '<p class="vn-mods-intro">A module marked Off isn’t part of your plan yet. To add one, ask ' + ((() => { try { return typeof window.veniaIsVenia !== 'function' || window.veniaIsVenia(); } catch(e){ return true; } })() ? 'VENIA' : 'coreOS') + ' to switch it on.</p>' : '')
      + '<div class="vn-mods-grid">' + cards + '</div>'
      + '<button type="button" class="vn-mods-tech" data-tech="1" aria-expanded="' + techOpen + '">'
      + '<span>Technical detail</span><span class="vn-chev" aria-hidden="true">' + (techOpen ? '⌃' : '›') + '</span></button>';
  }
  function paintModules(){
    const sec = document.getElementById('set-modules'); if (!sec) return;
    const ct = $(':scope > .ag-content', sec); if (!ct) return;
    let pane = $(':scope > .vn-mods', ct);
    if (!pane) {
      pane = document.createElement('div'); pane.className = 'vn-mods';
      ct.insertBefore(pane, ct.firstChild);
      pane.addEventListener('click', onModsClick);
      lastMods = '';
    }
    if (!sec.classList.contains('vn-mods-on')) sec.classList.add('vn-mods-on');
    if (sec.classList.contains('vn-mods-open') !== techOpen) sec.classList.toggle('vn-mods-open', techOpen);
    const h = modsHtml();
    if (h !== lastMods || !pane.firstChild) { pane.innerHTML = h; lastMods = h; }
  }
  function onModsClick(ev){
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.tech) { techOpen = !techOpen; paintModules(); return; }
    if (b.dataset.about && VN.aboutBusiness) { VN.aboutBusiness(); return; }
    if (b.dataset.goods && typeof window.goodsSetOn === 'function') { window.goodsSetOn(b.dataset.goods === '1'); paintModules(); return; }
    if (b.dataset.hide && VN.setHidden) { VN.setHidden(b.dataset.hide, !VN.isHidden(b.dataset.hide)); paintModules(); }
  }
  /* Open one Settings section from elsewhere (Today's setup list): the same
     rail tap as the home list, once Settings is the screen. */
  // Build 970: the business accounts this workspace's modules need, for
  // Today's "Connect your tools" step (read only; a row's button is its own).
  VN.connList = function(){ return safe(() => conns().filter(c => (c.part || 'biz') === 'biz'), []); };
  VN.connFix = function(k){ const c = safe(() => conns().find(x => x.k === k), null); if (c) fixConn(c); };
  VN.settingsOpen = function(id){
    // Build 786: "Connections" opens the home list at its Connections group,
    // where the bank and Instagram sit beside the rest (the classic page has
    // neither), each with its own button.
    const go = id === 'set-connections' ? () => { home = true; lastHome = ''; VN.schedule();
      setTimeout(() => { const g = document.getElementById('vn-set-conns'); if (g) { try { g.scrollIntoView({ block: 'start' }); } catch(e){} } }, 120); }
      : () => openSection(id);
    if (VN.current() === 'set') { go(); return; }
    try { window.cpGoto('set'); } catch(e){ return; }
    setTimeout(go, 140);
  };

  VN.module('set', {
    title: () => home ? 'Settings' : secLabel(shown()),
    views: [],
    more: [
      { label: 'All settings', go: () => { home = true; VN.schedule(); } },
      { label: 'Modules', go: () => openSection('set-modules') },
      { label: 'About', go: () => openSection('set-about') }
    ],
    home(){ home = true; stepI = 0; },
    after: paintSettings
  });
  hook();
  setTimeout(hook, 1600); setTimeout(hook, 5200);
})();
