// Build 767: several tabs of the app open in one browser.
// Run: node scripts/check-tabs.js venia-control-panel-v1.html
//
// Two "tabs" are two separate script contexts that share one localStorage and
// one lock manager, the way two tabs of one browser profile do.
const fs = require('fs'), vm = require('vm');
const s = fs.readFileSync(process.argv[2] || 'venia-control-panel-v1.html', 'utf8');
const cut = (a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); if (i < 0 || j < 0) throw new Error('marker ' + a); return s.slice(i, j + b.length); };
let fail = 0; const ok = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) fail = 1; };

// ── shared browser pieces ────────────────────────────────────────────────
function makeStorage(){
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)),
           removeItem: k => m.delete(k), _m: m };
}
function makeLocks(){
  const held = new Map();   // name -> queue of waiters
  return {
    request(name, opts, cb){
      if (typeof opts === 'function') { cb = opts; opts = {}; }
      return new Promise((resolve, reject) => {
        const q = held.get(name);
        if (q && opts.ifAvailable) { Promise.resolve(cb(null)).then(resolve, reject); return; }
        const go = () => {
          held.set(name, held.get(name) || []);
          Promise.resolve().then(() => cb({ name })).then(
            v => { release(); resolve(v); }, e => { release(); reject(e); });
        };
        const release = () => { const w = held.get(name); const next = w && w.shift(); if (next) next(); else held.delete(name); };
        if (q) q.push(go); else go();
      });
    }
  };
}
function makeTab(storage, locks, build){
  const ctx = { console, Date, JSON, Object, Array, String, Number, Math, Promise, Map, Set,
    setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {},
    localStorage: storage, sessionStorage: makeStorage(),
    navigator: { locks }, document: { addEventListener(){} } };
  ctx.window = ctx; ctx.VENIA_BUILD = String(build);
  vm.createContext(ctx);
  const tabs = cut('/* Build 767: SEVERAL TABS, ONE WORKSPACE.', '\n})();\n</script>').replace(/<\/script>$/, '');
  vm.runInContext(tabs, ctx);
  return ctx;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async function(){
  // ── 1. a job nobody asked for runs in one tab, once ─────────────────────
  {
    const ls = makeStorage(), locks = makeLocks();
    const A = makeTab(ls, locks, 767), B = makeTab(ls, locks, 767);
    let runs = 0;
    const job = async () => { runs++; await sleep(30); return 'done'; };
    const [ra, rb] = await Promise.all([A.VeniaTabs.run('stock', { gap: 60000 }, job), B.VeniaTabs.run('stock', { gap: 60000 }, job)]);
    ok('two tabs start the same job together: it runs once', runs === 1 && (!!ra.ran !== !!rb.ran));
    const rc = await B.VeniaTabs.run('stock', { gap: 60000 }, job);
    ok('the other tab, a moment later, skips it (ran recently)', runs === 1 && rc.skipped === 'recent');
    ls.setItem('venia-job-at:stock', String(Date.now() - 61000));
    await B.VeniaTabs.run('stock', { gap: 60000 }, job);
    ok('once the gap has passed it runs again', runs === 2);
    let order = [];
    await Promise.all([
      A.VeniaTabs.serial('save', 5000, async () => { order.push('a1'); await sleep(20); order.push('a2'); }),
      B.VeniaTabs.serial('save', 5000, async () => { order.push('b1'); await sleep(5); order.push('b2'); })
    ]);
    ok('two saves at once: the second waits for the first to finish', order.join() === 'a1,a2,b1,b2');
  }
  // ── 2. a tab on an older build leaves the jobs to the newer one ─────────
  {
    const ls = makeStorage(), locks = makeLocks();
    const OLD = makeTab(ls, locks, 766); await sleep(5);
    const NEW = makeTab(ls, locks, 767); await sleep(5);
    let runs = 0;
    const r1 = await OLD.VeniaTabs.run('bank', {}, () => { runs++; });
    ok('older build, newer one open: its automatic job is skipped', r1.skipped === 'stale' && runs === 0);
    await NEW.VeniaTabs.run('bank', {}, () => { runs++; });
    ok('the newer tab runs it', runs === 1);
    ls.setItem('venia-build-alive', JSON.stringify({ build: 999, at: Date.now() - 10 * 60 * 1000 }));
    ok('a newer build that is no longer open does not make a tab stale', !OLD.VeniaTabs.stale());
  }
  // ── 3. a finished Enigma run is applied by the tab whose delete takes it ─
  {
    const ls = makeStorage(), locks = makeLocks();
    const A = makeTab(ls, locks, 767), B = makeTab(ls, locks, 767);
    const rows = new Set(['job1']);
    const client = { from: () => ({ delete: () => ({ eq: (_, id) => ({ select: async () => {
      await sleep(1); const had = rows.delete(id); return { data: had ? [{ id }] : [], error: null }; } }) }) }) };
    const [ca, cb] = await Promise.all([A.veniaClaimJobRow(client, 'job1'), B.veniaClaimJobRow(client, 'job1')]);
    ok('two tabs see the same finished run: exactly one applies it', (ca ? 1 : 0) + (cb ? 1 : 0) === 1);
    const broken = { from: () => ({ delete: () => ({ eq: () => ({ select: async () => ({ data: null, error: { message: 'x' } }) }) }) }) };
    ok('if the claim cannot be read, the tab applies it as before', (await A.veniaClaimJobRow(broken, 'job2')) === true);
  }
  // ── 4. a tab that has not taken in the other tab's edit does not undo it ─
  {
    const merge = cut('// ── 3-way merge for cross-device sync', 'window.mergeSnapshots = mergeSnapshots;');
    const disk = cut('function veniaDiskMerge(out, json){', 'window.veniaDiskMerge = veniaDiskMerge;');
    const mk = (ls) => {
      const ctx = { console, Date, JSON, Object, Array, String, Number, Math, localStorage: ls };
      ctx.window = ctx; ctx.SYNC_KEYS = ['styles', 'materials', '_tomb'];
      vm.createContext(ctx);
      vm.runInContext('var STATE = {}; var SYNC_KEYS = window.SYNC_KEYS;\n' + merge + '\n' + disk + '\n;this.STATE = STATE;', ctx);
      return ctx;
    };
    const ls = makeStorage();
    const D0 = { styles: [{ id: 'S1', name: 'Hamlet', season: 'SS26', updatedAt: '2026-12-01T00:00:00Z' }, { id: 'S2', name: 'Wave', cost: 10, updatedAt: '2026-12-01T00:00:00Z' }], materials: [] };
    ls.setItem('venia-plm-v2', JSON.stringify(D0));
    const A = mk(ls), B = mk(ls);
    A.__vDiskSeen = B.__vDiskSeen = ls.getItem('venia-plm-v2');
    // Tab A: season changed and saved.
    const a = JSON.parse(JSON.stringify(D0)); a.styles[0].season = 'SS27'; a.styles[0].updatedAt = '2026-12-10T10:00:00Z';
    const aj = JSON.stringify(a); ls.setItem('venia-plm-v2', A.veniaDiskMerge(a, aj));
    // Tab B, typing, has not taken that in; it changes the cost on another style and saves.
    const b = JSON.parse(JSON.stringify(D0)); b.styles[1].cost = 12; b.styles[1].updatedAt = '2026-12-10T10:00:05Z';
    const written = JSON.parse(B.veniaDiskMerge(b, JSON.stringify(b)));
    const before767 = b;   // what save() used to write: B's whole copy
    ok('before 767 the stale tab wrote the old season back (the bug)', before767.styles[0].season === 'SS26');
    ok('now the stale tab keeps the other tab\'s season', written.styles[0].season === 'SS27');
    ok('and its own cost edit', written.styles[1].cost === 12);
    ls.setItem('venia-plm-v2', JSON.stringify(written));
    // B saves again, still not having taken it in, and adds a style.
    const b2 = JSON.parse(JSON.stringify(b)); b2.styles.push({ id: 'S3', name: 'New', updatedAt: '2026-12-10T10:00:09Z' });
    const w2 = JSON.parse(B.veniaDiskMerge(b2, JSON.stringify(b2)));
    ok('a second save from that tab still keeps both', w2.styles[0].season === 'SS27' && w2.styles[1].cost === 12 && w2.styles.length === 3);
    // B deletes a style it had: a delete still counts.
    const b3 = JSON.parse(JSON.stringify(b2)); b3.styles = b3.styles.filter(x => x.id !== 'S2');
    ls.setItem('venia-plm-v2', JSON.stringify(w2));
    const w3 = JSON.parse(B.veniaDiskMerge(b3, JSON.stringify(b3)));
    ok('a style deleted in that tab stays deleted', !w3.styles.some(x => x.id === 'S2') && w3.styles[0].season === 'SS27');
    // B puts a value back the way it was: that is kept too.
    ls.setItem('venia-plm-v2', JSON.stringify(w3));
    const b4 = JSON.parse(JSON.stringify(b3)); b4.styles[0].name = 'Hamlet';   // unchanged, still stale on season
    const b5 = JSON.parse(JSON.stringify(b4)); b5.styles.find(x => x.id === 'S3').name = 'Newer';
    let w5 = JSON.parse(B.veniaDiskMerge(b5, JSON.stringify(b5)));
    ls.setItem('venia-plm-v2', JSON.stringify(w5));
    const b6 = JSON.parse(JSON.stringify(b5)); b6.styles.find(x => x.id === 'S3').name = 'New';
    const w6 = JSON.parse(B.veniaDiskMerge(b6, JSON.stringify(b6)));
    ok('a change put back the way it was stays put back', w6.styles.find(x => x.id === 'S3').name === 'New' && w6.styles[0].season === 'SS27');
    // Tab A deletes a style (with its delete record); stale B saves: it stays deleted.
    const a2 = JSON.parse(JSON.stringify(w6)); a2.styles = a2.styles.filter(x => x.id !== 'S1'); a2._tomb = { S1: Date.now() };
    ls.setItem('venia-plm-v2', JSON.stringify(a2));
    const b7 = JSON.parse(JSON.stringify(b6)); b7.styles.find(x => x.id === 'S3').cost = 30;
    const w7 = JSON.parse(B.veniaDiskMerge(b7, JSON.stringify(b7)));
    ok('a style the other tab deleted is not brought back', !w7.styles.some(x => x.id === 'S1') && w7.styles.find(x => x.id === 'S3').cost === 30);
    // Nobody else wrote: the save is exactly what the tab holds, no merge.
    const C = mk(makeStorage()); const cj = JSON.stringify(D0);
    C.localStorage.setItem('venia-plm-v2', cj); C.__vDiskSeen = cj;
    const c1 = JSON.parse(JSON.stringify(D0)); c1.styles[0].name = 'Hamlet II'; const c1j = JSON.stringify(c1);
    ok('one tab alone: the save is written as it is', C.veniaDiskMerge(c1, c1j) === c1j && C.__vDiskSeen === c1j);
  }
  process.exit(fail);
})().catch(e => { console.error(e); process.exit(1); });
