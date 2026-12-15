// Read-only desktop grant. Only the browser authorizes a workspace. The device
// never receives a Supabase session and cannot use this grant to publish.
import { createHash } from 'node:crypto';
import { getJSON, putJSON, seal, unseal, encryptionConfigured } from './mcp/store.js';
import { SB_URL, anonKey } from './mcp/supa.js';
import { isVeniaOrigin } from './_shared/origins.js';

const reply = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const denied = () => reply({ error: 'Approve library access in coreOS.' }, 403);
const valid = key => typeof key === 'string' && /^[a-f0-9]{64}$/.test(key);
const hash = key => createHash('sha256').update(key).digest('hex');
async function read(token, path, body) {
  const res = await fetch(SB_URL + path, {
    method: body ? 'POST' : 'GET',
    headers: { apikey: anonKey(), Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error('Access unavailable');
  return res.json();
}
export default async function library(req) {
  const origin = new URL(req.url).origin;
  if (req.method !== 'POST' || !isVeniaOrigin(origin) ||
      (req.headers.has('origin') && req.headers.get('origin') !== origin)) return denied();
  if (!anonKey() || !encryptionConfigured()) return reply({ error: 'Library sign-in is not configured.' }, 503);
  try {
    const body = await req.json();
    const approve = body.action === 'approve';
    const secret = req.headers.get('x-clo-library');
    if (approve ? !valid(body.device) : !valid(secret)) return denied();
    const device = approve ? body.device : hash(secret);
    const key = 'clo-library:' + hash(origin + '/' + device);
    const record = await getJSON(key);
    if (approve ? record : !record) return denied();
    const grant = approve ? {
      token: (req.headers.get('authorization') || '').match(/^Bearer (\S+)$/)?.[1],
      workspace: body.workspace, exp: Date.now() + 30 * 60 * 1000, device, origin,
    } : await unseal(record.sealed);
    const { token, workspace, exp } = grant;
    if (!token || grant.device !== device || grant.origin !== origin || exp <= Date.now() ||
        typeof workspace !== 'string' || !/^[\w-]{1,128}$/.test(workspace)) return denied();
    const workspaces = await read(token, '/rest/v1/rpc/venia_clo_workspaces', {});
    const current = workspaces.find(w => w.id === workspace);
    if (!current) return denied();
    if (approve) {
      await putJSON(key, { exp, sealed: await seal(grant) });
      return reply({ approved: true });
    }
    const scope = '?workspace_id=eq.' + encodeURIComponent(workspace);
    if (body.action === 'styles') {
      // Project only the labels needed by CLO. RLS still runs under the signed-in user.
      const result = await read(token, '/rest/v1/venia_module_data' + scope + '&module=eq.product&select=styles:data->styles');
      const term = String(body.query || '').trim().slice(0,120).toLowerCase();
      const styles = (result[0]?.styles || []).filter(s => s?.id).map(s => ({
        id: String(s.id), code: String(s.styleId || s.code || ''), name: String(s.name || s.id)
      })).filter(s => (s.code + ' ' + s.name).toLowerCase().includes(term))
        .sort((a,b) => a.name.localeCompare(b.name));
      return reply({ workspace: current.name, styles });
    }
    const base = '/rest/v1/venia_clo_revisions' + scope;
    if (body.action === 'revisions' && typeof body.style === 'string' && body.style.length) {
      const filter = encodeURIComponent(body.style);
      const revisions = await read(token, base + '&style_id=eq.' + filter +
        '&select=id,created_at,bytes&order=created_at.desc&limit=100');
      return reply({ revisions });
    }
    if (body.action === 'download' && /^[a-f0-9-]{36}$/.test(body.revision)) {
      const [row] = await read(token, base + '&id=eq.' + body.revision +
        '&style_id=not.is.null&select=object_path,bytes');
      if (!row) return denied();
      const path = row.object_path.split('/').map(encodeURIComponent).join('/');
      const signed = await read(token, '/storage/v1/object/sign/venia-clo-connect/' + path, { expiresIn: 60 });
      if (!signed.signedURL?.startsWith('/object/sign/venia-clo-connect/')) return denied();
      return reply({ url: SB_URL + '/storage/v1' + signed.signedURL, bytes: row.bytes });
    }
    return denied();
  } catch { return denied(); }
}
