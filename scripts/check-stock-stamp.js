// Build 757: a Shopify stock sync must not move a style's last-edited time.
// Run: node scripts/check-stock-stamp.js venia-control-panel-v1.html
const fs = require('fs'), vm = require('vm');
const s = fs.readFileSync(process.argv[2] || 'venia-control-panel-v1.html', 'utf8');
const cut = (a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); if (i < 0 || j < 0) throw new Error('marker ' + a); return s.slice(i, j + b.length); };
const stamp = cut('window.__recHash = window.__recHash || {};', 'window.veniaStampUpdated = veniaStampUpdated;');
const merge = cut('// ── 3-way merge for cross-device sync', 'window.mergeSnapshots = mergeSnapshots;');
const ctx = { console, Date, JSON, Object, Array, String, Number, Math }; ctx.window = ctx;
ctx.window.SYNC_KEYS = ['styles','materials'];
vm.createContext(ctx);
vm.runInContext('var STATE = {}; ' + stamp + '\n' + merge + '\n; this.STATE = STATE;', ctx);
const run = c => vm.runInContext(c, ctx);
let fail = 0; const ok = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) fail = 1; };
const OLD = '2026-11-28T00:20:39.283Z';
run(`STATE.styles=[{id:'S1',name:'Hamlet',updatedAt:'${OLD}'},{id:'S2',name:'Wave',updatedAt:'${OLD}',shopifyStock:3,shopifyAt:'2026-12-01T00:00:00Z'}]; STATE.materials=[{id:'M1',shopifyStock:1,updatedAt:'${OLD}'}]; veniaStampUpdated();`);
ok('first sight does not stamp', run('STATE.styles[0].updatedAt') === OLD);
// Shopify sync, exactly as invShopifySync writes it
run(`STATE.styles[0].shopifyStock=5; STATE.styles[0].shopifyVariants=4; STATE.styles[0].shopifyUntracked=0; STATE.styles[0].shopifyAt='2026-12-07T02:50:07.593Z';
     STATE.styles[1].shopifyStock=undefined; STATE.styles[1].shopifyAt=undefined; STATE.styles[1].shopifyVariants=undefined; veniaStampUpdated();`);
ok('stock sync on a matched style keeps last-edited', run('STATE.styles[0].updatedAt') === OLD);
ok('stock sync clearing an unmatched style keeps last-edited', run('STATE.styles[1].updatedAt') === OLD);
ok('stock number itself is kept', run('STATE.styles[0].shopifyStock') === 5);
run(`STATE.styles[0].name='Hamlet Cloak'; veniaStampUpdated();`);
ok('a real edit still stamps', run('STATE.styles[0].updatedAt') !== OLD);
const t1 = run('STATE.styles[0].updatedAt');
run(`STATE.styles[0].shopifyStock=7; STATE.styles[0].shopifyAt='2026-12-08T00:00:00Z'; veniaStampUpdated();`);
ok('a later sync after a real edit keeps the edit time', run('STATE.styles[0].updatedAt') === t1);
run(`STATE.materials[0].shopifyStock=9; veniaStampUpdated();`);
ok('other sections unchanged: a field change there still stamps', run('STATE.materials[0].updatedAt') !== OLD);
run(`STATE.styles[0].fit={shopifyStock:1}; veniaStampUpdated();`);
ok('only top-level sync fields are ignored', run('STATE.styles[0].updatedAt') !== t1);
// merge: device A synced newer stock, device B edited the name
run(`window.__r = _mRec3({id:'S',name:'A',shopifyStock:1,shopifyAt:'2026-12-01T00:00:00Z',updatedAt:'${OLD}'},
  {id:'S',name:'A',shopifyStock:4,shopifyAt:'2026-12-09T00:00:00Z',updatedAt:'${OLD}'},
  {id:'S',name:'B',shopifyStock:1,shopifyAt:'2026-12-01T00:00:00Z',updatedAt:'2026-12-08T00:00:00Z'});`);
ok('merge keeps the other device\'s edit and this device\'s stock', run('__r.name')==='B' && run('__r.shopifyStock')===4 && run('__r.updatedAt')==='2026-12-08T00:00:00Z');
// both synced: newer pull wins even though the other side has the newer edit
run(`window.__r = _mRec3({id:'S',name:'A',shopifyStock:1,shopifyAt:'2026-12-01T00:00:00Z',updatedAt:'${OLD}'},
  {id:'S',name:'A',shopifyStock:6,shopifyAt:'2026-12-09T00:00:00Z',updatedAt:'${OLD}'},
  {id:'S',name:'B',shopifyStock:2,shopifyAt:'2026-12-05T00:00:00Z',updatedAt:'2026-12-08T00:00:00Z'});`);
ok('both pulled: newer Shopify pull wins the stock', run('__r.shopifyStock')===6 && run('__r.shopifyAt')==='2026-12-09T00:00:00Z' && run('__r.name')==='B');
process.exit(fail);
