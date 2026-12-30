// ── bank links: one account, one line ──
// ONE BANK ACCOUNT, HOWEVER MANY TIMES IT WAS LINKED (Build 1098).
//
// Reconnecting the bank gives every account a new id at Stripe, and the old
// link stays on the list, often still "active". Money read the two as two
// accounts: cash counted the same checking account twice, and the weeks both
// links cover came in twice as bank lines.
//
// Nothing is deleted and nothing on a record changes. These functions only
// decide what is COUNTED:
//   · links to the same account (same bank, same last four digits, same kind)
//     are one account, read from the link with the newest balance;
//   · a line that both links carry is one line. Lines are paired one for one,
//     so two real payments of the same amount on the same day stay two, and a
//     line only the old link has (all the history before the reconnect) stays;
//   · of a pair, the copy that was categorized or linked to something is the
//     one shown, so that work stays on screen.
// The same text lives in netlify/functions/_shared/bank-links.js for the
// Claude connector; scripts/check-bank-links.js keeps the two alike.
function bankLinkKey(a){
  if (!a) return '';
  const last4 = String(a.last4 || '').trim(), bank = String(a.institution || '').trim().toLowerCase();
  return last4 && bank ? bank + '|' + last4 + '|' + (a.category || 'other') : '';
}
// Which link speaks for each account. fb = finBank; fb.links remembers links
// that have since left Stripe's list, so their lines still pair.
//   canon   { any link id: the id that is counted }
//   older   { id: 1 } for links that were replaced
//   family  { counted id: [every id of that account, counted one first] }
//   current [accounts to count]
function bankLinkGroups(fb){
  const listed = ((fb && fb.accounts) || []).filter(function(a){ return a && a.id; });
  const have = {}, all = [];
  listed.forEach(function(a, i){ have[a.id] = 1; all.push({ a: a, i: i, gone: a.status === 'disconnected' }); });
  const past = (fb && fb.links) || {};
  Object.keys(past).forEach(function(id){
    if (!have[id] && past[id]) all.push({ a: Object.assign({}, past[id], { id: id }), i: all.length, gone: true });
  });
  const by = {};
  all.forEach(function(x){ const k = bankLinkKey(x.a) || 'id|' + x.a.id; (by[k] = by[k] || []).push(x); });
  const out = { canon: {}, older: {}, family: {}, current: [] };
  const rank = function(x){
    const b = x.a.balance || {};
    const bal = b.current != null || b.available != null || b.used != null;
    return [x.gone ? 0 : 1, bal ? 1 : 0, String(b.as_of || ''), x.a.status === 'active' ? 1 : 0, Number(x.a.created) || 0, -x.i];
  };
  Object.keys(by).forEach(function(k){
    let g = by[k];
    // Two accounts linked in one sitting are two accounts, even if the bank
    // gave them the same last four digits.
    const born = g.map(function(x){ return Number(x.a.created) || 0; }).filter(Boolean).sort(function(p, q){ return p - q; });
    const sitting = born.some(function(t, i){ return i > 0 && t - born[i - 1] <= 120; });
    const sets = sitting ? g.map(function(x){ return [x]; }) : [g];
    sets.forEach(function(s){
      s = s.map(function(x){ return { x: x, r: rank(x) }; }).sort(function(p, q){
        for (let i = 0; i < p.r.length; i++) if (p.r[i] !== q.r[i]) return p.r[i] > q.r[i] ? -1 : 1;
        return 0;
      }).map(function(p){ return p.x; });
      const top = s[0].a.id;
      out.family[top] = s.map(function(x){ return x.a.id; });
      s.forEach(function(x, i){ out.canon[x.a.id] = top; if (i) out.older[x.a.id] = 1; });
    });
  });
  out.current = listed.filter(function(a){ return a.status !== 'disconnected' && !out.older[a.id]; });
  return out;
}
// Could these two descriptions be one payment? Banks reword a line between
// "pending" and "posted" and between links, so one shared name is enough,
// unless each carries its own payment reference and the two differ.
const BANK_WORDS_NOT_NAMES = /^(PAYMENT|DEBIT|CREDIT|CARD|FROM|WITH|ORIG|NAME|ENTRY|DESCR|DESC|DATE|TRACE|PURCHASE|ONLINE|TRANSFER|ZELLE|PAYPAL|VENIA|ENDING|CHECK|INST|XFER|LOS|ANGELES|REAL|TIME|RECD|ABA|BNK|CONTR|TRANSACTION|SEC|CCD|PPD|WEB|TEL|IND|TRN|EED|POS|FEE|THE|INC|LLC|LTD|COM)$/;
function bankSameDesc(a, b){
  const fold = function(s){ return String(s || '').toUpperCase().replace(/[^A-Z0-9]+/g, ''); };
  if (fold(a) === fold(b)) return true;
  const toks = function(s){ return String(s || '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean); };
  const refs = function(l){ return l.filter(function(w){ return (w.length >= 10 && /[A-Z]/.test(w) && /\d/.test(w)) || /^\d{9,}$/.test(w); }); };
  const x = toks(a), y = toks(b), rx = refs(x), ry = refs(y);
  if (rx.some(function(w){ return ry.indexOf(w) >= 0; })) return true;
  if (/ZELLE/i.test(a) && /ZELLE/i.test(b) && rx.length && ry.length) return false;
  const names = function(l){ return l.filter(function(w){ return w.length >= 3 && /^[A-Z]+$/.test(w) && !BANK_WORDS_NOT_NAMES.test(w); }); };
  const ny = names(y);
  return names(x).some(function(w){ return ny.indexOf(w) >= 0; });
}
const BANK_PAIR_DAYS = 4;   // a weekend charge posts up to this much later on one link
// The lines to count. rows: every line but the second copies. hidden: { id of
// a copy: the id of the line shown for it }. worth(t): how much of somebody's
// work a line carries; the copy with more is the one shown.
function bankLedgerRows(fb, txns, worth){
  txns = txns || [];
  const g = bankLinkGroups(fb), byAcct = {};
  txns.forEach(function(t){
    if (!t || !t.acct || !g.canon[t.acct] || g.family[g.canon[t.acct]].length < 2) return;
    if (t.status === 'void') return;            // never counted, so never a copy
    (byAcct[t.acct] = byAcct[t.acct] || []).push(t);
  });
  const cents = function(t){ return Math.round((t.amount || 0) * 100); };
  const dayNo = function(t){ return Math.round(Date.parse(String(t.date || '').slice(0, 10) + 'T00:00:00Z') / 864e5); };
  const hidden = {};
  Object.keys(g.family).forEach(function(top){
    const ids = g.family[top].filter(function(id){ return byAcct[id]; });
    if (ids.length < 2) return;
    const lines = [], byAmt = {};
    const open = function(t){ const c = { rows: [t], day: dayNo(t), took: {} }; lines.push(c); (byAmt[cents(t)] = byAmt[cents(t)] || []).push(c); };
    byAcct[ids[0]].forEach(open);
    ids.slice(1).forEach(function(id){
      let left = byAcct[id];
      // Surest first: the same day and words, then the same day, then a few
      // days apart. Each line on one link takes at most one on another.
      [function(c, t, d){ return d === 0 && String(c.rows[0].desc) === String(t.desc); },
       function(c, t, d){ return d === 0 && bankSameDesc(c.rows[0].desc, t.desc); },
       function(c, t, d){ return d <= 1 && bankSameDesc(c.rows[0].desc, t.desc); },
       function(c, t, d){ return d <= BANK_PAIR_DAYS && bankSameDesc(c.rows[0].desc, t.desc); }].forEach(function(fits){
        left = left.filter(function(t){
          const n = dayNo(t);
          const c = (byAmt[cents(t)] || []).filter(function(c){ return !c.took[id] && fits(c, t, Math.abs(c.day - n)); })
            .sort(function(p, q){ return Math.abs(p.day - n) - Math.abs(q.day - n); })[0];
          if (!c) return true;
          c.took[id] = 1; c.rows.push(t);
          return false;
        });
      });
      left.forEach(function(t){ open(t); lines[lines.length - 1].took[id] = 1; });
    });
    lines.forEach(function(c){
      if (c.rows.length < 2) return;
      let show = c.rows[0], best = worth ? worth(show) : 0;
      c.rows.slice(1).forEach(function(t){ const w = worth ? worth(t) : 0; if (w > best) { show = t; best = w; } });
      c.rows.forEach(function(t){ if (t !== show) hidden[t.id] = show.id; });
    });
  });
  const any = Object.keys(hidden).length > 0;
  return { rows: any ? txns.filter(function(t){ return !(t && hidden[t.id]); }) : txns, hidden: hidden, groups: g };
}
// ── end bank links ──
export { bankLinkKey, bankLinkGroups, bankSameDesc, bankLedgerRows };
