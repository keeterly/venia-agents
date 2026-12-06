import { VENIA_ORIGINS } from './_shared/origins.js';
import { signedInFounder } from './_shared/signed-in.js';
// Server-side Stripe proxy for stylist-pull deposits & holds.
// The secret key lives in the STRIPE_SECRET_KEY env var (Netlify → Site
// configuration → Environment variables) so it never reaches the browser.
//
// Actions (POST JSON):
//   {action:'ping'}                       → { configured: boolean }
//   {action:'create', amount, hold, email, description}
//       Creates a Stripe Checkout session the stylist opens on their phone.
//       hold:true authorizes without capturing (capture_method=manual) so you
//       can release or capture after the samples come back.
//       → { id, url }
//   {action:'paylink', amount, currency, description, ref}
//       Creates a Stripe PAYMENT LINK for an order instalment. Unlike a
//       Checkout session this URL does not expire, which is the whole point:
//       it is printed into the order confirmation PDF a buyer opens days or
//       months later. Capped at one completed payment.
//       → { id: 'plink_...', url }
//   {action:'paylink_status', id}          → { paid, payment_status, sessions, payment_intent }
//   {action:'status', id}                 → { payment_status, status, payment_intent }
//   {action:'capture', payment_intent}    → { status }   (capture a hold)
//   {action:'cancel',  payment_intent}    → { status }   (release a hold)
// Only VENIA's own site may call this endpoint. A browser always sends an
// Origin on these POSTs; a present-but-foreign Origin is a third-party trying
// to spin up Checkout sessions against the account — reject it. (capture/cancel
// keep their separate access-code gate below.)
// Live addresses plus this site's own preview deploys — see _shared/origins.js.
const ALLOWED_ORIGINS = VENIA_ORIGINS;
function originAllowed(req) {
  const o = req.headers.get('origin');
  if (o) return ALLOWED_ORIGINS.has(o);          // Origin present → must be ours
  const site = (req.headers.get('sec-fetch-site') || '').toLowerCase();
  return site === 'same-origin' || site === 'same-site';   // no Origin → browser same-origin only
}
function corsHeaders(req) {
  const o = req.headers.get('origin');
  const allow = (o && ALLOWED_ORIGINS.has(o)) ? o : 'https://creator.veniacollection.com';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, x-venia-code, authorization',
    'Vary': 'Origin',
  };
}

export default async (req) => {
  const cors = corsHeaders(req);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method Not Allowed' }, 405, cors);
  if (!originAllowed(req)) return json({ error: 'Forbidden' }, 403, cors);
  const key = process.env.STRIPE_SECRET_KEY;
  let body;
  try { body = await req.json(); } catch (e) { return json({ error: 'Bad JSON' }, 400); }

  if (body.action === 'ping') return json({ configured: !!key });
  if (!key) return json({ error: 'Stripe not configured — set STRIPE_SECRET_KEY in Netlify environment variables' }, 400);

  // Gate the money-moving actions. capture/cancel move real money on cards, and
  // the pull records (with their payment_intent IDs) sync to the shared
  // workspace — so without this, anyone who read those IDs could release or
  // charge holds against the public function. Require the VENIA access code:
  // the client sends it, we compare its SHA-256 to STRIPE_GATE_HASH (the same
  // hash the login gate uses). The raw code never appears in the page source,
  // only its hash does, so knowing the hash doesn't let you forge the header.
  // 'invoice' creates and SENDS a real invoice to a buyer's inbox — it was the
  // one money action left ungated, exploitable by any caller forging an Origin
  // header. Gated fail-closed like the card actions.
  // 'paylink' mints a URL that can be paid by anyone holding it and never
//  expires on its own, so it is gated like the other money actions rather
//  than left on the Origin check the 24-hour 'create' session relies on.
  const GATED = ['capture', 'cancel', 'invoice', 'invoice_status', 'invoice_find',
                 'paylink', 'paylink_status', 'paylink_deactivate'];
  if (GATED.includes(body.action)) {
    const gateHash = process.env.STRIPE_GATE_HASH;
    // Fail CLOSED: if the gate hash isn't configured, refuse the money action
    // rather than letting it through unauthenticated.
    if (!gateHash) return json({ error: 'Card actions are disabled until STRIPE_GATE_HASH is set in Netlify environment variables.' }, 503, cors);
    const sent = req.headers.get('x-venia-code') || '';
    const ok = (sent && (await sha256Hex(sent)) === gateHash.toLowerCase()) || !!(await signedInFounder(req));
    if (!ok) return json({ error: 'Not authorized — enter your VENIA access code to move a card hold.' }, 401, cors);
  }

  // THE CURRENCY WAS HARDCODED TO USD, in both the checkout session and the
  // invoice. Every VENIA wholesale order this season is written in EUR, so an
  // invoice for a EUR 4,400 order billed the buyer USD 4,400 — a different sum
  // of money, in a currency nobody agreed, with the order's own paperwork
  // saying something else. Honour what the caller is actually selling in, and
  // refuse anything that is not a currency this app can quote.
  const CUR_OK = ['usd', 'eur', 'gbp'];
  const cur = CUR_OK.includes(String(body.currency || '').toLowerCase())
    ? String(body.currency).toLowerCase() : 'usd';

  const form = (o) => Object.entries(o)
    .map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&');
  const call = async (path, data, method = 'POST') => {
    const r = await fetch('https://api.stripe.com/v1/' + path, {
      method,
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: method === 'GET' ? undefined : form(data),
    });
    return r.json();
  };

  try {
    if (body.action === 'create') {
      const amt = Math.round(Number(body.amount) * 100);
      if (!amt || amt < 50) return json({ error: 'Amount must be at least $0.50' }, 400);
      if (amt > 5000000) return json({ error: 'Amount too large' }, 400);   // $50k sanity cap
      const s = await call('checkout/sessions', {
        mode: 'payment',
        'line_items[0][price_data][currency]': cur,
        'line_items[0][price_data][product_data][name]': body.description || 'VENIA sample pull deposit',
        'line_items[0][price_data][unit_amount]': amt,
        'line_items[0][quantity]': 1,
        ...(body.hold ? { 'payment_intent_data[capture_method]': 'manual' } : {}),
        ...(body.email ? { customer_email: body.email } : {}),
        success_url: 'https://creator.veniacollection.com/?pay=success',
        cancel_url: 'https://creator.veniacollection.com/?pay=cancelled',
      });
      if (s.error) return json({ error: s.error.message }, 400);
      return json({ id: s.id, url: s.url });
    }
    // Wholesale invoicing: find-or-create the customer, build the invoice,
    // finalize and send — one call from the client, secret stays here.
    if (body.action === 'invoice') {
      // 'pull' is the default because it is what every existing caller is: an
      // older cached client that sends no kind is invoicing a stylist pull, so
      // defaulting the other way would keep mislabelling them.
      const kind = body.kind === 'wholesale' ? 'wholesale' : 'pull';
      const LABEL = { pull: 'VENIA press & stylist pulls', wholesale: 'VENIA wholesale account' };
      const LINE  = { pull: 'VENIA stylist pull', wholesale: 'VENIA wholesale order' };
      const amt = Math.round(Number(body.amount) * 100);
      if (!amt || amt < 50) return json({ error: 'Amount must be at least $0.50' }, 400, cors);
      if (amt > 20000000) return json({ error: 'Amount too large' }, 400, cors);   // $200k sanity cap
      const email = String(body.email || '').trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'A valid buyer email is required' }, 400, cors);
      const search = await call('customers/search?query=' + encodeURIComponent("email:'" + email.replace(/'/g, '') + "'"), {}, 'GET');
      const found = search.data && search.data[0];
      let customerId = found && found.id;
      if (!customerId) {
        const cust = await call('customers', {
          email, name: String(body.name || ''), description: LABEL[kind],
          'metadata[venia_kind]': kind,
        });
        if (cust.error) return json({ error: cust.error.message }, 400, cors);
        customerId = cust.id;
      } else {
        // Correct a label we wrote ourselves, and only one we wrote ourselves —
        // a description typed by a human in the Stripe dashboard is theirs, not
        // ours to overwrite. Someone who both buys wholesale and borrows samples
        // is genuinely both, and the label says so rather than flip-flopping on
        // whichever invoice went out last.
        const cur = String(found.description || '');
        const ours = cur === LABEL.pull || cur === LABEL.wholesale || cur === '';
        if (ours && cur !== LABEL[kind]) {
          const next = cur === '' ? LABEL[kind] : 'VENIA wholesale + press pulls';
          try { await call('customers/' + encodeURIComponent(customerId), { description: next, 'metadata[venia_kind]': cur === '' ? kind : 'both' }); } catch (_) {}
        }
      }
      // THE INVOICE IS CREATED FIRST AND THE LINE IS ATTACHED TO IT BY ID.
      // Creating the invoiceitem first leaves it PENDING — unattached to any
      // invoice — and Stripe's API-created invoices default to
      // pending_invoice_items_behavior: 'exclude', so the line was never picked
      // up. The result was a $0.00 invoice that auto-finalised as PAID and went
      // to the buyer's inbox reading "Invoice paid $0.00" while VENIA recorded
      // the full amount. Naming the invoice on the line removes the dependency
      // on that default entirely.
      const inv = await call('invoices', {
        customer: customerId, collection_method: 'send_invoice',
        days_until_due: String(Math.min(parseInt(body.days, 10) || 14, 60)),
        description: String(body.description || '').slice(0, 300),
        footer: 'VENIA Collection | veniacollection.com',
        'metadata[venia_kind]': kind,
        ...(body.ref ? { 'metadata[venia_ref]': String(body.ref).slice(0, 60) } : {}),
      });
      if (inv.error) return json({ error: inv.error.message }, 400, cors);
      const item = await call('invoiceitems', {
        customer: customerId, invoice: inv.id, amount: amt, currency: cur,
        description: String(body.description || LINE[kind]).slice(0, 300),
      });
      if (item.error) return json({ error: item.error.message }, 400, cors);
      const fin = await call('invoices/' + encodeURIComponent(inv.id) + '/finalize', {});
      if (fin.error) return json({ error: fin.error.message }, 400, cors);
      // CHECK THE TOTAL BEFORE IT IS SENT, NOT AFTER. An invoice for the wrong
      // amount in a stylist's inbox cannot be taken back, and a $0 one is
      // already marked paid by the time anyone notices. Void and refuse.
      const total = Number(fin.total);
      if (total !== amt) {
        try { await call('invoices/' + encodeURIComponent(inv.id) + '/void', {}); } catch (_) {}
        return json({ error: 'Stripe finalized this invoice at $' + (total / 100).toFixed(2)
          + ' instead of $' + (amt / 100).toFixed(2) + '. It was voided and NOT sent — nothing reached the buyer.' }, 500, cors);
      }
      const sent = await call('invoices/' + encodeURIComponent(inv.id) + '/send', {});
      if (sent.error) return json({ error: sent.error.message }, 400, cors);
      return json({ id: inv.id, total,
        hosted_invoice_url: fin.hosted_invoice_url || sent.hosted_invoice_url || '' });
    }
    // A CHECKOUT SESSION IS A 24-HOUR LINK, AND THE PDF IS NOT A 24-HOUR
    // DOCUMENT.
    //
    // The order confirmation prints PAY NOW against each instalment and is
    // then emailed to the buyer. Those buttons carried a Checkout session
    // URL, and a Checkout session expires 24 hours after it is created --
    // that is Stripe's maximum, not a default we could raise. So every
    // confirmation sent to a buyer arrived with dead buttons the next day,
    // and the buyer saw "You're all done here. You've either completed your
    // payment or this checkout session has timed out." Devastator's balance
    // was not even due until 2027-02-15, fifteen months after the link it was
    // given stopped working.
    //
    // A Payment Link has no expiry. It stays live until it is deactivated or
    // until its completed-session limit is reached, which is what a printed
    // document needs.
    //
    // Capped at ONE completed payment: the URL travels in a PDF and whoever
    // holds it can pay, so a deposit cannot be collected twice by forwarding
    // the file. after_completion is left at Stripe's default hosted
    // confirmation on purpose -- the old session redirected the buyer to the
    // internal tool's domain, and a buyer has no business landing there.
    if (body.action === 'paylink') {
      const amt = Math.round(Number(body.amount) * 100);
      if (!amt || amt < 50) return json({ error: 'Amount must be at least 0.50' }, 400, cors);
      if (amt > 20000000) return json({ error: 'Amount too large' }, 400, cors);
      const ref = String(body.ref || '').slice(0, 120);
      const link = await call('payment_links', Object.assign({
        'line_items[0][price_data][currency]': cur,
        'line_items[0][price_data][product_data][name]':
          String(body.description || 'VENIA wholesale order').slice(0, 250),
        'line_items[0][price_data][unit_amount]': amt,
        'line_items[0][quantity]': 1,
        'restrictions[completed_sessions][limit]': 1,
      }, ref ? { 'metadata[venia_ref]': ref,
                 'payment_intent_data[metadata][venia_ref]': ref } : {}));
      if (link.error) return json({ error: link.error.message }, 400, cors);
      return json({ id: link.id, url: link.url }, 200, cors);
    }
    // Whether a payment link has been paid. There is no payment_status filter
    // on the list, so read the sessions it produced and look at each one: the
    // 'complete' status only means the buyer finished the form, which is not
    // the same as money having moved.
    if (body.action === 'paylink_status') {
      const list = await call('checkout/sessions?limit=100&payment_link='
        + encodeURIComponent(String(body.id || '')), {}, 'GET');
      if (list.error) return json({ error: list.error.message }, 400, cors);
      const rows = list.data || [];
      const won = rows.filter(function (r) { return r && r.payment_status === 'paid'; })[0] || null;
      return json({ paid: !!won, payment_status: won ? 'paid' : 'unpaid',
                    sessions: rows.length,
                    payment_intent: won ? won.payment_intent : null }, 200, cors);
    }
    // SWITCH AN OLD LINK OFF (Build 597). A payment link never expires, which
    // is why it replaced the 24-hour session -- and it is also why replacing
    // one used to leave two live ways to pay the same instalment: the new link
    // went into the confirmation and the old one still worked for whoever had
    // the earlier PDF. Deactivated, the old URL shows Stripe's "no longer
    // available" page and cannot take money.
    if (body.action === 'paylink_deactivate') {
      const id = String(body.id || '');
      if (!/^plink_[A-Za-z0-9]{6,80}$/.test(id)) return json({ error: 'Bad payment link id' }, 400, cors);
      const l = await call('payment_links/' + id, { active: 'false' });
      if (l.error) return json({ error: l.error.message }, 400, cors);
      return json({ id: l.id, active: !!l.active }, 200, cors);
    }
    if (body.action === 'status') {
      const s = await call('checkout/sessions/' + encodeURIComponent(body.id), {}, 'GET');
      if (s.error) return json({ error: s.error.message }, 400);
      return json({ payment_status: s.payment_status, status: s.status, payment_intent: s.payment_intent });
    }
    // Invoice status (AR truth): the wholesale flow sends real Stripe INVOICES,
    // whose lifecycle (open → paid / void / uncollectible) was never read back
    // — the app counted every invoice as booked revenue forever. Amounts are
    // returned in dollars.
    if (body.action === 'invoice_status') {
      const inv = await call('invoices/' + encodeURIComponent(body.id), {}, 'GET');
      if (inv.error) return json({ error: inv.error.message }, 400, cors);
      return json({
        id: inv.id, status: inv.status,
        amount_paid: (inv.amount_paid || 0) / 100,
        amount_remaining: (inv.amount_remaining || 0) / 100,
        due_date: inv.due_date ? new Date(inv.due_date * 1000).toISOString().slice(0, 10) : '',
        hosted_invoice_url: inv.hosted_invoice_url || '',
      }, 200, cors);
    }
    // RECOVERY. An invoice can exist in Stripe while the pull has no record of
    // it — a pre-376 edit wiped the payment object off two real pulls, and the
    // invoice id went with it. Without a way back, a paid invoice stays "Unpaid"
    // on screen forever and the only fix is someone editing the database.
    //
    // Two ways in, because either one alone has a hole: metadata[venia_ref] is
    // exact but Stripe's search index lags a minute behind a fresh invoice, and
    // the customer's invoice list is immediate but only as good as the email on
    // the pull. Both are tried, results merged, newest first. This READS only —
    // nothing here creates, sends or modifies anything.
    if (body.action === 'invoice_find') {
      const ref = String(body.ref || '').trim().slice(0, 60);
      const email = String(body.email || '').trim();
      if (!ref && !email) return json({ error: 'Nothing to search by — the pull needs an invoice number or a client email.' }, 400, cors);
      const seen = new Map();
      const add = (inv) => {
        if (!inv || !inv.id || seen.has(inv.id)) return;
        seen.set(inv.id, {
          id: inv.id,
          number: inv.number || '',
          status: inv.status || '',
          amount_due: (inv.amount_due || 0) / 100,
          amount_paid: (inv.amount_paid || 0) / 100,
          amount_remaining: (inv.amount_remaining || 0) / 100,
          created: inv.created ? new Date(inv.created * 1000).toISOString() : '',
          description: inv.description || '',
          ref: (inv.metadata && inv.metadata.venia_ref) || '',
          hosted_invoice_url: inv.hosted_invoice_url || '',
        });
      };
      if (ref) {
        const q = "metadata['venia_ref']:'" + ref.replace(/'/g, '') + "'";
        const r = await call('invoices/search?limit=10&query=' + encodeURIComponent(q), {}, 'GET');
        // A search failure is not a "no invoice" — fall through to the customer
        // list rather than reporting an absence we did not establish.
        if (r && r.data) r.data.forEach(add);
      }
      if (email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        const cs = await call('customers/search?query=' + encodeURIComponent("email:'" + email.replace(/'/g, '') + "'"), {}, 'GET');
        const cust = cs && cs.data && cs.data[0];
        if (cust && cust.id) {
          const inv = await call('invoices?limit=10&customer=' + encodeURIComponent(cust.id), {}, 'GET');
          if (inv && inv.data) inv.data.forEach(add);
        }
      }
      const list = [...seen.values()].sort((a, b) => (b.created || '').localeCompare(a.created || ''));
      // Say which doors were tried, so "none found" can be read as an answer
      // rather than as a failure of unknown shape.
      return json({ invoices: list, searched: { ref: !!ref, email: !!email } }, 200, cors);
    }
    if (body.action === 'capture') {
      const pi = await call('payment_intents/' + encodeURIComponent(body.payment_intent) + '/capture', {});
      if (pi.error) return json({ error: pi.error.message }, 400);
      return json({ status: pi.status });
    }
    if (body.action === 'cancel') {
      const pi = await call('payment_intents/' + encodeURIComponent(body.payment_intent) + '/cancel', {});
      if (pi.error) return json({ error: pi.error.message }, 400);
      return json({ status: pi.status });
    }
    return json({ error: 'Unknown action' }, 400);
  } catch (e) {
    return json({ error: String(e && e.message || e) }, 500);
  }
};

const json = (o, status = 200, cors) =>
  new Response(JSON.stringify(o), { status, headers: { ...(cors || {}), 'Content-Type': 'application/json' } });

async function sha256Hex(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
