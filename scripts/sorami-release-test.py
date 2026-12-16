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
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from unittest.mock import patch


def load(name):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(name + ".py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


host = load("sorami-release-host")
cli = load("sorami-release")
up = cli.migrations()
batch = [hashlib.sha256(bytes([i])).hexdigest() for i in range(25)]
old, new = ["sha256:" + char * 64 for char in "ab"]
images = [(old, new)] * 2


class ReleaseTests(unittest.TestCase):
    def test_inputs(self):
        self.assertEqual(cli.invitations(io.StringIO("\n".join(batch))), batch)
        for values in [batch[:24], batch + [batch[0]], [*batch[:24], batch[0]], ["code"] + batch[1:]]:
            with self.assertRaises(ValueError):
                cli.invitations(io.StringIO("\n".join(values)))
        self.assertEqual(len(up), 4)
        self.assertIn("CREATE TABLE IF NOT EXISTS trial_codes", up[0])
        self.assertIn("CREATE TABLE IF NOT EXISTS mochi_purchases", up[1])
        self.assertIn("seed_n5_starter()", up[2])
        self.assertIn("ADD COLUMN scene", up[3])
        self.assertNotIn("+goose", "".join(up))
        self.assertEqual(up[1].count("CREATE OR REPLACE FUNCTION"), 1)
        self.assertIn("earned := NEW.total_correct;", up[1])
        self.assertIn("earned := NEW.correct_count;", up[1])
        self.assertTrue(up[1].endswith("$$;"))
        for malformed in ("SELECT 1", "-- +goose Up\nSELECT 1;", "-- +goose Up\n-- +goose Down\n"):
            with self.assertRaises(ValueError):
                cli.goose_up(malformed)

    def test_changed_sql_stops_before_ssh(self):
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
        ]
        for filename, _ in cli.MIGRATIONS:
            with self.subTest(filename=filename), tempfile.TemporaryDirectory() as tmp:
                for source, _ in cli.MIGRATIONS:
                    contents = (cli.MIGRATIONS_DIR / source).read_bytes()
                    (Path(tmp) / source).write_bytes(contents + (b"\n" if source == filename else b""))
                with (
                    patch.object(cli, "MIGRATIONS_DIR", Path(tmp)),
                    patch("sys.argv", args),
                    patch("subprocess.run") as ssh,
                    redirect_stderr(io.StringIO()) as message,
                    self.assertRaises(SystemExit),
                ):
                    cli.main()
                self.assertIn(filename, message.getvalue())
                ssh.assert_not_called()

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
        payload = json.loads(ssh.call_args.kwargs["input"])
        self.assertEqual(payload[1:], [up, batch])
        program = shlex.split(command[-1])[-1]
        compile(program, "<command>", "exec")
        with patch("sys.argv", args[:-1]), patch("subprocess.run") as ssh:
            cli.main()
        self.assertEqual(json.loads(ssh.call_args.kwargs["input"])[1:], [up, []])
        with patch("sys.argv", [*args[:3], "--inspect"]), patch("subprocess.run") as ssh:
            cli.main()
        self.assertEqual(ssh.call_args.kwargs["input"], "")
        self.assertTrue(shlex.split(ssh.call_args.args[0][-1])[-1].endswith("inspect()"))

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
            patch.object(host, "migrate") as migrate,
            patch.object(host, "issue") as issue,
            redirect_stdout(io.StringIO()),
        ):
            with self.assertRaisesRegex(RuntimeError, "Unexpected live"):
                host.deploy(Path(tmp), [(new, new)] * 2, up, batch)
            backup.assert_not_called()
            backup.side_effect = RuntimeError("backup failed")
            with self.assertRaisesRegex(RuntimeError, "backup failed"):
                host.deploy(Path(tmp), images, up, batch)
            migrate.assert_not_called()
            backup.side_effect = None
            migrate.side_effect = RuntimeError("migration failed")
            with self.assertRaisesRegex(RuntimeError, "migration failed"):
                host.deploy(Path(tmp), images, up, batch)
            self.assertEqual(patches, [])
            issue.assert_not_called()
            migrate.side_effect = None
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
            patches.clear()
            host.deploy(Path(tmp), [(old, old)] * 2, up, [])
            self.assertEqual(patches, [])
            issue.assert_called_once_with(batch)


class PostgresTests(unittest.TestCase):
    def setUp(self):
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
        self.db = db
        database = patch.object(host, "DB", db)
        database.start()
        self.addCleanup(database.stop)
        rewards = cli.goose_up((cli.MIGRATIONS_DIR / "00040_mochi_rewards.sql").read_text())
        host.sql(
            """
            CREATE ROLE sorami_user;
            CREATE EXTENSION ltree;
            GRANT CREATE ON SCHEMA public TO sorami_user;
            SET ROLE sorami_user;
            CREATE TABLE users (id bigint PRIMARY KEY);
            INSERT INTO users VALUES (11);
            CREATE TYPE unit_item_enum AS ENUM ('word','kanji','grammar','sentence');
            CREATE TABLE courses (
                id serial PRIMARY KEY, name text NOT NULL, description text, level text, total_words int, version int
            );
            CREATE TABLE units (
                id serial PRIMARY KEY, course_id int REFERENCES courses(id), path ltree NOT NULL,
                title text NOT NULL, description text, total_words int
            );
            CREATE TABLE unit_items (
                unit_id int REFERENCES units(id), item_type unit_item_enum, item_id int, position int,
                PRIMARY KEY (unit_id,item_type,item_id)
            );
            CREATE TABLE words (id serial PRIMARY KEY, jlpt int, kanji text, kana text, english text);
            INSERT INTO words(jlpt,kanji,kana,english) VALUES
                (5,'雨','あめ','rain'), (5,'池','いけ','pond'), (5,'花','はな','flower'), (5,'猫','ねこ','cat');
            CREATE TABLE goose_db_version (
                id integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY,
                version_id bigint NOT NULL, is_applied boolean NOT NULL, tstamp timestamp NOT NULL DEFAULT now()
            );
            INSERT INTO goose_db_version(version_id,is_applied) VALUES(39,true),(40,true);
            CREATE TABLE enhanced_study_sessions (
                id bigint PRIMARY KEY, user_id bigint, session_type text, notes jsonb,
                ended_at timestamptz, total_correct integer, total_incorrect integer
            );
            CREATE TABLE learning_activities (
                id bigint PRIMARY KEY, user_id bigint, activity_type text, content_type text, completed_at timestamptz,
                item_count integer, correct_count integer, config jsonb
            );
            INSERT INTO enhanced_study_sessions VALUES (
                1,11,'vocabulary_review','{"seed":1,"flashcard_config":{"flashcard_type":"word"},"card_count":10}',now(),10,0
            );
            """
            + rewards
            + """
            INSERT INTO mochi_outfits VALUES (11, 'captain', 'bow');
            """
        )

    def assert_starter(self):
        self.assertEqual(host.sql(host.VERSION), "44")
        self.assertEqual(
            host.sql(
                "SELECT version_id FROM goose_db_version WHERE version_id>40 AND is_applied ORDER BY version_id"
            ),
            "41\n42\n43\n44",
        )
        self.assertEqual(
            host.sql("""
                SELECT count(DISTINCT c.id), count(DISTINCT u.id), count(DISTINCT ui.item_id)
                FROM courses c JOIN units u ON c.id=u.course_id JOIN unit_items ui ON ui.unit_id=u.id
                WHERE c.level='5' AND c.name='Sorami Starter' AND ui.item_type='word'
            """),
            "1|1|4",
        )

    def assert_shop(self):
        self.assert_starter()
        self.assertEqual(
            host.sql("SELECT headwear,neckwear,friend,scene FROM mochi_outfits WHERE user_id=11"),
            "captain|bow|none|none",
        )
        self.assertEqual(host.sql("SELECT SUM(points) FROM mochi_rewards WHERE user_id=11"), "20")
        host.sql("""
            SET ROLE sorami_user;
            INSERT INTO learning_activities VALUES (
                1,11,'word_builder','kanji',NULL,2,1,'{"playable_words":["日本","空港"],"formed_words":["日本"]}'
            );
            UPDATE learning_activities SET completed_at=now() WHERE id=1;
            INSERT INTO enhanced_study_sessions VALUES (2,11,'jlpt_practice',
                '{"question_count":2,"grammar_config":{},"result":{"session_id":2,"total":2,"correct_count":1,
                  "wrong_count":1,"results":[{"item_id":1,"is_correct":true},{"item_id":2,"is_correct":false}]}}',
                NULL,1,1);
            UPDATE enhanced_study_sessions SET ended_at=now() WHERE id=2;
            INSERT INTO mochi_purchases(user_id,item_id,points) VALUES(11,'sprout',12);
            UPDATE mochi_outfits SET headwear='sprout' WHERE user_id=11;
            """)
        host.migrate(up)
        self.assertEqual(host.sql("SELECT SUM(points) FROM mochi_rewards WHERE user_id=11"), "22")
        self.assertEqual(host.sql("SELECT points FROM mochi_purchases WHERE user_id=11"), "12")
        self.assertEqual(host.sql("SELECT headwear FROM mochi_outfits WHERE user_id=11"), "sprout")

    def test_backup_and_upgrade_from_40(self):
        with tempfile.TemporaryDirectory() as directory, redirect_stdout(io.StringIO()) as receipt:
            dest = Path(directory)
            host.backup(dest)
            dump = dest / "sorami.dump"
            self.assertEqual(
                (dest / "database.sha256").read_text().split()[0],
                hashlib.sha256(dump.read_bytes()).hexdigest(),
            )
            subprocess.run([*self.db, "createdb", "recovery"], check=True)
            with dump.open("rb") as data:
                subprocess.run(
                    [*self.db, "pg_restore", "--exit-on-error", "-d", "recovery"], stdin=data, check=True
                )
            self.assertEqual(
                subprocess.check_output(
                    [*self.db, "psql", "-XAt", "-d", "recovery", "-c", host.VERSION]
                ),
                b"40\n",
            )
            host.migrate(up)
            host.migrate(up)
            self.assertIn("Verified schema 44", receipt.getvalue())
            self.assert_shop()
            with self.assertRaises(subprocess.CalledProcessError):
                host.issue(batch[:24])
            self.assertEqual(host.sql("SELECT count(*) FROM trial_codes;"), "0")
            host.issue(batch)
            self.assertIn("25 unused", receipt.getvalue())
            self.assertNotIn(batch[0], receipt.getvalue())

    def test_upgrade_from_41_preserves_redemptions(self):
        with redirect_stdout(io.StringIO()) as receipt:
            host.sql(
                "SET ROLE sorami_user; "
                + up[0]
                + "INSERT INTO goose_db_version(version_id,is_applied) VALUES(41,true);"
            )
            host.issue(batch)
            host.sql(
                "UPDATE trial_codes SET user_id=11,redeemed_at=now() WHERE code_hash=decode('"
                + batch[0]
                + "','hex');"
            )
            before = host.sql("SELECT expires_at FROM trial_codes WHERE user_id=11")
            host.migrate(up)
            self.assert_shop()
            host.issue(batch)
            self.assertIn("24 unused", receipt.getvalue())
            self.assertEqual(host.sql("SELECT count(*) FROM trial_codes;"), "25")
            self.assertEqual(host.sql("SELECT expires_at FROM trial_codes WHERE user_id=11"), before)
            self.assertNotIn(batch[0], receipt.getvalue())

    def test_upgrade_from_42_preserves_purchases(self):
        host.sql(
            "SET ROLE sorami_user; "
            + up[0]
            + up[1]
            + """
            INSERT INTO goose_db_version(version_id,is_applied) VALUES(41,true),(42,true);
            INSERT INTO mochi_purchases(user_id,item_id,points) VALUES(11,'sprout',12);
            UPDATE mochi_outfits SET headwear='sprout' WHERE user_id=11;
            """
        )
        with redirect_stdout(io.StringIO()):
            host.migrate(up)
            host.migrate(up)
        self.assert_starter()
        self.assertEqual(host.sql("SELECT points FROM mochi_purchases WHERE user_id=11"), "12")
        self.assertEqual(host.sql("SELECT headwear FROM mochi_outfits WHERE user_id=11"), "sprout")

    def test_upgrade_from_43_keeps_existing_and_new_outfit(self):
        host.sql(
            "SET ROLE sorami_user; "
            + "".join(up[:3])
            + """
            INSERT INTO goose_db_version(version_id,is_applied) VALUES(41,true),(42,true),(43,true);
            INSERT INTO mochi_purchases(user_id,item_id,points) VALUES(11,'chick',30);
            UPDATE mochi_outfits SET friend='chick' WHERE user_id=11;
            """
        )
        with redirect_stdout(io.StringIO()):
            host.migrate(up)
            self.assertEqual(host.sql("SELECT friend,scene FROM mochi_outfits WHERE user_id=11"), "chick|none")
            host.sql("UPDATE mochi_outfits SET scene='fuji' WHERE user_id=11;")
            host.migrate(up)
        self.assert_starter()
        self.assertEqual(host.sql("SELECT friend,scene FROM mochi_outfits WHERE user_id=11"), "chick|fuji")
        self.assertEqual(host.sql("SELECT points FROM mochi_purchases WHERE user_id=11"), "30")
        with self.assertRaises(subprocess.CalledProcessError):
            host.sql("UPDATE mochi_outfits SET scene='chick' WHERE user_id=11;")
        host.sql("ALTER TABLE mochi_outfits DROP CONSTRAINT mochi_outfits_scene_check;")
        with self.assertRaises(subprocess.CalledProcessError):
            host.migrate(up)

    def test_refuse_drift_and_rollback_all_steps(self):
        def rejected(version):
            with self.assertRaises(subprocess.CalledProcessError):
                host.migrate(up)
            self.assertEqual(host.sql(host.VERSION), str(version))

        host.sql("DELETE FROM goose_db_version WHERE version_id=40;")
        rejected(39)
        host.sql(
            "INSERT INTO goose_db_version(version_id,is_applied) VALUES(40,true); CREATE TABLE trial_codes(id int);"
        )
        rejected(40)
        host.sql("DROP TABLE trial_codes; CREATE TABLE mochi_purchases(id int);")
        rejected(40)
        self.assertEqual(host.sql("SELECT to_regclass('trial_codes') IS NULL"), "t")
        host.sql(
            "DROP TABLE mochi_purchases; ALTER TABLE learning_activities DISABLE TRIGGER mochi_word_builder_completed;"
        )
        rejected(40)
        self.assertEqual(
            host.sql(
                "SELECT to_regclass('trial_codes') IS NULL AND to_regclass('mochi_purchases') IS NULL"
            ),
            "t",
        )
        host.sql("ALTER TABLE learning_activities ENABLE TRIGGER mochi_word_builder_completed;")
        host.sql("UPDATE words SET jlpt=4;")
        rejected(40)
        self.assertEqual(
            host.sql(
                "SELECT to_regclass('trial_codes') IS NULL AND to_regclass('mochi_purchases') IS NULL AND to_regprocedure('seed_n5_starter()') IS NULL"
            ),
            "t",
        )
        host.sql("UPDATE words SET jlpt=5;")
        with redirect_stdout(io.StringIO()):
            host.migrate(up)
        host.sql("INSERT INTO goose_db_version(version_id,is_applied) VALUES(45,true);")
        rejected(45)
        host.sql("DELETE FROM goose_db_version WHERE version_id=45;")
        host.sql("UPDATE words SET jlpt=4;")
        rejected(44)
        host.sql("UPDATE words SET jlpt=5;")
        host.sql(
            "CREATE OR REPLACE FUNCTION record_mochi_reward() RETURNS TRIGGER LANGUAGE plpgsql AS $$ BEGIN RETURN NULL; END $$;"
        )
        rejected(44)
        host.sql(up[1])
        host.sql("ALTER TABLE mochi_purchases DROP CONSTRAINT mochi_purchases_pkey;")
        rejected(44)


if __name__ == "__main__":
    unittest.main()
