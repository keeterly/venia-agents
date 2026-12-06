import webpush from 'web-push';
import { VENIA_ORIGINS } from './_shared/origins.js';
import { signedInFounder } from './_shared/signed-in.js';
import { MODEL, replyText, emptyReason } from './_shared/anthropic-reply.js';

// The same ceiling claude.js settled on for Opus 5: its adaptive thinking
// counts against max_tokens, so the budget has to hold the thinking AND the
// answer. Each round of a paused server-tool turn gets its own budget.
const CHAT_MAX_TOKENS = 16384;

// CFO CHAT, CLOUD-SIDE. A streaming reply over a flaky phone connection dies
// mid-generation and surfaces as 504s / "no connection" — so when the direct
// path fails, the app queues the SAME turn here instead. This is a
// "-background" function: Netlify answers 202 instantly and gives the work up
// to 15 minutes, so the founder can pocket the phone or close the app; the
// reply lands in the job row and a push says it's ready.
// Write-back is the same secret-scoped RPC as the other workers — no
// service-role key anywhere.
const SB_URL = 'https://unxfaeqjskzzmhyrekqx.supabase.co';
const SB_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVueGZhZXFqc2t6em1oeXJla3F4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc4NDgxMTQsImV4cCI6MjA5MzQyNDExNH0.tqKiJJZE9iz29g9hIscLeMir4PhBMeTU8fbI04eC6xY';

// Live addresses plus this site's own preview deploys — see _shared/origins.js.
const ALLOWED_ORIGINS = VENIA_ORIGINS;
function originAllowed(req) {
  const o = req.headers.get('origin');
  if (o) return ALLOWED_ORIGINS.has(o);
  const site = (req.headers.get('sec-fetch-site') || '').toLowerCase();
  return site === 'same-origin' || site === 'same-site';
}
async function complete(id, secret, status, result) {
  try {
    await fetch(SB_URL + '/rest/v1/rpc/venia_complete_agent_job', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SB_ANON, Authorization: 'Bearer ' + SB_ANON },
      body: JSON.stringify({ p_id: id, p_secret: secret, p_status: status, p_result: result }),
    });
  } catch (_) { /* the client's stale sweep is the backstop */ }
}

export default async (req) => {
  if (req.method !== 'POST') return new Response('', { status: 405 });
  if (!originAllowed(req)) return new Response('', { status: 403 });

  // Enforce-if-configured, like the Claude relay: the phone's fetch wrapper
  // attaches the access code automatically.
  const gateHash = (process.env.VENIA_GATE_HASH || process.env.STRIPE_GATE_HASH || '').toLowerCase();
  if (gateHash) {
    const sent = req.headers.get('x-venia-code') || '';
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sent));
    const hex = Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    if (!(sent && hex === gateHash) && !(await signedInFounder(req))) return new Response('', { status: 401 });
  }

  let p;
  try { p = JSON.parse(await req.text()); } catch (_) { return new Response('', { status: 400 }); }
  const { id, secret, system, messages } = p || {};
  if (!id || !secret || !Array.isArray(messages) || !messages.length) return new Response('', { status: 400 });
  const pushSubs = Array.isArray(p.push) ? p.push.slice(0, 12) : [];

  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) { await complete(id, secret, 'error', 'ANTHROPIC_API_KEY is not set'); return new Response('', { status: 500 }); }

  // System arrives as the same array of blocks the app sends its relay;
  // messages carry the chat history including the new user turn.
  const sysBlocks = (Array.isArray(system) ? system : [system])
    .filter((s) => s && String(s).trim())
    .map((s) => ({ type: 'text', text: String(s).slice(0, 100000) }));
  // NORMALIZE the conversation before it reaches the API. A history that
  // begins with an assistant turn, carries two of the same role in a row, or
  // ends on an assistant turn is rejected outright ("does not support
  // assistant message prefill"), losing the founder's question. The client can
  // legitimately produce any of those — a failed turn that never got its
  // reply, two questions sent before the first came back, a reply applied on
  // the other phone — so the worker repairs the shape rather than trusting it.
  const raw = messages.slice(-40).map((m) => {
    const role = m && m.role === 'assistant' ? 'assistant' : 'user';
    // A user turn can carry content BLOCKS (text + image) when a screenshot
    // rode the send. String() on those yields "[object Object]" — the picture
    // is thrown away and the model is handed nonsense — so blocks pass through.
    if (m && Array.isArray(m.content)) {
      const blocks = m.content
        .filter((b) => b && (b.type === 'text' || b.type === 'image'))
        .slice(0, 12);
      return blocks.length ? { role, content: blocks } : null;
    }
    const t = String((m && m.content) || '').trim().slice(0, 40000);
    return t ? { role, content: t } : null;
  }).filter(Boolean);
  const asBlocks = (c) => (Array.isArray(c) ? c : [{ type: 'text', text: c }]);
  const msgs = [];
  raw.forEach((m) => {
    if (!msgs.length && m.role !== 'user') return;              // must open on a user turn
    const last = msgs[msgs.length - 1];
    if (last && last.role === m.role) {                         // no doubles
      if (Array.isArray(last.content) || Array.isArray(m.content)) {
        last.content = asBlocks(last.content).concat(asBlocks(m.content));
      } else last.content += '\n\n' + m.content;
      return;
    }
    msgs.push(m);
  });
  while (msgs.length && msgs[msgs.length - 1].role !== 'user') msgs.pop();   // must close on a user turn
  if (!msgs.length) { await complete(id, secret, 'error', 'no usable conversation to send'); return new Response('', { status: 200 }); }

  // WEB SEARCH IN THE DOCK. Asked to check a buyer list store by store, the
  // dock answered — correctly — that it had no live browser: the tool was
  // wired into Brainstorm's delegation and into the background worker, and
  // never into the conversation the founders actually work in. Validating a
  // stale contact is exactly the job that needs it, and it is the job that was
  // being asked for.
  //
  // The model decides whether to search; max_uses caps what one turn can spend.
  // $10 per 1,000 searches -- a cent each, errors unbilled. Six was set before
  // that price was known and is two or three stores; multi-entity research
  // routinely wants ten or more.
  // Search finds the page; fetch reads it. Fetch only opens URLs already in the
  // conversation, so the search results are what make it reachable.
  const searchTool = (v) => (v === 'web_search_20260209'
    ? [{ type: v, name: 'web_search', max_uses: 20 },
       { type: 'web_fetch_20260209', name: 'web_fetch', max_uses: 10,
         max_content_tokens: 20000, citations: { enabled: true } }]
    : [{ type: v, name: 'web_search', max_uses: 20 }]);
  // THE SAVE IS A TOOL CALL. A cloud turn was the worst place to lose one: the
  // founder closes the app, comes back to a paragraph saying the stores were
  // filed, and nothing was written. The tool rides on every attempt including
  // the no-search fallback, and the call is converted back into the fenced
  // block the client has always parsed, so nothing downstream changes.
  const VENIA_ACTION_TOOL = {
    name: 'venia_action',
    description: 'Write a change into the VENIA workspace. This is the ONLY thing that saves anything \u2014 '
      + 'buyers, corrections, outreach, styles, vendors, plans, handoffs. Saying you saved, filed, added or '
      + 'updated something WITHOUT calling this tool saves nothing at all. Pass the action object exactly as '
      + 'shown in the example for that action type in your instructions: "type" plus every other field that '
      + 'example carries. Call it once, alongside your one-sentence reply. Do not call it for research, '
      + 'analysis, drafting or advice \u2014 only when a record should actually change.',
    input_schema: {
      type: 'object',
      properties: {
        type: { type: 'string', description: 'The action type, exactly as named in your instructions (add_buyers, update_buyers, log_outreach, handoff, \u2026).' },
      },
      required: ['type'],
      additionalProperties: true,
    },
  };
  const post = (body) => fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify(body),
  });
  // Every URL the answer actually rested on, in the order they were cited.
  // A contact filed off a web search is only worth having if the founder can
  // see where it came from — an invented email address is worse than a blank
  // one, because it looks like progress.
  const sourcesOf = (blocks) => {
    const seen = new Set(), out = [];
    (blocks || []).forEach((b) => {
      if (!b || b.type !== 'text') return;
      (b.citations || []).forEach((c) => {
        const u = c && (c.url || c.source);
        if (!u || seen.has(u)) return;
        seen.add(u);
        out.push({ url: u, title: String((c && c.title) || '').slice(0, 90) });
      });
    });
    return out;
  };
  // A FAILED SEARCH RETURNS HTTP 200. Anthropic's server tools do not raise:
  // an error comes back as a web_search_tool_result whose `content` is a single
  // error OBJECT, where a success is a LIST of results. So the fallback ladder
  // below never fires on these -- the request "succeeded" -- and the model is
  // left looking at an error block and guessing what it means out loud. It
  // guessed "hit a hard usage limit", which may or may not be what happened.
  // Read the code and say it.
  const SEARCH_WHY = {
    max_uses_exceeded: 'the per-turn search limit was reached — ask for fewer stores at a time',
    too_many_requests: 'Anthropic is rate limiting web search right now — try again shortly',
    unavailable: 'web search hit an internal error at Anthropic — not your account, worth one retry',
    invalid_tool_input: 'that search query was rejected as malformed',
    request_too_large: 'that search request was too large to send',
    query_too_long: 'that search query was too long — ask for one store at a time',
  };
  const searchErrors = (blocks) => {
    const out = [];
    (blocks || []).forEach((b) => {
      if (!b || (b.type !== 'web_search_tool_result' && b.type !== 'web_fetch_tool_result')) return;
      const c = b.content;
      // NOT BY SHAPE. "Content is not a list" is a sound reading of web_search,
      // where a successful search IS a list, and a wrong one for web_fetch,
      // where a SUCCESSFUL fetch is an object — so every page actually opened
      // was reported as a failed search, with code "unknown" because a success
      // carries no error_code. An error announces itself: read the signal.
      if (!c || Array.isArray(c)) return;
      if (!c.error_code && !/_error$/.test(String(c.type || ''))) return;
      const kind = b.type === 'web_fetch_tool_result' ? 'fetch' : 'search';
      const code = kind + ':' + String(c.error_code || 'unknown');
      if (out.indexOf(code) < 0) out.push(code);
    });
    return out;
  };
  const attempt = async (tools) => {
    const body = { model: MODEL, max_tokens: CHAT_MAX_TOKENS, system: sysBlocks, messages: msgs.slice() };
    body.tools = (tools || []).concat([VENIA_ACTION_TOOL]);
    let text = '', sources = [], rounds = 0, actionJson = '', last = null;
    const errs = [];
    while (rounds++ < 4) {
      const r = await post(body);
      if (!r.ok) {
        let d = 'HTTP ' + r.status;
        try { const e = await r.json(); if (e && e.error && e.error.message) d = e.error.message; } catch (_) {}
        throw new Error(d);
      }
      const data = await r.json();
      last = data;
      const blocks = data.content || [];
      text += (text ? '\n' : '') + replyText(data);
      sources = sources.concat(sourcesOf(blocks));
      searchErrors(blocks).forEach((c) => { if (errs.indexOf(c) < 0) errs.push(c); });
      const tb = blocks.filter((b) => b && b.type === 'tool_use' && b.name === 'venia_action')[0];
      if (tb && !actionJson) { try { actionJson = JSON.stringify(tb.input == null ? {} : tb.input); } catch (_) {} }
      // A server-tool turn can run long enough that the API hands it back
      // paused rather than finished. Continuing is the whole answer arriving;
      // stopping here would truncate mid-search and read as a short reply.
      if (data.stop_reason !== 'pause_turn') break;
      body.messages = body.messages.concat([{ role: 'assistant', content: blocks }]);
    }
    text = text.trim();
    // A turn that is nothing but a save is a complete turn, not an empty reply.
    // And when there is neither, say why — out of room or declined — rather
    // than a bare "empty reply" nobody can act on.
    if (!text && !actionJson) throw new Error(emptyReason(last, CHAT_MAX_TOKENS));
    // Say which wall, in the reply, so the founder is not relying on the model's
    // reading of an error block it was never given the vocabulary for.
    if (errs.length) {
      const kinds = [...new Set(errs.map((t) => String(t).split(':')[0]))]
        .map((k) => (k === 'fetch' ? 'A PAGE COULD NOT BE OPENED' : 'WEB SEARCH DID NOT RUN'));
      text += '\n\n\u26a0 ' + [...new Set(kinds)].join(' AND ') + ' (' + errs.join(', ') + ')'
        + errs.map((t) => {
            const c = String(t).split(':')[1] || String(t);
            return '\n\u2014 ' + (SEARCH_WHY[c] || 'an error code this app does not recognise (' + c
              + ') \u2014 the answer above may rest on less than it looks.');
          }).join('');
    }
    if (sources.length) {
      const seen = new Set();
      const lines = sources.filter((s2) => !seen.has(s2.url) && seen.add(s2.url)).slice(0, 12)
        .map((s2) => '- ' + (s2.title ? s2.title + ' — ' : '') + s2.url);
      text += '\n\nSOURCES\n' + lines.join('\n');
    }
    // LAST: a block cut off part-way through leaves its fence open on purpose,
    // so the client salvages what landed and warns about the tail. Anything
    // appended after it would be swallowed into the JSON.
    if (actionJson && !/```venia:action/.test(text)) {
      let closed = false;
      try { const o = JSON.parse(actionJson); closed = !!(o && typeof o === 'object' && !Array.isArray(o)); } catch (_) {}
      text += '\n\n```venia:action\n' + actionJson + (closed ? '\n```' : '');
    }
    return text;
  };

  try {
    let text = null;
    try { text = await attempt(searchTool('web_search_20260209')); }
    catch (e1) {
      try { text = await attempt(searchTool('web_search_20250305')); }
      catch (e2) { text = await attempt(null); }   // no search rather than no answer
    }
    await complete(id, secret, 'done', text);
    // WHO TO PUSH IS THE SERVER'S QUESTION, NOT THE BROWSER'S. This used to
    // send only to the list the client attached, read from venia_push_subs in
    // the page. That read is behind RLS and every failure of it was swallowed
    // — not signed in yet, a transient error, a tab that never authenticated —
    // and an empty list means no push, silently. The scheduled digest has
    // always fetched its own subscribers through the secret-scoped RPC; this
    // now does the same, and falls back to the client's list only if that
    // fetch fails outright.
    let subs = [];
    if (process.env.VENIA_DIGEST_SECRET) {
      try {
        const sr = await fetch(SB_URL + '/rest/v1/rpc/venia_digest_fetch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: SB_ANON, Authorization: 'Bearer ' + SB_ANON },
          body: JSON.stringify({ p_secret: process.env.VENIA_DIGEST_SECRET }),
        });
        const sp = await sr.json();
        if (sp && !sp.error && Array.isArray(sp.subs)) subs = sp.subs;
      } catch (_) { /* fall through to the client's list */ }
    }
    if (!subs.length) subs = pushSubs;
    subs = subs.slice(0, 12);
    if (subs.length && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_PUBLIC_KEY) {
      try {
        webpush.setVapidDetails('mailto:keeter@veniacollection.com', process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
        // Whoever asked is who replies — a dock turn from Nigma must not push
        // as "Your CFO". The caller names it; the CFO's wording is the default.
        const n = (p && p.note) || {};
        const note = JSON.stringify({
          title: String(n.title || 'Your CFO replied').slice(0, 80),
          body: String(n.body || 'The answer is waiting in the Eni dock.').slice(0, 160),
          tag: String(n.tag || 'venia-cfo-chat').slice(0, 60),
        });
        // An expired subscription answers 404/410 and then sits in the table
        // forever, quietly consuming one of the twelve slots. Drop those.
        const out = await Promise.allSettled(subs.map((sb) => webpush.sendNotification(sb, note)));
        const dead = out.map((r, i) => (r.status === 'rejected'
          && (r.reason && (r.reason.statusCode === 404 || r.reason.statusCode === 410)) ? subs[i] : null)).filter(Boolean);
        for (const sb of dead) {
          try {
            await fetch(SB_URL + '/rest/v1/rpc/venia_push_sub_drop', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', apikey: SB_ANON, Authorization: 'Bearer ' + SB_ANON },
              body: JSON.stringify({ p_secret: process.env.VENIA_DIGEST_SECRET || '', p_endpoint: sb && sb.endpoint }),
            });
          } catch (_) {}
        }
      } catch (_) {}
    }
    return new Response('', { status: 200 });
  } catch (e) {
    await complete(id, secret, 'error', String((e && e.message) || 'cloud run failed'));
    return new Response('', { status: 200 });
  }
};
