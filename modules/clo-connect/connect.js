const element = id => document.getElementById(id);
const ui = Object.fromEntries(['status', 'signin', 'workspace', 'company', 'pair', 'code', 'search',
  'style', 'approve', 'refresh', 'filtered', 'all-revisions', 'revisions'].map(id => [id, element(id)]));
const device = location.hash.slice(1);
const pairing = /^[a-f0-9]{64}$/.test(device);
const bucket = 'venia-clo-connect';
const requestedWorkspace = new URLSearchParams(location.search).get('workspace');
const requestedStyle = new URLSearchParams(location.search).get('style');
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

async function loadWorkspace() {
  const workspace = workspaces.find(item => item.id === ui.company.value);
  const request = ++loading;
  ui.pair.hidden = true;
  ui.revisions.replaceChildren();
  if (!workspace) return;
  status('Loading workspace…');
  const canPair = pairing && !connected && workspace.can_publish;
  const filter = workspace.id === requestedWorkspace && requestedStyle;
  ui.filtered.hidden = !filter;
  ui['all-revisions'].href = '?workspace=' + encodeURIComponent(workspace.id);
  try {
    let query = sb.from('venia_clo_revisions').select('id,style_id,style_name,object_path,created_at')
      .eq('workspace_id', workspace.id);
    if (filter) query = query.eq('style_id', requestedStyle);
    const [revisions, targets] = await Promise.all([
      query.order('created_at', { ascending: false }).limit(50),
      canPair ? sb.rpc('venia_clo_styles', { t: workspace.id }) : Promise.resolve({ data: [] }),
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
      item.append(label, button);
      ui.revisions.append(item);
    }
    if (!rows.length) {
      const empty = document.createElement('li');
      empty.textContent = 'No CLO revisions yet.';
      ui.revisions.append(empty);
    }
    styles = value(targets).map(row => ({ id: row.id, label: [row.code, row.name].filter(Boolean).join(' · ') }));
    ui.search.value = '';
    filterStyles();
    ui.pair.hidden = !canPair;
    status(connected ? 'Approved. Return to CLO and click Check connection.' :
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
  if (connected || !pairing || !ui.style.value) return;
  const workspace = ui.company.value;
  const style = ui.style.value;
  ui.approve.disabled = true;
  ui.company.disabled = true;
  try {
    value(await sb.rpc('venia_clo_approve', { device, workspace, style }));
    connected = true;
    ui.pair.hidden = true;
    history.replaceState(null, '', location.pathname + '?workspace=' + encodeURIComponent(workspace));
    status('Approved. Return to CLO and click Check connection.');
  } catch (error) {
    status(error.message || 'Could not approve this connection.');
  } finally {
    ui.approve.disabled = !ui.style.value;
    ui.company.disabled = false;
  }
});

async function start() {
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
