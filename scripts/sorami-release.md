# Deploy Sorami from Sora

Use the reviewed checkout on Sora after tests and both image builds pass. The operator needs Python 3 and an existing authorized OpenSSH route to the k3s node. Host key checks and batch mode are mandatory. The node needs Python 3, k3s, curl, sha256sum and enough space for a private PostgreSQL dump.

## Checklist

1. Set `DEPLOY_HOST` to the known SSH destination. Run the read-only inspection from the repository root.

   ```sh
   python3 scripts/sorami-release.py --host "$DEPLOY_HOST" --inspect
   ```

2. Check that both deployments are ready and schema 40 or 41 is active. Compare each running image to the previous approved release. Set `CURRENT_API` and `CURRENT_FRONTEND` to the digests after the `@` sign. Set `API` and `FRONTEND` to the approved GHCR digests for the tested release. All four values must include `sha256:`.
3. Launch one release. The optional invitation step reads exactly 25 distinct lowercase SHA-256 hashes from private standard input. Keep the original CSV solely on the Mac. Leave out the final option and redirection to skip invitations.

   ```sh
   python3 scripts/sorami-release.py --host "$DEPLOY_HOST" \
     --current-api "$CURRENT_API" --current-frontend "$CURRENT_FRONTEND" \
     --api "$API" --frontend "$FRONTEND" \
     --hashes-stdin < "$PRIVATE_HASH_FILE"
   ```

4. Expect a verified backup, schema 41 and healthy services. For a fresh batch confirm 25 unused invitations. Repeat the inspection, then check [pricing](https://sorami.aljufairi.org/pricing#trial) on phone and desktop. Verify signed-out requests to the trial endpoint return 401 without using an invitation.

## Recovery

The printed private recovery directory on the node contains previous image digests and revisions, a database dump and its checksum. The script checks the running images and records both deployments before the database change. Applying migration 41 and updating the Goose ledger share a transaction. The API rolls out first. If either rollout fails, the script attempts to restore its image changes in reverse order. An outside deployment change blocks rollback of that deployment. The additive database migration stays in place.

After a lost connection or failure, inspect both deployments before retrying. An invitation import failure leaves healthy images running. For a retry after a successful rollout, pass the verified new digests as both current and target. Importing the same hashes preserves any redemptions.

Run `python3 -B scripts/sorami-release-test.py -v` for offline tests. They use a local Docker image of `postgres:17-alpine` with networking disabled, plus simulated Kubernetes and SSH calls.
