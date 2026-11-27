# Specialized CI on alphalap

The implementation branch has no automatic CI push trigger. Pick the smallest relevant suite, and reserve release for final acceptance. All jobs use the authorized self-hosted Linux X64 runner label brsigndocu, a clean checkout, the pinned Node version, and local npm cache. No remote npm cache restoration or upload.

| Suite    | Checks                                            | Trusted verification ref    |
| -------- | ------------------------------------------------- | --------------------------- |
| static   | Formatting, TypeScript, ESLint                    | verify/brsignudoc-static    |
| unit     | Existing Node unit/PDF tests                      | verify/brsignudoc-unit      |
| build    | Production build, function dependency traces      | verify/brsignudoc-build     |
| database | Disposable PostgreSQL 17 integration tests        | verify/brsignudoc-database  |
| browser  | Production build, traces, Chromium E2E            | verify/brsignudoc-browser   |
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
