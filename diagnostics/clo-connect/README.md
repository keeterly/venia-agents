# coreOS Connect for CLO · Desktop diagnostic

The Windows first-run script uses CLO’s embedded Python runner to collect evidence from a disposable project. It works locally and makes no network requests. The supplied developer portal archive establishes the API signatures used here. Running the probes and checking their output in CLO 2026.2.202 is the next feasibility step. [Python runner](https://developer.clo3d.com/python.html) · [API reference](https://developer.clo3d.com/list.html)

## First run on Windows

1. Open a saved scratch copy of a simple `.zprj` in CLO 2026.2.202. Use a garment with at least one fabric and, if available, graded sizes, a trim and a visible 3D mesh.
2. Open **Edit → Python Script → Python Script Editor**, load or paste `coreos_clo_first_run.py` and run it. CLO also documents dragging the script into the 3D window. [Python runner](https://developer.clo3d.com/python.html)
3. Find the newest `clo-evidence-*` folder under `%USERPROFILE%\coreos-clo-phase0`. The script prints the location of `report.json` in CLO’s log. If no report appears, capture the error from **Log Console**.
4. Review and share `report.json` from the scratch project. Keep the native project and exported files local for the first review.

The report records the build returned by CLO, the results of each probe, the source file checksum before export, and whether the source bytes and active project path still matched at the end. The script checks project inventory, outline endpoints, size names, fabric assignments and trim styles. It exports a metric ASTM DXF with grading, baselines and a bounding box per pattern, a garment-only GLB, and a 3D thumbnail. It copies the native ZPRJ from the saved file after checking for unsaved changes. The initial file checks cover presence and applicable container signatures. Compare grade rules, geometry, content and fidelity separately in CLO.

Build the single-file script from the repository root if needed.

```sh
python3 diagnostics/clo-connect/build_desktop_script.py coreos_clo_first_run.py
```

## Build a reproducible fixture

1. Record OS, CPU, CLO edition, exact build, license features and SDK reference revision. Use a scratch copy of a synthetic project. Give it a stable test identifier and record the checksum of the initial native file.
2. Seed a garment with at least a body and sleeve, a curved cut edge, distinct seam and cut contours, internal lines, grainline, notches, mirror behavior, a measurement and three graded sizes. Include two fabrics with distinguishable simulation properties and colorways, at least two trims, a known block relation and one reusable component. Make one local fabric change and one renamed piece. Keep a separate fixture where a capability is deliberately missing.
3. If nesting is licensed, add a small layout with known width, ply/size counts, directional fabric and measurable consumption and efficiency. Save the expected values in a golden checklist separately from the artifacts under test.
4. Verify each probe against the golden checklist. Repeat after reopen and Save As. Compare SDK export versus manual export and report changes to current file path, modified flag, units, grades, trim associations and file hashes. Run each target OS/version independently.

## Extend the diagnostic for fixture verification

Use the lower-level collector to add probes for later fixtures. The example below records a baseline for a separate fixture. The example expectations file targets that fixture and uses a richer evidence schema than the first-run script.

```python
from pathlib import Path
from runpy import run_path

diagnostic = run_path(str(Path("path/to/clo_diagnostic.py").resolve()))
run = diagnostic["run_diagnostic"]
report_dir = run(
    Path.home() / "coreos-clo-phase0",
    runtime="clo_desktop",
    host_build="record the exact desktop build here",
    fixture="synthetic-fit-block-v1",
    module_names=(),  # confirmed names already loaded by this runtime
)
print(report_dir / "report.json")
```

This baseline run writes the environment and capability checklist. It reports `not_run` for capabilities with no configured callback. Module inventory records public callable names only. It does not import native libraries, discover signatures, invoke methods, or establish feature support.

### Bind the actual SDK probes

Use `readers={"patterns": (official_reference, read_fixture_patterns)}` and `exporters={"dxf": (official_reference, export_fixture_dxf)}` in `run(...)`. The two callable names above stand for functions **you define** using the exact documented API in the installed build. They are not CLO methods.

- A reader takes no arguments and returns JSON-serializable evidence. Include counts and IDs, units, exact values that can be compared with the fixture, and a list of unsupported fields. A boolean success flag alone cannot establish fidelity.
- For GUI, event and library probes, bind a small fixture exercise in the official host context or record observations from an official sample. Include action outcomes such as open, close, import, reload and any license gating. Avoid starting searches, authentication or optional exports automatically from host events.
- An exporter receives an empty `Path` which it should use exclusively as its output directory. Use the SDK's verified copy/export path, not Save on the source garment. If a call changes the active project, record the changed state and reopen the scratch source before continuing.
- Each callback registration takes an official manual URL and section or a reference to the installed SDK documentation. Capture exceptions as failed probes. Inspect the report and compare contents with the known fixture even if every callback returns.
- Run the two desktop API families separately if needed. The Python evidence collector can package artifacts generated by the official C++ SDK samples without running those binaries itself.

## Package manual exports without CLO

Pass a JSON file that maps artifact roles to lists of paths. The supported keys and expected primary suffixes are `project` (.zprj), `garment` (.zpac), `dxf`, `glb`, `digital_fabric` (.zfab or .jfab), and `thumbnail` (.png). Add associated files to the corresponding list, keeping exported sidecars together. All paths are local and relative paths resolve from the working directory.

```json
{
  "project": ["fixture/approved-block-fixture.zprj"],
  "dxf": ["fixture/graded-fixture.dxf"],
  "glb": ["fixture/fixture.glb"]
}
```

```bash
python3 clo_diagnostic.py --output ./clo-evidence --fixture synthetic-fit-block-v1 \
  --host-build 'replace with installed CLO build' --files exports.json
```

Every run creates a fresh directory. `report.json` distinguishes unrun, missing evidence, captured and failed probes. Structured output goes in `extracted/`; source copies and generated renditions are collected under `exports/`. It records per-file SHA-256 and byte size plus basic DXF, GLB and PNG header checks. Native CLO formats are opaque and receive a byte check. Container validity, a manual file, and a callable's report all require a separate fixture comparison before acceptance. Keep these packages local and use sample data for sharing.

## Compare a capture with the fixture

Use [fixture-expectations.example.json](fixture-expectations.example.json) as a template. The example values illustrate the shape of the file. Record the actual expected values independently, before capture. The fixture identifier and runtime must match the diagnostic report. Add `host_build` to the expectations to pin the comparison to a specific build.

```bash
python3 verify_fixture.py ./clo-evidence/clo-evidence-EXAMPLE ./my-fixture-expectations.json
```

- A `value` check follows the JSON object keys and array indices in `path`. Use an empty path for the whole payload. An `abs_tolerance` is optional for numbers. Check the unit explicitly in a separate assertion. Array order is compared.
- An `artifact` check requires a file suffix and the declared provenance (`scripted` or `manual_file_copy`). Matching captured files are rehashed to catch changes. Add a known `sha256` when the fixture calls for exact bytes, such as an original project file being copied.
- New structured captures include byte size and checksum, which the verifier rechecks before comparing values. Earlier captures without these fields can still be compared.
- Exit status `0` means all specified checks passed. Status `1` means at least one failed or lacked the required evidence. Status `2` means invalid input, such as a mismatched fixture or runtime. A passing report covers only the checks specified by that profile. Reopening a native project or inspecting its geometry still requires desktop verification.

## Inspect a proposed publish package

After capture, pair the package with a [publish intent](publish-intent.example.json) and a [local catalog snapshot](catalog-snapshot.example.json). The packaged examples use synthetic IDs. Set the workspace, product, project key, and base revision to the values for your fixture. Use `null` for the base revision on a first garment revision. Each fabric, trim, block or pattern association uses a stable project-local subject and the exact asset and revision UUIDs. If the mapping is uncertain, put an `unresolved_reason` on the association in place of the two UUIDs.

```bash
python3 inspect_publish.py ./clo-evidence/clo-evidence-EXAMPLE \
  ./publish-intent.example.json --catalog ./catalog-snapshot.example.json
```

The inspector rehashes captured files and separates native files, derived exports, previews, diagnostic evidence and companion files. The local check requires exactly one valid native project capture. It lists capabilities with missing or invalid evidence and blocks when an association is unresolved or when the supplied catalog cannot confirm its exact asset/revision pairing. A different workspace snapshot is rejected as invalid input.

Exit status `0` means the local checks passed, with any review findings still listed. Status `1` means there are blocking findings. Status `2` means the input is invalid. The supplied catalog is fixture evidence. A server must independently verify workspace access, entitlement, canonical revisions and the current product base revision. Use the fixture verifier above to test export fidelity and data completeness separately.

Run the standard-library tests from this directory with `python3 -B -m unittest -v`.
