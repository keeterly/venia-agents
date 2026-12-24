/* Build 795: Enigma, the way Duet works (new design only).
   - One + button in the composer, with words: "Photo or file", "Take a photo"
     (phone), "From Google Drive". Dropping or pasting a file works too. The
     three unlabelled symbols are gone.
   - A light panel down the right on a computer (the tracker steps aside while
     it is open) and a full sheet on a phone. New chat and Past chats in the
     head; Past chats keeps earlier conversations on this device.
   - Three ideas that fit the page you are on.
   - Every change Enigma proposes waits on a card with Do it and Not now.
     A list of changes keeps its tick-list. Undo stays after.
   - "Make it a task" under any answer puts it in Brainstorm, so it shows on
     Today and the tracker.
   The classic design is unchanged: every hook here checks html.vn-on first and
   otherwise calls straight through to the classic code. */
(function(){
  if (window.__vnEnigma) return; window.__vnEnigma = true;
  const H = document.documentElement;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const on = () => H.classList.contains('vn-on');
  const toast = (m, k) => { try { showToast(m, k); } catch(e){} };
  const has = (n) => typeof window[n] === 'function';
  const phone = () => window.innerWidth <= 768;
  // SK is a top-level const in the app, so it is not on window.
  const sk = () => { try { return typeof SK !== 'undefined' ? SK : null; } catch(e){ return null; } };

  /* ── ideas that fit the page ─────────────────────────────────────────── */
  const IDEAS = {
    cp:   ['What needs me today?', 'What’s overdue?', 'Plan my week'],
    sl:   ['Which buyers should I follow up with?', 'Draft a follow-up to a warm buyer', 'Which quotes are stuck?'],
    plm:  ['Which styles are missing costs?', 'What’s late in development?', 'Summarize the line by stage'],
    src:  ['What fabric do I need to order?', 'Which orders are late?', 'Compare lead times by vendor'],
    pr:   ['Which samples are due back?', 'Write 3 editor pitches', 'Who should we pitch next?'],
    cmd:  ['Which bills are due this month?', 'Where did the money go last month?', 'Can we afford a new sample run?'],
    mk:   ['Plan this week’s posts', 'Write captions for the next post', 'What’s missing before posts go out?'],
    br:   ['Where is {brand} positioned?', 'Review the brand kit', 'Direction for next season?'],
    set:  ['What isn’t connected yet?', 'Who has access?', 'How do I connect the bank?'],
    gd:   ['Which products are low on stock?', 'What should I reorder?', 'Summarize sales by product']
  };
  // Build 1094: an idea that names the brand names this workspace's brand.
  const brandNm = () => { try { const n = typeof window.veniaBrandName === 'function' ? window.veniaBrandName() : 'VENIA'; return n === 'Your brand' ? 'the brand' : n; } catch(e){ return 'VENIA'; } };
  const ideasFor = () => (IDEAS[H.dataset.vnScreen] || IDEAS.cp).map(t => t.replace('{brand}', brandNm()));

  /* ── hooks into the classic dock ─────────────────────────────────────── */
  function hook(name, wrap){
    const orig = window[name];
    if (typeof orig !== 'function' || orig.__vn) return false;
    const w = wrap(orig); w.__vn = true; window[name] = w; return true;
  }
  function installHooks(){
    // No morph from the bar: the panel slides in from its own edge.
    hook('skReduceMotion', o => function(){ return on() ? true : o.apply(this, arguments); });
    // Context line and ideas.
    hook('skUpdateContext', o => function(){
      const r = o.apply(this, arguments);
      if (!on()) return r;
      const ctx = document.getElementById('sk-context');
      if (ctx) { const t = ctx.textContent.replace(/^Following:\s*/, '').replace(/\s*\(.*\)\s*$/, '').replace(/\s*—\s*home$/i, ''); ctx.textContent = 'Looking at ' + t; }
      const sg = document.getElementById('sk-suggest');
      const talking = ((sk() && sk().history) || []).length > 0;
      if (sg && !talking && has('skCapCard')) { sg.innerHTML = ideasFor().map(skCapCard).join(''); }
      return r;
    });
    // A short hello.
    hook('skGreet', o => function(){
      const r = o.apply(this, arguments);
      if (on()) { const b = $$('#sk-body .sk-msg.agent .sk-msg-body'); const last = b[b.length - 1]; if (last) last.textContent = 'What can I help with? I can see this page and everything else in VENIA OS. Changes wait for you to tap Do it.'; }
      return r;
    });
    // New chat keeps the old one under Past chats.
    hook('skClear', o => function(){ if (on()) archive(); return o.apply(this, arguments); });
    // Every change waits for Do it.
    hook('agentRunAction', o => function(key, action, chatBody){
      if (!on() || !action || action.__reviewed || !chatBody || !chatBody.closest || !chatBody.closest('#sk-dock')) return o.apply(this, arguments);
      if (PASS[action.type]) return o.apply(this, arguments);
      let spec = null; try { spec = ACTION_LIST[action.type]; } catch(e){}
      if (spec && !spec.single && Array.isArray(action[spec.field]) && action[spec.field].length > 1) return o.apply(this, arguments);   // its own tick-list
      return askFirst(key, action, chatBody, spec, o);
    });
    return true;
  }

  /* ── Do it / Not now ─────────────────────────────────────────────────── */
  // Reading, opening a document and passing a question on change nothing.
  const PASS = { handoff: 1, generate_pl: 1, propose_social_plan: 1, open_run: 1 };   // Build 797: open_run only opens a page
  const VERB = {
    add_products: 'Add to what you sell', update_products: 'Change what you sell',   // Build 1096
    add_buyers: 'Add a buyer', update_buyers: 'Update a buyer', log_outreach: 'Log outreach', log_owed: 'Log what’s owed', merge_buyers: 'Merge buyers',
    add_vendors: 'Add a vendor', update_vendors: 'Update a vendor', add_material: 'Add a material', add_styles: 'Add a style', update_styles: 'Update a style',
    apply_style_specs: 'Apply style specs', add_to_brainstorm: 'Add to Brainstorm', log_coverage: 'Log press coverage', generate_care_label: 'Make a care label',
    save_brand_doc: 'Save to the brand library', log_sample_round: 'Log a sample round', set_forecast: 'Set a forecast', save_season_calendar: 'Save the season calendar',
    add_pitch: 'Add a pitch', set_budget: 'Set a budget', set_revenue_goal: 'Set a revenue goal', set_txn_category: 'Sort bank lines', record_payment: 'Record a payment',
    set_po_terms: 'Set payment terms', set_money_watch: 'Change what Money watches', set_order_status: 'Change an order’s status', set_cost_sheet: 'Update a cost sheet',
    price_from_retail: 'Set prices from retail', create_pull: 'Create a sample pull',
    track_tasks: 'Update Brainstorm'   // Build 855
  };
  const human = (k) => String(k).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').replace(/^./, c => c.toUpperCase());
  function summary(action, spec){
    if (spec) {
      const items = spec.single ? [action] : (Array.isArray(action[spec.field]) ? action[spec.field] : []);
      const t = items.map(it => { try { return String(spec.label(it) || ''); } catch(e){ return ''; } }).filter(Boolean);
      if (t.length) return t.slice(0, 3);
    }
    const out = [];
    Object.keys(action).forEach(k => {
      if (k === 'type' || k.indexOf('__') === 0 || out.length >= 4) return;
      const v = action[k];
      if (v == null || v === '') return;
      if (Array.isArray(v)) { if (v.length) out.push(human(k) + ': ' + v.length + ' item' + (v.length === 1 ? '' : 's')); return; }
      if (typeof v === 'object') return;
      out.push(human(k) + ': ' + String(v).slice(0, 90));
    });
    return out;
  }
  const held = {};
  function askFirst(key, action, chatBody, spec, orig){
    const id = 'vnq' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    held[id] = { key, action, chatBody, orig };
    const verb = VERB[action.type] || (spec && spec.verb) || human(action.type);
    const lines = summary(action, spec);
    const card = document.createElement('div');
    card.className = 'sk-msg agent vn-en-q'; card.id = id;
    card.innerHTML = '<div class="vn-en-qb"><div class="vn-en-qh">' + esc(verb) + '?</div>'
      + (lines.length ? '<ul>' + lines.map(l => '<li>' + esc(l) + '</li>').join('') + '</ul>' : '')
      + '<div class="vn-en-qa"><button type="button" class="vn-en-do" data-q="do">Do it</button><button type="button" class="vn-en-no" data-q="no">Not now</button></div></div>';
    card.addEventListener('click', ev => {
      const b = ev.target.closest('[data-q]'); if (!b) return;
      const h = held[id]; if (!h) return; delete held[id];
      if (b.dataset.q === 'no') { card.innerHTML = '<div class="vn-en-qb vn-en-done">Left as it was: ' + esc(verb.toLowerCase()) + '.</div>'; return; }
      card.remove();
      const a = Object.assign({}, h.action, { __reviewed: true });
      try { h.orig.call(window, h.key, a, h.chatBody); }
      catch(e){ try { appendAgentNote(h.chatBody, 'That change did NOT save: ' + ((e && e.message) || 'something went wrong') + '. Try again.'); } catch(_){} }
    });
    chatBody.appendChild(card);
    chatBody.scrollTop = chatBody.scrollHeight;
    return { held: true, id };
  }

  /* ── Past chats (this device) ────────────────────────────────────────── */
  const PAST = 'venia_sk_past';
  const pastAll = () => { try { const a = JSON.parse(localStorage.getItem(PAST) || '[]'); return Array.isArray(a) ? a : []; } catch(e){ return []; } };
  function archive(){
    const h = ((sk() && sk().history) || []).filter(m => m && (m.role === 'user' || m.role === 'assistant'));
    if (!h.some(m => m.role === 'user')) return;
    const first = h.find(m => m.role === 'user');
    const title = String((first && (first.disp || first.content)) || 'Chat').replace(/\s+/g, ' ').slice(0, 80);
    const keep = h.slice(-40).map(m => { const c = Object.assign({}, m); delete c.img; delete c.__imgBlock; return c; });
    const list = pastAll().filter(x => x && x.sig !== sigOf(keep));
    list.unshift({ id: 'c' + Date.now().toString(36), at: new Date().toISOString(), title, turns: keep, sig: sigOf(keep) });
    try { localStorage.setItem(PAST, JSON.stringify(list.slice(0, 20))); } catch(e){
      try { localStorage.setItem(PAST, JSON.stringify(list.slice(0, 8))); } catch(_){}
    }
  }
  function sigOf(turns){ return turns.length + ':' + String((turns[0] && turns[0].content) || '').slice(0, 40) + ':' + String((turns[turns.length - 1] && turns[turns.length - 1].content) || '').slice(0, 40); }
  function openPast(){
    const list = pastAll();
    const when = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ', ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); };
    const body = document.createElement('div');
    body.className = 'vn-en-past';
    body.innerHTML = list.length
      ? '<p class="vn-en-p">Earlier chats on this device. Opening one keeps the current chat here too.</p>' + list.map(c => '<button type="button" class="vn-en-pc" data-id="' + esc(c.id) + '"><b>' + esc(c.title) + '</b><small>' + esc(when(c.at)) + ' · ' + c.turns.length + ' messages</small></button>').join('')
      : '<p class="vn-en-p">No earlier chats yet. When you start a new chat, the one before it is kept here.</p>';
    body.addEventListener('click', ev => {
      const b = ev.target.closest('.vn-en-pc'); if (!b) return;
      const c = pastAll().find(x => x.id === b.dataset.id); const S = sk(); if (!c || !S) return;
      archive();
      S.history = c.turns.slice(); S.greeted = true;
      try { skSaveHistory(); } catch(e){}
      try { skRenderHistory(); } catch(e){}
      try { skUpdateContext(); } catch(e){}
      const x = $('.vn-sheet-wrap .vn-sheet-x'); if (x) x.click();
      try { skToggle(true); } catch(e){}
    });
    if (window.VN && VN.sheet) VN.sheet('Past chats', body);
  }

  /* ── Make it a task ──────────────────────────────────────────────────── */
  function questionBefore(msg){
    let p = msg.previousElementSibling;
    while (p) { if (p.classList && p.classList.contains('sk-msg') && p.classList.contains('user')) return (p.innerText || '').trim(); p = p.previousElementSibling; }
    return '';
  }
  function makeTask(msg){
    // Build 920: the "Read" row under an answer is not part of the answer.
    const bodyEl = $('.sk-msg-body', msg);
    let ans = '';
    if (bodyEl) {
      const c = bodyEl.cloneNode(true);
      $$('.vn-rd', c).forEach(x => x.remove());
      c.style.cssText = 'position:absolute;left:-9999px;top:0;';
      document.body.appendChild(c); ans = (c.innerText || '').trim(); c.remove();
    }
    const q = questionBefore(msg);
    const first = (ans.split(/(?<=[.!?])\s|\n/)[0] || '').trim();
    const guess = (q || first || 'Follow up').replace(/\s+/g, ' ').slice(0, 120);
    const body = document.createElement('div');
    body.className = 'vn-en-task';
    body.innerHTML = '<label>Task<input class="vn-en-in vn-en-tt" value="' + esc(guess) + '"></label>'
      + '<label>Due (optional)<input class="vn-en-in vn-en-td" type="date"></label>'
      + '<p class="vn-en-p">Enigma’s answer goes with it as a note. It shows on Today and in the tracker.</p>';
    const save = () => {
      const t = ($('.vn-en-tt', body).value || '').trim(); if (!t) { toast('Give the task a name'); return; }
      if (!has('dumpCapture')) { toast('Brainstorm isn’t loaded yet. Open it once and try again.'); return; }
      const id = dumpCapture({ kind: 'task', title: t, text: ans.slice(0, 1200), due: $('.vn-en-td', body).value || '' });
      if (!id) { toast('That task didn’t save'); return; }
      const x = $('.vn-sheet-wrap .vn-sheet-x'); if (x) x.click();
      toast('Added to your tasks');
      const b = $('.vn-en-mk', msg); if (b) { b.textContent = 'Added to tasks'; b.disabled = true; }
    };
    if (window.VN && VN.sheet) VN.sheet('Make it a task', body, { action: { label: 'Add', run: save } });
  }
  function decorate(){
    if (!on()) return;
    $$('#sk-body > .sk-msg.agent').forEach((m, i, all) => {
      if (m.querySelector('.vn-en-mk') || m.classList.contains('vn-en-q')) return;
      const b = $('.sk-msg-body', m); if (!b || m.querySelector('.sk-work')) return;
      if (i === 0 && !questionBefore(m)) return;   // the hello
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'vn-en-mk'; btn.textContent = 'Make it a task';
      btn.addEventListener('click', () => makeTask(m));
      m.appendChild(btn);
    });
  }

  /* ── the composer: one + ───────────────────────────────────────────────── */
  function attachFile(file){
    if (!file) return;
    const ext = (String(file.name || '').split('.').pop() || '').toLowerCase();
    if (/^image\//.test(file.type || '')) { if (has('skPhotoAttach')) skPhotoAttach(file); return; }
    if (['csv', 'tsv', 'txt', 'xlsx', 'xls'].indexOf(ext) >= 0) { if (has('skFilePick')) skFilePick({ files: [file], value: '' }); return; }
    toast(ext === 'pdf' ? 'Enigma can’t read PDFs here yet. Attach a photo or screenshot of it instead.' : 'Enigma reads photos, spreadsheets and text files');
  }
  function pick(camera){
    const inp = document.createElement('input');
    inp.type = 'file'; inp.style.display = 'none';
    inp.accept = camera ? 'image/*' : 'image/*,.csv,.tsv,.txt,.xlsx,.xls';
    if (camera) inp.setAttribute('capture', 'environment');
    document.body.appendChild(inp);
    inp.addEventListener('change', () => { const f = inp.files && inp.files[0]; inp.remove(); attachFile(f); });
    inp.click();
  }
  function closeMenu(){ const m = $('.vn-en-menu'); if (m) m.remove(); }
  function openMenu(btn){
    if ($('.vn-en-menu')) { closeMenu(); return; }
    const m = document.createElement('div'); m.className = 'vn-en-menu'; m.setAttribute('role', 'menu');
    const items = [['file', 'Photo or file', 'A photo, screenshot, spreadsheet or text file']];
    if (phone()) items.push(['cam', 'Take a photo', 'Use the camera']);
    if (has('skDrivePick')) items.push(['drive', 'From Google Drive', 'A file from your Drive']);
    m.innerHTML = items.map(i => '<button type="button" role="menuitem" data-m="' + i[0] + '"><b>' + esc(i[1]) + '</b><small>' + esc(i[2]) + '</small></button>').join('');
    m.addEventListener('click', ev => {
      const b = ev.target.closest('[data-m]'); if (!b) return;
      closeMenu();
      if (b.dataset.m === 'file') pick(false);
      else if (b.dataset.m === 'cam') pick(true);
      else if (b.dataset.m === 'drive') { try { skDrivePick(); } catch(e){} }
    });
    const inp = btn.closest('.sk-input'); (inp || document.body).appendChild(m);
  }
  document.addEventListener('click', ev => { if (!ev.target.closest('.vn-en-menu, .vn-en-plus')) closeMenu(); }, true);
  function composer(){
    const dock = document.getElementById('sk-dock'); if (!dock) return;
    const inp = $('.sk-input', dock); if (!inp) return;
    let plus = $(':scope > .vn-en-plus', inp);
    if (!plus) {
      plus = document.createElement('button'); plus.type = 'button'; plus.className = 'vn-en-plus';
      plus.setAttribute('aria-label', 'Add a photo or file'); plus.title = 'Add a photo or file'; plus.textContent = '+';
      plus.addEventListener('click', (ev) => { ev.stopPropagation(); openMenu(plus); });
      inp.insertBefore(plus, inp.firstChild);
    }
    // head: words, and Past chats
    const nb = $$('.sk-head-actions .sk-icon-btn', dock).find(b => /skClear\(/.test(b.getAttribute('onclick') || ''));
    if (nb) { const want = on() ? 'New chat' : 'New'; if (nb.textContent !== want) nb.textContent = want; }
    const ha = $('.sk-head-actions', dock);
    if (ha && !$('.vn-en-pastbtn', ha)) {
      const pb = document.createElement('button'); pb.type = 'button'; pb.className = 'sk-icon-btn vn-en-pastbtn'; pb.textContent = 'Past chats';
      pb.addEventListener('click', openPast);
      ha.insertBefore(pb, ha.firstChild);
    }
    // drop a file anywhere on the panel
    if (!dock.__vnDrop) {
      dock.__vnDrop = true;
      dock.addEventListener('dragover', ev => { if (!on()) return; if (ev.dataTransfer && Array.from(ev.dataTransfer.types || []).indexOf('Files') >= 0) { ev.preventDefault(); dock.classList.add('vn-en-over'); } });
      dock.addEventListener('dragleave', ev => { if (!dock.contains(ev.relatedTarget)) dock.classList.remove('vn-en-over'); });
      dock.addEventListener('drop', ev => { if (!on()) return; dock.classList.remove('vn-en-over'); const f = ev.dataTransfer && ev.dataTransfer.files; if (f && f.length) { ev.preventDefault(); attachFile(f[0]); } });
    }
  }

  /* ── open / closed ───────────────────────────────────────────────────── */
  function state(){
    const dock = document.getElementById('sk-dock');
    const open = !!(dock && dock.classList.contains('open'));
    if (H.classList.contains('vn-en-open') !== (open && on())) H.classList.toggle('vn-en-open', open && on());
  }

  /* ── Build 920: what Enigma read, and one line for what it changed ───────
     Two ideas taken from Macro (Keeter, Dec 13, 2026: "Yes, build those two").

     1. WHAT IT READ. Under every answer, a row of the things Enigma says it
        relied on: a style, a buyer, an order, a material, the page you are on.
        Tap one to open it. × asks Enigma to answer again without it. + puts
        "Also look at " in the box so you can point it at something it missed.
        The row comes from one line the model writes at the end of its reply,
        [[read: style: Lewis pant (SS27) | buyer: Maison Orel]], asked for in
        the new design only. The line never shows as text: skFormat takes it
        out and draws the row. A name that matches one record exactly opens
        it; a name that matches none, or more than one (two seasons of a
        style), is shown but not opened, so a chip never opens the wrong thing.
        No line, no row: nothing is made up for a reply that didn't say.

     2. ONE QUIET LINE FOR WHAT IT CHANGED. The green "✓ ACTION" card that
        follows a change becomes one line: what changed, Undo while it can,
        and Show all when there is more than one line. The receipt kept with
        the chat (agentReceipt) is unchanged, and draws as the same line, with
        no Undo, after a reload. Cards still waiting for a tap pass through. */
  const READ_RULE = '\n\nWHAT YOU READ (new design): end every reply with ONE last line, on its own, in exactly this form: '
    + '[[read: kind: name | kind: name]]. List up to 6 things from the data above that this answer actually relies on, most important first. '
    + 'kind is one of: style, buyer, order, material, vendor, run, pull, post, page, file, photo, email, brand, web. '
    + 'name is the record\'s name exactly as it is written in the data; give a style its season in brackets, as "style: Lewis pant (SS27)"; give an order or a run its id. '
    + 'Use "page: <the screen>" when you relied on the screen they are on, "brand: voice" for the brand voice notes, "file: <name>" or "photo" for something they attached, "web: <site>" for a web search. '
    + 'List only what you truly used. If you used nothing specific, write [[read: none]]. Never mention this line in your prose. '
    + 'If the reply carries a venia:action block, put this line just BEFORE the block, so the block stays last.';
  const READ_RE = /\n?[ \t]*\[\[read:([^\]\n]*)\]\][ \t]*/gi;
  const READ_CUT = /\n?[ \t]*\[\[read:[^\]\n]*$/i;   // a reply cut off mid-line
  function splitRead(t){
    let s = String(t == null ? '' : t), items = null, m;
    READ_RE.lastIndex = 0;
    while ((m = READ_RE.exec(s))) items = m[1];
    s = s.replace(READ_RE, '\n').replace(READ_CUT, '').replace(/\n{3,}/g, '\n\n').trim();
    return { text: s, items };
  }
  const st = () => window.STATE || {};
  const arr = (a) => Array.isArray(a) ? a.filter(Boolean) : [];
  const norm = (v) => String(v == null ? '' : v).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
  const call = (n, ...a) => { if (has(n)) { try { window[n].apply(window, a); } catch(e){ console.warn('[VN] enigma open', n, e); } } };
  const goTo = (screen, then) => { try { if (screen && has('cpGoto')) cpGoto(screen); } catch(e){} setTimeout(then, 180); };
  const runsAll = () => { try { return has('rsRuns') ? arr(rsRuns()) : arr(st().pos); } catch(e){ return arr(st().pos); } };
  // One exact match opens; none or two-plus stay a plain chip.
  function only(list, keys, name){
    const n = norm(name); if (!n) return null;
    const hits = list.filter(r => keys(r).some(k => norm(k) === n));
    return hits.length === 1 ? hits[0] : null;
  }
  const RK = {
    style: { word: 'style', icon: 'style', find: (name) => {
        const m = String(name).match(/^(.*?)\s*\(([^)]+)\)\s*$/);
        const nm = m ? m[1] : name, season = m ? norm(m[2]) : '';
        let list = arr(st().styles).filter(s => !s.deleted && norm(s.name) === norm(nm));
        if (season) list = list.filter(s => norm(s.season) === season);
        return list.length === 1 ? list[0] : null;
      }, open: (r) => goTo('plm', () => call('openDp', r.id)) },
    buyer: { word: 'buyer', icon: 'buyer', find: (name) => only(arr(st().slBuyers), b => [b.name], name),
      open: (r) => call('todayOpenRecord', 'buyer|' + r.id) },
    order: { word: 'order', icon: 'doc', find: (name) => {
        const n = String(name).replace(/^#/, '').trim();
        const byId = arr(st().slOrders).filter(o => norm(o.id) === norm(n));
        if (byId.length === 1) return byId[0];
        return only(arr(st().slOrders).filter(o => o.status !== 'cancelled'), o => [o.account, (o.account || '') + ' order'], name);
      }, open: (r) => goTo('sl', () => { call('agNavGo', 'sl', 'orders'); setTimeout(() => call('slOpenOrderDetail', r.id), 180); }) },
    material: { word: 'material', icon: 'fabric', find: (name) => only(arr(st().materials), m => [m.name, [m.name, m.color].filter(Boolean).join(' ')], name),
      open: (r) => goTo('', () => call('openMatModal', r.id)) },
    run: { word: 'run', icon: 'run', find: (name) => { const n = String(name).replace(/^#/, ''); const h = runsAll().filter(p => norm(p.id) === norm(n)); return h.length === 1 ? h[0] : null; },
      open: (r) => goTo('', () => call('rsOpen', r.id)) },
    pull: { word: 'press pull', icon: 'press', find: (name) => only(arr(st().prPulls), p => [p.id, p.client, p.contact], name),
      open: (r) => call('todayOpenRecord', 'pull|' + r.id) },
    post: { word: 'post', icon: 'post', find: (name) => only(arr(st().mkCalendar), e => [e.title], name),
      open: (r) => goTo('mk', () => call('mkOpenCalEntryModal', r.id)) },
    vendor: { word: 'supplier', icon: 'vendor' },
    page: { word: 'page', icon: 'page' }, file: { word: 'file', icon: 'doc' }, photo: { word: 'photo', icon: 'photo' },
    email: { word: 'email', icon: 'mail' }, brand: { word: 'brand', icon: 'brand' }, web: { word: 'web page', icon: 'web' },
    other: { word: 'source', icon: 'doc' }
  };
  const ICON = {
    style: '<path d="M12 4.6a1.9 1.9 0 0 1 1.35 3.24L12 9.2v1.5"/><path d="M12 10.7 4 16.1a1.35 1.35 0 0 0 .75 2.47h14.5A1.35 1.35 0 0 0 20 16.1L12 10.7Z"/>',
    buyer: '<path d="M4.4 9.2h13.2"/><path d="M14.2 5.8 17.6 9.2l-3.4 3.4"/><path d="M19.6 14.8H6.4"/><path d="M9.8 11.4 6.4 14.8l3.4 3.4"/>',
    doc: '<path d="M6.5 3.8h7.5l3.5 3.5v12.9h-11Z"/><path d="M9 11h6"/><path d="M9 14.5h6"/>',
    fabric: '<path d="M6.5 4h11"/><path d="M6.5 20h11"/><path d="M8 4v16"/><path d="M16 4v16"/><path d="M8 8.5l8 2.5"/><path d="M8 12.5l8 2.5"/>',
    run: '<path d="M4 19.5V10l5 3V10l5 3V6.5h6v13Z"/>',
    press: '<path d="M4.4 10v4h3l6 4V6l-6 4h-3Z"/><path d="M16.8 9.2a4 4 0 0 1 0 5.6"/>',
    post: '<path d="M4.6 5.6h14.8v13.8H4.6Z"/><path d="M4.6 9.6h14.8"/>',
    vendor: '<path d="M4 20V9l5 3V9l5 3V5h6v15Z"/>',
    page: '<path d="M4.5 5.5h15v13h-15Z"/><path d="M4.5 9h15"/>',
    photo: '<path d="M4.5 6h15v12h-15Z"/><circle cx="9.5" cy="10.5" r="1.5"/><path d="M19.5 15.5l-5-4.5-6 7"/>',
    mail: '<path d="M4 6.5h16v11H4Z"/><path d="M4.5 7l7.5 6 7.5-6"/>',
    brand: '<circle cx="12" cy="12" r="7.6"/><path d="M12 4.4a7.6 7.6 0 0 1 0 15.2Z" fill="currentColor" stroke="none"/>',
    web: '<circle cx="12" cy="12" r="7.6"/><path d="M4.4 12h15.2"/><path d="M12 4.4c2.2 2.3 3.2 4.9 3.2 7.6s-1 5.3-3.2 7.6c-2.2-2.3-3.2-4.9-3.2-7.6s1-5.3 3.2-7.6Z"/>'
  };
  const ico = (k) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICON[k] || ICON.doc) + '</svg>';
  function parseRead(items){
    if (items == null) return null;
    const out = [];
    String(items).split('|').forEach(part => {
      const p = part.trim(); if (!p || /^none$/i.test(p)) return;
      const i = p.indexOf(':');
      let kind = i > 0 ? norm(p.slice(0, i)) : '', name = (i > 0 ? p.slice(i + 1) : p).trim();
      if (kind === 'supplier' || kind === 'factory' || kind === 'mill') kind = 'vendor';
      if (kind === 'fabric') kind = 'material';
      if (kind === 'screen') kind = 'page';
      if (!RK[kind]) { name = p; kind = 'other'; }
      if (!name && kind !== 'photo') return;
      if (out.some(o => o.kind === kind && norm(o.name) === norm(name))) return;
      out.push({ kind, name: name.slice(0, 80) });
    });
    return out.slice(0, 6);
  }
  function readRow(items){
    if (!items || !items.length) return '';
    const chips = items.map(it => {
      const K = RK[it.kind]; let rec = null;
      try { rec = K.find ? K.find(it.name) : null; } catch(e){}
      const label = it.kind === 'brand' && /^voice$/i.test(it.name) ? (brandNm() === 'the brand' ? 'Brand voice' : brandNm() + ' voice')
        : it.kind === 'page' ? (it.name ? 'This page: ' + it.name.replace(/^this page:?\s*/i, '') : 'This page')
        : (it.name || K.word);
      return '<span class="vn-rd-s' + (rec ? ' is-open' : '') + '" data-k="' + esc(it.kind) + '" data-n="' + esc(it.name) + '"' + (rec ? ' data-id="' + esc(rec.id) + '"' : '') + '>'
        + '<button type="button" class="vn-rd-o"' + (rec ? ' title="Open"' : ' tabindex="-1"') + '>' + ico(K.icon) + '<span>' + esc(label) + '</span></button>'
        + '<button type="button" class="vn-rd-x" aria-label="Answer again without ' + esc(label) + '" title="Answer again without this">×</button></span>';
    }).join('');
    return '<div class="vn-rd"><div class="vn-rd-h">Read ' + items.length + ' thing' + (items.length === 1 ? '' : 's') + '</div>'
      + '<div class="vn-rd-c">' + chips + '<button type="button" class="vn-rd-add" title="Point Enigma at something else">+ Add</button></div></div>';
  }
  function lastAgentMsg(){ const all = $$('#sk-body > .sk-msg.agent'); return all[all.length - 1] || null; }
  function fillBox(text, send){
    if (send) { try { skSend(text); } catch(e){} return; }
    const f = document.getElementById('sk-field'); if (!f) return;
    f.value = text; f.focus();
    try { f.setSelectionRange(f.value.length, f.value.length); } catch(e){}
    try { skAutoGrow(f); } catch(e){}
  }
  document.addEventListener('click', ev => {
    const row = ev.target.closest && ev.target.closest('.vn-rd'); if (!row) return;
    const chip = ev.target.closest('.vn-rd-s');
    if (ev.target.closest('.vn-rd-add')) { fillBox('Also look at ', false); return; }
    if (!chip) return;
    const K = RK[chip.dataset.k]; if (!K) return;
    const label = (chip.querySelector('.vn-rd-o span') || {}).textContent || chip.dataset.n || K.word;
    if (ev.target.closest('.vn-rd-x')) {
      // Latest answer: ask again at once. An older one: put the ask in the box.
      const msg = chip.closest('.sk-msg');
      const ask = 'Answer that again without using ' + (K.word === 'page' ? 'the page I\'m on' : (K.word + ' "' + (chip.dataset.n || label) + '"')) + '.';
      fillBox(ask, !!msg && msg === lastAgentMsg());
      return;
    }
    if (!chip.dataset.id || !K.find || !K.open) return;
    let rec = null; try { rec = K.find(chip.dataset.n); } catch(e){}
    if (!rec) { toast('That ' + K.word + ' isn’t there any more'); return; }
    if (phone()) { try { skToggle(false); } catch(e){} }
    K.open(rec);
  });

  // The receipt line.
  const OK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.4 4.4L19 7.4"/></svg>';
  const rtext = (h) => { try { return agentReceiptText(h); } catch(e){ return String(h || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(); } };
  function receiptLine(head, body, undoCall){
    const title = rtext(head).replace(/^[✓→]\s*/, '').replace(/[.:]\s*$/, '');
    const rows = rtext(body).split('\n').map(x => x.trim()).filter(Boolean);
    const first = rows[0] || '';
    const rest = rows.slice(1);
    return '<div class="ag-msg from-agent vn-rc"><div class="ag-msg-bubble vn-rc-b" role="status">'
      + '<div class="vn-rc-l"><span class="vn-rc-ok">' + OK_SVG + '</span>'
      + '<span class="vn-rc-t"><b>' + esc(title) + (first ? '.' : '') + '</b>' + (first ? ' ' + esc(first) : '') + '</span>'
      + (undoCall ? '<button type="button" class="vn-rc-u" onclick="' + String(undoCall).replace(/"/g, '&quot;') + '">Undo</button>' : '')
      + '</div>'
      + (rest.length ? '<button type="button" class="vn-rc-m" onclick="this.parentNode.classList.toggle(\'is-all\');this.textContent=this.parentNode.classList.contains(\'is-all\')?\'Show less\':\'Show all ' + (rows.length) + '\'">Show all ' + rows.length + '</button>'
        + '<div class="vn-rc-all">' + rest.map(r => '<div>' + esc(r) + '</div>').join('') + '</div>' : '')
      + '</div></div>';
  }
  function installTrust(){
    hook('skSectionInfo', o => function(){
      const r = o.apply(this, arguments);
      if (!on() || !r || typeof r !== 'object') return r;
      return Object.assign({}, r, { guide: String(r.guide || '') + READ_RULE });
    });
    // The line comes out everywhere (an old reply seen in the classic design
    // too); the row is drawn in the new design only.
    hook('skFormat', o => function(t){
      const p = splitRead(t);
      const html = o.call(this, p.text);
      if (!on() || p.items == null) return html;
      return html + readRow(parseRead(p.items));
    });
    hook('skBarText', o => function(){
      const r = o.apply(this, arguments);
      return typeof r === 'string' ? r.replace(/\s*\[\[[^\]]*(\]\]|…|$)/g, '').trim() : r;
    });
    hook('agentActionCard', o => function(chatBody, headline, lines, undoCall, btnLabel){
      if (!on() || btnLabel || !chatBody) return o.apply(this, arguments);
      try { agentReceipt(headline, lines); } catch(e){}
      const hold = document.createElement('div');
      hold.innerHTML = receiptLine(headline, lines, undoCall);
      if (hold.firstChild) chatBody.appendChild(hold.firstChild);
      chatBody.scrollTop = chatBody.scrollHeight;
    });
    hook('agentReceiptHTML', o => function(rec){
      if (!on() || !rec || !rec.title) return o.apply(this, arguments);
      return receiptLine(rec.title, String(rec.body || '').split('\n').map(esc).join('<br>'), '');
    });
  }

  function boot(){
    installHooks();
    installTrust();
    const dock = document.getElementById('sk-dock');
    if (!dock) { setTimeout(boot, 800); return; }
    composer();
    new MutationObserver(state).observe(dock, { attributes: true, attributeFilter: ['class'] });
    const body = document.getElementById('sk-body');
    if (body) new MutationObserver(decorate).observe(body, { childList: true, subtree: true });
    new MutationObserver(() => { state(); composer(); decorate(); try { if (on() && has('skUpdateContext')) skUpdateContext(); } catch(e){} }).observe(H, { attributes: true, attributeFilter: ['class', 'data-vn-screen'] });
    state(); decorate();
    try { if (has('skUpdateContext')) skUpdateContext(); } catch(e){}
  }
  /* Build 798: Return makes a new line in Enigma's box, as in a message app;
     the send button sends (Cmd or Ctrl + Return also sends on a keyboard).
     Runs before the box's own Return-to-send handler, in the new design only. */
  document.addEventListener('keydown', ev => {
    if (!on() || ev.key !== 'Enter' || ev.isComposing) return;
    const t = ev.target; if (!t) return;
    // The one-line bar opens the panel with the words carried over and a new
    // line started, so a longer message goes on in the box.
    if (t.id === 'sk-bar-field') {
      if (ev.metaKey || ev.ctrlKey || !t.value.trim()) return;
      ev.preventDefault(); ev.stopPropagation();
      const q = t.value; t.value = '';
      try { skToggle(true); } catch(e){}
      setTimeout(() => { const f = document.getElementById('sk-field'); if (!f) return;
        f.value = (f.value ? f.value + '\n' : '') + q + '\n'; f.focus();
        try { f.setSelectionRange(f.value.length, f.value.length); } catch(e){}
        try { skAutoGrow(f); } catch(e){} }, 80);
      return;
    }
    if (t.id !== 'sk-field') return;
    ev.stopPropagation();
    if (ev.metaKey || ev.ctrlKey) { ev.preventDefault(); try { skSend(); } catch(e){} return; }
    setTimeout(() => { try { skAutoGrow(t); } catch(e){} }, 0);
  }, true);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(boot, 300)); else setTimeout(boot, 300);
  window.__vnEnigmaApi = { askFirst, archive, openPast, makeTask, attachFile };
})();
