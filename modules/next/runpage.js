/* Build 799: a run's page, simpler, in the new design.
   Keeter: "This page needs relooking to as it's confusing" (HAMLET CLOAK's
   run on a phone: five buttons with two black ones, a clipped step strip, a
   red late box full of explanation, then a "Next · 1 of 3" box repeating
   the same blockers).
     · The head: name, one status line, one main button (Place the run while
       it's a draft, else Save), Save beside it, Close as ✕, Delete in "…".
     · The steps read as small chips on a phone, each with a coloured dot.
     · Late: one line with where it lands and the two fixes; the explanation
       is behind ⓘ. "Holding it up" moves into the list below.
     · What's left: one checklist ("To settle · 3"), every item with its own
       button, the run page's own rsGuide and rsGo.
   Presentation only: the page is the classic rsRender; every button calls
   the classic handler it called before. The classic design is unchanged. */
(function(){
  if (window.__vnRunPage) return; window.__vnRunPage = true;
  const H = document.documentElement;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const on = () => H.classList.contains('vn-on');
  const fn = n => typeof window[n] === 'function' ? window[n] : null;
  const rsd = () => { try { return typeof RS_DRAFT !== 'undefined' ? RS_DRAFT : null; } catch(e){ return null; } };   // classic, not on window

  function paint(){
    if (!on()) return;
    const m = document.getElementById('rs-modal'); if (!m || m.__vnRp === m.innerHTML.length) return;
    const d = rsd(); if (!d) return;
    head(m, d); late(m); todo(m, d); steps(m);
    m.__vnRp = m.innerHTML.length;
  }

  /* the head: ✕, status line, one main button, "…" */
  function head(m, d){
    const hd = $('.rs-page-head', m); if (!hd || hd.__vn) return; hd.__vn = true;
    hd.classList.add('vn-rp-head');
    const acts = hd.children[1]; if (!acts) return;
    acts.classList.add('vn-rp-acts');
    const btns = $$('button', acts);
    const del = btns.find(b => /rsDelete/.test(b.getAttribute('onclick') || ''));
    const close = btns.find(b => /closeModal/.test(b.getAttribute('onclick') || ''));
    const place = $('#rs-place', acts), save = $('#rs-save', acts);
    if (close) close.classList.add('vn-rp-hide');
    if (del) del.classList.add('vn-rp-hide');
    if (place && save) { save.classList.add('vn-rp-ghost'); place.classList.add('vn-rp-pri'); acts.insertBefore(save, place); }
    else if (save) save.classList.add('vn-rp-pri');
    const pill = $('span', acts);
    if (pill) { pill.classList.add('vn-rp-pill'); const meta = hd.children[0]; if (meta) meta.appendChild(pill); }
    const x = document.createElement('button'); x.type = 'button'; x.className = 'vn-rp-x'; x.setAttribute('aria-label', 'Close'); x.textContent = '✕';
    x.addEventListener('click', () => { try { closeModal('rs-modal'); } catch(e){} });
    hd.appendChild(x);
    if (del) {
      const more = document.createElement('button'); more.type = 'button'; more.className = 'vn-rp-more'; more.setAttribute('aria-label', 'More'); more.textContent = '…';
      more.addEventListener('click', ev => {
        ev.stopPropagation();
        let menu = $('.vn-rp-menu', hd);
        if (menu) { menu.remove(); return; }
        menu = document.createElement('div'); menu.className = 'vn-rp-menu';
        menu.innerHTML = '<button type="button" class="vn-rp-del">Delete this run</button>';
        $('button', menu).addEventListener('click', () => { menu.remove(); del.click(); });
        acts.appendChild(menu);
        setTimeout(() => document.addEventListener('click', function off(e){ if (!menu.contains(e.target)) { menu.remove(); document.removeEventListener('click', off); } }), 0);
      });
      acts.appendChild(more);
    }
  }

  /* late: one line and two fixes; the why behind ⓘ */
  function late(m){
    const box = $('#rs-delivery', m); if (!box || box.__vn) return; box.__vn = true;
    box.classList.add('vn-rp-late');
    $$(':scope > div', box).forEach(el => { if (/^Holding it up:/.test((el.textContent || '').trim())) el.classList.add('vn-rp-hide'); });
    const why = $$('span', box).find(sp => /^Plan from today moves/.test((sp.textContent || '').trim()));
    if (why) {
      why.classList.add('vn-rp-why');
      const i = document.createElement('button'); i.type = 'button'; i.className = 'vn-rp-i'; i.setAttribute('aria-label', 'What these do'); i.textContent = 'ⓘ';
      i.addEventListener('click', () => why.classList.toggle('open'));
      why.parentElement.insertBefore(i, why);
    }
  }

  /* what's left: one checklist, a button on every item */
  function todo(m, d){
    const box = $('#rs-missing', m); if (!box || box.__vn) return; box.__vn = true;
    let g = []; try { g = fn('rsGuide') ? window.rsGuide(d) : []; } catch(e){ g = []; }
    if (!g.length) { box.classList.add('vn-rp-done'); return; }
    const fresh = $$('div', box).find(el => /hasn't been made through VENIA OS before/.test(el.textContent || ''));
    const cmt = fn('rsMaker') && window.rsMaker(d) === 'cmt';
    const row = (x, i) => '<div class="vn-rp-item"><span class="vn-rp-n">' + (i + 1) + '</span><span class="vn-rp-t">' + esc(x.text) + '</span>'
      + (x.go === '@place' ? '<button type="button" class="vn-rp-go vn-rp-pri" data-place="1">' + (cmt ? 'Start' : 'Place') + '</button>' : '<button type="button" class="vn-rp-go" data-go="' + esc(x.go) + '">' + esc(goLabel(x.text)) + '</button>') + '</div>';
    box.classList.add('vn-rp-todo');
    box.innerHTML = '<div class="vn-rp-th"><b>To settle</b><span>' + g.length + '</span>' + (fresh ? '<button type="button" class="vn-rp-i" data-why="1" aria-label="Why these are empty">ⓘ</button>' : '') + '</div>'
      + g.map(row).join('') + (fresh ? '<p class="vn-rp-why">' + esc(fresh.textContent.trim()) + '</p>' : '');
    box.addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.why) { const w = $('.vn-rp-why', box); if (w) w.classList.toggle('open'); return; }
      if (b.dataset.place) { try { rsPlace(); } catch(e){} return; }
      if (b.dataset.go) { try { rsGo(b.dataset.go); } catch(e){} }
    });
  }
  function goLabel(t){
    if (/^(Pick|Choose)/i.test(t)) return 'Pick';
    if (/^(Add|Name|Enter|Set)/i.test(t)) return 'Add';
    if (/^Decide/i.test(t)) return 'Decide';
    if (/^Order/i.test(t)) return 'Order';
    return 'Go';
  }

  /* steps: chips with a dot on a phone */
  function steps(m){
    const rail = $('.rs-rail', m); if (!rail || rail.__vn) return; rail.__vn = true;
    rail.classList.add('vn-rp-rail');
    $$('.rs-stage', rail).forEach(b => {
      const st = $('.rs-sts', b); const col = st ? (st.style.color || '') : '';
      if (st && !$('.vn-rp-dot', b)) { const dot = document.createElement('span'); dot.className = 'vn-rp-dot'; dot.style.background = col || '#c9c9c4'; b.insertBefore(dot, b.firstChild); }
    });
  }

  function wrap(name, after){
    const f = window[name]; if (typeof f !== 'function' || f.__vnRp) return;
    const g = function(){ const r = f.apply(this, arguments); try { after(); } catch(e){ console.warn('[VN runpage]', e); } return r; };
    g.__vnRp = true; window[name] = g;
  }
  function hook(){ wrap('rsRender', () => { const m = document.getElementById('rs-modal'); if (m) m.__vnRp = 0; paint(); }); }
  hook();
  if (document.readyState !== 'complete') window.addEventListener('load', hook);
})();
