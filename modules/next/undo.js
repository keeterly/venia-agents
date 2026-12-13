/* Build 868: ONE UNDO BAR FOR GESTURES.

   Rule 6 of the coreOS design rules: every swipe and drag has Undo. A swipe
   in Today, Production, Sales, Press or Social shows one bar at the foot of
   the screen ("Done: Antigone cut · Undo") for 6 seconds; a new one replaces
   it. Undo runs the function the gesture handed over, which puts back what
   that one gesture changed and nothing else.

   VN.undoBar(text, undo)   show the bar; undo() is called on Undo.
   VN.quiet(f)              run f without the classic toast, so it's said once.
   VN.keep(rec)             a deep copy of a record, taken before a change.
   VN.putBack(list, copy)   put that copy back in its list (same id), stamped
                            updatedAt now so a sibling tab's older copy
                            doesn't win (Build 803), then save(). */
(function(){
  'use strict';
  const VN = window.VN;
  if (!VN || VN.undoBar) return;
  let bar = null, timer = 0;
  function hide(){ clearTimeout(timer); if (bar) { bar.classList.remove('on'); bar.__undo = null; } }
  VN.undoBar = function(text, undo){
    if (!document.body) return;
    if (!bar) {
      bar = document.createElement('div'); bar.className = 'vn-undo'; bar.setAttribute('role', 'status');
      bar.innerHTML = '<span class="vn-undo-t"></span><button type="button" class="vn-undo-b">Undo</button>';
      bar.querySelector('.vn-undo-b').addEventListener('click', () => {
        const f = bar.__undo; hide();
        if (typeof f === 'function') { try { f(); } catch(e){ console.warn('[VN] undo', e); } try { VN.schedule(); } catch(e){} }
      });
      document.body.appendChild(bar);
    }
    bar.querySelector('.vn-undo-t').textContent = String(text || 'Done');
    bar.__undo = undo;
    bar.classList.add('on');
    clearTimeout(timer); timer = setTimeout(hide, 6000);
  };
  // The classic setters show their own toast; the Undo bar says it once.
  VN.quiet = function(f){
    const names = ['showToast', 'toast', 'socToast'], was = {};
    names.forEach(n => { was[n] = window[n]; if (typeof was[n] === 'function') window[n] = function(){}; });
    try { return f(); } finally { names.forEach(n => { if (typeof was[n] === 'function') window[n] = was[n]; }); }
  };
  VN.keep = (rec) => rec ? JSON.parse(JSON.stringify(rec)) : null;
  VN.putBack = function(list, copy){
    if (!Array.isArray(list) || !copy || !copy.id) return false;
    const i = list.findIndex(x => x && x.id === copy.id); if (i < 0) return false;
    list[i] = Object.assign({}, copy, { updatedAt: new Date().toISOString() });
    try { window.save(); } catch(e){}
    return true;
  };
})();
