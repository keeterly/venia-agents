import { VENIA_ORIGINS } from './_shared/origins.js';
import { signedInFounder } from './_shared/signed-in.js';
// Server-side, READ-ONLY proxy to the Shopify Admin API.
// deploy: rebuild to capture SHOPIFY_STORE_DOMAIN / SHOPIFY_ADMIN_TOKEN env vars (2026-07-15).
//
// Why this exists: the Shopify Admin token (shpat_…) is a powerful credential
// — it can read and write orders, products, and customers. It must never live
// in the browser (localStorage is readable by any script on the page and, in
// this app, syncs to the shared workspace). So the token lives only in a
// Netlify environment variable and the browser asks THIS function for data
// instead of calling Shopify directly. (Browsers can't call the Admin API
// directly anyway — it sends no CORS headers — which is why the old in-page
// path never returned live data.)
//
// Set in Netlify → Site configuration → Environment variables:
//   SHOPIFY_STORE_DOMAIN   e.g. veniacollection.myshopify.com
//   SHOPIFY_ADMIN_TOKEN    the Admin API access token (shpat_…)
//   SHOPIFY_API_VERSION    optional, defaults to 2024-10
//
// This proxy issues GET requests to a fixed allowlist of read endpoints. It
// accepts no arbitrary path, method, or body from the client.
//
// Build 717 adds ONE narrow write, 'stockReceive': it ADDS received units to a
// variant's "available" stock at one active location, as Shopify's own
// "received" adjustment. It can only add (never subtract, set, delete or touch
// prices, products, orders or customers), only to tracked variants, only at a
// location that exists and is active, and only within fixed caps. The person
// confirms each receipt in the app before the call is made; the token is never
// seen by the browser. Needs the token's write_inventory scope — without it
// Shopify refuses and the app says so.
// Live addresses plus this site's own preview deploys — see _shared/origins.js.
const ALLOWED_ORIGINS = VENIA_ORIGINS;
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
function originAllowed(req) {
  const o = req.headers.get('origin');
  if (o) return ALLOWED_ORIGINS.has(o);          // Origin present → must be ours
  // No Origin: allow only a browser same-origin/site POST (Sec-Fetch-Site is set
  // by the browser, absent on curl/script). Closes the trivial no-Origin bypass
  // that would otherwise hand this store's customer/order data to any caller.
  const site = (req.headers.get('sec-fetch-site') || '').toLowerCase();
  return site === 'same-origin' || site === 'same-site';
}

export default async (req) => {
  const cors = corsHeaders(req);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method Not Allowed — expected POST' }, 405, cors);
  if (!originAllowed(req)) return json({ error: 'Forbidden' }, 403, cors);
  // Enforce the VENIA access code when a gate hash is configured (Origin is
  // forgeable) — this proxy can read the store's orders and customers.
  const gateHash = (process.env.VENIA_GATE_HASH || process.env.STRIPE_GATE_HASH || '').toLowerCase();
  if (gateHash) {
    const sent = req.headers.get('x-venia-code') || '';
    if (!(sent && (await sha256Hex(sent)) === gateHash) && !(await signedInFounder(req))) return json({ error: 'Not authorized — VENIA access code required.' }, 401, cors);
  }

  const domain = process.env.SHOPIFY_STORE_DOMAIN;
  const token  = process.env.SHOPIFY_ADMIN_TOKEN;
  // Keep this on a currently-supported Admin API version. Shopify removes very
  // old versions on a rolling schedule, so a stale default (e.g. 2024-10) can
  // start failing with no code change on our side. Override with
  // SHOPIFY_API_VERSION if needed.
  const version = process.env.SHOPIFY_API_VERSION || '2026-01';

  let body;
  try { body = JSON.parse(await req.text() || '{}'); } catch (e) { return json({ error: 'Bad JSON' }, 400, cors); }
  const action = body.action;

  // ping lets the UI show a "Connected" state without ever revealing the token.
  // The build marker forces a fresh function bundle so env-var changes are
  // captured (esbuild strips comments, so a real output change is needed).
  if (action === 'ping') return json({ configured: !!(domain && token), version, build: '2026-07-16a' }, 200, cors);

  if (!domain || !token) {
    return json({ error: 'Shopify not configured — set SHOPIFY_STORE_DOMAIN and SHOPIFY_ADMIN_TOKEN in Netlify environment variables.' }, 400, cors);
  }

  // ── Build 717: received units into Shopify stock ─────────────────────────
  // stockPreview (read) tells the app which locations exist and what each
  // variant holds there, so the person sees the numbers before they confirm.
  // stockReceive (the one write) adds the confirmed units. Every id the client
  // sends is re-read here: tracked-ness, the inventory item and the location
  // all come from Shopify, never from the page.
  if (action === 'stockPreview' || action === 'stockReceive') {
    const gql = async (query, variables) => {
      const r = await fetch(`https://${domain}/admin/api/${version}/graphql.json`, {
        method: 'POST',
        headers: { 'X-Shopify-Access-Token': token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, variables: variables || {} }),
      });
      const txt = await r.text();
      if (r.status === 401 || r.status === 403) { const e = new Error('Shopify rejected the credentials (' + r.status + ').'); e.status = 401; throw e; }
      if (!r.ok) { const e = new Error('Shopify ' + r.status + ' (API ' + version + ')'); e.status = 502; throw e; }
      let j; try { j = JSON.parse(txt); } catch (_) { const e = new Error('Shopify sent something that is not JSON'); e.status = 502; throw e; }
      if (j.errors && j.errors.length) {
        const m = j.errors.map(x => x && x.message || '').join('; ');
        const denied = j.errors.some(x => x && x.extensions && x.extensions.code === 'ACCESS_DENIED') || /access denied|write_inventory/i.test(m);
        const e = new Error(denied
          ? 'The Shopify token can read stock but not change it. Add the write_inventory scope to the Admin API token, then try again.'
          : 'Shopify: ' + m.slice(0, 200));
        e.status = denied ? 403 : 502; throw e;
      }
      return j.data || {};
    };
    const numId = v => { const m = String(v == null ? '' : v).match(/^(?:gid:\/\/shopify\/(?:ProductVariant|Location)\/)?(\d{1,20})$/); return m ? m[1] : null; };
    try {
      const locData = await gql('query { locations(first: 25, includeInactive: false) { nodes { id name isActive } } }');
      const locations = ((locData.locations || {}).nodes || []).filter(l => l && l.isActive)
        .map(l => ({ id: numId(l.id), name: String(l.name || '') })).filter(l => l.id);
      const rawIds = Array.isArray(body.variantIds) ? body.variantIds
        : (Array.isArray(body.lines) ? body.lines.map(l => l && l.variantId) : []);
      const ids = [...new Set(rawIds.map(numId).filter(Boolean))];
      if (!ids.length || ids.length > 100) return json({ error: 'Give between 1 and 100 variants.' }, 400, cors);
      const vData = await gql(`query($ids: [ID!]!) { nodes(ids: $ids) { ... on ProductVariant {
          id sku title product { title }
          inventoryItem { id tracked inventoryLevels(first: 25) { nodes { location { id } quantities(names: ["available"]) { name quantity } } } } } } }`,
        { ids: ids.map(i => 'gid://shopify/ProductVariant/' + i) });
      const variants = ((vData.nodes) || []).filter(n => n && n.id).map(n => {
        const lv = {};
        (((n.inventoryItem || {}).inventoryLevels || {}).nodes || []).forEach(l => {
          const lid = numId(l && l.location && l.location.id);
          const q = ((l && l.quantities) || []).find(x => x && x.name === 'available');
          if (lid) lv[lid] = q ? Number(q.quantity) || 0 : 0;
        });
        return { id: numId(n.id), sku: String(n.sku || ''), title: String(n.title || ''),
          product: String((n.product || {}).title || ''), tracked: !!(n.inventoryItem && n.inventoryItem.tracked),
          inventoryItemId: (n.inventoryItem || {}).id || null, available: lv };
      });
      if (action === 'stockPreview') {
        return json({ locations, variants: variants.map(v => ({ id: v.id, sku: v.sku, title: v.title, product: v.product, tracked: v.tracked, available: v.available })) }, 200, cors);
      }
      // stockReceive: validate everything before a single unit moves.
      const locId = numId(body.locationId);
      const loc = locations.find(l => l.id === locId);
      if (!loc) return json({ error: 'Pick an active Shopify location.' }, 400, cors);
      const lines = Array.isArray(body.lines) ? body.lines : [];
      if (!lines.length || lines.length > 100) return json({ error: 'Give between 1 and 100 lines.' }, 400, cors);
      const byId = {}; variants.forEach(v => { byId[v.id] = v; });
      const changes = []; let total = 0;
      for (const l of lines) {
        const vid = numId(l && l.variantId);
        const q = Number(l && l.qty);
        if (!vid || !byId[vid]) return json({ error: 'A variant was not found in Shopify.' }, 400, cors);
        if (!Number.isInteger(q) || q < 1 || q > 10000) return json({ error: 'Each line adds 1 to 10,000 units.' }, 400, cors);
        if (!byId[vid].tracked || !byId[vid].inventoryItemId) return json({ error: (byId[vid].product + ' ' + byId[vid].title).trim() + " doesn't track stock in Shopify, so units can't be added to it." }, 400, cors);
        total += q;
        changes.push({ inventoryItemId: byId[vid].inventoryItemId, locationId: 'gid://shopify/Location/' + loc.id, delta: q });
      }
      if (total > 20000) return json({ error: 'One receipt adds at most 20,000 units.' }, 400, cors);
      const ref = /^[A-Za-z0-9_-]{1,40}$/.test(String(body.ref || '')) ? String(body.ref) : 'receipt';
      const out = await gql(`mutation($input: InventoryAdjustQuantitiesInput!) { inventoryAdjustQuantities(input: $input) {
          inventoryAdjustmentGroup { createdAt changes { name delta quantityAfterChange item { id } } }
          userErrors { field message } } }`,
        { input: { reason: 'received', name: 'available', referenceDocumentUri: 'logistics://venia-os/receipt/' + ref, changes } });
      const res = out.inventoryAdjustQuantities || {};
      if (res.userErrors && res.userErrors.length) return json({ error: 'Shopify: ' + res.userErrors.map(e => e.message).join('; ').slice(0, 300) }, 400, cors);
      const grp = res.inventoryAdjustmentGroup || {};
      return json({ ok: true, at: grp.createdAt || new Date().toISOString(), location: loc, total,
        changes: (grp.changes || []).map(c => ({ delta: c.delta, after: c.quantityAfterChange, item: c.item && c.item.id })) }, 200, cors);
    } catch (e) {
      return json({ error: String((e && e.message) || e).slice(0, 300) }, e && e.status || 502, cors);
    }
  }

  // Aggregated order history: loops Shopify's pagination server-side so the
  // client gets ONE slim payload covering a whole date range (year-to-date,
  // trailing 12 months…) instead of a single 250-order page. Read-only, slim
  // fields, capped at 10 pages / 2,500 orders.
  if (action === 'ordersAll') {
    const min = /^\d{4}-\d{2}-\d{2}/.test(String(body.created_at_min || '')) ? String(body.created_at_min) : null;
    const fields = 'name,email,created_at,total_price,cancelled_at,test,financial_status,fulfillment_status,customer,line_items';
    // Continuation: a prior call that filled its 10-page window returns `next`
    // (Shopify's page_info cursor); pass it back to resume where it stopped —
    // full history in resumable chunks, no function-timeout risk.
    const cont = /^[A-Za-z0-9_=-]+$/.test(String(body.page_info || '')) ? String(body.page_info) : null;
    let url = cont
      ? `https://${domain}/admin/api/${version}/orders.json?limit=250&fields=${fields}&page_info=${encodeURIComponent(cont)}`
      : `https://${domain}/admin/api/${version}/orders.json?status=any&limit=250&fields=${fields}`
        + (min ? `&created_at_min=${encodeURIComponent(min)}` : '');
    const all = [];
    let next = null;
    try {
      for (let page = 0; page < 10 && url; page++) {
        const r = await fetch(url, { method: 'GET', headers: { 'X-Shopify-Access-Token': token, 'Content-Type': 'application/json' } });
        if (!r.ok) {
          if (r.status === 401 || r.status === 403) return json({ error: `Shopify rejected the credentials (${r.status}).` }, 401, cors);
          return json({ error: `Shopify ${r.status} ${r.statusText} (API ${version})` }, 502, cors);
        }
        const j = await r.json();
        (j.orders || []).forEach((o) => all.push({
          name: o.name, email: o.email,
          created_at: o.created_at, total_price: o.total_price,
          cancelled_at: o.cancelled_at, test: o.test,
          financial_status: o.financial_status, fulfillment_status: o.fulfillment_status,
          customer: o.customer ? { first_name: o.customer.first_name, last_name: o.customer.last_name } : null,
          line_items: (o.line_items || []).map((li) => ({ title: li.title, quantity: li.quantity, price: li.price })),
        }));
        const link = r.headers.get('link') || '';
        const m = link.match(/<([^>]+)>;\s*rel="next"/);
        url = m ? m[1] : null;
        if (url) { try { next = new URL(url).searchParams.get('page_info'); } catch (_) { next = null; } }
        else next = null;
      }
      return json({ orders: all, truncated: !!url, next: url ? next : null }, 200, cors);
    } catch (e) {
      return json({ error: String(e && e.message || e) }, 502, cors);
    }
  }

  // Map each allowed action to a fixed GET endpoint. The client cannot ask for
  // anything outside this table — no raw paths, no writes.
  let endpoint;
  if (action === 'shop') {
    endpoint = '/shop.json';
  } else if (action === 'orders') {
    const limit = clampInt(body.limit, 1, 250, 20);
    const status = ['any', 'open', 'closed', 'cancelled'].includes(body.status) ? body.status : 'any';
    endpoint = `/orders.json?status=${status}&limit=${limit}`;
  } else if (action === 'products') {
    const limit = clampInt(body.limit, 1, 250, 50);
    endpoint = `/products.json?limit=${limit}`;
  } else if (action === 'inventory') {
    // Stock for the styles that are actually LISTED. Shopify's product status
    // is the only honest definition of "we are selling this" — a draft or
    // archived product still has variants and quantities, and counting them
    // would inflate stock with garments no customer can buy.
    //
    // Paged, because a season is more than 250 variants and a silent first
    // page would read as "that is all the stock we have".
    const wanted = ['active','draft','archived'].includes(body.status) ? body.status : 'active';
    const cap = clampInt(body.pages, 1, 10, 6);
    let url = `https://${domain}/admin/api/${version}/products.json?status=${wanted}&limit=250`
      // product_type, tags, options, images and body_html were already being
      // ASKED FOR (or nearly) and then thrown away. They are what a style built
      // from a store product can be filled in with — category, colourways,
      // sizes, a photo, the copy — so they come back now instead of leaving the
      // PLM to invent them.
      + '&fields=id,title,handle,status,variants,tags,product_type,options,image,body_html';
    const out = [];
    let pages = 0, truncated = false;
    try {
      while (url && pages < cap) {
        const r = await fetch(url, { method:'GET',
          headers: { 'X-Shopify-Access-Token': token, 'Content-Type':'application/json' } });
        const txt = await r.text();
        if (!r.ok) return json({ error: 'Shopify returned ' + r.status + ' — ' + txt.slice(0,200) }, 400, cors);
        let d = {}; try { d = JSON.parse(txt); } catch(e){ return json({ error:'Shopify sent something that is not JSON' }, 502, cors); }
        (d.products || []).forEach(p => out.push({
          id: p.id, title: p.title, handle: p.handle, status: p.status,
          type: p.product_type || '',
          tags: typeof p.tags === 'string' ? p.tags : (Array.isArray(p.tags) ? p.tags.join(', ') : ''),
          image: (p.image && p.image.src) || '',
          // The option NAMES and values are how a store says "this comes in
          // Black and Ivory, XS to L" — without them a style built from here
          // would have to guess its own colourways.
          options: (p.options || []).map(o => ({ name: o.name || '', values: o.values || [] })),
          // Marketing copy, capped. It is the line sheet's description when
          // there is nothing better, and a whole product page pasted into the
          // PLM helps nobody.
          body: String(p.body_html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 600),
          variants: (p.variants || []).map(v => ({
            id: v.id, sku: v.sku || '', title: v.title || '',
            qty: Number(v.inventory_quantity) || 0,
            tracked: v.inventory_management != null,
            price: v.price || '',
          })),
        }));
        pages++;
        // Cursor pagination lives in the Link header, not the body.
        const link = r.headers.get('link') || r.headers.get('Link') || '';
        const m = link.match(/<([^>]+)>;\s*rel="next"/);
        url = m ? m[1] : '';
        if (url && pages >= cap) truncated = true;
      }
    } catch (e) {
      return json({ error: String((e && e.message) || e).slice(0, 200) }, 500, cors);
    }
    // truncated is reported, never hidden: a partial count presented as a total
    // is worse than no count.
    return json({ products: out, pages, truncated, status: wanted, at: new Date().toISOString() }, 200, cors);
  } else if (action === 'customers') {
    const limit = clampInt(body.limit, 1, 250, 50);
    endpoint = `/customers.json?limit=${limit}`;
  } else {
    return json({ error: 'Unknown action' }, 400, cors);
  }

  try {
    const r = await fetch(`https://${domain}/admin/api/${version}${endpoint}`, {
      method: 'GET',
      headers: { 'X-Shopify-Access-Token': token, 'Content-Type': 'application/json' },
    });
    const text = await r.text();
    if (!r.ok) {
      // Surface a clean, actionable message; never echo the token or headers.
      let detail = '';
      try { const j = JSON.parse(text); detail = typeof j.errors === 'string' ? j.errors : (j.errors ? JSON.stringify(j.errors) : ''); } catch (_) {}
      let msg;
      if (r.status === 401 || r.status === 403) {
        msg = `Shopify rejected the credentials (${r.status}). Update SHOPIFY_ADMIN_TOKEN in Netlify with a current Admin API access token.`;
      } else if (r.status === 404) {
        msg = `Shopify returned 404. Check SHOPIFY_STORE_DOMAIN (should be your-store.myshopify.com) and that API version ${version} is valid.`;
      } else {
        msg = `Shopify ${r.status} ${r.statusText}${detail ? ' — ' + detail : ''} (API ${version})`;
      }
      return json({ error: msg }, (r.status === 401 || r.status === 403) ? 401 : 502, cors);
    }
    return new Response(text, { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } });
  } catch (e) {
    return json({ error: String(e && e.message || e) }, 502, cors);
  }
};

function clampInt(v, min, max, dflt) {
  const n = parseInt(v, 10);
  if (!Number.isFinite(n)) return dflt;
  return Math.max(min, Math.min(max, n));
}
const json = (o, status, cors) =>
  new Response(JSON.stringify(o), { status, headers: { ...(cors || {}), 'Content-Type': 'application/json' } });

// Serve at a clean path that can't be shadowed by the site's "/" rewrite,
// matching the pattern used by the Anthropic relay.
export const config = { path: ['/api/shopify', '/.netlify/functions/shopify'] };

async function sha256Hex(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
