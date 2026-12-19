# What The CI Gate Covers, And What It Superseded

Measured 2026-12-19 against `main` at `9aaac9c`, from the gate's own run
[49500841947](https://github.com/opsydyn/ceirean/actions/runs/49500841947) on
that revision. This records what now runs where, which earlier records' stated
limits that narrows, and what a green `Gate` still does not qualify. It
qualifies no production run, authorises no deployment, and opens no gate: the
CI work changed where the existing checks run, not what the service is allowed
to do.

Task 4 of the [documentation structure plan](../superpowers/plans/2026-11-23-documentation-structure.md).
Per that plan's constraints this is a new record; no record named below was
edited, and each still says what it said.

## What the gate runs

Five job kinds on `ubuntu-24.04`, from
[`.github/workflows/check.yml`](../../.github/workflows/check.yml), with
`Gate` the single aggregate context `main` requires.

| Job                    | Runs                                          | Covers                                                                    |
| ---------------------- | --------------------------------------------- | ------------------------------------------------------------------------- |
| Lint and format        | `moon run workspace:check`                    | Oxlint across the repository, then `oxfmt --check`                        |
| Markdown links         | `moon run workspace:links`                    | Every relative link, image source and markdown anchor in tracked markdown |
| Typecheck              | `moon run :typecheck --concurrency 4`         | All 16 typecheck targets                                                  |
| Enumerate test targets | derives the matrix from `.moon/workspace.yml` | Refuses an empty list                                                     |
| _target_`:test`        | one job per target, `fail-fast: false`        | 15 test targets                                                           |

The plan's text for Task 4 says thirteen test targets. The count is **15**, and
16 for typecheck; the 2026-12-14 ledger entry for Task 5 records why, which is
that the checker's own rules became the first thing typechecked and tested at
the repository root. `probes/factory-binding` is the one project with no `test`
task, which is why there are 16 typecheck targets and 15 test ones.

## What now runs on Linux

Everything above. Before this work the same Moon tasks existed and had only ever
run on a maintainer's laptop; the workflow's own header records the consequence,
which is that three evidence records reached `main` unformatted through pull
request 4 because `oxfmt --check` ran nowhere a merge could see it.

On `9aaac9c` the 15 test targets ran 2,429 tests across 193 files on
`ubuntu-24.04`: 2,321 passed, 108 skipped, none failed.

| Target                      | Tests | Files | Skipped |
| --------------------------- | ----- | ----- | ------- |
| `cloudflare-executor:test`  | 762   | 72    | 5       |
| `engine:test`               | 365   | 22    | —       |
| `domain:test`               | 233   | 15    | —       |
| `github-adapter:test`       | 207   | 6     | —       |
| `colima-readiness:test`     | 177   | 8     | —       |
| `github-admission:test`     | 148   | 10    | —       |
| `migration-storage:test`    | 141   | 6     | 103     |
| `infrastructure:test`       | 93    | 17    | —       |
| `flue-migration-tools:test` | 87    | 7     | —       |
| `github-ingress:test`       | 61    | 7     | —       |
| `vendor-factory:test`       | 59    | 7     | —       |
| `probe:test`                | 36    | 7     | —       |
| `replay:test`               | 28    | 6     | —       |
| `workspace:test`            | 23    | 1     | —       |
| `cloudflare-ledger:test`    | 9     | 2     | —       |

`cloudflare-executor:test` is three chained Moon tasks rather than one suite:
`current-ci-test` (16 across 6), `baseline-preparation-test` (140 across 21) and
`test` itself (606 across 45).

## Which records this narrows

Four records state a limit the gate has since moved. Each is narrowed in part
and none is withdrawn: the measurement each reports still stands for the host
and revision it names, and what changes is only that the same offline suites now
also run elsewhere.

### Offline Executor Inputs

[The record](offline-executor-inputs.md) states that the preparation CLI "uses
the observed macOS tar options and `/private/tmp`; it is not yet a portable
Linux builder entrypoint", and that the adapter "needs separate qualification
before the proposed Ubuntu builder can consume it". Both halves have since been
repaired, and this was checked in the source rather than assumed:

- The tar invocation in `probes/cloudflare-executor/src/source-payload.ts` now
  passes `--owner=root:0 --group=root:0` rather than libarchive's `--uid`/
  `--uname` pair, which GNU tar rejects. Its own comment records that the
  archive was verified byte-identical under bsdtar 3.5.3, so no recorded digest
  moved, and that `--numeric-owner` must not be added because it changes the
  bytes.
- The `/private/tmp` literal is gone from that probe's `src/`. Where a root had
  to match a macOS path, the requirement is now that the path equal its own
  `realPath`, which is the portable statement of the same property.

Six `current-ci-*` suites run in the gate on `ubuntu-24.04`. The record's
builder-provenance table, its exit codes and its unexecuted browser journeys are
unaffected and still read as written.

### Local Effect / Durable Object Compatibility

[The record](local-effect-do.md) states "Tested host: macOS ARM64. Linux/hosted
execution is not qualified by this run." The Linux half no longer holds:
`cloudflare-ledger:test`, the probe that record measured, runs green in the gate
on `ubuntu-24.04`. The hosted half stands untouched, and nothing here qualifies
hosted execution.

### Bun Effect Flue Compatibility

[The record](bun-effect-flue-compatibility.md) pins its qualified combination to
Darwin 25.6.0 arm64. `probe:test` is that probe, and it now runs on
`ubuntu-24.04` as well. The combination's offline compatibility therefore holds
on both hosts; the record's synthetic-provider boundary is unchanged, and it
still qualifies no production run.

### The hosted-executor slices

[Trusted Executor Preparation](hosted-executor-preparation.md),
[Offline Admission And Evidence Budgets](hosted-executor-contracts.md),
[Frozen Linux Dependency Inventory](frozen-linux-dependencies.md) and
[Integrity-Checked Cache Candidates](integrity-checked-cache-candidates.md) each
scope their measurements as local macOS ARM64 checks. Those slices are all the
`cloudflare-executor` probe, whose 762 tests now run on `ubuntu-24.04`, so the
offline portion of each is no longer macOS-only. Which of those 762 belongs to
which slice is not apportioned here, and this record does not claim it: what is
established is that the suites run, not that any particular stated limit beyond
the host has moved.

## What a green Gate does not qualify

The gate runs the repository's offline checks on Linux. It does not execute the
service.

- **No container is built or run.** The `current-ci-docker` suites verify a
  consumer contract offline; the whole `current-ci-test` task finished in under
  two seconds, which is not a Docker daemon.
- **No Cloudflare resource, Worker or Sandbox.** Nothing is deployed, allocated
  or invoked, and no Sandbox SDK is installed.
- **No credential and no provider call.** No model has been called from this
  repository at all, which is the roadmap's one open item in its second
  milestone.
- **No browser journey.** The prepared journeys remain unexecuted, with no
  screenshots or traces.
- **Nothing over the network.** The link check counts an external URL and never
  fetches it, so a dead external link is not caught and a vendor's downtime
  cannot fail a merge.
- **No image digest, and no hosted activation.** Both remain separate approval
  gates, and this record opens neither.

### The host it does not cover is now macOS

Before this work every check ran only on a maintainer's macOS laptop. The gate
inverts that: `ubuntu-24.04` is the only host anything runs on automatically, so
macOS behaviour is now the unverified side. For most projects that is immaterial
because the code is portable. For one it is not, and that is the next section.

## `packages/migration-storage` is host-gated by policy

This is a deliberate exclusion, not a pending port.

`migration-storage:test` is green in the gate, and that greenness covers 38 of
its 141 cases. The other 103 skip on Linux. The gating is per-case rather than
per-project: `tests/fixtures.ts` exports a `hostTest` that skips when
`process.platform` is not `darwin`, and `tests/paths.test.ts` is deliberately
**not** gated, passing on Linux in full because the path policy it covers is
portable.

What drives the skip is one line: `hostTest` is
`test.skipIf(process.platform !== 'darwin')`, applied per case. `tests/fixtures.ts`
gives two reasons for it — that `prepareMigrationPaths` refuses a root under
Linux's `/tmp` as `UnsafePath`, and that the `childInput` schema requires a
`/private/tmp/...` root — resting on `fs.realPath` resolving the temporary
directory back through the `/tmp` symlink on macOS, where on Linux `/tmp` is
real.

The second reason is checkable and holds: `childInput` pins its root to
`/^\/private\/tmp\/migration-task3-[a-zA-Z0-9]+$/`, which a Linux realpath
cannot satisfy. The first was **not** confirmed for these cases. Under the
`TestOwnedTemporary` policy the excluded-roots list in `src/paths.ts` is empty
and `/tmp/` is among the accepted prefixes, so a Linux `/tmp` root appears to
satisfy that policy rather than be refused by it; the `/tmp` exclusions that do
exist are on the `Production` policy, which `tests/paths.test.ts` covers on
Linux already. Whether every one of the 103 would fail on Linux, or only those
that pass a root through `childInput`, is therefore not established here. What
is established is that none of them runs there.

The cases are skipped rather than relaxed, and the reason is the whole point:
that policy exists to refuse unsafe state roots, and loosening it to satisfy a
second host would trade a security property for a green check. Nothing in this
repository imports `@ceirean/migration-storage`, and the deployed surface is
Cloudflare Workers, which has no filesystem, so macOS is the only host it
currently needs. Porting it would start at the `childInput` pattern and the
`/tmp` ancestor checks in `src/paths.ts`, and needs its own evidence.

Note the contrast with the repair recorded above: the same `/private/tmp`
coupling was made portable in `cloudflare-executor` by requiring a canonical
root, and left in place here on purpose. The difference is what the check is
for. In the executor it located a temporary directory; here it is the security
boundary itself.

The practical consequence is that those 103 cases are exercised only when a
maintainer runs the suite on macOS, where they take about 151 seconds against
377 milliseconds for the 38 that run on Linux. No automated check covers them.
That is the gap this record names rather than closes.

## What this record does not establish

That the gate is sufficient. It is a merge check over offline tasks, and every
exclusion above is load-bearing. A green `Gate` means the repository's own
checks passed on one Linux version at one revision — not that the service runs,
not that a container builds, and not that anything is safe to execute.
