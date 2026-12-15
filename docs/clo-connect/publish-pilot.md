# Publish from CLO to coreOS

CLO Connect opens a dockable panel in CLO, with a tool window fallback. A designer signs in through the usual coreOS browser session, chooses an authorized workspace, reviews the archive in CLO and confirms publication. Every connection starts with a private test destination with no Product style ID. Deploy Previews only offer tests. On the main site, an eligible workspace can explicitly select **Product style** under **Upload to** and choose a style. Switching workspaces resets this choice. Live publishing requires an explicit `clo-connect-live` entitlement and a Product style. Live revisions appear in CLO Connect and in **CLO revisions** within the Product style editor.

## Install once for a designer

Download **CLO plug-in** from CLO Connect and extract the ZIP into a permanent folder. In **Plugins → Plug-in Manager → + ADD**, select `coreos_clo_connect.py`, name it **CLO Connect**, choose its position and click **OK**. Launch it from **Plugins → CLO Connect**. Close CLO to replace the file for an update. Keep preview and production installations separate. The designer ZIP contains only the plug-in and instructions. [CLO registration guide](https://developer.clo3d.com/register.html)

## Administrator setup for the existing VENIA OS Supabase project

1. Confirm the project shown in Supabase matches the project URL in VENIA OS’s cloud settings. In that project, apply [the CLO Connect migration](../../supabase/migrations/20261215_clo_connect_publish.sql), followed by [the test uploads migration](../../supabase/migrations/20261215b_clo_connect_test_uploads.sql). The administrator ZIP is no longer published with the site. Build it locally with `python3 modules/clo-connect/build_download.py --admin` when you need it.
2. Deploy the [CLO Connect Edge Function](../../supabase/functions/clo-connect/index.ts) to that same project. It uses Supabase's built-in server credentials. Disable the gateway's legacy JWT check for this function. The function authenticates the desktop's random device credential and checks the browser-approved workspace, style and Product access on each request.
3. Enable the module by setting the VENIA workspace's `venia_entitlements` row for `clo-connect` to `on` or an active `trial`. The module requires an active tenant and Product access. Product editors and workspace owners or admins can publish. Authorized Product viewers can download revisions while the module is enabled.
4. Build the standalone panel for the browser deployment and the Supabase project. The Netlify build generates the designer and administrator downloads using the deployment origin.

```sh
supabase functions deploy clo-connect --project-ref unxfaeqjskzzmhyrekqx --no-verify-jwt
PYTHONPATH=diagnostics/clo-connect python3 modules/clo-connect/build_panel.py coreos_clo_connect.py \
  --site https://creator.veniacollection.com \
  --supabase-url https://unxfaeqjskzzmhyrekqx.supabase.co
```

To check the selected project before applying the migration, run this read-only query in its Supabase SQL Editor. A configured VENIA workspace returns a revision table name, `true` for private storage and an `on` or active `trial` entitlement.

```sql
select
  to_regclass('public.venia_clo_revisions') as revisions_table,
  (select not public from storage.buckets where id = 'venia-clo-connect') as private_storage,
  (select status from public.venia_entitlements
    where tenant_id = 'main' and module = 'clo-connect'
      and (until is null or until >= current_date)) as venia_entitlement;
```

## Publish a test revision

1. Open a saved test garment. In **Plugins → CLO Connect**, click **Connect to coreOS**. Match the confirmation code, select the workspace and click **Approve test upload**.
2. Return to CLO and click **Prepare saved project**. Review the target, file types, schematic count and warnings. The panel checks for unsaved edits and copies the saved ZPRJ byte for byte. It checks the active project path and original file after collection.
3. Check the destination and choose **Send package** (**Send test upload** on previews), then confirm. A successful upload opens the revision in your browser. Use **Check upload** for a receipt or retry. An interrupted upload retries the same package.
4. To revisit an upload, select the upload row in CLO Connect. Drag to rotate, zoom, reset or select an image. Check the details, pattern assignments, measurement export and findings. Use **Download ZIP** for the original evidence.

The review opens the private ZIP through the signed-in user's existing Storage access. It loads one archive at a time into browser memory, checks displayed file sizes and SHA-256 against the manifest, skips extracting native and CAD files and blocks external GLB resources. Existing project PNGs remain viewable. Older revisions need a fresh test export for new views. Missing fields and failed exports require manual review. Measurements retain CLO’s original labels and units.

### Check the desktop capture

- Run a comparison with Schematic Render initially off and then on. The plug-in requests a current-view thumbnail and two four-image schematic sets at 1600 × 1600, first with the original avatar visibility and then with all avatars hidden. Confirm the images show the garment, seam lines and intended avatar visibility. Check the render setting, camera, active project and saved state afterwards. The plug-in blocks upload if it cannot confirm restoration after changing Schematic Render or avatar visibility. If an avatar was visible and the two sets have identical hashes, the panel reports the duplicate and only sends the original set.
- Check the active colorway, widths, piece areas and fabric assignments against CLO. Test a garment with points of measure and compare the exported CSV with the 2D and 3D readings. Size names alone cannot verify grading. No BOM or production record is updated.

## Review in coreOS

In the Make group, choose **CLO Connect**. The module uses the signed-in workspace and its Product permissions. Search by style or revision ID, or switch between **All uploads**, **Product styles** and **Tests**. The archive is read only when you select a revision. In **Product**, expand **CLO Connect · View 3D and files** on the style or in **Files & Notes**. Only existing style-linked revisions with the same workspace and style ID appear there. Test uploads have no style ID. Preview publishing remains test-only even when reviewing a linked revision.

Click **Garment only** or **Original view** to switch between available schematic sets. The thumbnail and source ZPRJ can still include the avatar. Download individual images, the project, 3D model, patterns or available fabrics from the viewer. Download the complete ZIP to retain rule files, companions and checksums.

## Create an editable pattern in Dr4ft

1. Choose **Import from CLO** in the Dr4ft library or open **CLO Connect**. Select the upload and choose **Open in Dr4ft** beside its files. Each DXF has its own action.
2. Check piece count, first piece dimensions and size labels. An unexpected rectangle, missing grade, separate RUL table or unknown units requires manual review. Cancel to leave the library unchanged.
3. Choose **Create and open** for an independent, private pattern in this workspace. The style editor offers **Save to Dr4ft** to keep the style form open. Test copies are always unlinked. For a style revision, the copy references that style. Its document keeps the source workspace, revision, DXF path, checksum and review notes.

This uses the private Dr4ft build's detached DXF reader, the existing signed-in Dr4ft library and its Only me policy. Import supports text DXF up to 16 MiB. It converts the embedded outlines to editable geometry. It does not apply separate RUL tables or verify manufacturing fidelity. Compare scale, grades, cut and sew outlines, notches and curves against the source before use. Retain the original ZIP.

## Add a library asset in CLO

1. In **Plugins → CLO Connect**, choose **Browse styles**. Match the code and approve library access for the intended workspace in the browser. Return to CLO and choose **Open library**. Choose **Show results** if the catalog is still loading.
2. In the non-modal Styles window, type any combination of name, code, season, category, colour or fabric. Choose a season or **With CLO files**. Search filters the loaded catalog locally. Clear filters to start over. Use **Previous** and **Next** for six styles at a time. Select **Style details** or **View revisions**. Use **Back to results** to keep the search and page. For linked styles, choose a revision from the latest 100, then **Choose files**. Use **Check download** for a slower transfer. Close and reopen the window to refresh the catalog.
3. In a saved test copy, select and confirm one asset. Garments append without the source avatar or scene. Patterns append as DXF with the matching RUL if present. A ZFAB or JFAB is added to the Fabric list. Review scale and grading before saving.
4. For a test revision or an existing download, choose **Download ZIP** in coreOS and **Add from Downloads** in CLO. Choose another path if Downloads is redirected.

The gallery requests Product hero images for visible styles. It accepts JPEG and PNG images up to 3 MiB from the configured public photo bucket, Shopify product CDN and supported embedded Product images. Unknown hosts and redirects are skipped. Missing photos leave the style available by code, colour and fabric. Use **Load photos** for late images because the documented CLO GUI callbacks run on the main thread. Thumbnails are stored in a temporary folder cleaned up on window close. The gallery does not load ZIPs until an explicit file request. Unlinked test revisions never count toward the file filter.

The read-only library function uses the existing Netlify connector configuration (SUPABASE_ANON_KEY, MCP_ENCRYPTION_KEY and private Blobs). It seals the browser access token for a grant lasting at most 30 minutes, without a refresh token. The panel keeps a separate random secret in memory. Every lookup checks workspace access as the signed-in person, and a download uses a 60-second storage link to one authorized style revision. A new approval is needed after expiry. If unavailable, the ZIP workflow remains available.

Checksums detect changes relative to the manifest and do not authenticate an unknown download. Earlier revisions can only provide the assets they contain. Separate master block and trim libraries and automatic synchronization remain future work.

## Acceptance checks

- Verify the panel on Windows CLO 2026.2.202. Open the downloaded native project, reimport a multi-size ASTM DXF and render the GLB. Record any differences in sizes, dimensions, geometry, seams and materials.
- Publish once and retry the same operation. Confirm the retry returns the existing receipt. Confirm a different workspace cannot list the revision or read the archive.
- Disable the entitlement after approval and before publication. Confirm publication fails. Re-enable it and approve a new connection.
- Check the selected Product style's **CLO revisions** link and download the archive as an authorized viewer.

### Compare DXF bounding boxes

The publishing export uses metric ASTM with grading and baselines enabled and a bounding box per pattern. CLO also documents one bounding box around all pieces. That mode is a candidate explanation for the outer rectangle observed after reimport. [CLO DXF options](https://developer.clo3d.com/optiontype.html#exportdxfoption)

1. Save a test project with known pattern dimensions and graded sizes. In the CLO Connect panel, click **Compare DXF exports**. The local folder contains `one-box/one-box.dxf`, `box-per-pattern/box-per-pattern.dxf`, and `comparison.json`, which records the host default and both requested settings.
2. Import each file into a separate blank CLO project as ASTM, millimeters, 100% scale, with identical curve and notch settings. Check whether the outer rectangle exists in each import, whether it can be selected separately, and whether a sleeve or body piece can be selected and measured independently. Compare grades, curves, notches, and dimensions against the source.
3. For review, share the two DXFs, any matching `.rul` sidecars, `comparison.json`, and screenshots of the reimported 2D windows. Keep the original ZPRJ local.

The pilot creates a separate revision per explicit publish. Updating BOM, specifications, approvals or production orders requires a later review workflow. Library retrieval and revision synchronization are separate CLO Connect workflows.

The pairing expires after 30 minutes. The service sends file data directly to the private Storage bucket through a signed staging upload and moves the archive to its revision path before recording the receipt. Publication checks stored size against the planned upload. Reopening and semantic validation remain part of acceptance. Set the Supabase project upload limit for the intended fixture size, up to the pilot cap of 250 MiB per archive. Use Storage APIs for cleanup of expired staging objects and orphaned archives after inspecting their pairing and revision records.
