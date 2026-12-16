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
  if (!['status', 'prepare', 'publish', ...computerActions].includes(action)) return reply({ error: 'Unknown action.' }, 400);
  const match = /^([a-f0-9]{64})$/.exec(req.headers.get('x-clo-device') || '');
  if (!match) return reply({ error: 'Start a new connection in CLO.' }, 401);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(match[1]));
  const device = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  const origin = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!service || !/^https:\/\/[^/]+$/.test(origin)) {
    return reply({ error: 'CLO Connect is unavailable on this deployment.' }, 503);
  }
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
