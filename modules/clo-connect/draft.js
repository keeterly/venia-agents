// Only a revision reference crosses a page navigation. The embedded module
// resolves it again from the signed-in workspace before offering an import.
export function draftActions({ assets, item, workspace, manifest, blob, signal, warn, pieces, sizes }) {
  const files = manifest.files.filter(f => f.capability === 'dxf' && /^exports\/dxf\/[^/\\]+\.dxf$/i.test(f.path));
  const shell = window.parent !== window && window.frameElement?.dataset.cloFrame === '1';
  if (!files.length || (shell && !parent.veniaPatternCadOn?.())) return;
  for (const file of files) {
    const button = document.createElement('button');
    button.className = 'primary draft';
    const title = 'Open in Dr4ft' + (files.length > 1 ? ' · ' + file.path.split('/').pop() : '');
    button.textContent = title;
    assets.prepend(button);
    button.onclick = async () => {
      if (!shell) {
        location.assign('/?' + new URLSearchParams({ cloWorkspace: workspace, cloRevision: item.id, cloDxf: file.sha256 }));
        return;
      }
      button.disabled = true;
      button.textContent = 'Checking pattern…';
      try {
        await parent.veniaCloImport(window, {
          workspace, item, file, blob, signal, pieces: pieces.length, sizes,
          units: manifest.export_settings?.dxf?.units || 'auto',
          rules: manifest.files.some(f => /\.rul$/i.test(f.path)),
        });
      } catch (error) {
        if (!signal.aborted) warn(error.message || 'Dr4ft could not open this DXF.');
      } finally {
        button.textContent = title;
        button.disabled = false;
      }
    };
    if (shell && new URLSearchParams(location.search).get('draft') === file.sha256) {
      const url = new URL(location.href);
      url.searchParams.delete('draft');
      history.replaceState(null, '', url);
      button.click();
    }
  }
}
