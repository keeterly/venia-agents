import { draftActions } from './draft.js';
import { readArchive, readAsset } from './archive.js';

const el = (tag, text) => {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
};
const list = values => Array.isArray(values) ? values : [];
const unavailable = 'Unavailable';
const names = values => list(values).join(', ') || unavailable;

export async function renderReview(body, blob, signal, item, workspace) {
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
  fact('Fabrics', names(materials.map(f => (f.name || 'Unnamed') + (f.width_mm ? ' · ' + Number(f.width_mm).toFixed(1) + ' mm' : ''))));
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
  // Build 1019-1020: a version on a product can fill that product's
  // measurements and flats, inside coreOS, with you choosing what to copy.
  const shell = window.parent !== window && window.frameElement?.dataset.cloFrame === '1';
  const onProduct = shell && item?.style_id;
  const host = name => { try { return onProduct && typeof parent[name] === 'function' ? parent[name] : null; } catch { return null; } };
  const useHost = async (button, name, args) => {
    const fn = host(name);
    if (!fn) return;
    const label = button.textContent;
    button.disabled = true;
    try { await fn(window, args); } catch (error) { if (!signal.aborted) warn(error.message || 'Could not copy this into the product.'); }
    finally { button.disabled = false; button.textContent = label; }
  };
  if (extracts.pom && host('veniaCloUseMeasurements')) {
    const use = el('button', 'Use these measurements');
    use.className = 'primary use-pom';
    use.title = 'Pick which points to copy into this product\u2019s spec';
    use.onclick = () => useHost(use, 'veniaCloUseMeasurements', { workspace, item, csv: extracts.pom, sizes, signal });
    find('.assets').prepend(use);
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
  const assets = find('.assets');
  for (const file of manifest.files) {
    const match = file.path.match(/\.(zprj|dxf|glb|zfab|jfab)$/i);
    if (!match) continue;
    const format = match[1].toUpperCase();
    const fabric = file.path.match(/fabric-(\d+)\./);
    const name = fabric ? materials.find(m => m.index === Number(fabric[1]))?.name : '';
    const label = { ZPRJ: 'Project', DXF: 'Patterns', GLB: '3D model' }[format] || name || 'Fabric';
    const button = el('button', label + ' · ' + format);
    button.onclick = async () => {
      button.disabled = true;
      try {
        const data = await readAsset(blob, file);
        if (signal.aborted) return;
        const link = document.createElement('a');
        link.download = 'clo-' + file.path.split('/').pop().replace(/[^a-z0-9_.-]/gi, '_');
        link.href = URL.createObjectURL(data);
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      } catch {
        if (!signal.aborted) warn('Could not verify the ' + format + ' download.');
      } finally {
        button.disabled = false;
      }
    };
    if (format === 'DXF' && formats.includes('RUL')) {
      button.title = 'Download the ZIP to include the grading rule file';
    }
    assets.append(button);
  }
  draftActions({ assets, item, workspace, manifest, blob, signal, warn, pieces, sizes });
  if (formats.includes('RUL')) warn('Download the full ZIP for the DXF and its grading rule file.');
  for (const warning of warnings) warn(warning);
  for (const item of list(manifest.findings)) {
    const label = { pom: 'Measurements', digital_fabric: 'Fabric files', schematic_garment: 'Garment-only views',
      dxf: 'Pattern DXF', glb: '3D model' };
    // Build 1047: CLO's own reason, when the plug-in recorded one.
    const why = typeof item.detail === 'string' && item.detail ? ' · ' + item.detail.slice(0, 160) : '';
    warn(item.status === 'source_path_changed' ? 'CLO changed the active project during this export.' :
      (label[item.capability] || item.capability) + ' · ' + item.status + why);
  }
  if (manifest.export_settings?.schematic?.requested_views && !images.some(i => i.schematic)) {
    warn('Check Schematic Render support in this build of CLO.');
  }
  if (sizes.length === 1) warn('Only one size recorded. Multi-size grading is unverified.');
  if (patterns?.outline_endpoints_mm?.status === 'failed') warn('Pattern outlines were unavailable.');
  if (!images.some(i => i.schematic)) warn('No schematic views in this version.');
  if (!model) warn('No checked 3D model in this version.');

  const canvas = find('canvas'), snapshot = find('.snapshot'), reset = find('.reset-view');
  const strip = find('.strip'), hint = find('.visual-hint'), placeholder = find('.placeholder');
  const sets = find('.view-sets'), save = find('.save-view');
  const hasGarment = images.some(image => image.garment);
  sets.hidden = !hasGarment || !images.some(image => image.schematic && !image.garment);
  for (const option of sets.children) option.onclick = () => {
    for (const other of sets.children) other.setAttribute('aria-pressed', String(other === option));
    for (const thumb of strip.querySelectorAll('[data-set]')) thumb.hidden = thumb.dataset.set !== option.dataset.set;
    strip.querySelector('[data-set]:not([hidden])')?.click();
  };
  const flats = find('.use-flat');
  let shownImage = null;
  if (flats && host('veniaCloUseFlat')) for (const button of flats.querySelectorAll('button')) {
    button.onclick = () => shownImage && useHost(button, 'veniaCloUseFlat',
      { workspace, item, view: button.dataset.view, blob: shownImage.blob, name: shownImage.name, signal });
  }
  function select(button, url, image) {
    for (const b of strip.children) b.setAttribute('aria-pressed', String(b === button));
    placeholder.hidden = true;
    canvas.hidden = reset.hidden = Boolean(url);
    snapshot.hidden = !url;
    save.hidden = !url;
    shownImage = image || null;
    if (flats) flats.hidden = !(image && image.schematic && host('veniaCloUseFlat'));
    if (url) {
      save.href = url;
      save.download = button.dataset.filename;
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
  let first, number = 0, garmentNumber = 0;
  for (const image of images) {
    const url = URL.createObjectURL(image.blob);
    signal.addEventListener('abort', () => URL.revokeObjectURL(url), { once: true });
    const button = document.createElement('button');
    button.title = image.garment ? 'Garment only · ' + (++garmentNumber) :
      image.schematic ? 'Schematic ' + (++number) : 'CLO snapshot';
    if (image.schematic) {
      button.dataset.set = image.garment ? 'garment' : 'original';
      button.hidden = hasGarment && !image.garment;
    }
    button.dataset.filename = (image.garment ? 'garment-' : '') + image.name;
    const thumb = new Image();
    thumb.alt = button.title;
    thumb.src = url;
    button.append(thumb);
    button.onclick = () => select(button, url, image);
    strip.append(button);
    if (!button.hidden) first ||= button;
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
