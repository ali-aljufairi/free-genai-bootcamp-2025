import fcntl
import ipaddress
import json
import os
import subprocess
import tempfile
from pathlib import Path

API = "lang-portal-api"
FRONTEND = "lang-portal-frontend"
NAMES = (API, FRONTEND)
KUBE = ["k3s", "kubectl", "-n", "sorami"]
DB = [*KUBE, "exec", "-i", "sorami-postgres-1", "-c", "postgres", "--"]
VERSION = "SELECT max(version_id) FROM public.goose_db_version WHERE is_applied"
BEGIN = """BEGIN;
SET LOCAL ROLE sorami_user;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
SET LOCAL search_path = public, pg_catalog;
"""


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def run(*args, timeout=60, **kwargs):
    options = {"stdout": subprocess.PIPE, "stderr": subprocess.PIPE, **kwargs}
    return subprocess.run(args, timeout=timeout, check=True, **options).stdout


def sql(statement):
    return (
        run(
            *DB,
            "psql",
            "-XqAtw",
            "-v",
            "ON_ERROR_STOP=1",
            "-d",
            "sorami",
            input=statement.encode(),
            timeout=90,
        )
        .decode()
        .strip()
    )


def state(name):
    deployment = json.loads(run(*KUBE, "get", "deployment", name, "-o", "json"))
    meta, spec, status = (deployment[key] for key in ("metadata", "spec", "status"))
    index, container = next(
        (i, c) for i, c in enumerate(spec["template"]["spec"]["containers"]) if c["name"] == name
    )
    ready = (
        not spec.get("paused")
        and spec["replicas"] > 0
        and status.get("observedGeneration") == meta["generation"]
        and all(
            status.get(key) == spec["replicas"]
            for key in (
                "replicas",
                "readyReplicas",
                "availableReplicas",
                "updatedReplicas",
            )
        )
    )
    return {
        "name": name,
        "uid": meta["uid"],
        "generation": meta["generation"],
        "revision": meta["annotations"]["deployment.kubernetes.io/revision"],
        "index": index,
        "image": container["image"],
        "ready": ready,
    }


def inspect():
    prior = [state(name) for name in NAMES]
    print(json.dumps({"deployments": prior, "schema": sql(VERSION + ";")}))
    return prior


def health(name):
    address = run(*KUBE, "get", "svc", name, "-o", "jsonpath={.spec.clusterIP}").decode()
    ip = ipaddress.IPv4Address(address)
    require(ip.is_private and not ip.is_loopback, "Unexpected service address")
    body = json.loads(
        run(
            "curl",
            "-fsS",
            "--noproxy",
            "*",
            "--max-time",
            "8",
            "--retry",
            "4",
            "--retry-connrefused",
            "--retry-delay",
            "2",
            f"http://{ip}/health",
        )
    )
    if name == API:
        require(
            body.get("postgres") == "connected" and body.get("status") == "healthy",
            "API unhealthy",
        )
    else:
        require(body.get("status") == "ok", "Frontend unhealthy")


def backup(directory):
    dump = directory / "sorami.dump"
    with dump.open("xb") as output:
        run(
            *DB,
            "pg_dump",
            "--no-password",
            "-Fc",
            "-d",
            "sorami",
            stdout=output,
            timeout=900,
        )
        os.fsync(output.fileno())
    require(dump.stat().st_size, "Empty backup")
    with dump.open("rb") as source:
        run(*DB, "pg_restore", "--file=/dev/null", stdin=source, timeout=900)
    (directory / "database.sha256").write_bytes(run("sha256sum", dump.name, cwd=directory, timeout=300))
    print("Verified PostgreSQL backup")


def migrate(up):
    trials, shop, starter, scenes = up
    _, reward_body, _ = shop.split("$$")
    sql(
        BEGIN
        + f"""
LOCK TABLE public.goose_db_version IN EXCLUSIVE MODE;
DO $migrate$
DECLARE current_version bigint := ({VERSION});
BEGIN
    IF current_version = 40 AND to_regclass('public.trial_codes') IS NULL THEN
        {trials}
        INSERT INTO public.goose_db_version (version_id, is_applied) VALUES (41, true);
        current_version := 41;
    ELSIF current_version IS NULL OR current_version NOT IN (41, 42, 43, 44) THEN
        RAISE EXCEPTION 'Expected schema 40 with no trial table, 41, 42, 43 or 44';
    END IF;
    IF NOT has_table_privilege('public.trial_codes', 'SELECT')
       OR NOT has_table_privilege('public.trial_codes', 'UPDATE')
       OR NOT has_table_privilege('public.trial_codes', 'INSERT')
       OR NOT EXISTS (SELECT FROM information_schema.columns
                      WHERE table_schema='public' AND table_name='trial_codes'
                      AND column_name='expires_at' AND is_generated='ALWAYS'
                      AND generation_expression LIKE '%2 mons%')
       OR NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='public.trial_codes'::regclass
                      AND pg_get_constraintdef(oid)='UNIQUE (user_id)')
       OR NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='public.trial_codes'::regclass
                      AND pg_get_constraintdef(oid)='PRIMARY KEY (code_hash)') THEN
        RAISE EXCEPTION 'Trial table does not match schema 41';
    END IF;
    PERFORM code_hash, issued_at, redeem_by, user_id, redeemed_at, expires_at FROM public.trial_codes LIMIT 0;
    IF current_version = 41 THEN
        IF to_regclass('public.mochi_purchases') IS NOT NULL OR EXISTS (
            SELECT FROM information_schema.columns WHERE table_schema='public'
            AND table_name='mochi_outfits' AND column_name='friend'
        ) THEN
            RAISE EXCEPTION 'Unexpected shop objects before schema 42';
        END IF;
        {shop}
        INSERT INTO public.goose_db_version (version_id, is_applied) VALUES (42, true);
    END IF;
    IF NOT has_table_privilege('public.mochi_purchases', 'SELECT')
       OR NOT has_table_privilege('public.mochi_purchases', 'INSERT')
       OR NOT has_table_privilege('public.mochi_outfits', 'INSERT')
       OR NOT has_table_privilege('public.mochi_outfits', 'UPDATE')
       OR NOT has_table_privilege('public.mochi_rewards', 'INSERT')
       OR NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='public.mochi_purchases'::regclass
                      AND pg_get_constraintdef(oid)='PRIMARY KEY (user_id, item_id)')
       OR NOT EXISTS (SELECT FROM information_schema.columns WHERE table_schema='public'
                      AND table_name='mochi_outfits' AND column_name='friend'
                      AND data_type='text' AND is_nullable='NO')
       OR NOT EXISTS (SELECT FROM pg_proc WHERE oid='public.record_mochi_reward()'::regprocedure
                      AND prosrc = $reward${reward_body}$reward$)
       OR (SELECT count(*) FROM pg_trigger WHERE tgfoid='public.record_mochi_reward()'::regprocedure
           AND tgenabled IN ('O', 'A') AND (
               (tgrelid='public.enhanced_study_sessions'::regclass AND tgname='mochi_study_completed')
               OR (tgrelid='public.learning_activities'::regclass AND tgname='mochi_word_builder_completed')
           )) <> 2 THEN
        RAISE EXCEPTION 'Mochi shop does not match schema 42';
    END IF;
    PERFORM user_id, item_id, points, purchased_at FROM public.mochi_purchases LIMIT 0;
    PERFORM user_id, headwear, neckwear, friend FROM public.mochi_outfits LIMIT 0;
    PERFORM user_id, points FROM public.mochi_rewards LIMIT 0;
    PERFORM user_id, source, session_id FROM public.mochi_completed_results LIMIT 0;
    IF current_version < 43 THEN
        EXECUTE $starter${starter}$starter$;
        INSERT INTO public.goose_db_version (version_id, is_applied) VALUES (43, true);
    END IF;
    IF to_regprocedure('public.seed_n5_starter()') IS NULL OR NOT EXISTS (
        SELECT FROM public.courses c
        JOIN public.units u ON u.course_id=c.id
        JOIN public.unit_items ui ON ui.unit_id=u.id AND ui.item_type='word'
        JOIN public.words w ON w.id=ui.item_id AND w.jlpt=5
        WHERE c.name='Sorami Starter' AND c.level='5'
        GROUP BY u.id HAVING count(DISTINCT w.id) >= 4
    ) THEN
        RAISE EXCEPTION 'Missing playable N5 starter unit';
    END IF;
    IF current_version < 44 THEN
        {scenes}
        INSERT INTO public.goose_db_version (version_id, is_applied) VALUES (44, true);
    END IF;
    IF NOT EXISTS (SELECT FROM information_schema.columns WHERE table_schema='public'
                   AND table_name='mochi_outfits' AND column_name='scene' AND data_type='text'
                   AND is_nullable='NO' AND column_default = '''none''::text')
       OR NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='public.mochi_outfits'::regclass
                      AND conname='mochi_outfits_scene_check' AND contype='c' AND convalidated) THEN
        RAISE EXCEPTION 'Mochi scenes do not match schema 44';
    END IF;
END $migrate$;
COMMIT;
"""
    )
    print("Verified schema 44")


def issue(hashes):
    result = sql(
        BEGIN
        + """
CREATE TEMP TABLE invites (digest bytea PRIMARY KEY CHECK(octet_length(digest)=32)) ON COMMIT DROP;
COPY invites FROM STDIN;
"""
        + "".join("\\\\x" + value + "\n" for value in hashes)
        + r"""\.
INSERT INTO public.trial_codes(code_hash) SELECT digest FROM invites ON CONFLICT (code_hash) DO NOTHING;
DO $check$
BEGIN
    IF (SELECT count(*) FROM public.trial_codes JOIN invites ON digest=code_hash) <> 25 THEN
        RAISE EXCEPTION 'Incomplete invitation batch';
    END IF;
END $check$;
SELECT count(*) FROM public.trial_codes JOIN invites ON digest=code_hash
WHERE user_id IS NULL AND redeem_by IS NULL;
COMMIT;
"""
    )
    print(f"Verified 25 invitations, {int(result)} unused")


def patch(current, target):
    name = current["name"]
    path = f"/spec/template/spec/containers/{current['index']}"
    tests = [
        ("/metadata/uid", current["uid"]),
        ("/metadata/generation", current["generation"]),
        (path + "/name", name),
        (path + "/image", current["image"]),
    ]
    changes = [{"op": "test", "path": key, "value": value} for key, value in tests]
    changes.append({"op": "replace", "path": path + "/image", "value": target})
    generation = run(
        *KUBE,
        "patch",
        "deployment",
        name,
        "--type=json",
        "-p",
        json.dumps(changes),
        "-o",
        "jsonpath={.metadata.generation}",
    )
    return {**current, "generation": int(generation), "image": target}


def matches(current, expected):
    return all(current[key] == expected[key] for key in ("uid", "generation", "image"))


def verify(expected):
    name = expected["name"]
    current = state(name)
    require(
        current["ready"] and matches(current, expected),
        f"{name} changed or unavailable",
    )
    health(name)


def rollout(expected):
    name = expected["name"]
    run(*KUBE, "rollout", "status", "deployment/" + name, "--timeout=900s", timeout=930)
    verify(expected)
    print(name, "healthy", expected["image"])


def release(images, up, hashes):
    os.umask(0o077)
    root = Path.home() / "sorami-backups"
    root.mkdir(exist_ok=True)
    with (root / ".release.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        deploy(root, images, up, hashes)


def deploy(root, images, up, hashes):
    prior = inspect()
    targets = []
    for current, (old, new) in zip(prior, images):
        prefix = "ghcr.io/ali-aljufairi/" + current["name"] + "@"
        require(current["image"] == prefix + old, "Unexpected live image")
        verify(current)
        targets.append(prefix + new)
    directory = Path(tempfile.mkdtemp(prefix="sorami-", dir=root))
    (directory / "images.json").write_text(json.dumps({"before": prior, "targets": targets}, indent=2))
    print("Recovery directory", directory)
    for target in targets:
        run("k3s", "crictl", "pull", target, timeout=600)
    backup(directory)
    migrate(up)
    expected = prior.copy()
    try:
        for i, (current, target) in enumerate(zip(prior, targets)):
            verify(current)
            if current["image"] != target:
                expected[i] = {**current, "generation": current["generation"] + 1, "image": target}
                expected[i] = patch(current, target)
                rollout(expected[i])
        for current in expected:
            verify(current)
    except BaseException:
        for attempted, previous in reversed(list(zip(expected, prior))):
            current = state(previous["name"])
            if matches(current, previous):
                continue
            require(
                matches(current, attempted),
                f"{current['name']} has an external change. Rollback stopped",
            )
            print("Restoring", current["name"])
            rollout(patch(current, previous["image"]))
        raise
    if hashes:
        issue(hashes)
    print("Sorami release complete")
