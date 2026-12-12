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
    br:   ['Where is VENIA positioned?', 'Review the brand kit', 'Direction for next season?'],
    set:  ['What isn’t connected yet?', 'Who has access?', 'How do I connect the bank?'],
    gd:   ['Which products are low on stock?', 'What should I reorder?', 'Summarize sales by product']
  };
  const ideasFor = () => IDEAS[H.dataset.vnScreen] || IDEAS.cp;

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
    const ans = (($('.sk-msg-body', msg) || {}).innerText || '').trim();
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

  function boot(){
    installHooks();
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
