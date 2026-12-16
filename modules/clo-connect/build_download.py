"""Build the self-contained Windows installer ZIP for the browser deployment."""

import argparse
import os
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

import re

from build_panel import build, write_manifest
from clo_panel import SITE

MODULE = Path(__file__).resolve().parent
REPO = MODULE.parents[1]
MIGRATION = "20261215_clo_connect_publish.sql"
TEST_MIGRATION = "20261215b_clo_connect_test_uploads.sql"
VENIA_WORKSPACE = """insert into public.venia_entitlements (tenant_id, module, status)
values ('main', 'clo-connect', 'on')
on conflict (tenant_id, module) do nothing;
commit;
"""
CHECK_PROJECT = """select case when to_regclass('public.venia_clo_revisions') is null
  then 'clo_absent'
  when to_regprocedure('public.venia_clo_device(text,text,bigint)') is not null
    and exists (select 1 from storage.buckets where id = 'venia-clo-connect' and not public)
    and exists (select 1 from public.venia_entitlements
      where tenant_id = 'main' and module = 'clo-connect' and status in ('on', 'trial')
        and (until is null or until >= current_date))
  then 'clo_active' else 'clo_review' end as clo_connection_state;
"""


def build_download(output, site, admin=False):
    migration = (REPO / "supabase/migrations" / MIGRATION).read_text(encoding="utf-8")
    if not migration.endswith("commit;\n"):
        raise ValueError("Expected the CLO migration to end with a transaction commit.")
    installer = (MODULE / "setup_windows.cmd").read_text(encoding="ascii")
    updater = (MODULE / "enable_test_uploads.cmd").read_text(encoding="ascii")
    output.parent.mkdir(parents=True, exist_ok=True)
    panel = output.with_name("coreos_clo_connect.py")
    build(panel, site)
    write_manifest(panel, plugin_build())
    # Designers only need the plugin, never the administrator SQL or CLI setup.
    plugin = output.with_name("clo-connect-plugin.zip")
    with ZipFile(plugin, "w", compression=ZIP_DEFLATED) as archive:
        archive.write(panel, panel.name)
        archive.write(MODULE / "install-plugin.txt", "Start here.txt")
    # Build 958: the administrator ZIP holds database setup scripts. It is built
    # only on request (--admin) and never published with the site.
    stale = output.with_name("clo-connect-windows.zip")
    if not admin:
        if stale.exists():
            stale.unlink()
        return
    with ZipFile(output, "w", compression=ZIP_DEFLATED) as archive:
        archive.writestr("Setup CLO Connect.cmd", installer.replace("\n", "\r\n"))
        archive.writestr("Enable CLO test uploads.cmd", updater.replace("\n", "\r\n"))
        archive.writestr("check-clo-connect.sql", CHECK_PROJECT)
        archive.writestr("install-clo-connect.sql", migration.removesuffix("commit;\n") + VENIA_WORKSPACE)
        archive.write(REPO / "supabase/migrations" / TEST_MIGRATION, "enable-test-uploads.sql")
        archive.write(panel, panel.name)
        function = "supabase/functions/clo-connect/index.ts"
        archive.write(REPO / function, function)


def plugin_build():
    """The coreOS build number, shown when CLO updates itself."""
    match = re.search(r"BUILD\s*=\s*'(\d+)'", (REPO / "venia-control-panel-v1.html").read_text(encoding="utf-8"))
    return match.group(1) if match else ""


def download_site(env):
    """The coreOS address the plug-in talks to.

    Build 1037: a deploy preview's plug-in points at that preview, so tests stay
    there. The live site's plug-in points at creator.veniacollection.com.
    Netlify gives the live deploy a DEPLOY_PRIME_URL of main--venia-creator,
    a different address whose browser sign-in is separate, so CLO opened a
    signed-out coreOS and asked to sign in again.
    """
    if env.get("CONTEXT") == "production":
        return SITE
    return env.get("DEPLOY_PRIME_URL") or SITE


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=MODULE / "downloads/clo-connect-windows.zip")
    parser.add_argument("--site", default=download_site(os.environ))
    parser.add_argument("--admin", action="store_true", help="Also build the administrator setup ZIP (not for publishing).")
    args = parser.parse_args()
    build_download(args.output, args.site, args.admin)
