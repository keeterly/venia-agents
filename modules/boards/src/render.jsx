// ✦ Render (Builds 965-966): a fabric onto a sketch.
//
// Select a sketch (a photo, a CLO view, or lines drawn on the board) with one
// or two swatches, or select a sketch that a swatch points at with an arrow,
// and choose Render. The pictures are made by the board-render function
// (Google's Gemini image model) and land beside the sketch as ordinary
// pictures on this board, each keeping its recipe so Render again works.
// Nothing on the board is changed or replaced. The month's spending and its
// limit show in the sheet; an owner can change the limit there.
import React, { useEffect, useState } from 'react';
import { exportToBlob } from '@excalidraw/excalidraw';
import { sbClient, store } from './store.js';
import { forRender } from './images.js';
import { blobToDataURL } from './store.js';

export const isSwatchEl = (e) => !!(e && !e.isDeleted && e.type === 'image' && e.customData && (e.customData.swatch || e.customData.kind === 'material'));

// The words that name a picture: its own name, a CLO view, or its caption.
export function nameOfEl(all, el) {
  const d = (el && el.customData) || {};
  if (d.name) return String(d.name) + (d.view ? ' · ' + d.view : '');
  const g = (el.groupIds || [])[0];
  const cap = g ? all.find(x => !x.isDeleted && x.type === 'text' && (x.groupIds || []).includes(g)) : null;
  if (cap) return String(cap.originalText || cap.text || '').split('\n')[0].trim().slice(0, 60);
  return '';
}

// What a selection would render, or null. {again} for a render on its own.
export function renderInputs(elements, picked) {
  const tops = (picked || []).filter(e => !e.containerId && !e.isDeleted);
  if (!tops.length) return null;
  if (tops.length === 1 && tops[0].customData && tops[0].customData.kind === 'render' && tops[0].customData.recipe) return { again: tops[0] };
  const swatches = tops.filter(isSwatchEl);
  const swGroups = new Set(swatches.flatMap(e => e.groupIds || []));
  const sketch = tops.filter(e => !isSwatchEl(e) && e.type !== 'frame' && e.type !== 'arrow'
    && !(e.type === 'text' && ((e.groupIds || []).some(g => swGroups.has(g)) || /caption$/.test(String((e.customData && e.customData.kind) || '')))));
  if (!sketch.length) return null;
  if (swatches.length) return { sketch, swatches: swatches.slice(0, 2) };
  // No swatch selected: one joined to the sketch by an arrow counts.
  const ids = new Set(sketch.map(e => e.id));
  const byId = new Map(elements.map(e => [e.id, e]));
  const joined = [];
  for (const a of elements) {
    if (a.isDeleted || a.type !== 'arrow') continue;
    const s = a.startBinding && a.startBinding.elementId, t = a.endBinding && a.endBinding.elementId;
    const other = ids.has(t) ? s : ids.has(s) ? t : null;
    const o = other && byId.get(other);
    if (isSwatchEl(o) && !joined.includes(o)) joined.push(o);
  }
  return joined.length ? { sketch, swatches: joined.slice(0, 2) } : null;
}

// The sketch as one picture: a single photo as it is, anything else drawn.
async function sketchPicture(api, all, sketch) {
  const files = api.getFiles();
  if (sketch.length === 1 && sketch[0].type === 'image' && files[sketch[0].fileId]) {
    return forRender(files[sketch[0].fileId].dataURL, 1280);
  }
  const ids = new Set(sketch.map(e => e.id));
  const els = all.filter(e => !e.isDeleted && (ids.has(e.id) || (e.containerId && ids.has(e.containerId))));
  const blob = await exportToBlob({ elements: els, files, mimeType: 'image/png', exportPadding: 24, maxWidthOrHeight: 1280,
    appState: { exportBackground: true, viewBackgroundColor: '#ffffff' } });
  return forRender(await blobToDataURL(blob), 1280);
}

const money = (n) => '$' + (Math.round(Number(n || 0) * 100) / 100).toFixed(2);
const PER_TAP = 0.104;   // two pictures at 2K with Gemini, as board-render prices them

export function RenderSheet({ api, inputs, boardId, onClose, onDone }) {
  const all = api.getSceneElementsIncludingDeleted();
  const again = inputs.again ? inputs.again.customData.recipe : null;
  const byId = new Map(all.filter(e => !e.isDeleted).map(e => [e.id, e]));
  const sketch = again ? (again.sketchIds || []).map(id => byId.get(id)).filter(Boolean) : inputs.sketch;
  const swatches = again ? (again.swatchIds || []).map(id => byId.get(id)).filter(isSwatchEl) : inputs.swatches;
  const gone = again && (!sketch.length || !swatches.length);
  const [words, setWords] = useState(again ? again.words || '' : '');
  const [month, setMonth] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [preview, setPreview] = useState('');
  const [capEdit, setCapEdit] = useState(null);
  const files = api.getFiles();
  const swNames = swatches.map(e => nameOfEl(all, e) || 'Swatch');
  const skName = sketch.length === 1 ? nameOfEl(all, sketch[0]) : '';

  const loadMonth = () => { const sb = sbClient(); if (sb) sb.rpc('venia_board_render_month').then(r => setMonth(r.data || null)).catch(() => {}); };
  useEffect(() => {
    loadMonth();
    if (gone) return;
    let live = true;
    sketchPicture(api, all, sketch).then(p => { if (live) setPreview('data:' + p.mime + ';base64,' + p.data); }).catch(() => {});
    return () => { live = false; };
  }, []);

  const left = month ? Number(month.cap) - Number(month.spent) : null;
  const short = left !== null && left < PER_TAP;

  async function go() {
    if (busy || gone) return;
    setBusy(true); setErr('');
    try {
      const sk = await sketchPicture(api, all, sketch);
      const sw = [];
      for (const e of swatches) { const f = files[e.fileId]; if (f) sw.push({ ...(await forRender(f.dataURL, 768)), name: nameOfEl(all, e) }); }
      if (!sw.length) { setErr('The swatch picture isn’t loaded yet. Try again in a moment.'); return; }
      const sb = sbClient();
      if (!sb) { setErr('Sign in to VENIA OS to render.'); return; }
      const { data, error } = await sb.functions.invoke('board-render', { body: { boardId, sketch: sk, swatches: sw, words: words.trim(), variants: 2 } });
      let r = data;
      if (error && !r) { try { r = await error.context.json(); } catch (e) { r = null; } }
      if (!r || !r.ok) { setErr((r && r.message) || 'The render didn’t work. Try again.'); if (r && r.cap !== undefined) setMonth(m => ({ ...(m || {}), spent: r.spent, cap: r.cap })); return; }
      onDone({ images: r.images, sketch, swatches, recipe: {
        sketchIds: sketch.map(e => e.id), swatchIds: swatches.map(e => e.id), swatchNames: sw.map(s => s.name), sketchName: skName,
        words: words.trim(), model: r.model, size: r.size, at: new Date().toISOString() } });
    } catch (e) { setErr('The render didn’t work: ' + (e.message || e)); }
    finally { setBusy(false); }
  }

  async function saveCap() {
    const n = Number(String(capEdit).replace(/[^0-9.]/g, ''));
    if (!(n >= 0 && n <= 500)) { setErr('The limit must be between $0 and $500.'); return; }
    const r = await sbClient().rpc('venia_board_render_set_cap', { n });
    if (r.error) { setErr(r.error.message || 'The limit didn’t change.'); return; }
    setCapEdit(null); loadMonth();
  }

  return (
    <div className="modal-wrap" onPointerDown={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="modal rn-modal" role="dialog" aria-label="Render">
        <div className="vp-head"><h2>{again ? 'Render again' : 'Render'}</h2><button className="link" disabled={busy} onClick={onClose}>Close</button></div>
        {gone ? <div className="side-empty">The sketch or swatch this was made from isn’t on the board any more.</div> : (<>
          <div className="rn-pair">
            <figure><div className="rn-pic">{preview ? <img src={preview} alt="" /> : null}</div><figcaption>{skName || 'Sketch'}</figcaption></figure>
            <span className="rn-plus">+</span>
            {swatches.map((e, i) => (
              <figure key={e.id}><div className="rn-pic sw">{files[e.fileId] ? <img src={files[e.fileId].dataURL} alt="" /> : null}</div><figcaption>{swNames[i]}{swatches.length > 1 ? (i ? ' (contrast)' : ' (main)') : ''}</figcaption></figure>
            ))}
          </div>
          <label className="rn-words">
            <span>Notes for the render (optional)</span>
            <textarea rows={2} maxLength={400} value={words} onChange={e => setWords(e.target.value)} placeholder="e.g. matte, heavy drape, tonal stitching" />
          </label>
          <div className="rn-month">
            {month ? (<>
              This month: {Number(month.count) || 0} {Number(month.count) === 1 ? 'picture' : 'pictures'}, {money(month.spent)} of the {money(month.cap)} limit.
              {month.can_change && capEdit === null && <button className="link" onClick={() => setCapEdit(String(month.cap))}>Change limit</button>}
              {capEdit !== null && <span className="rn-cap">$<input value={capEdit} onChange={e => setCapEdit(e.target.value)} inputMode="decimal" /><button className="link" onClick={saveCap}>Save</button><button className="link" onClick={() => setCapEdit(null)}>Cancel</button></span>}
            </>) : 'Checking this month’s renders…'}
          </div>
          <p className="rn-small">The sketch and swatch go to Google’s Gemini to make the pictures. Two versions land beside the sketch; nothing on the board changes.</p>
        </>)}
        {err && <div className="note-bar warn">{err}</div>}
        <div className="vp-foot">
          <span className="vp-hint">{busy ? 'Making two versions. This can take about half a minute.' : 'About ' + money(PER_TAP) + ' for two versions'}</span>
          <button className="solid" disabled={busy || gone || short || !store.canEdit} onClick={go}>{busy ? 'Rendering…' : short ? 'Monthly limit reached' : '✦ Render 2 versions'}</button>
        </div>
      </div>
    </div>
  );
}
