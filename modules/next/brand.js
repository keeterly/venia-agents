/* VENIA OS next design: Brand, refined (Build 784). Before 784 Brand lived in
   voice.js beside Press and Social; it has its own file now, loaded after
   voice.js from next.js's file list, so Press and Social are untouched.
   PRESENTATION ONLY. Nothing here writes STATE, calls save() or keeps storage.
   It reads STATE.brPrefs, STATE.brTone, the brand documents and the
   ready-made blurbs (bpGet, which only reads). Every button opens a classic
   page, row or field (agNav through the app's own nav items, brOpenDoc,
   agentSend, cpGoto) and only on a tap; classic parts that give way are
   hidden with classes under html.vn-on.
   - Kit is home (the classic Overview page, whose stat strip, cards and lists
     are hidden): one "Next step" saying what is still missing from the brand
     kit, then the six things people come for, each one tap away: colours,
     fonts, logo, voice, description, library.
   - Voice keeps its folded rows; its status line now tells the truth when no
     tone document is installed (the built-in voice is running).
   - Identity and Library read in plain words, one heading each.
   Logo and font FILES have no store in the app: the kit points to a
   ready-made blurb named "Logo" or "Fonts" (a classic tool with its own Copy)
   until a classic file store exists. */
(function(){
  'use strict';
  if (!window.VN || VN.__vnBrand) return;
  VN.__vnBrand = true;
  const esc = VN.esc, $ = VN.$, $$ = VN.$$;
  const safe = (f, d) => { try { const v = f(); return v == null ? d : v; } catch(e){ return d; } };
  const txt = (el) => el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : '';
  const setTxt = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };
  const setCls = (el, c, on) => { if (el && el.classList.contains(c) !== !!on) el.classList.toggle(c, !!on); };
  const SC = () => $('#cp-screen-br');

  function section(){
    const a = $('#cp-screen-br .ag-nav-item.active');
    const oc = a ? (a.getAttribute('onclick') || '') : '';
    const m = /agNav\('[a-z]+','([^']+)'/.exec(oc);
    if (m) return m[1];
    const f = /^([a-zA-Z]+)\(/.exec(oc);
    return f ? f[1] : 'overview';
  }
  const content = (sc) => sc && ($$(':scope .ag-work > .ag-content', sc).find(c => c.offsetParent !== null) || $(':scope .ag-work > .ag-content', sc));
  const classicBtn = (root, frag) => root ? $$('button', root).find(b => (b.getAttribute('onclick') || '').indexOf(frag) >= 0) || null : null;
  function ownPrimary(act, cls, label, target){
    let b = $(':scope > .' + cls, act);
    if (!target) { if (b) b.remove(); return null; }
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.className = 'ag-btn ag-btn-primary ag-btn-sm ' + cls;
      b.addEventListener('click', () => { const t = b.__target; if (t && t.isConnected) t.click(); });
      act.insertBefore(b, act.firstChild);
    }
    b.__target = target; setTxt(b, label);
    return b;
  }
  /* Classic content re-renders inside .ag-work; follow it. Our own nodes are
     ignored, so painting never feeds itself. */
  function watch(){
    const sc = SC(); if (!sc || sc.__vnBrandWatch) return;
    const work = $(':scope .ag-work', sc); if (!work) return;
    sc.__vnBrandWatch = true;
    let t = 0;
    const ours = (n) => n.nodeType !== 1 || (n.className && typeof n.className === 'string' && /(^|\s)vn-/.test(n.className));
    new MutationObserver(list => {
      if (!sc.classList.contains('vn-active')) return;
      for (const r of list) {
        if (r.target.closest && r.target.closest('.vn-br-row, .vn-br-kit, .vn-br-libtop, .vn-br-health')) continue;
        const nodes = [...r.addedNodes, ...r.removedNodes];
        if (!nodes.length || nodes.every(ours)) continue;
        if (!t) t = setTimeout(() => { t = 0; VN.schedule(); }, 60);
        return;
      }
    }).observe(work, { childList: true, subtree: true });
  }

  /* ── what the kit reads (read only) ──────────────────────────────────── */
  const prefs = () => safe(() => { const p = (window.VeniaOS && VeniaOS.get('core.brand.prefs')) || STATE.brPrefs; return p && typeof p === 'object' && !Array.isArray(p) ? p : {}; }, {});
  const tone = () => safe(() => { const t = STATE.brTone; return t && typeof t === 'object' && !Array.isArray(t) ? t : {}; }, {});
  const blurbs = () => safe(() => { const b = typeof window.bpGet === 'function' ? window.bpGet() : null; return Array.isArray(b) ? b.filter(x => x && typeof x === 'object') : []; }, []);
  const docs = () => safe(() => typeof window.brLibraryDocs === 'function' ? window.brLibraryDocs() : [], []);
  const val = (s) => String(s == null ? '' : s).trim();
  const blurb = (re) => blurbs().find(b => re.test(val(b.title))) || null;
  const descBlurb = () => {
    const all = blurbs();
    return all.find(b => b.id === 'bp2' && val(b.text)) || all.find(b => b.id === 'bp1' && val(b.text))
      || all.find(b => /brand description/i.test(val(b.title)) && val(b.text))
      || all.find(b => b.id === 'bp2') || all.find(b => /brand description/i.test(val(b.title))) || null;
  };
  const FONT = /\b(fonts?|typefaces?|type)\b/i, LOGO = /\blogos?\b/i;

  /* Colours from the notes box: "Ink #141414, bone #EDE6DA, slate". A swatch
     only for a real code or a colour name the browser knows. */
  function colours(){
    const raw = val(prefs().palette); if (!raw) return [];
    return raw.split(/[,;\n·|/]+|\s+and\s+/i).map(s => s.trim()).filter(Boolean).slice(0, 8).map(part => {
      const hx = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})\b/i.exec(part);
      const name = part.replace(hx ? hx[0] : '', '').replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
      let fill = hx ? hx[0] : '';
      if (!fill && /^[a-z]{3,20}$/i.test(name) && window.CSS && CSS.supports && CSS.supports('color', name.toLowerCase())) fill = name.toLowerCase();
      return { name: name || (hx ? hx[0].toUpperCase() : part), code: hx ? hx[0].toUpperCase() : '', fill };
    });
  }

  /* The parts of a finished kit, in the order to do them. */
  /* Build 884: VENIA's tone document (16,000 words of voice, words to limit
     and rules, in use for every draft) answers the Kit's Voice and Words, so
     the Kit doesn't ask for them again in three words. */
  const toneDoc = () => safe(() => { const d = window.veniaToneDoc && window.veniaToneDoc(); return d && typeof window.veniaToneDocCheck === 'function' && window.veniaToneDocCheck(d.body).ok ? d : null; }, null);
  function parts(){
    const p = prefs(), t = tone(), fb = blurb(FONT), lb = blurb(LOGO), db = descBlurb(), td = toneDoc();
    const n = (k) => Array.isArray(t[k]) ? t[k].length : 0;
    return [
      { k: 'oneliner', name: 'one-line description', done: !!val(p.oneliner), text: 'Add a one-line description', sub: 'The sentence that says what you make.', label: 'Add it', go: () => toField('brp-oneliner') },
      { k: 'colours', name: 'colours', done: !!val(p.palette), text: 'Add your colours', sub: 'By name or code, like bone #EDE6DA, so decks and posts match.', label: 'Add colours', go: () => toField('brp-palette') },
      { k: 'fonts', name: 'fonts', done: !!(fb && val(fb.text)), text: 'Name your fonts', sub: fb ? 'Write them in your Fonts blurb.' : 'Add a ready-made blurb called Fonts and write them there.', label: fb ? 'Open Fonts' : 'Open blurbs', go: () => toBlurb(fb && fb.id) },
      { k: 'logo', name: 'logo', done: !!(lb && val(lb.text)), text: 'Say where your logo files are', sub: lb ? 'A link or folder, in your Logo blurb.' : 'A link or folder, in a ready-made blurb called Logo.', label: lb ? 'Open Logo' : 'Open blurbs', go: () => toBlurb(lb && lb.id) },
      { k: 'voice', name: 'voice in three words', done: !!val(p.voice) || !!td, text: 'Describe your voice in three words', sub: 'So a new writer knows how you sound.', label: 'Add them', go: () => toField('brp-voice') },
      { k: 'words', name: 'words to use and avoid', done: (n('approved') > 0 && n('avoid') > 0) || !!td, text: 'Add words to use and avoid', sub: 'Every draft is checked against them.', label: 'Add words', go: () => toRow('words') },
      { k: 'desc', name: 'brand description', done: !!(db && val(db.text)), text: 'Write your brand description', sub: 'The paragraph editors paste. The press kit uses it.', label: 'Write it', go: () => toBlurb(db && db.id) },
      { k: 'customer', name: 'who it is for', done: !!val(p.customer), text: 'Say who it is for', sub: 'The customer you design for, in a line.', label: 'Add it', go: () => toField('brp-customer') }
    ];
  }

  /* ── where a tap goes: always the app's own nav item, then a field ───── */
  const OPEN = new Set();            // which folded Voice rows are open: this page view only
  function toField(id){
    VN.clickNav('br', "'br-prefs'");
    setTimeout(() => { const el = document.getElementById(id); if (el) { el.scrollIntoView({ block: 'center' }); if (!VN.isPhone()) try { el.focus({ preventScroll: true }); } catch(e){} } }, 260);
  }
  function toRow(key){ OPEN.add(key); VN.clickNav('br', "'tone'"); VN.schedule(); }
  function toBlurb(id){
    OPEN.add('boiler');
    VN.clickNav('br', "'tone'"); VN.schedule();
    setTimeout(() => {
      const el = id ? document.getElementById('bpblock-' + id) : document.getElementById('br-boilerplate');
      if (el) el.scrollIntoView({ block: id ? 'center' : 'start' });

    }, 320);
  }
  const toLib = () => VN.clickNav('br', "'library'");

  /* ── Kit (home) ───────────────────────────────────────────────────────── */
  const clip = (s, n) => { s = val(s).replace(/\s+/g, ' '); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  function nextHTML(all){
    const done = all.filter(x => x.done).length, left = all.filter(x => !x.done), n = left[0];
    const bar = '<span class="vn-br-bar" aria-hidden="true"><i style="width:' + Math.round(done / all.length * 100) + '%"></i></span>';
    if (!n) return '<div class="vn-br-next"><div class="vn-br-next-t"><span>Where it stands</span><b>Your brand kit is complete</b>'
      + '<small>All ' + all.length + ' parts are in. Change any of them in Identity or Voice.</small>' + bar + '</div></div>';
    // Build 826 (design rules): the step and one line; the tiles below show what is missing.
    return '<div class="vn-br-next"><div class="vn-br-next-t"><span>' + (done === 0 ? 'Start your brand kit' : 'Next step · ' + done + ' of ' + all.length + ' done') + '</span>'
      + '<b>' + esc(n.text) + '</b><small>' + esc(n.sub) + '</small></div>'
      + '<button type="button" class="vn-br-next-b" data-go="next">' + esc(n.label) + '</button></div>';
  }
  function tile(key, title, body, foot, empty){
    return '<button type="button" class="vn-br-tile' + (empty ? ' vn-br-tempty' : '') + '" data-go="' + key + '"><span class="vn-br-tile-h">' + esc(title) + '<i aria-hidden="true">›</i></span>'
      + '<span class="vn-br-tile-b">' + body + '</span>' + (foot ? '<small>' + esc(foot) + '</small>' : '') + '</button>';
  }
  const none = (s) => '<span class="vn-br-none">' + esc(s || 'Not added yet') + '</span>';
  function kitHTML(){
    const all = parts(), p = prefs(), t = tone(), cs = colours(), fb = blurb(FONT), lb = blurb(LOGO), db = descBlurb(), ds = docs();
    const sw = cs.length ? '<span class="vn-br-sws">' + cs.slice(0, 6).map(c => '<span class="vn-br-sw"><span class="vn-br-chip' + (c.fill ? '' : ' blank') + '"' + (c.fill ? ' style="background:' + esc(c.fill) + '"' : '') + '></span>'
      + '<span class="vn-br-swt">' + esc(clip(c.name, 18)) + (c.code && c.code.toLowerCase() !== c.name.toLowerCase() ? '<small>' + esc(c.code) + '</small>' : '') + '</span></span>').join('') + '</span>' : none();
    const lines = (s, n) => esc(val(s).split(/\n+/).map(x => x.trim()).filter(Boolean).slice(0, n).join('\n'));
    const fonts = fb && val(fb.text) ? '<span class="vn-br-pre">' + lines(fb.text, 3) + '</span>' : none();
    const logo = lb && val(lb.text) ? '<span class="vn-br-pre">' + lines(lb.text, 3) + '</span>' : none();
    const ap = Array.isArray(t.approved) ? t.approved.length : 0, av = Array.isArray(t.avoid) ? t.avoid.length : 0;
    const td = toneDoc();
    const voice = val(p.voice) ? '<span class="vn-br-big">' + esc(clip(p.voice, 60)) + '</span>' : td ? '<span class="vn-br-big">Tone document in use</span>' : none();
    const vfoot = ap || av ? ap + ' to use · ' + av + ' to avoid' : td ? clip(td.title || 'Your tone document', 40) : 'No words to use or avoid yet';
    const dtext = (db && val(db.text)) || val(p.oneliner);
    const desc = dtext ? '<span class="vn-br-para">' + esc(clip(dtext, 160)) + '</span>' : none();
    const lib = ds.length ? '<span class="vn-br-big">' + esc(plural(ds.length, 'document')) + '</span>' : none('Nothing saved yet');
    return nextHTML(all)
      + '<div class="vn-br-tiles">'
      + tile('colours', 'Colours', sw, '', !cs.length)
      + tile('fonts', 'Fonts', fonts, '', !(fb && val(fb.text)))
      + tile('logo', 'Logo', logo, '', !(lb && val(lb.text)))
      + tile('voice', 'Voice', voice, ap || av || td ? vfoot : '', !val(p.voice) && !td)
      + tile('desc', 'Description', desc, '', !dtext)
      + tile('lib', 'Library', lib, '', !ds.length)
      + '</div>';
    // Build 826: no foot note about the press kit; Press says it where it is used.
  }
  function kit(c){
    let k = $(':scope > .vn-br-kit', c);
    if (!k) {
      k = document.createElement('div'); k.className = 'vn-br-kit';
      k.addEventListener('click', ev => {
        const b = ev.target.closest('[data-go]'); if (!b) return;
        const g = b.dataset.go, ps = parts();
        const part = (key) => ps.find(x => x.k === key);
        if (g === 'next') { const n = ps.find(x => !x.done); if (n) n.go(); }
        else if (g === 'colours') toField('brp-palette');
        else if (g === 'fonts') part('fonts').go();
        else if (g === 'logo') part('logo').go();
        else if (g === 'voice') { VN.clickNav('br', "'tone'"); }
        else if (g === 'desc') part('desc').go();
        else if (g === 'lib') toLib();
        else if (g === 'press') { try { window.cpGoto('pr'); } catch(e){} }
        VN.schedule();
      });
      c.insertBefore(k, c.firstChild);
    } else if (c.firstElementChild !== k) c.insertBefore(k, c.firstChild);
    const h = kitHTML();
    if (k.__sig !== h) { k.__sig = h; k.innerHTML = h; }
  }

  /* ── Voice: the folded rows (Build 758) and a truthful status line ───── */
  function brBlocks(c){
    const kids = [...c.children].filter(k => !k.classList.contains('vn-br-row') && !k.classList.contains('vn-br-health'));
    const find = (fn) => kids.find(fn) || null;
    return {
      intro: find(k => /voice ships with the app/i.test(txt(k).slice(0, 200)) || !!classicBtn(k, 'brEditToneDoc')),
      words: find(k => /approved vocabulary/i.test(txt(k)) && /words to avoid/i.test(txt(k))),
      phrases: find(k => /example phrases/i.test(txt(k).slice(0, 80))),
      guard: find(k => !!$('#br-toneGuard', k)),
      boiler: find(k => k.id === 'br-boilerplate')
    };
  }
  function countLine(block, re){
    if (!block) return '';
    const cols = $$(':scope > div', block);
    const n = (col) => { const items = $$('span, li, .ag-tone-chip, [data-word]', col).filter(x => !x.querySelector('*') && txt(x) && !/^(none yet|\+ ?add.*)$/i.test(txt(x))); return /none yet/i.test(txt(col)) && !items.length ? 0 : items.length; };
    return re(cols, n);
  }
  function foldRow(c, key, block, title, sub){
    if (!block) return;
    let r = block.previousElementSibling;
    if (!r || !r.classList.contains('vn-br-row') || r.dataset.k !== key) {
      r = document.createElement('button'); r.type = 'button'; r.className = 'vn-row vn-br-row'; r.dataset.k = key;
      r.innerHTML = '<span class="vn-br-main"><span class="vn-br-t"></span><small></small></span><span class="vn-br-chev" aria-hidden="true">›</span>';
      r.addEventListener('click', () => { if (OPEN.has(key)) OPEN.delete(key); else OPEN.add(key); VN.schedule(); });
      block.insertAdjacentElement('beforebegin', r);
    }
    setTxt($('.vn-br-t', r), title); setTxt($('small', r), sub);
    const open = OPEN.has(key);
    if (r.getAttribute('aria-expanded') !== String(open)) r.setAttribute('aria-expanded', String(open));
    setCls(r, 'open', open);
    setCls(block, 'vn-br-fold', true); setCls(block, 'vn-br-open', open);
  }
  function voice(sc, c){
    const b = brBlocks(c);
    if (b.intro) {
      setCls(b.intro, 'vn-br-intro', true);
      let hl = b.intro.previousElementSibling;
      if (!hl || !hl.classList.contains('vn-br-health')) {
        hl = document.createElement('div'); hl.className = 'vn-br-health';
        hl.innerHTML = '<span class="vn-br-dot" aria-hidden="true"></span><span class="vn-br-ht"></span><span class="vn-br-acts"></span>';
        hl.addEventListener('click', ev => { const a = ev.target.closest('[data-oc]'); if (!a) return; const t = classicBtn(b.intro.isConnected ? b.intro : brBlocks(content(sc)).intro, a.dataset.oc); if (t) t.click(); VN.schedule(); });
        b.intro.insertAdjacentElement('beforebegin', hl);
      }
      const installed = safe(() => !!window.veniaToneDoc(), !!classicBtn(b.intro, 'brEditToneDoc'));
      const bad = $$('span', b.intro).find(x => /●/.test(txt(x)) && /not/i.test(txt(x)));
      const rest = bad && bad.nextElementSibling;
      const why = txt(rest).replace(/^—\s*/, '');
      let line, state;
      if (!installed) { line = 'You are using the built-in voice. Install the tone system to make it your own.'; state = 'base'; }
      else if (bad && /empty/i.test(why)) { line = 'Your tone document is empty, so drafts use the built-in voice.'; state = 'warn'; }
      else if (bad) { line = (txt(bad).replace(/^●\s*/, '').replace(/\bNOT\b/, 'not') + ': ' + why).trim(); state = 'warn'; }
      else { line = 'Your tone document is in use. Every draft writes with it.'; state = 'ok'; }
      setTxt($('.vn-br-ht', hl), line.charAt(0).toUpperCase() + line.slice(1));
      setCls(hl, 'warn', state === 'warn'); setCls(hl, 'base', state === 'base');
      const acts = $('.vn-br-acts', hl);
      const others = $$('button[onclick]', b.intro).filter(x => !/brEditToneDoc/.test(x.getAttribute('onclick')));
      const sig = others.map(x => txt(x)).join('|');
      if (acts.__sig !== sig) {
        acts.__sig = sig;
        acts.innerHTML = others.map(x => '<button type="button" class="vn-br-pill" data-oc="' + esc((/^([a-zA-Z]+)\(/.exec(x.getAttribute('onclick')) || [])[1] || '') + '">' + esc(txt(x)) + '</button>').join('');
      }
    }
    const words = countLine(b.words, (cols, n) => { const a = cols[0] ? n(cols[0]) : 0, v = cols[1] ? n(cols[1]) : 0; return a || v ? a + ' to use · ' + v + ' to avoid' : 'None yet'; });
    foldRow(c, 'words', b.words, 'Words to use and avoid', words);
    const ph = b.phrases ? (/none yet/i.test(txt(b.phrases)) ? 'None yet' : 'Phrases the drafts can lean on') : '';
    foldRow(c, 'phrases', b.phrases, 'Example phrases', ph);
    const g = b.guard && $('#br-toneGuard', b.guard);
    foldRow(c, 'guard', b.guard, 'Tone guard', g && g.options[g.selectedIndex] ? txt(g.options[g.selectedIndex]) : '');
    const bp = b.boiler ? $$('#boilerplate-blocks > div input', b.boiler).map(i => i.value).filter(Boolean) : [];
    foldRow(c, 'boiler', b.boiler, 'Ready-made blurbs', bp.length ? bp.length + ' blurbs: ' + bp.slice(0, 3).join(', ') + (bp.length > 3 ? '…' : '') : 'Bio, signature, press kit text');
    const rows = $$(':scope > .vn-br-row', c);
    rows.forEach((r, i) => { setCls(r, 'first', i === 0); setCls(r, 'last', i === rows.length - 1); });
  }

  /* ── Identity: plain labels on the classic form (text only) ──────────── */
  const LABEL = {
    'brp-oneliner': 'One-line description', 'brp-customer': 'Who it is for', 'brp-manifesto': 'What you stand for',
    'brp-aesthetic': 'Look and feel', 'brp-palette': 'Colours, by name or code', 'brp-refs': 'References (brands, artists, films)',
    'brp-voice': 'Your voice in three words', 'brp-agentNotes': 'Anything else the assistant should know'
  };
  const CARD = { 'Brand Identity': 'About the brand', 'Visual Direction': 'Look', 'Voice Character': 'Voice' };
  function identity(c){
    Object.keys(LABEL).forEach(id => { const i = document.getElementById(id); const l = i && i.previousElementSibling; if (l && l.classList.contains('ag-pref-label')) setTxt(l, LABEL[id]); });
    $$('.ag-pref-card-title', c).forEach(t => { const w = CARD[txt(t)]; if (w) setTxt(t, w); });
    // Build 826: Save and Cancel only once something changed.
    const save = classicBtn(c, 'brSavePrefs'), row = save && save.parentElement;
    if (row && !row.classList.contains('vn-br-saverow')) {
      row.classList.add('vn-br-saverow');
      const form = row.parentElement;
      const mark = () => { if (!row.classList.contains('vn-br-dirty')) { setCls(row, 'vn-br-dirty', true); VN.schedule(); } };
      if (form && !form.__vnDirty) { form.__vnDirty = true; form.addEventListener('input', mark); form.addEventListener('change', mark); }
      // Once saved, the title's Save goes until the next change.
      save.addEventListener('click', () => setTimeout(() => { setCls(row, 'vn-br-dirty', false); VN.schedule(); }, 0));
    }
    const ptr = classicBtn(c, "agNavGo('br','tone')"), pl = ptr && ptr.parentElement;
    if (pl && !pl.classList.contains('vn-br-off')) pl.classList.add('vn-br-off');
  }

  /* ── Library: a way in when it is empty, one heading ─────────────────── */
  function library(c){
    const nDocs = docs().length;
    setCls(c, 'vn-br-fewdocs', nDocs < 6);
    let top = $(':scope > .vn-br-libtop', c);
    // Build 826: with documents saved, the list is the page; drafting is in "…".
    if (nDocs) { if (top) top.remove(); return; }
    if (!top) {
      top = document.createElement('div'); top.className = 'vn-br-libtop';
      top.innerHTML = '<span class="vn-br-libt"></span><button type="button" class="vn-br-pill">Draft with Enigma</button>';
      $('button', top).addEventListener('click', () => VN.askEnigma('Draft our brand guidelines (colours, fonts, logo use and voice) and save them to the Brand library.'));
      c.insertBefore(top, c.firstChild);
    } else if (c.firstElementChild !== top) c.insertBefore(top, c.firstChild);
    const n = docs().length;
    setTxt($('.vn-br-libt', top), n ? plural(n, 'document') + ' saved. Guidelines, briefs and notes the assistant writes land here.' : 'Guidelines, briefs and notes the assistant writes land here. Ask it to draft your brand guidelines to start.');
  }

  /* Title-bar words, read from the classic buttons in "…". */
  function barWords(sc){
    $$('.ag-actions > button', sc).forEach(b => {
      if (b.children.length) return;
      const t = b.textContent, w = t === 'Brand Check' ? 'Brand check' : t === '+ New Board' ? '+ New board' : t;
      if (w !== t) b.textContent = w;
    });
  }

  function brAfter(sc){
    watch();
    const s = section();
    if (sc.dataset.vnBr !== s) sc.dataset.vnBr = s;
    barWords(sc);
    const c = content(sc); if (!c) return;
    if (s === 'overview') kit(c);
    else if (s === 'tone') voice(sc, c);
    else if (s === 'br-prefs') identity(c);
    else if (s === 'library') library(c);
  }

  /* The two assistant prompts the Overview cards sent (agentSend with the
     app's own prompt text), kept in "…". */
  function prompt(title){
    try { const w = (typeof WORKFLOWS !== 'undefined' && WORKFLOWS.br && WORKFLOWS.br[title]) || title; if (typeof window.agentSend === 'function') window.agentSend('br', w); } catch(e){}
  }
  const onTone = () => section() === 'tone';
  VN.module('br', {
    title: 'Brand',
    views: [
      { label: 'Kit', nav: "'overview'" },
      { label: 'Voice', nav: "'tone'" },
      { label: 'Identity', nav: "'br-prefs'" },
      { label: 'Library', nav: "'library'" }
    ],
    more: [
      { label: 'Competitors', nav: 'brShowWatch' },
      '-',
      { head: 'Ask the assistant' },
      { label: 'Check copy for tone', go: () => prompt('Tone Review') },
      { label: 'Update the guidelines', go: () => prompt('Guidelines Update') },
      { label: 'Draft brand guidelines', go: () => VN.askEnigma('Draft our brand guidelines (colours, fonts, logo use and voice) and save them to the Brand library.') }
    ],
    home(){ setTimeout(() => { if (section() !== 'overview') VN.clickNav('br', "'overview'"); VN.schedule(); }, 120); },
    primary: (act, btns) => {
      if (onTone()) {
        const c = content(SC());
        const t = c && classicBtn(c, 'brEditToneDoc');
        return ownPrimary(act, 'vn-br-edit', 'Edit', t);
      }
      ownPrimary(act, 'vn-br-edit', '', null);
      // Build 826: Identity's Save sits in the title once something changed.
      if (section() === 'br-prefs') {
        const c = content(SC()), sv = c && classicBtn(c, 'brSavePrefs'), dirty = !!(sv && sv.parentElement && sv.parentElement.classList.contains('vn-br-dirty'));
        return ownPrimary(act, 'vn-br-save', 'Save', dirty ? sv : null);
      }
      ownPrimary(act, 'vn-br-save', '', null);
      return null;
    },
    after: (sc) => { if (sc) brAfter(sc); }
  });
})();
