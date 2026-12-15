import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

// coreOS keys (Build 968). For the platform owner only (venia_is_platform_admin).
//
// POST {action:'env'}           which keys this server already has as function
//                               secrets (yes/no only, never a value): the Gemini
//                               key and the Meta app's three settings.
// POST {action:'test', name}    tries the key once against its service and
//                               records the answer (venia_platform_key_tested).
//                               Gemini: lists models, which costs nothing.
//
// Keys are SAVED by the database (venia_platform_key_set, straight into Vault),
// not here, so a key never passes through this function on its way in. This
// function only reads it back (service role) to test it, and never returns it.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function json(o: unknown, status = 200) {
  return new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });
}
const has = (k: string) => !!(Deno.env.get(k) || "").trim();

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ok: false, message: "POST only" }, 405);
  try {
    const b = await req.json().catch(() => ({}));
    const URL_ = Deno.env.get("SUPABASE_URL")!;
    const asUser = createClient(URL_, Deno.env.get("SUPABASE_ANON_KEY")!, {
      auth: { persistSession: false }, global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
    });
    const { data: u } = await asUser.auth.getUser();
    if (!(u && u.user && u.user.email)) return json({ ok: false, reason: "signin", message: "Sign in first." }, 401);
    const { data: admin } = await asUser.rpc("venia_is_platform_admin");
    if (admin !== true) return json({ ok: false, reason: "role", message: "Only the coreOS owner can do this." }, 403);

    if (b.action === "env") {
      return json({ ok: true, env: {
        gemini: has("GEMINI_API_KEY"),
        meta: { app_id: has("INSTAGRAM_APP_ID"), secret: has("INSTAGRAM_APP_SECRET"), redirect: has("INSTAGRAM_REDIRECT_URI") },
      } });
    }

    if (b.action === "test") {
      const name = String(b.name || "").toLowerCase();
      if (name !== "gemini") return json({ ok: false, message: "This key has no test yet." }, 400);
      const svc = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
      const { data: fromVault } = await svc.rpc("venia_platform_key_get", { n: "gemini" });
      const key = String(fromVault || Deno.env.get("GEMINI_API_KEY") || "").trim();
      const source = fromVault ? "vault" : key ? "server" : "";
      if (!key) return json({ ok: false, reason: "nokey", message: "No Gemini key is set yet." });
      let ok = false, note = "";
      try {
        const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=50", { headers: { "x-goog-api-key": key } });
        if (r.ok) {
          const d = await r.json().catch(() => ({}));
          const want = Deno.env.get("GEMINI_IMAGE_MODEL") || "gemini-nano-banana-2.1";
          const names: string[] = ((d && d.models) || []).map((m: any) => String(m && m.name || ""));
          ok = true;
          note = names.some((n) => n.endsWith("/" + want)) ? "Works" : "Works. The image model wasn’t in the first list, so the first render is the real check.";
        } else if (r.status === 400 || r.status === 401 || r.status === 403) {
          note = "Google turned this key down. Check it was copied whole, or make a new one in Google AI Studio.";
        } else if (r.status === 429) {
          note = "Google says this key is over its limit right now.";
        } else {
          note = "Google answered " + r.status + ". Try again in a minute.";
        }
      } catch (_e) { note = "Couldn’t reach Google just now. Try again in a minute."; }
      if (source === "vault") await svc.rpc("venia_platform_key_tested", { n: "gemini", ok, note });
      return json({ ok, source, note });
    }
    return json({ ok: false, message: "Unknown action" }, 400);
  } catch (e) {
    return json({ ok: false, message: "Something went wrong: " + String((e as Error).message || e).slice(0, 160) }, 500);
  }
});
