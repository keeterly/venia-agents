import { renderReview } from './review.js';

const element = id => document.getElementById(id);
const ui = Object.fromEntries(['status', 'signin', 'workspace', 'company', 'pair', 'code', 'search',
  'style', 'style-fields', 'test-destination', 'approve', 'refresh', 'filtered', 'all-revisions',
  'revisions-heading', 'revisions', 'review', 'review-body', 'stamp', 'revision-title', 'close-review', 'mode'].map(id => [id, element(id)]));
const device = location.hash.slice(1);
const pairing = /^[a-f0-9]{64}$/.test(device);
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
  ui.approve.disabled = !ui.style.value;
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
  ui['review-body'].replaceChildren();
}

async function review(item) {
  closeReview();
  activeReview = new AbortController();
  const { signal } = activeReview;
  const body = ui['review-body'];
  ui.review.hidden = false;
  ui.stamp.textContent = new Date(item.created_at).toLocaleString() + ' · ' + item.id.slice(0, 8);
  ui['revision-title'].textContent = item.style_name;
  body.textContent = 'Opening private revision…';
  ui.review.focus({ preventScroll: true });
  ui.review.scrollIntoView({ block: 'start' });
  try {
    const blob = value(await sb.storage.from(bucket).download(item.object_path, {}, { signal, cache: 'no-store' }));
    if (signal.aborted) return;
    if (blob.size !== Number(item.bytes)) throw new Error('Size mismatch');
    await renderReview(body, blob, signal);
  } catch {
    if (!signal.aborted) {
      body.textContent = 'This revision could not be previewed. Refresh or download the ZIP to inspect it.';
    }
  }
}

ui['close-review'].addEventListener('click', closeReview);
async function loadWorkspace() {
  closeReview();
  const workspace = workspaces.find(item => item.id === ui.company.value);
  const request = ++loading;
  ui.pair.hidden = true;
  ui.revisions.replaceChildren();
  if (!workspace) return;
  status('Loading workspace…');
  const canPair = pairing && !connected && workspace.can_publish;
  const filter = !testOnly && workspace.id === requestedWorkspace && requestedStyle;
  ui.filtered.hidden = !filter;
  ui['all-revisions'].href = '?workspace=' + encodeURIComponent(workspace.id);
  try {
    let query = sb.from('venia_clo_revisions').select('id,style_id,style_name,object_path,bytes,created_at')
      .eq('workspace_id', workspace.id);
    query = testOnly ? query.is('style_id', null) : query.not('style_id', 'is', null);
    if (filter) query = query.eq('style_id', requestedStyle);
    const [revisions, targets] = await Promise.all([
      query.order('created_at', { ascending: false }).limit(50),
      canPair && !testOnly ? sb.rpc('venia_clo_styles', { t: workspace.id }) : Promise.resolve({ data: [] }),
    ]);
    if (request !== loading) return;
    const rows = value(revisions);
    for (const row of rows) {
      const item = document.createElement('li');
      const label = document.createElement('div');
      label.textContent = row.style_name;
      const date = document.createElement('small');
      date.textContent = new Date(row.created_at).toLocaleString() + ' · ' + row.id.slice(0, 8);
      label.append(date);
      const button = document.createElement('button');
      button.textContent = 'Download ZIP';
      button.addEventListener('click', () => download(row, button));
      const view = document.createElement('button');
      view.textContent = 'View revision';
      view.className = 'primary';
      view.addEventListener('click', () => review(row));
      const actions = document.createElement('div');
      actions.className = 'actions';
      actions.append(view, button);
      item.append(label, actions);
      ui.revisions.append(item);
    }
    if (requestedRevision && workspace.id === requestedWorkspace) {
      const row = rows.find(item => item.id === requestedRevision);
      requestedRevision = null;
      if (row) review(row);
    }
    if (!rows.length) {
      const empty = document.createElement('li');
      empty.textContent = testOnly ? 'No test uploads yet.' : 'No CLO revisions yet.';
      ui.revisions.append(empty);
    }
    styles = value(targets).map(row => ({ id: row.id, label: [row.code, row.name].filter(Boolean).join(' · ') }));
    ui.search.value = '';
    if (testOnly) ui.approve.disabled = !canPair;
    else filterStyles();
    ui.pair.hidden = !canPair;
    status(connected ? 'Approved. Return to CLO and click Check connection & prepare.' :
      pairing && !canPair ? 'You need Product publishing access in this workspace.' : '');
  } catch {
    if (request === loading) status('Could not load this workspace. Refresh to retry.');
  }
}

ui.company.addEventListener('change', loadWorkspace);
ui.refresh.addEventListener('click', loadWorkspace);
ui.search.addEventListener('input', filterStyles);
ui.style.addEventListener('change', () => { ui.approve.disabled = !ui.style.value; });
ui.pair.addEventListener('submit', async event => {
  event.preventDefault();
  if (connected || !pairing || ui.pair.hidden || ui.approve.disabled || (!testOnly && !ui.style.value)) return;
  const workspace = ui.company.value;
  const style = ui.style.value;
  ui.approve.disabled = true;
  ui.company.disabled = true;
  try {
    value(await (testOnly
      ? sb.rpc('venia_clo_approve_test', { device, workspace })
      : sb.rpc('venia_clo_approve', { device, workspace, style })));
    connected = true;
    ui.pair.hidden = true;
    history.replaceState(null, '', location.pathname + '?workspace=' + encodeURIComponent(workspace));
    status('Approved. Return to CLO and click Check connection & prepare.');
  } catch (error) {
    status(testOnly && error.code === 'PGRST202'
      ? 'Enable test uploads from the Windows setup ZIP, then refresh this page.'
      : error.message || 'Could not approve this connection.');
  } finally {
    ui.approve.disabled = connected || (!testOnly && !ui.style.value);
    ui.company.disabled = false;
  }
});

async function start() {
  ui['style-fields'].hidden = testOnly;
  ui['test-destination'].hidden = !testOnly;
  if (testOnly) {
    ui.mode.hidden = false;
    ui['revisions-heading'].textContent = 'Test uploads';
    ui.approve.textContent = 'Approve test upload';
  }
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
  const first = chosen || (pairing && workspaces.find(w => w.can_publish)) || workspaces[0];
  options(ui.company, workspaces.map(w => ({ id: w.id, label: w.name })), 'Choose a workspace');
  ui.company.value = first.id;
  if (pairing) ui.code.textContent = device.slice(0, 8).toUpperCase();
  ui.workspace.hidden = false;
  await loadWorkspace();
}
start().catch(() => status('CLO Connect could not load. Check your coreOS session and try again.'));
