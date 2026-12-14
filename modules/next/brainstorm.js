/* VENIA OS, next design (Build 782): Brainstorm, refined.
   Build 851 ("Brainstorm, rethought"): Brainstorm tracks what you're
   working toward; Today runs the day. Three kinds of thing: an idea (in
   Inbox until sorted), a task and a goal. A home list (Next up, Inbox,
   Goals, This week, then Other tasks, Later and Done) replaces the classic
   list on screen; a goal opens as one sheet (one pane on a wide screen)
   with its next task and one Mark done. Plan and Canvas leave Brainstorm:
   Plan my day starts on Today, a goal links to a board. The classic list
   stays in the page for typing, adding tasks and reordering.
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
    // Build 933: no Inbox step. Everything that isn't a goal is a task; an
    // older idea that still carries the Inbox flag simply shows as a task
    // (the flag stays in the data, untouched).
    const goals = open.filter(isGroup), inbox = [], tasks = open.filter(i => !isGroup(i));
    let fromToday = 0;
    try { fromToday = (STATE.todayTasks || []).filter(t => t && !t.done && !t.deleted && String(t.text || '').trim()).length; } catch(e){}
    let sd = 0, st = 0;
    goals.forEach(g => { st += g.children.length; sd += g.children.filter(c => c && c.done).length; });
    const dated = open.filter(i => daysUntil(i.due) != null);
    return {
      all, open, goals, tasks, inbox, fromToday,
      later: all.filter(snoozed).length, done: all.filter(i => i.done).length,
      laterList: all.filter(snoozed), doneList: all.filter(i => i.done),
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
    + '<p>Brainstorm keeps what you’re working toward: your goals, the tasks that get you there, and the ideas you haven’t sorted yet.</p>'
    + '<ol class="vn-bs-first">'
    + '<li><b>Add a task</b><span>Type it in the line at the top and press Return. It goes straight on your list.</span></li>'
    + '<li><b>Set a goal</b><span>Give it a date and the tasks that get you there.</span></li>'
    + '<li><b>Tick it off</b><span>Each goal shows its next task, here and on Today.</span></li>'
    + '</ol><div class="vn-bs-start-b">'
    + '<button type="button" class="vn-pri" data-act="add">Add a task</button>'
    + '</div></div>';

  function onTopClick(ev){
    const b = ev.target.closest('button[data-act]'); if (!b) return;
    const a = b.dataset.act;
    if (a === 'stepnext') { const l = nextList(data()); const n = l.length ? (stepI + 1) % l.length : 0; stepId = l[n] ? l[n].id : null; paint(); return; }
    if (a === 'add') { addFocus(); return; }
    if (a === 'goal') { call('dumpNewGoal'); return; }
    if (a === 'step') {
      const s = nextList(data())[stepI]; if (!s) return;
      if (s.goal) openGoal(s.id); else call('dumpToggle', s.id);
    }
  }

  /* ── the title row: "+ Add idea" and "…" ──────────────────────────────── */
  /* Build 851: Plan and Canvas leave Brainstorm (Plan my day is on Today;
     a goal links to a board instead). The menu keeps adding, the home
     list's own sections and the settings. */
  function menuItems(){
    const D = data(), items = [];
    items.push({ head: 'Add' });
    items.push({ label: 'A task', run: addFocus });   // Build 933
    items.push({ label: 'Several at once', run: () => call('dumpComposeOpen') });
    items.push({ label: 'A goal', run: () => { call('dumpTab', 'inbox'); call('dumpNewGoal'); } });
    const see = [];
    if (D.inbox.length) see.push({ label: 'Inbox (' + D.inbox.length + ')', run: inboxSheet });
    if (D.later) see.push({ label: 'Later (' + D.later + ')', run: () => { homeOpen.later = true; lastHome = ''; paint(); } });
    if (D.done) see.push({ label: 'Done (' + D.done + ')', run: () => { homeOpen.done = true; lastHome = ''; paint(); } });
    if (D.goals.length > 1 && (!coarse() || reorderOn())) see.push({ label: reorderOn() ? 'Done reordering' : 'Reorder goals', run: () => { const sh = sheet(); if (sh) sh.classList.toggle('vn-bs-reorder'); paint(); } });
    if (see.length) { items.push({ head: 'See' }); see.forEach(x => items.push(x)); }
    items.push('-');
    items.push({ label: 'Brainstorm settings', run: () => call('dumpSettingsOpen') });
    items.push({ label: 'Ask Enigma', run: () => VN.askEnigma('') });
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
      add.innerHTML = '<span aria-hidden="true">+</span> Add';
      add.setAttribute('aria-label', 'Add a task');
      add.addEventListener('click', ev => { ev.stopPropagation(); addFocus(); });   // Build 933: the add line, not a new screen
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
    ['＋ step', 'Add task'], ['✦ Update', 'Update with Enigma'], ['⇱ Nest', 'Move into a goal'],
    ['📷 Photo', 'Add photo'], ['📷 Remove photo', 'Remove photo'], ['⧉ Duplicate', 'Duplicate'],
    ['▦ In Boards →', 'Open in Boards'], ['◍ Mind map →', 'Mind map'], ['＋ New goal', '+ New goal'],
    ['✦ Goal', 'Make it a goal'], ['↦ Tomorrow', 'Later: tomorrow'], ['↦ Next week', 'Later: next week'], ['✕ Delete', 'Delete'],
    ['↺ Now', 'Bring back'], ['▦ Maps in Boards', 'Goals as a board'], ['▦ Canvas', 'Canvas'], ['◔ Plan my day', 'Plan my day'],
    ['Also on Today', 'Also shown on Today'], ['No steps yet — expand to add', 'No tasks yet. Open it to add one.'],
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
      const ph = 'Write a few tasks at once.\n\nLeave a blank line between them. A heading with lines that start with a dash becomes a goal with its tasks.\nAdd saves them as written. Adjust lets Enigma update what you already have.';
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
    // Build 849: Brainstorm's own list (it borrowed Boards' until Boards became its own module).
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
    const body = VN.sheet(cid ? 'Who is this task for?' : 'Who is this for?',
      '<p class="vn-bs-p">“' + esc(String(t.t || '').slice(0, 80)) + '”</p><div class="vn-list">' + rows + '</div>'
      + (people ? '' : '<p class="vn-bs-p">Loading the team…</p>'));
    body.addEventListener('click', ev => {
      const b = ev.target.closest('[data-to]'); if (!b) return;
      try { VN.closeSheet(); } catch(e){}
      call('dumpAssign', id, cid || '', b.getAttribute('data-to'));
    });
    if (!people) { const p = loadPeople(); if (p) p.then(() => { if (body.isConnected) { try { VN.closeSheet(); } catch(e){} assignSheet(id, cid); } }); }
  }
  /* Build 849: a goal links to a board instead of being copied onto one.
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
          lastTop = ''; lastHome = ''; paint();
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
    const items = [{ label: 'Edit task', run: () => call('dumpChildStartEdit', gid, id) }];
    if (st && !st.done && !st.work) items.push({ label: 'Have Enigma do it', run: () => call('dumpDelegate', 'step', id, gid) });
    if (g && (g.children || []).length > 1) items.push({ label: 'Indent under another task', run: () => call('dumpChildNestPick', gid, id) });
    if (g && g.team && st) items.push({ label: st.to ? 'For ' + nameOf(st.to) + ': change' : 'Who is this task for?', run: () => assignSheet(gid, id) });
    items.push('-');
    items.push({ label: 'Delete task', danger: true, run: () => call('dumpDeleteChild', gid, id) });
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
  const shortDate = (s) => { try { return new Date(s + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); } catch(e){ return s; } };
  function goalWords(g){
    const kids = (g.children || []).filter(Boolean), dn = kids.filter(c => c.done).length;
    return [kids.length ? dn + ' of ' + kids.length + ' done' : 'No tasks yet', g.done ? 'finished' : dueWords(g.due)].filter(Boolean).join(' · ');
  }
  /* Build 851: typing, adding and reordering happen in the classic list,
     which the home list steps aside for. "Edit tasks" keeps it until you
     tap Done; an edit opened from a sheet returns home when it ends. */
  let inPlace = false, untilEdit = false, sawEdit = false, untilAt = 0;
  // If no editor shows up (nothing to type), go back home after a moment.
  function startUntil(){ untilEdit = true; sawEdit = false; untilAt = Date.now(); setTimeout(() => { try { paint(); } catch(e){} }, 1700); }
  function openInPlace(id, then){
    const g = goalOf(id); if (!g) return;
    try { VN.closeSheet(); } catch(e){}
    if (then) startUntil(); else inPlace = true;
    const closed = g.collapsed === undefined ? true : !!g.collapsed;
    if (closed) { window.__dumpSquelch = 0; call('dumpGroupCollapse', id); }
    paint();
    setTimeout(() => {
      if (then) then();
      const el = document.querySelector('#dump-sheet .dump-row[data-id="' + id + '"]');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }
  /* ── Build 864: typing stays where you are ───────────────────────────────
     Adding or editing a goal's task opens a full-width box right in the goal
     (sheet on a phone, pane on a computer): Return adds the next one, Done
     closes it. Editing a task, a loose task or a goal's name is the same box.
     Nothing drops you back into the old list, which keeps only Reorder.
     Words go through the classic setters (dumpAddTask, dumpChildSetText,
     dumpSetText); the draft is view state only. */
  let kAdd = null, kEdit = null, kDraft = '';
  function editBox(kind, cid, ok, no){
    return '<div class="vn-bs-ebox">'
      + '<textarea class="vn-bs-ein" rows="1" data-ekind="' + kind + '" placeholder="' + (kind === 'kadd' ? 'What needs doing?' : '') + '" aria-label="' + (kind === 'kadd' ? 'New task' : 'Task') + '">' + esc(kDraft) + '</textarea>'
      + '<div class="vn-bs-eacts"><button type="button" class="vn-bs-eno" data-eb="' + kind + '-no">' + no + '</button>'
      + '<button type="button" class="vn-pri" data-eb="' + kind + '-ok">' + ok + '</button></div></div>';
  }
  function grow(e){ if (!e) return; e.style.height = 'auto'; e.style.height = Math.min(e.scrollHeight + 2, 240) + 'px'; }
  function focusBox(){
    setTimeout(() => {
      const e = document.querySelector('.vn-sheet-body.vn-bs-gbody .vn-bs-ein, .vn-bs-pane .vn-bs-ein'); if (!e) return;
      grow(e); try { e.focus(); const n = e.value.length; e.setSelectionRange(n, n); } catch(_){}
    }, 40);
  }
  function startAdd(id){
    kAdd = id; kEdit = null; kDraft = '';
    if (!(wide() && homeSel === id && $('.vn-bs-pane[data-pane]', sheet() || document)) && goalOpenId !== id) { openGoal(id); }
    else redrawGoal(id);
    focusBox();
  }
  function startEdit(gid, cid){
    const g = goalOf(gid), c = g && (g.children || []).find(x => x && x.id === cid); if (!c) return;
    kEdit = { gid, cid }; kAdd = null; kDraft = String(c.t || '');
    redrawGoal(gid); focusBox();
  }
  function boxAct(id, act){
    const e = document.querySelector('.vn-sheet-body.vn-bs-gbody .vn-bs-ein, .vn-bs-pane .vn-bs-ein');
    const v = String((e && e.value) || kDraft || '').trim();
    if (act === 'kadd-ok' || act === 'kadd-no') {
      if (v) { const f = fn('dumpAddTask'); if (f) f({ t: v, gid: id }); }
      kDraft = '';
      if (act === 'kadd-no') kAdd = null;
      redrawGoal(id); if (kAdd) focusBox();
      return;
    }
    if (act === 'kedit-no') { kEdit = null; kDraft = ''; redrawGoal(id); return; }
    if (act === 'kedit-ok' && kEdit) {
      if (!v) { try { showToast('A task needs words. To remove it, use Delete task in its … menu'); } catch(_){} return; }
      call('dumpChildSetText', kEdit.gid, kEdit.cid, v);
      kEdit = null; kDraft = ''; redrawGoal(id);
    }
  }
  function boxKeys(el, idOf){
    el.addEventListener('input', ev => { const t = ev.target; if (t && t.classList && t.classList.contains('vn-bs-ein')) { kDraft = t.value; grow(t); } });
    el.addEventListener('keydown', ev => {
      const t = ev.target; if (!t || !t.classList || !t.classList.contains('vn-bs-ein')) return;
      const id = idOf(ev); if (!id) return;
      const k = t.getAttribute('data-ekind');
      if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); boxAct(id, k + '-ok'); }
      else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); boxAct(id, k + '-no'); }
    });
  }
  // A goal's name or a loose task's words, in one box with Save.
  function textSheet(id, title){
    const it = goalOf(id); if (!it) return;
    const body = VN.sheet(title, '<textarea class="vn-bs-in vn-bs-tin" rows="3" aria-label="' + esc(title) + '">' + esc(String(it.t || '')) + '</textarea>', {
      action: { label: 'Save', run: () => {
        const v = String((body.querySelector('.vn-bs-tin') || {}).value || '').trim();
        if (!v) { try { showToast('It needs a few words. To remove it, use Delete in its … menu'); } catch(_){} return; }
        try { VN.closeSheet(); } catch(_){}
        call('dumpSetText', id, v); lastHome = ''; paint();
      } }
    });
    const e = body && body.querySelector('.vn-bs-tin');
    if (e) { e.addEventListener('input', () => grow(e)); setTimeout(() => { grow(e); try { e.focus(); e.setSelectionRange(e.value.length, e.value.length); } catch(_){} }, 60); }
  }
  // The mic in the old add bar (shown while reordering) draws as a small round icon.
  const MIC = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0"/><path d="M12 18v2.5"/></svg>';
  function paintMic(s){
    $$('button[onclick="dumpComposeOpen();dumpMic()"], #dump-mic', s).forEach(b => {
      if (b.querySelector('.dump-mic-dot')) return;
      if ((b.textContent || '').trim() === '🎤' && !b.querySelector('svg')) { b.innerHTML = MIC; b.classList.add('vn-bs-mic'); }
    });
  }
  function goalMenuItems(id){
    const g = goalOf(id); if (!g) return [];
    const close = () => { try { VN.closeSheet(); } catch(e){} };
    const items = [
      // Build 864: typing stays in the goal; only reordering uses the old list.
      { label: 'Add a task', run: () => { close(); startAdd(id); } },
      ...(coarse() ? [] : [{ label: 'Reorder tasks', run: () => openInPlace(id) }]),   // Build 867: on a phone, hold and drag
      { label: 'Rename', run: () => { close(); textSheet(id, 'Rename goal'); } },
      { label: 'Set the date', run: () => { close(); dateSheet(id); } },
      { label: 'Update with Enigma', run: () => { close(); call('dumpInfoModal', id); } },
      { label: g.img ? 'Remove photo' : 'Add photo', run: () => { close(); call(g.img ? 'dumpClearPhoto' : 'dumpAttachPhoto', id); } },
      { label: 'Duplicate', run: () => { close(); call('dumpDuplicateGoal', id); } }
    ];
    if (!g.done) items.push({ label: 'Later: next week', run: () => { close(); call('dumpSnooze', id, '1w'); } });
    items.push('-');
    shareItems(id).forEach(x => items.push(x));
    boardItems(id).forEach(x => items.push(x));
    linkMenuItems(id, '').forEach(x => items.push(x));
    items.push('-');
    items.push({ label: g.done ? 'Reopen goal' : 'Mark goal done', run: () => { close(); call('dumpToggle', id); } });
    items.push({ label: 'Delete goal', danger: true, run: () => { close(); askDeleteGoal(id); } });
    return items;
  }
  /* A date for a goal: a plain date field (dumpDueSet, the classic setter). */
  function dateSheet(id){
    const g = goalOf(id); if (!g) return;
    const body = VN.sheet(isGroup(g) ? 'Date for this goal' : 'Date for this task', '<p class="vn-bs-p">“' + esc(String(g.t || '').slice(0, 80)) + '”</p>'
      + '<input type="date" class="vn-bs-date" value="' + esc(/^\d{4}-\d{2}-\d{2}$/.test(String(g.due || '')) ? g.due : '') + '" aria-label="Date">', {
      action: { label: 'Save', run: () => { const v = (body.querySelector('.vn-bs-date') || {}).value || ''; VN.closeSheet(); call('dumpDueSet', id, v); } },
      more: g.due ? [{ label: 'Clear the date', run: () => { VN.closeSheet(); call('dumpDueSet', id, ''); } }] : null
    });
  }
  /* ── Build 853: links to the real work ──────────────────────────────────
     A goal, a task or one of a goal's tasks can point at records in other
     modules: links [{ mod, id, t }]. Each kind below says where its records
     are, what to call one, how it stands right now and how to open it.
     Nothing is copied: the status is read from the module every time this
     draws, and a record that's gone reads "Removed". Only modules that are
     switched on are offered. Boards and Dr4ft patterns live in the database,
     so their names come from a list fetched when you link one. */
  const S0 = () => window.STATE || {};
  const arr = (a) => Array.isArray(a) ? a.filter(Boolean) : [];
  const modOn = (m) => { try { return typeof window.veniaModOn === 'function' ? !!window.veniaModOn(m) : true; } catch(e){ return true; } };
  const capWord = (v) => { const t = String(v || '').replace(/[_-]+/g, ' ').trim(); return t ? t.charAt(0).toUpperCase() + t.slice(1) : ''; };
  const goTo = (screen, then) => { try { call('dumpClose'); } catch(e){} try { if (screen && typeof window.cpGoto === 'function') window.cpGoto(screen); } catch(e){} setTimeout(then, 180); };
  const RUN_WORDS = { draft: 'Not placed yet', placed: 'Placed', production: 'In work', shipped: 'Shipped', partial: 'Part received', received: 'Received', cancelled: 'Cancelled' };
  const runsAll = () => { try { return typeof window.rsRuns === 'function' ? arr(window.rsRuns()) : arr(S0().pos); } catch(e){ return arr(S0().pos); } };
  const runName = (po) => { let s = null; try { s = typeof window.rsStyle === 'function' ? window.rsStyle(po) : null; } catch(e){} if (s && s.name) return s.name; const it = (po.items || [])[0] || {}; return String(it.name || it.styleName || 'Untitled style').replace(/^[A-Z]{2,}-\S+\s+/, '').trim() || 'Untitled style'; };
  const stageOf = (b) => { let k = b.stage; try { if (typeof window.slBuyerStage === 'function') k = window.slBuyerStage(b); } catch(e){} try { if (typeof SL_STAGES !== 'undefined' && SL_STAGES[k]) return SL_STAGES[k]; } catch(e){} return capWord(k) || 'To Reach'; };
  const remote = { board: null, pattern: null };   // id -> name, filled by the picker
  const KINDS = {
    style: { label: 'Style', many: 'styles', mod: 'product',
      list: () => arr(S0().styles).map(s => ({ id: s.id, t: s.name || 'Style', sub: [s.season, s.code].filter(Boolean).join(' · ') })),
      find: (id) => arr(S0().styles).find(s => s.id === id),
      status: (s) => [capWord(s.status), s.season].filter(Boolean).join(' · '),
      open: (id) => goTo('plm', () => call('openDp', id)) },
    run: { label: 'Production run', many: 'runs', mod: 'product',
      list: () => runsAll().map(po => ({ id: po.id, t: runName(po), sub: (RUN_WORDS[safeRun(po)] || '') + (po.inStockBy ? ' · in stock by ' + shortDate(String(po.inStockBy).slice(0, 10)) : '') })),
      find: (id) => runsAll().find(po => po.id === id),
      status: (po) => (RUN_WORDS[safeRun(po)] || '') + (po.inStockBy ? ' · in stock by ' + shortDate(String(po.inStockBy).slice(0, 10)) : ''),
      open: (id) => goTo('', () => call('rsOpen', id)) },
    material: { label: 'Material', many: 'materials', mod: 'sourcing',
      list: () => arr(S0().materials).map(m => ({ id: m.id, t: m.name || 'Material', sub: [m.color, m.supplier].filter(Boolean).join(' · ') })),
      find: (id) => arr(S0().materials).find(m => m.id === id),
      status: (m) => [m.color, m.supplier].filter(Boolean).join(' · '),
      open: (id) => goTo('', () => call('openMatModal', id)) },
    buyer: { label: 'Buyer', many: 'buyers', mod: 'sales',
      list: () => arr(S0().slBuyers).map(b => ({ id: b.id, t: b.name || 'Buyer', sub: stageOf(b) })),
      find: (id) => arr(S0().slBuyers).find(b => b.id === id),
      status: (b) => stageOf(b) + (b.nextDate ? ' · follow up ' + shortDate(String(b.nextDate).slice(0, 10)) : ''),
      open: (id) => { try { call('dumpClose'); } catch(e){} call('todayOpenRecord', 'buyer|' + id); } },
    order: { label: 'Order', many: 'orders', mod: 'sales',
      list: () => arr(S0().slOrders).map(o => ({ id: o.id, t: (o.account ? o.account + ' order' : 'Order ' + o.id), sub: capWord(o.status) })),
      find: (id) => arr(S0().slOrders).find(o => o.id === id),
      status: (o) => [capWord(o.status), (o.deliveryDate || o.shipStart) ? 'due ' + shortDate(String(o.deliveryDate || o.shipStart).slice(0, 10)) : ''].filter(Boolean).join(' · '),
      open: (id) => goTo('sl', () => { try { call('agNavGo', 'sl', 'orders'); } catch(e){} setTimeout(() => call('slOpenOrderDetail', id), 180); }) },
    pull: { label: 'Press pull', many: 'pulls', mod: 'press',
      list: () => arr(S0().prPulls).map(p => ({ id: p.id, t: p.client || p.contact || 'Pull', sub: capWord(p.status) })),
      find: (id) => arr(S0().prPulls).find(p => p.id === id),
      status: (p) => p.returnedAt ? 'Returned' : [capWord(p.status), p.returnDate ? 'due back ' + shortDate(String(p.returnDate).slice(0, 10)) : ''].filter(Boolean).join(' · '),
      open: (id) => { try { call('dumpClose'); } catch(e){} call('todayOpenRecord', 'pull|' + id); } },
    post: { label: 'Post', many: 'posts', mod: 'social',
      list: () => arr(S0().mkCalendar).map(e => ({ id: e.id, t: String(e.title || 'Post').slice(0, 90), sub: [e.platform, e.date ? shortDate(String(e.date).slice(0, 10)) : ''].filter(Boolean).join(' · ') })),
      find: (id) => arr(S0().mkCalendar).find(e => e.id === id),
      status: (e) => [capWord(e.status) || 'Planned', e.date ? shortDate(String(e.date).slice(0, 10)) : ''].filter(Boolean).join(' · '),
      open: (id) => goTo('mk', () => call('mkOpenCalEntryModal', id)) },
    board: { label: 'Board', many: 'boards', mod: 'boards', remote: true,
      status: () => '', open: (id) => { try { call('dumpClose'); } catch(e){} call('veniaOpenBoards', id); } },
    pattern: { label: 'Pattern', many: 'patterns', mod: 'dr4ft', remote: true,
      status: () => '', open: (id) => goTo('', () => call('dr4Open', id)) }
  };
  function safeRun(po){ try { return typeof window.rsStatusFor === 'function' ? window.rsStatusFor(po) : (po.status || ''); } catch(e){ return ''; } }
  // A board links through Link a board (849), so the board shows its goal too.
  const kindOn = (k) => !!KINDS[k] && k !== 'board' && modOn(KINDS[k].mod);
  function linkInfo(l){
    const K = KINDS[l && l.mod]; if (!K) return null;
    if (K.remote) { const n = remote[l.mod] && remote[l.mod][l.id]; return { K, name: n || l.t || K.label, status: '', gone: false }; }
    let r = null; try { r = K.find(l.id); } catch(e){}
    if (!r) return { K, name: l.t || K.label, status: 'Removed', gone: true };
    let st = ''; try { st = K.status(r) || ''; } catch(e){}
    let name = l.t; try { const L = K.list().find(x => x.id === l.id); if (L && L.t) name = L.t; } catch(e){}
    return { K, name: name || K.label, status: st, gone: false };
  }
  const linksOf = (x) => arr(x && x.links).filter(l => KINDS[l.mod]);
  function linkWords(l){ const i = linkInfo(l); if (!i) return ''; return i.K.label + ' · ' + i.name + (i.status ? ' · ' + i.status : ''); }
  function openLink(l){ const K = KINDS[l && l.mod]; if (!K) return; try { VN.closeSheet(); } catch(e){} if (linkInfo(l).gone) return; try { K.open(l.id); } catch(e){ console.warn('[VN] brainstorm open link', e); } }
  // Counts for a goal row: "2 runs", "1 style" (its own links and its tasks').
  function linkCounts(g){
    const all = linksOf(g).concat(...(g.children || []).filter(Boolean).map(linksOf));
    const by = {}; all.forEach(l => { by[l.mod] = (by[l.mod] || 0) + 1; });
    return Object.keys(by).map(k => by[k] + ' ' + (by[k] === 1 ? KINDS[k].label.toLowerCase().replace('production ', '') : KINDS[k].many));
  }
  /* The picker: pick a kind, search, tap. Also used from other modules
     (vnBsTrack) the other way round: there the record is known and you pick
     the goal. */
  async function loadRemote(kind){
    const sb = window.__sbClient; if (!sb) return [];
    const ws = window.VENIA_TENANT || 'main';
    try {
      const q = kind === 'board'
        ? sb.from('venia_boards').select('id,title,updated_at').eq('workspace_id', ws).is('trashed_at', null).order('updated_at', { ascending: false }).limit(300)
        : sb.from('venia_patterns').select('id,name,style_name,season,updated_at').eq('workspace_id', ws).is('trashed_at', null).order('updated_at', { ascending: false }).limit(500);
      const r = await q; if (r.error) throw r.error;
      const rows = (r.data || []).map(x => ({ id: x.id, t: (kind === 'board' ? x.title : x.name) || KINDS[kind].label, sub: kind === 'pattern' ? [x.style_name, x.season].filter(Boolean).join(' · ') : '' }));
      remote[kind] = Object.assign(remote[kind] || {}, ...rows.map(x => ({ [x.id]: x.t })));
      return rows;
    } catch(e){ return null; }
  }
  function linkPicker(id, cid){
    const host = goalOf(id); if (!host) return;
    const target = cid ? (host.children || []).find(c => c && c.id === cid) : host; if (!target) return;
    const kinds = Object.keys(KINDS).filter(kindOn);
    let kind = kinds.indexOf('run') >= 0 ? 'run' : kinds[0];
    const have = new Set(linksOf(target).map(l => l.mod + '|' + l.id));
    const body = VN.sheet('Link a record', '<p class="vn-bs-p">“' + esc(firstLine(target.t).slice(0, 80)) + '”</p>'
      + '<div class="vn-bs-kinds" role="tablist">' + kinds.map(k => '<button type="button" data-kind="' + k + '" role="tab">' + esc(KINDS[k].many.charAt(0).toUpperCase() + KINDS[k].many.slice(1)) + '</button>').join('') + '</div>'
      + '<input type="search" class="vn-bs-bq" placeholder="Search" aria-label="Search">'
      + '<div class="vn-list vn-bs-blist"></div>');
    const list = body.querySelector('.vn-bs-blist'), q = body.querySelector('.vn-bs-bq');
    let rows = [];
    const draw = () => {
      $$('[data-kind]', body).forEach(b => { const o = b.getAttribute('data-kind') === kind; b.classList.toggle('on', o); b.setAttribute('aria-selected', String(o)); });
      const t = String(q.value || '').trim().toLowerCase();
      const hit = rows.filter(r => !t || (r.t + ' ' + (r.sub || '')).toLowerCase().indexOf(t) >= 0).slice(0, 80);
      list.innerHTML = hit.length ? hit.map(r => '<button type="button" class="vn-row vn-bs-who' + (have.has(kind + '|' + r.id) ? ' on' : '') + '" data-rid="' + esc(r.id) + '" data-rt="' + esc(r.t) + '"><span>' + esc(r.t) + '</span>' + (r.sub ? '<small>' + esc(r.sub) + '</small>' : '') + '</button>').join('')
        : '<p class="vn-bs-p">' + (rows.length ? 'Nothing matches that.' : 'No ' + KINDS[kind].many + ' yet.') + '</p>';
    };
    const load = () => {
      const K = KINDS[kind];
      if (!K.remote) { try { rows = K.list(); } catch(e){ rows = []; } draw(); return; }
      rows = []; list.innerHTML = '<p class="vn-bs-p">Loading…</p>';
      const k0 = kind;
      loadRemote(kind).then(r => { if (kind !== k0 || !body.isConnected) return; if (r === null) { list.innerHTML = '<p class="vn-bs-p">Couldn’t load them. Try again in a moment.</p>'; return; } rows = r; draw(); });
    };
    body.addEventListener('click', ev => {
      const k = ev.target.closest('[data-kind]'); if (k) { kind = k.getAttribute('data-kind'); load(); return; }
      const r = ev.target.closest('[data-rid]'); if (!r) return;
      try { VN.closeSheet(); } catch(e){}
      call('dumpLinkAdd', id, cid || '', { mod: kind, id: r.getAttribute('data-rid'), t: r.getAttribute('data-rt') });
      redrawGoal(id);
    });
    q.addEventListener('input', draw);
    if (!kinds.length) { list.innerHTML = '<p class="vn-bs-p">No modules to link to are switched on.</p>'; return; }
    load();
  }
  function linkMenuItems(id, cid){
    const host = goalOf(id), target = host && (cid ? (host.children || []).find(c => c && c.id === cid) : host); if (!target) return [];
    const out = [{ label: 'Link a record', run: () => linkPicker(id, cid) }];
    linksOf(target).forEach(l => out.push({ label: 'Unlink ' + String(linkInfo(l).name).slice(0, 34), run: () => { call('dumpLinkRemove', id, cid || '', l.mod, l.id); redrawGoal(id); } }));
    return out;
  }
  /* From other modules: which goals and tasks point at this record, and
     "Add to a goal" for it. Reads STATE.dump only; the add is dumpLinkAdd. */
  window.vnBsGoalsFor = function(kind, rid){
    const out = [];
    arr(S0().dump).forEach(i => {
      if (i.done) return;
      const hit = (x) => linksOf(x).some(l => l.mod === kind && l.id === String(rid));
      if (hit(i)) out.push({ id: i.id, t: firstLine(i.t), goal: isGroup(i) });
      else if (isGroup(i)) (i.children || []).filter(Boolean).forEach(c => { if (!c.done && hit(c)) out.push({ id: i.id, t: firstLine(i.t), task: firstLine(c.t), goal: true }); });
    });
    return out;
  };
  window.vnBsTrack = function(kind, rid, title){
    if (!KINDS[kind] || !rid) return;
    if (!title) { try { const L = !KINDS[kind].remote && KINDS[kind].list().find(x => x.id === String(rid)); if (L) title = L.t; } catch(e){} }
    const goals = data().goals;
    const rows = goals.map(g => '<button type="button" class="vn-row vn-bs-who" data-gid="' + esc(g.id) + '"><span>' + esc(g.t || 'Goal') + '</span><small>' + esc(goalWords(g)) + '</small></button>').join('');
    const body = VN.sheet('Add to a goal', '<p class="vn-bs-p">' + esc(KINDS[kind].label + ': ' + String(title || '').slice(0, 80)) + '</p>'
      + '<button type="button" class="vn-bs-kadd" data-newtask="1">+ Add a task for it</button>'   // Build 855
      + (rows ? '<h3 class="vn-bs-h">Or link it to a goal</h3><div class="vn-list">' + rows + '</div>' : '<p class="vn-bs-p">No open goals yet. Set one in Brainstorm first.</p>'));
    body.addEventListener('click', ev => {
      if (ev.target.closest('[data-newtask]')) { try { VN.closeSheet(); } catch(e){} setTimeout(() => addTaskSheet({ mod: kind, id: String(rid), t: String(title || '') }), 0); return; }
      const b = ev.target.closest('[data-gid]'); if (!b) return;
      try { VN.closeSheet(); } catch(e){}
      call('dumpLinkAdd', b.getAttribute('data-gid'), '', { mod: kind, id: String(rid), t: String(title || '') });
    });
  };
  window.vnBsOpenGoalFrom = function(id){ try { VN.closeSheet(); } catch(e){} call('dumpOpen'); setTimeout(() => { if (goalOf(id)) openGoal(id); }, 120); };

  /* ── Build 851: one goal, the same on a phone sheet and the desktop pane.
     Its date, whose it is and how far along; the next task with one black
     "Mark done"; every task flat (open first, done after), each with its
     own "…"; and what it links to. Each tap is the classic handler. */
  // A link as a small tappable line: "Production run · Antigone · Placed".
  const linkChip = (l) => { const i = linkInfo(l); if (!i) return ''; return '<button type="button" class="vn-bs-lchip' + (i.gone ? ' gone' : '') + '" data-lopen="' + esc(l.mod + '|' + l.id) + '">' + esc(linkWords(l)) + '</button>'; };
  function goalHtml(id, pane){
    const g = goalOf(id); if (!g) return '<p class="vn-bs-p">This goal is gone.</p>';
    const kids = (g.children || []).filter(Boolean);
    const open = kids.filter(c => !c.done), dn = kids.length - open.length;
    const du = daysUntil(g.due), late = du != null && du < 0 && !g.done;
    const whose = g.team ? (g.to ? 'Team · for ' + nameOf(g.to) : 'Team') : 'Mine';
    const when = g.done ? 'Finished' : g.due ? 'Due ' + shortDate(g.due) + (late ? ' · ' + dueWords(g.due) : '') : 'No date';
    const pct = kids.length ? Math.round(dn / kids.length * 100) : 0;
    let h = '';
    if (pane) h += '<div class="vn-bs-phead"><h2 class="vn-bs-ptitle">' + esc(g.t || 'Goal') + '</h2>'
      + '<button type="button" class="vn-dots" data-gdots="1" aria-label="Goal options" aria-haspopup="menu">…</button></div>';
    h += '<p class="vn-bs-gsub' + (late ? ' late' : '') + '">' + esc([when, whose, kids.length ? dn + ' of ' + kids.length + ' done' : 'No tasks yet'].join(' · ')) + '</p>'
      + '<i class="vn-bs-bar vn-bs-gbar' + (late ? ' late' : '') + '" aria-hidden="true"><i style="width:' + pct + '%"></i></i>';
    const nx = open[0];
    if (nx) h += '<div class="vn-bs-gnext"><div><span>Next</span><b>' + esc(nx.t || 'Untitled task') + '</b>'
      + (g.team && nx.to ? '<small>For ' + esc(nameOf(nx.to)) + '</small>' : '') + linksOf(nx).map(linkChip).join('') + '</div>'
      + '<button type="button" class="vn-pri" data-ktick="' + esc(nx.id) + '">Mark done</button></div>';
    else if (kids.length && !g.done) h += '<div class="vn-bs-gnext"><div><span>Every task is done</span><b>Finish the goal?</b></div><button type="button" class="vn-pri" data-gfinish="1">Mark goal done</button></div>';
    else if (!kids.length && kAdd !== id) h += '<div class="vn-bs-gnext"><div><span>No tasks yet</span><b>What’s the first thing to do?</b></div><button type="button" class="vn-pri" data-gadd="1">Add a task</button></div>';
    h += '<h3 class="vn-bs-h">Tasks</h3>';
    const row = (c) => (kEdit && kEdit.gid === id && kEdit.cid === c.id) ? editBox('kedit', c.id, 'Save', 'Cancel') : '<div class="vn-bs-krow vn-g-row' + (c.done ? ' done' : '') + '" data-cid="' + esc(c.id) + '">'
      + '<button type="button" class="vn-bs-tk' + (c.done ? ' on' : '') + '" data-ktick="' + esc(c.id) + '" aria-pressed="' + !!c.done + '" aria-label="' + (c.done ? 'Not done' : 'Mark done') + '"></button>'
      + '<span class="vn-bs-kt">' + esc(c.t || 'Untitled task') + (g.team && c.to ? '<small>For ' + esc(nameOf(c.to)) + '</small>' : '') + (c.work ? '<small>Enigma has finished work on this</small>' : '') + linksOf(c).map(linkChip).join('') + (dwWords(c) ? '<small>' + esc(dwWords(c)) + '</small>' : '') + '</span>'
      + '<button type="button" class="vn-bs-kdots" data-kdots="' + esc(c.id) + '" aria-label="Task options" aria-haspopup="menu">…</button></div>';
    h += kids.length ? '<div class="vn-bs-klist">' + open.concat(kids.filter(c => c.done)).map(row).join('') + '</div>' : '';
    h += kAdd === id ? editBox('kadd', '', 'Add', 'Done') : '<button type="button" class="vn-bs-kadd" data-gadd="1">+ Add a task</button>';
    // Build 853: what the goal links to, each with how it stands right now.
    const lrows = [];
    if (g.board && boardsOn()) lrows.push('<button type="button" class="vn-row vn-bs-link" data-gboard="1"><span>Board</span><b>' + esc(g.board.title || 'Board') + '</b><i aria-hidden="true">›</i></button>');
    linksOf(g).forEach(l => { const i = linkInfo(l); if (!i) return;
      lrows.push('<button type="button" class="vn-row vn-bs-link' + (i.gone ? ' gone' : '') + '" data-lopen="' + esc(l.mod + '|' + l.id) + '"><span>' + esc(i.K.label) + '</span><b>' + esc(i.name) + (i.status ? '<small>' + esc(i.status) + '</small>' : '') + '</b><i aria-hidden="true">›</i></button>'); });
    h += '<h3 class="vn-bs-h">Linked</h3>' + (lrows.length ? '<div class="vn-list">' + lrows.join('') + '</div>' : '<p class="vn-bs-p vn-bs-quiet">Link the styles, runs, buyers or posts this goal is about to see how each stands here.</p>')
      + (Object.keys(KINDS).some(kindOn) ? '<button type="button" class="vn-bs-kadd" data-glink="1">+ Link a record</button>' : '');
    return h;
  }
  function kMenu(btn, gid, cid){ const items = kMenuItems(gid, cid); if (items.length) VN.menu(btn, items); }
  function kMenuItems(gid, cid){
    const g = goalOf(gid), st = g && (g.children || []).find(c => c && c.id === cid); if (!st) return [];
    const close = () => { try { VN.closeSheet(); } catch(e){} };
    const items = [{ label: 'Edit task', run: () => startEdit(gid, cid) }];   // Build 864: in place, in the goal
    if (st.work) items.push({ label: 'See Enigma’s work', run: () => { close(); call('dumpWorkView', 'step', cid, gid); } });
    else if (!st.done) items.push({ label: 'Have Enigma do it', run: () => { close(); call('dumpDelegate', 'step', cid, gid); } });
    if (g.team) items.push({ label: st.to ? 'For ' + nameOf(st.to) + ': change' : 'Who is this task for?', run: () => assignSheet(gid, cid) });
    linkMenuItems(gid, cid).forEach(x => items.push(x));
    dwMenu(gid, cid, st, () => redrawGoal(gid)).forEach(x => items.push(x));   // Build 855
    items.push('-');
    items.push({ label: 'Delete task', danger: true, run: () => { call('dumpDeleteChild', gid, cid); redrawGoal(gid); } });
    return items;
  }
  /* Ticks change the row in place; the sheet or pane redraws from STATE. */
  let goalOpenId = null;
  function redrawGoal(id){
    const b = document.querySelector('.vn-sheet-body.vn-bs-gbody');
    if (b && goalOpenId === id) { if (goalOf(id)) b.innerHTML = goalHtml(id, false); else { try { VN.closeSheet(); } catch(e){} } }
    lastHome = ''; paint();
  }
  function goalClick(ev, id){
    const t = ev.target; if (!t || !t.closest) return false;
    const k = t.closest('[data-ktick]');
    if (k) { call('dumpToggleChild', id, k.getAttribute('data-ktick')); redrawGoal(id); return true; }
    const kd = t.closest('[data-kdots]');
    if (kd) { ev.stopPropagation(); if ($('.vn-menu')) { $$('.vn-menu').forEach(m => m.remove()); return true; } kMenu(kd, id, kd.getAttribute('data-kdots')); return true; }
    const lo = t.closest('[data-lopen]');
    if (lo) { const [m, rid] = lo.getAttribute('data-lopen').split('|'); openLink({ mod: m, id: rid }); return true; }
    if (t.closest('[data-glink]')) { linkPicker(id, ''); return true; }
    if (t.closest('[data-gfinish]')) { call('dumpToggle', id); redrawGoal(id); return true; }
    if (t.closest('[data-gadd]')) { startAdd(id); return true; }
    const eb = t.closest('[data-eb]');
    if (eb) { boxAct(id, eb.getAttribute('data-eb')); return true; }
    const gd = t.closest('[data-gdots]');
    if (gd) { ev.stopPropagation(); if ($('.vn-menu')) { $$('.vn-menu').forEach(m => m.remove()); return true; } VN.menu(gd, goalMenuItems(id)); return true; }
    if (t.closest('[data-gboard]')) { const g = goalOf(id); if (g && g.board) { try { VN.closeSheet(); } catch(e){} try { call('dumpClose'); } catch(e){} call('veniaOpenBoards', g.board.id); } return true; }
    return false;
  }
  // A board's "For goal" opens the goal here (the shell's boards:open-goal).
  window.vnBsOpenGoal = function(id){ if (on() && goalOf(id)) goalSheet(id); };
  function goalSheet(id){
    const g = goalOf(id); if (!g) return;
    goalOpenId = id;
    const body = VN.sheet(String(g.t || 'Goal'), goalHtml(id, false), { more: goalMenuItems(id), onClose: () => { goalOpenId = null; if (kAdd === id) kAdd = null; if (kEdit && kEdit.gid === id) kEdit = null; } });
    body.classList.add('vn-bs-gbody');
    body.addEventListener('click', ev => { goalClick(ev, id); });
    boxKeys(body, () => id);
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
  /* Build 851: an idea in Inbox opens the same sheet, with "Keep as a task"
     as its one button; every task can be added to a goal. */
  function taskSheet(id){
    const it = goalOf(id); if (!it || isGroup(it)) return;
    const close = () => { try { VN.closeSheet(); } catch(e){} };
    const run = (n, ...a) => () => { close(); call(n, ...a); };
    const due = it.done ? '' : dueWords(it.due);
    let body = '<p class="vn-bs-tfull">' + esc(String(it.t || '')) + '</p>';
    if (due) body += '<p class="vn-bs-tsub' + (daysUntil(it.due) < 0 ? ' late' : '') + '">' + esc(due) + '</p>';
    if (it.work) body += '<p class="vn-bs-tsub">Enigma has finished work on this.</p>';
    if (linksOf(it).length) body += '<div class="vn-bs-tlinks">' + linksOf(it).map(linkChip).join('') + '</div>';
    if (dwWords(it)) body += '<p class="vn-bs-tsub">' + esc(dwWords(it)) + '</p>';   // Build 855
    const more = [];
    more.push({ label: 'Edit', run: () => { close(); textSheet(id, 'Edit task'); } });   // Build 864
    if (!it.done) {
      more.push({ label: 'Add to a goal', run: () => goalPick(id) });
      more.push({ label: 'Make it a goal', run: run('dumpExpandItem', id) });
    }
    if (it.work) more.push({ label: 'See Enigma’s work', run: run('dumpWorkView', 'task', id, '') });
    else if (!it.done) more.push({ label: 'Have Enigma do it', run: run('dumpDelegate', 'task', id, '') });
    more.push({ label: it.img ? 'Remove photo' : 'Add photo', run: run(it.img ? 'dumpClearPhoto' : 'dumpAttachPhoto', id) });
    shareItems(id).forEach(x => more.push(x));
    linkMenuItems(id, '').forEach(x => more.push(x));
    dwMenu(id, '', it, () => { lastHome = ''; paint(); }).forEach(x => more.push(x));
    if (!it.done) {
      more.push('-');
      more.push({ label: 'Later: tomorrow', run: run('dumpSnooze', id, '1d') });
      more.push({ label: 'Later: next week', run: run('dumpSnooze', id, '1w') });
    }
    more.push('-');
    more.push({ label: 'Delete', danger: true, run: run('dumpDelete', id) });
    const title = String(it.t || 'Task').split('\n')[0];
    const action = { label: it.done ? 'Bring back' : 'Mark done', run: run('dumpToggle', id) };
    const b = VN.sheet(title.length > 40 ? title.slice(0, 38) + '…' : title, body, { action, more });
    b.addEventListener('click', ev => { const lo = ev.target.closest('[data-lopen]'); if (lo) { const [m, rid] = lo.getAttribute('data-lopen').split('|'); openLink({ mod: m, id: rid }); } });
  }
  /* Add a loose task (or an idea) to one of your open goals. */
  function goalPick(id){
    const it = goalOf(id); if (!it) return;
    const goals = data().goals;
    const rows = goals.map(g => '<button type="button" class="vn-row vn-bs-who" data-gid="' + esc(g.id) + '"><span>' + esc(g.t || 'Goal') + '</span><small>' + esc(goalWords(g)) + '</small></button>').join('');
    const body = VN.sheet('Add to a goal', '<p class="vn-bs-p">“' + esc(String(it.t || '').split('\n')[0].slice(0, 80)) + '”</p>'
      + (rows ? '<div class="vn-list">' + rows + '</div>' : '<p class="vn-bs-p">No open goals yet. Make one from the + Add button, or make this one a goal.</p>'));
    body.addEventListener('click', ev => {
      const b = ev.target.closest('[data-gid]'); if (!b) return;
      try { VN.closeSheet(); } catch(e){}
      call('dumpTaskToGoal', id, b.getAttribute('data-gid'));
    });
  }
  /* ── Build 933: one add line ───────────────────────────────────────────
     Keeter: "The whole Tracker -> Add -> Brainstorm -> Inbox needs sorting is
     all very confusing". So there is no Inbox step any more: you type a task
     in the line at the top of the list, press Return, and it is on the list,
     right there. The goal chip files it under a goal instead. Each add is
     Brainstorm's own dumpAddTask, one task at a time; nothing already saved
     changes. Writing several at once stays in "…" (the classic composer). */
  let addDraft = '', addGid = '', addHad = false;
  function addGoalName(){
    const g = addGid && goalOf(addGid);
    if (addGid && (!g || !isGroup(g) || g.done)) addGid = '';
    return addGid ? String(g.t || 'Goal').split('\n')[0] : '';
  }
  function addLineHtml(){
    const gn = addGoalName();
    return '<input type="text" class="vn-bs-addin" enterkeyhint="done" autocomplete="off" placeholder="' + (gn ? 'Add a task to this goal' : 'Add a task') + '" aria-label="Add a task">'
      + (data().goals.length || gn ? '<button type="button" class="vn-bs-addgoal' + (gn ? ' on' : '') + '" data-addgoal="1" aria-label="Choose a goal for it">' + esc(gn ? (gn.length > 22 ? gn.slice(0, 21) + '…' : gn) : 'Goal') + '</button>' : '')
      + '<button type="button" class="vn-pri vn-bs-addgo" data-addgo="1"' + (addDraft.trim() ? '' : ' hidden') + '>Add</button>';
  }
  function addSubmit(el){
    const t = String(el.value || '').trim(); if (!t) return;
    const gid = addGid;
    const r = window.dumpAddTask ? window.dumpAddTask({ t, gid: gid || undefined }) : null;
    if (!r) { try { VN.toast && VN.toast('Couldn’t add that. Try again.'); } catch(e){} return; }
    addDraft = '';
    if (window.showToast) { try { showToast(gid ? 'Added to “' + addGoalName() + '”' : 'Added', 'success'); } catch(e){} }
    // The classic list just redrew the sheet: draw the line again now and
    // keep the keyboard up for the next one.
    addHad = true; paint(); addFocus();
  }
  function paintAddLine(sc, D){
    if (scope === 'team') { const old = $(':scope > .vn-bs-addline', sc); if (old) old.remove(); return; }
    let al = $(':scope > .vn-bs-addline', sc);
    if (!al) {
      al = document.createElement('div'); al.className = 'vn-bs-addline';
      al.innerHTML = addLineHtml();
      const inp = $('.vn-bs-addin', al);
      inp.value = addDraft;
      inp.addEventListener('input', () => { addDraft = inp.value; const go = $('.vn-bs-addgo', al); if (go) go.hidden = !addDraft.trim(); });
      inp.addEventListener('focus', () => { addHad = true; });
      inp.addEventListener('blur', () => setTimeout(() => { if (inp.isConnected) addHad = false; }, 0));
      inp.addEventListener('keydown', ev => {
        if (ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); addSubmit(inp); }
        else if (ev.key === 'Escape') { inp.value = ''; addDraft = ''; inp.blur(); }
      });
      al.addEventListener('click', ev => {
        if (ev.target.closest('[data-addgo]')) { addSubmit(inp); return; }
        const gb = ev.target.closest('[data-addgoal]'); if (!gb) return;
        const items = [{ head: 'Add it to' }, { label: addGid ? 'No goal' : 'No goal ✓', run: () => { addGid = ''; redrawAddLine(); } }];
        data().goals.forEach(g => items.push({ label: String(g.t || 'Goal').split('\n')[0].slice(0, 60) + (g.id === addGid ? ' ✓' : ''), run: () => { addGid = g.id; redrawAddLine(); } }));
        if (VN.menu) VN.menu(gb, items);
      });
      const home = $(':scope > .vn-bs-home', sc), bar = $(':scope > .vn-bs-scope', sc);
      if (home) home.before(al); else if (bar) bar.after(al); else sc.insertBefore(al, sc.firstChild);
      // A redraw while you were typing: keep the words and the cursor.
      if (addHad) { try { inp.focus({ preventScroll: true }); const n = inp.value.length; inp.setSelectionRange(n, n); } catch(e){} }
    }
  }
  function redrawAddLine(){
    const sc = $('#dump-scroll', sheet() || document); if (!sc) return;
    const al = $(':scope > .vn-bs-addline', sc); if (al) al.remove();
    paintAddLine(sc, data()); addFocus();
  }
  function addFocus(){
    const s = sheet();
    if (!s) { call('dumpOpen'); setTimeout(addFocus, 120); return; }
    let inp = $('#dump-scroll > .vn-bs-addline .vn-bs-addin', s);
    if (!inp) { if (tab() !== 'goals') { call('dumpTab', 'inbox'); } paint(); inp = $('#dump-scroll > .vn-bs-addline .vn-bs-addin', s); }
    if (!inp) { call('dumpComposeOpen'); return; }   // the team list or the classic list: the composer instead
    addHad = true;
    try { inp.focus(); const n = inp.value.length; inp.setSelectionRange(n, n); } catch(e){}
  }
  VN.bsAddFocus = addFocus;
  /* Inbox: the ideas waiting to be sorted. Tap one to sort it. (Build 933:
     no longer reached; kept so nothing that still calls it breaks.) */
  function inboxSheet(){
    const list = data().inbox;
    if (!list.length) { try { VN.closeSheet(); } catch(e){} return; }
    const rows = list.map(i => '<button type="button" class="vn-row vn-bs-who" data-iid="' + esc(i.id) + '"><span>' + esc(String(i.t || '').split('\n')[0].slice(0, 90)) + '</span>'
      + (String(i.t || '').indexOf('\n') > 0 ? '<small>' + esc(String(i.t).split('\n').slice(1).join(' ').slice(0, 90)) + '</small>' : '') + '</button>').join('');
    const body = VN.sheet('Inbox', '<p class="vn-bs-p">' + list.length + (list.length === 1 ? ' idea' : ' ideas') + ' to sort. Tap one to keep it as a task, add it to a goal or make it a goal.</p><div class="vn-list">' + rows + '</div>');
    body.addEventListener('click', ev => { const b = ev.target.closest('[data-iid]'); if (b) taskSheet(b.getAttribute('data-iid')); });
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


  /* ── Build 855: tasks that know their record ─────────────────────────────
     1. Done when the record is done. A task linked to a run, an order, a
        pull, a post or a buyer can tick itself when that record gets there
        (run received, order shipped, pull back, post up, buyer a stockist).
        Off until you switch it on for that task. It ticks once: untick it
        and it stays open. The check runs when Brainstorm draws and a few
        seconds after the app opens (dumpAutoDone, classic).
     2. The pencil knows where you are. Open Brainstorm over a run, a style,
        a buyer, an order or a material and the top of the list offers "Add
        a task for it"; what you write in the composer is a task linked to
        it (✕ on the chip writes it unlinked).
     3. Every record's "Add to a goal" starts with "Add a task for it". */
  const DONE = {
    run:   { test: (po) => safeRun(po) === 'received', when: 'the run is received', did: 'the run was received' },
    order: { test: (o) => /^(shipped|delivered)$/.test(String(o.status || '')), when: 'the order ships', did: 'the order shipped' },
    pull:  { test: (p) => !!p.returnedAt || String(p.status || '') === 'returned', when: 'the pull is back', did: 'the pull came back' },
    post:  { test: (e) => !!e.publishedAt || String(e.status || '') === 'published', when: 'the post is up', did: 'the post went up' },
    buyer: { test: (b) => { let k = b.stage; try { if (typeof window.slBuyerStage === 'function') k = window.slBuyerStage(b); } catch(e){} try { if (typeof window.slStageKey === 'function') k = window.slStageKey(k); } catch(e){} return k === 'active'; },
             when: 'the buyer becomes a stockist', did: 'the buyer became a stockist' }
  };
  function dwLink(x){
    const k = x && x.doneWhen; if (!k) return null;
    const p = String(k).split('|'), m = p[0], id = p.slice(1).join('|');
    const l = linksOf(x).find(o => o.mod === m && o.id === id);
    return l && DONE[m] ? l : null;
  }
  const dwCan = (x) => linksOf(x).find(l => DONE[l.mod] && kindOn(l.mod)) || null;
  function dwWords(x){
    if (!x) return '';
    if (x.done && x.autoDoneAt) return 'Ticked by itself: ' + (x.autoDone || 'its record was done');
    const l = !x.done && dwLink(x); return l ? 'Ticks itself when ' + DONE[l.mod].when : '';
  }
  function dwMenu(id, cid, x, after){
    if (!x || x.done) return [];
    const go = (key) => () => { call('dumpSetDoneWhen', id, cid || '', key); if (after) after(); };
    if (dwLink(x)) return [{ label: 'Stop ticking it by itself', run: go('') }];
    const l = dwCan(x); if (!l) return [];
    return [{ label: 'Tick it when ' + DONE[l.mod].when, run: go(l.mod + '|' + l.id) }];
  }
  let sweptAt = 0;
  function sweepDone(force){
    if (!on() || !window.STATE || !Array.isArray(STATE.dump) || !fn('dumpAutoDone')) return;
    if (!force && Date.now() - sweptAt < 20000) return;
    sweptAt = Date.now();
    const hits = [];
    const check = (x, id, cid) => {
      if (!x || x.done || x.autoDoneAt) return;
      const l = dwLink(x); if (!l || !kindOn(l.mod)) return;
      let r = null; try { r = KINDS[l.mod].find(l.id); } catch(e){}
      if (!r) return;
      let ok = false; try { ok = !!DONE[l.mod].test(r); } catch(e){}
      if (ok) hits.push({ id, cid, why: DONE[l.mod].did, t: firstLine(x.t) });
    };
    STATE.dump.forEach(i => { if (!i || i.done) return; if (isGroup(i)) i.children.forEach(c => check(c, i.id, c && c.id)); else check(i, i.id, ''); });
    let n = 0;
    hits.forEach(h => { try { if (fn('dumpAutoDone')(h.id, h.cid, h.why)) n++; } catch(e){} });
    if (n) { try { showToast(n === 1 ? 'Ticked “' + hits[0].t.slice(0, 40) + '”: ' + hits[0].why : 'Ticked ' + n + ' tasks: their records are done', 'success'); } catch(e){} }
  }
  window.vnBsSweepDone = () => sweepDone(true);

  // Which record is on screen. Each opener notes what it opened; the newest
  // one that is still open is "here". Display state only, nothing is saved.
  const heres = [];
  function noteHere(kind, id, t, live){
    if (!KINDS[kind] || id == null || id === '') return;
    const i = heres.findIndex(h => h.kind === kind && h.id === String(id)); if (i >= 0) heres.splice(i, 1);
    heres.push({ kind, id: String(id), t: t || '', live });
    if (heres.length > 8) heres.shift();
  }
  const modalOpen = (mid) => () => { const m = document.getElementById(mid); return !!(m && m.classList.contains('open')); };
  function hereNow(){
    for (let i = heres.length - 1; i >= 0; i--) {
      const h = heres[i]; let ok = false; try { ok = !!h.live(h.id); } catch(e){}
      if (!ok || !kindOn(h.kind)) continue;
      let t = h.t; try { const L = KINDS[h.kind].list().find(x => x.id === h.id); if (L && L.t) t = L.t; } catch(e){}
      return { mod: h.kind, id: h.id, t: t || KINDS[h.kind].label };
    }
    return null;
  }
  // For a sheet drawn by the new design (Sourcing's material sheet): it is
  // "here" while that sheet is on the page.
  window.vnBsHere = function(kind, id, t, el){ noteHere(kind, id, t, () => !!(el && el.isConnected)); };
  function hookOpen(name, kind, live){
    const f = window[name]; if (typeof f !== 'function' || f.__vnBsHere) return;
    const w = function(){ const r = f.apply(this, arguments); try { noteHere(kind, arguments[0], '', live); } catch(e){} return r; };
    w.__vnBsHere = true; window[name] = w;
  }
  function hookHeres(){
    hookOpen('rsOpen', 'run', modalOpen('rs-modal'));
    hookOpen('openDp', 'style', (id) => { const p = document.getElementById('dpanel'); return !!(p && p.classList.contains('open')) && String((window.STATE || {}).currentStyleId) === id; });
    hookOpen('slOpenBuyerDetail', 'buyer', modalOpen('sl-acct-modal'));
    hookOpen('slOpenOrderDetail', 'order', modalOpen('sl-ord-modal'));
  }
  let capHere = null, capOff = false;   // the record Brainstorm was opened over
  function hookCapture(){
    const o = window.dumpOpen;
    if (typeof o === 'function' && !o.__vnBsCap) {
      const w = function(){ const was = !!sheet(); if (!was) { capHere = on() ? hereNow() : null; capOff = false; } return o.apply(this, arguments); };
      w.__vnBsCap = true; if (o.__vn) w.__vn = true; window.dumpOpen = w;
    }
    const c = window.dumpClose;
    if (typeof c === 'function' && !c.__vnBsCap) {
      const w = function(){ capHere = null; capOff = false; return c.apply(this, arguments); };
      w.__vnBsCap = true; if (c.__vn) w.__vn = true; window.dumpClose = w;
    }
    // What you write over a record is a task linked to it.
    const a = window.dumpAdd;
    if (typeof a === 'function' && !a.__vnBsCap) {
      const w = function(){
        const l = on() && !capOff ? capHere : null;
        const before = l ? new Set(arr(S0().dump).map(i => i && i.id)) : null;
        const r = a.apply(this, arguments);
        if (l) {
          const fresh = arr(S0().dump).filter(i => i && !before.has(i.id));
          fresh.forEach(i => { if (!isGroup(i)) delete i.inbox; call('dumpLinkAdd', i.id, '', l); });
        }
        return r;
      };
      w.__vnBsCap = true; window.dumpAdd = w;
    }
  }
  const linkName = (l) => (KINDS[l.mod] ? KINDS[l.mod].label : 'Record') + ' · ' + (l.t || '');
  function paintHereChip(s){
    const inp = $('#dump-input', s); if (!inp) return;
    let chip = $('.vn-bs-here', s);
    if (!capHere || capOff) { if (chip) chip.remove(); return; }
    const words = 'Links to ' + linkName(capHere);
    if (chip && chip.dataset.w === words) return;
    if (chip) chip.remove();
    chip = document.createElement('div'); chip.className = 'vn-bs-here'; chip.dataset.w = words;
    chip.innerHTML = '<span>' + esc(words) + '</span><button type="button" aria-label="Don’t link it">✕</button>';
    chip.querySelector('button').addEventListener('click', () => { capOff = true; chip.remove(); lastHome = ''; });
    inp.parentElement.insertBefore(chip, inp);
  }
  // One task, written in a sheet: its words, which goal (or none), a date,
  // and for a run, order, pull, post or buyer whether it ticks itself.
  function addTaskSheet(link, gid0){
    const goals = data().goals;
    let gid = gid0 && goals.some(g => g.id === gid0) ? gid0 : '';
    const dw = link && DONE[link.mod];
    const html = (link ? '<p class="vn-bs-p">' + esc(linkName(link)) + '</p>' : '')
      + '<label class="vn-bs-fl">Task<input class="vn-bs-in vn-bs-at" placeholder="What needs doing?"></label>'
      + '<label class="vn-bs-fl">Due (optional)<input class="vn-bs-in vn-bs-ad" type="date"></label>'
      + (dw ? '<label class="vn-bs-sw"><input type="checkbox" class="vn-bs-adw"><span>Tick it when ' + esc(dw.when) + '</span></label>' : '')
      + '<h3 class="vn-bs-h">Goal</h3><div class="vn-list vn-bs-agl">'
      + '<button type="button" class="vn-row vn-bs-who" data-ag=""><span>No goal, a task on its own</span></button>'
      + goals.map(g => '<button type="button" class="vn-row vn-bs-who" data-ag="' + esc(g.id) + '"><span>' + esc(g.t || 'Goal') + '</span><small>' + esc(goalWords(g)) + '</small></button>').join('') + '</div>';
    let body = null;
    const mark = () => { if (body) $$('[data-ag]', body).forEach(b => b.classList.toggle('on', b.getAttribute('data-ag') === gid)); };
    const save = () => {
      const t = String(($('.vn-bs-at', body) || {}).value || '').trim(); if (!t) { try { showToast('Give the task a few words'); } catch(e){} return; }
      const f = fn('dumpAddTask'); if (!f) return;
      const r = f({ t, gid, due: ($('.vn-bs-ad', body) || {}).value || '', link: link || null, doneWhen: !!($('.vn-bs-adw', body) || {}).checked });
      if (!r) { try { showToast('That task didn’t save'); } catch(e){} return; }
      try { VN.closeSheet(); } catch(e){}
      try { showToast(gid ? 'Added to the goal' : 'Task added', 'success'); } catch(e){}
      lastHome = ''; if (gid) redrawGoal(gid); else paint();
    };
    body = VN.sheet('Add a task', html, { action: { label: 'Add', run: save } });
    if (!body) return;
    mark();
    body.addEventListener('click', ev => { const b = ev.target.closest('[data-ag]'); if (b) { gid = b.getAttribute('data-ag'); mark(); } });
    const inp = $('.vn-bs-at', body); if (inp) { inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); save(); } }); setTimeout(() => { try { inp.focus(); } catch(e){} }, 60); }
  }
  window.vnBsAddTaskFor = function(kind, rid, title){ if (!KINDS[kind] || !rid) return; addTaskSheet({ mod: kind, id: String(rid), t: String(title || '') }); };


  /* ── Build 867: Brainstorm's lists use the shared gestures (gestures.js) ─
     The same as every list in coreOS: hold for the row's menu, hold and move
     to reorder, swipe right for done, swipe left for Later, and drop a loose
     task on a goal to add it there. No swipe deletes; Delete is in the hold
     menu with Undo. Each act is the classic setter its button uses. */
  const coarse = () => !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  const inBs = (el) => !!(el && el.closest && el.closest('#dump-sheet, .vn-sheet-body.vn-bs-gbody'));
  function looseMenu(id){
    const it = goalOf(id); if (!it) return [];
    if (isGroup(it)) return goalMenuItems(id);
    const close = () => { try { VN.closeSheet(); } catch(e){} };
    const back = () => { lastHome = ''; paint(); };
    if (it.done) return [
      { label: 'Bring back', run: () => { call('dumpToggle', id); back(); } },
      '-', { label: 'Delete', danger: true, run: () => { call('dumpDelete', id); back(); } }];
    return [
      { label: 'Edit', run: () => { close(); textSheet(id, 'Edit task'); } },
      { label: 'Set a date', run: () => { close(); dateSheet(id); } },
      { label: 'Add to a goal', run: () => goalPick(id) },
      { label: 'Later: tomorrow', run: () => { call('dumpSwipeLater', id); back(); } },
      '-', { label: 'Delete', danger: true, run: () => { call('dumpDelete', id); back(); } }];
  }
  const goalIdOf = (r) => { const p = r.closest('.vn-bs-pane[data-pane]'); return p ? p.getAttribute('data-pane') : goalOpenId; };
  function wireGestures(){
    const G = VN.gestures; if (!G || wireGestures.done) return; wireGestures.done = true;
    // Goals on the home list.
    G.register({
      row: el => { const r = el.closest('.vn-bs-home .vn-bs-grow[data-goal]'); return inBs(r) ? r : null; },
      id: r => r.getAttribute('data-goal'),
      menu: r => goalMenuItems(r.getAttribute('data-goal')),
      list: r => r.closest('.vn-bs-glist'),
      rows: L => $$(':scope > .vn-bs-grow[data-goal]', L),
      onReorder: (r, ids) => { call('dumpOrder', ids); lastHome = ''; paint(); }
    });
    // Loose tasks on the home list.
    G.register({
      row: el => { const r = el.closest('.vn-bs-home .vn-bs-trow[data-tid]'); return inBs(r) ? r : null; },
      ignore: '.vn-bs-tk, .vn-bs-wake',   // Build 871: the tick circle keeps its own tap
      ok: r => !r.closest('[data-list="later"]'),
      id: r => r.getAttribute('data-tid'),
      menu: r => looseMenu(r.getAttribute('data-tid')),
      swipe: r => { const it = goalOf(r.getAttribute('data-tid')); return it && !it.done && !isGroup(it) && r.closest('[data-list="week"], [data-list="other"]') ? { right: 'Done', left: 'Later' } : null; },
      onSwipe: (r, dir) => { const id = r.getAttribute('data-tid'); call(dir === 'right' ? 'dumpSwipeDone' : 'dumpSwipeLater', id, ''); lastHome = ''; paint(); },
      list: r => r.closest('.vn-bs-tlist[data-list="other"]'),
      rows: L => $$(':scope > .vn-bs-trow[data-tid]', L),
      onReorder: (r, ids) => { call('dumpOrder', ids); lastHome = ''; paint(); },
      drop: (el, r) => { const it = goalOf(r.getAttribute('data-tid')); if (!it || it.done || isGroup(it)) return null; const gr = el && el.closest && el.closest('.vn-bs-home .vn-bs-grow[data-goal]'); return gr || null; },
      onDrop: (r, t) => { call('dumpTaskToGoal', r.getAttribute('data-tid'), t.getAttribute('data-goal')); lastHome = ''; paint(); }
    });
    // A goal's tasks, in its sheet or the desktop pane.
    G.register({
      row: el => { const r = el.closest('.vn-bs-krow[data-cid]'); return r && (r.closest('.vn-sheet-body.vn-bs-gbody') || r.closest('#dump-sheet .vn-bs-pane[data-pane]')) ? r : null; },
      ignore: '.vn-bs-tk, .vn-bs-kdots, .vn-bs-lchip',   // Build 871: these keep their own taps
      id: r => r.getAttribute('data-cid'),
      menu: r => kMenuItems(goalIdOf(r), r.getAttribute('data-cid')),
      swipe: r => r.classList.contains('done') ? null : { right: 'Done' },
      onSwipe: (r, dir) => { const gid = goalIdOf(r); if (dir === 'right') call('dumpSwipeDone', gid, r.getAttribute('data-cid')); redrawGoal(gid); },
      list: r => r.classList.contains('done') ? null : r.closest('.vn-bs-klist'),
      rows: L => $$(':scope > .vn-bs-krow[data-cid]:not(.done)', L),
      onReorder: (r, ids) => { const gid = goalIdOf(r); call('dumpOrderChildren', gid, ids); redrawGoal(gid); }
    });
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

  /* ── Build 851: the home list ─────────────────────────────────────────────
     One list, top to bottom: Next up; Inbox (only when ideas wait); Goals,
     dated ones soonest first; This week (loose tasks due within seven days
     or late); then one row each for tasks with no date, Later and Done.
     On a wide screen the goal you tap opens on the right instead of in a
     sheet. The classic list stays in the page, hidden, and comes back for
     typing, adding tasks and reordering (Edit or reorder tasks, Done to
     return). Reads only: every tap is a classic handler. */
  let homeOpen = { nodate: false, later: false, done: false }, homeSel = null, lastHome = '', homeTop = 0, planOK = false, bouncing = false;
  const wide = () => { const s = sheet(); return !!s && s.clientWidth >= 900; };
  function openGoal(id){
    if (wide() && $('.vn-bs-home', sheet() || document)) { homeSel = id; lastHome = ''; paint(); return; }
    goalSheet(id);
  }
  const firstLine = (t) => String(t || '').split('\n')[0];
  function goalRow(g){
    const kids = (g.children || []).filter(Boolean), dn = kids.filter(c => c.done).length;
    const du = daysUntil(g.due), late = du != null && du < 0;
    const sub = [g.due ? (late ? dueWords(g.due) : 'due ' + shortDate(g.due)) : 'no date yet', kids.length ? dn + ' of ' + kids.length + ' done' : 'no tasks yet'].join(' · ');
    const chips = [];
    if (g.team) chips.push(g.to ? 'Team · for ' + nameOf(g.to) : 'Team');
    if (g.board && boardsOn()) chips.push('Board');
    linkCounts(g).forEach(c => chips.push(c));
    return '<button type="button" class="vn-bs-grow vn-g-row' + (homeSel === g.id && wide() ? ' sel' : '') + '" data-goal="' + esc(g.id) + '">'
      + '<b>' + esc(g.t || 'Goal') + '</b><small class="' + (late ? 'late' : '') + '">' + esc(sub) + '</small>'
      + '<i class="vn-bs-bar' + (late ? ' late' : '') + '" aria-hidden="true"><i style="width:' + (kids.length ? Math.round(dn / kids.length * 100) : 0) + '%"></i></i>'
      + (chips.length ? '<span class="vn-bs-chips">' + chips.map(c => '<span class="vn-bs-chip">' + esc(c) + '</span>').join('') + '</span>' : '') + '</button>';
  }
  function taskRow(i, opts){
    opts = opts || {};
    const du = daysUntil(i.due), late = du != null && du < 0 && !i.done;
    const bits = [];
    if (opts.wake) bits.push('until ' + shortDate(String(i.snooze).slice(0, 10)));
    else if (!i.done && i.due) bits.push(dueWords(i.due));
    if (i.team) bits.push(i.to ? 'for ' + nameOf(i.to) : 'team');
    if (i.work) bits.push('Enigma’s work ready');
    const l0 = linksOf(i)[0]; if (l0 && !opts.wake) bits.push(linkWords(l0));
    const tick = isGroup(i) || opts.wake ? '' : '<button type="button" class="vn-bs-tk' + (i.done ? ' on' : '') + '" data-tick="' + esc(i.id) + '" aria-pressed="' + !!i.done + '" aria-label="' + (i.done ? 'Not done' : 'Mark done') + '"></button>';
    return '<div class="vn-bs-trow vn-g-row' + (i.done ? ' done' : '') + '" data-tid="' + esc(i.id) + '">' + tick
      + '<button type="button" class="vn-bs-tt" data-task="' + esc(i.id) + '"><span>' + esc(firstLine(i.t) || (isGroup(i) ? 'Goal' : 'Task')) + '</span>'
      + (bits.length ? '<small class="' + (late ? 'late' : '') + '">' + esc((isGroup(i) ? 'Goal · ' : '') + bits.join(' · ')) + '</small>' : (isGroup(i) ? '<small>Goal</small>' : '')) + '</button>'
      + (opts.wake ? '<button type="button" class="vn-bs-wake" data-wake="' + esc(i.id) + '">Bring back</button>' : '') + '</div>';
  }
  function moreRow(key, label, n){
    return '<button type="button" class="vn-bs-more" data-more="' + key + '" aria-expanded="' + !!homeOpen[key] + '"><span>' + esc(label) + '</span><small>' + n + '</small><i aria-hidden="true">' + (homeOpen[key] ? '⌃' : '⌄') + '</i></button>';
  }
  function homeHtml(D){
    if (scope === 'team' && !D.all.length) return TEAM_EMPTY;
    if (!D.all.length && !D.fromToday) return START;
    const byDue = (a, b) => { const x = daysUntil(a.due), y = daysUntil(b.due); return (x == null ? 1e6 : x) - (y == null ? 1e6 : y); };
    // Build 867: goals keep your own order (hold and drag to change it).
    const goals = D.goals.slice();
    const week = D.tasks.filter(i => { const d = daysUntil(i.due); return d != null && d <= 7; }).sort(byDue);
    const nodate = D.tasks.filter(i => { const d = daysUntil(i.due); return d == null || d > 7; });
    const two = wide();
    if (two && (!homeSel || !goals.some(g => g.id === homeSel))) {
      const nx = nextList(D).find(x => x.goal);
      homeSel = nx ? nx.id : (goals[0] ? goals[0].id : null);
    }
    let L = topHtml(D);
    if (capHere && !capOff) L = '<button type="button" class="vn-bs-hererow" data-here="1"><span>' + esc(linkName(capHere)) + '</span><b>+ Add a task for it</b></button>' + L;   // Build 855
    if (goals.length) L += '<h3 class="vn-bs-h">Goals</h3><div class="vn-bs-glist">' + goals.map(goalRow).join('') + '</div>';
    if (week.length) L += '<h3 class="vn-bs-h">This week</h3><div class="vn-bs-tlist" data-list="week">' + week.map(i => taskRow(i)).join('') + '</div>';
    const rest = [];
    if (nodate.length) rest.push(moreRow('nodate', week.length ? 'Other tasks' : 'Tasks', nodate.length) + (homeOpen.nodate ? '<div class="vn-bs-tlist" data-list="other">' + nodate.map(i => taskRow(i)).join('') + '</div>' : ''));
    if (D.laterList.length) rest.push(moreRow('later', 'Later', D.laterList.length) + (homeOpen.later ? '<div class="vn-bs-tlist" data-list="later">' + D.laterList.map(i => taskRow(i, { wake: true })).join('') + '</div>' : ''));
    if (D.doneList.length) {
      const dl = D.doneList.slice().sort((a, b) => String(b.doneAt || '').localeCompare(String(a.doneAt || ''))).slice(0, 40);
      rest.push(moreRow('done', 'Done', D.doneList.length) + (homeOpen.done ? '<div class="vn-bs-tlist" data-list="done">' + dl.map(i => taskRow(i)).join('') + '</div>' : ''));
    }
    if (rest.length) L += '<div class="vn-bs-rest">' + rest.join('') + '</div>';
    if (!two) return L;
    const R = homeSel ? '<div class="vn-bs-pane" data-pane="' + esc(homeSel) + '">' + goalHtml(homeSel, true) + '</div>'
      : '<div class="vn-bs-pane vn-bs-pane-empty"><p class="vn-bs-p">Pick a goal to see its tasks here.</p></div>';
    return '<div class="vn-bs-two"><div class="vn-bs-lcol">' + L + '</div>' + R + '</div>';
  }
  function onHomeClick(ev){
    const t = ev.target; if (!t || !t.closest) return;
    const pane = t.closest('.vn-bs-pane[data-pane]');
    if (pane) { goalClick(ev, pane.getAttribute('data-pane')); return; }
    if (t.closest('.vn-bs-next button[data-act], .vn-bs-start button[data-act]')) { onTopClick(ev); return; }
    const gr = t.closest('[data-goal]'); if (gr) { openGoal(gr.getAttribute('data-goal')); return; }
    const tk = t.closest('[data-tick]'); if (tk) { call('dumpToggle', tk.getAttribute('data-tick')); return; }
    const wk = t.closest('[data-wake]'); if (wk) { call('dumpWake', wk.getAttribute('data-wake')); return; }
    const tt = t.closest('[data-task]');
    if (tt) { const it = goalOf(tt.getAttribute('data-task')); if (it) { if (isGroup(it)) openGoal(it.id); else taskSheet(it.id); } return; }
    if (t.closest('[data-inbox]')) { inboxSheet(); return; }
    if (t.closest('[data-here]') && capHere) { addTaskSheet(capHere); return; }
    const mo = t.closest('[data-more]');
    if (mo) { const k = mo.getAttribute('data-more'); homeOpen[k] = !homeOpen[k]; lastHome = ''; paint(); }
  }
  function paintHome(s, sc, D){
    paintAddLine(sc, D);
    let home = $(':scope > .vn-bs-home', sc);
    if (!home) {
      home = document.createElement('div'); home.className = 'vn-bs-home';
      home.addEventListener('click', onHomeClick);
      boxKeys(home, (ev) => { const p = ev.target.closest('.vn-bs-pane[data-pane]'); return p ? p.getAttribute('data-pane') : null; });
      const bar = $(':scope > .vn-bs-scope', sc), al = $(':scope > .vn-bs-addline', sc);
      if (al) al.after(home); else if (bar) bar.after(home); else sc.insertBefore(home, sc.firstChild);
      lastHome = '';
    }
    if (!sc.__vnBsScroll) { sc.__vnBsScroll = 1; sc.addEventListener('scroll', () => { if (s.classList.contains('vn-bs-homeon')) homeTop = sc.scrollTop; }, { passive: true }); }
    const h = homeHtml(D);
    const fresh = h !== lastHome || !home.firstChild;
    const typing = fresh && !!(document.activeElement && home.contains(document.activeElement) && document.activeElement.classList.contains('vn-bs-ein'));
    if (fresh) { home.innerHTML = h; lastHome = h; if (typing) focusBox(); }
    if (Math.abs(sc.scrollTop - homeTop) > 1) { sc.style.scrollBehavior = 'auto'; sc.scrollTop = homeTop; sc.style.scrollBehavior = ''; }
  }
  /* Plan my day now starts on Today (Build 851): it opens Brainstorm's day
     planner, the one way into the Plan tab. Goals takes you back. */
  window.vnBsPlanDay = function(){
    planOK = true;
    call('dumpOpen'); call('dumpPlanView', 'today'); call('dumpTab', 'plan');
  };

  function paint(){
    const s = sheet();
    if (!s || !on() || s.hasAttribute('data-solo')) return;
    if (VN.gestures && VN.gestures.later && VN.gestures.later(paint)) return;   // Build 871: not mid-drag
    const t = tab();
    // Canvas is gone and Plan opens only from Today: anything else lands on the home list.
    if ((t === 'map' || (t === 'plan' && !planOK)) && !bouncing) { bouncing = true; try { call('dumpTab', 'inbox'); } finally { bouncing = false; } return; }
    if (t === 'goals') planOK = false;
    if (s.classList.contains('vn-bs-plan') !== (t === 'plan')) s.classList.toggle('vn-bs-plan', t === 'plan');
    if (s.dataset.vnBs !== t) s.dataset.vnBs = t;
    if (t === 'write') { paintWords(s); paintHereChip(s); paintMic(s); return; }
    paintMic(s);
    if (t === 'goals') sweepDone(false);   // Build 855
    paintHead(s);
    paintWords(s);
    const sc = $('#dump-scroll', s); if (!sc) return;
    let top = $(':scope > .vn-bs-top', sc);
    if (t === 'plan') paintPlanHint(sc);
    if (t !== 'goals') { if (top) top.remove(); if (s.classList.contains('vn-bs-homeon')) s.classList.remove('vn-bs-homeon'); return; }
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
    // Home list, or the classic list while you type, add tasks or reorder.
    const editing = !!$('#dump-edit-input, #dump-child-edit, #dump-scroll .dump-row textarea', s);
    if (untilEdit) { if (editing) sawEdit = true; else if (sawEdit || Date.now() - untilAt > 1500) { untilEdit = false; sawEdit = false; } }
    const classic = inPlace || untilEdit || editing || reorderOn();
    if (s.classList.contains('vn-bs-homeon') === classic) s.classList.toggle('vn-bs-homeon', !classic);
    const cap = $$('div[onclick^="dumpComposeOpen"]', s).find(x => !x.closest('#dump-scroll'));
    const capBox = cap && cap.parentElement && cap.parentElement.parentElement;
    if (capBox && capBox !== s && capBox.classList.contains('vn-bs-off') === classic) capBox.classList.toggle('vn-bs-off', !classic);
    let ipb = $(':scope > .vn-bs-inplace', sc);
    if (classic && (inPlace || reorderOn())) {
      if (!ipb) {
        ipb = document.createElement('div'); ipb.className = 'vn-bs-inplace';
        ipb.innerHTML = '<span>' + (reorderOn() ? 'Drag goals by their handles' : 'Drag tasks by their handles to reorder them') + '</span><button type="button" class="vn-pri">Done</button>';
        ipb.querySelector('button').addEventListener('click', () => { inPlace = false; const sh = sheet(); if (sh) sh.classList.remove('vn-bs-reorder'); paint(); });
        sc.insertBefore(ipb, sc.firstChild);
      }
    } else if (ipb) ipb.remove();
    if (!classic) { if (top) top.remove(); paintHome(s, sc, D); return; }
    const home = $(':scope > .vn-bs-home', sc); if (home) home.remove();
    const al = $(':scope > .vn-bs-addline', sc); if (al) al.remove();
    lastHome = '';
    if (top) top.remove();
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
    hookHeres(); hookCapture(); wireGestures();
    setTimeout(() => { hookHeres(); hookCapture(); wireGestures(); }, 1500);   // openers defined later still get noted
    setTimeout(() => sweepDone(true), 6000);
    new MutationObserver(attach).observe(document.body, { childList: true });
    attach();
  }
  if (document.body) boot(); else document.addEventListener('DOMContentLoaded', boot);
})();
