/* VENIA OS, next design (Build 782): Brainstorm, refined.
   Brainstorm is the classic #dump-sheet (dumpOpen); spaces.css gives it the
   frame's title, segmented control and column. This file adds, only under
   html.vn-on and only to that sheet:
   - one "Next step" at the top of Goals (the look of Sales 776 / Money 780):
     the most urgent goal's next step or a dated task, how late it is and how
     far along the goal is, with "Open goal" (dumpAgendaGo) or "Mark done"
     (dumpToggle) and "Next (2 of N)" to step through the rest;
   - one line of figures: late, due this week, steps done;
   - "+ Add idea" in the title row on every view but Goals (where the capture
     box already is), so capturing an idea is one tap from anywhere here
     (dumpComposeOpen), and a "…" menu that holds every other tool (new goal,
     plan my day or week, priorities, goals as a board, done, later, settings);
   - an empty workspace: what Brainstorm is for, in three steps;
   - plain words on the classic rows ("139d overdue" reads "139 days late",
     "1/8" reads "1 of 8"), a visible progress track on each goal, and the
     Plan view's Today / Week / Priorities as a rounded segmented control.

   Reads only. Nothing here writes STATE, calls save() or keeps storage. Each
   button calls the classic Brainstorm's own handler, and only on a tap. The
   sheet redraws itself with innerHTML; one observer on the sheet's own
   children (not its subtree) repaints after each redraw, and every paint
   checks before it changes anything, so it never loops. */
(function(){
  'use strict';
  const VN = window.VN;
  if (!VN || VN.__brainstorm) return;
  VN.__brainstorm = true;
  const esc = VN.esc, $ = VN.$, $$ = VN.$$;
  const H = document.documentElement;
  const fn = (n) => (typeof window[n] === 'function' ? window[n] : null);
  const call = (n, ...a) => { const f = fn(n); if (f) { try { f.apply(window, a); } catch(e){ console.warn('[VN] brainstorm', n, e); } } };

  /* ── what Brainstorm holds (read only, the classic rules) ─────────────── */
  const pad = (n) => (n < 10 ? '0' : '') + n;
  const todayStr = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  function daysUntil(s){
    if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(String(s))) return null;
    const d = new Date(s + 'T00:00:00'); if (isNaN(d.getTime())) return null;
    const now = new Date(); now.setHours(0, 0, 0, 0);
    return Math.round((d - now) / 86400000);
  }
  function dueWords(s){
    const du = daysUntil(s); if (du == null) return '';
    if (du === 0) return 'due today';
    if (du === 1) return 'due tomorrow';
    if (du === -1) return '1 day late';
    if (du < 0) return Math.abs(du) + ' days late';
    if (du <= 7) return 'due in ' + du + ' days';
    return 'due ' + new Date(s + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  const isGroup = (i) => i && Array.isArray(i.children);
  function data(){
    const all = (window.STATE && Array.isArray(STATE.dump)) ? STATE.dump.filter(Boolean).filter(inScope) : [];
    const td = todayStr();
    const snoozed = (i) => !!(i.snooze && !i.done && i.snooze > td);
    const open = all.filter(i => !i.done && !snoozed(i));
    const goals = open.filter(isGroup), tasks = open.filter(i => !isGroup(i));
    let fromToday = 0;
    try { fromToday = (STATE.todayTasks || []).filter(t => t && !t.done && !t.deleted && String(t.text || '').trim()).length; } catch(e){}
    let sd = 0, st = 0;
    goals.forEach(g => { st += g.children.length; sd += g.children.filter(c => c && c.done).length; });
    const dated = open.filter(i => daysUntil(i.due) != null);
    return {
      all, open, goals, tasks, fromToday,
      later: all.filter(snoozed).length, done: all.filter(i => i.done).length,
      late: dated.filter(i => daysUntil(i.due) < 0).length,
      week: dated.filter(i => { const d = daysUntil(i.due); return d >= 0 && d <= 7; }).length,
      stepsDone: sd, steps: st
    };
  }
  /* The order of "what's next": dated goals and tasks, soonest first (late
     ones first of all), then goals with no date. */
  function nextList(D){
    const out = [];
    const add = (i) => {
      const du = daysUntil(i.due);
      if (isGroup(i)) {
        const kids = i.children.filter(Boolean), dn = kids.filter(c => c.done).length;
        const nx = kids.find(c => !c.done);
        const bits = [i.t || 'A goal', du != null ? dueWords(i.due) : 'no date', kids.length ? dn + ' of ' + kids.length + (kids.length === 1 ? ' step done' : ' steps done') : 'no steps yet'];
        out.push({ id: i.id, goal: true, du, late: du != null && du < 0,
          text: nx ? nx.t : 'Add the first step', sub: bits.join(' · '), label: 'Open goal', pct: kids.length ? dn / kids.length : 0 });
      } else {
        out.push({ id: i.id, goal: false, du, late: du != null && du < 0,
          text: i.t || 'A task', sub: 'Task · ' + dueWords(i.due), label: 'Mark done' });
      }
    };
    D.open.filter(i => daysUntil(i.due) != null).sort((a, b) => daysUntil(a.due) - daysUntil(b.due)).forEach(add);
    D.goals.filter(g => daysUntil(g.due) == null).forEach(add);
    return out;
  }

  /* ── where the sheet is ───────────────────────────────────────────────── */
  const on = () => H.classList.contains('vn-on');
  const sheet = () => document.getElementById('dump-sheet');
  function tab(){
    const s = sheet(); if (!s) return '';
    if ($('#dump-input', s) && !$('#dump-scroll', s)) return 'write';
    const a = $('.dump-tab.active', s), oc = a ? (a.getAttribute('onclick') || '') : '';
    return /'plan'/.test(oc) ? 'plan' : /'map'/.test(oc) ? 'map' : 'goals';
  }
  let stepI = 0, stepId = null;   // which item the Next step panel shows (view state only)

  /* ── the "Next step" panel and the figures ────────────────────────────── */
  function topHtml(D){
    const list = nextList(D);
    // Keep showing the same item across redraws; if it is gone (done, deleted)
    // start again from the most urgent.
    const at = stepId ? list.findIndex(x => x.id === stepId) : -1;
    stepI = at >= 0 ? at : 0;
    stepId = list[stepI] ? list[stepI].id : null;
    let h = '';
    if (list.length) {
      const s = list[stepI];
      h += '<div class="vn-bs-next' + (s.late ? ' late' : '') + '"><div class="vn-bs-next-t">'
        + '<span>' + (stepI === 0 ? 'Next step' : 'Also (' + (stepI + 1) + ' of ' + list.length + ')') + '</span>'
        + '<b>' + esc(s.text) + '</b><small>' + esc(s.sub) + '</small>'
        + (s.goal ? '<i class="vn-bs-bar" aria-hidden="true"><i style="width:' + Math.round(s.pct * 100) + '%"></i></i>' : '')
        + '</div><div class="vn-bs-next-a">'
        + '<button type="button" class="vn-bs-next-b" data-act="step">' + esc(s.label) + '</button>'
        + (list.length > 1 ? '<button type="button" class="vn-bs-next-n" data-act="stepnext">' + (stepI + 1 < list.length ? 'Next (' + (stepI + 2) + ' of ' + list.length + ')' : 'Back to the first') + '</button>' : '')
        + '</div></div>';
    } else if (D.tasks.length || D.fromToday) {
      h += '<div class="vn-bs-next"><div class="vn-bs-next-t"><span>Where it stands</span><b>Nothing has a date yet</b>'
        + '<small>Add “by Friday” to the end of an idea to give it a date, or group a few tasks into a goal.</small></div></div>';
    }
    // Build 825 (design rules): the late / due this week / steps done figures
    // are gone; each goal row already says how late it is.
    return h;
  }
  const TEAM_EMPTY = '<div class="vn-bs-next"><div class="vn-bs-next-t"><span>Team</span><b>Nothing is shared with the team yet</b>'
    + '<small>Open a goal or a task and choose Share with the team in its … menu. Everything else stays yours.</small></div></div>';
  const START = '<div class="vn-bs-start"><b>Start with what’s on your mind</b>'
    + '<p>Brainstorm keeps your ideas, the goals you set for the season and the tasks that get you there.</p>'
    + '<ol class="vn-bs-first">'
    + '<li><b>Jot down an idea</b><span>One line is a task. A heading with a few lines that start with a dash becomes a goal with steps.</span></li>'
    + '<li><b>Set a goal</b><span>Give it a date and tick off its steps as you go. Its next step shows on Today.</span></li>'
    + '<li><b>Plan your day</b><span>Enigma turns your goals and tasks into a plan for today or the week.</span></li>'
    + '</ol><div class="vn-bs-start-b">'
    + '<button type="button" class="vn-pri" data-act="add">Add an idea</button>'
    + '</div></div>';

  function onTopClick(ev){
    const b = ev.target.closest('button[data-act]'); if (!b) return;
    const a = b.dataset.act;
    if (a === 'stepnext') { const l = nextList(data()); const n = l.length ? (stepI + 1) % l.length : 0; stepId = l[n] ? l[n].id : null; paint(); return; }
    if (a === 'add') { call('dumpComposeOpen'); return; }
    if (a === 'goal') { call('dumpNewGoal'); return; }
    if (a === 'step') {
      const s = nextList(data())[stepI]; if (!s) return;
      if (s.goal) goalSheet(s.id); else call('dumpToggle', s.id);
    }
  }

  /* ── the title row: "+ Add idea" and "…" ──────────────────────────────── */
  function menuItems(){
    const D = data(), items = [];
    const plan = (v) => () => { call('dumpPlanView', v); call('dumpTab', 'plan'); };
    items.push({ head: 'Add' });
    items.push({ label: 'An idea or a task', run: () => call('dumpComposeOpen') });
    items.push({ label: 'A goal with steps', run: () => { call('dumpTab', 'inbox'); call('dumpNewGoal'); } });
    items.push({ head: 'Plan' });
    items.push({ label: 'Plan my day', run: plan('today') });
    items.push({ label: 'Plan my week', run: plan('week') });
    items.push({ label: 'Priorities from Enigma', run: plan('priorities') });
    items.push({ head: 'See' });
    if (fn('dumpBoardsHere') && window.dumpBoardsHere()) items.push({ label: 'Goals as a board', run: () => call('dumpMapsInBoards') });
    else items.push({ label: 'Canvas', run: () => call('dumpTab', 'map') });
    if (D.later) items.push({ label: 'Later (' + D.later + ')', run: () => { call('dumpTab', 'inbox'); call('dumpLaterToggle'); } });
    if (D.done) items.push({ label: 'Done (' + D.done + ')', run: () => { call('dumpTab', 'inbox'); call('dumpDoneToggle'); } });
    if (D.goals.length > 1) items.push({ label: reorderOn() ? 'Done reordering' : 'Reorder goals', run: () => { const sh = sheet(); if (sh) sh.classList.toggle('vn-bs-reorder'); } });
    items.push('-');
    items.push({ label: 'Brainstorm settings', run: () => call('dumpSettingsOpen') });
    items.push({ label: 'Draft with Enigma', run: () => VN.askEnigma('') });
    items.push({ label: 'Back to the classic design', run: VN.classic });
    return items;
  }
  function paintHead(s){
    const head = $('#dump-lt-head', s); if (!head) return;
    const gear = $('button[onclick^="dumpSettingsOpen"]', head);
    const box = gear ? gear.parentElement : null; if (!box) return;
    if (!gear.classList.contains('vn-bs-off')) gear.classList.add('vn-bs-off');
    if (!$(':scope > .vn-bs-add', box)) {
      const add = document.createElement('button'); add.type = 'button'; add.className = 'vn-pri vn-bs-add';
      add.innerHTML = '<span aria-hidden="true">+</span> Add<span class="vn-bs-add-w"> idea</span>';
      add.setAttribute('aria-label', 'Add an idea');
      add.addEventListener('click', ev => { ev.stopPropagation(); call('dumpComposeOpen'); });
      box.insertBefore(add, box.firstChild);
    }
    if (!$(':scope > .vn-dots', box)) {
      const d = document.createElement('button'); d.type = 'button'; d.className = 'vn-dots vn-bs-dots';
      d.setAttribute('aria-label', 'More'); d.setAttribute('aria-haspopup', 'menu'); d.textContent = '…';
      d.addEventListener('click', ev => { ev.stopPropagation(); if ($('.vn-menu')) { $$('.vn-menu').forEach(m => m.remove()); return; } VN.menu(d, menuItems()); });
      gear.insertAdjacentElement('afterend', d);
    }
  }

  /* ── plain words on the classic rows (leaf text only, only when it differs) ── */
  const WORDS = [
    ['＋ step', 'Add step'], ['✦ Update', 'Update with Enigma'], ['⇱ Nest', 'Move into a goal'],
    ['📷 Photo', 'Add photo'], ['📷 Remove photo', 'Remove photo'], ['⧉ Duplicate', 'Duplicate'],
    ['▦ In Boards →', 'Open in Boards'], ['◍ Mind map →', 'Mind map'], ['＋ New goal', '+ New goal'],
    ['✦ Goal', 'Make it a goal'], ['↦ Tomorrow', 'Later: tomorrow'], ['↦ Next week', 'Later: next week'], ['✕ Delete', 'Delete'],
    ['↺ Now', 'Bring back'], ['▦ Maps in Boards', 'Goals as a board'], ['▦ Canvas', 'Canvas'], ['◔ Plan my day', 'Plan my day'],
    ['Also on Today', 'Also shown on Today'], ['No steps yet — expand to add', 'No steps yet. Open it to add one.'],
    ['Nothing loose — capture above.', 'No loose tasks. Add one above.'],
    ['✦ Re-organize with Enigma', 'Sort again with Enigma'], ['✦ Organize with Enigma', 'Sort with Enigma'],
    ['Capture a note — Enigma turns it into a plan', 'Jot down ideas, set goals and plan your week'],
    ['＋ What\'s on your mind?', '+ Add an idea, a task or a goal'], ['＋ Add', 'Add']
  ];
  function word(t, el){
    const w = WORDS.find(x => x[0] === t); if (w) return w[1];
    if (el.tagName !== 'SPAN') return null;   // figures and dates are the classic's small spans, never someone's own words
    let m = /^(?:📅\s*)?(\d+)d overdue$/.exec(t); if (m) return m[1] === '1' ? '1 day late' : m[1] + ' days late';
    m = /^(?:📅\s*)?in (\d+)d$/.exec(t); if (m) return 'in ' + m[1] + (m[1] === '1' ? ' day' : ' days');
    m = /^📅\s*(.+)$/.exec(t); if (m) return m[1];
    m = /^(\d+)\/(\d+)$/.exec(t); if (m) return m[1] + ' of ' + m[2];
    m = /^✓ Done · (\d+)$/.exec(t); if (m) return 'Done (' + m[1] + ')';
    m = /^↦ Later · (\d+)$/.exec(t); if (m) return 'Later (' + m[1] + ')';
    if (t === '→') return 'Next:';
    return null;
  }
  function paintWords(s){
    $$('#dump-lt-head .cpl-sub, #dump-scroll span, #dump-scroll div, #dump-scroll button, .dump-cap, div[onclick^="dumpComposeOpen"], button.btn-gold', s).forEach(el => {
      if (el.children.length || /StartEdit/.test(el.getAttribute('onclick') || '')) return;
      const t = (el.textContent || '').replace(/\s+/g, ' ').trim(); if (!t) return;
      const w = word(t, el);
      if (w != null && t !== w) el.textContent = w + (t === '→' ? ' ' : '');
    });
    // The writing space: plain words in its hint (attribute only).
    const inp = $('#dump-input', s);
    if (inp && !$('#dump-scroll', s)) {
      const ph = 'Write an idea, a task or a plan.\n\nOne line becomes a task. A heading with lines that start with a dash becomes a goal with steps.\nAdd saves it as written. Adjust lets Enigma update what you already have.';
      if (inp.getAttribute('placeholder') !== ph) inp.setAttribute('placeholder', ph);
    }
    // Plan: Today · Week · Priorities is one segmented control.
    const pv = $$('#dump-scroll button[onclick^="dumpPlanView("]', s);
    if (pv.length >= 3) {
      const p = pv[0].parentElement;
      if (p && pv.every(b => b.parentElement === p) && !p.classList.contains('vn-bs-seg')) p.classList.add('vn-bs-seg');
      pv.forEach(b => { const onNow = /font-weight:\s*700/.test(b.getAttribute('style') || ''); if (b.classList.contains('on') !== onNow) b.classList.toggle('on', onNow); });
    }
  }

  /* A task's date (set by "by Friday" at the end of what you typed) is kept
     but the classic task row never shows it: show it at the row's right. */
  function paintTaskDates(s){
    const byId = {};
    ((window.STATE && STATE.dump) || []).forEach(i => { if (i && i.id && !isGroup(i)) byId[i.id] = i; });
    $$('#dump-scroll .dump-row[data-id] > .dump-swipe[data-sw="task"] > .dump-swipe-fg', s).forEach(fg => {
      const sw = fg.parentElement, it = byId[sw.getAttribute('data-id')];
      const w = it && !it.done ? dueWords(it.due) : '';
      let chip = $(':scope > .vn-bs-due', fg);
      if (!w) { if (chip) chip.remove(); return; }
      if (!chip) {
        chip = document.createElement('span'); chip.className = 'vn-bs-due';
        const txt = $(':scope > div[onclick^="dumpStartEdit"]', fg);
        if (txt) txt.insertAdjacentElement('afterend', chip); else fg.appendChild(chip);
      }
      const late = daysUntil(it.due) < 0;
      if (chip.textContent !== w) chip.textContent = w;
      if (chip.classList.contains('late') !== late) chip.classList.toggle('late', late);
    });
  }

  /* ── Build 789: every goal and step can be finished, changed or deleted
     where you see it. The classic rows hide these behind a faint bin, a
     swipe or small symbols (a bolt for Enigma, an arrow for nesting). Here:
     the goal's own row of words gains "Mark goal done" and a plain "Delete
     goal" that asks first (it holds every step); each step gets "…" with
     Edit, Have Enigma do it, Nest under another step and Delete step.
     Each runs the classic handler (dumpToggle, dumpDelete, dumpChildStartEdit,
     dumpDelegate, dumpChildNestPick, dumpDeleteChild), only on a tap. */
  const goalOf = (id) => ((window.STATE && STATE.dump) || []).find(i => i && i.id === id) || null;

  /* ── Build 842: yours and the team's ──────────────────────────────────────
     Mine shows what is yours plus what the team shared that you shared or
     that is for you; Team shows everything shared with the team. The choice
     is per device. Who a team goal, step or task is for is picked from the
     people who have Brainstorm. Each change is the classic handler
     (dumpSetTeam, dumpAssign), run only on a tap. */
  let scope = 'mine';
  try { scope = localStorage.getItem('venia-bs-scope') === 'team' ? 'team' : 'mine'; } catch(e){}
  const me = () => (fn('dumpMe') ? String(window.dumpMe() || '') : '');
  const forMe = (i) => { const m = me(); return !!m && (i.to === m || (i.children || []).some(c => c && c.to === m)); };
  function inScope(i){
    if (!i) return false;
    if (scope === 'team') return !!i.team;
    return !i.team || i.by === me() || forMe(i);
  }
  let people = null, peopleAsk = null;
  function loadPeople(){
    if (people || peopleAsk) return peopleAsk;
    const cl = window.__sbClient; if (!cl) return null;
    // Build 848: Brainstorm's own list (it borrowed Boards' until Boards became its own module).
    peopleAsk = Promise.resolve(cl.rpc('venia_brainstorm_people')).then(r => (r && r.error) ? cl.rpc('venia_boards_people') : r).then(r => {
      people = ((r && r.data) || []).map(x => String((x && x.email) || x || '').toLowerCase()).filter(Boolean);
      people = Array.from(new Set(people)).sort();
      try { paint(); } catch(e){}
      return people;
    }).catch(() => { peopleAsk = null; return null; });
    return peopleAsk;
  }
  function nameOf(email){
    const e = String(email || '').toLowerCase(); if (!e) return '';
    if (e === me()) return 'you';
    const w = e.split('@')[0].split(/[._-]+/)[0] || e;
    return w.charAt(0).toUpperCase() + w.slice(1);
  }
  const teamOn = () => ((people && people.length > 1) || ((window.STATE && STATE.dump) || []).some(i => i && i.team));
  function assignSheet(id, cid){
    const g = goalOf(id); if (!g) return;
    const t = cid ? (g.children || []).find(c => c && c.id === cid) : g; if (!t) return;
    const list = (people || []).slice();
    if (me() && list.indexOf(me()) < 0) list.unshift(me());
    const rows = list.map(e => '<button type="button" class="vn-row vn-bs-who' + (t.to === e ? ' on' : '') + '" data-to="' + esc(e) + '"><span>' + esc(e === me() ? 'You' : nameOf(e)) + '</span><small>' + esc(e) + '</small></button>').join('')
      + '<button type="button" class="vn-row vn-bs-who' + (!t.to ? ' on' : '') + '" data-to=""><span>Nobody yet</span></button>';
    const body = VN.sheet(cid ? 'Who is this step for?' : 'Who is this for?',
      '<p class="vn-bs-p">“' + esc(String(t.t || '').slice(0, 80)) + '”</p><div class="vn-list">' + rows + '</div>'
      + (people ? '' : '<p class="vn-bs-p">Loading the team…</p>'));
    body.addEventListener('click', ev => {
      const b = ev.target.closest('[data-to]'); if (!b) return;
      try { VN.closeSheet(); } catch(e){}
      call('dumpAssign', id, cid || '', b.getAttribute('data-to'));
    });
    if (!people) { const p = loadPeople(); if (p) p.then(() => { if (body.isConnected) { try { VN.closeSheet(); } catch(e){} assignSheet(id, cid); } }); }
  }
  /* Build 848: a goal links to a board instead of being copied onto one.
     The link is { id, title } on the goal (dumpSetBoard); the board shows
     which goal it's for. Only boards you can see are offered. */
  const boardsOn = () => { try { return typeof window.veniaBoardsOn !== 'function' || !!window.veniaBoardsOn(); } catch(e){ return true; } };
  function linkSheet(id){
    const g = goalOf(id); if (!g) return;
    const body = VN.sheet('Link a board', '<p class="vn-bs-p">“' + esc(String(g.t || '').slice(0, 80)) + '”</p>'
      + '<input type="search" class="vn-bs-bq" placeholder="Search boards" aria-label="Search boards">'
      + '<div class="vn-list vn-bs-blist"><p class="vn-bs-p">Loading your boards…</p></div>');
    const list = body.querySelector('.vn-bs-blist'), q = body.querySelector('.vn-bs-bq');
    let boards = [];
    const draw = () => {
      const t = String(q.value || '').trim().toLowerCase();
      const hit = boards.filter(b => !t || String(b.title || '').toLowerCase().indexOf(t) >= 0).slice(0, 60);
      list.innerHTML = hit.length ? hit.map(b => '<button type="button" class="vn-row vn-bs-who' + (g.board && g.board.id === b.id ? ' on' : '') + '" data-bid="' + esc(b.id) + '" data-bt="' + esc(b.title || 'Board') + '"><span>' + esc(b.title || 'Board') + '</span></button>').join('')
        : '<p class="vn-bs-p">' + (boards.length ? 'No board matches that.' : 'No boards yet. Make one in Boards, then link it here.') + '</p>';
    };
    q.addEventListener('input', draw);
    list.addEventListener('click', ev => {
      const b = ev.target.closest('[data-bid]'); if (!b) return;
      try { VN.closeSheet(); } catch(e){}
      call('dumpSetBoard', id, { id: b.getAttribute('data-bid'), title: b.getAttribute('data-bt') });
    });
    const sb = window.__sbClient;
    if (!sb) { list.innerHTML = '<p class="vn-bs-p">Sign in to see your boards.</p>'; return; }
    sb.from('venia_boards').select('id,title,updated_at').eq('workspace_id', window.VENIA_TENANT || 'main').is('trashed_at', null).order('updated_at', { ascending: false }).limit(300)
      .then(r => { if (r.error) throw r.error; boards = r.data || []; if (body.isConnected) draw(); })
      .catch(() => { if (body.isConnected) list.innerHTML = '<p class="vn-bs-p">Couldn’t load your boards. Try again in a moment.</p>'; });
  }
  function boardItems(id){
    const g = goalOf(id); if (!g || !boardsOn()) return [];
    const close = () => { try { VN.closeSheet(); } catch(e){} };
    if (!g.board) return [{ label: 'Link a board', run: () => { close(); linkSheet(id); } }];
    return [
      { label: 'Open ' + String(g.board.title || 'the board').slice(0, 40), run: () => { close(); try { call('dumpClose'); } catch(e){} call('veniaOpenBoards', g.board.id); } },
      { label: 'Link another board', run: () => { close(); linkSheet(id); } },
      { label: 'Unlink the board', run: () => { close(); call('dumpSetBoard', id, null); } }
    ];
  }
  function shareItems(id){
    const g = goalOf(id); if (!g) return [];
    const close = () => { try { VN.closeSheet(); } catch(e){} };
    const out = [];
    if (!g.team) out.push({ label: 'Share with the team', run: () => { close(); call('dumpSetTeam', id, true); } });
    else {
      out.push({ label: g.to ? 'For ' + nameOf(g.to) + ': change' : 'Who is it for?', run: () => { close(); assignSheet(id, ''); } });
      if (fn('dumpCanUnshare') && window.dumpCanUnshare(id)) out.push({ label: 'Make private', run: () => { close(); call('dumpSetTeam', id, false); } });
    }
    return out;
  }
  function paintScope(s, sc){
    const show = teamOn();
    let bar = $(':scope > .vn-bs-scope', sc);
    if (!show) { if (bar) bar.remove(); if (scope !== 'mine') scope = 'mine'; }
    else {
      if (!bar) {
        bar = document.createElement('div'); bar.className = 'vn-bs-seg vn-bs-scope'; bar.setAttribute('role', 'tablist');
        bar.innerHTML = '<button type="button" data-scope="mine" role="tab">Mine</button><button type="button" data-scope="team" role="tab">Team</button>';
        bar.addEventListener('click', ev => {
          const b = ev.target.closest('[data-scope]'); if (!b) return;
          scope = b.getAttribute('data-scope') === 'team' ? 'team' : 'mine';
          try { localStorage.setItem('venia-bs-scope', scope); } catch(e){}
          lastTop = ''; paint();
        });
        sc.insertBefore(bar, sc.firstChild);
      }
      $$('[data-scope]', bar).forEach(b => { const o = b.getAttribute('data-scope') === scope; if (b.classList.contains('on') !== o) { b.classList.toggle('on', o); b.setAttribute('aria-selected', String(o)); } });
    }
    $$('.dump-row[data-id]', sc).forEach(r => {
      const i = goalOf(r.getAttribute('data-id'));
      const out = !!(i && !inScope(i));
      if (r.classList.contains('vn-bs-out') !== out) r.classList.toggle('vn-bs-out', out);
      if (!i) return;
      const words = !i.team ? '' : scope === 'team' ? (i.to ? 'For ' + nameOf(i.to) : '') : (i.to ? 'Team · for ' + nameOf(i.to) : 'Team');
      let chip = $('.vn-bs-chip', r);
      if (!words) { if (chip) chip.remove(); return; }
      if (!chip) {
        const host = $('div[onclick^="dumpGroupCollapse("]', r) || $('.dump-swipe-fg > div[onclick^="dumpStartEdit("]', r);
        if (!host) return;
        chip = document.createElement('span'); chip.className = 'vn-bs-chip'; host.appendChild(chip);
      }
      if (chip.textContent !== words) chip.textContent = words;
    });
  }
  function paintGoalTools(s){
    $$('#dump-scroll button[title="Delete goal"]', s).forEach(b => {
      const id = (/dumpDelete\('([^']+)'\)/.exec(b.getAttribute('onclick') || '') || [])[1];
      if (!id) return;
      if (b.textContent !== 'Delete goal') b.textContent = 'Delete goal';
      if (!b.classList.contains('vn-bs-del')) b.classList.add('vn-bs-del');
      const g = goalOf(id), row = b.parentElement;
      let done = row && $(':scope > .vn-bs-gdone', row);
      if (g && !g.done && row) {
        if (!done) {
          done = document.createElement('button'); done.type = 'button'; done.className = 'vn-bs-gdone';
          done.textContent = 'Mark goal done'; done.dataset.gid = id;
          const sp = Array.from(row.children).find(x => x.tagName === 'SPAN' && /flex:\s*1/.test(x.getAttribute('style') || ''));
          row.insertBefore(done, sp || b);
        }
      } else if (done) done.remove();
      // Delete sits with the other words, not alone at the far edge.
      const sp = row && Array.from(row.children).find(x => x.tagName === 'SPAN' && /flex:\s*1/.test(x.getAttribute('style') || ''));
      if (sp && b.previousElementSibling === sp) row.insertBefore(b, sp);
    });
    $$('#dump-scroll .dump-swipe[data-sw="step"] > .dump-swipe-fg', s).forEach(fg => {
      if ($(':scope > .vn-bs-sdots', fg)) return;
      const d = document.createElement('button'); d.type = 'button'; d.className = 'vn-bs-sdots';
      d.setAttribute('aria-label', 'Step options'); d.setAttribute('aria-haspopup', 'menu'); d.textContent = '…';
      fg.appendChild(d);
    });
  }
  function stepMenu(btn){
    const sw = btn.closest('.dump-swipe'); if (!sw) return;
    const gid = sw.getAttribute('data-gid'), id = sw.getAttribute('data-id');
    const g = goalOf(gid), st = g && (g.children || []).find(c => c && c.id === id);
    const items = [{ label: 'Edit step', run: () => call('dumpChildStartEdit', gid, id) }];
    if (st && !st.done && !st.work) items.push({ label: 'Have Enigma do it', run: () => call('dumpDelegate', 'step', id, gid) });
    if (g && (g.children || []).length > 1) items.push({ label: 'Nest under another step', run: () => call('dumpChildNestPick', gid, id) });
    if (g && g.team && st) items.push({ label: st.to ? 'For ' + nameOf(st.to) + ': change' : 'Who is this step for?', run: () => assignSheet(gid, id) });
    items.push('-');
    items.push({ label: 'Delete step', danger: true, run: () => call('dumpDeleteChild', gid, id) });
    VN.menu(btn, items);
  }
  function askDeleteGoal(id){
    const g = goalOf(id); if (!g) return;
    const n = (g.children || []).length;
    const body = '<p class="vn-bs-p">“' + esc(String(g.t || 'This goal').slice(0, 80)) + '”' + (n ? ' and its ' + n + ' step' + (n === 1 ? '' : 's') : '')
      + ' leave Brainstorm. You can undo it right after, from the note that appears.</p>';
    VN.sheet('Delete goal', body, { action: { label: 'Delete goal', run: () => { VN.closeSheet(); call('dumpDelete', id); } } });
  }
  document.addEventListener('click', ev => {
    if (!on()) return;
    const t = ev.target; if (!t || !t.closest || !t.closest('#dump-sheet')) return;
    const del = t.closest('button[title="Delete goal"]');
    if (del) {
      const id = (/dumpDelete\('([^']+)'\)/.exec(del.getAttribute('onclick') || '') || [])[1];
      if (!id) return;
      ev.preventDefault(); ev.stopImmediatePropagation(); ev.stopPropagation();
      askDeleteGoal(id); return;
    }
    const gd = t.closest('.vn-bs-gdone');
    if (gd) { ev.preventDefault(); ev.stopPropagation(); call('dumpToggle', gd.dataset.gid); return; }
    const sd = t.closest('.vn-bs-sdots');
    if (sd) { ev.preventDefault(); ev.stopPropagation(); if ($('.vn-menu')) { $$('.vn-menu').forEach(m => m.remove()); return; } stepMenu(sd); }
  }, true);
  // A press on a step's "…" is not the start of a hold or a swipe.
  document.addEventListener('pointerdown', ev => {
    if (!on()) return;
    const t = ev.target; if (t && t.closest && t.closest('#dump-sheet .vn-bs-sdots, #dump-sheet .vn-bs-gdone, #dump-sheet .vn-bs-del')) ev.stopPropagation();
  }, true);

  /* Plan with nothing planned yet for today or the week: say what the
     button does, so the view is not a blank page. */
  const HINT = 'Plan today puts the next step of each goal and your tasks into your working hours. You set your hours in Brainstorm settings, in the … menu.';
  function paintPlanHint(sc){
    let hint = $(':scope > .vn-bs-hint', sc);
    const seg = $('.vn-bs-seg', sc);
    const segOn = seg ? $('button.on', seg) : null;
    const dayOrWeek = !!(segOn && /'(today|week)'/.test(segOn.getAttribute('onclick') || ''));
    const own = (sc.innerText || '').replace(hint ? hint.innerText : '', '').replace(/\s+/g, ' ').trim();
    const thin = dayOrWeek && own.length < 140;
    if (thin && !hint) {
      hint = document.createElement('details'); hint.className = 'vn-bs-hint';
      hint.innerHTML = '<summary>ⓘ How Plan today works</summary><p>' + esc(HINT) + '</p>';
      sc.appendChild(hint);
    }
    else if (!thin && hint) hint.remove();
  }

  /* ── Build 802 (design rules): a goal opens as one sheet ──────────────────
     Tapping a closed goal opens its steps in a sheet: tick them there (the
     classic dumpToggleChild), with "Add a step" and one "…" holding the
     goal's other tools (rename, update with Enigma, move into a goal, photo,
     duplicate, Boards or mind map, mark done, delete). "Edit steps" opens
     the goal in place, the classic way, for typing, reordering and nesting.
     Each tool is the classic handler, run only on a tap. */
  const reorderOn = () => { const sh = sheet(); return !!(sh && sh.classList.contains('vn-bs-reorder')); };
  function goalWords(g){
    const kids = (g.children || []).filter(Boolean), dn = kids.filter(c => c.done).length;
    return [kids.length ? dn + ' of ' + kids.length + ' done' : 'No steps yet', g.done ? 'finished' : dueWords(g.due)].filter(Boolean).join(' · ');
  }
  function openInPlace(id, then){
    const g = goalOf(id); if (!g) return;
    try { VN.closeSheet(); } catch(e){}
    const closed = g.collapsed === undefined ? true : !!g.collapsed;
    if (closed) { window.__dumpSquelch = 0; call('dumpGroupCollapse', id); }
    setTimeout(() => {
      if (then) then();
      const el = document.querySelector('#dump-sheet .dump-row[data-id="' + id + '"]');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }
  function goalMenuItems(id){
    const g = goalOf(id); if (!g) return [];
    const n = (g.children || []).length, close = () => { try { VN.closeSheet(); } catch(e){} };
    const items = [
      { label: 'Add a step', run: () => openInPlace(id, () => call('dumpAddChild', id)) },
      { label: 'Edit steps', run: () => openInPlace(id) },
      { label: 'Rename', run: () => { close(); call('dumpStartEdit', id); } },
      { label: 'Update with Enigma', run: () => { close(); call('dumpInfoModal', id); } },
      { label: 'Move into a goal', run: () => { close(); call('dumpNestPick', id); } },
      { label: g.img ? 'Remove photo' : 'Add photo', run: () => { close(); call(g.img ? 'dumpClearPhoto' : 'dumpAttachPhoto', id); } },
      { label: 'Duplicate', run: () => { close(); call('dumpDuplicateGoal', id); } }
    ];
    if (n >= 2) items.push(fn('dumpBoardsHere') && window.dumpBoardsHere()
      ? { label: 'Open in Boards', run: () => { close(); call('dumpMapsInBoards'); } }
      : { label: 'Mind map', run: () => { close(); call('dumpTab', 'map'); } });
    items.push('-');
    shareItems(id).forEach(x => items.push(x));
    boardItems(id).forEach(x => items.push(x));
    items.push('-');
    items.push({ label: g.done ? 'Reopen goal' : 'Mark goal done', run: () => { close(); call('dumpToggle', id); } });
    items.push({ label: 'Delete goal', danger: true, run: () => { close(); askDeleteGoal(id); } });
    return items;
  }
  function goalBody(id){
    const g = goalOf(id); if (!g) return '<p class="vn-bs-p">This goal is gone.</p>';
    const kids = (g.children || []).filter(Boolean);
    const has = new Set(kids.map(c => c.id));
    const top = kids.filter(c => !c.parentId || !has.has(c.parentId));
    const under = pid => kids.filter(c => c.parentId === pid);
    const first = list => list.filter(c => !c.done).concat(list.filter(c => c.done));
    const row = (c, d) => '<button type="button" class="vn-row vn-bs-gstep' + (c.done ? ' done' : '') + '" data-c="' + esc(c.id) + '" style="padding-left:' + (14 + d * 22) + 'px" aria-pressed="' + !!c.done + '">'
      + '<span class="vn-bs-tick" aria-hidden="true">' + (c.done ? '✓' : '') + '</span><span class="vn-bs-gt">' + esc(c.t || 'Untitled step') + '</span>'
      + (g.team && c.to ? '<span class="vn-bs-chip">For ' + esc(nameOf(c.to)) + '</span>' : '') + '</button>';
    const rows = [];
    first(top).forEach(c => { rows.push(row(c, 0)); first(under(c.id)).forEach(k => { rows.push(row(k, 1)); first(under(k.id)).forEach(k2 => rows.push(row(k2, 2))); }); });
    const late = daysUntil(g.due) != null && daysUntil(g.due) < 0 && !g.done;
    return '<p class="vn-bs-gsub' + (late ? ' late' : '') + '">' + esc(goalWords(g) + (g.team ? ' · shared with the team' + (g.to ? ', for ' + nameOf(g.to) : '') : '')) + '</p>'
      + (g.board && boardsOn() ? '<button type="button" class="vn-row vn-bs-gboard" data-ga="board"><span>Board</span><span class="vn-bs-gt">' + esc(g.board.title || 'Board') + ' ›</span></button>' : '')
      + (rows.length ? '<div class="vn-list vn-bs-gsteps">' + rows.join('') + '</div>' : '<p class="vn-bs-p">No steps yet.</p>')
      + '<button type="button" class="vn-btn vn-bs-gadd" data-ga="add">+ Add a step</button>';
  }
  // A board's "For goal" opens the goal here (the shell's boards:open-goal).
  window.vnBsOpenGoal = function(id){ if (on() && goalOf(id)) goalSheet(id); };
  function goalSheet(id){
    const g = goalOf(id); if (!g) return;
    const body = VN.sheet(String(g.t || 'Goal'), goalBody(id));
    const w = body.closest('.vn-sheet');
    const act = w && w.querySelector('.vn-sheet-act');
    if (act) {
      const d = document.createElement('button'); d.type = 'button'; d.className = 'vn-dots vn-bs-gdots'; d.setAttribute('aria-label', 'Goal options'); d.setAttribute('aria-haspopup', 'menu'); d.textContent = '…';
      d.addEventListener('click', ev => { ev.stopPropagation(); if ($('.vn-menu')) { $$('.vn-menu').forEach(m => m.remove()); return; } VN.menu(d, goalMenuItems(id)); });
      act.appendChild(d);
    }
    body.addEventListener('click', ev => {
      const st = ev.target.closest('[data-c]');
      // The row changes where it is: no redraw, no reorder while the sheet
      // is open (done steps go to the bottom the next time it opens).
      if (st) {
        call('dumpToggleChild', id, st.dataset.c);
        const g = goalOf(id); if (!g) return;
        const c = (g.children || []).find(x => x && x.id === st.dataset.c);
        const d = !!(c && c.done);
        st.classList.toggle('done', d); st.setAttribute('aria-pressed', String(d));
        const tk = st.querySelector('.vn-bs-tick'); if (tk) tk.textContent = d ? '✓' : '';
        const sub = body.querySelector('.vn-bs-gsub');
        if (sub) { sub.textContent = goalWords(g); sub.classList.toggle('late', daysUntil(g.due) != null && daysUntil(g.due) < 0 && !g.done); }
        return;
      }
      const a = ev.target.closest('[data-ga]');
      if (a && a.dataset.ga === 'add') openInPlace(id, () => call('dumpAddChild', id));
      if (a && a.dataset.ga === 'board') { const g = goalOf(id); if (g && g.board) { try { VN.closeSheet(); } catch(e){} try { call('dumpClose'); } catch(e){} call('veniaOpenBoards', g.board.id); } }
    });
  }
  /* Rows: a closed goal is its name and count, then its next step and date;
     the separate bar, the chevron and the drag handle stay out of the way
     (Reorder goals, in "…", brings the handles back). An open goal's row of
     nine words becomes "+ step" and one "…". */
  function paintGoalRows(s){
    $$('#dump-scroll div[onclick^="dumpGroupCollapse("]', s).forEach(h => {
      if (h.__vnBs) return; h.__vnBs = 1;
      h.classList.add('vn-bs-ghead');
      const kids = Array.from(h.children);
      const chev = kids.find(x => x.tagName === 'SPAN' && /^[▸▾]$/.test((x.textContent || '').trim()));
      if (chev) chev.classList.add('vn-bs-chev');
      const peek = h.previousElementSibling;
      if (peek && /height:\s*2px/.test(peek.getAttribute('style') || '')) peek.classList.add('vn-bs-peekbar');
    });
    $$('#dump-scroll button[onclick^="dumpAddChild("]', s).forEach(add => {
      const foot = add.parentElement; if (!foot || foot.__vnBs) return; foot.__vnBs = 1;
      foot.classList.add('vn-bs-gfoot');
      const id = (/dumpAddChild\('([^']+)'\)/.exec(add.getAttribute('onclick') || '') || [])[1];
      Array.from(foot.children).forEach(c => { if (c !== add) c.classList.add('vn-bs-foff'); });
      const d = document.createElement('button'); d.type = 'button'; d.className = 'vn-bs-fdots'; d.setAttribute('aria-label', 'Goal options'); d.textContent = '…';
      d.addEventListener('click', ev => { ev.stopPropagation(); if ($('.vn-menu')) { $$('.vn-menu').forEach(m => m.remove()); return; } VN.menu(d, goalMenuItems(id).filter(x => x === '-' || !/^(Add a step|Edit steps)$/.test(x.label))); });
      foot.appendChild(d);
    });
    $$('#dump-scroll button[onclick="dumpNewGoal()"]', s).forEach(b => { if (!b.classList.contains('vn-bs-off')) b.classList.add('vn-bs-off'); });
  }
  // A tap on a closed goal opens its sheet; an open goal closes as before.
  document.addEventListener('click', ev => {
    if (!on()) return;
    const t = ev.target; if (!t || !t.closest) return;
    const h = t.closest('#dump-sheet div[onclick^="dumpGroupCollapse("]'); if (!h) return;
    if (t.closest('button, .dump-grip, [onclick*="dumpDuePick"]')) return;
    const id = (/dumpGroupCollapse\('([^']+)'\)/.exec(h.getAttribute('onclick') || '') || [])[1];
    const g = id && goalOf(id); if (!g) return;
    const closed = g.collapsed === undefined ? true : !!g.collapsed;
    if (!closed || reorderOn()) return;
    ev.preventDefault(); ev.stopImmediatePropagation(); ev.stopPropagation();
    goalSheet(id);
  }, true);

  /* ── Build 825 (design rules): a task is one row, its tools one sheet ────
     The row keeps its tick and its words; the drag handle (back in Reorder
     goals), the bolt, the work chip and the row's "…" leave the row. A tap
     on the words opens one sheet: Mark done, and everything else in "…".
     Each step is the classic handler (dumpToggle, dumpStartEdit,
     dumpDelegate, dumpWorkView, dumpExpandItem, dumpAttachPhoto,
     dumpClearPhoto, dumpSnooze, dumpDelete), run only on a tap. */
  function taskSheet(id){
    const it = goalOf(id); if (!it || isGroup(it)) return;
    const close = () => { try { VN.closeSheet(); } catch(e){} };
    const run = (n, ...a) => () => { close(); call(n, ...a); };
    const due = it.done ? '' : dueWords(it.due);
    let body = '<p class="vn-bs-tfull">' + esc(String(it.t || '')) + '</p>';
    if (due) body += '<p class="vn-bs-tsub' + (daysUntil(it.due) < 0 ? ' late' : '') + '">' + esc(due) + '</p>';
    if (it.work) body += '<p class="vn-bs-tsub">Enigma has finished work on this.</p>';
    const more = [{ label: 'Edit', run: run('dumpStartEdit', id) }];
    if (it.work) more.push({ label: 'See Enigma’s work', run: run('dumpWorkView', 'task', id, '') });
    else if (!it.done) more.push({ label: 'Have Enigma do it', run: run('dumpDelegate', 'task', id, '') });
    if (!it.done) more.push({ label: 'Make it a goal', run: run('dumpExpandItem', id) });
    more.push({ label: it.img ? 'Remove photo' : 'Add photo', run: run(it.img ? 'dumpClearPhoto' : 'dumpAttachPhoto', id) });
    shareItems(id).forEach(x => more.push(x));
    if (!it.done) {
      more.push('-');
      more.push({ label: 'Later: tomorrow', run: run('dumpSnooze', id, '1d') });
      more.push({ label: 'Later: next week', run: run('dumpSnooze', id, '1w') });
    }
    more.push('-');
    more.push({ label: 'Delete', danger: true, run: run('dumpDelete', id) });
    const title = String(it.t || 'Task').split('\n')[0];
    VN.sheet(title.length > 40 ? title.slice(0, 38) + '…' : title, body, {
      action: { label: it.done ? 'Bring back' : 'Mark done', run: run('dumpToggle', id) }, more });
  }
  document.addEventListener('click', ev => {
    if (!on() || reorderOn()) return;
    const t = ev.target; if (!t || !t.closest) return;
    const w = t.closest('#dump-sheet .dump-swipe[data-sw="task"] > .dump-swipe-fg > div[onclick^="dumpStartEdit("]');
    if (!w || t.closest('textarea, input')) return;
    const id = (/dumpStartEdit\('([^']+)'\)/.exec(w.getAttribute('onclick') || '') || [])[1]; if (!id) return;
    ev.preventDefault(); ev.stopImmediatePropagation(); ev.stopPropagation();
    taskSheet(id);
  }, true);
  function paintTaskRows(s){
    $$('#dump-scroll .dump-swipe[data-sw="task"] > .dump-swipe-fg > button', s).forEach(b => {
      const oc = b.getAttribute('onclick') || '';
      if (/dumpDelegate\(|dumpWorkView\(|dumpRowMenu\(/.test(oc) && !b.classList.contains('vn-bs-off')) b.classList.add('vn-bs-off');
    });
    $$('#dump-scroll span', s).forEach(sp => { if (!sp.children.length && /^Also (shown )?on Today$/.test((sp.textContent || '').trim()) && !sp.classList.contains('vn-bs-off')) sp.classList.add('vn-bs-off'); });
    const pm = $('#dump-scroll button.dump-map-btn', s), box = pm && pm.parentElement;
    if (box && !box.classList.contains('vn-bs-off') && $$('button', box).every(b => /dumpMapsInBoards|dumpPlanView\('today'\)|dumpTab\('map'\)/.test(b.getAttribute('onclick') || ''))) box.classList.add('vn-bs-off');
  }

  /* ── paint after each redraw ──────────────────────────────────────────── */
  let lastTop = '';
  /* Ticking keeps the page still (Build 802). The classic render redraws
     the whole list, so a finished task vanished, a ticked step jumped to
     the bottom of its goal and everything below slid. Now, for a few
     seconds after the last tick: a ticked step stays where it was, a
     finished task or goal stays in place struck through, and the tapped
     row stays at the same spot on screen. When ticking stops, the finished
     ones fold away. Display only: the tick itself is the classic handler. */
  const HOLD_MS = 5000;
  const holds = new Map();
  let holdT = null;
  const cssId = (v) => (window.CSS && CSS.escape ? CSS.escape(v) : String(v).replace(/"/g, '\\"'));
  function rowOf(sc, kind, id){
    return kind === 'step'
      ? sc.querySelector('[data-sw="step"][data-id="' + cssId(id) + '"]')
      : sc.querySelector('.dump-row[data-id="' + cssId(id) + '"]');
  }
  const sibId = (el, dir, sel) => { let n = el; while ((n = n[dir])) { if (n.matches && n.matches(sel)) return n.getAttribute('data-id'); } return null; };
  function remember(sc, kind, id){
    const el = rowOf(sc, kind, id); if (!el) return;
    const sel = kind === 'step' ? '[data-sw="step"]' : '.dump-row[data-id]';
    holds.set(kind + ':' + id, { kind, id, prev: sibId(el, 'previousElementSibling', sel), next: sibId(el, 'nextElementSibling', sel), html: el.outerHTML });
  }
  function applyHolds(sc){
    if (!holds.size || !sc) return;
    holds.forEach((h, key) => {
      const el = rowOf(sc, h.kind, h.id);
      const prev = h.prev && rowOf(sc, h.kind, h.prev), next = h.next && rowOf(sc, h.kind, h.next);
      if (el) {
        if (h.kind === 'step') {
          if (prev && prev.parentNode === el.parentNode && prev.nextElementSibling !== el) prev.after(el);
          else if (!prev && next && next.parentNode === el.parentNode && el.nextElementSibling !== next) next.before(el);
        }
        return;
      }
      if (h.kind === 'step' || sc.querySelector('.vn-bs-ghost[data-ghost="' + cssId(h.id) + '"]')) return;
      const g = document.createElement('div');
      g.className = 'vn-bs-ghost'; g.setAttribute('data-ghost', h.id); g.setAttribute('inert', ''); g.setAttribute('aria-hidden', 'true');
      g.innerHTML = h.html;
      $$('[data-id],[data-sw],[id]', g).forEach(x => { x.removeAttribute('data-id'); x.removeAttribute('data-sw'); x.removeAttribute('id'); });
      if (next && next.parentNode) next.before(g);
      else if (prev && prev.parentNode) prev.after(g);
      else { holds.delete(key); return; }
      // Same spacing as the row it stands in for: its margins move out to
      // the ghost, which clips its content while it folds away.
      const inner = g.firstElementChild;
      if (inner) { const cs = getComputedStyle(inner); g.style.margin = cs.marginTop + ' ' + cs.marginRight + ' ' + cs.marginBottom + ' ' + cs.marginLeft; inner.style.margin = '0'; }
    });
  }
  function foldGhosts(){
    holds.clear();
    const s = sheet(); if (!s) return;
    $$('.vn-bs-ghost', s).forEach(g => {
      g.style.height = g.offsetHeight + 'px';
      void g.offsetHeight;
      g.classList.add('vn-bs-fold'); g.style.height = '0px';
      setTimeout(() => { if (g.parentNode) g.parentNode.removeChild(g); }, 320);
    });
  }
  function steady(name, kind){
    const orig = window[name];
    if (typeof orig !== 'function' || orig.__vnSteady) return;
    const w = function(a, b){
      const s = sheet();
      const sc = s && on() && tab() === 'goals' && !s.hasAttribute('data-solo') ? $('#dump-scroll', s) : null;
      const id = kind === 'step' ? b : a;
      const el = sc && rowOf(sc, kind, id);
      if (!el || !el.getClientRects().length) return orig.apply(this, arguments);
      let top0 = el.getBoundingClientRect().top, offIn = 0;
      remember(sc, kind, id);
      // A last step ticked finishes its goal: keep the goal's row too, and
      // hold the screen by the step's place inside it.
      if (kind === 'step') {
        const g = goalOf(a), c = g && (g.children || []).find(x => x && x.id === b);
        const gr = rowOf(sc, 'task', a);
        if (g && c && gr && !c.done && (g.children || []).filter(x => x && !x.done).length === 1) {
          remember(sc, 'task', a); offIn = top0 - gr.getBoundingClientRect().top;
        }
      }
      const r = orig.apply(this, arguments);
      try { paint(); } catch (e) {}
      const s2 = sheet(), sc2 = s2 && $('#dump-scroll', s2);
      if (sc2) {
        let el2 = rowOf(sc2, kind, id), add = 0;
        if (!el2) { el2 = sc2.querySelector('.vn-bs-ghost[data-ghost="' + cssId(kind === 'step' ? a : id) + '"]'); add = kind === 'step' ? offIn : 0; }
        if (el2) {
          const d = el2.getBoundingClientRect().top + add - top0;
          if (Math.abs(d) > 1) { sc2.style.scrollBehavior = 'auto'; sc2.scrollTop += d; sc2.style.scrollBehavior = ''; }
        }
      }
      clearTimeout(holdT); holdT = setTimeout(foldGhosts, HOLD_MS);
      return r;
    };
    w.__vnSteady = true;
    window[name] = w;
  }
  function wrapTicks(){ steady('dumpToggle', 'task'); steady('dumpToggleChild', 'step'); }

  function paint(){
    const s = sheet();
    if (!s || !on() || s.hasAttribute('data-solo')) return;
    const t = tab();
    if (s.dataset.vnBs !== t) s.dataset.vnBs = t;
    if (t === 'write') { paintWords(s); return; }
    paintHead(s);
    paintWords(s);
    const sc = $('#dump-scroll', s); if (!sc) return;
    let top = $(':scope > .vn-bs-top', sc);
    if (t === 'plan') paintPlanHint(sc);
    if (t !== 'goals') { if (top) top.remove(); return; }
    paintTaskDates(s);
    paintGoalTools(s);
    paintGoalRows(s);
    paintTaskRows(s);
    loadPeople();
    paintScope(s, sc);
    applyHolds(sc);
    const D = data();
    const teamEmpty = scope === 'team' && !D.all.length;
    const empty = !teamEmpty && !D.all.length && !D.fromToday;
    if (s.classList.contains('vn-bs-empty') !== empty) s.classList.toggle('vn-bs-empty', empty);
    const h = teamEmpty ? TEAM_EMPTY : empty ? START : topHtml(D);
    if (!h) { if (top) top.remove(); return; }
    if (!top) {
      top = document.createElement('div'); top.className = 'vn-bs-top';
      top.addEventListener('click', onTopClick);
      const bar = $(':scope > .vn-bs-scope', sc);
      if (bar) bar.after(top); else sc.insertBefore(top, sc.firstChild);
      lastTop = '';
    }
    if (h !== lastTop || !top.firstChild) { top.innerHTML = h; lastTop = h; }
  }

  /* One observer on the sheet's own children: the classic render() sets
     sheet.innerHTML, which is a childList change on the sheet itself. Our
     own changes sit deeper, so they never wake it. */
  let watched = null, mo = null;
  function attach(){
    const s = sheet();
    if (s === watched) return;
    if (mo) { mo.disconnect(); mo = null; }
    watched = s; stepI = 0; stepId = null; wrapTicks();
    if (!s) return;
    mo = new MutationObserver(paint);
    mo.observe(s, { childList: true });
    paint();
  }
  function boot(){
    wrapTicks();
    new MutationObserver(attach).observe(document.body, { childList: true });
    attach();
  }
  if (document.body) boot(); else document.addEventListener('DOMContentLoaded', boot);
})();
