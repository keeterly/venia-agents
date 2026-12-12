// Build 803: an older tab never undoes a newer change.
// Run: node scripts/check-sibling-tab.js venia-control-panel-v1.html
//
// Replays Dec 11: two runs moved to the CORE skirt in the cloud; this tab
// has the move (base and screen); a tab of the same browser that has not
// caught up writes its older copy to localStorage.
const fs = require('fs'), vm = require('vm');
const s = fs.readFileSync(process.argv[2] || 'venia-control-panel-v1.html', 'utf8');
const cut = (a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); if (i < 0 || j < 0) throw new Error('marker ' + a); return s.slice(i, j + b.length); };
const merge = cut('// ── 3-way merge for cross-device sync', 'window.mergeSnapshots = mergeSnapshots;');
const ctx = { console, Date, JSON, Object, Array, String, Number, Math };
ctx.window = ctx;
ctx.window.SYNC_KEYS = ['styles', 'pos', 'dump'];
vm.createContext(ctx);
vm.runInContext('var STATE = { _tomb: {} }; ' + merge, ctx);
let fail = 0; const ok = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) fail = 1; };
const J = v => JSON.parse(JSON.stringify(v));
const oldRun = { id: 'PO1', styleId: 'SS27-SAMPLE', season: 'SS27', updatedAt: '2026-12-11T23:41:00.436Z' };
const newRun = { id: 'PO1', styleId: 'CORE', season: 'CORE', updatedAt: '2026-12-12T00:42:56.909Z' };
const other = { id: 'PO2', qty: 5, updatedAt: '2026-12-11T20:00:00.000Z' };
ctx.base = { pos: [J(newRun), J(other)], styles: [], dump: [] };
ctx.mine = { pos: [J(newRun), J(other)], styles: [], dump: [] };
ctx.stale = { pos: [J(oldRun), J(other)], styles: [], dump: [] };
const before = vm.runInContext('mergeSnapshots(base, mine, stale)', ctx);
ok('without the fix the older tab’s copy wins (reproduces the revert)', before.pos[0].styleId === 'SS27-SAMPLE');
const after = vm.runInContext('(function(){ var m = mergeSnapshots(base, mine, stale); var k = veniaKeepOwnNewer(m, mine, stale); return { m: m, k: k }; })()', ctx);
ok('with the fix this tab keeps its newer copy', after.m.pos[0].styleId === 'CORE' && after.k.length === 1);
ok('a record both tabs agree on is untouched', after.m.pos[1].qty === 5);

// A real edit in the other tab (newer) still comes through.
ctx.edit = { pos: [Object.assign(J(newRun), { qty: 9, updatedAt: '2026-12-12T01:00:00.000Z' }), J(other)], styles: [], dump: [] };
const e = vm.runInContext('(function(){ var m = mergeSnapshots(base, mine, edit); veniaKeepOwnNewer(m, mine, edit); return m; })()', ctx);
ok('a newer edit made in the other tab is still taken', e.pos[0].qty === 9);

// A record the other tab added, and one this tab added, both stay.
ctx.add = { pos: [J(newRun), J(other), { id: 'PO3', updatedAt: '2026-12-12T01:01:00.000Z' }], styles: [], dump: [] };
const a = vm.runInContext('(function(){ var m = mergeSnapshots(base, mine, add); veniaKeepOwnNewer(m, mine, add); return m; })()', ctx);
ok('a record added in the other tab still arrives', a.pos.some(r => r.id === 'PO3'));

// Records with no dates are decided exactly as before.
ctx.b2 = { dump: [{ id: 'd1', t: 'new words' }], styles: [], pos: [] };
ctx.m2 = { dump: [{ id: 'd1', t: 'new words' }], styles: [], pos: [] };
ctx.s2 = { dump: [{ id: 'd1', t: 'old words' }], styles: [], pos: [] };
const d = vm.runInContext('(function(){ var m = mergeSnapshots(b2, m2, s2); var k = veniaKeepOwnNewer(m, m2, s2); return { m: m, k: k }; })()', ctx);
ok('undated records: unchanged behaviour, nothing kept', d.k.length === 0 && d.m.dump[0].t === 'old words');

// Styles (field-by-field merge) get the same protection.
ctx.b3 = { styles: [{ id: 'S1', name: 'ANTIGONE', fabric: 'Jacquard', updatedAt: '2026-12-12T00:40:00.000Z' }], pos: [], dump: [] };
ctx.m3 = J(ctx.b3);
ctx.s3 = { styles: [{ id: 'S1', name: 'ANTIGONE', fabric: 'Muslin', updatedAt: '2026-12-11T22:00:00.000Z' }], pos: [], dump: [] };
const st = vm.runInContext('(function(){ var m = mergeSnapshots(b3, m3, s3); veniaKeepOwnNewer(m, m3, s3); return m; })()', ctx);
ok('an older style copy from the other tab does not undo a newer style', st.styles[0].fabric === 'Jacquard');
process.exit(fail);
