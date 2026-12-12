// Build 846: a deleted press pull must stay deleted when another device only
// re-checked its Stripe link (Landon Barker came back three times on Dec 12).
// Run: node scripts/check-pull-delete.js venia-control-panel-v1.html
const fs = require('fs'), vm = require('vm');
const s = fs.readFileSync(process.argv[2] || 'venia-control-panel-v1.html', 'utf8');
const cut = (a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); if (i < 0 || j < 0) throw new Error('marker ' + a); return s.slice(i, j + b.length); };
const stamp = cut('window.__recHash = window.__recHash || {};', 'window.veniaStampUpdated = veniaStampUpdated;');
const merge = cut('// ── 3-way merge for cross-device sync', 'window.mergeSnapshots = mergeSnapshots;');
const ctx = { console, Date, JSON, Object, Array, String, Number, Math }; ctx.window = ctx;
ctx.window.SYNC_KEYS = ['prPulls', 'styles'];
vm.createContext(ctx);
vm.runInContext('var STATE = {}; ' + stamp + '\n' + merge + '\n; this.STATE = STATE;', ctx);
const run = c => vm.runInContext(c, ctx);
let fail = 0; const ok = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) fail = 1; };

const T0 = '2026-09-01T03:50:45.859Z';
// 1. the stamp
run(`STATE.prPulls=[{id:'P',client:'Landon',updatedAt:'${T0}',payment:{status:'pending',checkedAt:'2026-12-01T00:00:00Z'}}]; veniaStampUpdated();
     STATE.prPulls[0].payment.checkedAt='2026-12-12T08:43:09.473Z'; veniaStampUpdated();`);
ok('a Stripe re-check does not move the pull\'s last edit', run('STATE.prPulls[0].updatedAt') === T0);
run(`STATE.prPulls[0].payment.status='expired'; veniaStampUpdated();`);
ok('a background status answer does not either (Build 866)', run('STATE.prPulls[0].updatedAt') === T0);
run(`STATE.prPulls[0].client='Landon B.'; veniaStampUpdated();`);
ok('a person\'s edit still does', run('STATE.prPulls[0].updatedAt') !== T0);

const pull = (ua, chk) => ({ id: 'P', client: 'Landon', updatedAt: ua, payment: { status: 'pending', checkedAt: chk } });
const base = { prPulls: [pull(T0, '2026-12-01T00:00:00Z'), { id: 'Q', client: 'Emmy', updatedAt: T0 }] };
const tDel = Date.parse('2026-12-12T09:30:00Z');

// 2. deleting device merges a cloud copy that only re-checked Stripe (old code stamped it)
run(`STATE = { _tomb: { P: ${tDel} } };`);
let out = ctx.mergeSnapshots(base, { prPulls: [base.prPulls[1]] },
  { prPulls: [pull('2026-12-12T08:43:09.473Z', '2026-12-12T08:43:09.473Z'), base.prPulls[1]] });
ok('the delete stands against a copy touched before it', !out.prPulls.some(p => p.id === 'P'));
ok('the other pull is untouched', out.prPulls.some(p => p.id === 'Q'));

// 3. a real edit made AFTER the delete still wins (never lose work)
out = ctx.mergeSnapshots(base, { prPulls: [base.prPulls[1]] },
  { prPulls: [Object.assign(pull('2026-12-12T10:00:00Z', 'x'), { client: 'Landon (edited)' }), base.prPulls[1]] });
ok('an edit made after the delete is kept', out.prPulls.some(p => p.id === 'P'));

// 4. the other device, holding its touched copy and an OLD stone, hears of the delete
run(`STATE = { _tomb: { P: ${Date.parse('2026-10-01T00:00:00Z')} } };`);
out = ctx.mergeSnapshots(base, { prPulls: [pull('2026-12-12T08:43:09.473Z', 'x'), base.prPulls[1]], _tomb: { P: Date.parse('2026-10-01T00:00:00Z') } },
  { prPulls: [base.prPulls[1]], _tomb: { P: tDel } });
ok('the other device drops it too, though its own stone is older', !out.prPulls.some(p => p.id === 'P'));
ok('the newest stone time is kept', Number(out._tomb.P) === tDel);

// 4b. Dec 12, 6:40 AM: a device that had not synced yet re-checked Stripe before
// its first merge (pending -> expired, no stamp now) and must not bring it back.
run(`STATE = { prPulls: [{ id:'P', client:'Landon', updatedAt:'${T0}', payment:{ status:'pending', checkedAt:'x' } }], _tomb: {} }; window.__recHash = {}; veniaStampUpdated();
     STATE.prPulls[0].payment.status='expired'; STATE.prPulls[0].payment.checkedAt='y'; veniaStampUpdated();`);
out = ctx.mergeSnapshots({ prPulls: [{ id:'P', client:'Landon', updatedAt: T0, payment:{ status:'pending', checkedAt:'x' } }] },
  { prPulls: ctx.STATE.prPulls }, { prPulls: [], _tomb: { P: tDel } });
ok('a stale device\'s Stripe answer does not undo the delete', !out.prPulls.some(p => p.id === 'P'));

// 5. styles keep the old rule (an edit beats a delete)
const sb = { styles: [{ id: 'S', name: 'A', updatedAt: T0 }] };
run(`STATE = { _tomb: { S: ${tDel} } };`);
out = ctx.mergeSnapshots(sb, { styles: [] }, { styles: [{ id: 'S', name: 'B', updatedAt: '2026-12-01T00:00:00Z' }] });
ok('other sections unchanged: an edit still beats a delete', out.styles.some(p => p.id === 'S'));

// 6. tombMark refresh
run(`STATE = { _tomb: { P: 5 } }; tombMark('P', 10); window.__a = STATE._tomb.P; tombMark('P', 20, true); window.__b = STATE._tomb.P;`);
ok('a repeat delete moves the stone to now', run('__a') === 5 && run('__b') === 20);
process.exit(fail);
