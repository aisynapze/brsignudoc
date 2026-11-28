# Specialized CI on alphalap

The implementation branch has no automatic CI push trigger. Pick the smallest relevant suite, and reserve release for final acceptance. All jobs use the authorized self-hosted Linux X64 runner label brsigndocu, a clean checkout, pinned Bun 1.4.5 for installs and application runtime, plus Node 24 for the existing test runner. The persistent Bun cache remains local; no remote cache transfer.

| Suite    | Checks                                            | Trusted verification ref    |
| -------- | ------------------------------------------------- | --------------------------- |
| static   | Formatting, TypeScript, ESLint                    | verify/brsignudoc-static    |
| unit     | Existing Node unit/PDF tests                      | verify/brsignudoc-unit      |
| build    | Production build, function dependency traces      | verify/brsignudoc-build     |
| database | Disposable PostgreSQL 17 integration tests        | verify/brsignudoc-database  |
| browser  | Production build, traces, Chromium E2E            | verify/brsignudoc-browser   |
| bun-runtime | Bun production build and actual MVP | verify/brsignudoc-bun-runtime |
| release  | Static, unit, database, browser (one build total) | verify/brsignudoc-brazil-v1 |

Main pushes run static and unit only. Planning-only changes are ignored. Release must be explicitly selected before claiming release acceptance. Jobs use clean installs independently, not shared mutable node_modules; only DB/browser start a database, and only browser installs Chromium. Browser failures are not automatically retried.

## Start one specialist before merging the workflow to main

From an authorized clone with the implementation commit fetched, for example:

```sh
git fetch origin implement/brsignudoc-brazil-v1
sha=$(git rev-parse origin/implement/brsignudoc-brazil-v1)
git push origin "$sha:refs/heads/verify/brsignudoc-unit"
```

Choose another ref from the table for the corresponding suite. Never force-push a verification ref. Pushing the same SHA to an already matching ref creates no new run. A new relevant commit or an explicitly requested failed-job rerun is needed. Do not push the release ref during intermediate development. GitHub path filters may ignore planning-only differences.

## Manual workflow selection

Once the dispatch-enabled workflow is available on the default branch, use Actions → CI → Run workflow, select the implementation branch and choose a suite (default static), or:

```sh
gh workflow run ci.yml --ref implement/brsignudoc-brazil-v1 -f suite=database
```

Select release only when integrated. The standalone build job is intentionally skipped during release because browser performs the build and dependency trace checks on the same checkout before starting the app. Record job conclusions and exact SHA, not just a workflow's overall green status: skipped jobs are not verification. Branch protection is managed separately. Do not expose the self-hosted runner to public pull-request code.

## Bun lock migration

Until the generated `bun.lock` is reviewed and committed, `package-lock.json` is the migration input. The setup action generates the text lock only when absent, then installs frozen. The dedicated runtime job uploads the generated lock for review. Keep the npm lock for the existing dependency audit and SBOM jobs until those are migrated separately. No intentional dependency upgrade. Node's existing test runner remains intentional, not the production server runtime.

## P0 acceptance

The bun-runtime verification ref runs two independent jobs: the production build and actual MVP (with 13 required synthetic screenshots) and focused PR 279 database contracts. A browser failure no longer skips the independent database checks. Both must pass at the candidate SHA before MVP merge. Review and commit the generated Bun lock before final release-candidate verification.

P1 is included in the Bun runtime specialist after the shared production build. It runs selected UI contract tests, inventory coverage, actual first-run/admin, template, dashboard, mobile and embedded acceptance and uploads nine synthetic screenshots. It can execute after a P0 browser failure if build/traces/Chromium succeeded. Inventory coverage is not full localization certification; manual visual review is separate.
