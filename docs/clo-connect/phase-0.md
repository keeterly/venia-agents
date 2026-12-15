# coreOS Connect for CLO · Phase 0

This review covers the existing architecture, proposed contracts and local evidence collector. The supplied developer portal archive established the documented Python bindings for the first desktop diagnostic. Run it in CLO 2026.2.202 on Windows to verify callable methods and export behavior. An isolated two-organization test environment is the next architecture prerequisite before implementing the Integration API. [Capability matrix](capabilities.md) · [Desktop diagnostic](../../diagnostics/clo-connect/README.md)

**Product boundary.** coreOS is the commercial platform. VENIA OS is VENIA’s workspace and the first implementation. coreOS Connect is the integration framework. coreOS Connect for CLO is a separately activated, entitlement-gated adapter and desktop plugin. The browser platform owns its product, material, pattern and production records. A customer can use those records without a CLO license.

## 1. Existing architecture audit

Baseline is `keeterly/venia-agents` `main` at `7fa7f35f6e9f4791f7691dd26f30edbff4d3af45`. The audit examines the checked-in implementation and migrations. It does not establish the live Supabase schema, deployed policy state, or paid-plan configuration.

| Area | Existing implementation and reuse | Constraint before commercial exposure |
| --- | --- | --- |
| Application and module registry | Static Netlify browser shell. `MODULES` defines state ownership. `MODULE_MANIFEST`, `VeniaOS.get()` and framed module manifests already define module boundaries. [Netlify](../../netlify.toml) · [Module contract](../modules.md) | Integrate through a versioned server API. The desktop client should not read browser state, storage or a framed module session. |
| PLM and materials | Product owns styles, materials, vendors, BOM and POM data. The core Catalogue is a projection. `moduleSplit`, `moduleAssemble` and the sync path serialize and merge browser state across module rows. [Shell](../../venia-control-panel-v1.html) · [Catalogue policy](../../supabase/migrations/20260831b_venia_catalog_projection.sql) | Resolve canonical IDs back to existing style and material records. Add server-owned revision records and projections. The browser snapshot merge is not the immutable revision protocol. Catalogue access does not imply cost access. |
| Tenant identity and gating | Supabase has `venia_tenants`, `venia_tenant_members`, `venia_entitlements`, and the `venia_can` helper. Desktop actions can eventually reuse organization membership once generalized. [Tenant foundation](../../supabase/migrations/20261118b_venia_brands_subscriptions.sql) · [Company access changes](../../supabase/migrations/20261212_venia_company_owners_personal.sql) | Shell initializes `VENIA_TENANT` to `main`, Boards hard-codes `main`, and Dr4ft checks grants against `main`. Legacy grant paths and default-on module behavior need explicit scoping before use for Connect. Verify two live test organizations with server and storage policies. [Shell](../../venia-control-panel-v1.html) · [Boards store](../../modules/boards/src/store.js) · [Dr4ft endpoint](../../netlify/functions/pattern-cad.js) |
| Pattern library and handoffs | Dr4ft has a pattern library with `workspace_id`, `style_id`, `rev`, and a save RPC. Handoffs already carry a versioned pattern payload into a tech pack for review. [Patterns schema](../../supabase/migrations/20261120_venia_patterns.sql) · [Handoffs schema](../../supabase/migrations/20261119_venia_handoffs.sql) · [Tech pack handoff](../handoffs-dr4ft.md) | Dr4ft is maintained in a separate private repo. This audit used the checked-in host and contracts. Preserve its revision semantics and evolving personal access policies. Bring approved data into shared collections only through explicit authorized publication. [Host and scope](../../modules/pattern-cad/README.md) · [Private pattern access](../../supabase/migrations/20261212d_venia_patterns_only_me.sql) |
| Production and finance | Runs and POs already connect styles, BOM, costing, vendors, dates and receipts. `rsCommit` persists a run draft and the UI already consumes pattern yield in BOM lines. [Browser shell](../../venia-control-panel-v1.html) · [Dr4ft BOM contract](../../modules/pattern-cad/README.md) | Add a frozen garment-revision reference at release. Preserve older runs without guessing a revision. Generate suggested BOM and costing changes for review. |
| Backend, files and login | Netlify functions and Supabase Edge Functions serve existing integrations. The MCP connector has OAuth-specific plumbing. Private buckets and signed file flows exist for other modules. [MCP OAuth](../../netlify/functions/mcp/oauth.js) · [Boards sharing](../../supabase/migrations/20261119_venia_board_sharing.sql) | Reuse the deployment and authentication primitives. The current MCP flow and hosted origin checks are specific to that connector. Introduce a dedicated public-client authorization flow and tenant-bound private upload/download broker. |

## 2. CLO evidence and capability matrix

The [matrix](capabilities.md) lists the desktop probes, fixture expectations, fallback paths, and relevant vendor documentation. Evidence levels are intentionally separate: documented interface, present in a pinned runtime, invoked, and verified against a known fixture. A native file copied by hand proves neither an SDK export nor round-trip fidelity.

The [CLO publishing pilot](publish-pilot.md) covers the explicit Publish workflow and the isolated deployment and desktop acceptance checks.

## 3. Proposed integration architecture

1. **CLO desktop adapter.** The Library, Publish and Sync surfaces talk to the same Integration API. Keep CLO host imports, conversion, platform packaging and version checks in this adapter. Start with a desktop shell using the documented Python GUI route if the lab confirms it. Consider C++ Library Window integration after the Python capability and support review.
2. **coreOS Connect gateway.** Authenticate the desktop client, select an authorized workspace, intersect identity scopes, membership and entitlements, then bind every operation to that workspace. Core PLM and libraries retain independent use and permissions. Prefer stateless authenticated functions around Postgres and storage. Verify and process large blobs in a worker or storage-supported pipeline instead of proxying project bodies through request handlers.
3. **Canonical assets and change workflow.** Store original files and normalized revision data. Apply only reviewed, explicit changes to live PLM. Maintain format/version-specific readers and validators without coupling production to CLO. Expose findings and immutable lineage to pattern cards, BOM, costing, purchasing and production release.
4. **Library pull.** Query approved, workspace-visible assets, choose a specific revision, and issue short-lived download URLs after a permission check. Cache by workspace and revision, never by display name. Attach source references to a project through supported CLO metadata or a sidecar.
5. **Publish.** User selects product and intended base revision. Adapter gathers available evidence, preserves the native project, prepares derivatives and association manifest, and lets the designer resolve missing or ambiguous data. Upload to a staging session, verify files server-side, reserve a new immutable garment revision, append dependencies and validation findings, and propose changes to the product. Notify downstream owners. The production pin stays on its approved revision until release. The [local package inspection](../../diagnostics/clo-connect/README.md#inspect-a-proposed-publish-package) exercises file roles and exact revision links against supplied fixture evidence.
6. **Sync.** Reconciliation shows local edits, newer approved source assets and pending imports. Updating a master asset records impact on dependent revisions. Users decide whether to start a new garment revision with that asset.

The CLO asset library exposes **fabrics** (simulation payload plus manufacturing spec), **trims** (visual versus manufacturing records), **blocks** (governed fit foundation plus grading), and **patterns** (style-specific sets or reusable components). The common API provides filters, thumbnails, pinned revisions, recent use and collections. Favorites can remain user-scoped. Drag/drop, direct apply, and import into a current project depend on host evidence.

## 4. Data model and identity

| Record | Proposed key and invariants |
| --- | --- |
| Asset | Server-issued stable UUID, scoped to workspace. Kind `fabric / trim / block / pattern / garment`. Optional workspace-local business code and bridge to existing product, material or pattern IDs. Names, file hashes and CLO IDs are never primary identities. |
| Asset revision | Immutable UUID with workspace, asset, revision sequence, creation actor/time, optional parent, provenance and normalization profile version. Approval, supersession and revocation are separate events. A mutable head stores latest and approved revision pointers separately. |
| Rendition | Own ID and tenant-bound revision FK, role `native_original / derived / preview / normalized_manifest`, original extension, format and exporter build, storage key, length and server-verified SHA-256. A blob digest proves bytes and may dedupe within the same workspace. |
| Revision relation | Tenant-bound endpoints referring to exact revision IDs. Typed edges such as `uses_fabric`, `uses_trim`, `derived_from_block`, `uses_component`, or `production_pin`. Include local piece/assignment key, source adapter, and optional coverage metadata. Keep direct source and ancestral relationships. |
| External association | Namespace by workspace, adapter and persistent project key. Preserve native ID where documented, a project-local sidecar key, source asset/revision, and reconciliation state. Use versioned sidecars with explicit project fingerprints. A copied project forks the project key while retaining derivation edges. Ambiguous matches need user confirmation. |
| Validation and publication | Store profile, severity, code, subject path or piece ID, source, reviewed disposition, upload/publish job state and idempotency key. Missing, unsupported, empty and invalid have distinct meanings. |
| Production dependency | Workspace-bound link from a run/order or issued document to the exact approved garment revision. Changes to upstream assets queue impact review. Issued records and native source files are retained. |

Normalize only evidence that the adapter can explain. Every extracted field carries a declared unit or coordinate space where applicable, provenance (`native_extracted`, `derived`, `manual`), and source version. Preserve curve/control points alongside approximations where possible. Record size order, base size, grade rules, orientation, seam versus cut geometry, grainline, notches, internal lines and trim attachment references where verified. Represent unsupported fields as findings. An exported DXF and browser GLB are renditions, never surrogates for the native project.

## 5. Required migrations and rollout

These changes are proposed for review. Phase 0 adds no executable SQL, policies, buckets or production data changes.

| Order | Proposed migration | Rollout validation |
| --- | --- | --- |
| 1 | Confirm full baseline SQL in an isolated Supabase project. Backfill verified Auth user IDs for membership rows with existing email-to-ID evidence. Add unique workspace/user membership and explicit capability grants for read, publish, approve, manage and view-cost. Add a default-deny CLO entitlement and activation record using the existing entitlement model. | Compare existing VENIA access before/after on fixtures. Never auto-link an uncertain email. Add and test a second workspace before any connector deployment. |
| 2 | Add `asset`, `asset_revision`, `asset_file`, `asset_relation`, `external_association`, `asset_approval_event` and explicit bridge records. Unique `(workspace_id,id)` on tenant-owned entities and composite tenant-bound FKs for every cross-record link. Add unique `(workspace_id,asset_id,revision_no)` and lookup indexes. | Force RLS and scoped grants. Deny direct changes/deletion to published revision payloads. Test cross-tenant ID swaps at database and API levels. |
| 3 | Add upload/publish sessions, findings, connector audit events, quota reservations and private storage namespaces. Worker role can finalize verify operations, not bypass tenant checks on user-supplied IDs. | Reject storage path escape, public access and unverified receipts. Test retries/reservations, abandoned upload expiry and audit visibility. |
| 4 | Backfill IDs and explicit bridge rows for VENIA test fixtures. Add optional production pins and review queue. Add canonical approved pointers and projection jobs. Keep old unlinked records working. | Run migration dry-runs and compare counts. Compare approved projections and their original sources. Block new connector-linked releases with unresolved blocking findings. |
| 5 | After pilot review, enforce tenant keys/constraints on the new surfaces and expand tenant enrollment. Use compatibility reads while handing off legacy paths. | Prove rollback of connector activation, reversible read rollout and retained immutable files. Keep existing records readable after deactivation. |

Use transactions for finalization, revision numbering, idempotency claim, findings, and outbox. Object storage bytes are staged before the transaction. A failure leaves no visible revision. Garbage collection must preserve native originals referenced by any revision, outgoing association or production pin.

## 6. Integration API draft

Namespace `/integration/v1/workspaces/{workspaceId}`. JSON metadata, opaque cursor pagination, versioned manifest media type, no permanent API keys. Foreign resource IDs are addressed under the workspace path and checked against verified membership and role in storage and the database. Typed errors include a code, request ID, and safe field-level details.

| Method and route | Contract |
| --- | --- |
| `GET /integration/v1/workspaces` | Return authorized workspaces with connector status, capabilities and quotas. No membership details for other workspaces. |
| `GET …/assets?kind=&q=&approval=&cursor=` | Page workspace-visible projected assets. Restrict cost/inventory fields separately. Return immutable revision handles and authorization-gated thumbnail references. |
| `GET …/assets/{id}/revisions/{rev}` | Return the exact revision, files, and accessible lineage. No object storage paths exposed as download authority. |
| `POST …/files/{id}/download-session` | Authorize one file and issue a short-lived signed URL. Scope the object key, log the event, and account for entitlement changes and URL lifetime. |
| `POST …/publishes` | Accept product, base revision, manifest/profile version, file declarations (role, length, SHA-256) and an `Idempotency-Key`. Reserve quota and return staging session IDs. Identity is from server auth, never the manifest. |
| `POST …/publishes/{id}/upload-slots` | Issue scoped time-limited resumable upload instructions tied to reservations. A client-supplied proof or ETag does not replace server verification. |
| `POST …/publishes/{id}/validate` | Verify hashes, content and tenant links. Return blocking and review findings `{code,severity,subject,source,message}`. For heavy verification return `202` and status URL. |
| `POST …/publishes/{id}/commit` | Explicit, idempotent finalize. Validate session, entitlement and unchanged base again. Return revision ID or `409` on stale base/key conflict; `422` for unresolved blocking findings. |
| `GET …/publishes/{id}` | Return status, progress, findings and resulting revision if committed. Use authorization on every poll. |
| `POST …/revisions/{id}/approvals` | Require scoped approver authority and concurrency check; append event and atomically update approved pointer. |
| `GET …/assets/{id}/impact?revision=` | Workspace-filtered downstream uses, including pinned production references and superseded-source status. |

Use `401` for expired or invalid sessions, `403` for a denied action in an accessible workspace, and `404` for invisible resources. Define quota and throttling errors with client retry rules. Define what a recorded revision means independently of whether the user approved production use.

## 7. Plugin development and distribution

- Pin pilot CLO release/build, edition, Python version, OS, CPU, and SDK documentation revision. Determine UI threading and load/unload rules using the official runner. Use a disposable garment fixture for each developer iteration. The diagnostic uses only Python standard library and passes explicit adapters to capture evidence.
- Try the Python GUI adapter first if supported. Measure search, thumbnails and large asset handling. Test native library SDK independently with its official headers/samples. Use a C++ build only when required for validated native affordances. Establish support and signing obligations with CLO before choosing a binary distribution model.
- Give the pilot an internal installer with a build/OS compatibility check, checksums, documented uninstall and clean token/cache removal. Progress toward signed installers and pinned dependencies, staged release channels, rollback and a support matrix. Validate vendor licensing and redistribution terms for SDK components and customer plugin distribution. No hardcoded organization data or embedded service credentials.

## 8. Security and multi-tenancy

Use the system browser and an authorization-code flow with PKCE and a registered native redirect supported by the identity provider. Use short-lived tokens, secure OS credential storage for refresh credentials, logout/revocation and independent workspace selection. No service-role key, reusable API key, or browser-session scraping in the plugin.

A workspace is an authorization input on every request. Verify current membership, action permission and active entitlement server-side, and enforce tenant-scoped FKs, RLS and storage ACLs independently. Unknown or inactive integration entitlement denies Connect. Deactivation stops new operations immediately at the API; keep paid-policy-compliant retention and archival/export obligations separate from active permission. Bound signed URL lifespan and establish the local cache/offboarding policy for proprietary assets. Explicit external sharing is a separate grant, never implied by shared asset codes, digests or supplier names.

Intake checks include MIME/signature plausibility, declared size, cryptographic digest, quotas, format version and scan results. Process archives and parsers in isolated workers with bounds on extraction, traversal, geometry size, texture size and compute. Never execute imported scripts or external references. Log opaque action IDs and actor/workspace, not access tokens, signed URLs, sensitive costs, or proprietary filenames in general telemetry. Track usage per workspace for quotas and plan transitions.

## 9. Technical risks and limitations

| Risk | Mitigation and release gate |
| --- | --- |
| Python API and native C++ integration differ by build and OS | Confirm precise SDK signatures, UI unload behavior, events and install path on the supported matrix. Keep compatibility profile per adapter version. |
| Plugin metadata might not survive save/reopen, merge or Save As | Lab test native metadata persistence and a portable sidecar fallback. Match candidates through stable keys and project scope. Review ambiguity. |
| DXF or GLB loses manufacturing semantics | Compare fixture seams, notches, grainline, units, grading, material transforms and model precision. Preserve originals and mark loss. |
| Nesting access or license limits | Verify licensed availability, read/export APIs, fabric width/direction and repeat data. Treat manual evidence or a separate marker engine as alternative evidence sources. |
| Legacy VENIA-first permissions or snapshots | Require two-workspace isolation and targeted legacy regression tests. Refuse to expose cross-tenant raw module reads from the new API. |
| Large assets and partial uploads | Use resumable uploads, verification and atomic metadata commit. Separate derived processing and schedule cost budgets. |
| Inconsistent data near release | Store immutable approval and production pins, explicit validation, impact review and recheck immediately before release. |

## 10. Phased roadmap

| Phase | Exit evidence |
| --- | --- |
| 0 · Audit and feasibility | Official SDK/version references and fixture run, collected evidence, key gaps agreed, and a reviewed scope decision. |
| 1 · SaaS integration foundation | Two tenants, explicit entitlements, canonical IDs, safe file staging and an isolated backend CI suite. |
| 2 · Desktop shell and auth | Supported runtime panel or plugin boots, system-browser sign-in and tenant switching work, diagnostics and uninstall available. |
| 3 · Library retrieval | Approved fabric, trim, block and pattern revisions are retrieved and linked back to source. |
| 4 · Publish | Explicit staged publish retains native sources, normalizes verified fields, and returns actionable omissions. |
| 5 · Lineage and governance | Revision pins, asset reuse edges, reconciliation, approval and impact notifications work across library and production. |
| 6–8 · Visualization, validation, documents | Reviewable 2D/3D rendition, fixture-based pattern validator, pattern cards and reviewed BOM projections. |
| 9–11 · Manufacturing intelligence | Marker planning, consumption, cost/purchase projection, and later grainline, repeat matching, shrinkage, grading and sampling comparisons. Capabilities consume canonical data independently of CLO. |
| 12–13 · Distribution and adapters | Commercial packaging, limits and subscription lifecycle pass. Add further CAD, Illustrator, commerce and manufacturing connectors through scoped adapters. |

## 11. Testing and acceptance

| Gate | Acceptance criteria |
| --- | --- |
| Phase 0 desktop | Repeat the [fixture procedure](../../diagnostics/clo-connect/README.md) on each intended pilot CLO build and OS. Compare captured values and export provenance with independently recorded fixture expectations. Record license features, SDK method/overload, official citation, runtime result and fidelity comparison per matrix cell. Preserve the original project checksum. Review unsupported fields and decide whether a manual fallback is acceptable before advancing. |
| Retrieval and lineage | Pull pinned approved fabric, trim, block and pattern revisions. Preserve associations through save/reopen, Save As, piece copy and replacement. A newer master asset generates impact notices while old revisions keep their original references. |
| Publishing and integrity | Try failed, duplicate and resumed uploads, two users committing against the same base, a checksum mismatch, missing required role, invalid units and unsupported geometry. Expose precise findings; one idempotent commit publishes one immutable revision. |
| Tenant and role isolation | Seed two organizations with matching business codes and filenames. Test cross-ID reads, direct bucket access, guessed upload/download keys, expired URLs, project switching mid-upload, entitlement revocation, lack of cost permission and unauthorized approval. All denied at the API and persistence layers. |
| Production | Existing VENIA approvals, pattern cards, BOM and run workflows still read correctly. Review proposed deltas. An approved pinned revision remains reproducible after a master or garment changes. |
