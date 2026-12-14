/* VENIA OS, next design (Build 790): the Brainstorm tracker.
   On a computer, when the Brainstorm module is on, a panel down the right
   side keeps the work in view while you move between modules: the next step
   of each open goal and the open tasks, each with a circle to mark it done.
   A button in the top bar shows or hides it; the choice is kept on this
   device only (localStorage 'vn-trk'), never in the workspace.

   Reads STATE.dump only. Ticking a circle calls Brainstorm's own handler
   (dumpToggleChild for a step, dumpToggle for a task), so the change saves
   and syncs exactly as it does in Brainstorm; "Undo" ticks it back the same
   way. Opening a goal calls dumpOpen and dumpAgendaGo; "Add" calls dumpOpen
   and dumpComposeOpen. Nothing is written on load. */
(function(){
  'use strict';
  const VN = window.VN;
  if (!VN || VN.__tracker) return;
  VN.__tracker = true;
  const esc = VN.esc, $ = VN.$;
  const H = document.documentElement;
  const fn = (n) => (typeof window[n] === 'function' ? window[n] : null);
  const call = (n, ...a) => { const f = fn(n); if (f) { try { f.apply(window, a); } catch(e){ console.warn('[VN] tracker', n, e); } } };
  const KEY = 'vn-trk';
  const pad = (n) => (n < 10 ? '0' : '') + n;
  const todayStr = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  function daysUntil(s){
    if (!s || !/^\d{4}-\d{2}-\d{2}/.test(String(s))) return null;
    const d = new Date(String(s).slice(0, 10) + 'T00:00:00'); if (isNaN(d.getTime())) return null;
    const now = new Date(); now.setHours(0, 0, 0, 0);
    return Math.round((d - now) / 86400000);
  }
  function dueWords(s){
    const n = daysUntil(s); if (n == null) return '';
    if (n < 0) return n === -1 ? '1 day late' : (-n) + ' days late';
    if (n === 0) return 'Today';
    if (n === 1) return 'Tomorrow';
    if (n < 7) return 'in ' + n + ' days';
    return new Date(String(s).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  const wide = () => window.matchMedia && window.matchMedia('(min-width:1100px)').matches;
  const modOn = () => { try { return typeof window.veniaModOn !== 'function' || !!window.veniaModOn('brainstorm'); } catch(e){ return true; } };
  const allowed = () => H.classList.contains('vn-on') && !window.VENIA_SHARE && !window.VENIA_AGENT && !window.VENIA_SIGN && !window.__BRAINSTORM && modOn();
  const wanted = () => { try { return localStorage.getItem(KEY) !== '0'; } catch(e){ return true; } };
  const setWanted = (v) => { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch(e){} };
  const bsOpen = () => !!document.getElementById('dump-sheet');

  /* ── what to show (read only, Brainstorm's own rules) ─────────────────── */
  const isGroup = (i) => i && Array.isArray(i.children);
  const snoozed = (i) => !!(i.snooze && !i.done && i.snooze > todayStr());
  function data(){
    const all = ((window.STATE && STATE.dump) || []).filter(Boolean);
    const goals = [], tasks = [];
    all.forEach((i, at) => {
      if (i.done || snoozed(i)) return;
      if (isGroup(i)) {
        const kids = i.children.filter(Boolean);
        const top = kids.filter(c => !c.parentId || !kids.some(p => p.id === c.parentId));
        const next = top.find(c => !c.done) || kids.find(c => !c.done);
        if (!next) return;
        goals.push({ g: i, s: next, at, done: kids.filter(c => c.done).length, n: kids.length });
      } else if (String(i.t || '').trim()) tasks.push({ t: i, at });
    });
    const byDue = (a, b, da, db) => {
      const x = daysUntil(da), y = daysUntil(db);
      if (x == null && y == null) return a - b;
      if (x == null) return 1; if (y == null) return -1;
      return x - y || a - b;
    };
    goals.sort((a, b) => byDue(a.at, b.at, a.g.due, b.g.due));
    tasks.sort((a, b) => byDue(a.at, b.at, a.t.due, b.t.due));
    return { goals, tasks };
  }
  function sig(){
    try {
      return JSON.stringify(((window.STATE && STATE.dump) || []).map(i => i && [i.id, i.t, !!i.done, i.due, i.snooze,
        isGroup(i) ? i.children.map(c => c && [c.id, c.t, !!c.done, c.parentId]) : 0]));
    } catch(e){ return ''; }
  }

  /* ── the panel ─────────────────────────────────────────────────────────── */
  let panel = null, btn = null, last = '', undo = null, undoT = null;
  function rowHtml(kind, id, gid, text, sub, due){
    const late = due && /late$/.test(due);
    return '<div class="vn-trk-row">'
      + '<button type="button" class="vn-trk-c" data-act="tick" data-kind="' + kind + '" data-id="' + esc(id) + '" data-gid="' + esc(gid || '') + '" aria-label="Mark done: ' + esc(text) + '"></button>'
      + '<button type="button" class="vn-trk-t" data-act="open" data-gid="' + esc(gid || '') + '">'
      +   '<span class="vn-trk-n">' + esc(text) + '</span>'
      +   (sub || due ? '<small>' + (sub ? esc(sub) : '') + (sub && due ? ' · ' : '') + (due ? '<span class="' + (late ? 'late' : '') + '">' + esc(due) + '</span>' : '') + '</small>' : '')
      + '</button></div>';
  }
  function html(){
    const D = data();
    const G = D.goals.slice(0, 10), T = D.tasks.slice(0, 10);
    let h = '<div class="vn-trk-head"><b>Tracker</b>'
      + '<button type="button" class="vn-trk-x" data-act="hide" aria-label="Hide the tracker">Hide</button></div>';
    h += '<div class="vn-trk-body">';
    if (!G.length && !T.length) {
      h += '<p class="vn-trk-empty">Nothing open. Add a task below and it shows here while you work.</p>';
    }
    if (G.length) {
      h += '<div class="vn-trk-sec">Next steps</div><div class="vn-trk-list">'
        + G.map(x => rowHtml('step', x.s.id, x.g.id, String(x.s.t || 'Untitled step'), String(x.g.t || 'Goal') + ' · ' + x.done + ' of ' + x.n, dueWords(x.g.due))).join('')
        + '</div>';
      if (D.goals.length > G.length) h += '<p class="vn-trk-more">' + (D.goals.length - G.length) + ' more goals in Brainstorm</p>';
    }
    if (T.length) {
      h += '<div class="vn-trk-sec">Tasks</div><div class="vn-trk-list">'
        + T.map(x => rowHtml('task', x.t.id, '', String(x.t.t), '', dueWords(x.t.due))).join('')
        + '</div>';
      if (D.tasks.length > T.length) h += '<p class="vn-trk-more">' + (D.tasks.length - T.length) + ' more tasks in Brainstorm</p>';
    }
    // Build 802: Undo sits under the list, so a tick never pushes the rows down.
    h += '</div>';
    if (undo) h += '<div class="vn-trk-undo"><span>Marked “' + esc(String(undo.text).slice(0, 40)) + '” done</span><button type="button" data-act="undo">Undo</button></div>';
    return h;
  }
  function find(kind, id, gid){
    const all = (window.STATE && STATE.dump) || [];
    if (kind === 'task') return all.find(i => i && i.id === id) || null;
    const g = all.find(i => i && i.id === gid);
    return g && isGroup(g) ? g.children.find(c => c && c.id === id) || null : null;
  }
  function onClick(ev){
    const b = ev.target.closest && ev.target.closest('[data-act]'); if (!b || !panel.contains(b)) return;
    const a = b.dataset.act;
    if (a === 'hide') { setWanted(false); sync(); return; }
    if (a === 'add') { const i = $('.vn-trk-addin', panel); if (i) i.focus(); return; }
    if (a === 'all') { call('dumpOpen'); return; }
    if (a === 'open') { call('dumpOpen'); const g = b.dataset.gid; if (g) setTimeout(() => call('dumpAgendaGo', g), 120); return; }
    if (a === 'tick') {
      const kind = b.dataset.kind, id = b.dataset.id, gid = b.dataset.gid;
      const it = find(kind, id, gid); if (!it || it.done) return;
      if (kind === 'step') call('dumpToggleChild', gid, id); else call('dumpToggle', id);
      undo = { kind, id, gid, text: it.t || '' };
      clearTimeout(undoT); undoT = setTimeout(() => { undo = null; last = ''; paint(); }, 8000);
      // Build 802: the row ticks where it is and stays a moment before the
      // list moves on, instead of jumping the instant it is pressed.
      b.classList.add('on');
      const row = b.closest('.vn-trk-row'); if (row) row.classList.add('vn-trk-done');
      holdUntil = Date.now() + 1200;
      clearTimeout(holdT); holdT = setTimeout(() => { holdUntil = 0; last = ''; paint(); }, 1250);
      return;
    }
    if (a === 'undo' && undo) {
      const u = undo; undo = null; clearTimeout(undoT); holdUntil = 0; clearTimeout(holdT);
      const it = find(u.kind, u.id, u.gid);
      if (it && it.done) { if (u.kind === 'step') call('dumpToggleChild', u.gid, u.id); else call('dumpToggle', u.id); }
      last = ''; paint();
    }
  }
  let holdUntil = 0, holdT = null;
  /* Build 933: add a task right here. Return puts it on the list (a goal
     chosen on the chip takes it as one of its tasks); nothing opens. */
  let trkGid = '';
  function goalName(id){ const g = ((window.STATE && STATE.dump) || []).find(i => i && i.id === id && isGroup(i) && !i.done); return g ? String(g.t || 'Goal').split('\n')[0] : ''; }
  function footHtml(){
    return '<div class="vn-trk-foot">'
      + '<div class="vn-trk-addline"><input type="text" class="vn-trk-addin" autocomplete="off" placeholder="Add a task" aria-label="Add a task">'
      + '<button type="button" class="vn-trk-goal" data-goalpick="1">Goal</button></div>'
      + '<button type="button" class="vn-trk-all" data-act="all">Open Brainstorm</button></div>';
  }
  function chip(){
    const b = $('.vn-trk-goal', panel); if (!b) return;
    const n = trkGid ? goalName(trkGid) : '';
    if (trkGid && !n) trkGid = '';
    b.textContent = n ? (n.length > 18 ? n.slice(0, 17) + '…' : n) : 'Goal';
    b.classList.toggle('on', !!n);
    const i = $('.vn-trk-addin', panel); if (i) i.placeholder = n ? 'Add a task to this goal' : 'Add a task';
  }
  function wireFoot(){
    const inp = $('.vn-trk-addin', panel), gb = $('.vn-trk-goal', panel);
    if (inp) inp.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') { inp.value = ''; inp.blur(); return; }
      if (ev.key !== 'Enter' || ev.isComposing) return;
      ev.preventDefault();
      const t = inp.value.trim(); if (!t) return;
      const r = typeof window.dumpAddTask === 'function' ? window.dumpAddTask({ t, gid: trkGid || undefined }) : null;
      if (!r) return;
      inp.value = '';
      if (window.showToast) { try { showToast(trkGid ? 'Added to “' + goalName(trkGid) + '”' : 'Added', 'success'); } catch(e){} }
      last = ''; paint();
    });
    if (gb) gb.addEventListener('click', ev => {
      ev.stopPropagation();
      const goals = ((window.STATE && STATE.dump) || []).filter(i => i && isGroup(i) && !i.done);
      const items = [{ head: 'Add it to' }, { label: 'No goal' + (trkGid ? '' : ' ✓'), run: () => { trkGid = ''; chip(); } }];
      goals.forEach(g => items.push({ label: String(g.t || 'Goal').split('\n')[0].slice(0, 60) + (g.id === trkGid ? ' ✓' : ''), run: () => { trkGid = g.id; chip(); } }));
      if (VN.menu) VN.menu(gb, items);
    });
    chip();
  }
  function paint(){
    if (!panel || panel.hidden) return;
    if (holdUntil && Date.now() < holdUntil) return;
    const s = sig() + '|' + (undo ? undo.id : '');
    if (s === last) return;
    last = s;
    const sc = $('.vn-trk-body', panel), top = sc ? sc.scrollTop : 0;
    // Build 933: only the list redraws; the add line below it stays as you typed it.
    let main = $('.vn-trk-main', panel);
    if (!main) { panel.innerHTML = '<div class="vn-trk-main"></div>' + footHtml(); main = $('.vn-trk-main', panel); wireFoot(); }
    main.innerHTML = html();
    const sc2 = $('.vn-trk-body', panel); if (sc2) sc2.scrollTop = top;
  }

  /* ── the top bar button ────────────────────────────────────────────────── */
  const ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="3.5" y="4" width="17" height="16" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M14.5 4v16" stroke="currentColor" stroke-width="1.8"/><path d="M16.8 8.5h1.6M16.8 12h1.6M16.8 15.5h1.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  function ensureBtn(){
    const right = document.querySelector('.cp-global-bar .cp-gb-right'); if (!right) return null;
    if (btn && btn.isConnected) return btn;
    btn = document.createElement('button'); btn.type = 'button'; btn.className = 'cp-gb-icon vn-trk-btn';
    btn.setAttribute('aria-label', 'Show or hide the tracker'); btn.title = 'Tracker';
    btn.innerHTML = ICON;
    btn.addEventListener('click', ev => { ev.stopPropagation(); setWanted(!(panel && !panel.hidden)); sync(); });
    const status = right.querySelector('.cp-gb-status');
    if (status && status.nextSibling) right.insertBefore(btn, status.nextSibling); else right.insertBefore(btn, right.firstChild);
    return btn;
  }
  let tick = null;
  function sync(){
    const ok = allowed();
    const b = ok ? ensureBtn() : (btn && btn.isConnected ? btn : null);
    if (b) b.hidden = !ok;
    const show = ok && wide() && wanted() && !bsOpen();
    if (!panel && show) {
      panel = document.createElement('aside'); panel.className = 'vn-trk'; panel.setAttribute('aria-label', 'Tracker');
      panel.addEventListener('click', onClick);
      document.body.appendChild(panel);
    }
    if (panel) { panel.hidden = !show; if (show) paint(); }
    H.classList.toggle('vn-trk-open', show);
    if (b) b.setAttribute('aria-pressed', show ? 'true' : 'false');
    if (show && !tick) tick = setInterval(paint, 1500);
    if (!show && tick) { clearInterval(tick); tick = null; }
  }
  window.addEventListener('resize', () => sync());
  // Brainstorm opening or closing, and the new design turning on, change what shows.
  function boot(){
    new MutationObserver(() => sync()).observe(document.body, { childList: true });
    new MutationObserver(() => sync()).observe(H, { attributes: true, attributeFilter: ['class'] });
    sync();
    setTimeout(sync, 1500);
  }
  if (document.body) boot(); else document.addEventListener('DOMContentLoaded', boot);
})();
