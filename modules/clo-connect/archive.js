import { unzipSync } from './vendor/unzip.js';

const MiB = 1024 * 1024;
const json = data => JSON.parse(new TextDecoder().decode(data));

// Both versions of the desktop publisher use ZIP_STORED. Skip the native
// project and CAD files entirely and limit the data copied for preview.
function unpack(buffer, include) {
  // The publisher disables ZIP64 and writes no comment.
  const end = new DataView(buffer, buffer.byteLength - 22);
  if (end.getUint32(0, true) !== 0x06054b50 || end.getUint16(8, true) > 1024 ||
      end.getUint32(16, true) >= buffer.byteLength) throw new Error('Unexpected ZIP directory');
  const names = new Set();
  let total = 0, count = 0;
  const entries = unzipSync(new Uint8Array(buffer), {
    filter({ name, compression, size, originalSize }) {
      if (++count > 1024) throw new Error('Too many files');
      if (!include(name)) return false;
      total += size;
      if (compression !== 0 || size !== originalSize || names.has(name) ||
          total > buffer.byteLength || (/\.json$/i.test(name) && size > 8 * MiB)) throw new Error('Invalid entry');
      names.add(name);
      return true;
    },
  });
  return entries;
}

async function contents(blob) {
  if (blob.size < 22 || blob.size > 250 * MiB) throw new Error('Archive size');
  return blob.arrayBuffer();
}

export async function readAsset(blob, file) {
  if (!/^exports\/(project|dxf|glb|digital_fabric)\/[^/\\]+\.(zprj|dxf|glb|zfab|jfab)$/i.test(file.path)) {
    throw new Error('Unsupported file');
  }
  const data = unpack(await contents(blob), name => name === file.path)[file.path];
  if (!data || data.length !== file.bytes || await sha256(data) !== file.sha256) {
    throw new Error('This file failed its integrity check.');
  }
  return new Blob([data], { type: 'application/octet-stream' });
}

export async function readArchive(blob) {
  const entries = unpack(await contents(blob), name =>
    /^(manifest\.json|exports\/pom\/[^/\\]+\.csv|extracted\/[a-z_]+\.json|exports\/(glb|project|thumbnail|schematic|schematic_garment)\/[^/\\]+\.(glb|png|jpe?g))$/i.test(name));
  const manifest = json(entries['manifest.json']);
  if (manifest.schema !== 1 || manifest.source_application !== 'CLO' ||
      !Array.isArray(manifest.files) || manifest.files.length > 1024) throw new Error('Unknown archive');
  const extracts = Object.create(null), images = [], warnings = [];
  let model;
  const seen = new Set();
  for (const file of manifest.files) {
    const { path, capability } = file;
    if (seen.has(path) || typeof path !== 'string') throw new Error('Invalid manifest');
    seen.add(path);
    if (!/\.(csv|json|glb|png|jpe?g)$/i.test(path)) continue;
    const data = entries[path];
    if (!data || data.length !== file.bytes || await sha256(data) !== file.sha256) {
      warnings.push('Could not verify ' + path + '. Omitted from preview.');
      continue;
    }
    if (path === 'extracted/' + capability + '.json') {
      try { extracts[capability] = json(data); } catch { warnings.push('Unreadable ' + capability + ' data.'); }
    } else if (capability === 'pom' && /\.csv$/i.test(path)) {
      // Keep the recorded labels and units exactly as exported.
      const encoding = data[0] === 255 && data[1] === 254 ? 'utf-16le' : 'utf-8';
      extracts.pom = new TextDecoder(encoding).decode(data.subarray(0, 65536));
      if (data.length > 65536) warnings.push('Measurement preview shortened. See the ZIP for all rows.');
    } else if (capability === 'glb' && /\.glb$/i.test(path)) {
      model = data;
    } else if (['schematic', 'schematic_garment', 'thumbnail', 'project'].includes(capability) && /\.(png|jpe?g)$/i.test(path)) {
      const type = /\.png$/i.test(path) ? 'image/png' : 'image/jpeg';
      images.push({ schematic: capability.startsWith('schematic'), garment: capability === 'schematic_garment',
        name: path.split('/').pop(), blob: new Blob([data], { type }) });
    }
  }
  return { manifest, model, images, extracts, warnings };
}

async function sha256(data) {
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
}
