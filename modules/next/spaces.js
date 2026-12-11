/* VENIA OS, next design (Build 758): the spaces around the modules.
   - Settings ('set'): an Apple-style grouped list home (Connections, Assistant,
     Workspace, Data) that drills into the classic sections, with a back
     button and the section's name as the one title.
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
  // The connection cards, read from the classic Connections page.
  function connections(){
    const out = [];
    $$('#set-connections [id^="set-conn-"][id$="-label"]').forEach(lab => {
      let card = lab.parentElement, t = null;
      while (card && card.id !== 'set-connections') {
        t = card.querySelector('div[style*="font-weight:700"][style*="font-size:14px"]');
        if (t && card.parentElement && card.parentElement.classList.contains('ag-content')) break;
        if (t && /padding:\s*20px/.test(card.getAttribute('style') || '')) break;
        card = card.parentElement;
      }
      if (!card || !t || card.id === 'set-connections') return;
      const dot = card.querySelector('[id^="set-conn-"][id$="-dot"]');
      const name = txt(t).split(/\s+[—–-]\s+/)[0];
      let ok = false;
      try { const bg = dot ? getComputedStyle(dot).backgroundColor : ''; const m = bg.match(/\d+/g); ok = !!(m && +m[1] > 120 && +m[0] < 120); } catch(e){}
      out.push({ name, status: cap(txt(lab)), ok, key: lab.id.replace(/^set-conn-|-label$/g, ''), card });
    });
    return out;
  }
  function digestOn(){ try { return localStorage.getItem('venia-digest-optin') !== 'off'; } catch(e){ return true; } }
  function claudeN(){ const p = document.getElementById('vci-pill'); if (!p) return 0; const m = (p.textContent || '').match(/(\d+)/); return m ? +m[1] : 0; }
  function row(attrs, name, sub, right, cls){
    return '<button type="button" class="vn-row vn-set-row' + (cls ? ' ' + cls : '') + '" ' + attrs + '>'
      + '<span class="vn-set-b"><span class="vn-set-n">' + esc(name) + '</span>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>'
      + (right ? '<span class="vn-rt">' + right + '</span>' : '')
      + '<span class="vn-chev" aria-hidden="true">›</span></button>';
  }
  function homeHtml(){
    const C = connections();
    const claude = C.find(c => c.key === 'claude');
    const conns = C.filter(c => c.key !== 'claude');
    const st = (c) => c.status ? '<span class="' + (c.ok ? 'vn-set-ok' : '') + '">' + esc(c.status) + '</span>' : '';
    const n = claudeN();
    const left = '<div class="vn-sec">Connections</div><div class="vn-list">'
      + conns.map((c, i) => row('data-conn="' + i + '"', c.name, '', st(c))).join('') + '</div>';
    const right = '<div class="vn-sec">Assistant</div><div class="vn-list">'
      + row('data-conn="claude"', 'Enigma', 'Claude AI, across the app', claude ? st(claude) : '')
      + (n ? row('data-claude="1"', 'Changes from Claude', 'Nothing is applied until you say yes', '<span class="vn-set-bdg">' + n + '</span>') : '')
      + (fn('todayDigestToggle') ? row('data-digest="1"', 'Morning brief', 'Today’s urgent items at 7:00 AM', digestOn() ? 'On' : 'Off') : '')
      + row('data-voice="1"', 'Brand voice', 'What Enigma writes in', '')
      + '</div>'
      + '<div class="vn-sec">Workspace</div><div class="vn-list">'
      + ['set-team', 'set-modules', 'set-security'].map(id => { const s = SECTIONS.find(x => x.id === id); return row('data-sec="' + id + '"', s.label, s.sub, ''); }).join('')
      + '</div>'
      + '<div class="vn-sec">Data</div><div class="vn-list">'
      + ['set-data', 'set-about'].map(id => { const s = SECTIONS.find(x => x.id === id); return row('data-sec="' + id + '"', s.label, s.sub, ''); }).join('')
      + '</div>';
    return '<div class="vn-set-cols"><div>' + left + '</div><div>' + right + '</div></div>';
  }
  /* Build 772: Media contacts and Care label only point to where they live
     now, so each reads as one row that goes there (a tap clicks the
     section's own "Open …" button, setOpenContacts / setOpenCareLabel). */
  const GO = {
    'set-contacts': { btn: 'set-contacts-go', name: 'Media contacts', sub: 'They live in Press, under Contacts' },
    'set-carelabel': { btn: 'set-carelabel-go', name: 'Care label template', sub: 'It lives in Product, beside the spec sheets' }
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
  }
  function onHomeClick(ev){
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.sec) { openSection(b.dataset.sec); return; }
    if (b.dataset.conn) {
      const C = connections();
      const c = b.dataset.conn === 'claude' ? C.find(x => x.key === 'claude') : C.filter(x => x.key !== 'claude')[+b.dataset.conn];
      openSection('set-connections', () => c && c.card);
      return;
    }
    if (b.dataset.claude) { const p = document.getElementById('vci-pill'); if (p) p.click(); else if (window.veniaClaudeInbox) window.veniaClaudeInbox.open(); return; }
    if (b.dataset.voice) { try { window.cpGoto('br'); } catch(e){} return; }
    if (b.dataset.digest) {
      const on = digestOn();
      const body = '<p class="vn-set-p">' + (on
        ? 'Each morning at 7:00 AM this device gets a notification with Today’s urgent items, even when the app is closed.'
        : 'Turn it on to get Today’s urgent items as a notification at 7:00 AM on this device, even when the app is closed.') + '</p>';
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
  const MOD_RIDES = { sourcing: 'product', boards: 'brainstorm' };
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
      if (m.id === 'goods' && typeof window.goodsSetOn === 'function')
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
      + (M.some(m => m.id !== 'goods' && !modsOn(m.id)) ? '<p class="vn-mods-intro">A module marked Off isn’t part of your plan yet. To add one, ask VENIA to switch it on.</p>' : '')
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
    if (b.dataset.goods && typeof window.goodsSetOn === 'function') { window.goodsSetOn(b.dataset.goods === '1'); paintModules(); return; }
    if (b.dataset.hide && VN.setHidden) { VN.setHidden(b.dataset.hide, !VN.isHidden(b.dataset.hide)); paintModules(); }
  }
  /* Open one Settings section from elsewhere (Today's setup list): the same
     rail tap as the home list, once Settings is the screen. */
  VN.settingsOpen = function(id){
    if (VN.current() === 'set') { openSection(id); return; }
    try { window.cpGoto('set'); } catch(e){ return; }
    setTimeout(() => openSection(id), 140);
  };

  VN.module('set', {
    title: () => home ? 'Settings' : secLabel(shown()),
    views: [],
    more: [
      { label: 'All settings', go: () => { home = true; VN.schedule(); } },
      { label: 'Modules', go: () => openSection('set-modules') },
      { label: 'About', go: () => openSection('set-about') }
    ],
    home(){ home = true; },
    after: paintSettings
  });
  hook();
  setTimeout(hook, 1600); setTimeout(hook, 5200);
})();
