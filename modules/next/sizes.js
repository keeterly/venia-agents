/* Build 796: size breaks, in the new design.
   Keeter: "Forecast doesn't break down by size which is a huge issue for
   apparel cutting, selling and planning."
     · Plan production: under each Extra box, a "By size" button opens one
       sheet for the style: what buyers ordered by size, the style's size
       curve (ratios, e.g. 4/4/4/6/4, which can go on the season's other
       styles with the same sizes), Extra by size (type a total and the curve
       fills it, or type each size) and what that makes by size.
     · A run's page: "Fill by size curve" spreads the run's units by the
       curve, and "Cut ticket" opens a printable cut ticket for the run:
       sizes for its colour, the smallest ratio, what to cut from each fabric
       and lines for the cutter to fill in.
   Nothing is written when anything opens. Save calls the classic
   ppSetSizeBreak; the run's sizes are the run page's own boxes (rsRefresh).
   The classic design is unchanged. */
(function(){
  if (window.__vnSizes) return; window.__vnSizes = true;
  const H = document.documentElement;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const on = () => H.classList.contains('vn-on');
  const fn = n => typeof window[n] === 'function' ? window[n] : null;
  const toast = (m, t) => { try { showToast(m, t); } catch(e){} };
  const styleOf = id => ((window.STATE && STATE.styles) || []).find(x => x.id === id) || null;
  const sizesOf = s => { try { return window.rsSizesFor ? rsSizesFor(s) : []; } catch(e){ return []; } };
  const num = v => { const n = parseFloat(v); return isFinite(n) && n > 0 ? n : 0; };
  const sum = o => Object.values(o || {}).reduce((a, b) => a + (parseFloat(b) || 0), 0);
  const round2 = n => Math.round(n * 100) / 100;
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const rsd = () => { try { return typeof RS_DRAFT !== 'undefined' ? RS_DRAFT : null; } catch(e){ return null; } };   // classic, not on window
  const spread = (mix, list, total) => { try { return window.ppSpreadByMix(mix, list, total); } catch(e){ return {}; } };

  /* ── what the plan holds for one style, read only ───────────────────── */
  function rowsBy(season){
    const m = {};
    try { (window.ppRows ? ppRows(season) : []).forEach(x => { m[x.s.id] = x; }); } catch(e){}
    return m;
  }
  function planFor(s, rows){
    const season = String(s.season || '').trim();
    const r = (rows || rowsBy(season))[s.id] || null;
    let ord = r ? r.ord : null;
    if (!ord) { try { ord = ppOrderedFor(s.id, season); } catch(e){ ord = { units: 0, sizes: {}, shippedSizes: {} }; } }
    const ordered = {};
    [ord.sizes, ord.shippedSizes].forEach(m => Object.entries(m || {}).forEach(([k, v]) => { const q = parseInt(v, 10) || 0; if (q) ordered[k] = (ordered[k] || 0) + q; }));
    const extra = r ? r.extra : (parseInt(s.planExtra, 10) || 0);
    let ex = {};
    try { ex = window.ppExtraSizesFor(s, ord, extra) || {}; } catch(e){}
    const list = sizesOf(s);
    const keys = list.length ? list.concat(Object.keys(ordered).concat(Object.keys(ex)).filter((k, i, a) => !list.includes(k) && a.indexOf(k) === i))
      : Object.keys(ordered).concat(Object.keys(ex)).filter((k, i, a) => a.indexOf(k) === i);
    return { season, r, ord, ordered, extra, ex, keys, curve: (window.ppCurveOf && ppCurveOf(s)) || null };
  }
  const sizeText = (keys, o) => keys.filter(k => (o || {})[k]).map(k => k + ' ' + round2(o[k])).join(' · ');

  /* ── Plan production: a "By size" button under each Extra box ────────── */
  function paintPlan(){
    if (!on()) return;
    const t = document.getElementById('pp-season'); if (!t) return;
    const ins = $$('input[onchange^="ppSetExtra("]', t); if (!ins.length) return;
    const cache = {};
    ins.forEach(inp => {
      const m = /ppSetExtra\('([^']+)'/.exec(inp.getAttribute('onchange') || ''); if (!m) return;
      const s = styleOf(m[1]); if (!s) return;
      const cell = inp.parentElement;
      let b = $('.vn-sz-btn', cell);
      const sea = String(s.season || '').trim();
      const p = planFor(s, cache[sea] || (cache[sea] = rowsBy(sea)));
      // Extra worked out from a run's own units isn't split by the plan, so it
      // shows no split of its own until a curve or sizes are set.
      const fromRun = p.r && p.r.extraFromRun && !s.planExtraSizes && !p.curve;
      const label = p.keys.length < 2 ? '' : (p.extra && !fromRun && Object.keys(p.ex).length > 1 ? sizeText(p.keys, p.ex) : p.curve ? 'Curve ' + p.keys.map(k => round2(p.curve[k] || 0)).join('/') : 'By size');
      if (!label) { if (b) b.remove(); b = null; }
      else {
        if (!b) {
          b = document.createElement('button'); b.type = 'button'; b.className = 'vn-sz-btn';
          b.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); openSheet(b.dataset.id); });
          inp.insertAdjacentElement('afterend', b);
        }
        b.dataset.id = s.id;
        if (b.textContent !== label) b.textContent = label;
        b.setAttribute('aria-label', 'Sizes for ' + (s.name || s.styleId || 'this product'));
      }
      // Build 797: a product on hold says so, with one tap to release it.
      let h = $('.vn-sz-hold', cell);
      if (s.ppHold) {
        if (!h) { h = document.createElement('button'); h.type = 'button'; h.className = 'vn-sz-hold';
          h.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); const f = fn('ppSetHold'); if (f) f(h.dataset.id, false); });
          (b || inp).insertAdjacentElement('afterend', h); }
        h.dataset.id = s.id; h.textContent = 'On hold · Release'; h.setAttribute('aria-label', 'Release ' + (s.name || 'this product') + ' back into Plan production');
      } else if (h) h.remove();
    });
  }

  /* ── the size sheet ─────────────────────────────────────────────────── */
  function openSheet(id){
    const s = styleOf(id); if (!s || !window.VN || !VN.sheet) return;
    const p = planFor(s);
    const keys = p.keys;
    if (keys.length < 2) { toast('This product has one size, so there is nothing to split'); return; }
    const sameRun = ((STATE.styles || []).filter(x => x.id !== s.id && x.status !== 'archived' && String(x.season || '').trim() === p.season
      && String(x.sizes || '').trim().toLowerCase() === String(s.sizes || '').trim().toLowerCase()));
    const curve = p.curve || {};
    const hasOrd = sum(p.ordered) > 0;
    const runIt = p.r && p.r.run ? ((p.r.run.items || [])[0] || null) : null;
    const cell = (cls, k, v, ph) => '<td><input type="number" min="0" step="any" inputmode="decimal" class="vn-sz-in ' + cls + '" data-k="' + esc(k) + '" value="' + (v ? esc(round2(v)) : '') + '" placeholder="' + (ph || '0') + '" aria-label="' + esc((cls === 'c' ? 'Curve ' : 'Extra ') + k) + '"></td>';
    const body = '<div class="vn-sz">'
      + '<p class="vn-sz-sub">' + esc([s.styleId, p.season, s.sizes].filter(Boolean).join(' · ')) + '</p>'
      + '<div class="vn-sz-tw"><table class="vn-sz-t"><thead><tr><th></th>' + keys.map(k => '<th>' + esc(k) + '</th>').join('') + '<th>Total</th></tr></thead><tbody>'
      + '<tr class="vn-sz-ord"><th>Ordered</th>' + keys.map(k => '<td>' + (p.ordered[k] || '<span>0</span>') + '</td>').join('') + '<td><b>' + sum(p.ordered) + '</b></td></tr>'
      + '<tr><th>Size curve</th>' + keys.map(k => cell('c', k, curve[k], '–')).join('') + '<td class="vn-sz-ctot"></td></tr>'
      + '<tr><th>Extra</th>' + keys.map(k => cell('e', k, p.ex[k])).join('') + '<td><input type="number" min="0" inputmode="numeric" class="vn-sz-in vn-sz-etot" value="' + (p.extra || '') + '" placeholder="0" aria-label="Extra in all"></td></tr>'
      + '<tr class="vn-sz-make"><th>To make</th>' + keys.map(k => '<td data-k="' + esc(k) + '"></td>').join('') + '<td><b class="vn-sz-mtot"></b></td></tr>'
      + (runIt ? '<tr class="vn-sz-onrun"><th>On its run now</th>' + keys.map(k => '<td>' + (parseInt((runIt.sizes || {})[k], 10) || '–') + '</td>').join('') + '<td>' + (runIt.qty || 0) + '</td></tr>' : '')
      + '</tbody></table></div>'
      + '<div class="vn-sz-acts">'
      + '<button type="button" class="vn-sz-link" data-a="even">Even curve</button>'
      + (hasOrd ? '<button type="button" class="vn-sz-link" data-a="orders">Curve from orders</button>' : '')
      + '<button type="button" class="vn-sz-link" data-a="clear">Clear curve</button>'
      + '</div>'
      + '<p class="vn-sz-note">Type Extra in all and the curve fills each size, or type each size. With no curve, Extra follows what buyers ordered, else an even spread.</p>'
      + (sameRun.length ? '<label class="vn-sz-chk"><input type="checkbox" class="vn-sz-all"> Use this curve for the other ' + plural(sameRun.length, p.season + ' product') + ' sized ' + esc(s.sizes) + '</label>' : '')
      + '<p class="vn-sz-note">' + (p.r && p.r.run ? ((p.r.run.status || 'draft') === 'draft' ? 'Its draft run follows the new numbers.' : 'Its run is already placed, so it stays as it is. Its page offers to update it.') : 'Plan production starts its run with these sizes.') + '</p>'
      + '</div>';
    const b = VN.sheet((s.name || 'Product') + ' by size', body, { action: { label: 'Save', run: () => saveSheet(s, keys, sameRun) } });
    const w = b.closest('.vn-sheet') || b;
    const read = cls => { const o = {}; $$('.vn-sz-in.' + cls, w).forEach(i => { const n = num(i.value); if (n) o[i.dataset.k] = n; }); return o; };
    const write = (cls, o) => $$('.vn-sz-in.' + cls, w).forEach(i => { const v = o[i.dataset.k]; i.value = v ? round2(v) : ''; });
    const fillExtra = () => {
      const tot = parseInt(($('.vn-sz-etot', w) || {}).value, 10) || 0;
      const c = read('c');
      const mix = Object.keys(c).length ? c : p.ordered;
      write('e', tot > 0 ? spread(mix, keys, tot) : {});
    };
    const recalc = () => {
      const c = read('c'), e = read('e');
      const ct = $('.vn-sz-ctot', w); if (ct) ct.textContent = Object.keys(c).length ? keys.map(k => round2(c[k] || 0)).join('/') : '';
      const et = $('.vn-sz-etot', w); if (et && document.activeElement !== et) et.value = sum(e) ? Math.round(sum(e)) : '';
      let mt = 0;
      $$('.vn-sz-make td[data-k]', w).forEach(td => { const k = td.dataset.k, n = (p.ordered[k] || 0) + Math.round(e[k] || 0); mt += n; td.textContent = n || '–'; });
      const m = $('.vn-sz-mtot', w); if (m) m.textContent = mt;
    };
    w.addEventListener('input', ev => {
      const t = ev.target;
      if (t.classList.contains('vn-sz-etot')) fillExtra();
      else if (t.classList.contains('c') && (parseInt(($('.vn-sz-etot', w) || {}).value, 10) || 0) > 0 && !w.__eTyped) fillExtra();
      else if (t.classList.contains('e')) w.__eTyped = true;
      recalc();
    });
    w.addEventListener('click', ev => {
      const a = ev.target.closest('[data-a]'); if (!a || !w.contains(a)) return;
      if (a.dataset.a === 'even') { const o = {}; keys.forEach(k => { o[k] = 1; }); write('c', o); }
      if (a.dataset.a === 'orders') write('c', p.ordered);
      if (a.dataset.a === 'clear') write('c', {});
      if (!w.__eTyped && (parseInt(($('.vn-sz-etot', w) || {}).value, 10) || 0) > 0) fillExtra();
      recalc();
    });
    recalc();
  }
  function saveSheet(s, keys, sameRun){
    const w = $('.vn-sheet'); if (!w) return;
    const read = cls => { const o = {}; $$('.vn-sz-in.' + cls, w).forEach(i => { const n = num(i.value); if (n) o[i.dataset.k] = cls === 'e' ? Math.round(n) : n; }); return o; };
    const curve = read('c'), extra = read('e');
    const all = $('.vn-sz-all', w);
    const f = fn('ppSetSizeBreak'); if (!f) { toast('Sizes could not be saved here'); return; }
    const p = planFor(s);
    const opts = { curve, curveFor: all && all.checked ? sameRun.map(x => x.id) : [] };
    // Extra goes in by size only when it changed, so a run that follows the plan
    // moves only when asked.
    const same = keys.every(k => (Math.round(p.ex[k] || 0)) === (extra[k] || 0));
    if (!same) opts.extraSizes = extra;
    if (f(s.id, opts)) { try { VN.closeSheet(); } catch(e){} setTimeout(paintPlan, 30); }
  }

  /* ── a run's page: Fill by size curve, Cut ticket ───────────────────── */
  function paintRun(){
    if (!on()) return;
    const m = document.getElementById('rs-modal'); if (!m) return;
    const d = rsd(); if (!d) return;
    const first = $('input[id^="rs-sz-"]', m);
    const box = first ? first.closest('div[style*="grid-column"]') || first.parentElement.parentElement : ($('#rs-qty', m) || {}).parentElement;
    if (!box || $('.vn-sz-run', box)) return;
    const s = fn('rsStyle') ? rsStyle(d) : null;
    const curve = s && window.ppCurveOf ? ppCurveOf(s) : null;
    const row = document.createElement('div'); row.className = 'vn-sz-run';
    row.innerHTML = (curve && first ? '<button type="button" class="vn-sz-link" data-a="fill">Fill by size curve</button>' : '')
      + '<button type="button" class="vn-sz-link" data-a="ticket">Cut ticket</button>';
    row.addEventListener('click', ev => {
      const a = ev.target.closest('[data-a]'); if (!a) return;
      if (a.dataset.a === 'fill') fillRun(m, s, curve);
      if (a.dataset.a === 'ticket') cutTicket();
    });
    box.appendChild(row);
  }
  function fillRun(m, s, curve){
    const ins = $$('input[id^="rs-sz-"]', m);
    const list = ins.map(i => i.id.slice(6));
    const tot = ins.reduce((a, i) => a + (parseInt(i.value, 10) || 0), 0) || (parseInt((rsd() || {}).qty, 10) || 0);
    if (!tot) { toast('Type the run’s units first, then fill by the curve'); return; }
    const o = spread(curve, list, tot);
    ins.forEach(i => { const v = o[i.id.slice(6)] || 0; i.value = v ? v : ''; });
    try { rsRefresh(); } catch(e){}
    toast(tot + ' units spread by the size curve');
  }

  /* The cut ticket: a page of its own to print or save as PDF. */
  function cutTicket(){
    try { if (fn('rsReadForm')) rsReadForm(); } catch(e){}
    const d = rsd(); if (!d) return;
    const s = fn('rsStyle') ? rsStyle(d) : null;
    if (!s) { toast('This run’s product is no longer on file'); return; }
    const list = sizesOf(s);
    const sz = Object.assign({}, d.sizes || {});
    const keys = (list.length ? list : Object.keys(sz)).filter(k => (sz[k] || 0) > 0 || list.length);
    const units = keys.reduce((a, k) => a + (parseInt(sz[k], 10) || 0), 0) || (parseInt(d.qty, 10) || 0);
    const gcd = (a, b) => { while (b) { const t = a % b; a = b; b = t; } return a; };
    const nz = keys.map(k => parseInt(sz[k], 10) || 0).filter(n => n > 0);
    const g = nz.length ? nz.reduce((a, b) => gcd(a, b)) : 0;
    const brand = (((STATE.careDefaults || {}).brand) || (() => { try { const n = (typeof window.veniaBrandName === 'function' && window.veniaBrandName()) || 'VENIA'; return n === 'Your brand' ? '' : n; } catch(e){ return 'VENIA'; } })());
    const vend = id => ((STATE.vendors || []).find(v => v.id === id) || {}).name || '';
    const cmt = fn('rsMaker') && rsMaker(d) === 'cmt';
    const cutW = (d.work || []).find(w => w.step === 'cut');
    const cutter = cmt ? (cutW && (vend(cutW.vendorId) || cutW.vendorName)) || 'VENIA (LA)' : (d.vendor || vend(d.vendorId) || '');
    const date = x => { try { return x ? veniaDate(x) : ''; } catch(e){ return x || ''; } };
    const cutBy = ((d.ms || {}).cut || {}).date || '';
    const cutOf = l => { try { return bomCutOf(l) || l.placement || ''; } catch(e){ return l.placement || ''; } };
    const isFab = l => { try { return rsIsFabricLine(l) || !!cutOf(l); } catch(e){ return /fabric|lining/i.test(l.lineType || ''); } };
    const need = l => { try { return rsLineNeed(l, units, d.colour); } catch(e){ return 0; } };
    // Build 827: the fabric's shrinkage for this run's colour, and how much bigger to cut.
    const shr = l => { try { return fn('matShrinkFor') && l.matId ? matShrinkFor(l.matId, d.colour) : null; } catch(e){ return null; } };
    const grow = (p) => Math.round((1 / (1 - p / 100) - 1) * 1000) / 10;
    const lines = (d.bom || []).filter(l => (l.matName || l.matId) && isFab(l));
    const today = new Date().toISOString().slice(0, 10);
    const e = esc;
    const th = 'style="text-align:center"';
    const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cut ticket ' + e(d.id || '') + ' · ' + e(s.name || '') + '</title><style>'
      + 'body{font-family:Helvetica,Arial,sans-serif;color:#111;margin:0;padding:28px 28px 100px;font-size:12px}'
      + 'h1{font-size:20px;letter-spacing:4px;margin:0 0 2px}.k{font-size:9.5px;letter-spacing:2px;text-transform:uppercase;color:#666}'
      + '.top{display:flex;justify-content:space-between;gap:20px;border-bottom:2px solid #111;padding-bottom:12px;margin-bottom:16px}'
      + '.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px 18px;margin-bottom:18px}.grid b{display:block;font-size:13px;margin-top:2px}'
      + 'table{width:100%;border-collapse:collapse;margin-bottom:18px}th,td{border:1px solid #bbb;padding:7px 8px;font-size:12px}th{background:#f3f3f3;font-size:10px;letter-spacing:1px;text-transform:uppercase}'
      + 'td.n{text-align:center;font-family:Menlo,monospace}td.blank{height:26px}.sec{font-size:10px;letter-spacing:2px;text-transform:uppercase;color:#666;margin:6px 0 6px;font-weight:700}'
      + '.note{font-size:10.5px;color:#555;margin:-10px 0 18px}.sig{display:grid;grid-template-columns:repeat(3,1fr);gap:24px;margin-top:30px}.sig div{border-top:1px solid #111;padding-top:4px;font-size:10px;color:#555}'
      + '.bar{position:fixed;left:0;right:0;bottom:0;display:flex;justify-content:center;padding:12px 16px calc(12px + env(safe-area-inset-bottom));background:rgba(255,255,255,.96);border-top:1px solid #ddd}'
      + '.bar button{background:#111;color:#fff;border:none;padding:0 22px;min-height:46px;font-size:12px;letter-spacing:1px;border-radius:999px;cursor:pointer}'
      + '@media print{.bar{display:none}body{padding:18px}}</style></head><body>'
      + '<div class="top"><div><h1>' + e(brand.toUpperCase()) + '</h1><div class="k">Cut ticket</div></div><div style="text-align:right"><div class="k">Run</div><b style="font-size:14px">' + e(d.id || 'Draft') + '</b><div class="k" style="margin-top:6px">Issued ' + e(date(today)) + '</div></div></div>'
      + '<div class="grid">'
      + '<div><span class="k">Style</span><b>' + e(s.name || '') + '</b></div>'
      + '<div><span class="k">Code</span><b>' + e(s.styleId || '') + '</b></div>'
      + '<div><span class="k">Colour</span><b>' + e(d.colour || s.colors || '—') + '</b></div>'
      + '<div><span class="k">Season</span><b>' + e(d.season || s.season || '—') + '</b></div>'
      + '<div><span class="k">Cutter</span><b>' + e(cutter || '—') + '</b></div>'
      + '<div><span class="k">Cut by</span><b>' + e(date(cutBy) || '—') + '</b></div>'
      + '</div>'
      + '<div class="sec">Quantity by size</div>'
      + '<table><thead><tr><th style="text-align:left">Size</th>' + keys.map(k => '<th ' + th + '>' + e(k) + '</th>').join('') + '<th ' + th + '>Total</th></tr></thead><tbody>'
      + '<tr><td><b>To cut</b></td>' + keys.map(k => '<td class="n">' + (parseInt(sz[k], 10) || 0) + '</td>').join('') + '<td class="n"><b>' + units + '</b></td></tr>'
      + (g > 1 ? '<tr><td>Ratio</td>' + keys.map(k => '<td class="n">' + ((parseInt(sz[k], 10) || 0) / g) + '</td>').join('') + '<td class="n">× ' + g + '</td></tr>' : '')
      + '<tr><td>Cut</td>' + keys.map(() => '<td class="blank"></td>').join('') + '<td class="blank"></td></tr>'
      + '</tbody></table>'
      + (g > 1 ? '<div class="note">The ratio is the smallest whole-number split of the run, ' + g + ' times over. The cutter plans the marker and lays.</div>' : '')
      + '<div class="sec">Fabric to cut</div>'
      + (lines.length ? '<table><thead><tr><th style="text-align:left">Cut</th><th style="text-align:left">Fabric</th><th ' + th + '>Per unit</th><th ' + th + '>Waste</th><th ' + th + '>Shrinkage</th><th ' + th + '>For ' + units + ' units</th><th ' + th + '>Used</th></tr></thead><tbody>'
        + lines.map(l => '<tr><td>' + e(cutOf(l) || '—') + '</td><td>' + e(l.matName || '') + '</td><td class="n">' + (parseFloat(l.qty) ? e(l.qty) + ' ' + e(l.unit || '') : '—') + '</td><td class="n">' + (parseFloat(l.waste) ? e(l.waste) + '%' : '—') + '</td><td class="n">' + (shr(l) ? e(shr(l).l + '% × ' + shr(l).w + '%') : '—') + '</td><td class="n"><b>' + (need(l) ? need(l) + ' ' + e(l.unit || '') : '—') + '</b></td><td class="blank"></td></tr>').join('')
        + '</tbody></table>'
        + (lines.some(l => shr(l)) ? '<div class="note">' + lines.filter(l => shr(l)).filter((l, i, a) => a.findIndex(x => x.matId === l.matId) === i).map(l => { const x = shr(l); return e(l.matName || 'This fabric') + ' shrinks ' + x.l + '% in length and ' + x.w + '% in width' + (x.lot ? ' (lot ' + e(x.lot) + ')' : '') + ': cut the pattern ' + grow(x.l) + '% longer and ' + grow(x.w) + '% wider. The fabric above already allows for it.'; }).join('<br>') + '</div>' : '')
        : '<div class="note" style="margin:0 0 18px">No fabric on this run’s materials yet.</div>')
      + '<div class="sec">Notes</div><div style="border:1px solid #bbb;min-height:70px;padding:8px;font-size:11px;margin-bottom:6px">' + e(d.notes || '') + '</div>'
      + '<div class="sig"><div>Cut by</div><div>Date</div><div>Pieces counted</div></div>'
      + '<div class="bar"><button onclick="window.print()">Print or save as PDF</button></div>'
      + '</body></html>';
    const w = window.open('', '_blank');
    if (!w) { toast('Allow pop-ups for VENIA OS to open the cut ticket'); return; }
    w.document.write(html); w.document.close();
    try { logActivity('Cut ticket opened for run ' + (d.id || 'draft') + ' (' + (s.name || '') + ', ' + units + ' units)'); } catch(e){}
  }
  window.vnCutTicket = cutTicket;
  window.vnSizesSheet = openSheet;   // Build 799: the product sheet's By size

  /* ── hooks: after the classic draws ─────────────────────────────────── */
  function wrap(name, after){
    const f = window[name]; if (typeof f !== 'function' || f.__vnSz) return;
    const g = function(){ const r = f.apply(this, arguments); try { after(); } catch(e){ console.warn('[VN sizes]', e); } return r; };
    g.__vnSz = true; window[name] = g;
  }
  function hook(){
    wrap('renderProduction', paintPlan);
    wrap('rsRender', paintRun);
  }
  hook();
  if (document.readyState !== 'complete') window.addEventListener('load', () => { hook(); paintPlan(); });
  new MutationObserver(() => { paintPlan(); paintRun(); }).observe(H, { attributes: true, attributeFilter: ['class'] });
})();
