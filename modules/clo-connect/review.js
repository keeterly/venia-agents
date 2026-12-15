import { readArchive } from './archive.js';

const el = (tag, text) => {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
};
const list = values => Array.isArray(values) ? values : [];
const unavailable = 'Unavailable';
const names = values => list(values).join(', ') || unavailable;

export async function renderReview(body, blob, signal) {
  const { manifest, model, images, extracts, warnings } = await readArchive(blob);
  if (signal.aborted) return;
  body.replaceChildren(document.getElementById('review-template').content.cloneNode(true));
  const find = selector => body.querySelector(selector);
  const facts = find('dl');
  const fact = (term, description) => facts.append(el('dt', term), el('dd', description));
  const { grading, fabrics, patterns, assignments, trims, colorways } = extracts;
  const pieces = list(patterns?.pieces);
  const materials = list(fabrics?.fabrics);
  const sizes = list(grading?.size_names);
  const colors = list(colorways?.names);
  const trimStyles = trims?.project_trim_styles;
  fact('Source', 'CLO ' + manifest.source_build);
  fact('Sizes', names(sizes));
  fact('Colorways', names(colors.map((name, i) => name + (i === colorways.current ? ' (active)' : ''))));
  fact('Fabrics', names(materials.map(f => (f.name || 'Unnamed') + (f.width_mm ? ' · ' + f.width_mm + ' mm' : ''))));
  fact('Trim styles', Array.isArray(trimStyles)
    ? trimStyles.map((t, i) => typeof t === 'string' ? t : t.name || t.styleName || 'Trim ' + (i + 1)).join(', ') || 'None'
    : trimStyles ? 'See trims.json' : unavailable);
  fact('Patterns', patterns ? pieces.length : unavailable);
  const formats = [...new Set(manifest.files.map(f => f.path.split('.').pop().toUpperCase()))];
  fact('Measurements', extracts.pom ? 'See points of measure' : unavailable);
  if (extracts.pom) {
    find('.pom').hidden = false;
    find('.pom pre').textContent = extracts.pom;
  }
  fact('Files', formats.join(' · '));
  const assigned = new Map(list(assignments?.pattern_to_fabric_indices).map(a => [a.pattern_index, a.fabric_index]));
  for (const piece of pieces) {
    const row = document.createElement('tr');
    const fabric = materials.find(f => f.index === assigned.get(piece.index));
    row.append(el('td', piece.name || 'Piece ' + (piece.index + 1)),
      el('td', fabric?.name || 'Unconfirmed'), el('td', piece.area_mm2 ? (piece.area_mm2 / 100).toFixed(1) : '—'));
    find('tbody').append(row);
  }
  find('.pieces').hidden = !pieces.length;
  find('.pieces').open = pieces.length > 0 && pieces.length <= 12;
  const files = find('.files div');
  const dxf = manifest.export_settings?.dxf;
  if (dxf) files.append(el('p', [dxf.format, dxf.units, dxf.bounding_box?.replaceAll('_', ' ')].join(' · ')));
  for (const note of [...list(manifest.limitations), ...list(patterns?.limitations), ...list(grading?.limitations)]) {
    files.append(el('p', note));
  }
  for (const file of manifest.files) files.append(el('small', file.path + ' · ' + file.bytes.toLocaleString() + ' B'));
  const warn = message => {
    find('.warnings').hidden = false;
    find('.warnings').append(el('p', message));
  };
  for (const warning of warnings) warn(warning);
  for (const item of list(manifest.findings)) {
    warn(item.status === 'source_path_changed' ? 'CLO changed the active project during this export.' :
      (item.capability === 'pom' ? 'Measurements' : item.capability) + ' · ' + item.status);
  }
  if (manifest.export_settings?.schematic?.requested_views && !images.some(i => i.schematic)) {
    warn('Check Schematic Render support in this build of CLO.');
  }
  if (sizes.length === 1) warn('Only one size recorded. Multi-size grading is unverified.');
  if (patterns?.outline_endpoints_mm?.status === 'failed') warn('Pattern outlines were unavailable.');
  if (!images.some(i => i.schematic)) warn('No schematic views in this revision.');
  if (!model) warn('No verified 3D model in this revision.');

  const canvas = find('canvas'), snapshot = find('.snapshot'), reset = find('.reset-view');
  const strip = find('.strip'), hint = find('.visual-hint'), placeholder = find('.placeholder');
  function select(button, url) {
    for (const b of strip.children) b.setAttribute('aria-pressed', String(b === button));
    placeholder.hidden = true;
    canvas.hidden = reset.hidden = Boolean(url);
    snapshot.hidden = !url;
    if (url) {
      snapshot.alt = button.title;
      snapshot.src = url;
    }
    hint.textContent = url ? button.title : 'Drag to rotate · Scroll or pinch to zoom';
  }
  const orbit = el('button', '3D');
  orbit.title = 'Interactive garment';
  orbit.disabled = true;
  orbit.onclick = () => select(orbit);
  if (model) strip.append(orbit);
  let first, number = 0;
  for (const image of images) {
    const url = URL.createObjectURL(image.blob);
    signal.addEventListener('abort', () => URL.revokeObjectURL(url), { once: true });
    const button = document.createElement('button');
    button.title = image.schematic ? 'Schematic ' + (++number) : 'CLO snapshot';
    const thumb = new Image();
    thumb.alt = button.title;
    thumb.src = url;
    button.append(thumb);
    button.onclick = () => select(button, url);
    strip.append(button);
    first ||= button;
  }
  if (!model) return first?.click();
  placeholder.textContent = 'Loading 3D garment…';
  canvas.hidden = false;
  try {
    const { showModel } = await import('./model.js');
    if (signal.aborted) return;
    await showModel(model, canvas, reset, signal);
    if (signal.aborted) return;
    orbit.disabled = false;
    if (!strip.querySelector('[aria-pressed="true"]')) select(orbit);
  } catch {
    if (signal.aborted) return;
    orbit.remove();
    canvas.hidden = true;
    placeholder.textContent = '3D preview unavailable';
    warn('This model could not be displayed. Check WebGL support or inspect the GLB in the ZIP.');
    if (!strip.querySelector('[aria-pressed="true"]')) first?.click();
  }
}
