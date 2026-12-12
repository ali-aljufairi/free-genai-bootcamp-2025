#!/usr/bin/env python3
import argparse
import hashlib
import json
import re
import shlex
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
MIGRATION = HERE.parent / "lang-portal/internal/database/migrations/00041_trial_codes.sql"
CHECKSUM = "ec43f552175af7731687d6674e7de0659250cefa92233351e3c242a6b432c09b"


def digest(value):
    if not re.fullmatch("sha256:[0-9a-f]{64}", value):
        raise argparse.ArgumentTypeError("Expected sha256 followed by a lowercase digest")
    return value


def invitations(stream):
    lines = stream.read(2049).splitlines()
    if (
        len(lines) != 25
        or len(set(lines)) != 25
        or not all(re.fullmatch("[a-f0-9]{64}", line) for line in lines)
    ):
        raise ValueError("Provide exactly 25 different SHA-256 hashes, one lowercase hex digest per line")
    return lines


def main():
    cli = argparse.ArgumentParser(description="Release the Sorami API and website to the configured SSH host")
    cli.add_argument("--host", required=True, help="Known SSH destination with access to k3s")
    cli.add_argument(
        "--inspect",
        action="store_true",
        help="Only show current revisions, images and schema",
    )
    cli.add_argument(
        "--hashes-stdin",
        action="store_true",
        help="Import a private batch of 25 invitation hashes",
    )
    for role in ("api", "frontend"):
        cli.add_argument("--current-" + role, type=digest)
        cli.add_argument("--" + role, type=digest)
    args = cli.parse_args()
    if not re.fullmatch(r"[a-zA-Z0-9_][a-zA-Z0-9_.@-]*", args.host):
        cli.error("Invalid SSH destination")
    images = [(args.current_api, args.api), (args.current_frontend, args.frontend)]
    if args.inspect:
        if args.hashes_stdin or any(old or new for old, new in images):
            cli.error("Use --inspect with only --host")
        call = "inspect()"
        payload = None
    else:
        if not all(old and new for old, new in images):
            cli.error("Specify both current and both target image digests")
        migration = MIGRATION.read_bytes()
        if hashlib.sha256(migration).hexdigest() != CHECKSUM:
            cli.error("Migration 41 does not match the reviewed SQL")
        up = migration.decode().split("-- +goose Down")[0]
        try:
            hashes = invitations(sys.stdin) if args.hashes_stdin else []
        except ValueError as error:
            cli.error(str(error))
        call = "import sys; release(*json.load(sys.stdin))"
        payload = json.dumps([images, up, hashes])
    host_code = (HERE / "sorami-release-host.py").read_text()
    command = [
        "ssh",
        "-T",
        "-oBatchMode=yes",
        "-oStrictHostKeyChecking=yes",
        "-oConnectTimeout=15",
        "-oServerAliveInterval=30",
        "--",
        args.host,
        "python3 -u -c " + shlex.quote(host_code + "\n" + call),
    ]
    result = subprocess.run(command, check=False, input=payload or "", text=True)
    return result.returncode


if __name__ == "__main__":
    sys.exit(main())
