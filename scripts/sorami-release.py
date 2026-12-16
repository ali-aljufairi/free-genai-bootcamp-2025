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
MIGRATIONS_DIR = HERE.parent / "lang-portal/internal/database/migrations"
MIGRATIONS = (
    ("00041_trial_codes.sql", "ec43f552175af7731687d6674e7de0659250cefa92233351e3c242a6b432c09b"),
    ("00042_mochi_shop.sql", "7d84742ac53a0bc5bc10bbb88e784d82d0ff50b3f58662aa28124d0b6b10efb1"),
    ("00043_n5_starter.sql", "12e3170dffa04aeec7512ee6ad348e72e18a5a01692720b4fd8e793b7b2cfb92"),
    ("00044_mochi_scenes.sql", "bd66e2a0456f1e7b8f995aa4ee322c00f2648064977d2ece748c53aea8fe443a"),
)


def goose_up(source):
    up, down = source.split("\n-- +goose Down\n")
    if not up.startswith("-- +goose Up\n") or not down.strip():
        raise ValueError("Expected Goose Up and Down sections")
    directives = {"-- +goose Up", "-- +goose StatementBegin", "-- +goose StatementEnd"}
    return "\n".join(line for line in up.splitlines() if line not in directives).strip()


def migrations():
    steps = []
    for filename, checksum in MIGRATIONS:
        source = (MIGRATIONS_DIR / filename).read_bytes()
        if hashlib.sha256(source).hexdigest() != checksum:
            raise ValueError(f"{filename} does not match the reviewed SQL")
        steps.append(goose_up(source.decode()))
    return steps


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
        raise ValueError(
            "Provide exactly 25 different SHA-256 hashes, one lowercase hex digest per line"
        )
    return lines


def main():
    cli = argparse.ArgumentParser(
        description="Release the Sorami API and website to the configured SSH host"
    )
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
        try:
            up = migrations()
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
