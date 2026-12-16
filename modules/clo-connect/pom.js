// Build 1019: read the points of measure CLO exports (ExportPOM, a CSV) into
// rows coreOS can show beside a product's spec. Nothing here writes anything.
// CLO's layout differs between builds and settings, so this reads three
// shapes: a size per column, a size per row, or one value per point.

function splitCsv(text) {
  const firstLine = text.split(/\r?\n/).find(line => line.trim()) || '';
  const counts = [',', ';', '\t'].map(d => [d, firstLine.split(d).length]);
  const delimiter = counts.sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map(r => r.map(c => c.replace(/^﻿/, '').trim())).filter(r => r.some(Boolean));
}

const UNIT_WORDS = [[/\bmm\b|millimet/i, 'mm'], [/\bcm\b|centimet/i, 'cm'], [/\bin\b|inch|"/i, 'in']];
function unitIn(text) {
  for (const [re, unit] of UNIT_WORDS) if (re.test(text)) return unit;
  return '';
}
// "512.0", "51.2 cm", "20 1/4", "20-1/4" -> number; anything else -> NaN.
export function readNumber(text) {
  let t = String(text ?? '').replace(/mm|cm|in(ch(es)?)?|["″]/gi, '').replace(',', '.').trim();
  if (!t) return NaN;
  let m = t.match(/^(-?\d+)\s*[- ]\s*(\d+)\s*\/\s*(\d+)$/);
  if (m) return Number(m[3]) ? Math.sign(Number(m[1]) || 1) * (Math.abs(Number(m[1])) + Number(m[2]) / Number(m[3])) : NaN;
  m = t.match(/^(-?)(\d+)\s*\/\s*(\d+)$/);
  if (m) return Number(m[3]) ? (m[1] ? -1 : 1) * Number(m[2]) / Number(m[3]) : NaN;
  return /^-?\d*\.?\d+$/.test(t) ? Number(t) : NaN;
}

const NAME_HEAD = /^(name|point|points? of measure|pom|measurement|measure|description|desc|label|item)\b/i;
const SIZE_HEAD = /^(size|grading size|size name)$/i;
const VALUE_HEAD = /^(value|length|measurement value|measured|result|distance)\b/i;
const TOL_HEAD = /tol/i;
const sizeKey = s => String(s).trim().toUpperCase();

// sizeNames: the sizes this product and CLO's grading know about, so a size
// column can be told apart from any other number column.
export function parsePom(text, sizeNames = []) {
  const rows = splitCsv(String(text || ''));
  const known = new Set(sizeNames.map(sizeKey).filter(Boolean));
  let unit = unitIn(rows.slice(0, 3).flat().join(' '));
  const isNum = c => !Number.isNaN(readNumber(c));
  // The header is the first row that names something and isn't all numbers.
  const headerAt = rows.findIndex(r => r.filter(Boolean).length >= 2 && r.some(c => c && !isNum(c)) &&
    (r.some(c => NAME_HEAD.test(c) || SIZE_HEAD.test(c) || known.has(sizeKey(c.replace(/\(.*\)/, ''))))));
  const header = headerAt >= 0 ? rows[headerAt] : [];
  const body = rows.slice(headerAt + 1);
  const clean = h => h.replace(/\(.*?\)/g, '').trim();
  let nameCol = header.findIndex(h => NAME_HEAD.test(clean(h)));
  if (nameCol < 0) nameCol = body.length ? body[0].findIndex(c => c && !isNum(c)) : -1;
  if (nameCol < 0) return { unit, sizes: [], rows: [], shape: 'unknown' };
  const tolCols = header.map((h, i) => TOL_HEAD.test(h) ? i : -1).filter(i => i >= 0);
  const tolOf = r => {
    const vals = tolCols.map(i => Math.abs(readNumber(r[i]))).filter(n => !Number.isNaN(n));
    return vals.length ? Math.max(...vals) : NaN;
  };
  const sizeCols = header.map((h, i) => [i, clean(h)]).filter(([i, h]) => i !== nameCol && !tolCols.includes(i) && known.has(sizeKey(h)));
  const out = new Map();
  const add = (name, size, value, tol) => {
    if (!name || Number.isNaN(value)) return;
    const key = name.toLowerCase();
    if (!out.has(key)) out.set(key, { name, values: {}, tol: NaN });
    const entry = out.get(key);
    if (size) entry.values[size] = value; else entry.value = value;
    if (!Number.isNaN(tol)) entry.tol = tol;
  };
  let shape;
  const sizeCol = header.findIndex(h => SIZE_HEAD.test(clean(h)));
  const valueCol = header.findIndex(h => VALUE_HEAD.test(clean(h)));
  if (sizeCols.length) {
    shape = 'columns';
    for (const r of body) for (const [i, h] of sizeCols) add(r[nameCol], sizeKey(h), readNumber(r[i]), tolOf(r));
  } else if (sizeCol >= 0 && valueCol >= 0) {
    shape = 'rows';
    for (const r of body) add(r[nameCol], sizeKey(r[sizeCol]), readNumber(r[valueCol]), tolOf(r));
  } else {
    shape = 'single';
    const numCol = valueCol >= 0 ? valueCol : (body[0] || []).findIndex((c, i) => i !== nameCol && !tolCols.includes(i) && isNum(c));
    if (numCol >= 0) for (const r of body) add(r[nameCol], '', readNumber(r[numCol]), tolOf(r));
  }
  if (!unit) unit = unitIn(body.slice(0, 5).flat().join(' '));
  const list = [...out.values()];
  const sizes = shape === 'columns' ? sizeCols.map(([, h]) => sizeKey(h)) :
    shape === 'rows' ? [...new Set(list.flatMap(r => Object.keys(r.values)))] : [];
  return { unit, sizes, rows: list, shape };
}

// A best guess when the file doesn't say: garment lengths in mm run in the
// hundreds, in cm in the tens, in inches mostly under 60.
export function guessUnit(parsed) {
  const nums = parsed.rows.flatMap(r => [...Object.values(r.values), r.value]).filter(n => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
  if (!nums.length) return 'mm';
  const mid = nums[Math.floor(nums.length / 2)];
  return mid >= 150 ? 'mm' : mid >= 45 ? 'cm' : 'in';
}

export const TO_INCH = { mm: 1 / 25.4, cm: 1 / 2.54, in: 1 };
// To the house grid of sixteenths of an inch.
export function toSixteenths(value, unit) {
  const inch = value * (TO_INCH[unit] || 1);
  return Math.round(inch * 16) / 16;
}
