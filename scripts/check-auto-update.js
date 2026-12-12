// Build 874: a waiting new version loads itself once nobody is at the window,
// and never over a change that has not reached the cloud.
// Run: node scripts/check-auto-update.js venia-control-panel-v1.html
const fs = require('fs'), vm = require('vm');
const s = fs.readFileSync(process.argv[2] || 'venia-control-panel-v1.html', 'utf8');
const a = s.indexOf('// ── A NEW VERSION LOADS ITSELF WHEN NOBODY IS AT THE WINDOW');
const bMark = 'window.__veniaAutoUpdateCheck = function';
const b = s.indexOf('\n', s.indexOf(bMark, a));
if (a < 0 || b < 0) { console.log('FAIL auto-update block not found'); process.exit(1); }
const block = s.slice(a, b);
let fail = 0; const ok = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) fail = 1; };

function world(o) {
  o = o || {};
  let now = 1e12; const timers = []; const listeners = {};
  const posted = []; let reloads = 0, saves = 0;
  const worker = { postMessage: m => posted.push(m) };
  const doc = {
    hidden: false, activeElement: { tagName: 'BODY' },
    addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
    querySelectorAll: () => (o.frame ? [{ getClientRects: () => [1] }] : []),
  };
  const win = {
    VENIA_BUILD: '874', save: () => { saves++; },
    veniaMidEdit: () => !!o.midEdit, veniaHasUnsavedWork: () => !!o.unsaved,
    __syncSaving: () => !!o.saving, __syncFailing: () => !!o.failing,
    __syncPending: () => !!o.pending, __syncAuthPaused: () => !!o.paused,
  };
  const ctx = {
    window: win, document: doc, Date: Object.assign(function () { return new Date(now); }, { now: () => now }), console,
    navigator: { onLine: o.offline ? false : true, serviceWorker: { controller: {} } },
    setTimeout: (fn, ms) => { timers.push({ at: now + ms, fn }); },
    refreshing: false, userAccepted: false,
    swReload: () => { reloads++; }, swReg: { waiting: worker },
  };
  vm.createContext(ctx);
  vm.runInContext(block, ctx);
  const api = {
    ctx, win, doc,
    advance(ms) { const end = now + ms; for (;;) { timers.sort((x, y) => x.at - y.at); const t = timers[0]; if (!t || t.at > end) break; timers.shift(); now = t.at; t.fn(); } now = end; },
    fire(ev) { (listeners[ev] || []).forEach(fn => fn({})); },
    check() { ctx.window.__veniaAutoUpdateCheck(); },
    get reloaded() { return reloads > 0 && posted.some(m => m && m.type === 'SKIP_WAITING'); },
    get saves() { return saves; },
  };
  return api;
}
function run(o, setup) { const w = world(o); if (setup) setup(w); w.check(); w.advance(60000); return w; }

ok('idle 4 minutes, all saved: loads the new version', run({}, w => w.advance(4 * 60000)).reloaded);
ok('it writes the screen to this device before loading', run({}, w => w.advance(4 * 60000)).saves >= 1);
ok('used 1 minute ago: stays', !run({}, w => { w.advance(3 * 60000); w.fire('pointerdown'); w.advance(60000); }).reloaded);
ok('idle only 2 minutes: stays', !run({}, w => w.advance(2 * 60000)).reloaded);
ok('a save under way that never lands: stays', !run({ saving: true }, w => w.advance(4 * 60000)).reloaded);
ok('a change owed for over 30 s: stays', !run({ pending: true }, w => w.advance(4 * 60000)).reloaded);
ok('saves refused: stays (the save fix decides)', !run({ failing: true }, w => w.advance(4 * 60000)).reloaded);
ok('waiting for sign-in: stays', !run({ paused: true }, w => w.advance(4 * 60000)).reloaded);
ok('offline: stays', !run({ offline: true }, w => w.advance(4 * 60000)).reloaded);
ok('editor open: stays', !run({ midEdit: true }, w => w.advance(4 * 60000)).reloaded);
ok('unsaved cost sheet: stays', !run({ unsaved: true }, w => w.advance(4 * 60000)).reloaded);
ok('Boards or Dr4ft frame on screen: stays', !run({ frame: true }, w => w.advance(4 * 60000)).reloaded);
ok('in the background 1 minute: loads', run({}, w => { w.doc.hidden = true; w.fire('visibilitychange'); w.advance(61000); }).reloaded);
ok('in the background 20 seconds: stays', !(function () { const w = world({}); w.doc.hidden = true; w.fire('visibilitychange'); w.advance(20000); w.check(); w.advance(1000); return w.reloaded; })());
ok('coming back to the tab counts as use', !run({}, w => { w.advance(10 * 60000); w.doc.hidden = true; w.fire('visibilitychange'); w.advance(5 * 60000); w.doc.hidden = false; w.fire('visibilitychange'); }).reloaded);
// A save that lands while it waits: loads once it has landed.
ok('waits for a save in flight, then loads', (function () { const o = { saving: true }; const w = world(o); w.advance(4 * 60000); w.check(); w.advance(6000); o.saving = false; w.advance(10000); return w.reloaded; })());
// Someone comes back while it waits for the save: it stops.
ok('someone returns while it waits: stays', !(function () { const o = { saving: true }; const w = world(o); w.advance(4 * 60000); w.check(); w.advance(6000); w.fire('keydown'); o.saving = false; w.advance(10000); return w.reloaded; })());

const sw = fs.readFileSync(require('path').join(require('path').dirname(process.argv[2] || 'venia-control-panel-v1.html'), 'sw.js'), 'utf8');
const fixedIn = +((sw.match(/const SAVES_FIXED_IN = '(\d+)'/) || [])[1] || 0);
ok('sw.js says saving was fixed in 874 or later, so old windows whose saves fail load it', fixedIn >= 874);
ok('every build check also runs the idle update', /var check = function \(\) \{[^}]*autoUpdateWhenIdle\(reg\)/.test(s));
process.exit(fail);
