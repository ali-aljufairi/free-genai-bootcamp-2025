#!/usr/bin/env python3
"""Packages the Sorami Jellyfin plugin and keeps the plugin repository manifest.

package: zips the built assembly with meta.json, the layout Jellyfin installs.
manifest: adds one version to manifest.json, the file a Jellyfin server reads
when someone adds this plugin repository.
"""

import argparse
import hashlib
import json
import re
import sys
import zipfile
from datetime import datetime, timezone
from pathlib import Path

GUID = "9dfa955e-d87c-4b00-b298-d047f184443d"
NAME = "Sorami"
OWNER = "ali-aljufairi"
TARGET_ABI = "12.0.0.0"
DESCRIPTION = "Cuts short clips from Japanese subtitles or optional speech transcription for Sorami's listening quizzes."
OVERVIEW = "Japanese listening practice from your own library"
CATEGORY = "General"
VERSION = re.compile(r"^\d+\.\d+\.\d+$")
DLL = "Jellyfin.Plugin.Sorami.dll"


def full_version(version: str) -> str:
    if not VERSION.match(version):
        raise SystemExit(f"version must look like 1.2.3, got {version!r}")
    return version + ".0"


def package(args: argparse.Namespace) -> None:
    version = full_version(args.version)
    built = Path(args.dll)
    if built.name != DLL or not built.is_file():
        raise SystemExit(f"expected a built {DLL}, got {built}")
    meta = {
        "category": CATEGORY,
        "changelog": args.changelog,
        "description": DESCRIPTION,
        "guid": GUID,
        "name": NAME,
        "overview": OVERVIEW,
        "owner": OWNER,
        "targetAbi": TARGET_ABI,
        "timestamp": args.timestamp,
        "version": version,
        "status": "Active",
        "autoUpdate": True,
        "assemblies": [DLL],
    }
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    fixed = (1980, 1, 1, 0, 0, 0)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as archive:
        entry = zipfile.ZipInfo(DLL, fixed)
        entry.compress_type = zipfile.ZIP_DEFLATED
        archive.writestr(entry, built.read_bytes())
        entry = zipfile.ZipInfo("meta.json", fixed)
        entry.compress_type = zipfile.ZIP_DEFLATED
        archive.writestr(entry, json.dumps(meta, indent=2) + "\n")
    print(hashlib.md5(out.read_bytes()).hexdigest())


def manifest(args: argparse.Namespace) -> None:
    version = full_version(args.version)
    if not re.match(r"^https://github\.com/[^/]+/[^/]+/releases/download/[^/]+/[^/]+\.zip$", args.url):
        raise SystemExit("url must be a GitHub release download of a zip")
    if not re.match(r"^[a-f0-9]{32}$", args.checksum):
        raise SystemExit("checksum must be an md5 hex digest")
    existing = Path(args.existing)
    plugins = json.loads(existing.read_text()) if existing.is_file() else []
    plugin = next((p for p in plugins if p.get("guid") == GUID), None)
    if plugin is None:
        plugin = {"guid": GUID, "versions": []}
        plugins.append(plugin)
    plugin.update(
        {
            "name": NAME,
            "description": DESCRIPTION,
            "overview": OVERVIEW,
            "owner": OWNER,
            "category": CATEGORY,
        }
    )
    versions = [v for v in plugin.get("versions", []) if v.get("version") != version]
    versions.append(
        {
            "version": version,
            "changelog": args.changelog,
            "targetAbi": TARGET_ABI,
            "sourceUrl": args.url,
            "checksum": args.checksum,
            "timestamp": args.timestamp,
        }
    )
    versions.sort(key=lambda v: tuple(int(part) for part in v["version"].split(".")), reverse=True)
    plugin["versions"] = versions
    Path(args.out).write_text(json.dumps(plugins, indent=2) + "\n")


def main() -> None:
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    one = commands.add_parser("package")
    one.add_argument("--version", required=True)
    one.add_argument("--dll", required=True)
    one.add_argument("--out", required=True)
    one.add_argument("--changelog", default="")
    one.add_argument("--timestamp", default=now)
    one.set_defaults(run=package)
    two = commands.add_parser("manifest")
    two.add_argument("--version", required=True)
    two.add_argument("--url", required=True)
    two.add_argument("--checksum", required=True)
    two.add_argument("--existing", required=True)
    two.add_argument("--out", required=True)
    two.add_argument("--changelog", default="")
    two.add_argument("--timestamp", default=now)
    two.set_defaults(run=manifest)
    args = parser.parse_args()
    args.run(args)


if __name__ == "__main__":
    sys.exit(main())
