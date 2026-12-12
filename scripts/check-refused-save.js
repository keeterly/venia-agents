// Build 874: a save the database refuses because it would empty a section.
// Run: node scripts/check-refused-save.js venia-control-panel-v1.html
const fs = require('fs'), vm = require('vm');
const s = fs.readFileSync(process.argv[2] || 'venia-control-panel-v1.html', 'utf8');
const cut = (a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); if (i < 0 || j < 0) throw new Error('marker ' + a); return s.slice(i, j + b.length); };
const guard = cut('// ══ WIPE GUARD (Build 740)', '// ══ end WIPE GUARD');
const store = {};
let saves = 0;
const ctx = { console: { log(){}, warn(){} }, Date, JSON, Object, Array, String, Number, Math,
  localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } } };
ctx.window = ctx;
ctx.window.SYNC_KEYS = ['styles', 'careDefaults', 'colorLib'];
ctx.MODULES = { product: { label: 'Product' } };
ctx.save = () => { saves++; };
vm.createContext(ctx);
vm.runInContext('var STATE = {}; ' + guard + '\n; this.STATE = STATE;', ctx);
const run = c => vm.runInContext(c, ctx);
let fail = 0; const ok = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) fail = 1; };

const msg = 'VENIA refused a save that would empty careDefaults in product — nothing was changed';
const cloud = { styles: [{ id: 'S1' }], careDefaults: { brand: 'VENIA', rn: '123', labelW: 40 }, colorLib: [] };
ok('reads the refused sections and module', JSON.stringify(run('veniaRefusedSections(' + JSON.stringify(msg) + ')')) === JSON.stringify({ keys: ['careDefaults'], module: 'product' }));
ok('other errors are not read as refusals', run('veniaRefusedSections("duplicate key value")') === null);

// Christine's Mac: careDefaults blank here, held in the cloud, a stale mark, her style edit in STATE.
run('STATE.styles = [{ id: "S1", name: "edited here" }]; STATE.careDefaults = null; STATE.colorLib = [];');
store['venia-empty-ok'] = JSON.stringify({ careDefaults: Date.now() - 1000 });
ctx.cloud = JSON.parse(JSON.stringify(cloud));
const r1 = run('veniaRefillRefused(' + JSON.stringify(msg) + ', cloud)');
ok('care label settings taken back from the cloud', run('STATE.careDefaults && STATE.careDefaults.rn') === '123');
ok('the edit made here is kept', run('STATE.styles[0].name') === 'edited here');
ok('reported as refilled, nothing stuck', r1.refilled.join() === 'careDefaults' && r1.stuck.length === 0);
ok('stale emptied mark dropped', !JSON.parse(store['venia-empty-ok']).careDefaults);
ok('saved to this device once', saves === 1);
ok('a copy, not the cloud object itself', run('STATE.careDefaults !== cloud.careDefaults'));

// Something keeps blanking it: refilled twice in 30 minutes, the third time it is stuck and said plainly.
run('STATE.careDefaults = null;');
const r2 = run('veniaRefillRefused(' + JSON.stringify(msg) + ', cloud)');
run('STATE.careDefaults = null;');
const r3 = run('veniaRefillRefused(' + JSON.stringify(msg) + ', cloud)');
ok('second refill allowed', r2.refilled.length === 1);
ok('third within 30 minutes is stuck', r3.refilled.length === 0 && r3.stuck.join() === 'careDefaults');
const said = run('veniaRefusedMessage(' + JSON.stringify(r3) + ')');
ok('message names Product and the care label settings', /^Product changes aren't saving/.test(said) && /care label settings/.test(said) && /Reload this page/.test(said));

// Never fills in something the cloud does not hold, never overwrites what this device holds.
run('window.__vRefillTries = {}; STATE.careDefaults = null;');
const r4 = run('veniaRefillRefused(' + JSON.stringify(msg) + ', { careDefaults: null })');
ok('cloud empty too: nothing invented', r4.refilled.length === 0 && run('STATE.careDefaults') === null);
run('STATE.careDefaults = { brand: "local" };');
const r5 = run('veniaRefillRefused(' + JSON.stringify(msg) + ', cloud)');
ok('section not empty here: left alone', r5.refilled.length === 0 && run('STATE.careDefaults.brand') === 'local');
const r6 = run('veniaRefillRefused("VENIA refused a save that would empty notAKey in product — nothing was changed", cloud)');
ok('unknown section: stuck, nothing changed', r6.stuck.join() === 'notAKey');

process.exit(fail);
