const bucket = 'venia-clo-connect';
const maxBytes = 250 * 1024 * 1024;
const reply = (body, status = 200) => Response.json(body, {
  status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
});

Deno.serve(async function connect(req: Request) {
  if (req.method !== 'POST') return reply({ error: 'Use POST.' }, 405);
  const action = new URL(req.url).searchParams.get('action');
  // Build 1018: hello / connected / products / send are a computer approved in
  // coreOS's CLO module for 24 hours. status / prepare / publish are one garment.
  const computerActions = ['hello', 'connected', 'products', 'send'];
  if (!['status', 'prepare', 'publish', 'library', 'new-product', ...computerActions].includes(action)) return reply({ error: 'Unknown action.' }, 400);
  const match = /^([a-f0-9]{64})$/.exec(req.headers.get('x-clo-device') || '');
  if (!match) return reply({ error: 'Start a new connection in CLO.' }, 401);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(match[1]));
  const device = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  const origin = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!service || !/^https:\/\/[^/]+$/.test(origin)) {
    return reply({ error: 'CLO Connect is unavailable on this deployment.' }, 503);
  }
  // Build 1039: a connected computer's product library, for its whole 24 hours.
  if (action === 'library') return library(req, device, origin, service);
  // Build 1042: CLO asks coreOS for a new product, then checks whether it was made.
  if (action === 'new-product') return newProduct(req, device, origin, service);
  if (computerActions.includes(action)) {
    let sendDevice = null;
    if (action === 'send') {
      const sendMatch = /^([a-f0-9]{64})$/.exec(req.headers.get('x-clo-send') || '');
      if (!sendMatch || sendMatch[1] === match[1]) return reply({ error: 'Start over in CLO.' }, 400);
      const sendDigest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sendMatch[1]));
      sendDevice = Array.from(new Uint8Array(sendDigest), byte => byte.toString(16).padStart(2, '0')).join('');
    }
    const style = (req.headers.get('x-clo-style') || '').slice(0, 120);
    const computer = (req.headers.get('x-clo-computer') || '').slice(0, 120);
    try {
      const response = await fetch(origin + '/rest/v1/rpc/venia_clo_computer', {
        method: 'POST',
        headers: { apikey: service, Authorization: 'Bearer ' + service, 'Content-Type': 'application/json' },
        body: JSON.stringify({ device, action: action === 'connected' ? 'status' : action, computer,
          send_device: sendDevice, style: style || null }),
        signal: AbortSignal.timeout(8000),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message = typeof body?.message === 'string' && body.message.length < 160 && !/[<>]/.test(body.message)
          ? body.message : 'coreOS could not answer. Try again.';
        return reply({ error: message }, 400);
      }
      return reply(body);
    } catch {
      return reply({ error: 'coreOS could not answer. Try again.' }, 503);
    }
  }
  let bytes = null;
  if (action === 'prepare') {
    // Put the single numeric input in a header so this endpoint never buffers assets.
    const size = req.headers.get('x-clo-archive-bytes') || '';
    if (!/^\d{1,9}$/.test(size) || Number(size) < 1 || Number(size) > maxBytes) {
      return reply({ error: 'The archive must be between 1 byte and 250 MiB.' }, 400);
    }
    bytes = Number(size);
  }

  const sb = (path: string, body: unknown, headers: Record<string, string> = {}) => fetch(origin + path, {
    method: 'POST',
    headers: { apikey: service, Authorization: 'Bearer ' + service, 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  const rpc = async (operation: string) => {
    const response = await sb('/rest/v1/rpc/venia_clo_device', {
      device, action: operation, archive_bytes: bytes,
    });
    if (!response.ok) {
      if (response.status === 400 && operation === 'prepare') return { state: 'different_archive' };
      throw new Error('Database request failed');
    }
    return response.json();
  };

  try {
    const pairing = await rpc(action === 'prepare' ? 'prepare' : 'status');
    if (pairing.state !== 'approved') return reply(pairing);
    const summary = { state: pairing.state, id: pairing.id, workspace: pairing.workspace,
      workspaceName: pairing.workspaceName, style: pairing.style };
    if (action === 'status') return reply(summary);
    if (action === 'prepare') {
      // A previous publish attempt may already have moved the archive.
      const existing = await rpc('commit');
      if (existing.state !== 'incomplete') return reply(existing);
      if (pairing.stagedReady) return reply({ ...summary, staged: true });
      const sign = await sb('/storage/v1/object/upload/sign/' + bucket + '/' + pairing.staged, {}, { 'x-upsert': 'false' });
      if (!sign.ok) return reply({ error: 'Could not start upload. Check the storage settings and try again.' }, 502);
      const { url } = await sign.json();
      const signed = new URL(url, origin);
      const token = signed.searchParams.get('token');
      if (!token) return reply({ error: 'Storage did not issue an upload token.' }, 502);
      return reply({ ...summary, uploadUrl: origin + '/storage/v1/object/upload/sign/' +
        bucket + '/' + pairing.staged + '?token=' + encodeURIComponent(token) });
    }

    if (pairing.archiveBytes && pairing.stagedReady) {
      // Publish under a separate path. The signed upload can only write staging.
      await sb('/storage/v1/object/move', {
        bucketId: bucket, sourceKey: pairing.staged, destinationKey: pairing.published,
      }).catch(() => null);
    }
    const published = await rpc('commit');
    return reply(published, published.state === 'published' ? 200 : 409);
  } catch {
    return reply({ error: 'CLO Connect could not reach storage. Try again with the same package.' }, 503);
  }
});

// CLO loads only images from the Product photo bucket or Shopify, as the
// browser-approved library (netlify/functions/clo-library.js) does.
function photoFor(url: string, origin: string) {
  url = String(url || '').trim();
  if (/^data:image\/(jpeg|png);base64,[a-z0-9+/=]+$/i.test(url) && url.length <= 240000) return url;
  if (!url || url.length > 2048) return '';
  try {
    const u = new URL(url);
    if (u.username || u.password || u.hash) return '';
    if (u.origin === origin && u.pathname.startsWith('/storage/v1/object/public/venia-photos/')) return u.origin + u.pathname;
    if (u.origin === 'https://cdn.shopify.com' && u.pathname.startsWith('/s/files/')) return u.origin + u.pathname + '?width=360';
  } catch { /* A malformed photo must not hide the style. */ }
  return '';
}

async function library(req: Request, device: string, origin: string, service: string) {
  const what = req.headers.get('x-clo-library') || '';
  if (!['catalog', 'download', 'inline-photo', 'details'].includes(what)) return reply({ error: 'Unknown library request.' }, 400);
  const revision = req.headers.get('x-clo-revision') || null;
  const style = (req.headers.get('x-clo-style') || '').slice(0, 120) || null;
  const call = (path: string, body: unknown) => fetch(origin + path, {
    method: 'POST',
    headers: { apikey: service, Authorization: 'Bearer ' + service, 'Content-Type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(10000),
  });
  try {
    const response = await call('/rest/v1/rpc/venia_clo_computer_library', { device, action: what, revision, style });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) return reply({ error: 'coreOS could not answer. Try again.' }, 400);
    if (body.state !== 'approved') return reply({ state: body.state || 'waiting' });
    if (what === 'catalog') {
      const styles = (Array.isArray(body.styles) ? body.styles : []).map((s: Record<string, unknown>) => {
        const photo = String(s.photoUrl || '');
        const { photoUrl: _drop, ...rest } = s;
        return { ...rest, photo: photo.startsWith('data:image/') ? 'inline:' + s.id : photoFor(photo, origin) };
      });
      return reply({ state: 'approved', workspace: body.workspace, expires: body.expires, live: body.live === true, styles });
    }
    if (what === 'details') return reply({ state: 'approved', style: body.style, pom: Array.isArray(body.pom) ? body.pom : [] });
    if (what === 'inline-photo') {
      const photo = photoFor(String(body.photoUrl || ''), origin);
      return photo.startsWith('data:') ? reply({ state: 'approved', photo }) : reply({ error: 'No photo.' }, 404);
    }
    const path = String(body.path || '').split('/').map(encodeURIComponent).join('/');
    const sign = await call('/storage/v1/object/sign/' + bucket + '/' + path, { expiresIn: 60 });
    const signed = await sign.json().catch(() => ({}));
    if (!sign.ok || !String(signed.signedURL || '').startsWith('/object/sign/' + bucket + '/')) {
      return reply({ error: 'Could not start the download. Try again.' }, 502);
    }
    return reply({ state: 'approved', url: origin + '/storage/v1' + signed.signedURL, bytes: body.bytes });
  } catch {
    return reply({ error: 'coreOS could not answer. Try again.' }, 503);
  }
}

// A header carries text as URL-encoded UTF-8, so names like "Ethérea" survive.
function headerText(req: Request, name: string, limit: number) {
  try { return decodeURIComponent(req.headers.get(name) || '').slice(0, limit); } catch { return ''; }
}

async function newProduct(req: Request, device: string, origin: string, service: string) {
  const what = req.headers.get('x-clo-new') || '';
  if (!['ask', 'check'].includes(what)) return reply({ error: 'Unknown request.' }, 400);
  const ask = req.headers.get('x-clo-ask') || null;
  try {
    const response = await fetch(origin + '/rest/v1/rpc/venia_clo_computer_new_product', {
      method: 'POST',
      headers: { apikey: service, Authorization: 'Bearer ' + service, 'Content-Type': 'application/json' },
      body: JSON.stringify({ device, action: what, name: headerText(req, 'x-clo-name', 80) || null,
        season: headerText(req, 'x-clo-season', 20) || null, category: headerText(req, 'x-clo-category', 60) || null,
        ask, computer: (req.headers.get('x-clo-computer') || '').slice(0, 120) }),
      signal: AbortSignal.timeout(8000),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = typeof body?.message === 'string' && body.message.length < 160 && !/[<>]/.test(body.message)
        ? body.message : 'coreOS could not answer. Try again.';
      return reply({ error: message }, 400);
    }
    return reply(body);
  } catch {
    return reply({ error: 'coreOS could not answer. Try again.' }, 503);
  }
}
