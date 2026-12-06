// Build 755: a signed-in founder opens the gated functions too.
//
// Until now every function that spends money, sends mail or reads the bank
// asked for the shared VENIA access code in the x-venia-code header. A device
// that had lost its stored copy failed quietly, and a person with their own
// VENIA account still needed the shared code. Now the code OR the founder's
// own Supabase sign-in passes. The code still works, unchanged, so nothing
// that worked before stops working.
//
// How the sign-in is checked: the bearer token goes to Supabase, which answers
// for a live, unrevoked session only (/auth/v1/user), and then to the same
// venia_is_founder() every database policy uses, run AS that person. No
// service key, no new secret. A team member's token does not pass: these
// functions stayed founders-only.
const SB_URL = (process.env.SUPABASE_URL || 'https://unxfaeqjskzzmhyrekqx.supabase.co').replace(/\/+$/, '');
const anon = () => process.env.SUPABASE_ANON_KEY || '';

// A token checks out for a minute, so a burst of calls asks Supabase once.
const seen = new Map();
const TTL = 60 * 1000;

export async function signedInFounder(req) {
  try {
    const h = req.headers.get('authorization') || '';
    const m = /^Bearer\s+(.+)$/i.exec(h);
    if (!m || !anon()) return '';
    const token = m[1].trim();
    if (!token || token === anon() || token.split('.').length !== 3) return '';
    const hit = seen.get(token);
    if (hit && hit.until > Date.now()) return hit.email;
    const headers = { apikey: anon(), Authorization: 'Bearer ' + token };
    const u = await fetch(SB_URL + '/auth/v1/user', { headers });
    if (!u.ok) return '';
    const user = await u.json().catch(() => null);
    const email = String((user && user.email) || '').toLowerCase();
    if (!email) return '';
    const f = await fetch(SB_URL + '/rest/v1/rpc/venia_is_founder', {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: '{}',
    });
    const ok = f.ok && (await f.json().catch(() => false)) === true;
    if (!ok) return '';
    if (seen.size > 200) seen.clear();
    seen.set(token, { email, until: Date.now() + TTL });
    return email;
  } catch (_) { return ''; }
}
export function _clearForTests() { seen.clear(); }
