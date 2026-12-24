/* VENIA OS, next design (Build 756): Today ('cp').
   One list of what needs you, one count everywhere.
   Build 775 ("Today, refined"): one headline for the day (the date, then
   "N things need you, M overdue"), the urgent rows in one list ordered by how
   late they are (the module named in the row, not repeated as a caption), then
   "Coming up": dated records of the next weeks read from STATE (follow-ups,
   orders, pulls, runs, posts, goals), each opening its record with the app's
   own opener. Module rows carry their badge only (no "4 need you" a second
   time) and sit as two-column tiles on a phone. Rows carry the classic row's
   key (data-k) and "Open in ..." arms the classic Back to Today with it, so a
   row handled elsewhere comes back to Today on its own.

   Reads only. The rows are the ones the classic Today already worked out
   (window.__todayItems from buildTodayFocus: done, dropped and snoozed rows
   left out). Nothing here writes STATE, calls save() or keeps storage; every
   button calls the exact handler the classic Today row calls for the same
   button (todayDone, todaySnoozePick, todayDrop, todayAssign, todaySheetOpen,
   todayTaskSubmit, rsOpen, ppGo, the row's own act...), so each write is the
   classic one.

   The one count: a row "needs you" when the classic list marks it urgent
   (pri 'high'). The headline, the list's first section and the module tiles'
   red badges all count those same rows, so they always agree. Production runs
   are one row per run: the classic per-run "what's missing" rows and the
   season plan's summary row become rows for the runs themselves, with their
   gaps inside the run's sheet; a plan run that can't make its delivery is
   urgent, as the summary row was. Setup rows stay off the list (the Settings
   tile says "to set up"), as in the classic Today.

   The classic Today stays in the page (hidden under html.vn-on), still
   rendered by the app; its tiles are clicked for navigation. */
(function(){
  'use strict';
  const VN = window.VN;
  if (!VN || VN.mods.cp) return;
  const esc = VN.esc, $ = VN.$, $$ = VN.$$;

  /* ── styles (scoped under html.vn-on; injected so no loader change is needed) */
  const CSS = `
html.vn-on #cp-screen-cp .cpl{ padding:0 !important; max-width:none !important; }
html.vn-on #cp-screen-cp .cpl > :not(.vn-today){ display:none !important; }
html.vn-on[data-vn-screen="cp"] #vci-pill{ display:none !important; }
.vn-today{ box-sizing:border-box; width:100%; min-width:0; flex:1 1 auto; align-self:stretch; padding:20px var(--vn-gutter, 32px) 140px; color:var(--ink,#000); font-family:inherit; }
.vn-td-bar{ display:flex; align-items:center; gap:10px; min-height:46px; }
.vn-td-bar .vn-title{ flex:1 1 auto; }
.vn-td-bar .vn-pri{ white-space:nowrap; }
.vn-td-sub{ font-size:13px; color:var(--vn-grey,#6b6b6b); margin-top:2px; letter-spacing:0; text-transform:none; }
.vn-td-head{ font-size:20px; font-weight:600; margin:22px 0 4px; letter-spacing:-.015em; line-height:1.3; }
.vn-td-head span{ color:var(--vn-grey,#6b6b6b); font-weight:400; }
/* section captions, as Sales has them: 17 semibold, a grey note at the right */
.vn-td-sec{ display:flex; justify-content:space-between; align-items:baseline; gap:10px; font-size:17px; font-weight:600; color:var(--vn-ink,#000);
  letter-spacing:-.01em; line-height:1.3; margin:28px 2px 8px; text-transform:none; }
.vn-td-sec span{ font-size:13px; font-weight:400; color:var(--vn-grey,#6b6b6b); letter-spacing:0; }
.vn-td-head + .vn-td-sec{ margin-top:18px; }
.vn-td-list{ background:var(--vn-fill,#f5f5f3); border-radius:var(--vn-r,12px); overflow:hidden; }
.vn-td-row{ display:flex; align-items:center; justify-content:flex-start; gap:12px; width:100%; padding:11px 14px; border:0; border-bottom:1px solid var(--vn-line,#e6e6e3);
  background:none; font:inherit; color:inherit; text-align:left; cursor:pointer; letter-spacing:0; text-transform:none; min-height:52px; box-sizing:border-box; }
.vn-td-row:last-child{ border-bottom:0; }
.vn-td-row:hover{ background:var(--vn-fill-hover,#efefec); }
.vn-td-row:focus-visible{ outline:2px solid #000; outline-offset:-2px; }
.vn-td-ic{ flex:none; width:30px; height:30px; border-radius:8px; background:#fff; display:inline-flex; align-items:center; justify-content:center; color:#111; }
.vn-td-ic svg{ width:18px; height:18px; }
.vn-td-ic.vn-claude{ background:#000; color:#fff; font-size:15px; }
.vn-td-b{ flex:1 1 auto; min-width:0; display:block; }
.vn-td-t{ display:block; font-size:15px; font-weight:500; line-height:1.3; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.vn-td-m{ display:block; font-size:13px; color:var(--vn-grey,#6b6b6b); margin-top:2px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.vn-td-m:empty{ display:none; }
.vn-td-w{ flex:none; font-size:13px; color:var(--vn-grey,#6b6b6b); white-space:nowrap; max-width:40%; overflow:hidden; text-overflow:ellipsis; }
.vn-td-w.hot, .vn-td-wm.hot{ color:var(--vn-red,#c8102e); }
.vn-td-wm{ display:none; }
.vn-td-chev{ flex:none; color:#b5b5b5; font-size:18px; line-height:1; }
.vn-td-gh{ display:flex; justify-content:space-between; align-items:baseline; font-size:13px; font-weight:600; color:var(--vn-grey,#6b6b6b); margin:18px 2px 7px; }
.vn-td-sec + .vn-td-gh{ margin-top:4px; }
.vn-td-gh span{ font-weight:400; }
.vn-td-gh + .vn-td-list{ margin-top:0; }
/* "N more on your list": a row of the list, not a loose link */
.vn-td-more{ display:flex; align-items:center; gap:12px; width:100%; margin:12px 0 0; border:0; border-radius:12px; background:#f5f5f3; padding:0 14px; min-height:48px;
  font:500 15px/1.3 inherit; font-family:inherit; color:#000; cursor:pointer; text-transform:none; letter-spacing:0; text-align:left; box-sizing:border-box; }
.vn-td-more:hover{ background:#efefec; }
.vn-td-more > span:first-child{ flex:1 1 auto; }
.vn-td-more .vn-td-mc{ color:#6b6b6b; font-weight:400; font-size:13px; }
.vn-td-gmore{ display:block; width:100%; border:0; border-top:1px solid #e6e6e3; background:none; padding:12px 14px; text-align:left; font:500 14px inherit;
  font-family:inherit; color:#000; cursor:pointer; text-transform:none; letter-spacing:0; min-height:44px; }
.vn-td-gmore:hover{ background:#efefec; }
/* Modules: one grouped list per group, three columns on a desktop */
.vn-td-mods{ margin-top:34px; }
.vn-td-mods > .vn-td-sec{ margin-top:0; }
.vn-td-cols{ display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:0 16px; align-items:start; }
.vn-td-mrow .vn-td-t{ font-size:15px; }
.vn-td-mrow .vn-td-m{ white-space:nowrap; }
.vn-td-bdg{ flex:none; min-width:22px; height:22px; border-radius:11px; background:#c8102e; color:#fff; font-size:12px;
  font-weight:600; display:inline-flex; align-items:center; justify-content:center; padding:0 7px; box-sizing:border-box; }
/* first run and hidden modules (Build 761) */
.vn-td-setup{ margin-top:14px; }
.vn-td-gh + .vn-td-setup{ margin-top:0; }
html.vn-on .vn-td-hidcol{ display:none !important; }
.vn-td-moremods{ display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:0 16px; margin-top:6px; }
/* Build 1000: the one cash line under the headline: quiet, one tap to Money's cash calendar */
.vn-td-cash{ display:flex; align-items:center; gap:8px; width:100%; min-height:44px; margin:6px 0 0; padding:0 2px; border:0; background:none; font:inherit; color:var(--vn-ink,#000);
  cursor:pointer; text-align:left; text-transform:none; letter-spacing:0; box-sizing:border-box; }
.vn-td-cash:focus-visible{ outline:2px solid #000; outline-offset:2px; border-radius:8px; }
.vn-td-cash-b{ flex:1 1 auto; min-width:0; display:flex; align-items:baseline; gap:8px; }
.vn-td-cash-t{ flex:none; font-size:15px; font-weight:500; }
.vn-td-cash.bad .vn-td-cash-t{ color:var(--vn-red,#c8102e); }
.vn-td-cash-s{ flex:1 1 auto; min-width:0; font-size:13px; color:var(--vn-grey,#6b6b6b); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
@media (max-width:680px){ .vn-td-cash{ padding:4px 2px; } .vn-td-cash-b{ flex-direction:column; gap:2px; } .vn-td-cash-t{ flex:none; } }
/* sheets */
.vn-td-sh p{ margin:0 0 12px; font-size:15px; line-height:1.45; color:#222; }
.vn-td-sh .vn-td-k{ font-size:13px; color:#6b6b6b; margin:0 0 6px; }
.vn-td-sh ul{ margin:0 0 14px; padding:0; list-style:none; background:#f5f5f3; border-radius:12px; }
.vn-td-sh li{ padding:12px 14px; border-bottom:1px solid #e6e6e3; font-size:15px; }
.vn-td-sh li:last-child{ border-bottom:0; }
.vn-td-acts{ display:flex; flex-wrap:wrap; gap:8px; margin-top:6px; }
.vn-td-acts:empty{ display:none; }
.vn-td-btn{ border:1px solid #d6d6d6; background:#fff; color:#000; border-radius:999px; padding:9px 15px; font:500 14px/1.2 inherit; font-family:inherit;
  cursor:pointer; text-transform:none; letter-spacing:0; min-height:40px; }
.vn-td-btn:hover{ background:#f2f2f2; }
.vn-td-btn.danger{ color:#c8102e; }
.vn-td-note{ font-size:13px; color:#6b6b6b; margin:14px 0 2px; }
.vn-td-why{ border:none; background:none; padding:0 2px; font:inherit; color:#6b6b6b; cursor:pointer; }
.vn-td-whyt{ font-size:14px; color:#6b6b6b; margin-top:-4px; }
html.vn-on .tds .modal-head{ display:flex; align-items:center; gap:8px; }
html.vn-on .tds .modal-head > div:first-child{ flex:1; min-width:0; }
.vn-td-tdsmore{ flex:none; }
.vn-td-tds{ display:flex; flex-wrap:wrap; gap:8px; align-items:center; padding:10px 20px; border-top:1px solid var(--border,#e6e6e6); }
.vn-td-tds > span{ font-size:13px; color:var(--muted,#6b6b6b); margin-right:2px; }
.vn-td-starts{ margin-top:18px; }
.vn-td-starts .vn-list{ background:var(--vn-fill,#f5f5f3); border-radius:12px; overflow:hidden; }
.vn-td-sh{ font-size:13px; color:#6b6b66; margin:0 2px 6px; }
.vn-td-form input{ width:100%; box-sizing:border-box; border:1px solid #d6d6d6; border-radius:10px; padding:12px; font:16px inherit; font-family:inherit; }
@media (max-width:1100px){ .vn-td-cols, .vn-td-moremods{ grid-template-columns:repeat(2, minmax(0,1fr)); } }
@media (max-width:680px){
  .vn-today{ padding:12px 16px var(--vn-bottom, 150px); }
  .vn-td-head{ font-size:17px; margin-top:20px; }
  .vn-td-cols, .vn-td-moremods{ grid-template-columns:minmax(0,1fr); }
  .vn-td-row{ min-height:56px; }
  .vn-td-w{ display:none; }
  .vn-td-wm{ display:inline; }
  /* Modules on a phone: compact two-column tiles (the tab bar and menu
     already list them; here they carry the badges). */
  .vn-td-mods .vn-td-list{ display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:8px; background:none; border-radius:0; overflow:visible; }
  .vn-td-mods .vn-td-row.vn-td-mrow{ background:var(--vn-fill,#f5f5f3); border-radius:var(--vn-r,12px); border-bottom:0; min-height:52px; padding:10px 12px; gap:10px; }
  .vn-td-mods .vn-td-row.vn-td-mrow:hover{ background:var(--vn-fill-hover,#efefec); }
  .vn-td-mods .vn-td-mrow .vn-td-m, .vn-td-mods .vn-td-mrow .vn-td-chev{ display:none; }
  .vn-td-mods .vn-td-mrow .vn-td-t{ font-size:15px; }
  .vn-td-mods .vn-td-cols > div + div .vn-td-gh, .vn-td-moremods .vn-td-gh{ margin-top:16px; }
  .vn-td-head{ font-size:19px; }
}
`;
  function css(){
    if (document.getElementById('vn-today-css')) return;
    const st = document.createElement('style'); st.id = 'vn-today-css'; st.textContent = CSS;
    document.head.appendChild(st);
  }

  /* ── reading the classic Today ────────────────────────────────────────── */
  const fn = (n) => (typeof window[n] === 'function' ? window[n] : null);
  const plain = (t) => { const f = fn('todayPlain'); return (f ? f(t) : String(t == null ? '' : t).replace(/<[^>]*>/g, '')).trim(); };
  const icon = (k) => { try { return window.veniaModIcon ? window.veniaModIcon(k || 'today') : ''; } catch(e){ return ''; } };
  const MODS = () => (window.VENIA_MODS || []).filter(m => m && m.id !== 'today');
  const modOn = (id) => { try { return typeof window.veniaModOn === 'function' ? window.veniaModOn(id) : true; } catch(e){ return true; } };
  const LABEL = (id) => { const m = (window.VENIA_MODS || []).find(x => x.id === id); return m ? m.label : id === 'mine' ? 'Your items' : 'More'; };
  const who = () => { try { return fn('veniaWho') ? window.veniaWho() : ''; } catch(e){ return ''; } };
  const txt = (id) => { const el = document.getElementById(id); return el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : ''; };
  function modOfRow(i){
    let m = null; try { m = window.veniaTodayListMod ? window.veniaTodayListMod(i) : null; } catch(e){}
    if (m) return m;
    const k = String(i && i.key || '').split('|')[0];
    return (k === 'task' || k === 'btask') ? 'mine' : 'other';
  }
  function runName(po){
    let s = null; try { s = fn('rsStyle') ? window.rsStyle(po) : null; } catch(e){}
    if (s && s.name) return s.name;
    const it = (po.items || [])[0] || {};
    const n = String(it.name || it.styleName || '').replace(/^[A-Z]{2,}-\S+\s+/, '').trim();
    return n || 'Untitled style';
  }
  function runKind(po){ try { return (fn('rsKindWord') && window.rsKindWord(po)) || 'run'; } catch(e){ return 'run'; } }
  function findPo(id){ try { return (fn('poList') ? window.poList() : []).find(p => p && p.id === id) || null; } catch(e){ return null; } }
  /* "10d overdue" says "10 days overdue"; "Can't make Feb 15, 2027" drops a
     year that is this one or the next. The raw text is kept for sorting. */
  function niceWhen(w){
    let t = String(w || '').trim();
    t = t.replace(/^(\d+)d (overdue|late|past due)$/i, (x, n, k) => n + (n === '1' ? ' day ' : ' days ') + k.toLowerCase());
    const y = new Date().getFullYear();
    t = t.replace(/,\s*(\d{4})\b/, (x, yy) => (+yy === y || +yy === y + 1) ? '' : x);
    return t;
  }
  // How late a row is, for the order of "Needs you": most overdue first.
  function urgency(r){
    const m = /(\d+)\s*(?:d|days?)\b[^,]*?(overdue|late|past due)/i.exec(r.rawWhen || '');
    if (m) return 2000 + (+m[1]);
    if (r.run && r.hot) return 1000;
    return r.rawWhen ? 500 : 0;
  }
  /* Build 811: a row says what it is in a few words; a long note (a buyer's
     next move can run to a paragraph) is read in the row's sheet. */
  function short(t, fallback){
    t = String(t || '').trim();
    if (t.length <= 48) return t || fallback || '';
    return fallback || (t.slice(0, 46).replace(/\s+\S*$/, '') + '…');
  }
  function row(i){
    const mod = modOfRow(i), detail = plain(i.detail || ''), raw = plain(i.meta || '');
    const what = short(detail, i.buyer ? 'Buyer follow-up' : '') || (i.buyer ? 'Buyer follow-up' : '');
    return { key: i.key, item: i, mod, hot: i.pri === 'high', title: plain(i.title || i.text),
      sub: LABEL(mod) + (what ? ' · ' + what : ''), detail, when: niceWhen(raw), rawWhen: raw };
  }

  /* The rows, as this design lists them. The classic items are not changed. */
  function model(){
    const items = (window.__todayItems || []).filter(Boolean);
    const out = [], runs = Object.create(null);
    const runRow = (po) => runs[po.id] || (runs[po.id] = { run: po, mod: 'product', keys: {} });
    items.forEach(i => {
      const p = String(i.key || '').split('|');
      if (p[0] === 'rs' && p[1] === 'plan') {
        const season = p.slice(2).join('|');
        let list = [];
        try { list = (fn('rsOpenRuns') ? window.rsOpenRuns() : []).filter(po => po && po.plan && po.plan.season === season); } catch(e){}
        let added = 0;
        list.forEach(po => {
          let ch = null; try { ch = window.rsDeliveryCheck(po); } catch(e){}
          // The same test the summary row counts a run by.
          if (!ch || !(ch.tone === 'bad' || (ch.tone === 'warn' && ch.late.length) || ch.blockers.length)) return;
          added++;
          const r = runRow(po);
          r.keys.plan = i.key; r.plan = season; r.check = ch;
          if (ch.tone === 'bad') r.hot = true;
          if (!r.placed) { r.placed = true; out.push(r); }
        });
        if (!added) out.push(row(i));
        return;
      }
      if (p[0] === 'rs' && p[1] && (p[2] === 'miss' || p[2] === 'next')) {
        const po = findPo(p[1]);
        if (!po) { out.push(row(i)); return; }
        const r = runRow(po);
        r.keys[p[2]] = i.key; r[p[2] + 'Item'] = i;
        if (i.pri === 'high') r.hot = true;
        if (!r.placed) { r.placed = true; out.push(r); }
        return;
      }
      out.push(row(i));
    });
    out.forEach(r => {
      if (!r.run) return;
      const po = r.run;
      if (!r.check) { try { r.check = window.rsDeliveryCheck(po); } catch(e){} }
      try { r.miss = window.rsMissing(po) || []; } catch(e){ r.miss = []; }
      r.key = r.keys.miss || r.keys.next || r.keys.plan;
      r.title = runName(po) + ' · ' + runKind(po);
      const gaps = r.miss.length ? r.miss.length + ' gap' + (r.miss.length === 1 ? '' : 's') : '';
      r.sub = 'Production' + (gaps ? ' · ' + gaps : '') + (r.nextItem && !gaps ? ' · a step due soon' : '');
      r.detail = gaps || (r.nextItem ? 'A step due soon' : '');
      r.rawWhen = r.check && r.check.tone === 'bad' ? r.check.short : '';
      r.when = niceWhen(r.rawWhen);
      // Build 1000: a confirmed run still needs you while it has gaps (fabric
      // not ordered, work orders without a rate...), not only while it's late.
      // It leaves Needs you once rsMissing is empty. Only while the classic row
      // the gaps come from is still on the list (not snoozed or dropped).
      let st = 'draft'; try { st = fn('rsStatusFor') ? window.rsStatusFor(po) : 'draft'; } catch(e){}
      if (gaps && (r.keys.miss || r.keys.plan) && ['draft', 'cancelled', 'received'].indexOf(st) < 0) r.hot = true;
    });
    // Build 1000: two runs of the same style read apart by fabric or colour.
    const seenT = {};
    out.forEach(r => { if (r.run) seenT[r.title] = (seenT[r.title] || 0) + 1; });
    out.forEach(r => {
      if (!r.run || seenT[r.title] < 2) return;
      let s = null; try { s = fn('rsStyle') ? window.rsStyle(r.run) : null; } catch(e){}
      const it = (r.run.items || [])[0] || {};
      const tag = String((s && (s.fabric || s.fabrication || s.colour || s.color)) || it.colour || it.color || r.run.season || '').trim();
      if (tag) r.title += ' · ' + tag;
    });
    const seen2 = {};
    out.forEach(r => { if (r.run) seen2[r.title] = (seen2[r.title] || 0) + 1; });
    out.forEach(r => {
      if (!r.run || seen2[r.title] < 2) return;
      const d = String(r.run.inStockBy || '').slice(0, 10), n = r.run.units || r.run.qty;
      let dd = ''; try { dd = d ? new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ''; } catch(e){}
      r.title += dd ? ' · in stock ' + dd : n ? ' · ' + n + ' units' : '';
    });
    // Build 1000: a post planned for today and not posted yet needs you, with
    // what it still needs in Social's own words ("Needs a photo", "Ready to
    // post"). The classic list has it as a quiet row ('mkp|id'); a post made
    // since the classic list was drawn gets its own row. Snoozed or dropped
    // posts stay off.
    const postIds = Object.create(null);
    if (modOn('social')) {
      const t0 = ymdOf(new Date()), posts = (window.STATE && Array.isArray(STATE.mkPosts)) ? STATE.mkPosts.filter(Boolean) : [];
      const dayOf = (p) => { try { return String((fn('socWhen') && window.socWhen(p)) || '').slice(0, 10); } catch(e){ return ''; } };
      const state = (p) => { try { return VN.socPostState ? VN.socPostState(p) : ''; } catch(e){ return ''; } };
      const isToday = (p) => p && ['published', 'archived'].indexOf(String(p.status || '')) < 0 && dayOf(p) === t0;
      const known = Object.create(null);
      (window.__todayAll || window.__todayItems || []).forEach(i => { if (i && i.key) known[i.key] = 1; });
      const asPost = (r, p) => {
        const s = state(p);
        r.post = p; r.hot = true; r.calm = true; r.mod = 'social';
        r.title = plain(p.title || '') || 'A post';
        r.detail = s || 'Planned post'; r.sub = 'Social · ' + r.detail;
        r.rawWhen = 'Today'; r.when = 'Today';
        postIds[p.id] = 1;
      };
      out.forEach(r => {
        const k = String(r.item && r.item.key || '').split('|');
        if (k[0] !== 'mkp' || !k[1]) return;
        const p = posts.find(x => x.id === k[1]);
        if (isToday(p)) asPost(r, p);
      });
      posts.forEach(p => {
        if (!isToday(p) || postIds[p.id] || known['mkp|' + p.id]) return;
        const r = { key: '', mod: 'social' }; asPost(r, p); out.push(r);
      });
    }
    // Build 811: "N buyers to approach today" names only buyers who do not
    // already have their own row above it, and goes when none are left.
    const own = Object.create(null);
    items.forEach(i => { const p = String(i.key || '').split('|'); if (p[0] === 'buyer' && p[1]) own[p[1]] = 1; });
    for (let n = out.length - 1; n >= 0; n--) {
      const r = out[n];
      if (!r.item || r.item.key !== 'wholesale' || !Object.keys(own).length) continue;
      let q = null; try { q = fn('slDeskQueue') ? window.slDeskQueue(5) : null; } catch(e){ q = null; }
      if (!Array.isArray(q)) continue;
      const rest = q.filter(x => x && !own[x.id]);
      if (!rest.length) { out.splice(n, 1); continue; }
      r.title = rest.length + ' more buyer' + (rest.length === 1 ? '' : 's') + ' to approach today';
      r.detail = rest.slice(0, 3).map(x => x.name).join(', ') + (rest.length > 3 ? ' and ' + (rest.length - 3) + ' more' : '');
      r.sub = LABEL(r.mod) + ' · ' + short(r.detail);
    }
    const rows = out.filter(r => r.mod !== 'settings');
    return { rows, setup: out.filter(r => r.mod === 'settings'), needs: rows.filter(r => r.hot), later: rows.filter(r => !r.hot), postIds };
  }

  /* ── drawing ──────────────────────────────────────────────────────────── */
  let root = null, lastHtml = '', lastSig = null, laterOpen = false, rowsById = Object.create(null);
  const groupOpen = Object.create(null);
  function ensure(){
    const sc = document.getElementById('cp-screen-cp'); if (!sc) return null;
    const cpl = $('.cpl', sc) || sc;
    root = $(':scope > .vn-today', cpl);
    if (!root) {
      css();
      root = document.createElement('div'); root.className = 'vn-today';
      cpl.insertBefore(root, cpl.firstChild);
      root.addEventListener('click', onClick);
    }
    return root;
  }
  // From Claude: the connector's inbox draws a pill ("Claude · N") only when
  // something is waiting; its count is read from there.
  function claude(){
    const p = document.getElementById('vci-pill'); if (!p) return 0;
    const m = (p.textContent || '').match(/(\d+)/); return m ? +m[1] : 1;
  }
  /* flat: the row stands in one list of all modules, so its line names the
     module ("Sales · Buyer follow-up"); in a module's group it does not. The
     classic row's key rides on data-k, the attribute the classic Back to
     Today reads, so leaving Today from this row remembers which row it was. */
  function rowHtml(r, id, flat){
    const icn = icon(r.run ? 'product' : r.mod === 'mine' ? 'brainstorm' : r.mod === 'other' ? 'today' : r.mod);
    const sub = flat ? r.sub : (r.detail != null ? r.detail : r.sub);
    return '<button type="button" class="vn-row vn-td-row vn-g-row" data-r="' + esc(id) + '"' + (r.key ? ' data-k="' + esc(r.key) + '"' : '') + '>'
      + '<span class="vn-td-ic" aria-hidden="true">' + icn + '</span>'
      + '<span class="vn-td-b"><span class="vn-td-t">' + esc(r.title) + '</span><span class="vn-td-m">'
      + (r.when ? '<span class="vn-td-wm' + (r.hot && !r.calm ? ' hot' : '') + '">' + esc(r.when) + (sub ? ' · ' : '') + '</span>' : '') + esc(sub) + '</span></span>'
      + (r.when ? '<span class="vn-td-w' + (r.hot && !r.calm ? ' hot' : '') + '">' + esc(r.when) + '</span>' : '')
      + '<span class="vn-td-chev" aria-hidden="true">›</span></button>';
  }
  /* The modules, as grouped lists (Run · Make · Core). A row says what waits
     there; a module's own figures (leads, quotes, revenue) ride on its row, so
     the page has no separate strip of numbers that leads nowhere. */
  function modules(M, extra){
    const hot = Object.create(null);
    M.rows.forEach(r => { if (r.hot) hot[r.mod] = (hot[r.mod] || 0) + 1; });
    const setupN = M.setup.length;
    const hid = hiddenMods();
    const modRow = (m) => {
      const h = hot[m.id] || 0;
      const ct = $$('#hm-mods .hm-mod').find(b => b.getAttribute('onclick') === m.go);
      let st = ct ? (($('.hm-mod-s', ct) || {}).textContent || '').trim() : (m.idle || '');
      // Build 775: the badge is the one count of what needs you here; the
      // line says what the module holds (its own figures), never that count
      // again, nor the "on your list" rows the list above already shows.
      if (/needs?\s+you|on your list/i.test(st)) st = m.idle || '';
      if (m.id === 'settings' && setupN) st = setupN + ' to set up';
      if (extra[m.id]) st = st ? st + ' · ' + extra[m.id] : extra[m.id];
      const say = m.label + (h ? ', ' + h + ' need' + (h === 1 ? 's' : '') + ' you' : '') + (st ? ': ' + st : '');
      return '<button type="button" class="vn-row vn-td-row vn-td-mrow" data-mod="' + esc(m.id) + '" aria-label="' + esc(say) + '">'
        + '<span class="vn-td-ic" aria-hidden="true">' + icon(m.id) + '</span>'
        + '<span class="vn-td-b"><span class="vn-td-t">' + esc(m.label) + '</span><span class="vn-td-m">' + esc(st) + '</span></span>'
        + (h ? '<span class="vn-td-bdg" aria-hidden="true">' + (h > 9 ? '9+' : h) + '</span>' : '')
        + '<span class="vn-td-chev" aria-hidden="true">›</span></button>';
    };
    const cols = (window.VENIA_MOD_GROUPS || ['Run', 'Make', 'Core']).map(g => {
      const ms = MODS().filter(m => m.grp === g && modOn(m.id));
      if (!ms.length) return '';
      // A group whose modules are all hidden from the menu steps aside too.
      const all = ms.every(m => hid.indexOf(m.id) >= 0);
      return '<div' + (all ? ' class="vn-td-hidcol"' : '') + '><div class="vn-td-gh">' + esc(g) + '</div><div class="vn-td-list">' + ms.map(modRow).join('') + '</div></div>';
    }).join('');
    // Hidden from the menu (Settings > Modules): still one tap away here.
    const more = MODS().filter(m => hid.indexOf(m.id) >= 0 && modOn(m.id));
    const moreHtml = more.length ? '<div class="vn-td-moremods"><div><div class="vn-td-gh">More modules<span>Hidden from your menu</span></div>'
      + '<div class="vn-list vn-td-list">' + more.map(modRow).join('') + '</div></div></div>' : '';
    return '<div class="vn-td-cols">' + cols + '</div>' + moreHtml;
  }
  /* ── first run (Build 761): a new workspace (no products, shops or bank
     yet) gets "Set up your workspace" in place of "All clear". Each step is
     one tap on the app's own button, and steps once done (its count above 0)
     drop off. Counts are read from STATE and the app's own readers only. */
  function hiddenMods(){ try { return VN.hidden ? VN.hidden() : []; } catch(e){ return []; } }
  function setupState(){
    const S = window.STATE || {};
    const n = (a) => Array.isArray(a) ? a.filter(Boolean).length : 0;
    let styles = 0;
    try { styles = fn('veniaStyleCount') ? +window.veniaStyleCount() || 0 : n(S.styles); } catch(e){ styles = n(S.styles); }
    // Build 1095: that count reads the catalogue, which now ends with the
    // plain list (sell.js). The Product step is about Product's own styles.
    try { if (styles && VN.sell) styles = Math.max(0, styles - VN.sell.count()); } catch(e){}
    if (!styles) styles = n(S.styles);
    const buyers = n(S.slBuyers);
    const fb = S.finBank || {};
    let bank = (fb.accounts || []).filter(a => a && a.status !== 'disconnected').length > 0 || n(S.finTxns) > 0;
    try { if (!bank && fn('shopifyConnected') && window.shopifyConnected()) bank = true; } catch(e){}
    let voice = n(S.brTone) > 0 || !!String(((S.brPrefs && typeof S.brPrefs === 'object') ? S.brPrefs.voice : '') || '').trim();
    try { const d = fn('veniaToneDoc') ? window.veniaToneDoc() : null; if (d && String(d.body || '').trim()) voice = true; } catch(e){}
    // Build 763: with Goods on, "Add your first product" goes to Goods; the
    // apparel step stays (as "style") only where Product is on as well.
    const goodsOn = modOn('goods'), hid = hiddenMods();
    let sellOn = false, sellN = 0;
    try { sellOn = !!(VN.sell && VN.sell.offered() && VN.sell.canEdit()); sellN = VN.sell ? VN.sell.count() : 0; } catch(e){}
    let goodsN = 0; try { goodsN = fn('goodsCount') ? +window.goodsCount() || 0 : n(S.goodsItems); } catch(e){}
    const steps = [
      // Build 887: setup starts with the brand, which every module reads.
      { id: 'about', mod: 'brand', done: aboutDone(), t: 'Set up your brand', m: 'A few questions, then the modules that fit' },
      ...(goodsOn ? [{ id: 'goods', mod: 'goods', done: goodsN > 0, t: 'Add your first product', m: 'Anything you make or sell, from a balm to a candle' }] : []),
      { id: 'product', mod: 'product', done: styles > 0, t: goodsOn ? 'Add your first clothing style' : 'Add your first product', m: goodsOn ? 'Styles, tech packs and sizes' : 'Anything you sell, from a mug to a serum' },
      // Build 1095: with neither Product nor Goods, the first product goes on
      // the plain list (sell.js) that quotes, the catalogue, loans and posts read.
      ...(sellOn ? [{ id: 'sell', mod: 'product', done: sellN > 0, t: 'Add what you sell', m: 'A product or a service, with its price' }] : []),
      { id: 'shop', mod: 'sales', done: buyers > 0, t: 'Add a shop you sell to', m: 'A store or stockist that buys from you' },
      // Build 970: one step for every account the chosen modules use, in
      // the order a business meets them (Settings' own list and buttons).
      { id: 'tools', mod: 'settings', done: toolsDone(bank), t: 'Connect your tools', m: toolsSub() },
      { id: 'voice', mod: 'brand', done: voice, t: 'Write your brand voice', m: 'So every draft sounds like you' }
    // Build 1088: a module hidden from this menu loses its step as well, so
    // a candle maker who hid Product isn't asked for a clothing style.
    ].filter(x => x.mod === 'brand' || x.id === 'tools' || x.id === 'about' || x.id === 'sell' || (modOn(x.mod) && hid.indexOf(x.mod) < 0));
    const core = steps.filter(x => x.id !== 'voice' && x.id !== 'about' && !x.done).length;
    // "Nothing in the line yet" keeps setup on screen only where a product step is offered.
    // Build 1095: the plain list counts the same way where Sales is on, since
    // a quote and the catalogue have nothing to offer until it has a product.
    const lineEmpty = steps.some(x => (x.id === 'product' || (x.id === 'sell' && modOn('sales'))) && !x.done);
    return goodsOn ? { styles, lineEmpty, steps: steps.filter(x => !x.done), core, goodsFirst: goodsN === 0 && steps.some(x => x.id === 'goods') }
                   : { styles, lineEmpty, steps: steps.filter(x => !x.done), core };
  }
  function setupHtml(su){
    return '<div class="vn-list vn-td-list vn-td-setup">' + su.steps.map(x => '<button type="button" class="vn-row vn-td-row" data-setup="' + esc(x.id) + '">'
      + '<span class="vn-td-ic" aria-hidden="true">' + icon(x.mod) + '</span>'
      + '<span class="vn-td-b"><span class="vn-td-t">' + esc(x.t) + '</span><span class="vn-td-m">' + esc(x.m) + '</span></span>'
      + '<span class="vn-td-chev" aria-hidden="true">›</span></button>').join('') + '</div>';
  }
  // Each step taps the app's own button or route, only on the person's tap.
  function runSetup(id){
    const later = (f, ms) => setTimeout(() => { try { f(); } catch(e){ console.warn('[VN today] setup', e); } VN.schedule(); }, ms);
    if (id === 'about') { aboutSheet(); return; }
    if (id === 'sell') { if (VN.sell) VN.sell.add(); return; }
    if (id === 'product') { window.cpGoto('plm'); later(() => window.openStyleModal(), 200); }
    else if (id === 'goods') { window.goodsOpen(); later(() => window.goodsNewProduct(), 250); }
    else if (id === 'shop') { window.cpGoto('sl'); later(() => { VN.clickNav('sl', "'buyers'"); window.slOpenBuyerModal(null); }, 350); }
    else if (id === 'tools') { toolsSheet(); return; }
    else if (id === 'voice') { const m = (window.VENIA_MODS || []).find(x => x.id === 'brand'); run(m ? m.go : "cpGoto('br')"); }
    VN.schedule();
  }
  /* ── Build 970: "Connect your tools" ───────────────────────────────────
     The business accounts this workspace's modules use (Settings' list,
     VN.connList), in onboarding order, each with Settings' own button
     (VN.connFix), only on a tap. Accounts a module doesn't use don't show.
     The step is done once every one shown is connected, or (as before 970)
     once a bank or Shopify is in. */
  const TOOL_ORDER = ['google', 'shopify', 'ig', 'bank', 'stripe', 'mail'];
  const TOOL_WHY = { google: 'Drive, Calendar and email in one sign-in', shopify: 'Online orders and stock', ig: 'Your posts and how they do',
    bank: 'Cash and spending, read only', stripe: 'Deposits and card holds', mail: 'Emails sent as your business' };
  function toolList(){
    let L = []; try { L = VN.connList ? VN.connList() : []; } catch(e){ L = []; }
    return L.filter(c => TOOL_ORDER.indexOf(c.k) >= 0).sort((a, b) => TOOL_ORDER.indexOf(a.k) - TOOL_ORDER.indexOf(b.k));
  }
  function toolsDone(bankOrShop){
    const L = toolList();
    if (!L.length) return !!bankOrShop;
    return L.every(c => c.st && c.st.tone === 'ok') || (!!bankOrShop && L.filter(c => c.st && c.st.tone !== 'ok').length <= 1);
  }
  function toolsSub(){
    const L = toolList(), left = L.filter(c => !(c.st && c.st.tone === 'ok')).length;
    if (!L.length) return 'So sales and cash fill in on their own';
    return left === 1 ? '1 left, only what your modules use' : left + ' left, only what your modules use';
  }
  function toolsSheet(){
    const draw = () => {
      const L = toolList();
      const el = document.createElement('div'); el.className = 'vn-ab';
      el.innerHTML = '<p class="vn-ab-lede">Each one is a sign-in with that service. Nothing to copy, and you can skip any of them.</p>'
        + '<div class="vn-list">' + L.map((c, i) => '<button type="button" class="vn-row vn-td-row vn-tool" data-k="' + esc(c.k) + '">'
          + '<span class="vn-td-b"><span class="vn-td-t">' + (i + 1) + '. ' + esc(c.name) + '</span><span class="vn-td-m">' + esc(TOOL_WHY[c.k] || c.what || '') + '</span></span>'
          + '<span class="vn-rt"><span class="' + (c.st.tone === 'ok' ? 'vn-set-ok' : c.st.tone === 'bad' ? 'vn-set-bad' : c.st.tone === 'warn' ? 'vn-set-warn' : '') + '">' + esc(c.st.w) + '</span></span>'
          + '<span class="vn-td-chev" aria-hidden="true">›</span></button>').join('') + '</div>'
        + '<p class="vn-ab-note">Settings › Connections has all of these too, with their status.</p>';
      el.addEventListener('click', ev => {
        const r = ev.target.closest('.vn-tool'); if (!r) return;
        VN.closeSheet(); try { if (VN.connFix) VN.connFix(r.dataset.k); } catch(e){ console.warn('[VN today] tool', e); }
      });
      VN.sheet('Connect your tools', el, { action: { label: 'Done', run: () => { VN.closeSheet(); VN.schedule(); } } });
    };
    draw();
  }

  /* ── Build 852: first-run setup, "Tell us about your business" ────────────
     The first step of a new workspace's setup list (and Settings > Modules,
     "Suggest modules for my business"). Two pages in one sheet: who you are
     (name, what you make, where you sell), then the modules that fit, each
     with its reason. Nothing is written until Done, and then only through
     the app's own switches:
       - the business name, with careDefaultsSet('brand') (Settings' own field),
       - Goods, switched on with goodsSetOn(true) when you make something that
         isn't clothing (never switched off here),
       - every other module shown or hidden in this device's menu with
         VN.setHidden, which never deletes anything and Settings > Modules undoes.
     Which answer suggests which module is a first guess (Claude's), written
     out in SUGGEST below so it's easy to change. */
  const ABOUT_KEY = 'venia_next_about';
  function aboutDone(){ try { return !!localStorage.getItem(ABOUT_KEY); } catch(e){ return false; } }
  const MAKES = [['clothing', 'Clothing and accessories'], ['beauty', 'Beauty and skincare'], ['home', 'Home goods'], ['food', 'Food and drink'],
    ['art', 'Art and prints'], ['services', 'Services'], ['other', 'Something else']];
  const SELLS = [['online', 'Online shop'], ['shops', 'To shops'], ['person', 'In person'], ['notyet', 'Not yet']];
  const GOODS_KINDS = ['beauty', 'home', 'food', 'art'];
  // Build 1088: the same answers in the words of Brand's first questions (brand.js, 'make' and 'where').
  const ABOUT_MAKE = { clothing: ['Clothing', 'Accessories'], beauty: ['Beauty'], home: ['Homeware'], food: ['Food and drink'], art: ['Art and objects'], services: ['A service'] };
  const ABOUT_WHERE = { online: ['Your website'], shops: ['Shops and stockists'], person: ['Markets and events'] };
  function SUGGEST(a){
    const has = (k) => a.makes.indexOf(k) >= 0, sells = (k) => a.sells.indexOf(k) >= 0;
    const clothes = has('clothing'), goods = GOODS_KINDS.some(has), makesThings = clothes || goods;
    const all = has('other') || (!a.makes.length && !a.sells.length);
    const on = (yes, why, whyNot) => all ? { on: true, why: 'Shown because you picked Something else' } : { on: !!yes, why: yes ? why : whyNot };
    return {
      product: on(clothes, 'Because you make clothing', goods ? 'Your products live in Goods instead' : 'For clothing; you didn’t pick it'),
      goods: on(goods, 'Because you make products that aren’t clothing', 'For products that aren’t clothing'),
      sourcing: on(makesThings, 'Because you buy materials to make things', 'For the materials you buy to make things'),
      dr4ft: on(clothes, 'Because you make clothing', 'Sewing patterns, for clothing'),
      sales: on(sells('shops') || has('services'), sells('shops') ? 'Because you sell to shops' : 'For your clients and their orders', 'For selling to shops; you can add it later'),
      money: { on: true, why: 'Every business has money in and out' },
      press: on(makesThings, 'Because you make products editors can feature', 'For lending samples to press'),
      social: on(sells('online') || sells('person') || sells('notyet'), 'Because you sell to people directly', 'For planning posts; you can add it later'),
      brainstorm: on(clothes || has('art') || sells('notyet'), 'For ideas, goals and plans', 'Handy later, not needed to start'),
      boards: on(clothes || has('art'), 'For moodboards and references', 'Handy later, not needed to start')
    };
  }
  function aboutSheet(){
    const a = { name: '', makes: [], sells: [], oneliner: '', customer: '', voice: '' };
    try { const bp = (window.STATE && STATE.brPrefs) || {}; ['oneliner', 'customer', 'voice'].forEach(k => { a[k] = String(bp[k] || ''); }); } catch(e){}
    try { const cd = (window.STATE && STATE.product && STATE.product.careDefaults) || (window.STATE && STATE.careDefaults) || {}; a.name = String(cd.brand || ''); } catch(e){}
    try { const prev = JSON.parse(localStorage.getItem(ABOUT_KEY) || 'null'); if (prev) { a.makes = prev.makes || []; a.sells = prev.sells || []; } } catch(e){}
    const chips = (list, sel, key) => '<div class="vn-ab-chips" data-key="' + key + '">' + list.map(x => '<button type="button" class="vn-ab-chip' + (sel.indexOf(x[0]) >= 0 ? ' on' : '') + '" data-v="' + x[0] + '" aria-pressed="' + (sel.indexOf(x[0]) >= 0) + '">' + esc(x[1]) + '</button>').join('') + '</div>';
    const page1 = () => {
      const el = document.createElement('div'); el.className = 'vn-ab';
      el.innerHTML = '<p class="vn-ab-lede">So coreOS only shows what you need. You can change all of it later.</p>'
        + '<label class="vn-ab-h" for="vn-ab-name">Brand name</label><input id="vn-ab-name" class="vn-ab-in" type="text" autocomplete="organization" placeholder="Your brand">'
        // Build 887: the three brand questions; each goes to Brand when Done is pressed.
        + '<label class="vn-ab-h" for="vn-ab-one">In one line, what do you make or do?</label><input id="vn-ab-one" class="vn-ab-in" type="text" placeholder="One sentence">'
        + '<label class="vn-ab-h" for="vn-ab-who">Who is it for?</label><input id="vn-ab-who" class="vn-ab-in" type="text" placeholder="The person you make it for">'
        + '<label class="vn-ab-h" for="vn-ab-voice">Your voice in three words</label><input id="vn-ab-voice" class="vn-ab-in" type="text" placeholder="Like calm, exact, warm">'
        + '<div class="vn-ab-h">What do you make or sell? <span>Pick all that fit</span></div>' + chips(MAKES, a.makes, 'makes')
        + '<div class="vn-ab-h">Where do you sell?</div>' + chips(SELLS, a.sells, 'sells');
      $('#vn-ab-name', el).value = a.name;
      $('#vn-ab-name', el).addEventListener('input', ev => { a.name = ev.target.value; });
      [['#vn-ab-one', 'oneliner'], ['#vn-ab-who', 'customer'], ['#vn-ab-voice', 'voice']].forEach(f => {
        const i = $(f[0], el); i.value = a[f[1]]; i.addEventListener('input', ev => { a[f[1]] = ev.target.value; });
      });
      el.addEventListener('click', ev => {
        const c = ev.target.closest('.vn-ab-chip'); if (!c) return;
        const arr = a[c.parentElement.dataset.key], v = c.dataset.v, i = arr.indexOf(v);
        if (i >= 0) arr.splice(i, 1); else arr.push(v);
        c.classList.toggle('on', i < 0); c.setAttribute('aria-pressed', String(i < 0));
      });
      VN.sheet('Set up your brand', el, { action: { label: 'Next', run: page2 } });
    };
    let pick = null;
    const page2 = () => {
      const sug = SUGGEST(a);
      // Build 1088: Goods is offered only where this workspace can switch it on.
      const goodsOk = modOn('goods') || !(fn('goodsPlanOff') && window.goodsPlanOff());
      const M = (window.VENIA_MODS || []).filter(m => m && sug[m.id] && (m.id === 'goods' ? goodsOk : modOn(m.id)));
      // Build 1088: the answers never suggest an empty menu. When none of the
      // modules this workspace has fits the answers, they all stay.
      const have = M.filter(m => modOn(m.id));
      if (have.length && !have.some(m => sug[m.id].on)) have.forEach(m => { sug[m.id] = { on: true, why: have.length === 1 ? 'It’s the module your workspace has' : 'Part of your workspace' }; });
      if (!pick) pick = {}; M.forEach(m => { if (!(m.id in pick)) pick[m.id] = sug[m.id].on; });
      const el = document.createElement('div'); el.className = 'vn-ab';
      const draw = () => {
        const row = (m) => '<button type="button" class="vn-row vn-ab-mod" data-id="' + esc(m.id) + '" aria-pressed="' + !!pick[m.id] + '">'
          + '<span class="vn-ab-ic" aria-hidden="true">' + icon(m.id) + '</span><span class="vn-ab-mt"><b>' + esc(m.label) + '</b><small>' + esc(sug[m.id].why) + '</small></span>'
          + '<span class="vn-ab-sw' + (pick[m.id] ? ' on' : '') + '" aria-hidden="true"></span></button>';
        const onM = M.filter(m => pick[m.id]), offM = M.filter(m => !pick[m.id]);
        el.innerHTML = '<p class="vn-ab-lede">Here’s what we’d show you. Tap one to change it.</p>'
          + '<div class="vn-ab-h">In your menu <span>' + onM.length + '</span></div><div class="vn-list">' + onM.map(row).join('') + '</div>'
          + (offM.length ? '<div class="vn-ab-h">Hidden for now <span>' + offM.length + '</span></div><div class="vn-list">' + offM.map(row).join('') + '</div>' : '')
          + '<p class="vn-ab-note">Today, Brand and Settings are always there. Hidden modules leave the menu on this device, nothing in them is lost, and Settings › Modules brings them back.</p>';
      };
      draw();
      el.addEventListener('click', ev => { const r = ev.target.closest('.vn-ab-mod'); if (!r) return; pick[r.dataset.id] = !pick[r.dataset.id]; draw(); });
      VN.sheet('Your modules', el, { action: { label: 'Done', run: () => aboutSave(a, pick) }, more: [{ label: 'Back to your answers', run: page1 }] });
    };
    page1();
  }
  function aboutSave(a, pick){
    const name = String(a.name || '').replace(/\s+/g, ' ').trim();
    try {
      const cd = (window.STATE && STATE.product && STATE.product.careDefaults) || (window.STATE && STATE.careDefaults) || {};
      if (name && name !== String(cd.brand || '') && fn('careDefaultsSet')) window.careDefaultsSet('brand', name);
    } catch(e){ console.warn('[VN today] name', e); }
    // Goods is switched on only when it's suggested and kept; never off here.
    try { if (pick.goods && !modOn('goods') && fn('goodsSetOn')) window.goodsSetOn(true); } catch(e){ console.warn('[VN today] goods', e); }
    Object.keys(pick).forEach(id => { if (id === 'goods' && !modOn('goods')) return; try { if (VN.canHide && VN.canHide(id) && VN.setHidden) VN.setHidden(id, !pick[id]); } catch(e){} });
    try { localStorage.setItem(ABOUT_KEY, JSON.stringify({ at: new Date().toISOString(), makes: a.makes, sells: a.sells })); } catch(e){}
    // Build 887: the brand answers go into Brand (only what was typed and changed),
    // through the same store and saves as Brand's own sheets.
    try {
      const S = window.STATE;
      if (S) {
        if (!S.brPrefs || typeof S.brPrefs !== 'object' || Array.isArray(S.brPrefs)) S.brPrefs = {};
        let changed = false;
        // Build 1088: "What do you make" and "Where do you sell" answer Brand's
        // own two questions (in its words), so they aren't asked again. Only
        // where Brand has no answer yet; an answer already given is never changed.
        try {
          const A = (S.brPrefs.answers && typeof S.brPrefs.answers === 'object' && !Array.isArray(S.brPrefs.answers)) ? S.brPrefs.answers : null;
          const words = (arr, map) => { const out = []; (arr || []).forEach(k => (map[k] || []).forEach(w => { if (out.indexOf(w) < 0) out.push(w); })); return out.join(', '); };
          const give = { make: words(a.makes, ABOUT_MAKE), where: words(a.sells, ABOUT_WHERE) };
          Object.keys(give).forEach(id => {
            const cur = A && A[id], has = cur && (String(cur.a || '').trim() || cur.na || cur.skip);
            if (!give[id] || has) return;
            if (!S.brPrefs.answers || typeof S.brPrefs.answers !== 'object' || Array.isArray(S.brPrefs.answers)) S.brPrefs.answers = {};
            S.brPrefs.answers[id] = { at: new Date().toISOString(), a: give[id] }; changed = true;
          });
        } catch(e){ console.warn('[VN today] answers', e); }
        ['oneliner', 'customer', 'voice'].forEach(k => { const v = String(a[k] || '').replace(/\s+/g, ' ').trim(); if (v && v !== String(S.brPrefs[k] || '').trim()) { S.brPrefs[k] = v; changed = true; } });
        if (changed) { if (fn('dbSet')) window.dbSet('brPrefs', S.brPrefs); if (fn('save')) window.save(); }
      }
    } catch(e){ console.warn('[VN today] brand', e); }
    VN.closeSheet();
    try { window.showToast && window.showToast('Set up. Change it any time in Brand and Settings › Modules'); } catch(e){}
    render(true);
    // Then Brand, where the kit carries on from these answers, and (Build 896)
    // the first questions about the brand, starting after the ones just answered.
    try { window.cpGoto('br'); } catch(e){}
    setTimeout(() => { try { if (VN.brandInterview) VN.brandInterview('basics'); } catch(e){} }, 400);
  }
  VN.aboutBusiness = aboutSheet;

  /* ── Coming up (Build 775): dated records of the next weeks ───────────────
     Read from STATE only (no writes). A record already on Today's list is
     left out, so nothing shows twice. Each row opens the record with the
     app's own opener, only on a tap. */
  const AHEAD = 90, UP_SHOW = 4;
  const pad2 = (x) => String(x).padStart(2, '0');
  const ymdOf = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  const day10 = (v) => { const t = String(v || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : ''; };
  function whenLabel(ymd){
    const d = new Date(ymd + 'T12:00:00'), t = new Date(); t.setHours(12, 0, 0, 0);
    const n = Math.round((d - t) / 86400000);
    if (n === 0) return 'Today';
    if (n === 1) return 'Tomorrow';
    if (n > 1 && n < 7) return d.toLocaleDateString('en-US', { weekday: 'long' });
    return d.toLocaleDateString('en-US', n > 300 ? { month: 'short', day: 'numeric', year: 'numeric' } : { month: 'short', day: 'numeric' });
  }
  function later(code){ return () => { try { (new Function(code))(); } catch(e){ console.warn('[VN today] open', e); } }; }
  // Build 1000: a post's own sheet in Social, the same route its Coming up row takes.
  function openPost(id){ later("cpGoto('mk');setTimeout(function(){agNavGo('mk','social');setTimeout(function(){try{socOpenPost(" + JSON.stringify(String(id)) + ")}catch(e){}},220)},150)")(); }
  function comingUp(M){
    const S = window.STATE || {}, arr = (a) => Array.isArray(a) ? a.filter(Boolean) : [];
    const now = new Date(), t0 = ymdOf(now), end = new Date(now); end.setDate(end.getDate() + AHEAD);
    const t1 = ymdOf(end), inWin = (d) => d && d >= t0 && d <= t1;
    const onList = Object.create(null);
    (window.__todayAll || window.__todayItems || []).forEach(i => { if (i && i.key) onList[i.key] = 1; });
    const runIds = Object.create(null);
    M.rows.forEach(r => { if (r.run) runIds[r.run.id] = 1; });
    (window.__todayItems || []).forEach(i => { const p = String(i && i.key || '').split('|'); if (p[0] === 'rs' && p[1]) runIds[p[1]] = 1; });
    const out = [], put = (o) => { if (inWin(o.date)) out.push(o); };
    const q = (v) => JSON.stringify(String(v));
    if (modOn('sales')) {
      let stage = (b) => b.stage;
      try { if (fn('slBuyerStage')) stage = window.slBuyerStage; } catch(e){}
      // Build 811: an account whose order is due the day its follow-up is
      // planned gets one row (the order), not two.
      const due = Object.create(null);
      arr(S.slOrders).forEach(o => {
        if (['delivered', 'cancelled', 'shipped'].indexOf(String(o.status || '')) >= 0) return;
        const d = day10(o.deliveryDate || o.shipStart); if (d && o.account) due[String(o.account).trim().toLowerCase() + '|' + d] = 1;
      });
      arr(S.slBuyers).forEach(b => {
        const d = day10(b.nextDate); if (!d || onList['buyer|' + b.id]) return;
        if (due[String(b.name || '').trim().toLowerCase() + '|' + d]) return;
        let st = ''; try { st = stage(b); } catch(e){}
        if (st === 'inactive') return;
        if (day10(b.lastContact) >= d) return;   // already in touch for that date
        const act = plain(b.nextAction || '');
        put({ date: d, title: 'Follow up ' + (b.name || 'a buyer'), sub: 'Sales · ' + (act && !/^follow up$/i.test(act) ? short(act, 'Buyer follow-up') : 'Buyer follow-up'),
          mod: 'sales', open: later('todayOpenRecord(' + q('buyer|' + b.id) + ')') });
      });
      arr(S.slOrders).forEach(o => {
        if (['delivered', 'cancelled', 'shipped'].indexOf(String(o.status || '')) >= 0 || onList['del|' + o.id]) return;
        const d = day10(o.deliveryDate || o.shipStart); if (!d) return;
        put({ date: d, title: (o.account ? o.account + ' order' : 'Order ' + o.id) + ' is due', sub: 'Sales · ' + (o.units ? o.units + ' pieces' : 'Wholesale order'),
          mod: 'sales', open: later("cpGoto('sl');setTimeout(function(){try{agNavGo('sl','orders')}catch(e){};setTimeout(function(){slOpenOrderDetail(" + q(o.id) + ")},180)},150)") });
      });
    }
    if (modOn('press')) arr(S.prPulls).forEach(p => {
      if (['returned', 'cancelled', 'closed'].indexOf(String(p.status || '')) >= 0 || p.returnedAt || onList['pull|' + p.id]) return;
      const who = p.client || p.contact || 'A pull', open = later('todayOpenRecord(' + q('pull|' + p.id) + ')');
      const sh = day10(p.shootDate), rt = day10(p.returnDate);
      if (sh) put({ date: sh, title: who + ' shoot', sub: 'Press · Pieces out on loan', mod: 'press', open });
      if (rt) put({ date: rt, title: who + ' pull due back', sub: 'Press · Check the pieces in', mod: 'press', open });
    });
    if (modOn('product')) {
      let runs = [];
      try { runs = fn('rsOpenRuns') ? window.rsOpenRuns() : arr(S.pos); } catch(e){ runs = []; }
      (runs || []).forEach(po => {
        if (!po || runIds[po.id]) return;
        const ins = day10(po.inStockBy), dl = day10(po.deliverBy);
        const d = ins || dl; if (!d) return;
        put({ date: d, title: runName(po) + ' · ' + runKind(po), sub: 'Production · ' + (ins ? 'In stock by this date' : 'Delivery date'),
          mod: 'product', run: true, open: later('rsOpen(' + q(po.id) + ')') });
      });
    }
    // Build 938: Social plans posts in mkPosts now (the old calendar is
    // empty), so the coming posts are listed from there too.
    if (modOn('social')) arr(S.mkPosts).forEach(p => {
      if (!p || ['published', 'archived'].indexOf(String(p.status || '')) >= 0 || onList['mkp|' + p.id] || (M.postIds && M.postIds[p.id])) return;   // Build 1000: today's posts sit in Needs you
      let w = ''; try { w = fn('socWhen') ? window.socWhen(p) : ''; } catch(e){ w = ''; }
      const d = day10(w); if (!d) return;
      // Build 948: ready means it has a photo and a caption, not an approval step.
      let ready = false; try { ready = !!(fn('socThumb') && window.socThumb(p)) && (p.kind === 'story' || !!String(((fn('socVariant') && window.socVariant(p)) || {}).caption || '').trim()); } catch(e){}   // Build 1011: a story needs no caption
      // Build 999: the same word as the post's sheet, the grid and the calendar.
      let word = ''; try { word = VN.socPostWord ? VN.socPostWord(p) : ''; } catch(e){ word = ''; }
      put({ date: d, title: plain(p.title || 'A post'), sub: 'Social · ' + (word || (ready ? 'Ready' : 'Planned')),
        mod: 'social', open: later("cpGoto('mk');setTimeout(function(){agNavGo('mk','social');setTimeout(function(){try{socOpenPost(" + q(p.id) + ")}catch(e){}},220)},150)") });
    });
    if (modOn('social')) arr(S.mkCalendar).forEach(e => {
      if (String(e.status || '') === 'posted') return;
      const d = day10(e.date); if (!d) return;
      put({ date: d, title: plain(e.title || 'A post'), sub: 'Social · ' + (e.platform || 'Post') + (e.status ? ', ' + e.status : ''),
        mod: 'social', open: later("cpGoto('mk');setTimeout(function(){mkOpenCalEntryModal(" + q(e.id) + ")},200)") });
    });
    if (modOn('brainstorm')) arr(S.dump).forEach(x => {
      if (x.done || x.deleted || onList['btask|' + x.id]) return;
      const d = day10(x.due); if (!d) return;
      put({ date: d, title: plain(x.t || x.text || 'A goal'), sub: 'Brainstorm · Goal', mod: 'brainstorm', open: later('dumpOpen()') });
    });
    out.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
    out.forEach(o => { o.when = whenLabel(o.date); o.up = true; });
    return out;
  }

  /* Build 1028: the three products closest to their deadline that still
     have something in the way, and what it is. The deadline is the product's
     open run (in stock by, else delivery), else its own delivery date, else
     its season's first delivery. A tap opens the product on the tab that
     fixes the first thing. Read only. */
  const DEV_STAGES = ['design', 'sms', 'development', 'production'];
  function productDeadlines(){
    if (!modOn('product') || !VN.product || !VN.product.blockers) return [];
    const S = window.STATE || {}, iso = v => { const m = /(\d{4}-\d{2}-\d{2})/.exec(String(v || '')); return m ? m[1] : ''; };
    const runBy = Object.create(null);
    try { (fn('rsOpenRuns') ? window.rsOpenRuns() : []).forEach(po => {
      const sid = po && (po.styleId || ((po.items || [])[0] || {}).styleId); if (!sid) return;
      const d = day10(po.inStockBy) || day10(po.deliverBy); if (d && (!runBy[sid] || d < runBy[sid])) runBy[sid] = d;
    }); } catch(e){}
    const out = [];
    (Array.isArray(S.styles) ? S.styles : []).forEach(st => {
      if (!st || DEV_STAGES.indexOf(String(st.status || '')) < 0) return;
      const cal = ((S.seasonCal || {})[String(st.season || '').trim()]) || {};
      const d = runBy[st.id] || iso(st.delivery) || iso(cal.deliveryStart);
      if (!d) return;
      let bl = []; try { bl = VN.product.blockers(st) || []; } catch(e){ bl = []; }
      if (!bl.length) return;
      out.push({ st, d, bl, run: !!runBy[st.id] });
    });
    out.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : String(a.st.name || '').localeCompare(String(b.st.name || '')));
    return out.slice(0, 3);
  }
  function deadlineHtml(list){
    if (!list.length) return '';
    const t0 = ymdOf(new Date());
    return '<div class="vn-td-sec">Products due soonest</div><div class="vn-list vn-td-list">' + list.map(x => {
      const first = x.bl[0], more = x.bl.length - 1, past = x.d < t0;
      const when = past ? 'Past due' : (x.run ? 'In stock ' : 'Due ') + whenLabel(x.d);
      return '<button type="button" class="vn-row vn-td-row vn-td-dl" data-dl="' + esc(x.st.id) + '" data-tab="' + esc(first.tab) + '">'
        + '<span class="vn-td-ic" aria-hidden="true">' + icon('product') + '</span>'
        + '<span class="vn-td-b"><span class="vn-td-t">' + esc(x.st.name || 'A product') + '</span><span class="vn-td-m">'
        + '<span class="vn-td-wm' + (past ? ' hot' : '') + '">' + esc(when) + ' · </span>'
        + esc(first.text + (more > 0 ? ', and ' + more + ' more' : '')) + '</span></span>'
        + '<span class="vn-td-w' + (past ? ' hot' : '') + '">' + esc(when) + '</span>'
        + '<span class="vn-td-chev" aria-hidden="true">›</span></button>';
    }).join('') + '</div>';
  }
  function render(force){
    if (!ensure()) return;
    const su = setupState();
    const M = model(), UP = comingUp(M);
    const upSig = UP.map(o => o.date + o.title + o.sub).join('|') + ymdOf(new Date());
    // Build 1000: one quiet cash line from Money's 90-day cash calendar, for
    // whoever has Money (the same veniaModOn check as Today's other Money
    // rows). No bank connected, no forecast: no line.
    let cash = null;
    try { cash = modOn('money') && VN.moneyCash ? VN.moneyCash.line() : null; } catch(e){ cash = null; }
    let DL = []; try { DL = productDeadlines(); } catch(e){ console.warn('[VN today] deadlines', e); DL = []; }
    const dlSig = DL.map(x => x.st.id + x.d + x.bl.map(b => b.text).join(',')).join('|');
    const sig = [window.__todayItems, claude(), cash ? cash.text + cash.sub : '', dlSig, M.needs.map(r => r.title + r.sub + r.when).join('|'), txt('cpl-season'), txt('cpl-stat-orders'), txt('cpl-stat-quotes'), txt('cpl-stat-leads'),
      (document.getElementById('hm-mods') || {}).__html, laterOpen, JSON.stringify(groupOpen), JSON.stringify(su), hiddenMods().join(','), upSig,
      (() => { try { const w = VN.weekPlan && VN.weekPlan.today(); return w ? w.key + w.sub : ''; } catch(e){ return ''; } })()];
    if (!force && lastSig && root.firstChild && sig.every((v, n) => v === lastSig[n])) return;
    lastSig = sig;
    rowsById = Object.create(null);
    let n = 0;
    const put = (r, flat) => { const id = 'r' + (n++); rowsById[id] = r; return rowHtml(r, id, flat); };
    const cN = claude(), count = M.needs.length;
    // Needs you: one list, most overdue first (the module is named in the row).
    const needs = M.needs.map((r, k) => [r, k]).sort((a, b) => urgency(b[0]) - urgency(a[0]) || a[1] - b[1]).map(x => x[0]);
    const overdue = needs.filter(r => /overdue|past due/i.test(r.rawWhen || '')).length;
    let head;
    // A new workspace: setup steps in place of "All clear" (or, when the
    // list already has rows but nothing is in the line yet, under them).
    const setupOn = su.core > 0 && su.steps.length > 0 && ((!count && !M.later.length) || !!su.lineEmpty || !!su.goodsFirst);
    if (!count && !M.later.length && setupOn) head = 'Set up your workspace. <span>' + su.steps.length + (su.steps.length === 1 ? ' step' : ' steps') + ', one tap each.</span>';
    else if (!count && !M.later.length) head = 'All clear. <span>Nothing needs you today.</span>';
    else if (!count) head = 'Nothing urgent today. <span>' + M.later.length + ' on your list when you have a minute.</span>';
    else head = count + (count === 1 ? ' thing needs you' : ' things need you') + (overdue ? ', ' + overdue + ' overdue.' : '.');
    if (cN) head += ' <span>And ' + cN + ' change' + (cN === 1 ? '' : 's') + ' from Claude to look at.</span>';
    let list = '';
    if (cash) list += '<button type="button" class="vn-td-cash' + (cash.tone ? ' ' + cash.tone : '') + '" data-cash="1">'
      + '<span class="vn-td-cash-b"><span class="vn-td-cash-t">' + esc(cash.text) + '</span><span class="vn-td-cash-s">' + esc(cash.sub) + '</span></span>'
      + '<span class="vn-td-chev" aria-hidden="true">›</span></button>';
    if (cN) list += '<div class="vn-list vn-td-list" style="margin-top:14px"><button type="button" class="vn-row vn-td-row" data-claude="1"><span class="vn-td-ic vn-claude" aria-hidden="true">✦</span>'
      + '<span class="vn-td-b"><span class="vn-td-t">From Claude</span><span class="vn-td-m">' + cN + ' proposed change' + (cN === 1 ? '' : 's') + ', nothing applied until you say yes</span></span>'
      + '<span class="vn-td-chev" aria-hidden="true">›</span></button></div>';
    // Build 943: this week's posts (weekplan.js), one row while there is something to do.
    let wp = null; try { wp = VN.weekPlan ? VN.weekPlan.today() : null; } catch(e){ wp = null; }
    if (wp) list += '<div class="vn-list vn-td-list" style="margin-top:14px"><button type="button" class="vn-row vn-td-row" data-wp="1"><span class="vn-td-ic vn-claude" aria-hidden="true">✦</span>'
      + '<span class="vn-td-b"><span class="vn-td-t">' + esc(wp.title) + '</span><span class="vn-td-m">' + esc(wp.sub) + '</span></span>'
      + '<span class="vn-td-chev" aria-hidden="true">›</span></button></div>';
    if (needs.length) list += '<div class="vn-td-sec">Needs you</div><div class="vn-list vn-td-list">' + needs.map(r => put(r, true)).join('') + '</div>';
    list += deadlineHtml(DL);
    if (setupOn) list += (count || M.later.length ? '<div class="vn-td-sec">Set up your workspace<span>' + su.steps.length + (su.steps.length === 1 ? ' step' : ' steps') + '</span></div>' : '') + setupHtml(su);
    // Coming up: the next few dated things, the rest one tap away.
    if (UP.length) {
      const go = groupOpen.__up === true, show = go ? UP : UP.slice(0, UP_SHOW);
      list += '<div class="vn-td-sec">Coming up<span>Next ' + Math.round(AHEAD / 30) + ' months</span></div><div class="vn-list vn-td-list">'
        + show.map(o => put(o, true)).join('')
        + (UP.length > UP_SHOW ? '<button type="button" class="vn-td-gmore" data-group="__up">' + (go ? 'Show fewer' : 'Show ' + (UP.length - UP_SHOW) + ' more') + '</button>' : '')
        + '</div>';
    }
    // The date first, then the season line once there is a line to have one.
    const season = su.styles ? txt('cpl-season') : '';
    const date = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    let html = '<div class="vn-td-bar"><div class="vn-title">Today</div>'
      + '<button type="button" class="vn-pri" data-add="1">+ Add</button>'
      + '<button type="button" class="vn-dots" aria-label="More" aria-haspopup="menu">…</button></div>'
      + '<div class="vn-td-sub">' + esc(date) + '</div>'
      + '<div class="vn-td-head" role="status">' + head + '</div>'
      + list;
    // The rest of the list, one tap away, grouped by module.
    if (M.later.length) {
      const order = MODS().map(m => m.id);
      const open = laterOpen || !count;
      if (count) html += '<button type="button" class="vn-td-more" data-later="1" aria-expanded="' + open + '">'
        + (open ? '<span>Hide the rest of your list</span>' : '<span>' + M.later.length + ' more on your list <span class="vn-td-mc">when you have a minute</span></span>')
        + '<span class="vn-td-chev" aria-hidden="true">' + (open ? '⌃' : '›') + '</span></button>';
      else html += '<div class="vn-td-sec">On your list</div>';
      if (open) order.concat(['mine', 'other']).forEach(g => {
        const rs = M.later.filter(r => r.mod === g);
        if (!rs.length) return;
        const PER = 3, go = groupOpen[g] === true;
        html += '<div class="vn-td-gh">' + esc(LABEL(g)) + '<span>' + rs.length + '</span></div><div class="vn-list vn-td-list">'
          + (go ? rs : rs.slice(0, PER)).map(r => put(r)).join('')
          + (rs.length > PER ? '<button type="button" class="vn-td-gmore" data-group="' + esc(g) + '">' + (go ? 'Show fewer' : 'Show ' + (rs.length - PER) + ' more') + '</button>' : '')
          + '</div>';
      });
    }
    // The classic pulse figures ride on the module they belong to (a 0 or
    // a dash says nothing, so it is left out).
    const fig = (id) => { const v = txt(id); return v && !/^([—–-]|0|[$€£]?\s?0(\.0+)?)$/.test(v) ? v : ''; };
    const extra = {};
    const leads = fig('cpl-stat-leads'), quotes = fig('cpl-stat-quotes'), rev = fig('cpl-stat-orders');
    const sl = [leads && leads + ' active lead' + (leads === '1' ? '' : 's'), quotes && quotes + ' quote' + (quotes === '1' ? '' : 's') + ' out'].filter(Boolean).join(', ');
    if (sl) extra.sales = sl;
    if (rev) extra.money = rev + ' ' + String(txt('cpl-stat-orders-l') || '30-day revenue').toLowerCase();
    // Build 811: no Modules tiles here: the menu and the tab bar already list
    // them, and Today's one job is what needs you.
    void extra; void season;
    if (html !== lastHtml) { root.innerHTML = html; lastHtml = html; }
  }
  let queued = false;
  function soon(){ if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; if (VN.current() === 'cp') render(); }); } }

  /* ── what a tap does ──────────────────────────────────────────────────── */
  function run(code){ try { (new Function(code))(); } catch(e){ console.warn('[VN today]', e); } }
  // Close our sheet (and the classic one) first: the classic handlers open
  // their own choosers, which must not sit under a sheet.
  function then(f){
    return () => {
      VN.closeSheet();
      try { if (fn('todaySheetClose') && document.getElementById('today-sheet')) window.todaySheetClose(true); } catch(e){}
      setTimeout(() => { try { f(); } catch(e){ console.warn('[VN today]', e); } VN.schedule(); }, 30);
    };
  }
  /* A row's own buttons, as the classic row has them (rowHtml in buildTodayFocus). */
  function rowActs(i){
    const a = [];
    if (!i || !i.key) return a;
    const k = i.key, me = who();
    if (i.nag) { a.push({ label: 'Dismiss', run: () => window.todayDrop(k) }); return a; }
    if ((i.btns || []).length) i.btns.forEach(x => a.push({ label: x.label, run: () => run(x.on) }));
    else a.push({ label: i.buyer ? 'Done, I followed up' : 'Done', run: () => window.todayDone(k) });
    a.push({ label: 'Snooze', run: () => window.todaySnoozePick(k) });
    a.push({ label: i.task ? 'Delete' : i.buyer ? 'Stop this follow-up' : 'Drop', danger: true, run: () => window.todayDrop(k) });
    if (me) {
      const as = (window.STATE && STATE.todayAssign && STATE.todayAssign[k]) || null;
      a.push({ label: as ? 'On it: ' + ({ keeter: 'Keeter', christine: 'Christine' }[as.to] || as.to) : 'Assign', run: () => window.todayAssign(k) });
    }
    return a;
  }
  function actsNode(acts, cls){
    const d = document.createElement('div'); d.className = cls || 'vn-td-acts';
    acts.forEach(x => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'vn-td-btn' + (x.danger ? ' danger' : '');
      b.textContent = x.label; b.addEventListener('click', then(x.run)); d.appendChild(b);
    });
    return d;
  }
  function modName(r){
    const g = String(r.item && (r.item.go || r.item.act) || '');
    const M = [[/cpGoto\('sl'\)|agInboxOpen|slDesk/, 'Sales'], [/cpGoto\('pr'\)/, 'Press'], [/cmdGoMoney|cpGoto\('cmd'\)/, 'Money'],
      [/cpGoto\('mk'\)/, 'Social'], [/dumpOpen/, 'Brainstorm'], [/cpGoto\('set'\)/, 'Settings'], [/cpGoto\('plm'\)|ppGo|rsOpen|openDp|openSampleCard/, 'Product']];
    const hit = M.find(x => x[0].test(g));
    return hit ? hit[1] : LABEL(r.mod);
  }
  /* The classic Back to Today (Build 696), armed by its own function with the
     row's key, so it turns into "Done · Back to Today" and brings you home
     once the row has left the list. A Coming up row has no Today key: the
     way back stays a plain "Back to Today". */
  function arm(key, label){ try { if (fn('todayBackArm')) window.todayBackArm(key || '', label || ''); } catch(e){} }
  function openRow(r){
    const i = r.item;
    if (r.up) { VN.closeSheet(); arm('', r.title); r.open(); VN.schedule(); return; }
    // Build 1000: today's post opens the post itself (as its Coming up row did).
    if (r.post) { VN.closeSheet(); arm(r.key || '', r.title); openPost(r.post.id); VN.schedule(); return; }
    if (r.run) return openRun(r);
    // A row the classic Today handles in its own sheet (Build 701/716): open
    // that sheet, the classic row's tap, with the row's Done / Snooze / Drop
    // added at its foot so the row itself needs no buttons.
    if (i && i.sheet && fn('todaySheetOpen')) {
      VN.closeSheet();
      window.todaySheetOpen(i.key);
      const ov = document.getElementById('today-sheet'), modal = ov && $('.modal', ov);
      if (modal && !modal.__vn) {
        // Build 811: one main button. Cancel goes (✕ closes), Save says what
        // it does, and Done, Snooze, Stop and "Open in …" sit behind "…".
        modal.__vn = true;
        const foot = $('.modal-foot', modal);
        const save = foot && $('.tds-save', foot);
        if (save) {
          $$('.btn-ghost', foot).forEach(b => { if (/^Cancel$/i.test(b.textContent.trim())) b.remove(); });
          if (i.buyer || /^buyer\|/.test(String(i.key || ''))) save.textContent = 'Log follow-up';
        }
        const goBtn = foot && $('.tds-go', foot);
        const items = rowActs(i).map(x => ({ label: x.label, danger: x.danger, run: then(x.run) }));
        if (goBtn) { const lbl = goBtn.textContent.replace(/\s*→\s*$/, ''); goBtn.remove(); items.push('-', { label: lbl, run: () => { try { window.todaySheetGo(); } catch(e){} } }); }
        const head = $('.modal-head', modal), x = head && $('.modal-close', head);
        if (head && items.length) {
          const m = document.createElement('button'); m.type = 'button'; m.className = 'vn-dots vn-td-tdsmore'; m.setAttribute('aria-label', 'More'); m.textContent = '…';
          m.addEventListener('click', ev => { ev.stopPropagation(); VN.menu(m, items); });
          if (x) head.insertBefore(m, x); else head.appendChild(m);
        }
      }
      return;
    }
    const body = document.createElement('div'); body.className = 'vn-td-sh';
    const go = i && (i.act || i.go);
    const full = i ? plain(i.text || '') : '';
    body.innerHTML = '<p class="vn-td-k">' + esc(LABEL(r.mod)) + (r.when ? ' · ' + esc(r.when) : '') + (r.hot ? ' · needs you' : '') + '</p>'
      + (i && i.detail ? '<p>' + esc(plain(i.detail)) + '</p>' : (full && full !== r.title ? '<p>' + esc(full) + '</p>' : ''));
    // Build 811: one main button; the row's other actions behind "…" (or the
    // buttons themselves when there is no main one to stand beside).
    const acts = rowActs(i);
    if (go) VN.sheet(r.title, body, { action: { label: 'Open in ' + modName(r), run: then(() => { arm(i.key, r.title); run(go); }) },
      more: acts.map(x => ({ label: x.label, danger: x.danger, run: then(x.run) })) });
    else { body.appendChild(actsNode(acts)); VN.sheet(r.title, body, {}); }
  }
  function openRun(r){
    const po = r.run, ch = r.check, body = document.createElement('div'); body.className = 'vn-td-sh';
    // Build 999: the run's state in the same word as its run page and Production ("Getting ready").
    let sw = ''; try { sw = fn('rsStateWord') ? window.rsStateWord(po) : ''; } catch(e){ sw = ''; }
    let h = '<p class="vn-td-k">' + esc(runKind(po).replace(/^./, c => c.toUpperCase())) + (sw ? ' · ' + esc(sw) : '') + (po.vendor ? ' · ' + esc(po.vendor) : '') + (po.season ? ' · ' + esc(po.season) : '') + (r.hot ? ' · needs you' : '') + '</p>';
    // Build 811: the warning in one line; the full reason one tap away.
    if (ch && ch.text) h += '<p class="vn-td-warn"' + (ch.tone === 'bad' ? ' style="color:#c8102e"' : '') + '>' + esc(niceWhen(ch.short) || ch.text)
      + (ch.short && ch.short !== ch.text ? ' <button type="button" class="vn-td-why" aria-expanded="false" aria-label="Why">ⓘ</button>' : '') + '</p>'
      + (ch.short && ch.short !== ch.text ? '<p class="vn-td-whyt" hidden>' + esc(ch.text) + '</p>' : '');
    if (r.miss && r.miss.length) h += '<p class="vn-td-k">Still missing</p><ul>' + r.miss.map(m => '<li>' + esc(m.charAt(0).toUpperCase() + m.slice(1)) + '</li>').join('') + '</ul>';
    if (r.nextItem) h += '<p class="vn-td-k">Coming up</p><ul><li>' + esc(plain(r.nextItem.text || r.nextItem.title)) + '</li></ul>';
    body.innerHTML = h;
    const why = $('.vn-td-why', body);
    if (why) why.addEventListener('click', () => { const t = $('.vn-td-whyt', body); if (t) { t.hidden = !t.hidden; why.setAttribute('aria-expanded', String(!t.hidden)); } });
    // Build 811: Open run is the one button; the rest sit behind "…".
    const more = [];
    if (r.nextItem && r.nextItem.sheet && fn('todaySheetOpen')) more.push({ label: 'Handle this step', run: then(() => window.todaySheetOpen(r.nextItem.key)) });
    if (r.plan && fn('ppGo')) more.push({ label: 'Plan ' + r.plan + ' production', run: then(() => window.ppGo(r.plan)) });
    // Done / Snooze / Drop act on the classic row this run came from. A plan
    // run's classic row is the season's summary, so their labels say so.
    const k = r.keys.miss || r.keys.next || r.keys.plan;
    const it = (window.__todayItems || []).find(x => x && x.key === k);
    if (it) {
      const all = !r.keys.miss && !r.keys.next && r.plan;
      if (more.length) more.push('-');
      rowActs(it).forEach(x => more.push({ label: x.label + (all && /^(Done|Snooze|Drop)$/.test(x.label) ? ' (all ' + r.plan + ' runs)' : ''), danger: x.danger, run: then(x.run) }));
    }
    // Build 1057: a run that can't make its date offers the fix itself.
    // "Plan from today" opens the run with its steps re-dated from today
    // (the run page's own rsReplan); nothing is kept until Save there.
    let hasSty = true; try { hasSty = !fn('rsStyle') || !!window.rsStyle(po); } catch(e){}
    if (ch && ch.tone === 'bad' && hasSty && fn('rsOpen') && fn('rsReplan') && po.inStockBy) {
      more.unshift.apply(more, [{ label: 'Open run', run: then(() => window.rsOpen(po.id)) }].concat(more.length ? ['-'] : []));
      VN.sheet(runName(r.run), body, { action: { label: 'Plan from today', run: then(() => { window.rsOpen(po.id); setTimeout(() => { try { window.rsReplan(); } catch(e){} }, 250); }) }, more });
      return;
    }
    VN.sheet(runName(r.run), body, fn('rsOpen') ? { action: { label: 'Open run', run: then(() => window.rsOpen(po.id)) }, more } : (body.appendChild(actsNode(more.filter(x => x !== '-'))), {}));
  }
  function addSheet(){
    const f = document.createElement('form'); f.className = 'vn-td-form';
    f.innerHTML = '<input name="t" maxlength="200" placeholder="What needs doing? e.g. Call Nordstrom about the reorder" aria-label="New item for today" autocomplete="off">';
    // The classic add form's own submit handler, given a form shaped like it.
    const submit = () => { if (!fn('todayTaskSubmit')) return; if (!String(f.t.value).trim()) { f.t.focus(); return; } VN.closeSheet(); window.todayTaskSubmit(f); VN.schedule(); };
    f.addEventListener('submit', ev => { ev.preventDefault(); submit(); });
    // Build 1033: Today is where the day starts, so + Add starts the other
    // things too: each row opens that module's own new-item form.
    const go = (scr, f2) => () => { VN.closeSheet(); try { if (fn('cpGoto')) window.cpGoto(scr); } catch(e){} setTimeout(() => { try { f2(); } catch(e){ console.warn('[VN today] add', e); } VN.schedule(); }, 220); };
    const starts = [
      modOn('social') && fn('socNewPost') ? ['A post', 'Plan it in Social', go('mk', () => window.socNewPost())] : null,
      modOn('press') && fn('openPrCart') ? ['A sample loan', 'Pieces going out to a stylist or shoot', go('pr', () => window.openPrCart())] : null,
      modOn('product') && fn('openStyleModal') ? ['A product', 'A new style in Product', go('plm', () => window.openStyleModal())] : null,
      // Build 1095: with neither Product nor Goods, a product goes on the plain list.
      VN.sell && VN.sell.offered() && VN.sell.canEdit() ? ['A product', 'Something you sell, with its price', () => { VN.closeSheet(); setTimeout(() => { try { VN.sell.add(); } catch(e){ console.warn('[VN today] add', e); } }, 120); }] : null
    ].filter(Boolean);
    if (starts.length) {
      const box = document.createElement('div'); box.className = 'vn-td-starts';
      box.innerHTML = '<div class="vn-td-sh">Or start</div><div class="vn-list">' + starts.map((x, i) => '<button type="button" class="vn-row vn-td-row" data-st="' + i + '"><span class="vn-td-b"><span class="vn-td-t">' + esc(x[0]) + '</span><span class="vn-td-m">' + esc(x[1]) + '</span></span><span class="vn-td-chev" aria-hidden="true">›</span></button>').join('') + '</div>';
      box.addEventListener('click', ev => { const b = ev.target.closest('[data-st]'); if (b) starts[+b.dataset.st][2](); });
      f.appendChild(box);
    }
    VN.sheet('Add to Today', f, { action: { label: 'Add', run: submit } });
    setTimeout(() => { try { f.t.focus(); } catch(e){} }, 60);
  }
  // todaySnoozeItem (the classic Wake) redraws the page but not Today's
  // list; the classic Today's own refresh (cplRefreshToday) brings it in.
  function refresh(){ try { (window.cplRefreshToday || window.buildTodayFocus)(); } catch(e){} }
  function snoozedOrDropped(){
    const all = (window.__todayAll || []).filter(Boolean);
    const S = (window.STATE && STATE.todaySnooze) || {}, D = (window.STATE && STATE.todayDismiss) || {};
    const now = Date.now(), sig = (v) => String(v == null ? '' : v);
    const dropped = all.filter(i => i.key && D[i.key] && sig(D[i.key].sig) === sig(i.sig));
    const asleep = all.filter(i => i.key && S[i.key] && new Date(S[i.key]).getTime() > now && dropped.indexOf(i) < 0);
    return { asleep, dropped, S, D };
  }
  function listSheet(title, rows, btn){
    const body = document.createElement('div'); body.className = 'vn-td-sh';
    if (!rows.length) { body.innerHTML = '<p>Nothing here.</p>'; VN.sheet(title, body); return; }
    const ul = document.createElement('ul');
    rows.forEach(x => {
      const li = document.createElement('li'); li.style.cssText = 'display:flex;align-items:center;gap:10px';
      const t = document.createElement('span'); t.style.flex = '1'; t.textContent = plain(x.i.title || x.i.text) + (x.m ? ' · ' + x.m : ''); li.appendChild(t);
      if (btn) { const b = document.createElement('button'); b.type = 'button'; b.className = 'vn-td-btn'; b.textContent = btn.label; b.addEventListener('click', then(() => btn.run(x.i.key))); li.appendChild(b); }
      ul.appendChild(li);
    });
    body.appendChild(ul);
    VN.sheet(title, body);
  }
  function openMenu(anchor){
    const sd = snoozedOrDropped(), me = who();
    const day = (v) => { try { return window.veniaDate ? window.veniaDate(v, 'day') : String(v).slice(0, 10); } catch(e){ return ''; } };
    const items = [{ label: 'Add to Today', run: addSheet }];
    // Build 851: planning the day is Today's job; it opens Brainstorm's day planner.
    if (modOn('brainstorm') && fn('vnBsPlanDay')) items.push({ label: 'Plan my day with Enigma', run: () => window.vnBsPlanDay() });
    if (me) {
      const A = (window.STATE && STATE.todayAssign) || {};
      const mine = (window.__todayItems || []).filter(i => i && i.key && A[i.key] && A[i.key].to === me);
      items.push({ label: 'Assigned to me (' + mine.length + ')', run: () => listSheet('Assigned to me', mine.map(i => ({ i })), null) });
    }
    if (sd.asleep.length) items.push({ label: 'Snoozed (' + sd.asleep.length + ')', run: () => listSheet('Snoozed', sd.asleep.map(i => ({ i, m: 'until ' + day(sd.S[i.key]) })), { label: 'Wake', run: (k) => { window.todaySnoozeItem(k); refresh(); } }) });
    if (sd.dropped.length) items.push({ label: 'Done or dropped (' + sd.dropped.length + ')', run: () => listSheet('Done or dropped', sd.dropped.map(i => ({ i, m: ({ done: 'done', dormant: 'marked Dormant' }[sd.D[i.key].why] || 'dropped') })), { label: 'Put back', run: (k) => window.todayRestore(k) }) });
    items.push('-');
    const off = (() => { try { return localStorage.getItem('venia-digest-optin') === 'off'; } catch(e){ return false; } })();
    if (fn('todayDigestToggle')) items.push({ label: off ? 'Morning brief is off: turn on' : 'Morning brief is on (7:00 AM): turn off', run: () => window.todayDigestToggle() });
    if (fn('veniaPushTest')) items.push({ label: 'Send a test notification', run: () => window.veniaPushTest() });
    if (fn('homeAddModule')) items.push({ label: 'Add a module', run: () => window.homeAddModule() });
    items.push('-');
    items.push({ label: 'Draft with Enigma', run: () => VN.askEnigma('') });
    items.push({ label: 'Back to the classic design', run: VN.classic });
    VN.menu(anchor, items);
  }
  function onClick(ev){
    const t = ev.target.closest('button'); if (!t || !root.contains(t)) return;
    if (t.classList.contains('vn-dots')) { ev.stopPropagation(); if ($('.vn-menu')) { $$('.vn-menu').forEach(m => m.remove()); return; } openMenu(t); return; }
    if (t.dataset.add) { addSheet(); return; }
    if (t.dataset.dl) { arm('', 'Today'); try { VN.product.openOn(t.dataset.dl, t.dataset.tab); } catch(e){ console.warn('[VN today] product', e); } return; }   // Build 1028
    if (t.dataset.cash) { arm('', 'Cash'); try { VN.moneyCash.open(); } catch(e){ console.warn('[VN today] cash', e); } return; }   // Build 1000
    if (t.dataset.wp) { try { const w = VN.weekPlan && VN.weekPlan.today(); if (w) w.run(); } catch(e){} return; }
    if (t.dataset.claude) { const p = document.getElementById('vci-pill'); if (p) p.click(); else if (window.veniaClaudeInbox) window.veniaClaudeInbox.open(); return; }
    if (t.dataset.setup) { runSetup(t.dataset.setup); return; }
    if (t.dataset.later) { laterOpen = !laterOpen; render(true); return; }
    if (t.dataset.group) { groupOpen[t.dataset.group] = !groupOpen[t.dataset.group]; render(true); return; }
    if (t.dataset.mod) {
      const m = MODS().find(x => x.id === t.dataset.mod); if (!m) return;
      const ct = $$('#hm-mods .hm-mod').find(b => b.getAttribute('onclick') === m.go);
      if (ct) ct.click(); else run(m.go);
      return;
    }
    if (t.dataset.r) { const r = rowsById[t.dataset.r]; if (r) openRow(r); }
  }

  /* ── follow the classic Today as it redraws ───────────────────────────── */
  function watch(){
    const sc = document.getElementById('cp-screen-cp');
    const cpl = sc && ($('.cpl', sc) || sc);
    if (cpl && !cpl.__vnWatch) {
      cpl.__vnWatch = true;
      new MutationObserver(list => {
        for (const m of list) {
          const n = m.target.nodeType === 1 ? m.target : m.target.parentNode;
          if (n && !(n.closest && n.closest('.vn-today'))) { soon(); return; }
        }
      }).observe(cpl, { childList: true, subtree: true, characterData: true });
    }
    const gb = $('.cp-gb-right');
    if (gb && !gb.__vnWatch) { gb.__vnWatch = true; new MutationObserver(soon).observe(gb, { childList: true, subtree: true, characterData: true }); }
  }

  /* ── Build 868: Today's rows take the coreOS gestures (rule 6) ─────────
     Hold opens the row's own buttons as a menu (Done, Snooze, Drop...).
     Swipe right: Done, the classic todayDone. Swipe left: tomorrow, the
     classic todaySnoozeItem (until 7 AM tomorrow). Each shows the Undo bar,
     which puts back what that swipe changed. Rows with their own buttons
     (not a plain Done) and reminders only open their menu; a run's row
     opens the run. Today's order is worked out from what's most late, so
     its rows don't drag. */
  const safe = (f, d) => { try { const v = f(); return v == null ? d : v; } catch(e){ return d; } };
  const call = (n, ...a) => { const f = fn(n); if (f) { try { return f(...a); } catch(e){ console.warn('[VN today]', e); } } };
  function plainRow(r){ const i = r && r.item; return !!(i && i.key && !i.nag && !(i.btns || []).length); }
  function swipeDone(r){
    const i = r.item, k = i.key, keep = VN.keep;
    const D = (window.STATE && STATE.todayDismiss) || {}, had = keep(D[k]);
    const buyers = (window.STATE && STATE.slBuyers) || [], dump = safe(() => window.VeniaOS.get('brainstorm.dump'), null) || [];
    const b0 = i.buyer ? keep(buyers.find(x => x && x.id === i.buyer)) : null;
    const tid = i.btask || i.task, d0 = tid ? keep(dump.find(x => x && x.id === tid)) : null;
    const t0 = i.task ? keep(((window.STATE && STATE.todayTasks) || []).find(x => x && x.id === i.task)) : null;
    VN.quiet(() => window.todayDone(k));
    VN.undoBar('Done: ' + short(r.title, 'row'), () => {
      const DD = STATE.todayDismiss || (STATE.todayDismiss = {});
      if (had) DD[k] = had; else delete DD[k];
      if (b0) VN.putBack(STATE.slBuyers || [], b0);
      if (d0) VN.putBack(dump, d0);
      if (t0) VN.putBack(STATE.todayTasks || [], t0);
      try { window.save(); } catch(e){}
      refresh();
    });
  }
  function swipeLater(r){
    const k = r.item.key;
    window.todaySnoozeItem(k); refresh();
    VN.undoBar('Tomorrow: ' + short(r.title, 'row'), () => { if (STATE.todaySnooze && STATE.todaySnooze[k]) window.todaySnoozeItem(k); refresh(); });
  }
  function wireGestures(){
    const G = VN.gestures; if (!G || wireGestures.done) return; wireGestures.done = true;
    G.register({
      row: el => { const t = el.closest('.vn-today .vn-td-row[data-r]'); return t && !t.classList.contains('vn-td-mrow') ? t : null; },
      id: t => t.dataset.r,
      menu: t => {
        const r = rowsById[t.dataset.r]; if (!r) return null;
        if (r.run) return [{ label: 'Open the run', run: () => openRow(r) }];
        return [{ label: 'Open', run: () => openRow(r) }].concat(rowActs(r.item).map(x => ({ label: x.label, danger: x.danger, run: then(x.run) })));
      },
      swipe: t => { const r = rowsById[t.dataset.r]; return plainRow(r) ? { right: 'Done', left: 'Tomorrow' } : null; },
      onSwipe: (t, dir) => { const r = rowsById[t.dataset.r]; if (!plainRow(r)) return; if (dir === 'right') swipeDone(r); else swipeLater(r); }
    });
  }

  VN.module('cp', { title: 'Today', views: [], after(){ watch(); render(); wireGestures(); } });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(() => { watch(); soon(); }, 0));
  else setTimeout(() => { watch(); soon(); }, 0);
})();
