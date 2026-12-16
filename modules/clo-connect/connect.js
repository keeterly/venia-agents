import { renderReview } from './review.js?v=1041';

const element = id => document.getElementById(id);
const ui = Object.fromEntries(['status', 'signin', 'workspace', 'company', 'pair', 'code', 'search',
  'destination-picker', 'destination', 'style', 'style-fields', 'test-destination', 'approve', 'refresh', 'more', 'count', 'find-upload', 'scope', 'get-archive', 'library-help',
  'revisions-heading', 'revisions', 'review', 'review-body', 'stamp', 'revision-title', 'close-review', 'mode',
  'computers', 'connect', 'connect-code', 'connect-approve', 'computers-list', 'computer-rows', 'asks', 'ask-rows'].map(id => [id, element(id)]));
const params = new URLSearchParams(location.search);
const embedded = params.get('embed');
// Build 954: 'page' is Product's 3D page; 'module' stays for older links.
const moduleView = embedded === 'module' || embedded === 'page';
const inShell = moduleView && window.parent !== window && window.frameElement?.dataset.cloFrame === '1';
const library = params.get('library') === '1';
let uploads = [], scope = 'all', visibleCount = 30, libOnly = library;
const device = location.hash.slice(1);
const pairing = !embedded && !params.has('style') && /^[a-f0-9]{64}$/.test(device);
const testOnly = /^deploy-preview-\d+--[^.]+\.netlify\.app$/i.test(location.hostname);
const bucket = 'venia-clo-connect';
const requestedWorkspace = new URLSearchParams(location.search).get('workspace');
const requestedStyle = new URLSearchParams(location.search).get('style');
let requestedRevision = new URLSearchParams(location.search).get('revision');
let activeReview, versionNo = new Map();
let sb, workspaces = [], styles = [], connected = false, loading = 0;

function status(message) { ui.status.textContent = message; }
// Build 1008: inside a product (embed=style) the frame is as tall as what it
// shows, so nothing scrolls inside a box; opening a version brings it into view.
const toHost = msg => { try { if (window.parent !== window) window.parent.postMessage(Object.assign({ cloFrame: true }, msg), location.origin); } catch { /* no host */ } };
if (embedded === 'style' || params.has('style')) {
  let lastH = 0;
  const sendH = () => { const h = Math.ceil(document.documentElement.getBoundingClientRect().height); if (Math.abs(h - lastH) > 1) { lastH = h; toHost({ height: h }); } };
  try { new ResizeObserver(sendH).observe(document.documentElement); } catch { /* old browser keeps the fixed height */ }
  window.addEventListener('load', sendH);
}
function value(result) {
  if (result.error) throw result.error;
  return result.data;
}
function options(select, items, placeholder) {
  select.replaceChildren(new Option(placeholder, ''), ...items.map(row => new Option(row.label, row.id)));
}

function filterStyles() {
  const selected = ui.style.value;
  const query = ui.search.value.trim().toLowerCase();
  const matches = styles.filter(style => style.label.toLowerCase().includes(query));
  options(ui.style, matches, matches.length ? 'Choose a style' : 'No matching styles');
  if (matches.some(row => row.id === selected)) ui.style.value = selected;
  ui.approve.disabled = useStyle() && !ui.style.value;
}

async function download(item, button) {
  button.disabled = true;
  try {
    const result = value(await sb.storage.from(bucket).createSignedUrl(item.object_path, 60, {
      download: 'clo-' + item.id + '.zip',
    }));
    const link = document.createElement('a');
    link.href = result.signedUrl;
    link.rel = 'noreferrer';
    link.click();
  } catch {
    status('This archive is unavailable. Refresh the revision list and try again.');
  } finally {
    button.disabled = false;
  }
}

function closeReview() {
  activeReview?.abort();
  activeReview = null;
  ui.review.hidden = true;
  ui['get-archive'].onclick = null;
  ui['review-body'].replaceChildren();
}

async function review(item) {
  closeReview();
  activeReview = new AbortController();
  const { signal } = activeReview;
  const body = ui['review-body'];
  ui.review.hidden = false;
  ui['get-archive'].onclick = () => download(item, ui['get-archive']);
  ui.stamp.textContent = 'From CLO · ' + when(item.created_at);   // Build 989: no code to decode
  ui['revision-title'].textContent = nameOf(item) + (versionNo.has(item.id) ? ' · Version ' + versionNo.get(item.id) : '');
  body.textContent = 'Opening this version…';
  ui.review.focus({ preventScroll: true });
  ui.review.scrollIntoView({ block: 'start' });
  toHost({ reveal: true });
  try {
    const blob = value(await sb.storage.from(bucket).download(item.object_path, {}, { signal, cache: 'no-store' }));
    if (signal.aborted) return;
    if (blob.size !== Number(item.bytes)) throw new Error('Size mismatch');
    await renderReview(body, blob, signal, item, ui.company.value);
  } catch {
    if (!signal.aborted) {
      body.textContent = 'This version could not be shown. Refresh, or download it to look at the files.';
    }
  }
}

ui['close-review'].addEventListener('click', closeReview);
async function listUploads(workspace, request) {
  const result = [];
  const pageSize = 200;
  for (;;) {
    let query = sb.from('venia_clo_revisions').select('id,style_id,style_name,object_path,bytes,created_at')
      .eq('workspace_id', workspace);
    if (requestedStyle) query = query.eq('style_id', requestedStyle);
    else if (!moduleView && testOnly) query = query.is('style_id', null);
    const page = value(await query.order('created_at', { ascending: false }).order('id', { ascending: false })
      .range(result.length, result.length + pageSize - 1));
    if (request !== loading) return [];
    result.push(...page);
    if (page.length < pageSize) break;
  }
  return result;
}

// Build 955: one word for one thing. Each send from CLO is a "version";
// one with no product is "Not linked yet".
function nameOf(row) { return row.style_id == null ? 'Not linked yet' : row.style_name; }
// Build 988: "Dec 15, 9:22 AM", with the year only when it isn't this year.
function when(at) {
  const d = new Date(at), now = new Date();
  const o = { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' };
  if (d.getFullYear() !== now.getFullYear()) o.year = 'numeric';
  return d.toLocaleString('en-US', o);
}

function paintUploads() {
  const term = ui['find-upload'].value.trim().toLowerCase();
  const matches = uploads.filter(row =>
    (scope === 'all' || (scope === 'test') === (row.style_id == null)) &&
    [nameOf(row), row.style_id, row.id].some(field => field?.toLowerCase().includes(term)));
  ui.count.textContent = matches.length + (matches.length === 1 ? ' version' : ' versions');
  ui.more.hidden = matches.length <= visibleCount;
  ui.revisions.replaceChildren();
  // Build 1021: a product's versions count up from its first, so "Version 3"
  // means the same garment everywhere it shows.
  const number = versionNo = new Map(), seen = new Map();
  for (const row of [...uploads].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))) {
    if (row.style_id == null) continue;
    const n = (seen.get(row.style_id) || 0) + 1;
    seen.set(row.style_id, n);
    number.set(row.id, n);
  }
  for (const row of matches.slice(0, visibleCount)) {
    const item = document.createElement('li');
    const label = document.createElement('button');
    label.className = 'vn-row';
    const info = document.createElement('span');
    // Build 988: a version reads as when it came from CLO, then what it is
    // for (its product, or Not linked yet) and its size. No code to decode.
    const title = document.createElement('strong');
    title.textContent = (number.has(row.id) ? 'Version ' + number.get(row.id) + ' · ' : '') + when(row.created_at);
    const date = document.createElement('small');
    // Build 1008: on a product's own 3D, every version is that product's.
    date.textContent = (requestedStyle ? [(row.bytes / 1048576).toFixed(1) + ' MB'] : [nameOf(row), (row.bytes / 1048576).toFixed(1) + ' MB']).join(' · ');
    info.append(title, date);
    const chevron = document.createElement('span');
    chevron.className = 'vn-chev';
    chevron.textContent = '›';
    chevron.setAttribute('aria-hidden', 'true');
    label.append(info, chevron);
    label.addEventListener('click', () => review(row));
    item.append(label);
    // Build 988: one action a row. Tapping a version opens it, with Download
    // there; CLO's own library keeps its Get for CLO button.
    if (library) {
      const button = document.createElement('button');
      button.textContent = 'Get for CLO';
      button.addEventListener('click', () => download(row, button));
      button.className = 'vn-btn';
      item.append(button);
    }
    ui.revisions.append(item);
  }
  if (!matches.length) {
    const empty = document.createElement('li');
    empty.textContent = uploads.length ? 'No matching versions.' : requestedStyle ?
      'No 3D versions yet. In CLO, send one and pick this product.' : 'Nothing sent from CLO yet. Get the plug-in to start.';
    ui.revisions.append(empty);
  }
}

ui.more.onclick = () => { visibleCount += 30; paintUploads(); };
ui['find-upload'].oninput = () => { visibleCount = 30; paintUploads(); };
for (const button of ui.scope.children) button.onclick = () => {
  closeReview();
  for (const option of ui.scope.children) option.setAttribute('aria-pressed', String(option === button));
  scope = button.dataset.scope;
  visibleCount = 30;
  paintUploads();
};

// Mirror the OS subscription check for the picker. The approval and publish
// RPCs independently enforce this permission, including after pairing.
async function liveTargets(workspace) {
  try {
    const rows = value(await sb.from('venia_entitlements').select('status,until')
      .eq('tenant_id', workspace).eq('module', 'clo-connect-live'));
    const today = new Date().toISOString().slice(0, 10);
    if (rows.some(row => ['on', 'trial'].includes(row.status) && (!row.until || row.until >= today))) {
      return value(await sb.rpc('venia_clo_styles', { t: workspace }));
    }
  } catch { /* Missing permissions or an offline catalog leave only private tests. */ }
  return [];
}

function useStyle() {
  return !libOnly && !testOnly && styles.length > 0 && ui.destination.value === 'style';
}

function showDestination() {
  const live = useStyle();
  ui['style-fields'].hidden = !live;
  ui['test-destination'].hidden = libOnly || live;
  ui.approve.textContent = 'Approve';
  ui.approve.disabled = live && !ui.style.value;
}
ui.destination.addEventListener('change', showDestination);

async function loadWorkspace() {
  closeReview();
  const workspace = workspaces.find(item => item.id === ui.company.value);
  const request = ++loading;
  ui.pair.hidden = true;
  ui.computers.hidden = true;
  uploads = [];
  visibleCount = 30;
  ui.count.textContent = '';
  ui.more.hidden = true;
  ui.revisions.replaceChildren();
  if (!workspace) return;
  status('Loading workspace…');
  // Build 956: one approval lets CLO both send and browse. Someone who can
  // only view Product approves browsing alone.
  libOnly = library || !workspace.can_publish;
  const canPair = pairing && !connected;
  explainPair();
  try {
    const [rows, targets] = await Promise.all([
      listUploads(workspace.id, request),
      canPair && !testOnly && !libOnly ? liveTargets(workspace.id) : [],
    ]);
    if (request !== loading) return;
    uploads = rows;
    paintUploads();
    if (requestedRevision && workspace.id === requestedWorkspace) {
      const row = rows.find(item => item.id === requestedRevision);
      requestedRevision = null;
      if (!row) throw new Error('Revision unavailable');
      review(row);
    }
    styles = targets.map(row => ({ id: row.id, label: [row.code, row.name].filter(Boolean).join(' · ') }));
    ui.search.value = '';
    ui.destination.value = 'test';
    ui['destination-picker'].hidden = !styles.length;
    ui.style.value = '';
    filterStyles();
    showDestination();
    ui.pair.hidden = !canPair;
    status(connected ? approvedMessage() : '');
    showComputers(workspace, request);
    showAsks(workspace, request);
  } catch {
    if (request === loading) status('Could not load this workspace or revision. Refresh to retry.');
  }
}

ui.company.addEventListener('change', loadWorkspace);
ui.refresh.addEventListener('click', loadWorkspace);
// Build 1042: coming back to coreOS from CLO shows a new product it just asked for.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  const workspace = workspaces.find(item => item.id === ui.company.value);
  if (workspace) showAsks(workspace, loading);
});
ui.search.addEventListener('input', filterStyles);
ui.style.addEventListener('change', () => { ui.approve.disabled = useStyle() && !ui.style.value; });
function approvedMessage() {
  return libOnly ? 'Approved. Return to CLO and choose Open library.' :
    'Approved. Return to CLO. For 30 minutes it can send this garment and browse your products.';
}
function explainPair() {
  if (!pairing) return;
  ui.pair.querySelector('h2').textContent = libOnly ? 'Let CLO see your products?' : 'Connect CLO';
  ui.pair.querySelector('p').textContent = libOnly
    ? 'Check this code matches CLO. For 30 minutes CLO can search your products and download their 3D versions. It can\u2019t send anything.'
    : 'Check this code matches CLO. For 30 minutes CLO can send one garment here and browse your products.';
}
async function approveLibrary(workspace, dev = device) {
  const session = value(await sb.auth.getSession()).session;
  const response = await fetch('/.netlify/functions/clo-library', {
    method: 'POST', headers: { Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'approve', workspace, device: dev }),
  });
  if (response.status === 503) throw new Error('Browsing products from CLO is unavailable on this site. Use Add from Downloads in CLO.');
  if (!response.ok || !(await response.json()).approved) throw new Error('Could not approve. Start again from CLO.');
}

// Build 1018: CLO shows a code; typing it here connects that computer for
// 24 hours. Codes are typed, never listed, so nobody can approve a CLO they
// can't see.
function computerTime(at) {
  const d = new Date(at);
  const today = d.toDateString() === new Date().toDateString();
  return d.toLocaleString([], today ? { hour: 'numeric', minute: '2-digit' } : { weekday: 'short', hour: 'numeric', minute: '2-digit' });
}
async function showComputers(workspace, request) {
  const can = workspace && workspace.can_publish && !library && !requestedStyle && embedded !== 'style' && !pairing && !testOnly;
  ui.computers.hidden = !can;
  if (!can) return;
  let rows = [];
  try { rows = value(await sb.rpc('venia_clo_computers', { workspace: workspace.id })) || []; }
  catch { rows = []; }
  if (request !== loading) return;
  ui['computer-rows'].replaceChildren(...rows.map(row => {
    const li = document.createElement('li');
    const text = document.createElement('div');
    const name = document.createElement('b');
    name.textContent = row.computer || 'A CLO computer';
    const note = document.createElement('small');
    note.textContent = 'Until ' + computerTime(row.until) + (row.approved_by ? ' · approved by ' + row.approved_by : '');
    text.append(name, note);
    const off = document.createElement('button');
    off.type = 'button';
    off.textContent = 'Disconnect';
    off.addEventListener('click', async () => {
      off.disabled = true;
      try {
        value(await sb.rpc('venia_clo_disconnect', { session: row.id }));
        status('Disconnected. That computer needs a new code to send again.');
        showComputers(workspace, loading);
      } catch (error) {
        off.disabled = false;
        status(error.message || 'Could not disconnect. Refresh and try again.');
      }
    });
    li.append(text, off);
    return li;
  }));
  ui['computers-list'].hidden = !rows.length;
}
// Build 1042: a new product asked for in CLO waits here. Create product makes
// that one product in coreOS, the usual way, and CLO then sends to it.
async function showAsks(workspace, request) {
  const can = inShell && moduleView && !requestedStyle && embedded !== 'style' && workspace && workspace.can_publish && !testOnly &&
    typeof parent.veniaCloCreateProduct === 'function';
  ui.asks.hidden = true;
  if (!can) return;
  let rows = [];
  try {
    rows = value(await sb.from('venia_clo_product_asks').select('id,name,season,category,computer,asked_by,created_at')
      .eq('workspace_id', workspace.id).is('done_at', null).gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false }).limit(20)) || [];
  } catch { rows = []; }
  if (request !== loading) return;
  ui['ask-rows'].replaceChildren(...rows.map(row => {
    const li = document.createElement('li');
    const text = document.createElement('div');
    const name = document.createElement('b');
    name.textContent = row.name;
    const note = document.createElement('small');
    note.textContent = [row.season, row.category, 'from ' + (row.computer || 'CLO') + ' at ' + computerTime(row.created_at)].filter(Boolean).join(' · ');
    text.append(name, note);
    const actions = document.createElement('div');
    actions.className = 'actions';
    const make = document.createElement('button');
    make.type = 'button';
    make.className = 'primary';
    make.textContent = 'Create product';
    const drop = document.createElement('button');
    drop.type = 'button';
    drop.textContent = 'Dismiss';
    make.addEventListener('click', async () => {
      make.disabled = drop.disabled = true;
      try {
        const made = await parent.veniaCloCreateProduct(window, { workspace: workspace.id, ask: row });
        if (!made) { make.disabled = drop.disabled = false; return; }
        value(await sb.rpc('venia_clo_product_ask_done', { ask: row.id, style: made.id }));
        status(made.name + ' is in Product. In CLO, click Check my garment to send to it.');
        showAsks(workspace, loading);
      } catch (error) {
        make.disabled = drop.disabled = false;
        status(error.message || 'Could not create the product. Try again.');
      }
    });
    drop.addEventListener('click', async () => {
      make.disabled = drop.disabled = true;
      try {
        value(await sb.rpc('venia_clo_product_ask_done', { ask: row.id, style: null }));
        status('Dismissed. CLO will say the new product wasn’t made.');
        showAsks(workspace, loading);
      } catch (error) {
        make.disabled = drop.disabled = false;
        status(error.message || 'Could not dismiss it. Refresh and try again.');
      }
    });
    actions.append(make, drop);
    li.append(text, actions);
    return li;
  }));
  ui.asks.hidden = !rows.length;
}
const cleanCode = text => String(text || '').toUpperCase().replace(/[^A-F0-9]/g, '');
ui['connect-code'].addEventListener('input', () => {
  ui['connect-approve'].disabled = cleanCode(ui['connect-code'].value).length !== 8;
});
ui.connect.addEventListener('submit', async event => {
  event.preventDefault();
  const workspace = workspaces.find(item => item.id === ui.company.value);
  const code = cleanCode(ui['connect-code'].value);
  if (!workspace || code.length !== 8 || ui['connect-approve'].disabled) return;
  ui['connect-approve'].disabled = ui['connect-code'].disabled = true;
  try {
    const made = value(await sb.rpc('venia_clo_claim', { code, workspace: workspace.id }));
    // Browsing products rides on the same code. Sending still works if it fails.
    try { await approveLibrary(workspace.id, made.device); } catch { /* Add from Downloads stays available. */ }
    ui['connect-code'].value = '';
    status('Approved. Return to CLO. ' + (made.computer || 'That computer') + ' can send to ' + workspace.name +
      ' until ' + computerTime(made.until) + '.');
    showComputers(workspace, loading);
  } catch (error) {
    status(error.code === 'PGRST202' ? 'Connecting a computer isn’t ready on this site yet.'
      : error.message || 'Could not approve that code. Check it and try again.');
  } finally {
    ui['connect-code'].disabled = false;
    ui['connect-approve'].disabled = cleanCode(ui['connect-code'].value).length !== 8;
  }
});

ui.pair.addEventListener('submit', async event => {
  event.preventDefault();
  const live = useStyle();
  if (connected || !pairing || ui.pair.hidden || ui.approve.disabled || (live && !ui.style.value)) return;
  const workspace = ui.company.value;
  const style = ui.style.value;
  ui.approve.disabled = true;
  ui.company.disabled = true;
  ui.destination.disabled = ui.search.disabled = ui.style.disabled = ui.refresh.disabled = true;
  try {
    if (libOnly) await approveLibrary(workspace);
    else {
      value(await (!live
        ? sb.rpc('venia_clo_approve_test', { device, workspace })
        : sb.rpc('venia_clo_approve', { device, workspace, style })));
      // Browsing rides on the same code. Sending still works if it fails.
      try { await approveLibrary(workspace); } catch { /* Add from Downloads stays available. */ }
    }
    connected = true;
    ui.pair.hidden = true;
    history.replaceState(null, '', location.pathname + '?workspace=' + encodeURIComponent(workspace));
    status(approvedMessage());
  } catch (error) {
    status(!live && !libOnly && error.code === 'PGRST202'
      ? 'Enable test uploads from the Windows setup ZIP, then refresh this page.'
      : error.message || 'Could not approve this connection.');
  } finally {
    ui.approve.disabled = connected || (live && !ui.style.value);
    ui.destination.disabled = ui.search.disabled = ui.style.disabled = ui.refresh.disabled = false;
    ui.company.disabled = false;
  }
});

async function start() {
  if (testOnly) {
    ui.mode.hidden = false;
    ui['revisions-heading'].textContent = 'Test uploads';
  }
  if (library) {
    ui.mode.hidden = true;
  }
  if (embedded) document.body.classList.add('embedded');
  if (embedded === 'page') {
    document.body.classList.add('page-view');
    // Build 1017: one line at the top: how to install on the left, Get CLO plug-in on the right.
    const head = document.querySelector('main > header'), howto = document.querySelector('main > details.install');
    if (head && howto) head.prepend(howto);
  }
  if (requestedStyle) document.body.classList.add('style-view');
  // Build 954: the 3D page keeps its own filters (All, On a product, Not linked yet).
  ui.scope.hidden = !moduleView || !!requestedStyle;
  if (inShell) document.body.classList.add('in-shell');
  ui['library-help'].hidden = !library;
  if (moduleView || requestedStyle) ui.mode.hidden = true;
  if (moduleView || requestedStyle || library) ui['revisions-heading'].textContent =
    requestedStyle ? '3D versions' : library ? 'Your products' : 'Versions from CLO';
  const url = localStorage.getItem('venia-sb-url');
  const key = localStorage.getItem('venia-sb-key');
  if (!window.supabase || !url || !key) {
    ui.signin.hidden = false;
    status('Open coreOS on this site to connect your workspace.');
    return;
  }
  sb = window.supabase.createClient(url, key);
  let session;
  try { session = value(await sb.auth.getSession()).session; } catch {}
  if (!session) {
    ui.signin.hidden = false;
    status('Sign in with your coreOS account to continue.');
    return;
  }
  sb.auth.onAuthStateChange((event, current) => {
    if (event === 'SIGNED_OUT' || (current && current.user.id !== session.user.id)) {
      ++loading;
      closeReview();
      ui.revisions.replaceChildren();
      ui.workspace.hidden = true;
      ui.signin.hidden = false;
      status('Your account changed. Reload CLO Connect to continue.');
    }
  });
  workspaces = value(await sb.rpc('venia_clo_workspaces'));
  if (!workspaces.length) {
    status('CLO Connect is unavailable for your workspaces. Ask your workspace administrator about access.');
    return;
  }
  const chosen = workspaces.find(w => w.id === requestedWorkspace);
  if (((embedded || params.has('style')) && !chosen) ||
      ((embedded === 'style' || params.has('style')) && !requestedStyle)) {
    status('This workspace or style is unavailable.');
    return;
  }
  ui.company.disabled = Boolean(embedded || requestedStyle);
  const first = chosen || (pairing && workspaces.find(w => w.can_publish)) || workspaces[0];
  options(ui.company, workspaces.map(w => ({ id: w.id, label: w.name })), 'Choose a workspace');
  ui.company.value = first.id;
  if (pairing) ui.code.textContent = device.slice(0, 8).toUpperCase();
  ui.workspace.hidden = false;
  await loadWorkspace();
}
start().catch(() => status('CLO Connect could not load. Check your coreOS session and try again.'));
