#!/usr/bin/env node
// Build 1098: a bank account linked twice counts once, and nothing real is lost.
// Made-up accounts and amounts. Also checks that the app and the connector run
// the same text.
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'venia-control-panel-v1.html'), 'utf8');
const lib = fs.readFileSync(path.join(root, 'netlify/functions/_shared/bank-links.js'), 'utf8');
const cut = (s) => { const a = s.indexOf('// ── bank links: one account, one line ──'), z = s.indexOf('// ── end bank links ──'); return a < 0 || z < 0 ? null : s.slice(a, z); };
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.error('FAIL ' + m); } else console.log('ok   ' + m); };
ok(cut(app) && cut(app) === cut(lib), 'the app and the connector carry the same text');
const c = vm.createContext({});
vm.runInContext(cut(app) + '\nthis.G = bankLinkGroups; this.L = bankLedgerRows; this.D = bankSameDesc;', c);

const acct = (id, last4, as_of, cur, x) => Object.assign({ id, institution: 'Bank', last4, category: 'cash', status: 'active', balance: { as_of, current: cur, available: cur } }, x);
const NEW = acct('n1', '1111', '2030-02-20', 50), OLD = acct('o1', '1111', '2030-02-10', 40);
const ONLY = acct('o2', '2222', '2030-01-01', -9, { category: 'credit', status: 'inactive' });
const fb = { accounts: [NEW, ONLY, OLD] };
let n = 0;
const t = (a, date, amount, desc, x) => Object.assign({ id: a + '-' + (++n), acct: a, date, amount, desc, status: 'posted', category: '' }, x);
const ids = (r) => r.rows.map((x) => x.id);

let g = c.G(fb);
ok(g.current.map((a) => a.id).join() === 'n1,o2', 'newest link counts, an account only on the old link still counts');
ok(g.canon.o1 === 'n1' && g.older.o1, 'the old link points at the new one');
ok(c.G({ accounts: [OLD, NEW] }).canon.o1 === 'n1', 'list order does not matter');
ok(c.G({ accounts: [acct('n1', '1111', '', null, { balance: null }), OLD] }).canon.n1 === 'o1', 'a new link with no balance yet does not empty the account');
ok(c.G({ accounts: [acct('a', '1111', '2030-01-01', 1, { created: 1000 }), acct('b', '1111', '2030-01-01', 2, { created: 1003 })] }).current.length === 2, 'two accounts linked in one sitting stay two');
ok(c.G({ accounts: [acct('a', '', '2030-01-01', 1), acct('b', '', '2030-01-01', 2)] }).current.length === 2, 'no last four digits, no guess');
ok(c.G({ accounts: [acct('a', '1111', '2030-01-01', 1), acct('b', '1111', '2030-01-01', 2, { category: 'credit' })] }).current.length === 2, 'a card and a checking account never merge');

const rows = [
  t('o1', '2030-01-02', -10, 'CORNER CAFE'),                                  // history
  t('o1', '2030-02-01', -20, 'PAPER MILL 02/01'), t('n1', '2030-02-01', -20, 'PAPER MILL 02/01'),
  t('o1', '2030-02-02', -5, 'CORNER CAFE'), t('o1', '2030-02-02', -5, 'CORNER CAFE'),
  t('n1', '2030-02-02', -5, 'CORNER CAFE'), t('n1', '2030-02-02', -5, 'CORNER CAFE'),
  t('o1', '2030-02-03', -30, 'POS DEBIT INKWELL +1800 NY'), t('n1', '2030-02-05', -30, 'INKWELL SHOP NY 02/03'),
  t('o1', '2030-02-06', -40, 'PAPER MILL', { category: 'fabric' }), t('n1', '2030-02-06', -40, 'PAPER MILL'),
  t('o1', '2030-02-07', -60, 'Zelle payment to Sam Vale ABCD12345678'), t('n1', '2030-02-08', -60, 'Zelle payment to Sam Vale WXYZ87654321'),
  t('o1', '2030-02-08', -70, 'BRASS BUTTONS'), t('n1', '2030-02-08', -70, 'WOOL HOUSE'),
  t('n1', '2030-02-19', -5, 'CORNER CAFE'), t('o2', '2030-01-01', -9, 'TAXI'),
  t('o1', '2030-02-09', -80, 'INKWELL', { status: 'void' }), t('n1', '2030-02-09', -80, 'INKWELL'),
  { id: 'imp', acct: 'imported', date: '2030-02-01', amount: -20, desc: 'PAPER MILL', status: 'posted', src: 'import' },
];
const worth = (x) => (x.category ? 2 : 0);
const before = JSON.stringify(rows);
const r = c.L(fb, rows, worth), shown = new Set(ids(r));
const sum = (l, f) => l.filter((x) => x.status !== 'void' && f(x)).length;
ok(JSON.stringify(rows) === before, 'no record is changed');
ok(shown.has(rows[0].id), 'history from before the reconnect stays');
ok(!shown.has(rows[1].id) && shown.has(rows[2].id), 'a line on both links shows once');
ok(sum(r.rows, (x) => x.amount === -5 && x.date === '2030-02-02') === 2, 'two real payments, same day and amount, stay two');
ok(sum(r.rows, (x) => x.amount === -30) === 1, 'a line posted two days later on the new link shows once');
ok(shown.has(rows[9].id) && !shown.has(rows[10].id), 'the categorized copy is the one shown');
ok(sum(r.rows, (x) => x.amount === -60) === 2, 'two transfers with different references stay two');
ok(sum(r.rows, (x) => x.amount === -70) === 2, 'different payees, same day and amount, stay two');
ok(sum(r.rows, (x) => x.amount === -80) === 1, 'a voided old copy never hides the real one');
ok(shown.has('imp') && shown.has(rows[16].id), 'statement lines and other accounts are left alone');
ok(Object.values(r.hidden).every((id) => shown.has(id)), 'every hidden copy names the line shown for it');

// Reconnected again, and the first link gone from the list.
const N2 = acct('m1', '1111', '2030-03-20', 70);
const rows3 = rows.concat([t('m1', '2030-02-01', -20, 'PAPER MILL 02/01'), t('m1', '2030-02-02', -5, 'CORNER CAFE'), t('m1', '2030-02-02', -5, 'CORNER CAFE')]);
const fb3 = { accounts: [N2, NEW, ONLY], links: { o1: { institution: 'Bank', last4: '1111', category: 'cash' } } };
const r3 = c.L(fb3, rows3, worth);
ok(c.G(fb3).current.map((a) => a.id).join() === 'm1,o2', 'a third link takes over');
ok(sum(r3.rows, (x) => x.amount === -20 && x.acct !== 'imported') === 1 && sum(r3.rows, (x) => x.amount === -5 && x.date === '2030-02-02') === 2, 'three links still show each payment once');
ok(sum(r3.rows, () => true) === sum(r.rows, () => true), 'nothing else moved');
const one = { accounts: [NEW] }, solo = rows.filter((x) => x.acct === 'n1');
ok(c.L(one, solo, worth).rows === solo, 'one link: the ledger is returned as it is');
if (bad) { console.error(bad + ' failed'); process.exit(1); }
