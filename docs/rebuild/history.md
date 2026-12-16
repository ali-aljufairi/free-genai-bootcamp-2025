# What Sorami’s history says about a rebuild

**Start with one complete study session.** A learner should be able to sign in, select words, answer, see feedback, return later and find the correct items due. Rebuild that experience against the existing learner data first. It exercises the parts that repeatedly needed repair and gives a replacement backend a concrete compatibility test.

## Evidence and limits

The history reachable from `origin/main` at `6f0b5f4` spans 7 February 2025 to 25 October 2026 by committer date. Of 714 commits, 671 are non-merges. These include the earliest experiments, later deletions and formatting changes. Path counts overlap and measure how often an area changed. Git cannot establish hours, production incident rates, cloud spend or feature demand.

| Path at the time of each change | Non-merge commits |
| --- | ---: |
| `lang-portal/frontend/` | 378 |
| `lang-portal/internal/` | 145 |
| `agent/` | 62 |
| `writing-practice/` | 58 |
| `.github/workflows/` | 51 |
| `k8s/` | 9 |

The product changed substantially. A sentence-construction experiment (`d7795e6`) grew into a study portal (`70f07bf`). The old `lang-portal/words.db` alone appears in 98 changes, including its deletion (`cd75d86`). The shopping assistant (`44f980b`) became a learning planner (`fd4f300`). The vocabulary importer was removed (`1663a51`), yet the root README still instructs developers to start it and `frontend/next.config.mjs` still lists its local rewrite. Inventory live routes and data before carrying a feature forward.

## Repeated work and its implications

| Observed in commits and current code | Rebuild implication |
| --- | --- |
| **Session behavior spread across screens.** Reading added separate mobile and desktop views (`6bee35d`). Explanation fixes touched multiple renderers (`930784a`, `b4955c2`). Even with a shared dialog, restart protection required edits in four study modes (`40f93ac`). | Share the rules for answering, feedback, restart and completion. Let question types supply content and layout. Test those rules on a phone and desktop. |
| **Authentication has several independent failure points.** The common Clerk API client (`59968ff`) still needed query readiness checks for grammar and vocabulary (`d89fff1`, `0c631e1`). SSO redirects (`5c416cf`) and the signup content security policy (`d5c9554`) needed separate fixes. | Keep Clerk JWT verification in every service. Exercise sign-up, callbacks, expired sessions and subscription checks through the deployed proxy. Test loading separately from signed-out status. |
| **Database correctness crosses application boundaries.** Group creation needed duplicate handling (`3814065`), then sequence repair in SQL and in `internal/repositories/groups_store.go` (`0095f25`). User creation also needed concurrency protection (`99a78d9`). | Preserve user IDs, group membership and review dates. Rehearse imports in an isolated database. Verify sequence values and concurrent first sign-ins before switching writes. |
| **Progress labels drifted from their meaning.** The dashboard’s “Daily Goal” (`705572f`) displays lifetime distinct words divided by all available words (`3c4e0d6`). `frontend/components/dashboard/activity-feed.tsx` substitutes example sessions for an empty result. | Specify what counts as a review, a completed session and a study day. Test a new learner, a returning learner and a failed request. |
| **Voice and handwriting have specialized failure modes.** Call finalization, stale event state and reconnection needed separate changes (`59144c4`, `856d635`, `aafe6f1`). OCR changes crossed the drawing UI and Python scoring (`01fc0b8`, `5a42433`). | Keep the extracted companion call hook (`5efb849`) and handwriting fixtures in `writing-practice/tests/`. Bring these features across independently after ordinary review works. |
| **Releases depended on the target environment.** A single node lacked capacity for a surge replica (`2933966`). The frontend workflow then needed a pinned kubectl download and installation before the private DNS change (`6bc4bfb`, `6f0b5f4`). | Verify a reproducible build, rollout and rollback on the target infrastructure early. A UI rewrite alone leaves these constraints in place. |

## Where to put the first tests

After Playwright landed on 7 October 2025 (`ab10afb`), **77 non-merge commits** touched `frontend/components/study/` and **zero** touched `frontend/tests/`. The only spec covers authentication, health and a viewport-size assertion. Next.js also permits TypeScript build errors (`d2e66ce`). Preserve the local seed and validation commands (`01bbcc4`) and group idempotency test (`3814065`). Add a signed-in study and review test against seeded records, including a repeated submission and reload. Compare persisted results before replacing another layer.

### Reproduce from the repository root

Paths abbreviated to `frontend/` and `internal/` above are under `lang-portal/`. Counts use literal historical paths without following renames.

```sh
git rev-list --count 6f0b5f4
git rev-list --count --no-merges 6f0b5f4
git rev-list --count --full-history --no-merges 6f0b5f4 -- lang-portal/words.db
git log --format=%cs 6f0b5f4 | sort | sed -n '1p;$p'
for area in lang-portal/frontend lang-portal/internal agent writing-practice .github/workflows k8s
do
  git rev-list --count --full-history --no-merges 6f0b5f4 -- "$area/"
done
for area in components/study tests
do
  git rev-list --count --full-history --no-merges ab10afb..6f0b5f4 -- "lang-portal/frontend/$area/"
done
```
