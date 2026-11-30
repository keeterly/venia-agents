// The phone keyboard (Build 749).
//
// Two things made typing on a phone hard:
//
// 1. The keyboard didn't come up. A phone only shows its keyboard for a box
//    that is focused during the tap itself. The board opens a note for typing
//    a moment after the tap (a new note from +, Aa, a double tap on a note,
//    shape or text), so the note got the cursor but no keyboard, and you had
//    to tap it again, sometimes more than once.
//    Now the tap focuses a stand-in box straight away (the keyboard comes up),
//    and the cursor moves to the note as soon as it opens; a phone keeps its
//    keyboard up when the cursor moves from one box to another.
//
// 2. What you were typing in sat under the keyboard. Now the board slides up
//    so the open note sits just above the keyboard, and the bars and boxes at
//    the bottom of the screen (naming a board, a toast, a pop-up box) rise with
//    it. --kb holds how much of the screen the keyboard covers.
//
// Nothing here changes what is on a board.
import { useEffect } from 'react';

export const isTouch = () => {
  try { return window.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; }
};

const wysiwyg = (root) => (root || document).querySelector('textarea.excalidraw-wysiwyg');

// Focus a box without letting the board take it as "you've finished typing".
export function focusQuietly(ta, select) {
  if (!ta) return;
  const ob = ta.onblur; ta.onblur = null;
  try {
    if (document.activeElement === ta) ta.blur();
    ta.focus({ preventScroll: true });
    if (select) ta.select();
  } catch (e) {}
  ta.onblur = ob;
}

// A tiny invisible box that holds the cursor (and the keyboard).
export function keeper(near) {
  try {
    const r = near && near.getBoundingClientRect ? near.getBoundingClientRect() : { left: 0, top: 0 };
    const k = document.createElement('textarea');
    k.className = 'kb-keep'; k.setAttribute('aria-hidden', 'true'); k.tabIndex = -1;
    k.setAttribute('autocapitalize', 'sentences');
    Object.assign(k.style, { position: 'fixed', left: Math.max(0, r.left) + 'px', top: Math.max(0, r.top) + 'px', width: '1px', height: '1px', opacity: '0', padding: '0', border: '0', fontSize: '16px', zIndex: '-1', pointerEvents: 'none', resize: 'none' });
    document.body.appendChild(k);
    k.focus({ preventScroll: true });
    return k;
  } catch (e) { return null; }
}

// Call inside a tap that will open a plain note (or text) for typing a moment
// later. Brings the keyboard up now and hands it to the note when it opens.
export function keyboardForNextNote(root, select) {
  if (!isTouch()) return;
  const now = wysiwyg(root);
  if (now) { focusQuietly(now, select); return; }
  const k = keeper(root);
  if (!k) return;
  const t0 = Date.now();
  const tick = () => {
    const ta = wysiwyg(root);
    if (ta) {
      // the note sets its own cursor a moment after it opens; follow it
      if (document.activeElement !== ta) focusQuietly(ta, select);
      setTimeout(() => { try { k.remove(); } catch (e) {} }, 0);
      return;
    }
    if (Date.now() - t0 > 1500) { try { k.blur(); k.remove(); } catch (e) {} return; }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// A double tap that opened something for typing: bring the keyboard up while
// the finger is still on the glass (touchend counts as the tap).
export function useTapToType(api, wrapRef) {
  useEffect(() => {
    const el = wrapRef.current; if (!el || !api) return;
    let before = null;
    const start = (e) => { before = e.touches && e.touches.length === 1 ? wysiwyg(el) : null; if (!(e.touches && e.touches.length === 1)) before = 'many'; };
    const end = (e) => {
      if (before === 'many') { before = null; return; }
      const ta = wysiwyg(el);
      // only when this tap is the one that opened it
      if (ta && ta !== before) focusQuietly(ta, false);
      before = null;
    };
    el.addEventListener('touchstart', start, { capture: true, passive: true });
    el.addEventListener('touchend', end, { capture: true, passive: true });
    return () => {
      el.removeEventListener('touchstart', start, { capture: true });
      el.removeEventListener('touchend', end, { capture: true });
    };
  }, [api]);
}

// How far up from the bottom of this page the keyboard reaches, in pixels.
// Boards may be inside VENIA OS (an iframe), where the keyboard shrinks the
// outer page's view, not this one's.
function keyboardHeight() {
  try {
    const fe = window.frameElement;
    const pv = fe && window.parent && window.parent !== window ? window.parent.visualViewport : null;
    if (pv) {
      const fr = fe.getBoundingClientRect();
      const visibleBottom = pv.offsetTop + pv.height - fr.top;
      return Math.max(0, Math.round(window.innerHeight - visibleBottom));
    }
  } catch (e) {}
  const v = window.visualViewport;
  if (!v) return 0;
  return Math.max(0, Math.round(window.innerHeight - (v.offsetTop + v.height)));
}

// The thing being typed in right now, if it's on the board.
function typingIn(root) {
  const a = document.activeElement;
  if (!a || !root.contains(a)) return null;
  if (a.matches && a.matches('textarea.excalidraw-wysiwyg')) return a;
  if (a.isContentEditable && a.closest('.card-rich')) return a.closest('.card-rich');
  return null;
}

export function useKeyboardRoom(api, wrapRef) {
  useEffect(() => {
    if (!isTouch()) return;
    const root = wrapRef.current; if (!root) return;
    let raf = 0, lastKb = -1;
    const fit = () => {
      raf = 0;
      const kb = keyboardHeight();
      // under ~80px is a toolbar or the address bar, not a keyboard
      const k = kb > 80 ? kb : 0;
      if (k !== lastKb) { lastKb = k; document.documentElement.style.setProperty('--kb', k + 'px'); document.documentElement.classList.toggle('kb-up', k > 0); }
      if (!k || !api) return;
      const t = typingIn(root); if (!t) return;
      const r = t.getBoundingClientRect(), box = root.getBoundingClientRect();
      const visTop = box.top + 56, visBottom = window.innerHeight - k - 16;
      if (visBottom - visTop < 60) return;
      // keep the top of the note in view, and as much of the rest as fits
      let shift = 0;
      if (r.bottom > visBottom) shift = Math.min(r.bottom - visBottom, r.top - visTop);
      else if (r.top < visTop) shift = r.top - visTop;
      if (Math.abs(shift) < 4) return;
      const st = api.getAppState();
      api.updateScene({ appState: { scrollY: st.scrollY - shift / st.zoom.value } });
    };
    const soon = () => { if (!raf) raf = requestAnimationFrame(fit); };
    const views = [window.visualViewport];
    try { if (window.frameElement && window.parent !== window) views.push(window.parent.visualViewport); } catch (e) {}
    views.forEach(v => { if (v) { v.addEventListener('resize', soon); v.addEventListener('scroll', soon); } });
    // the keyboard takes a moment to slide up after the cursor lands
    const focus = () => { soon(); setTimeout(soon, 250); setTimeout(soon, 600); };
    document.addEventListener('focusin', focus);
    document.addEventListener('focusout', focus);
    window.addEventListener('resize', soon);
    return () => {
      cancelAnimationFrame(raf);
      views.forEach(v => { if (v) { v.removeEventListener('resize', soon); v.removeEventListener('scroll', soon); } });
      document.removeEventListener('focusin', focus);
      document.removeEventListener('focusout', focus);
      window.removeEventListener('resize', soon);
      document.documentElement.style.setProperty('--kb', '0px'); document.documentElement.classList.remove('kb-up');
    };
  }, [api]);
}
