#!/usr/bin/env node
// Build 1099: the cash forecast tells payees apart by the name on the bank
// line. Made-up names and amounts; runs the app's own finCashCalendar.
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'venia-control-panel-v1.html'), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error('cannot find ' + a); return src.slice(i, j); };
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.error('FAIL ' + m); } else console.log('ok   ' + m); };
const day = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const ctx = vm.createContext({ console, rows: [], STATE: {}, VeniaOS: { get: () => [] }, slOrderReceivables: () => [] });
vm.runInContext(cut('const FIN_MONTHS = ', '//  CFO PLANNER (client half)').replace(/\/\/ ═+\s*$/, '')
  + cut('function finMerchantFull(desc){', 'function finMerchantKey(desc){')
  + '\nfunction finLedger(){ return rows; } function finTxnCat(t){ return t.category || ""; }'
  + '\nfunction finBankData(){ return { connected: true, bal: 1000 }; } function finWatchCfg(){ return { cashFloor: 0 }; }'
  + '\nthis.P = finBankPayee; this.C = finCashCalendar;', ctx);
const k = (d) => ctx.P(d).key;
const ach = (n, x) => 'ORIG CO NAME:' + n + ' ORIG ID:12345 DESC DATE:300101 CO ENTRY DESCR:' + (x || 'WEB PMTS') + ' SEC:WEB TRACE#:999 IND ID:AB12 IND NAME:SHOP';
ok(k(ach('OAK LANE HOMES')) !== k(ach('CITY WATER')), 'two bank transfers to different payees are two payees');
ok(k(ach('OAK LANE HOMES')) === k('ORIG CO NAME:OAK LANE HOMES CO ENTRY DESCR:WEB PMTS SEC:WEB IND ID:ZZ9'), 'the bank’s two ways of writing one payee agree');
ok(k('Zelle payment to Sam Vale AB12CD34EF56') === k('ZELLE PAYMENT TO SAM VALE 123456789') && k('Zelle payment to Sam Vale A1') !== k('Zelle payment to Ana Reed A1'), 'Zelle goes by the person, not the reference');
ok(k('ORIG CO NAME:PAYPAL ORIG ID:PP CO ENTRY DESCR:PURCHASE SEC:WEB IND ID:RIBBONCO IND NAME:SHOP') !== k('ORIG CO NAME:PAYPAL ORIG ID:PP CO ENTRY DESCR:PURCHASE SEC:WEB IND ID:THREADCO IND NAME:SHOP'), 'PayPal names the shop behind it');
ok(k('POS DEBIT INKWELL* 1234 +18005550100 NY') === k('INKWELL* 9876 INKWELL.COM NY 01/02'), 'pending and posted card lines agree');
const t = (n, amount, desc) => ({ date: day(n), amount, desc, status: 'posted', category: '' });
const out = (rows) => { ctx.rows = rows; return ctx.C(90).events.filter((e) => e.kind === 'recurring'); };
let e = out([t(-60, -3000, ach('OAK LANE HOMES')), t(-30, -3000, ach('OAK LANE HOMES')), t(-50, -60, ach('CITY WATER')), t(-20, -60, ach('CITY WATER'))]);
ok(e.filter((x) => x.amount === 3000).length >= 3 && e.some((x) => x.amount === 60), 'a large regular bill keeps its own amount');
ok(!out([t(-10, -500, 'Zelle payment to Sam Vale A1'), t(-8, -300, 'Zelle payment to Sam Vale A2')]).length, 'two payments in one week are not a monthly bill');
e = out([t(-90, -100, 'Zelle payment to Ana Reed A1'), t(-30, -100, 'Zelle payment to Ana Reed A2')]);
ok(e.length === 2 && e[0].date === day(30), 'someone paid every other month is expected at that pace');
if (bad) { console.error(bad + ' failed'); process.exit(1); }
