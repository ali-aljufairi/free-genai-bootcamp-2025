import hashlib
import importlib.util
import io
import json
import os
import secrets
import shlex
import subprocess
import tempfile
import time
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch


def load(name):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(name + ".py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


host = load("sorami-release-host")
cli = load("sorami-release")
up = cli.MIGRATION.read_text().split("-- +goose Down")[0]
batch = [hashlib.sha256(bytes([i])).hexdigest() for i in range(25)]
old, new = ["sha256:" + char * 64 for char in "ab"]
images = [(old, new)] * 2


class ReleaseTests(unittest.TestCase):
    def test_inputs(self):
        self.assertEqual(cli.invitations(io.StringIO("\n".join(batch))), batch)
        for values in [batch[:24], batch + [batch[0]], [*batch[:24], batch[0]], ["code"] + batch[1:]]:
            with self.assertRaises(ValueError):
                cli.invitations(io.StringIO("\n".join(values)))
        self.assertEqual(hashlib.sha256(cli.MIGRATION.read_bytes()).hexdigest(), cli.CHECKSUM)

    def test_ssh(self):
        args = [
            "release",
            "--host",
            "operator@example.invalid",
            "--api",
            new,
            "--frontend",
            new,
            "--current-api",
            old,
            "--current-frontend",
            old,
            "--hashes-stdin",
        ]
        with (
            patch("sys.argv", args),
            patch("sys.stdin", io.StringIO("\n".join(batch))),
            patch("subprocess.run") as ssh,
        ):
            cli.main()
        command = ssh.call_args.args[0]
        self.assertIn("-oStrictHostKeyChecking=yes", command)
        self.assertIn("-oBatchMode=yes", command)
        self.assertNotIn(batch[0], " ".join(command))
        self.assertEqual(json.loads(ssh.call_args.kwargs["input"])[2], batch)
        program = shlex.split(command[-1])[-1]
        compile(program, "<command>", "exec")

    def test_guard_and_rollback(self):
        local = {}
        for name in host.NAMES:
            image = "ghcr.io/ali-aljufairi/" + name + "@" + old
            local[name] = {
                "name": name,
                "uid": "test",
                "generation": 2,
                "index": 0,
                "image": image,
                "ready": True,
            }
        patches = []
        scenario = "stalled"

        def fake(*args, **kwargs):
            if "patch" in args:
                name = args[6]
                tests = json.loads(args[args.index("-p") + 1])
                current = local[name]
                self.assertEqual(tests[0]["value"], current["uid"])
                self.assertEqual(tests[1]["path"], "/metadata/generation")
                if tests[1]["value"] != current["generation"]:
                    raise RuntimeError("external change")
                self.assertEqual(tests[3]["value"], current["image"])
                self.assertEqual(tests[-1]["path"], "/spec/template/spec/containers/0/image")
                local[name] = {
                    **current,
                    "generation": current["generation"] + 1,
                    "image": tests[-1]["value"],
                }
                patches.append(name)
                if len(patches) == 2 and scenario == "lost response":
                    raise subprocess.TimeoutExpired("patch", 60)
                return str(local[name]["generation"]).encode()
            if "rollout" in args and len(patches) == 2 and scenario != "healthy":
                if scenario == "drift":
                    local[host.FRONTEND]["generation"] += 1
                raise RuntimeError("stalled")

        with (
            tempfile.TemporaryDirectory() as tmp,
            patch.object(host, "run", fake),
            patch.object(host, "inspect", side_effect=lambda: list(local.values())),
            patch.object(host, "state", side_effect=local.get),
            patch.object(host, "health"),
            patch.object(host, "backup") as backup,
            patch.object(host, "migrate"),
            patch.object(host, "issue") as issue,
            redirect_stdout(io.StringIO()),
        ):
            with self.assertRaisesRegex(RuntimeError, "Unexpected live"):
                host.deploy(Path(tmp), [(new, new)] * 2, up, batch)
            backup.assert_not_called()
            with self.assertRaisesRegex(RuntimeError, "stalled"):
                host.deploy(Path(tmp), images, up, batch)
            self.assertEqual(patches, [host.API, host.FRONTEND, host.FRONTEND, host.API])
            self.assertTrue(all(c["image"].endswith(old) for c in local.values()))
            issue.assert_not_called()
            patches.clear()
            scenario = "lost response"
            with self.assertRaises(subprocess.TimeoutExpired):
                host.deploy(Path(tmp), images, up, batch)
            self.assertEqual(patches, [host.API, host.FRONTEND, host.FRONTEND, host.API])
            self.assertTrue(all(c["image"].endswith(old) for c in local.values()))
            issue.assert_not_called()
            patches.clear()
            scenario = "drift"
            with self.assertRaisesRegex(RuntimeError, "external change"):
                host.deploy(Path(tmp), images, up, batch)
            self.assertEqual(patches, [host.API, host.FRONTEND])
            issue.assert_not_called()
            patches.clear()
            scenario = "healthy"
            host.deploy(Path(tmp), [(new, old)] * 2, up, batch)
            self.assertEqual(patches, [host.API, host.FRONTEND])
            issue.assert_called_once_with(batch)


class PostgresTests(unittest.TestCase):
    def test_release_sql(self):
        env = {**os.environ, "POSTGRES_PASSWORD": secrets.token_hex(24)}
        container = subprocess.check_output(
            [
                "docker",
                "run",
                "--pull=never",
                "--network=none",
                "--rm",
                "-d",
                "--tmpfs",
                "/var/lib/postgresql/data",
                "-e",
                "POSTGRES_PASSWORD",
                "postgres:17-alpine",
            ],
            env=env,
            text=True,
        ).strip()
        self.addCleanup(
            subprocess.run, ["docker", "rm", "-f", container], check=True, stdout=subprocess.DEVNULL
        )
        db = ["docker", "exec", "-i", "-e", "PGUSER=postgres", container]
        for _ in range(60):
            if subprocess.run([*db, "pg_isready", "-q", "-h", "127.0.0.1"], check=False).returncode == 0:
                break
            time.sleep(0.2)
        subprocess.run([*db, "createdb", "sorami"], check=True)
        with patch.object(host, "DB", db), redirect_stdout(io.StringIO()) as receipt:
            host.sql("""CREATE ROLE sorami_user;
                GRANT CREATE ON SCHEMA public TO sorami_user;
                SET ROLE sorami_user;
                CREATE TABLE users (id bigint PRIMARY KEY);
                CREATE TABLE goose_db_version (id integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY, version_id bigint NOT NULL, is_applied boolean NOT NULL,tstamp timestamp NOT NULL DEFAULT now());
                INSERT INTO goose_db_version(version_id,is_applied) VALUES(39,true);""")
            with self.assertRaises(subprocess.CalledProcessError):
                host.migrate(up)
            host.sql(
                "INSERT INTO goose_db_version(version_id,is_applied) VALUES(40,true); CREATE TABLE trial_codes(id int);"
            )
            with self.assertRaises(subprocess.CalledProcessError):
                host.migrate(up)
            host.sql("DROP TABLE trial_codes")
            with tempfile.TemporaryDirectory() as directory:
                dest = Path(directory)
                host.backup(dest)
                dump = dest / "sorami.dump"
                self.assertEqual(
                    (dest / "database.sha256").read_text().split()[0],
                    hashlib.sha256(dump.read_bytes()).hexdigest(),
                )
                subprocess.run([*db, "createdb", "recovery"], check=True)
                with dump.open("rb") as data:
                    subprocess.run(
                        [*db, "pg_restore", "--exit-on-error", "-d", "recovery"], stdin=data, check=True
                    )
                self.assertEqual(
                    subprocess.check_output([*db, "psql", "-XAt", "-d", "recovery", "-c", host.VERSION]),
                    b"40\n",
                )
            host.migrate(up)
            host.migrate(up)
            with self.assertRaises(subprocess.CalledProcessError):
                host.issue(batch[:24])
            self.assertEqual(host.sql("SELECT count(*) FROM trial_codes;"), "0")
            host.issue(batch)
            host.sql(
                "INSERT INTO users VALUES(11);UPDATE trial_codes SET user_id=11,redeemed_at=now() WHERE code_hash=decode('"
                + batch[0]
                + "','hex');"
            )
            host.issue(batch)
            self.assertIn("24 unused", receipt.getvalue())
            self.assertEqual(host.sql("SELECT count(*) FROM goose_db_version WHERE version_id=41;"), "1")
            self.assertEqual(host.sql("SELECT count(*) FROM trial_codes;"), "25")
            self.assertEqual(
                host.sql(
                    "SELECT count(*) FROM trial_codes WHERE code_hash=decode('" + batch[0] + "','hex');"
                ),
                "1",
            )
            self.assertNotIn(batch[0], receipt.getvalue())


if __name__ == "__main__":
    unittest.main()
