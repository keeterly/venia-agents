import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

// Boards (Build 965): render a fabric onto a sketch. The person selects a
// sketch (a photo, a CLO view or lines drawn on the board) and one or two
// swatches; this asks Google's Gemini image model for pictures of that garment
// made in that fabric and hands them back. Boards puts them on the board.
//
// POST {boardId, sketch:{mime,data,width,height}, swatches:[{mime,data,name}],
//       words, variants}  with the person's own session.
// - Only someone who can edit that board (venia_board_role = owner | edit).
// - The Gemini key lives in Supabase Vault (coreOS keys, Build 968) or this
//   function's secrets (GEMINI_API_KEY), never in a browser. Without it
//   the answer says so and nothing is spent.
// - Every picture asked for is logged in venia_board_renders with its cost,
//   and the month's total may not pass the workspace limit (Build 966,
//   venia_board_render_cap, $20 when unset).
// - Nothing is stored here; the pictures go back to Boards.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function json(o: unknown, status = 200) {
  return new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

// Google's prices per picture made (Gemini API pricing page, Oct 2026), and
// a little for the pictures sent in. Unknown models count as the dearest.
const PRICE: Record<string, Record<string, number>> = {
  "gemini-nano-banana-2.1": { "1K": 0.0336, "2K": 0.0504 },
  "gemini-3.1-flash-image": { "1K": 0.067, "2K": 0.101 },
};
const INPUT = 0.002;
const RATIOS = ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9"];
function ratioFor(w: number, h: number) {
  if (!(w > 0 && h > 0)) return "4:5";
  const r = w / h;
  let best = "4:5", d = Infinity;
  for (const s of RATIOS) { const [a, b] = s.split(":").map(Number); const x = Math.abs(Math.log(r / (a / b))); if (x < d) { d = x; best = s; } }
  return best;
}
const okMime = (m: string) => m === "image/jpeg" || m === "image/png" || m === "image/webp";
const clean = (s: unknown, n: number) => String(s || "").replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, n);

function prompt(names: string[], words: string) {
  const fab = names.length > 1
    ? `Image 2 is the main fabric${names[0] ? ` (${names[0]})` : ""}. Image 3 is a second fabric${names[1] ? ` (${names[1]})` : ""}: use it only where a contrast fabric belongs, such as lining, collar, cuffs, trim or panels the design shows as different.`
    : `Image 2 is the fabric${names[0] ? ` (${names[0]})` : ""}.`;
  return [
    "Image 1 is a garment design: a sketch, a flat, a photo or a 3D render.",
    fab,
    "Make a picture of the garment from image 1 made in that fabric.",
    "Keep the garment exactly as designed: the same silhouette, proportions, length, seams, pockets, closures, details and viewpoint as image 1. Do not redesign it.",
    "Reproduce the fabric faithfully: its colour, weave or knit, print or pattern at a realistic scale for a garment, its texture, sheen and how it drapes and folds.",
    "Photorealistic product picture, the garment alone on a plain light warm grey background, soft even studio light. No people, faces, logos, labels or text, and no other garments.",
    words ? `The designer's notes: ${words}` : "",
  ].filter(Boolean).join("\n");
}

async function one(key: string, model: string, size: string, ratio: string, text: string, parts: unknown[]) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1/models/${model}:generateContent`, {
    method: "POST",
    signal: AbortSignal.timeout(120000),
    headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text }, ...parts] }],
      generationConfig: { responseModalities: ["TEXT", "IMAGE"], imageConfig: { aspectRatio: ratio, imageSize: size } },
    }),
  });
  const body = await r.json().catch(() => null);
  if (!r.ok) {
    const msg = String((body && body.error && body.error.message) || r.statusText || "error").slice(0, 300);
    return { ok: false, status: r.status, message: msg };
  }
  const got = ((body && body.candidates && body.candidates[0] && body.candidates[0].content && body.candidates[0].content.parts) || [])
    .filter((p: any) => !p.thought && (p.inlineData || p.inline_data))
    .map((p: any) => p.inlineData || p.inline_data);
  const img = got[got.length - 1];
  if (!img || !img.data) {
    const why = String((body && body.candidates && body.candidates[0] && body.candidates[0].finishReason) || "no picture came back");
    return { ok: false, status: 200, message: why };
  }
  return { ok: true, mime: String(img.mimeType || img.mime_type || "image/png"), data: String(img.data) };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ok: false, message: "POST only" }, 405);
  try {
    const b = await req.json().catch(() => null);
    if (!b) return json({ ok: false, message: "Nothing was sent." }, 400);
    const boardId = clean(b.boardId, 80);
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(boardId)) return json({ ok: false, message: "Which board?" }, 400);

    const auth = req.headers.get("Authorization") || "";
    const URL_ = Deno.env.get("SUPABASE_URL")!;
    const asUser = createClient(URL_, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false }, global: { headers: { Authorization: auth } } });
    const { data: u } = await asUser.auth.getUser();
    const email = String((u && u.user && u.user.email) || "").toLowerCase();
    if (!email) return json({ ok: false, reason: "signin", message: "Sign in first." }, 401);
    const { data: role } = await asUser.rpc("venia_board_role", { bid: boardId });
    if (role !== "owner" && role !== "edit") return json({ ok: false, reason: "role", message: "You can look at this board but not add to it." }, 403);

    // Build 968: the key the coreOS owner saved in Settings > Connections
    // (Supabase Vault) first, then the older function secret.
    const svc = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const { data: vaultKey } = await svc.rpc("venia_platform_key_get", { n: "gemini" });
    const key = String(vaultKey || Deno.env.get("GEMINI_API_KEY") || "").trim();
    if (!key) return json({ ok: false, reason: "nokey", message: "Rendering isn’t switched on yet. The coreOS owner adds the Gemini key in Settings › Connections." });

    const sk = b.sketch || {};
    const sw = Array.isArray(b.swatches) ? b.swatches.slice(0, 2) : [];
    if (!okMime(String(sk.mime)) || !sk.data || !sw.length || sw.some((s: any) => !okMime(String(s && s.mime)) || !s.data)) {
      return json({ ok: false, message: "Select a sketch and a swatch." }, 400);
    }
    const bytes = String(sk.data).length + sw.reduce((a: number, s: any) => a + String(s.data).length, 0);
    if (bytes > 9_000_000) return json({ ok: false, message: "The pictures are too big to send." }, 413);
    const variants = Math.max(1, Math.min(2, Number(b.variants) || 2));
    const model = Deno.env.get("GEMINI_IMAGE_MODEL") || "gemini-nano-banana-2.1";
    const size = Deno.env.get("GEMINI_IMAGE_SIZE") === "1K" ? "1K" : "2K";
    const each = ((PRICE[model] && PRICE[model][size]) || 0.15) + INPUT;

    const { data: month } = await asUser.rpc("venia_board_render_month");
    const spent = Number((month && month.spent) || 0), cap = Number((month && month.cap) ?? 20);
    if (spent + each * variants > cap + 1e-9) {
      return json({ ok: false, reason: "cap", spent, cap,
        message: `This month’s render limit of $${cap.toFixed(2)} is reached ($${spent.toFixed(2)} used).` });
    }

    const names = sw.map((s: any) => clean(s.name, 80));
    const text = prompt(names, clean(b.words, 400));
    const parts = [sk, ...sw].map((p: any) => ({ inline_data: { mime_type: String(p.mime), data: String(p.data) } }));
    const ratio = ratioFor(Number(sk.width), Number(sk.height));

    // Each picture is logged before it is asked for, at its price, and kept
    // at that price only if a picture came back.
    const rows: string[] = [];
    for (let i = 0; i < variants; i++) {
      const { data: row } = await svc.from("venia_board_renders").insert({ board_id: boardId, actor: email, model, size, images: 1, cost_usd: each, ok: false, note: "asked" }).select("id").single();
      rows.push(row ? row.id : "");
    }
    const results = await Promise.all(rows.map(() => one(key, model, size, ratio, text, parts).catch((e) => ({ ok: false, status: 0, message: String(e && e.message || e).slice(0, 200) }))));
    const images: { mime: string; data: string }[] = [];
    await Promise.all(results.map((r: any, i) => {
      if (r.ok) images.push({ mime: r.mime, data: r.data });
      return rows[i] ? svc.from("venia_board_renders").update(r.ok ? { ok: true, note: null } : { ok: false, cost_usd: 0, note: String(r.message || "").slice(0, 300) }).eq("id", rows[i]) : null;
    }));
    const used = spent + each * images.length;
    if (!images.length) {
      const r0: any = results[0] || {};
      const keyBad = r0.status === 400 && /api key/i.test(r0.message || "") || r0.status === 401 || r0.status === 403;
      return json({ ok: false, reason: keyBad ? "key" : "google", spent: used, cap,
        message: keyBad ? "Google didn’t accept the Gemini key. The coreOS owner can check it in Settings › Connections." : "Google didn’t send a picture back (" + (r0.message || "no reason given") + "). Nothing was charged for it." });
    }
    return json({ ok: true, model, size, images, each, spent: used, cap, prompt: text });
  } catch (e) {
    return json({ ok: false, message: "The render didn’t work: " + String((e as Error)?.message || e).slice(0, 200) }, 500);
  }
});
