// Add from VENIA (Build 657): pick styles or materials from Product and put
// them on this board, the other way round from Send to Board. VENIA OS hands
// over a plain list when asked (askHost 'boards:catalog'); nothing here reads
// Product's data itself. Shown only while Product and Boards are both on.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { askHost, inHost } from './host.js';
import { styleCaption, materialCaption } from './importer.jsx';
import { store } from './store.js';
import { prepareImage } from './images.js';

// Is the link on? Asked once; false when Boards runs on its own.
export function useProductLink() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!inHost) return;
    let live = true;
    askHost('boards:link', {}, 4000).then(r => { if (live) setOn(!!(r && r.on)); });
    return () => { live = false; };
  }, []);
  return on;
}

const stage = (v) => { v = String(v || ''); return v === 'sms' ? 'SMS' : v.charAt(0).toUpperCase() + v.slice(1); };
const uniq = (arr) => [...new Set(arr.filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b)));

export function ProductPicker({ onClose, onAdd }) {
  const [tab, setTab] = useState('styles');
  const [data, setData] = useState({});       // kind -> items | 'off' | 'none'
  const [q, setQ] = useState('');
  const [season, setSeason] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [picked, setPicked] = useState(() => new Set());
  const [mode, setMode] = useState('linked');
  // Build 964: CLO versions, only when the 3D part of Product is on.
  const [cloOn, setCloOn] = useState(false);
  const [cloPick, setCloPick] = useState(null);   // {revisionId, name, …} the version whose views are open
  const [views, setViews] = useState(null);       // null | 'loading' | {message} | [{name, label, url, blob, on}]
  const [photoBusy, setPhotoBusy] = useState('');  // materialId getting a swatch photo (Build 963)
  const [note, setNote] = useState('');
  const fileRef = useRef(null), photoFor = useRef(null);

  useEffect(() => {
    let live = true;
    askHost('boards:clo-list', {}, 6000).then(r => { if (!live || !r || !r.on) return; setCloOn(true); setData(d => ({ ...d, clo: r.items || [] })); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (data[tab] || tab === 'clo') return;
    let live = true;
    askHost('boards:catalog', { kind: tab }, 8000).then(r => {
      if (!live) return;
      setData(d => ({ ...d, [tab]: !r ? 'none' : !r.on ? 'off' : (r.items || []) }));
    });
    return () => { live = false; };
  }, [tab]);

  const list = Array.isArray(data[tab]) ? data[tab] : [];
  const idOf = (it) => (tab === 'styles' ? 's:' + it.styleId : 'm:' + it.materialId);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return list.filter(it => {
      if (tab === 'styles') {
        if (season && it.season !== season) return false;
        if (category && it.category !== category) return false;
        if (status && it.status !== status) return false;
      } else if (type && it.type !== type) return false;
      if (!t) return true;
      return [it.name, it.code, it.colors, it.content, it.supplier, it.category, it.season, it.type].some(v => String(v || '').toLowerCase().includes(t));
    });
  }, [list, q, season, category, status, type, tab]);

  const toggle = (it) => setPicked(p => { const n = new Set(p); const k = idOf(it); n.has(k) ? n.delete(k) : n.add(k); return n; });
  const allOn = shown.length > 0 && shown.every(it => picked.has(idOf(it)));
  const toggleAll = () => setPicked(p => { const n = new Set(p); shown.forEach(it => (allOn ? n.delete(idOf(it)) : n.add(idOf(it)))); return n; });
  const chosen = [
    ...(Array.isArray(data.styles) ? data.styles.filter(it => picked.has('s:' + it.styleId)) : []),
    ...(Array.isArray(data.materials) ? data.materials.filter(it => picked.has('m:' + it.materialId)) : []),
  ];
  const nS = chosen.filter(i => i.styleId).length, nM = chosen.length - nS;
  const what = [nS ? nS + (nS === 1 ? ' style' : ' styles') : '', nM ? nM + (nM === 1 ? ' material' : ' materials') : ''].filter(Boolean).join(' and ');

  const state = data[tab];

  // Build 963: a material with no photo can get one here: take it or pick it.
  // VENIA OS saves it to that one material, and only while it has none.
  async function addSwatchPhoto(it, file) {
    if (!file || photoBusy) return;
    setPhotoBusy(it.materialId); setNote('');
    try {
      const img = await prepareImage(file);
      const r = await askHost('boards:material-photo', { materialId: it.materialId, image: img.dataURL }, 45000);
      if (!r) { setNote('VENIA OS didn’t answer, so the photo wasn’t saved.'); return; }
      if (r.item) setData(d => ({ ...d, materials: (d.materials || []).map(x => x.materialId === it.materialId ? { ...x, ...r.item } : x) }));
      setNote(r.ok ? 'Saved as the swatch photo for “' + (it.name || 'this material') + '”.' : (r.message || 'The photo wasn’t saved.'));
    } catch (e) { setNote('The photo couldn’t be read. Try another.'); }
    finally { setPhotoBusy(''); }
  }

  // Build 964: open one CLO version and show the pictures inside it.
  async function openClo(it) {
    setCloPick(it); setViews('loading');
    const r = await askHost('boards:clo-views', { revisionId: it.revisionId }, 120000);
    if (!r || !r.ok) { setViews({ message: (r && r.message) || 'VENIA OS didn’t answer. Try again.' }); return; }
    const hasGarment = (r.views || []).some(v => v.garment);
    let si = 0, gi = 0;
    setViews((r.views || []).filter(v => v.blob).map(v => {
      const label = v.garment ? 'Garment only ' + (++gi) : v.schematic ? 'View ' + (++si) : 'CLO snapshot';
      return { ...v, label, url: URL.createObjectURL(v.blob), on: hasGarment ? v.garment : v.schematic };
    }));
  }
  useEffect(() => () => { if (Array.isArray(views)) views.forEach(v => { try { URL.revokeObjectURL(v.url); } catch (e) {} }); }, [views]);
  const cloList = Array.isArray(data.clo) ? data.clo.filter(it => it.newest && (!q.trim() || [it.name, it.code].some(v => String(v || '').toLowerCase().includes(q.trim().toLowerCase())))) : [];
  const cloDate = (at) => { try { return new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }); } catch (e) { return ''; } };
  const viewsOn = Array.isArray(views) ? views.filter(v => v.on) : [];

  if (tab === 'clo' && cloPick) return (
    <div className="modal-wrap" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal vp-modal" role="dialog" aria-label="Pick the 3D views">
        <div className="vp-head">
          <h2>{cloPick.name}</h2>
          <button className="link" onClick={() => { setCloPick(null); setViews(null); }}>Back</button>
        </div>
        <div className="vp-sub">3D version from {cloDate(cloPick.at)}</div>
        <div className="vp-list">
          {views === 'loading' && <div className="side-empty">Opening this version{cloPick.bytes > 4e6 ? ' (' + Math.round(cloPick.bytes / 1e6) + ' MB)' : ''}…</div>}
          {views && views.message && <div className="side-empty">{views.message}</div>}
          {Array.isArray(views) && !views.length && <div className="side-empty">This version has no pictures in it. In CLO, turn on Schematic Render and send it again.</div>}
          {Array.isArray(views) && views.length > 0 && (
            <div className="vp-views">
              {views.map((v, i) => (
                <label key={i} className={'vp-view' + (v.on ? ' on' : '')}>
                  <input type="checkbox" checked={v.on} onChange={() => setViews(vs => vs.map((x, k) => k === i ? { ...x, on: !x.on } : x))} />
                  <img src={v.url} alt={v.label} />
                  <span>{v.label}</span>
                </label>
              ))}
            </div>
          )}
        </div>
        <div className="vp-foot">
          <span className="vp-hint">The views land as pictures linked to this version.</span>
          <button className="solid" disabled={!viewsOn.length} onClick={() => onAdd({ layout: 'clo', clo: { revisionId: cloPick.revisionId, styleId: cloPick.styleId, name: cloPick.name, at: cloPick.at, views: viewsOn.map(v => ({ label: v.label, blob: v.blob })) } })}>
            {viewsOn.length ? 'Add ' + viewsOn.length + (viewsOn.length === 1 ? ' view' : ' views') : 'Pick the views to add'}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="modal-wrap" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal vp-modal" role="dialog" aria-label="Add from VENIA">
        <div className="vp-head">
          <h2>Add from VENIA</h2>
          <button className="link" onClick={onClose}>Close</button>
        </div>
        <div className="vp-tabs">
          <button className={tab === 'styles' ? 'on' : ''} onClick={() => setTab('styles')}>Styles</button>
          <button className={tab === 'materials' ? 'on' : ''} onClick={() => setTab('materials')}>Materials</button>
          {cloOn && <button className={tab === 'clo' ? 'on' : ''} onClick={() => setTab('clo')}>3D</button>}
        </div>
        <div className="vp-filters">
          <input className="field" placeholder={tab === 'styles' ? 'Search name, code, colour' : tab === 'clo' ? 'Search products' : 'Search name, content, supplier'} value={q} onChange={e => setQ(e.target.value)} />
          {tab === 'clo' ? null : tab === 'styles' ? (
            <>
              <select value={season} onChange={e => setSeason(e.target.value)} aria-label="Season"><option value="">All seasons</option>{uniq(list.map(i => i.season)).map(v => <option key={v} value={v}>{v}</option>)}</select>
              <select value={category} onChange={e => setCategory(e.target.value)} aria-label="Category"><option value="">All categories</option>{uniq(list.map(i => i.category)).map(v => <option key={v} value={v}>{v}</option>)}</select>
              <select value={status} onChange={e => setStatus(e.target.value)} aria-label="Stage"><option value="">All stages</option>{uniq(list.map(i => i.status)).map(v => <option key={v} value={v}>{stage(v)}</option>)}</select>
            </>
          ) : (
            <select value={type} onChange={e => setType(e.target.value)} aria-label="Type"><option value="">All types</option>{uniq(list.map(i => i.type)).map(v => <option key={v} value={v}>{v}</option>)}</select>
          )}
        </div>
        {note && <div className="vp-note">{note}</div>}
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; const it = photoFor.current; photoFor.current = null; if (it) addSwatchPhoto(it, f); }} />
        {tab === 'clo' ? (
        <div className="vp-list">
          {!cloList.length && <div className="side-empty">{q.trim() ? 'Nothing matches.' : 'No 3D versions yet. Send one from CLO and it shows here.'}</div>}
          {cloList.map(it => (
            <button key={it.revisionId} className="vp-row vp-clo" onClick={() => openClo(it)}>
              <span className="vp-thumb">{it.image ? <img src={it.image} alt="" loading="lazy" /> : <span className="vp-3d">3D</span>}</span>
              <span className="vp-words"><b>{it.name}</b><small>{[it.code, 'Newest version ' + cloDate(it.at)].filter(Boolean).join(' · ')}</small></span>
              <span className="vp-chev">›</span>
            </button>
          ))}
        </div>
        ) : (
        <div className="vp-list">
          {!state && <div className="side-empty">Getting the {tab}…</div>}
          {state === 'off' && <div className="side-empty">Product isn’t switched on for this workspace.</div>}
          {state === 'none' && <div className="side-empty">VENIA OS didn’t answer. Open Boards from VENIA OS and try again.</div>}
          {Array.isArray(state) && !shown.length && <div className="side-empty">{list.length ? 'Nothing matches.' : 'There are no ' + tab + ' yet.'}</div>}
          {shown.length > 0 && (
            <label className="vp-all"><input type="checkbox" checked={allOn} onChange={toggleAll} />Select all {shown.length}</label>
          )}
          {shown.slice(0, 400).map(it => {
            const k = idOf(it);
            const cap = (tab === 'styles' ? styleCaption(it) : materialCaption(it)).split('\n');
            return (
              <label key={k} className={'vp-row' + (picked.has(k) ? ' on' : '')}>
                <input type="checkbox" checked={picked.has(k)} onChange={() => toggle(it)} />
                <span className="vp-thumb">{it.image ? <img src={it.image} alt="" loading="lazy" /> : null}</span>
                <span className="vp-words"><b>{cap[0]}</b><small>{[it.code, cap[1]].filter(Boolean).join(' · ')}</small></span>
                {tab === 'materials' && !it.image && store.canEdit && (
                  <button type="button" className={'vp-photo-btn' + (photoBusy ? ' busy' : '')} disabled={!!photoBusy} title="Take or pick a swatch photo for this material"
                    onClick={e => { e.preventDefault(); e.stopPropagation(); photoFor.current = it; if (fileRef.current) fileRef.current.click(); }}>
                    {photoBusy === it.materialId ? 'Saving…' : 'Add photo'}
                  </button>
                )}
              </label>
            );
          })}
        </div>
        )}
        {tab !== 'clo' && <div className="vp-foot">
          <div className="vp-mode">
            <label><input type="radio" name="pmode" checked={mode === 'linked'} onChange={() => setMode('linked')} />Linked<small>stays in step with Product</small></label>
            <label><input type="radio" name="pmode" checked={mode === 'copy'} onChange={() => setMode('copy')} />Copy<small>a one-time copy</small></label>
          </div>
          <button className="solid" disabled={!chosen.length} onClick={() => onAdd({ items: chosen, linked: mode === 'linked', groupBy: nS > 1 && !nM ? 'category' : 'none' })}>
            {chosen.length ? 'Add ' + what : 'Pick what to add'}
          </button>
        </div>}
      </div>
    </div>
  );
}
