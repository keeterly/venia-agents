import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

// Instagram — READ ONLY. The live feed, and nothing else.
//
// WHAT THIS DOES: connects one Instagram professional account, keeps its token
// alive, and hands the app back the media that account has already published,
// so Social Command's grid can show the real feed below its published boundary
// instead of an approximation migrated out of the old calendar.
//
// WHAT IT DELIBERATELY CANNOT DO: publish, schedule, delete, comment, or reply.
// The scope requested is `instagram_business_basic` alone. Publishing needs
// `instagram_business_content_publish`, which is not requested here and would
// not be granted by a token minted here — so a bug in the browser cannot post
// to the account, because the credential itself has no such power.
//
// WHERE THE TOKEN LIVES: venia_instagram, a table with RLS on and no policies,
// reachable only by the service role inside this function. It is never
// returned to the browser under any action, including status.
//
// Actions (POST JSON, founder JWT required):
//   {action:'status'}      -> connected?, username, when the token expires
//   {action:'authurl'}     -> the URL to send the founder to, with fresh state
//   {action:'feed', limit, max} -> published media, newest first: `limit` per
//                          page (24), paged up to `max` (90, at most 150)
//   {action:'disconnect'}  -> forget the account and the token
//   {action:'insights', force} -> Build 922: what is working on the account
//                          (reach, saves, when followers are online, who they
//                          are), cached for an hour and kept one row a day in
//                          venia_instagram_insights so history outlives
//                          Instagram's 90 days. READ ONLY like everything here.
//   Build 937: the insights answer also carries `split` (the account's
//                          reach by follower / non-follower and by format,
//                          28 days) and `checkpoints` (each post's numbers on
//                          its 2nd and 7th day). Still read only.
//   {action:'authurl', insights:true} -> Build 922: the same authorization,
//                          also asking for instagram_business_manage_insights
//                          (read-only statistics; still no publishing).
//
// And one action with no founder behind it (Build 701):
//   {action:'keepalive', secret} -> renews the token, from the daily
//   instagram-keepalive Netlify function. It needs the shared secret that
//   already guards the morning digest (venia_config.digest_secret), and it
//   answers with dates only, never the token.
//
// The OAuth redirect itself lands on the sibling function `instagram-callback`,
// which is public because Instagram redirects a browser there with no headers.

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function json(o: unknown, status = 200) {
  return new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

// Matches venia_is_founder() in the database, and the list in the team
// function. An Instagram account is the brand's public voice; connecting or
// disconnecting it is not something a module grant should carry.
const FOUNDERS = ["keeter@veniacollection.com", "christine@veniacollection.com"];

// READ ONLY, and stated in one place so it cannot drift. Adding a scope here is
// the deliberate act that would make publishing possible; nothing else in this
// file assumes it.
const SCOPES = "instagram_business_basic";
// Build 922: Insights. Reading statistics is its own read-only permission at
// Meta. It is asked for only when the founder taps "Reconnect with insights"
// on the Insights page (authurl with insights:true), so the everyday Connect
// and Reconnect keep working even if the Meta app has not switched it on yet.
// Neither scope can publish, comment, reply or delete.
const SCOPES_INSIGHTS = "instagram_business_basic,instagram_business_manage_insights";

// Meta issues 60 days and allows a refresh while the token is still valid. A
// token refreshed with a week to spare survives a fortnight of nobody opening
// the app; one refreshed on the last day does not survive a long weekend.
const REFRESH_WHEN_DAYS_LEFT = 10;
// Build 701: the token expired on Oct 31 because the only renewal ran when
// someone opened Social in the last ten days of its life, and nobody did. The
// daily keepalive renews it once it is ten days old (50 of 60 left), so a
// month of nobody opening the app no longer costs the connection. Meta only
// renews a token that is at least a day old and not yet expired.
const KEEPALIVE_WHEN_DAYS_LEFT = 50;

const IG_AUTH = "https://www.instagram.com/oauth/authorize";
const IG_TOKEN = "https://api.instagram.com/oauth/access_token";
const IG_GRAPH = "https://graph.instagram.com";
// Build 783: how much of the account the grid reads. FEED_MAX by default,
// FEED_CAP whatever a caller asks; at the app's page size of 24 that is at
// most four or five calls to Instagram per refresh.
const FEED_MAX = 90;
const FEED_CAP = 150;

function admin() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );
}

// The connection as the app is allowed to see it: everything except the one
// field that matters. There is no action that returns access_token, so there is
// no bug in the client that could leak it.
function publicRow(r: Record<string, unknown> | null) {
  if (!r) return { connected: false };
  const exp = r.expires_at ? new Date(String(r.expires_at)) : null;
  const daysLeft = exp ? Math.floor((exp.getTime() - Date.now()) / 86400000) : null;
  return {
    connected: true,
    username: r.username || "",
    igUserId: r.ig_user_id || "",
    accountType: r.account_type || "",
    expiresAt: r.expires_at || null,
    daysLeft: daysLeft,
    // Said plainly rather than left for the screen to work out: a token past
    // its date is not "an error", it is a reconnection the founder has to make.
    expired: daysLeft !== null && daysLeft < 0,
    connectedAt: r.connected_at || null,
    connectedBy: r.connected_by || "",
    lastSyncAt: r.last_sync_at || null,
    lastError: r.last_error || "",
  };
}

// Keep the token alive. Returns the token to use, or throws with the reason
// Instagram gave — which is the difference between "reconnect the account" and
// "the network was down".
async function liveToken(db: ReturnType<typeof admin>, row: Record<string, unknown>,
                         when = REFRESH_WHEN_DAYS_LEFT) {
  const token = String(row.access_token || "");
  const exp = row.expires_at ? new Date(String(row.expires_at)) : null;
  const daysLeft = exp ? (exp.getTime() - Date.now()) / 86400000 : 999;
  if (daysLeft < 0) throw new Error("The Instagram connection has expired. Reconnect to bring it back.");
  if (daysLeft > when) return token;

  const u = new URL(IG_GRAPH + "/refresh_access_token");
  u.searchParams.set("grant_type", "ig_refresh_token");
  u.searchParams.set("access_token", token);
  const r = await fetch(u.toString());
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) {
    // A failed refresh is NOT a reason to drop the token: the old one is still
    // valid until its date, and throwing it away would turn a bad minute into a
    // reconnection. Record why and carry on with what we have.
    await db.from("venia_instagram").update({
      last_error: String(j?.error?.message || "refresh failed"), updated_at: new Date().toISOString(),
    }).eq("id", "venia");
    return token;
  }
  const expiresAt = new Date(Date.now() + (Number(j.expires_in) || 5184000) * 1000).toISOString();
  await db.from("venia_instagram").update({
    access_token: j.access_token, expires_at: expiresAt, last_error: "",
    updated_at: new Date().toISOString(),
  }).eq("id", "venia");
  return String(j.access_token);
}

// Constant-time, so the answer's timing says nothing about how close a guess was.
function sameSecret(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function keepalive(db: ReturnType<typeof admin>, secret: string) {
  const { data: cfg } = await db.from("venia_config").select("v").eq("k", "digest_secret").maybeSingle();
  if (!sameSecret(secret, String(cfg?.v || ""))) return json({ error: "unauthorized" }, 403);
  const { data: row } = await db.from("venia_instagram").select("*").eq("id", "venia").maybeSingle();
  if (!row) return json({ ok: true, connected: false });
  const before = String(row.expires_at || "");
  try {
    const token = await liveToken(db, row, KEEPALIVE_WHEN_DAYS_LEFT);
    // Build 922: one insights row a day, taken by the daily keepalive so the
    // history grows even when nobody opens Social. Only for a connection that
    // was granted the insights permission; in the background, so the
    // keepalive answers at once; and it never touches last_error.
    if (/manage_insights/.test(String(row.scopes || ""))) {
      const job = snapshot(db, row, token).catch(() => null);
      // deno-lint-ignore no-explicit-any
      const rt = (globalThis as any).EdgeRuntime;
      if (rt && typeof rt.waitUntil === "function") rt.waitUntil(job); else await job;
    }
  }
  catch (e) {
    await db.from("venia_instagram").update({
      last_error: String((e as Error).message), updated_at: new Date().toISOString(),
    }).eq("id", "venia");
  }
  const { data: after } = await db.from("venia_instagram").select("*").eq("id", "venia").maybeSingle();
  const pub = publicRow(after);
  return json({
    ok: true, connected: true, expired: pub.expired, daysLeft: pub.daysLeft,
    renewed: String(after?.expires_at || "") !== before, lastError: pub.lastError || "",
  });
}

// ── INSIGHTS (Build 922) ──────────────────────────────────────────────────
// Everything below reads; nothing writes to Instagram. Each call is allowed to
// fail on its own (a metric Meta has retired, a post too old, an account under
// 100 followers), so one missing number never blanks the page. A token without
// the insights permission is said plainly (hasInsights:false, why) and the
// page still gets what the basic permission reads: followers and each post's
// likes and comments.
const CACHE_MS = 60 * 60 * 1000;
const INSIGHTS_TZ = Deno.env.get("INSIGHTS_TZ") || "America/Los_Angeles";
const POSTS_READ = 30;
function localDay(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: INSIGHTS_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
type Got = { ok: boolean; j: any; perm: boolean; msg: string };
// deno-lint-ignore no-explicit-any
async function graph(path: string, params: Record<string, string>, token: string): Promise<Got> {
  const u = new URL(IG_GRAPH + path);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  u.searchParams.set("access_token", token);
  try {
    const r = await fetch(u.toString());
    const j = await r.json().catch(() => ({}));
    if (r.ok && !j.error) return { ok: true, j, perm: false, msg: "" };
    const e = j?.error || {};
    const msg = String(e.message || "Instagram refused the request");
    // Code 10 / 200 / 190-with-permission: the token was never granted it.
    const perm = e.code === 10 || e.code === 200 || /permission|not authorized|scope/i.test(msg);
    return { ok: false, j, perm, msg };
  } catch (e) { return { ok: false, j: null, perm: false, msg: String((e as Error).message) }; }
}
async function pool<T, R>(items: T[], n: number, f: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await f(items[k]); }
  }));
  return out;
}
const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : null);
// One metric's single number from a total_value or values answer.
// deno-lint-ignore no-explicit-any
function one(j: any): number | null {
  const d = (j?.data || [])[0]; if (!d) return null;
  if (d.total_value && typeof d.total_value.value === "number") return d.total_value.value;
  const vs = d.values || []; if (!vs.length) return null;
  return vs.reduce((a: number, v: any) => a + (typeof v.value === "number" ? v.value : 0), 0);
}
// deno-lint-ignore no-explicit-any
function series(j: any): { day: string; v: number }[] {
  const d = (j?.data || [])[0]; if (!d) return [];
  return (d.values || []).filter((v: any) => typeof v.value === "number")
    .map((v: any) => ({ day: localDay(new Date(new Date(String(v.end_time)).getTime() - 3600_000)), v: v.value }));
}
async function collect(row: Record<string, unknown>, token: string) {
  const now = Math.floor(Date.now() / 1000), d28 = now - 28 * 86400, d29 = now - 29 * 86400;
  const notes: string[] = [];
  const me = await graph("/me", { fields: "user_id,username,followers_count,follows_count,media_count,account_type" }, token);
  const account = {
    username: String(me.j?.username || row.username || ""),
    followers: num(me.j?.followers_count), following: num(me.j?.follows_count), posts: num(me.j?.media_count),
  };
  // The probe: reach by day. Its answer decides whether this token can read
  // statistics at all.
  const probe = await graph("/me/insights", { metric: "reach", period: "day", since: String(d28), until: String(now) }, token);
  const hasInsights = probe.ok;
  const why = probe.ok ? "" : (probe.perm ? "permission" : probe.msg);

  // The account's own media, newest first (one page of 50 is enough to judge).
  const mm = await graph("/me/media", { fields: "id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count", limit: "50" }, token);
  // deno-lint-ignore no-explicit-any
  const media: any[] = mm.ok ? (mm.j.data || []) : [];
  if (!mm.ok) notes.push("posts: " + mm.msg);

  const out: Record<string, unknown> = {
    fetchedAt: new Date().toISOString(), day: localDay(), tz: INSIGHTS_TZ,
    hasInsights, why, account, notes,
  };
  const kindOf = (m: any) => m.media_type === "CAROUSEL_ALBUM" ? "carousel"
    : m.media_type === "VIDEO" ? (m.media_product_type === "FEED" ? "video" : "reel") : "photo";

  if (hasInsights) {
    out.reachByDay = series(probe.j);
    const tot: Record<string, number | null> = {};
    const names = ["reach", "views", "accounts_engaged", "total_interactions", "saves", "shares", "profile_links_taps"];
    await pool(names, 4, async (m) => {
      const g = await graph("/me/insights", { metric: m, period: "day", metric_type: "total_value", since: String(d28), until: String(now) }, token);
      tot[m] = g.ok ? one(g.j) : null;
      if (!g.ok) notes.push(m + ": " + g.msg);
    });
    out.totals = tot;
    const fc = await graph("/me/insights", { metric: "follower_count", period: "day", since: String(d29), until: String(now - 86400) }, token);
    out.newFollowersByDay = fc.ok ? series(fc.j) : [];
    // When followers are online: hours 0-23 per day for the last four weeks.
    const on = await graph("/me/insights", { metric: "online_followers", period: "lifetime", since: String(d28), until: String(now) }, token);
    // deno-lint-ignore no-explicit-any
    out.online = on.ok ? ((on.j.data || [])[0]?.values || []).map((v: any) => ({
      end: String(v.end_time || ""), hours: v.value && typeof v.value === "object" ? v.value : {},
    })).filter((v: any) => Object.keys(v.hours).length) : [];
    if (!on.ok) notes.push("online: " + on.msg);
    // Who follows: age, gender, city, country.
    const demo: Record<string, { k: string; v: number }[]> = {};
    await pool(["age", "gender", "city", "country"], 4, async (br) => {
      let g = await graph("/me/insights", { metric: "follower_demographics", period: "lifetime", metric_type: "total_value", breakdown: br }, token);
      if (!g.ok) g = await graph("/me/insights", { metric: "follower_demographics", period: "lifetime", metric_type: "total_value", breakdown: br, timeframe: "this_month" }, token);
      // deno-lint-ignore no-explicit-any
      const res: any[] = g.ok ? (((g.j.data || [])[0]?.total_value?.breakdowns || [])[0]?.results || []) : [];
      demo[br] = res.map((r) => ({ k: String((r.dimension_values || [])[0] || ""), v: Number(r.value) || 0 }))
        .filter((r) => r.k).sort((a, b) => b.v - a.v).slice(0, 12);
      if (!g.ok) notes.push("audience " + br + ": " + g.msg);
    });
    out.audience = demo;
    // Build 937: where the reach came from. Account level only: Meta
    // documents the follower / non-follower breakdown for the account's
    // reach, not for one post. Each read may fail on its own; a missing
    // number stays out (never 0) and the reason goes in notes.
    out.split = await reachSplit(token, d28, now, notes);
  }

  // Each recent post, with its own numbers where the token can read them.
  const recent = media.slice(0, POSTS_READ);
  // Build 937: once Instagram refuses `reposts`, later posts skip asking.
  let noReposts = false;
  out.media = await pool(recent, 6, async (m) => {
    const kind = kindOf(m);
    const base: Record<string, unknown> = {
      id: String(m.id), kind, at: String(m.timestamp || ""), permalink: String(m.permalink || ""),
      mediaUrl: String(m.thumbnail_url || m.media_url || ""), caption: String(m.caption || "").slice(0, 400),
      likes: num(m.like_count), comments: num(m.comments_count),
    };
    if (!hasInsights) return base;
    // Build 937: each kind first asks with `reposts` too (Meta, Dec 2025);
    // if Instagram refuses that set, the sets after it are the ones read
    // before, so nothing that worked is lost.
    const sets = kind === "reel"
      ? ["reach,views,saved,shares,reposts,total_interactions,ig_reels_avg_watch_time,reels_skip_rate", "reach,views,saved,shares,total_interactions,ig_reels_avg_watch_time,reels_skip_rate", "reach,views,saved,shares,total_interactions", "reach,saved,shares"]
      : kind === "carousel"
        ? ["reach,views,saved,shares,reposts,total_interactions", "reach,views,saved,shares,total_interactions", "reach,saved,shares"]
        : ["reach,views,saved,shares,reposts,total_interactions,follows,profile_visits", "reach,views,saved,shares,total_interactions,follows,profile_visits", "reach,views,saved,shares,total_interactions", "reach,saved,shares"];
    for (const metric of sets) {
      if (noReposts && /reposts/.test(metric)) continue;
      const g = await graph("/" + m.id + "/insights", { metric }, token);
      if (!g.ok) { if (/reposts/.test(metric) && !g.perm) noReposts = true; continue; }
      // deno-lint-ignore no-explicit-any
      for (const d of (g.j.data || []) as any[]) base[d.name] = one({ data: [d] });
      break;
    }
    return base;
  });
  return out;
}
// Build 937: one breakdown answer as { dimension value(s): number }. Values
// are matched to Meta's own dimension_keys, so the order of a combined
// breakdown never matters.
// deno-lint-ignore no-explicit-any
function byKeys(j: any): { k: Record<string, string>; v: number }[] {
  const b = (((j?.data || [])[0]?.total_value?.breakdowns) || [])[0];
  if (!b) return [];
  const keys: string[] = (b.dimension_keys || []).map(String);
  // deno-lint-ignore no-explicit-any
  return ((b.results || []) as any[]).map((r) => {
    const k: Record<string, string> = {};
    (r.dimension_values || []).forEach((v: unknown, i: number) => { k[keys[i] || String(i)] = String(v); });
    return { k, v: Number(r.value) };
  }).filter((r) => isFinite(r.v));
}
async function reachSplit(token: string, since: number, until: number, notes: string[]) {
  const base = { period: "day", metric_type: "total_value", since: String(since), until: String(until) };
  const ask = async (metric: string, breakdown: string) => {
    const g = await graph("/me/insights", { ...base, metric, breakdown }, token);
    if (!g.ok) { notes.push(metric + " by " + breakdown + ": " + g.msg); return null; }
    return byKeys(g.j);
  };
  const [follow, format, both, fu] = await Promise.all([
    ask("reach", "follow_type"),
    ask("reach", "media_product_type"),
    ask("reach", "media_product_type,follow_type"),
    ask("follows_and_unfollows", "follow_type"),
  ]);
  const flat = (rows: { k: Record<string, string>; v: number }[] | null, key: string) => {
    if (!rows || !rows.length) return null;
    const o: Record<string, number> = {};
    rows.forEach((r) => { const n = r.k[key]; if (n) o[n] = (o[n] || 0) + r.v; });
    return Object.keys(o).length ? o : null;
  };
  let byFormat: Record<string, Record<string, number>> | null = null;
  if (both && both.length) {
    byFormat = {};
    both.forEach((r) => {
      const f = r.k.media_product_type, t = r.k.follow_type;
      if (!f || !t) return;
      (byFormat![f] = byFormat![f] || {})[t] = (byFormat![f][t] || 0) + r.v;
    });
    if (!Object.keys(byFormat).length) byFormat = null;
  }
  return {
    since: new Date(since * 1000).toISOString(), until: new Date(until * 1000).toISOString(),
    // { FOLLOWER, NON_FOLLOWER, UNKNOWN }: accounts reached, 28 days
    reach: flat(follow, "follow_type"),
    // { POST, CAROUSEL_CONTAINER, REEL, STORY, … }
    reachByFormat: flat(format, "media_product_type"),
    // { REEL: { FOLLOWER, NON_FOLLOWER }, … } where Meta allows both at once
    reachByFormatFollow: byFormat,
    // Kept as Meta answers it; Meta doesn't say which value means which.
    followsRaw: fu && fu.length ? fu : null,
  };
}
// Build 937: each post's numbers on its 2nd and 7th day, so a post can be
// compared with others at the same age. Instagram gives only the numbers as
// they stand now, so the daily row keeps them the day a post passes each
// mark, carried forward from the row before. A reading is kept only while
// the post is close to that age (within 2 days), so a post first seen long
// after its 2nd day gets no day-2 number rather than a wrong one.
const MARKS = [2, 7];
const KEEP = ["reach", "views", "saved", "shares", "reposts", "total_interactions", "follows", "profile_visits", "likes", "comments"];
// deno-lint-ignore no-explicit-any
async function checkpoints(db: ReturnType<typeof admin>, data: any) {
  const { data: rows } = await db.from("venia_instagram_insights")
    .select("day, cp:data->checkpoints").order("day", { ascending: false }).limit(3);
  // deno-lint-ignore no-explicit-any
  const cp: Record<string, any> = {};
  // oldest first, so the newest reading of the same mark wins
  (rows || []).slice().reverse().forEach((r: Record<string, unknown>) => {
    const c = (r.cp || {}) as Record<string, Record<string, unknown>>;
    Object.keys(c).forEach((id) => { cp[id] = Object.assign({}, cp[id] || {}, c[id] || {}); });
  });
  const at = Date.parse(String(data.fetchedAt || "")) || Date.now();
  // deno-lint-ignore no-explicit-any
  ((data.media || []) as any[]).forEach((m) => {
    const t = Date.parse(String(m.at || "")); if (!t) return;
    const age = (at - t) / 86400000;
    MARKS.forEach((n) => {
      const key = "d" + n;
      if (age < n || age > n + 2) return;
      if (cp[m.id] && cp[m.id][key]) return;
      const v: Record<string, unknown> = { day: data.day, age: Math.round(age * 10) / 10 };
      KEEP.forEach((k) => { if (typeof m[k] === "number") v[k] = m[k]; });
      (cp[m.id] = cp[m.id] || {})[key] = v;
    });
  });
  return cp;
}
async function snapshot(db: ReturnType<typeof admin>, row: Record<string, unknown>, token: string) {
  const data = await collect(row, token);
  try { (data as Record<string, unknown>).checkpoints = await checkpoints(db, data); }
  catch (e) { (data.notes as string[]).push("checkpoints: " + String((e as Error).message)); }
  await db.from("venia_instagram_insights").upsert({
    day: data.day, ig_user_id: String(row.ig_user_id || ""), fetched_at: data.fetchedAt, data,
  });
  return data;
}
// A year of daily rows, reduced to what a trend line needs.
async function insightsHistory(db: ReturnType<typeof admin>) {
  const { data } = await db.from("venia_instagram_insights")
    .select("day, followers:data->account->followers, reach:data->totals->reach, insights:data->hasInsights")
    .order("day", { ascending: true }).limit(400);
  return (data || []).map((r: Record<string, unknown>) => ({
    day: r.day, followers: num(r.followers), reach28: num(r.reach),
  }));
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  try {
    const b = await req.json().catch(() => ({}));
    const action = String(b.action || "status");
    const db = admin();

    if (action === "keepalive") return await keepalive(db, String(b.secret || ""));

    let founder = "";
    try {
      const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      if (jwt) {
        const { data } = await db.auth.getUser(jwt);
        const em = String(data?.user?.email || "").toLowerCase();
        if (FOUNDERS.includes(em)) founder = em;
      }
    } catch (_) { /* not signed in */ }
    if (!founder) return json({ error: "founders only" }, 403);

    const { data: row } = await db.from("venia_instagram")
      .select("*").eq("id", "venia").maybeSingle();

    if (action === "status") {
      // Build 701: opening Social also renews a token that is ten days old,
      // so the connection lives as long as either the app or the daily
      // keepalive touches it. A failed renewal is recorded, not thrown.
      if (row && !publicRow(row).expired) {
        try {
          await liveToken(db, row, KEEPALIVE_WHEN_DAYS_LEFT);
          const { data: fresh } = await db.from("venia_instagram")
            .select("*").eq("id", "venia").maybeSingle();
          return json(publicRow(fresh || row));
        } catch (_) { /* fall through to what we had */ }
      }
      return json(publicRow(row));
    }

    if (action === "disconnect") {
      await db.from("venia_instagram").delete().eq("id", "venia");
      // The token is gone from here, but it is still valid at Meta until it
      // expires. Say so — "disconnected" that quietly leaves a live credential
      // in someone else's system is not the truth.
      return json({
        connected: false,
        note: "Removed here. The token stays valid at Meta until it expires — "
            + "revoke the app under Instagram → Settings → Apps and websites to end it now.",
      });
    }

    const appId = Deno.env.get("INSTAGRAM_APP_ID") || "";
    const redirect = Deno.env.get("INSTAGRAM_REDIRECT_URI") || "";

    if (action === "authurl") {
      if (!appId || !redirect || !Deno.env.get("INSTAGRAM_APP_SECRET")) {
        return json({
          error: "not configured",
          // Names the missing pieces so the screen can say what to do rather
          // than "something went wrong".
          missing: [
            appId ? null : "INSTAGRAM_APP_ID",
            Deno.env.get("INSTAGRAM_APP_SECRET") ? null : "INSTAGRAM_APP_SECRET",
            redirect ? null : "INSTAGRAM_REDIRECT_URI",
          ].filter(Boolean),
        }, 400);
      }
      // Fresh state per attempt, and the old ones swept as we go so an
      // abandoned authorization does not accumulate.
      await db.from("venia_instagram_oauth")
        .delete().lt("created_at", new Date(Date.now() - 600_000).toISOString());
      const state = crypto.randomUUID().replace(/-/g, "");
      await db.from("venia_instagram_oauth").insert({ state, created_by: founder });
      const u = new URL(IG_AUTH);
      u.searchParams.set("client_id", appId);
      u.searchParams.set("redirect_uri", redirect);
      u.searchParams.set("response_type", "code");
      const scopes = b.insights === true ? SCOPES_INSIGHTS : SCOPES;
      u.searchParams.set("scope", scopes);
      u.searchParams.set("state", state);
      return json({ url: u.toString(), scopes });
    }

    if (action === "feed") {
      if (!row) return json({ connected: false, items: [] });
      let token: string;
      try { token = await liveToken(db, row); }
      catch (e) { return json({ connected: true, expired: true, items: [], error: String((e as Error).message) }); }

      // Build 783: the grid is the profile, so it pages. `limit` is still the
      // page size asked of Instagram (the app sends 24); the function now
      // follows `paging.next` until it holds FEED_MAX items or Instagram has
      // no more, instead of stopping at the first page. A caller that wants
      // the old single page sends `max` equal to `limit`. Read only, same
      // scope, same endpoint: only more of the account's own media.
      const limit = Math.max(1, Math.min(Number(b.limit) || 24, 50));
      const max = Math.max(limit, Math.min(Number(b.max) || FEED_MAX, FEED_CAP));
      const fields = [
        "id", "caption", "media_type", "media_product_type", "media_url", "permalink",
        "thumbnail_url", "timestamp", "like_count", "comments_count", "is_shared_to_feed",
      ].join(",");
      const u = new URL(IG_GRAPH + "/me/media");
      u.searchParams.set("fields", fields);
      u.searchParams.set("limit", String(limit));
      u.searchParams.set("access_token", token);
      const raw: Record<string, unknown>[] = [];
      let next: string | null = u.toString(), pages = 0, partial = "";
      while (next && raw.length < max && pages < Math.ceil(FEED_CAP / limit) + 1) {
        const r: Response = await fetch(next);
        // deno-lint-ignore no-explicit-any
        const j: any = await r.json().catch(() => ({}));
        if (!r.ok) {
          const msg = String(j?.error?.message || "Instagram refused the request");
          if (!pages) {
            await db.from("venia_instagram").update({ last_error: msg, updated_at: new Date().toISOString() })
              .eq("id", "venia");
            return json({ connected: true, items: [], error: msg }, 200);
          }
          // A later page failing keeps what came back; the grid is shorter,
          // not empty, and says so without calling it an error.
          partial = msg; break;
        }
        pages++;
        raw.push(...((j.data || []) as Record<string, unknown>[]));
        const n: string = String(j?.paging?.next || "");
        // Only ever follow Instagram's own link: it carries the token.
        next = n.startsWith(IG_GRAPH + "/") ? n : null;
      }
      const more = !!next || raw.length > max;
      await db.from("venia_instagram").update({
        last_sync_at: new Date().toISOString(), last_error: "", updated_at: new Date().toISOString(),
      }).eq("id", "venia");

      // Normalised to what the grid actually draws. mediaUrl is a Meta CDN URL
      // that EXPIRES and must never be stored as a permanent asset — the app
      // keeps the id and the permalink and asks for the picture again. That is
      // why this function exists rather than a one-off import.
      const items = raw.slice(0, max).map((m: Record<string, unknown>) => {
        // Build 783: every video Instagram makes now is a reel. A video with no
        // product type (the field is documented for Facebook Login) is drawn
        // as one; only a video Instagram itself calls FEED stays "video".
        const isVideo = m.media_type === "VIDEO";
        const reel = isVideo && m.media_product_type !== "FEED";
        const shared = typeof m.is_shared_to_feed === "boolean" ? m.is_shared_to_feed : null;
        return {
          id: String(m.id),
          caption: String(m.caption || ""),
          kind: isVideo ? (reel ? "reel" : "video")
            : m.media_type === "CAROUSEL_ALBUM" ? "carousel" : "single",
          surface: String(m.media_product_type || (reel ? "REELS" : "FEED")),
          mediaUrl: String(m.thumbnail_url || m.media_url || ""),
          permalink: String(m.permalink || ""),
          at: String(m.timestamp || ""),
          likes: m.like_count ?? null,
          comments: m.comments_count ?? null,
          // Additive (Build 783). A reel with "also share to feed" off lives
          // in the Reels tab only, so it is not on the profile grid.
          sharedToFeed: reel ? shared : null,
          onGrid: !(reel && shared === false),
        };
      });
      return json({
        connected: true, items,
        fetchedAt: new Date().toISOString(),
        // Build 783: Instagram had more than `max`; and a later page that
        // failed, said plainly rather than as an error.
        more, pages, ...(partial ? { partial } : {}),
        // The picture links die; say when, so nothing downstream treats them as
        // storable. One hour is conservative — Meta does not publish the TTL.
        mediaUrlsExpire: true,
        username: row.username || "",
      });
    }

    if (action === "insights") {
      if (!row) return json({ connected: false });
      if (publicRow(row).expired) return json({ connected: true, expired: true });
      const day = localDay();
      const { data: today } = await db.from("venia_instagram_insights")
        .select("data, fetched_at").eq("day", day).maybeSingle();
      // Build 923: a row read before the last reconnect is not fresh, nor is
      // a basic-access row once the connection may read statistics, so a
      // reconnect shows its new numbers at once instead of after an hour.
      const at = today ? new Date(String(today.fetched_at)).getTime() : 0;
      const since = row.connected_at ? new Date(String(row.connected_at)).getTime() : 0;
      // deno-lint-ignore no-explicit-any
      const was = (today?.data || {}) as any;
      const fresh = !!today && (Date.now() - at) < CACHE_MS && at >= since
        && (was.hasInsights || !/manage_insights/.test(String(row.scopes || "")));
      let out: Record<string, unknown>;
      if (fresh && !b.force) out = Object.assign({}, today!.data as Record<string, unknown>, { cached: true });
      else {
        let token: string;
        try { token = await liveToken(db, row); }
        catch (e) { return json({ connected: true, expired: true, error: String((e as Error).message) }); }
        out = await snapshot(db, row, token);
      }
      return json(Object.assign(out, { connected: true, history: await insightsHistory(db) }));
    }

    return json({ error: "unknown action" }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 500);
  }
});
