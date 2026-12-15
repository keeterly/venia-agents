import { renderReview } from './review.js?v=3';

const element = id => document.getElementById(id);
const ui = Object.fromEntries(['status', 'signin', 'workspace', 'company', 'pair', 'code', 'search',
  'destination-picker', 'destination', 'style', 'style-fields', 'test-destination', 'approve', 'refresh', 'more', 'count', 'find-upload', 'scope', 'get-archive', 'library-help',
  'revisions-heading', 'revisions', 'review', 'review-body', 'stamp', 'revision-title', 'close-review', 'mode'].map(id => [id, element(id)]));
const params = new URLSearchParams(location.search);
const embedded = params.get('embed');
const moduleView = embedded === 'module';
const inShell = moduleView && window.parent !== window && window.frameElement?.dataset.cloFrame === '1';
const library = params.get('library') === '1';
let uploads = [], scope = 'all', visibleCount = 30;
const device = location.hash.slice(1);
const pairing = !embedded && !params.has('style') && /^[a-f0-9]{64}$/.test(device);
const testOnly = /^deploy-preview-\d+--[^.]+\.netlify\.app$/i.test(location.hostname);
const bucket = 'venia-clo-connect';
const requestedWorkspace = new URLSearchParams(location.search).get('workspace');
const requestedStyle = new URLSearchParams(location.search).get('style');
let requestedRevision = new URLSearchParams(location.search).get('revision');
let activeReview;
let sb, workspaces = [], styles = [], connected = false, loading = 0;

function status(message) { ui.status.textContent = message; }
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
  ui.stamp.textContent = new Date(item.created_at).toLocaleString() + ' · ' + item.id.slice(0, 8);
  ui['revision-title'].textContent = item.style_name;
  body.textContent = 'Opening private revision…';
  ui.review.focus({ preventScroll: true });
  ui.review.scrollIntoView({ block: 'start' });
  try {
    const blob = value(await sb.storage.from(bucket).download(item.object_path, {}, { signal, cache: 'no-store' }));
    if (signal.aborted) return;
    if (blob.size !== Number(item.bytes)) throw new Error('Size mismatch');
    await renderReview(body, blob, signal, item, ui.company.value);
  } catch {
    if (!signal.aborted) {
      body.textContent = 'This revision could not be previewed. Refresh or download the ZIP to inspect it.';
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

function paintUploads() {
  const term = ui['find-upload'].value.trim().toLowerCase();
  const matches = uploads.filter(row =>
    (scope === 'all' || (scope === 'test') === (row.style_id == null)) &&
    [row.style_name, row.style_id, row.id].some(field => field?.toLowerCase().includes(term)));
  ui.count.textContent = matches.length + (matches.length === 1 ? ' revision' : ' revisions');
  ui.more.hidden = matches.length <= visibleCount;
  ui.revisions.replaceChildren();
  for (const row of matches.slice(0, visibleCount)) {
    const item = document.createElement('li');
    const label = document.createElement('button');
    label.className = 'vn-row';
    const info = document.createElement('span');
    const title = document.createElement('strong');
    title.textContent = row.style_name;
    const date = document.createElement('small');
    date.textContent = [new Date(row.created_at).toLocaleString(), row.id.slice(0, 8),
      (row.bytes / 1048576).toFixed(1) + ' MB'].join(' · ');
    info.append(title);
    if (!requestedStyle && row.style_id != null && scope === 'all') {
      const badge = document.createElement('span');
      badge.className = 'kind';
      badge.textContent = 'Product';
      info.append(badge);
    }
    info.append(date);
    const chevron = document.createElement('span');
    chevron.className = 'vn-chev';
    chevron.textContent = '›';
    chevron.setAttribute('aria-hidden', 'true');
    label.append(info, chevron);
    label.addEventListener('click', () => review(row));
    const button = document.createElement('button');
    button.textContent = library ? 'Get for CLO' : 'Download ZIP';
    button.addEventListener('click', () => download(row, button));
    button.className = 'vn-btn';
    item.append(label, button);
    ui.revisions.append(item);
  }
  if (!matches.length) {
    const empty = document.createElement('li');
    empty.textContent = uploads.length ? 'No matching uploads.' : requestedStyle ?
      'No revisions linked to this style. Test uploads stay in CLO Connect.' : 'No uploads yet.';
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
  return !library && !testOnly && styles.length > 0 && ui.destination.value === 'style';
}

function showDestination() {
  const live = useStyle();
  ui['style-fields'].hidden = !live;
  ui['test-destination'].hidden = library || live;
  ui.approve.textContent = library ? 'Approve library access' : live ? 'Approve Product style' : 'Approve test upload';
  ui.approve.disabled = live && !ui.style.value;
}
ui.destination.addEventListener('change', showDestination);

async function loadWorkspace() {
  closeReview();
  const workspace = workspaces.find(item => item.id === ui.company.value);
  const request = ++loading;
  ui.pair.hidden = true;
  uploads = [];
  visibleCount = 30;
  ui.count.textContent = '';
  ui.more.hidden = true;
  ui.revisions.replaceChildren();
  if (!workspace) return;
  status('Loading workspace…');
  const canPair = pairing && !connected && (library || workspace.can_publish);
  try {
    const [rows, targets] = await Promise.all([
      listUploads(workspace.id, request),
      canPair && !testOnly && !library ? liveTargets(workspace.id) : [],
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
    status(connected ? approvedMessage() :
      pairing && !canPair ? 'You need Product publishing access in this workspace.' : '');
  } catch {
    if (request === loading) status('Could not load this workspace or revision. Refresh to retry.');
  }
}

ui.company.addEventListener('change', loadWorkspace);
ui.refresh.addEventListener('click', loadWorkspace);
ui.search.addEventListener('input', filterStyles);
ui.style.addEventListener('change', () => { ui.approve.disabled = useStyle() && !ui.style.value; });
function approvedMessage() {
  return library ? 'Library approved. Return to CLO and click Open library.' :
    'Approved. Return to CLO and click Prepare saved project.';
}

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
    if (library) {
      const session = value(await sb.auth.getSession()).session;
      const response = await fetch('/.netlify/functions/clo-library', {
        method: 'POST', headers: { Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'approve', workspace, device }),
      });
      if (response.status === 503) throw new Error('Library sign-in is unavailable on this site. Use Add from Downloads in CLO.');
      if (!response.ok || !(await response.json()).approved) throw new Error('Could not approve library access. Start a new library connection in CLO.');
    } else value(await (!live
      ? sb.rpc('venia_clo_approve_test', { device, workspace })
      : sb.rpc('venia_clo_approve', { device, workspace, style })));
    connected = true;
    ui.pair.hidden = true;
    history.replaceState(null, '', location.pathname + '?workspace=' + encodeURIComponent(workspace));
    status(approvedMessage());
  } catch (error) {
    status(!live && !library && error.code === 'PGRST202'
      ? 'Enable test uploads from the Windows setup ZIP, then refresh this page.'
      : error.message || 'Could not approve this connection.');
  } finally {
    ui.approve.disabled = connected || (live && !ui.style.value);
    ui.destination.disabled = ui.search.disabled = ui.style.disabled = ui.refresh.disabled = false;
    ui.company.disabled = false;
  }
});

async function start() {
  if (pairing && library) {
    ui.pair.querySelector('h2').textContent = 'Let CLO read your library?';
    ui.pair.querySelector('p').textContent = 'Only approve if this code matches Browse styles in CLO. For up to 30 minutes this panel can search styles and download their CLO revisions. This does not authorize publishing.';
  }
  if (testOnly) {
    ui.mode.hidden = false;
    ui['revisions-heading'].textContent = 'Test uploads';
  }
  if (library) {
    ui.mode.hidden = true;
  }
  if (embedded) document.body.classList.add('embedded');
  if (requestedStyle) document.body.classList.add('style-view');
  ui.scope.hidden = inShell || !moduleView || !!requestedStyle;
  if (inShell) {
    document.body.classList.add('in-shell');
    window.setCloScope = key => {
      const tab = [...ui.scope.children].find(b => b.dataset.scope === key);
      if (tab) { tab.click(); window.scrollTo(0, 0); }
    };
    window.showCloSetup = () => {
      const help = document.querySelector('.install');
      help.open = true;
      help.scrollIntoView();
    };
    window.setCloScope(parent.document.querySelector('#cp-screen-cloconnect .ag-nav-item.active')?.dataset.tab);
  }
  ui['library-help'].hidden = !library;
  if (moduleView) ui.mode.textContent = 'Test publishing only';
  if (requestedStyle) ui.mode.hidden = true;
  if (moduleView || requestedStyle || library) ui['revisions-heading'].textContent =
    requestedStyle ? 'Style revisions' : library ? 'CLO library' : 'Uploads';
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
