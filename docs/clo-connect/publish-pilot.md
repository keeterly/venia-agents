# Publish from CLO to coreOS

CLO Connect opens a native tool window in CLO. A designer signs in through the usual coreOS browser session, chooses an authorized workspace, reviews the archive in CLO and confirms publication. Deploy Previews use a private test destination with no Product style ID. Live publishing requires an explicit `clo-connect-live` entitlement and a Product style. Live revisions appear in CLO Connect and in **CLO revisions** within the Product style editor.

## Connect to the existing VENIA OS Supabase project

1. Confirm the project shown in Supabase matches the project URL in VENIA OS’s cloud settings. In that project, apply [the CLO Connect migration](../../supabase/migrations/20261215_clo_connect_publish.sql), followed by [the test uploads migration](../../supabase/migrations/20261215b_clo_connect_test_uploads.sql). On a project already using CLO Connect, run **Enable CLO test uploads.cmd** from the Windows ZIP to apply the latter migration.
2. Deploy the [CLO Connect Edge Function](../../supabase/functions/clo-connect/index.ts) to that same project. It uses Supabase's built-in server credentials. Disable the gateway's legacy JWT check for this function. The function authenticates the desktop's random device credential and checks the browser-approved workspace, style and Product access on each request.
3. Enable the module by setting the VENIA workspace's `venia_entitlements` row for `clo-connect` to `on` or an active `trial`. The module requires an active tenant and Product access. Product editors and workspace owners or admins can publish. Authorized Product viewers can download revisions while the module is enabled.
4. Build the standalone panel for the browser deployment and the Supabase project. In CLO, open a saved test garment. From **Edit → Python Script**, open the generated file and click **Run Script**.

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

1. Click **Connect** in CLO. Match the confirmation code in the Deploy Preview, select the workspace and click **Approve test upload**.
2. Return to CLO, click **Check connection** and save the open project in CLO. Click **Prepare package** and review the file list and findings. The panel checks the saved state, copies the saved ZPRJ byte for byte, and confirms that the saved file and the active project still match at the end.
3. Click **Publish** and confirm the destination. Click **Check upload** to see the receipt. If the upload is interrupted, use **Publish** again while the connection and prepared package are still open.
4. Click **View revisions**, then download the ZIP under **Test uploads**. The ZIP contains the native project, available CAD and visual derivatives, captured structured evidence and a manifest with file hashes and probe findings.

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
