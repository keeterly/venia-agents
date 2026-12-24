/* Build 922: Social › Insights (new design only).
   Keeter, Dec 13: "Social should have an analytics component... it can analyze
   the social channel linked and proposes any necessary or helpful elements
   such as posting time, demographic info, etc".

   One job: what is working on Instagram, and what to do next.
   - Three suggestions on top, each with the numbers behind it.
   - Best time to post: when followers are online, weighed with how your own
     posts did at each time.
   - The last 28 days, what works (formats and top posts), and who follows.
   - Calendar gets one quiet line with the best times; Enigma reads the same
     numbers, so "plan next week around my best times" works.

   READ ONLY. Nothing here writes STATE or posts anything. Numbers come from the
   instagram edge function's 'insights' action (cached there for an hour, one
   row a day kept for history). A connection made before this build has basic
   access only: the page then works from likes and comments and offers one
   "Reconnect with insights", which asks Instagram for the read-only statistics
   permission (it still cannot publish). Works for any workspace with an
   Instagram professional account; nothing here is VENIA-specific. */
(function(){
  'use strict';
  if (window.__vnInsights) return; window.__vnInsights = true;
  const H = document.documentElement;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const on = () => H.classList.contains('vn-on');
  const toast = (m) => { try { showToast(m); } catch(e){} };
  const has = (n) => typeof window[n] === 'function';
  const KEY = 'vn_ins_v1';
  const STALE = 60 * 60 * 1000;

  /* ── numbers and words ───────────────────────────────────────────────── */
  const isNum = (v) => typeof v === 'number' && isFinite(v);
  function compact(n){
    if (!isNum(n)) return '–';
    const a = Math.abs(n);
    if (a >= 1e6) return (n / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
    if (a >= 1e4) return Math.round(n / 1e3) + 'k';
    if (a >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'k';
    return String(Math.round(n));
  }
  const pct = (x, d) => isNum(x) ? (x * 100).toFixed(d == null ? (x < 0.1 ? 1 : 0) : d).replace(/\.0$/, '') + '%' : '–';
  const times = (r) => (r >= 10 ? Math.round(r) : r.toFixed(1).replace(/\.0$/, '')) + '×';
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  function median(a){
    const v = a.filter(isNum).sort((x, y) => x - y);
    if (!v.length) return null;
    const m = v.length >> 1;
    return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
  }
  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const DSHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  function hourWord(h){
    const d = new Date(2026, 0, 5, h, 0, 0);
    try { return d.toLocaleTimeString([], { hour: 'numeric' }).replace(/\s/g, ' '); } catch(e){ return h + ':00'; }
  }
  const BLOCK = 3;   // the heat grid's columns: 3 hours each
  const blockWord = (b) => hourWord(b * BLOCK).replace(/:00/, '');
  // Weekday (Mon = 0) and hour of an instant, on this device's clock.
  function wdh(ms){
    const d = new Date(ms);
    return { wd: (d.getDay() + 6) % 7, h: d.getHours() };
  }
  const KINDN = { reel: ['reel', 'reels'], carousel: ['carousel', 'carousels'], photo: ['photo', 'photos'], video: ['video', 'videos'] };
  const kindWord = (k, n) => (KINDN[k] || [k, k + 's'])[n === 1 ? 0 : 1];
  const cap = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  const dayShort = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
  const ago = (iso) => {
    const t = Date.parse(iso); if (isNaN(t)) return '';
    const m = Math.round((Date.now() - t) / 60000);
    return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : dayShort(iso);
  };
  let regionName = null;
  try { regionName = new Intl.DisplayNames(['en'], { type: 'region' }); } catch(e){}
  const country = (c) => { try { return (regionName && regionName.of(c)) || c; } catch(e){ return c; } };

  /* ── the analysis: plain data in, suggestions out ─────────────────────
     Pure, so Enigma's context and the tests use the same answer. */
  function score(m, D){ return D.hasInsights && isNum(m.reach) ? m.reach : (isNum(m.likes) || isNum(m.comments) ? (m.likes || 0) + (m.comments || 0) : null); }
  function analyze(D){
    const A = { ok: !!D, sugg: [], best: null, formats: [], top: [], totals: null, audience: null, cadence: null };
    if (!D) return A;
    const media = (D.media || []).filter(m => m && m.at);
    const metric = D.hasInsights ? 'reach' : 'likes and comments';
    A.metric = metric;
    const vals = media.map(m => score(m, D));
    const med = median(vals);

    // Online followers by weekday × hour, on this device's clock. Instagram
    // gives hours 0-23 of the day that ends at end_time.
    const grid = Array.from({ length: 7 }, () => new Array(24).fill(0));
    const cnt = Array.from({ length: 7 }, () => new Array(24).fill(0));
    (D.online || []).forEach(o => {
      const end = Date.parse(o.end); if (isNaN(end)) return;
      const start = end - 864e5;
      Object.keys(o.hours || {}).forEach(k => {
        const h = +k, v = +o.hours[k]; if (!isFinite(h) || !isFinite(v)) return;
        const x = wdh(start + h * 36e5); grid[x.wd][x.h] += v; cnt[x.wd][x.h] += 1;
      });
    });
    const online = grid.map((r, wd) => r.map((v, h) => cnt[wd][h] ? v / cnt[wd][h] : null));
    const hasOnline = online.some(r => r.some(isNum));
    // How your own posts did by weekday × 3-hour block, against your median.
    const perf = Array.from({ length: 7 }, () => Array.from({ length: 24 / BLOCK }, () => []));
    if (med) media.forEach((m, i) => { const v = vals[i]; if (!isNum(v)) return; const x = wdh(Date.parse(m.at)); perf[x.wd][Math.floor(x.h / BLOCK)].push(v / med); });
    const cells = [];
    let maxOn = 0;
    online.forEach(r => r.forEach(v => { if (isNum(v) && v > maxOn) maxOn = v; }));
    for (let wd = 0; wd < 7; wd++) for (let b = 0; b < 24 / BLOCK; b++) {
      const hrs = []; for (let h = b * BLOCK; h < (b + 1) * BLOCK; h++) hrs.push(online[wd][h]);
      const onv = hrs.filter(isNum);
      const avgOn = onv.length ? onv.reduce((a, c) => a + c, 0) / onv.length : null;
      let peakH = b * BLOCK, peak = -1;
      hrs.forEach((v, j) => { if (isNum(v) && v > peak) { peak = v; peakH = b * BLOCK + j; } });
      const p = perf[wd][b], pAvg = p.length >= 2 ? p.reduce((a, c) => a + c, 0) / p.length : null;
      const onN = hasOnline && maxOn ? (avgOn || 0) / maxOn : null;
      const s = hasOnline ? onN * 0.75 + (pAvg != null ? Math.min(pAvg / 2, 1) : onN) * 0.25 : (pAvg != null ? Math.min(pAvg / 2, 1) : null);
      cells.push({ wd, b, s, on: avgOn, peakH: peak >= 0 ? peakH : b * BLOCK + 1, perf: pAvg, n: p.length });
    }
    const ranked = cells.filter(c => isNum(c.s)).sort((x, y) => y.s - x.s);
    const slots = [];
    ranked.forEach(c => { if (slots.length < 3 && !slots.some(s => s.wd === c.wd)) slots.push(c); });
    const enough = hasOnline || ranked.length >= 3;
    A.best = { cells, slots: enough ? slots : [], hasOnline, maxS: ranked.length ? ranked[0].s : 0 };

    // Formats.
    const by = {};
    media.forEach((m, i) => { (by[m.kind] = by[m.kind] || []).push({ m, v: vals[i] }); });
    A.formats = Object.keys(by).map(k => {
      const rows = by[k];
      const sv = rows.filter(r => isNum(r.m.saved) && isNum(r.m.reach) && r.m.reach > 0);
      return { kind: k, n: rows.length, med: median(rows.map(r => r.v)),
        saveRate: sv.length >= 2 ? sv.reduce((a, r) => a + r.m.saved, 0) / sv.reduce((a, r) => a + r.m.reach, 0) : null };
    }).sort((a, b) => (b.med || 0) - (a.med || 0));
    A.top = media.map((m, i) => ({ m, v: vals[i] })).filter(r => isNum(r.v)).sort((a, b) => b.v - a.v).slice(0, 3).map(r => r.m);

    // The last 28 days.
    const t = D.totals || {};
    const newF = (D.newFollowersByDay || []).reduce((a, d) => a + (+d.v || 0), 0);
    const recent = media.filter(m => Date.now() - Date.parse(m.at) < 28 * 864e5);
    A.totals = D.hasInsights
      ? [{ k: 'Reached', v: t.reach }, { k: 'Views', v: t.views }, { k: 'Interactions', v: t.total_interactions }, { k: 'New followers', v: (D.newFollowersByDay || []).length ? newF : null }]
      : [{ k: 'Followers', v: (D.account || {}).followers }, { k: 'Posts', v: recent.length },
         { k: 'Likes a post', v: median(recent.map(m => m.likes)) }, { k: 'Comments a post', v: median(recent.map(m => m.comments)) }];

    // Who follows.
    const au = D.audience || {};
    const share = (list) => { const s = (list || []).reduce((a, r) => a + r.v, 0); return s ? (list || []).map(r => ({ k: r.k, v: r.v, p: r.v / s })) : []; };
    if (D.hasInsights && Object.keys(au).some(k => (au[k] || []).length)) {
      const age = share(au.age).sort((a, b) => a.k < b.k ? -1 : 1);
      A.audience = { age, gender: share(au.gender), city: share(au.city).slice(0, 5), country: share(au.country).slice(0, 5) };
    }

    // How often you post.
    const sorted = media.slice().sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    if (sorted.length) {
      const last = Date.parse(sorted[0].at);
      const weeks8 = sorted.filter(m => last - Date.parse(m.at) < 56 * 864e5).length;
      A.cadence = { daysSince: Math.floor((Date.now() - last) / 864e5), lastAt: sorted[0].at, perWeek: weeks8 / 8 };
    }

    // Build 937: where the reach came from (account level, 28 days).
    A.split = splitOf(D);

    /* Suggestions, strongest first; three are shown. */
    const S = [];
    if (A.best.slots.length) {
      const c = A.best.slots[0];
      const when = DAYS[c.wd] + ' around ' + hourWord(c.peakH);
      const parts = [];
      if (hasOnline && isNum(c.on)) parts.push('that’s when the most followers are online (about ' + compact(c.on) + ')');
      if (c.perf != null && c.perf >= 1.15) parts.push('your posts at that time ' + (D.hasInsights ? 'reached ' : 'got ') + times(c.perf) + ' your usual');
      if (!parts.length) parts.push('your posts at that time did best');
      const alt = A.best.slots.slice(1).map(s => DSHORT[s.wd] + ' ' + hourWord(s.peakH));
      S.push({ id: 'time', s: hasOnline ? 0.8 : 0.6, title: 'Post on ' + when,
        why: cap(parts.join(', and ')) + '.' + (alt.length ? ' Next best: ' + alt.join(' or ') + '.' : '') });
    }
    const fm = A.formats.filter(f => f.n >= 3 && isNum(f.med) && f.med > 0);
    let winner = null;
    if (fm.length >= 2 && fm[0].med / fm[1].med >= 1.25) {
      const a = fm[0], b = fm[fm.length - 1], r = a.med / b.med;
      winner = a.kind;
      S.push({ id: 'format', s: Math.min(0.95, 0.3 + (r - 1) * 0.6), title: 'Make the next one a ' + kindWord(a.kind, 1),
        why: 'Your last ' + a.n + ' ' + kindWord(a.kind, a.n) + (D.hasInsights ? ' each reached about ' + compact(a.med) + ' people, ' : ' each got about ' + compact(a.med) + ' likes and comments, ')
          + times(r) + ' your ' + kindWord(b.kind, 2) + ' (' + compact(b.med) + ').' });
    }
    const sr = A.formats.filter(f => isNum(f.saveRate) && f.n >= 3).sort((a, b) => b.saveRate - a.saveRate);
    if (sr.length >= 2 && sr[0].saveRate / Math.max(sr[1].saveRate, 1e-6) >= 1.4 && sr[0].kind !== winner) {
      S.push({ id: 'saves', s: 0.55, title: cap(kindWord(sr[0].kind, 2)) + ' get saved most',
        why: pct(sr[0].saveRate) + ' of people who see a ' + kindWord(sr[0].kind, 1) + ' save it, against ' + pct(sr[1].saveRate) + ' for ' + kindWord(sr[1].kind, 2) + '. Saves are one of the clearest signs a post is worth showing to more people.' });
    }
    if (A.cadence && A.cadence.daysSince >= 6) {
      const next = plannedNext();
      const d = A.cadence.daysSince;
      S.push({ id: 'cadence', s: Math.min(1, d / 14) * (next ? 0.5 : 1), title: next ? 'Your next post is ' + next.word : 'Post something this week',
        why: 'The last post went up ' + d + ' days ago (' + dayShort(A.cadence.lastAt) + '). Over the 8 weeks before, you posted about ' + (Math.round(A.cadence.perWeek * 10) / 10) + ' a week.'
          + (next ? '' : ' Nothing is planned in Calendar for the next 7 days.') });
    }
    const reels = media.filter(m => m.kind === 'reel' && isNum(m.reels_skip_rate));
    if (reels.length >= 2) {
      const skip = median(reels.map(m => m.reels_skip_rate));
      const sk = skip > 1 ? skip / 100 : skip;   // Meta answers a percentage
      if (sk >= 0.45) S.push({ id: 'hook', s: Math.min(0.9, (sk - 0.35) * 2), title: 'Open reels on the movement',
        why: pct(sk) + ' of people skip your reels in the first 3 seconds. Start on the garment moving, not a title or a still.' });
    }
    const capLen = media.map((m, i) => ({ l: String(m.caption || '').length, v: vals[i] })).filter(r => isNum(r.v));
    const shortC = capLen.filter(r => r.l < 150).map(r => r.v), longC = capLen.filter(r => r.l >= 150).map(r => r.v);
    if (shortC.length >= 4 && longC.length >= 4) {
      const a = median(shortC), b = median(longC);
      if (a && b && Math.max(a, b) / Math.min(a, b) >= 1.3) {
        const s = a > b;
        S.push({ id: 'caption', s: 0.4, title: s ? 'Keep captions short' : 'Longer captions work for you',
          why: 'Posts with captions ' + (s ? 'under' : 'over') + ' 150 characters ' + (D.hasInsights ? 'reached ' : 'got ') + times(Math.max(a, b) / Math.min(a, b)) + ' more than ' + (s ? 'longer' : 'shorter') + ' ones.' });
      }
    }
    const fol = media.filter(m => isNum(m.follows) && m.follows >= 3).sort((a, b) => b.follows - a.follows)[0];
    if (fol) S.push({ id: 'follows', s: 0.45, title: 'Make another like the ' + dayShort(fol.at) + ' ' + kindWord(fol.kind, 1),
      why: 'It brought ' + fol.follows + ' new followers, more than any other recent post.', link: fol.permalink });
    // Build 937: reach that stays with followers. Only from Meta's own
    // follower / non-follower numbers; nothing here is guessed.
    const sp = A.split;
    if (sp && isNum(sp.share)) {
      const reel = sp.formats.find(f => f.key === 'REEL' && isNum(f.share) && f.n >= 50);
      const feed = sp.formats.filter(f => f.key !== 'REEL' && f.key !== 'STORY' && isNum(f.share) && f.n >= 50).sort((a, b) => b.n - a.n)[0];
      if (reel && feed && reel.share - feed.share >= 0.1) {
        S.push({ id: 'reach', s: 0.85, title: 'Reels reach new people',
          why: pct(reel.share, 0) + ' of the accounts your reels reached don’t follow you, against ' + pct(feed.share, 0) + ' for ' + feed.word + '. Trial reels go to non-followers first.' });
      } else if (sp.share < 0.3) {
        S.push({ id: 'reach', s: 0.75, title: 'Most of your reach is followers',
          why: 'Only ' + pct(sp.share, 0) + ' of the ' + compact(sp.total) + ' accounts reached in 28 days don’t follow you. Trial reels and collab posts are the ways Instagram shows a post to non-followers.' });
      }
    }
    A.sugg = S.sort((a, b) => b.s - a.s).slice(0, 3);
    A.allSugg = S;
    return A;
  }
  // The next planned post in Social's own plan, if one is dated in 7 days.
  function plannedNext(){
    try {
      const now = new Date(), t = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
      const lim = new Date(now.getTime() + 7 * 864e5).toISOString().slice(0, 10);
      const list = ((window.STATE && STATE.mkPosts) || []).filter(p => p && p.status !== 'archived' && p.status !== 'published')
        .map(p => ({ p, d: String((has('socWhen') ? socWhen(p) : p.date) || '') })).filter(x => x.d && x.d >= t && x.d <= lim)
        .sort((a, b) => a.d < b.d ? -1 : 1);
      if (!list.length) return null;
      const x = new Date(list[0].d + 'T12:00:00');
      return { id: list[0].p.id, word: x.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }) };
    } catch(e){ return null; }
  }

  /* ── Build 937: where reach comes from, and how each post did ────────
     From the instagram function's `split` (the account's reach by follower /
     non-follower and by format, 28 days; Meta gives no follower split for one
     post) and `checkpoints` (each post's numbers on its 2nd and 7th day, kept
     by the daily snapshot from Dec 15, 2026 on). A missing number is shown as
     missing, never 0. Read only. */
  const FORMAT = { REEL: 'reels', CAROUSEL_CONTAINER: 'carousels', POST: 'posts', STORY: 'stories', AD: 'ads' };
  function splitOf(D){
    const sp = D && D.split; if (!sp || !sp.reach) return null;
    const F = +sp.reach.FOLLOWER || 0, N = +sp.reach.NON_FOLLOWER || 0;
    if (!(F + N)) return null;
    const ff = sp.reachByFormatFollow || {}, fr = sp.reachByFormat || {};
    const keys = Array.from(new Set(Object.keys(ff).concat(Object.keys(fr)))).filter(k => k !== 'AD');
    const formats = keys.map(k => {
      const x = ff[k] || {}, f = +x.FOLLOWER || 0, n = +x.NON_FOLLOWER || 0;
      return { key: k, word: FORMAT[k] || String(k).toLowerCase(), n: isNum(fr[k]) ? fr[k] : f + n, share: (f + n) ? n / (f + n) : null };
    }).filter(f => f.n > 0).sort((a, b) => b.n - a.n);
    return { share: N / (F + N), total: F + N, non: N, formats, unknown: +sp.reach.UNKNOWN || 0 };
  }
  function splitHtml(){
    const sp = A && A.split;
    if (!sp) return D && D.hasInsights ? '<div class="vn-h2">Where reach comes from</div><p class="vn-sub">Instagram hasn’t shared the follower split yet. It shows here after the next daily read.</p>' : '';
    let h = '<div class="vn-h2">Where reach comes from</div><div class="vn-ins-split">'
      + '<div class="vn-ins-sl"><b>' + esc(pct(sp.share, 0)) + '</b> of the ' + esc(compact(sp.total)) + ' accounts reached in the last 28 days don’t follow you.</div>';
    const rows = sp.formats.filter(f => isNum(f.share));
    if (rows.length) h += '<div class="vn-ins-bars">' + rows.map(f => '<div class="vn-ins-bar"><span>' + esc(cap(f.word)) + ' <small>' + esc(compact(f.n)) + ' reached</small></span><i><b style="width:' + Math.max(2, Math.round(f.share * 100)) + '%"></b></i><em>' + esc(pct(f.share, 0)) + '</em></div>').join('') + '</div>'
      + '<p class="vn-sub vn-ins-note">Share of each format’s reach that doesn’t follow you. Instagram gives this for the whole account, not for one post.</p>';
    return h + '</div>';
  }
  const MET = [['reach', 'reached'], ['views', 'views'], ['shares', 'shares'], ['saved', 'saves'], ['reposts', 'reposts'], ['follows', 'new followers']];
  const kindOfMedia = (id) => ((D && D.media) || []).find(m => String(m.id) === String(id)) || null;
  // The usual for a post's format at a mark: the median of the other posts
  // of that format with the same reading. Three or more, or no comparison.
  function usual(m, mark){
    const cp = (D && D.checkpoints) || {};
    const others = ((D && D.media) || []).filter(o => o.kind === m.kind && String(o.id) !== String(m.id));
    const vals = mark === 'now'
      ? others.filter(o => Date.now() - Date.parse(o.at) >= 7 * 864e5).map(o => o.reach)
      : others.map(o => ((cp[o.id] || {})[mark] || {}).reach);
    const v = vals.filter(isNum);
    return v.length >= 3 ? { med: median(v), n: v.length } : null;
  }
  function postResult(igId){
    if (!D || !igId) return null;
    const m = kindOfMedia(igId);
    if (!m) return { none: 'Results show for your 30 most recent posts.' };
    if (!D.hasInsights) return { none: 'Reconnect with insights in Social › Insights to see reach.' };
    const cp = (D.checkpoints || {})[m.id] || {};
    const age = (Date.now() - Date.parse(m.at)) / 864e5;
    const rows = [];
    [['d2', 'Day 2'], ['d7', 'Day 7']].forEach(([k, w]) => {
      const c = cp[k]; if (!c) return;
      const u = usual(m, k);
      rows.push({ w, c, ratio: u && isNum(c.reach) && u.med ? c.reach / u.med : null, n: u ? u.n : 0 });
    });
    const un = age >= 7 ? usual(m, 'now') : null;
    rows.push({ w: 'Now', c: m, ratio: un && isNum(m.reach) && un.med ? m.reach / un.med : null, n: un ? un.n : 0, young: age < 7 });
    return { m, rows, age };
  }
  function postResultHtml(igId){
    const r = postResult(igId); if (!r) return '';
    if (r.none) return '<div class="vn-ins-pr"><div class="vn-ins-prh">How it did</div><p class="vn-sub">' + esc(r.none) + '</p></div>';
    const kw = kindWord(r.m.kind, 1);
    const line = (x) => {
      const bits = MET.map(([k, w]) => isNum(x.c[k]) ? compact(x.c[k]) + ' ' + w : '').filter(Boolean);
      const cmp = isNum(x.ratio) ? times(x.ratio) + ' your usual ' + kw + ' (' + x.n + ' to compare)' : x.young ? 'Still growing' : '';
      return '<div class="vn-ins-prr"><span>' + esc(x.w) + '</span><span>' + esc(bits.join(' · ') || 'No numbers yet') + (cmp ? '<small>' + esc(cmp) + '</small>' : '') + '</span></div>';
    };
    const early = r.rows.length === 1 && r.age > 9
      ? '<p class="vn-sub">Day 2 and day 7 numbers are kept for posts made since this was added, so this one shows its numbers now.</p>'
      : r.rows.length === 1 && r.age < 2 ? '<p class="vn-sub">Day 2 numbers show once it’s two days old.</p>' : '';
    return '<div class="vn-ins-pr"><div class="vn-ins-prh">How it did</div>' + r.rows.map(line).join('') + early + '</div>';
  }
  /* ── Build 941: what you're testing ──────────────────────────────────
     Posts planned here that went out carry a series, partners or a trial
     mark (postplus.js). Each such post a week or more old is set against
     the usual reach for its format (the median of the other posts of that
     format), and each group shows the median of those, with how many posts
     it rests on. A post younger than a week is counted as still growing. */
  function tests(){
    if (!D || !D.hasInsights || !(window.VN && typeof VN.postTags === 'function')) return null;
    const tags = VN.postTags(); if (!tags.length) return { groups: [], tagged: 0 };
    const G = {};
    const add = (key, word, x) => { const g = G[key] = G[key] || { key, word, r: [], young: 0 }; if (x.young) g.young++; else if (isNum(x.r)) g.r.push(x.r); };
    let tagged = 0;
    tags.forEach(t => {
      if (!t.series && !t.partners.length && !t.trial) return;
      const m = kindOfMedia(t.igId); if (!m) return;
      tagged++;
      const age = (Date.now() - Date.parse(m.at)) / 864e5;
      const u = age >= 7 ? usual(m, 'now') : null;
      const x = age < 7 ? { young: true } : { r: u && isNum(m.reach) && u.med ? m.reach / u.med : null };
      if (t.series) add('s:' + t.series.toLowerCase(), t.series, x);
      if (t.partners.length) add('partners', 'With partners', x);
      if (t.trial) add('trial', 'Trial reels', x);
    });
    const groups = Object.keys(G).map(k => { const g = G[k]; return Object.assign(g, { n: g.r.length, med: g.r.length ? median(g.r) : null }); })
      .sort((a, b) => (b.n - a.n) || String(a.word).localeCompare(String(b.word)));
    return { groups, tagged };
  }
  function testsHtml(){
    const T = tests(); if (!T) return '';
    if (!T.groups.length) return '<div class="vn-h2">What you’re testing</div><p class="vn-sub">Give posts a series, partners or the trial reel mark on each post’s sheet. Once they’ve been out a week, each shows here against your usual reach.</p>';
    return '<div class="vn-h2">What you’re testing</div><div class="vn-list">' + T.groups.map(g => {
      const fig = g.n >= 2 ? times(g.med) + ' your usual reach' : g.n === 1 ? times(g.med) + ' your usual, from 1 post' : 'Not a week old yet';
      const sub = [plural(g.n, 'post') + ' compared', g.young ? g.young + ' still growing' : ''].filter(Boolean).join(' · ');
      return '<div class="vn-row vn-ins-static"><span>' + esc(g.word) + '<small>' + esc(sub) + '</small></span><span class="vn-rt">' + esc(fig) + '</span></div>';
    }).join('') + '</div><p class="vn-sub vn-ins-note">Reach against the median of your other posts of the same format. Two or three posts is a hint, not proof.</p>';
  }
  function testsLine(){
    const T = tests(); if (!T || !T.groups.length) return '';
    return '\n• What is being tested (reach vs usual for the format, posts a week or more old): ' + T.groups.map(g => g.word + ' ' + (isNum(g.med) ? times(g.med) : 'n/a') + ' (' + plural(g.n, 'post') + (g.young ? ', ' + g.young + ' still growing' : '') + ')').join('; ');
  }
  // A small figure for a posted tile: how it compares, once a week old.
  function ratioWord(igId){
    const r = postResult(igId); if (!r || r.none) return '';
    const now = r.rows[r.rows.length - 1];
    return isNum(now.ratio) && !now.young ? times(now.ratio) : '';
  }

  /* ── data ────────────────────────────────────────────────────────────── */
  let D = null, A = null, loading = false, err = '', errKind = '', ins = false, fresh = false;
  // Build 1086: when the last read was asked for. A read that brings nothing
  // back (Instagram not linked, an error, an empty answer) must not be asked
  // again by the repaint that follows it, or the page asks forever.
  let lastTry = 0;
  const RETRY = 60 * 1000;
  try { const c = JSON.parse(localStorage.getItem(KEY) || 'null'); if (c && c.fetchedAt) { D = c; A = analyze(D); } } catch(e){}
  function keep(d){
    D = d; A = analyze(D);
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch(e){ try { localStorage.removeItem(KEY); } catch(_){} }
    // Build 937: Social's post sheet and grid read these numbers too.
    try { window.dispatchEvent(new Event('vn:insights')); } catch(e){}
  }
  async function call(body){
    const c = window.__sbClient;
    if (!c) throw Object.assign(new Error('Not signed in'), { kind: 'signin' });
    const r = await c.functions.invoke('instagram', { body });
    if (r.error) {
      let msg = r.error.message || 'request failed';
      try { const d = await r.error.context.json(); if (d && d.error) msg = d.error; } catch(e){}
      throw Object.assign(new Error(msg), { kind: /founders only/i.test(msg) ? 'founder' : '' });
    }
    return r.data || {};
  }
  async function load(force){
    if (loading) return;
    loading = true; lastTry = Date.now(); err = ''; errKind = ''; VN.schedule();
    try {
      const d = await call({ action: 'insights', force: !!force });
      if (d.error && !d.media) { err = d.error; }
      if (d.connected === false) { D = null; A = null; try { localStorage.removeItem(KEY); } catch(e){} errKind = 'notconnected'; }
      else if (d.expired) errKind = 'expired';
      else if (d.fetchedAt) keep(d);
    } catch(e){ err = String(e.message || e); errKind = e.kind || ''; }
    loading = false; paintNow();
  }
  async function reconnect(){
    let j;
    try { toast('Opening Instagram…'); j = await call({ action: 'authurl', insights: true }); }
    catch(e){ toast(String(e.message || e)); return; }
    if (!j || !j.url) { toast('Instagram did not give a link to open'); return; }
    try { sessionStorage.setItem('venia_ig_return', '1'); sessionStorage.setItem('vn_ins_return', '1'); } catch(e){}
    if (has('socNavigate')) socNavigate(j.url); else location.href = j.url;
  }

  /* ── the page ────────────────────────────────────────────────────────── */
  function heat(){
    const B = A.best;
    if (!B || !B.cells.length) return '';
    const max = Math.max(...B.cells.map(c => isNum(c.s) ? c.s : 0), 0.0001);
    const top = new Set(B.slots.map(s => s.wd + ':' + s.b));
    let h = '<div class="vn-ins-heat" role="table" aria-label="Best time to post">'
      + '<div class="vn-ins-hrow vn-ins-hhead" role="row"><span></span>'
      + Array.from({ length: 24 / BLOCK }, (_, b) => '<span role="columnheader">' + esc(blockWord(b)) + '</span>').join('') + '</div>';
    for (let wd = 0; wd < 7; wd++) {
      h += '<div class="vn-ins-hrow" role="row"><span class="vn-ins-hday" role="rowheader">' + DSHORT[wd] + '</span>';
      for (let b = 0; b < 24 / BLOCK; b++) {
        const c = B.cells.find(x => x.wd === wd && x.b === b);
        const v = c && isNum(c.s) ? c.s / max : 0;
        const tip = DAYS[wd] + ' ' + hourWord(b * BLOCK) + ' to ' + hourWord(((b + 1) * BLOCK) % 24)
          + (c && isNum(c.on) ? ', about ' + compact(c.on) + ' followers online' : '')
          + (c && c.n ? ', ' + c.n + ' of your posts' : '');
        h += '<span role="cell" class="vn-ins-cell' + (top.has(wd + ':' + b) ? ' vn-ins-top' : '') + '" style="--a:' + (0.06 + v * 0.94).toFixed(2) + '" title="' + esc(tip) + '"></span>';
      }
      h += '</div>';
    }
    return h + '</div>'
      + '<p class="vn-sub vn-ins-note">' + (B.hasOnline ? 'Darker is more of your followers online, weighed with how your own posts did at that time.' : 'From how your own posts did at each time. Reconnect with insights to add when followers are online.') + ' Times are on this device’s clock.</p>';
  }
  function sugHtml(){
    if (!A.sugg.length) return '<div class="vn-list"><div class="vn-row vn-ins-quiet">Nothing stands out yet. Suggestions appear once there are a few weeks of posts to compare.</div></div>';
    return '<div class="vn-ins-sugg">' + A.sugg.map((s, i) => '<div class="vn-ins-card"><div class="vn-ins-n">' + (i + 1) + '</div><div>'
      + '<div class="vn-ins-ct">' + esc(s.title) + '</div><div class="vn-ins-cw">' + esc(s.why) + '</div>'
      + (s.link ? '<a class="vn-ins-open" href="' + esc(s.link) + '" target="_blank" rel="noopener">Open on Instagram</a>' : '')
      + '</div></div>').join('') + '</div>';
  }
  function totalsHtml(){
    return '<div class="vn-ins-strip">' + A.totals.map(t => '<div><b>' + esc(compact(t.v)) + '</b><span>' + esc(t.k) + '</span></div>').join('') + '</div>'
      + (D.hasInsights && (D.reachByDay || []).length > 2 ? spark(D.reachByDay) : '');
  }
  function spark(rows){
    const v = rows.map(r => +r.v || 0), max = Math.max(...v, 1), w = 300, h = 44;
    const pts = v.map((x, i) => (i * w / (v.length - 1)).toFixed(1) + ',' + (h - 2 - x / max * (h - 6)).toFixed(1)).join(' ');
    return '<div class="vn-ins-spark"><svg viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true"><polyline points="' + pts + '"/></svg>'
      + '<div class="vn-sub">Reached each day, ' + esc(dayShort(rows[0].day + 'T12:00:00')) + ' to ' + esc(dayShort(rows[rows.length - 1].day + 'T12:00:00')) + '</div></div>';
  }
  function worksHtml(){
    const f = A.formats.filter(x => x.n);
    const unit = D.hasInsights ? 'reached' : 'likes and comments';
    let h = '<div class="vn-list">' + f.map(x => '<div class="vn-row vn-ins-static"><span>' + esc(cap(kindWord(x.kind, 2))) + '<small>' + x.n + ' recent ' + esc(kindWord(x.kind, x.n)) + '</small></span>'
      + '<span class="vn-rt">' + esc(compact(x.med)) + ' ' + unit + ' each' + (isNum(x.saveRate) ? '<br>' + esc(pct(x.saveRate)) + ' saved' : '') + '</span></div>').join('') + '</div>';
    if (A.top.length) {
      h += '<div class="vn-sec">Top posts</div><div class="vn-list">' + A.top.map(m => {
        const bits = D.hasInsights
          ? [isNum(m.reach) ? compact(m.reach) + ' reached' : '', isNum(m.saved) ? compact(m.saved) + ' saves' : '', isNum(m.shares) ? compact(m.shares) + ' shares' : '']
          : [isNum(m.likes) ? compact(m.likes) + ' likes' : '', isNum(m.comments) ? compact(m.comments) + ' comments' : ''];
        return '<a class="vn-row vn-ins-post" href="' + esc(m.permalink || '#') + '" target="_blank" rel="noopener">'
          + (m.mediaUrl ? '<img src="' + esc(m.mediaUrl) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '<i></i>')
          + '<span class="vn-ins-pt">' + esc(dayShort(m.at) + ' · ' + cap(kindWord(m.kind, 1))) + '<small>' + esc(bits.filter(Boolean).join(' · ')) + '</small></span>'
          + '<span class="vn-chev" aria-hidden="true">›</span></a>';
      }).join('') + '</div>';
    }
    return h;
  }
  function bars(list, name){
    return '<div class="vn-ins-bars">' + list.map(r => '<div class="vn-ins-bar"><span>' + esc(name ? name(r.k) : r.k) + '</span><i><b style="width:' + Math.max(2, Math.round(r.p * 100)) + '%"></b></i><em>' + esc(pct(r.p, 0)) + '</em></div>').join('') + '</div>';
  }
  function audienceHtml(){
    const a = A.audience; if (!a) return '';
    const g = { F: 'Women', M: 'Men', U: 'Not said' };
    return '<div class="vn-h2">Who follows you</div><div class="vn-ins-aud">'
      + (a.age.length ? '<div><div class="vn-sec">Age</div>' + bars(a.age) + '</div>' : '')
      + (a.gender.length ? '<div><div class="vn-sec">Gender</div>' + bars(a.gender, k => g[k] || k) + '</div>' : '')
      + (a.city.length ? '<div><div class="vn-sec">Top cities</div>' + bars(a.city, k => String(k).split(',')[0]) + '</div>' : '')
      + (a.country.length ? '<div><div class="vn-sec">Top countries</div>' + bars(a.country, country) + '</div>' : '')
      + '</div>';
  }
  function html(){
    const acc = (D && D.account) || {};
    if (errKind === 'signin') return box('Sign in to see Insights', 'Insights reads the Instagram account linked to this workspace.', '');
    if (errKind === 'founder') return box('Only the owners can see Insights', 'Instagram statistics are read with the owners’ connection.', '');
    if (errKind === 'notconnected') return box('Connect Instagram to see what’s working', 'Insights reads your posts and followers and suggests when and what to post. It can’t post anything.', '<button type="button" class="vn-pri" data-ins="reconnect">Connect Instagram</button>');
    if (errKind === 'expired') return box('The Instagram connection has expired', 'Reconnect once and Insights picks up where it left off.', '<button type="button" class="vn-pri" data-ins="reconnect">Reconnect Instagram</button>');
    if (!D) return loading ? box('Reading Instagram…', 'This takes a few seconds the first time.', '') : box('Couldn’t read Instagram just now', err || 'Try again in a moment.', '<button type="button" class="vn-btn" data-ins="refresh">Try again</button>');
    let h = '<div class="vn-ins-head"><div><b>@' + esc(acc.username || 'instagram') + '</b>' + (isNum(acc.followers) ? ' · ' + esc(compact(acc.followers)) + ' followers' : '')
      + '<div class="vn-sub">' + (loading ? 'Updating…' : 'Updated ' + esc(ago(D.fetchedAt))) + (err ? ' · ' + esc(err.slice(0, 80)) : '') + '</div></div>'
      + '<div class="vn-ins-acts"><button type="button" class="vn-btn" data-ins="refresh"' + (loading ? ' disabled' : '') + '>Refresh</button>'
      + '<button type="button" class="vn-btn" data-ins="enigma">✦ Plan posts with Enigma</button></div></div>';
    if (!D.hasInsights) {
      h += '<div class="vn-ins-banner"><div><b>Add reach, best times and audience</b><div class="vn-sub">'
        + (D.why === 'permission' || !D.why
          ? 'Instagram is linked with basic access, so this page works from likes and comments. Reconnect once to let VENIA OS read statistics. It still can’t post.'
          : 'Instagram didn’t share statistics: ' + esc(String(D.why).slice(0, 120)) + '. Statistics need a business or creator account with at least 100 followers.')
        + '</div></div><button type="button" class="vn-pri" data-ins="reconnect">Reconnect with insights</button></div>';
    }
    h += '<div class="vn-h2">What to do next</div>' + sugHtml();
    h += splitHtml();
    h += '<div class="vn-ins-two"><div><div class="vn-h2">Best time to post</div>' + (A.best && A.best.cells.some(c => isNum(c.s)) ? heat() : '<p class="vn-sub">Not enough posts yet to tell.</p>') + '</div>'
      + '<div><div class="vn-h2">Last 28 days</div>' + totalsHtml() + '</div></div>';
    h += '<div class="vn-h2">What works</div>' + worksHtml();
    h += testsHtml();
    h += audienceHtml();
    return h;
  }
  const box = (t, w, b) => '<div class="vn-ins-empty"><div class="vn-h2">' + esc(t) + '</div><p class="vn-sub">' + esc(w) + '</p>' + b + '</div>';
  function onClick(ev){
    const b = ev.target.closest('[data-ins]'); if (!b) return;
    const k = b.dataset.ins;
    if (k === 'refresh') load(true);
    else if (k === 'reconnect') reconnect();
    else if (k === 'enigma') {
      // Build 924: send it, so one tap gets an answer. Enigma reads these
      // numbers with every message (context below); any change it proposes
      // still waits on a Do it card.
      const q = 'Plan next week’s Instagram posts around my best times and what works, from Social › Insights.';
      try { if (typeof window.skSend === 'function') { window.skSend(q); return; } } catch(e){}
      if (!VN.askEnigma(q)) toast('Enigma isn’t available on this screen');
    }
  }

  /* ── fitting into Social ─────────────────────────────────────────────── */
  const sectionSocial = () => { const a = $('#cp-screen-mk .ag-nav-item.active'); return !!a && /'social'/.test(a.getAttribute('onclick') || ''); };
  let lastHtml = '';
  function pane(sc){
    const work = $('.ag-work', sc); if (!work) return null;
    let p = $(':scope > .vn-ins-pane', work);
    if (!p) {
      p = document.createElement('div'); p.className = 'vn-ins-pane';
      const seg = $(':scope > .vn-seg', work), tb = $(':scope > .ag-topbar', work);
      (seg || tb) ? (seg || tb).insertAdjacentElement('afterend', p) : work.insertBefore(p, work.firstChild);
      p.addEventListener('click', onClick);
      lastHtml = '';
    }
    return p;
  }
  function paint(sc){
    if (!sc) return;
    if (ins && !sectionSocial()) ins = false;
    sc.classList.toggle('vn-ins', ins);
    const p = pane(sc); if (!p) return;
    if (ins) {
      const seg = $(':scope > .vn-seg', p.parentNode);
      if (seg && p.previousElementSibling !== seg) seg.insertAdjacentElement('afterend', p);
      const h = html(); if (h !== lastHtml) { p.innerHTML = h; lastHtml = h; }
      // Build 924: every time Insights opens, ask the server (it keeps its
      // own one-hour copy, so this is cheap). The copy on this device only
      // paints the page at once; it never decides whether to ask, so a
      // reconnect or another device's newer read shows straight away.
      // Build 1086: opening Insights always asks (fresh). After that, a missing
      // or old copy asks again only once a minute, never on every repaint.
      if (!loading && (fresh || ((!D || Date.now() - Date.parse(D.fetchedAt) > STALE) && Date.now() - lastTry > RETRY))) { fresh = false; errKind = ''; load(false); }
    }
    calendarHint(sc);
  }
  function paintNow(){ const sc = $('#cp-screen-mk'); if (sc) paint(sc); VN.schedule(); }
  // One quiet line on Calendar, from the last numbers read. No call is made.
  function calendarHint(sc){
    let el = $('.vn-ins-hint', sc);
    const view = (() => { const b = $('.soc-views .soc-view.active', sc); const m = b && /socGo\('([a-z]+)'/.exec(b.getAttribute('onclick') || ''); return m ? m[1] : ''; })();
    const slots = (!ins && sectionSocial() && view === 'calendar' && A && A.best) ? A.best.slots : [];
    if (!slots.length) { if (el) el.remove(); return; }
    const content = $$('.ag-work > .ag-content', sc).find(c => c.offsetParent !== null);
    if (!content) return;
    const t = 'Best times to post: ' + slots.slice(0, 2).map(s => DSHORT[s.wd] + ' ' + hourWord(s.peakH)).join(' · ');
    if (!el) { el = document.createElement('button'); el.type = 'button'; el.className = 'vn-ins-hint'; el.addEventListener('click', () => { ins = true; fresh = true; paintNow(); }); }
    if (el.parentNode !== content || content.firstElementChild !== el) content.insertBefore(el, content.firstChild);
    const w = t + '  ›  Insights';
    if (el.textContent !== w) el.textContent = w;
  }
  function patch(){
    const m = VN.mods && VN.mods.mk;
    if (!m || m.__ins) return !!m;
    m.__ins = true;
    m.views.forEach(v => {
      const g = v.go, is = v.is;
      v.go = () => { ins = false; if (typeof g === 'function') g(); else if (v.nav) VN.clickNav('mk', v.nav); VN.schedule(); };
      v.is = () => !ins && (typeof is === 'function' ? !!is() : false);
    });
    m.views.push({ label: 'Insights', go: () => {
      ins = true; fresh = true;
      if (!sectionSocial()) VN.clickNav('mk', "'social'");
      setTimeout(paintNow, 140); VN.schedule();
    }, is: () => ins });
    (m.more || []).forEach(v => {
      if (!v || v === '-' || v.head) return;
      const g = v.go, nav = v.nav;
      if (typeof g === 'function') v.go = () => { ins = false; g(); };
      else if (nav) v.go = () => { ins = false; VN.clickNav('mk', nav); };
    });
    const after = m.after, home = m.home;
    m.after = (sc) => { if (typeof after === 'function') after(sc); try { paint(sc); } catch(e){ console.warn('[VN] insights', e); } };
    m.home = () => { ins = false; if (typeof home === 'function') home(); };
    VN.schedule();
    return true;
  }
  // voice.js registers Social; anything that registers it again is patched again.
  const reg = VN.module;
  VN.module = function(key, cfg){ const r = reg.apply(this, arguments); if (key === 'mk') patch(); return r; };
  patch();

  /* ── Enigma reads the same numbers ───────────────────────────────────── */
  function context(){
    if (!A || !A.ok || !D) return '';
    const acc = D.account || {};
    const L = ['Instagram insights for @' + (acc.username || '') + ' (read only, Social › Insights, read ' + ago(D.fetchedAt) + (D.hasInsights ? '' : '; basic access, so likes and comments only') + '):'];
    if (isNum(acc.followers)) L.push('• Followers: ' + acc.followers);
    if (A.totals) L.push('• Last 28 days: ' + A.totals.map(t => t.k + ' ' + (isNum(t.v) ? Math.round(t.v) : 'n/a')).join(', '));
    if (A.best && A.best.slots.length) L.push('• Best times to post (device clock): ' + A.best.slots.map(s => DAYS[s.wd] + ' ' + hourWord(s.peakH)).join(', '));
    if (A.formats.length) L.push('• By format (median ' + A.metric + ' per post): ' + A.formats.map(f => kindWord(f.kind, 2) + ' ' + Math.round(f.med || 0) + ' (' + f.n + ' posts' + (isNum(f.saveRate) ? ', ' + pct(f.saveRate) + ' saved' : '') + ')').join('; '));
    if (A.split) L.push('• Reach from non-followers, 28 days: ' + pct(A.split.share, 0) + ' of ' + Math.round(A.split.total) + ' accounts' + (A.split.formats.some(f => isNum(f.share)) ? ' (' + A.split.formats.filter(f => isNum(f.share)).map(f => f.word + ' ' + pct(f.share, 0)).join(', ') + ')' : ''));
    if (A.cadence) L.push('• Last post ' + A.cadence.daysSince + ' days ago; about ' + (Math.round(A.cadence.perWeek * 10) / 10) + ' posts a week over 8 weeks');
    if (A.audience) {
      const top = (l, f) => l.slice(0, 3).map(r => (f ? f(r.k) : r.k) + ' ' + pct(r.p, 0)).join(', ');
      L.push('• Followers: ages ' + top(A.audience.age.slice().sort((a, b) => b.p - a.p)) + '; cities ' + top(A.audience.city) + '; countries ' + top(A.audience.country, country));
    }
    const tl = testsLine(); if (tl) L.push(tl.slice(1));
    if (A.allSugg.length) L.push('• Suggestions: ' + A.allSugg.map(s => s.title + ' (' + s.why + ')').join(' | '));
    return '\n' + L.join('\n') + '\n';
  }
  // Build 938: the brands saved under Brand › Competitors, by name and note,
  // so Enigma can weigh them when it plans posts. Names only; nothing is
  // fetched from those accounts.
  function watchLine(){
    let w = [];
    try { w = JSON.parse(localStorage.getItem('venia-brand-watch') || '[]'); } catch(e){ w = []; }
    if (!Array.isArray(w)) return '';
    const names = w.filter(x => x && x.brand).slice(0, 15).map(x => String(x.brand).trim() + (x.notes ? ' (' + String(x.notes).replace(/\s+/g, ' ').trim().slice(0, 60) + ')' : ''));
    return names.length ? '\nBrands this brand watches (Brand › Competitors; names only, no data read from them): ' + names.join('; ') + '\n' : '';
  }
  // The classic script may define agentSocialContext after this file runs, so
  // the wrap is checked for a minute and put back if it was replaced.
  function hookEnigma(){
    const o = window.agentSocialContext;
    if (typeof o !== 'function') return false;
    if (o.__vnIns) return true;
    const w = function(){ const r = o.apply(this, arguments); try { return on() ? (r || '') + context() + watchLine() : r; } catch(e){ return r; } };
    w.__vnIns = true;
    window.agentSocialContext = w;
    return true;
  }
  let tries = 0;
  const hk = setInterval(() => { hookEnigma(); if (++tries > 60) clearInterval(hk); }, 1000);
  hookEnigma();

  // Build 931: back from Instagram after "Reconnect with insights": land on
  // Insights again (Social's own landing opens the grid first) and read fresh.
  try {
    if (sessionStorage.getItem('vn_ins_return') === '1') {
      sessionStorage.removeItem('vn_ins_return');
      setTimeout(() => { ins = true; fresh = true; paintNow(); }, 1400);
    }
  } catch(e){}

  VN.insights = { analyze, data: () => D, open: () => { ins = true; fresh = true; paintNow(); }, load, context,
    // Build 937: Social's post sheet and grid read these.
    postResult, postResultHtml, ratioWord, ensure: () => { if (!loading && (!D || Date.now() - Date.parse(D.fetchedAt) > STALE) && Date.now() - lastTry > RETRY) load(false); } };
})();
