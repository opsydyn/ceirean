# Documentation Structure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Make this repository's documentation navigable and keep it that way, without editing a dated record in place or weakening any existing claim.

**Architecture:** One entry point per level — repository README, documentation index, per-project README — each stating what it owns and linking down rather than restating. Dated records stay immutable and are superseded, never amended. Structure that a reader depends on is enforced by a task in the gate, not by habit.

**Tech Stack:** Markdown, Moon 2.5.4 tasks, Bun 1.4.2 for the link checker, the existing `check.yml` gate.

**Spec:** None. The scope came from a maintainer review of the README on 2026-11-23: a wall of text, no description of the project, and a folder structure that existed only at the bottom of the file.

## Global Constraints

- No dated assessment or evidence record is edited in place. Superseded findings get a new dated record; the old one stands.
- No measured number, claim or stated limitation is changed to make a document read better. Exclusions are load-bearing.
- Documentation work changes no source behaviour, no test, no threshold and no workflow logic beyond adding a documentation task.
- No publication, deployment, credential use or external acquisition. The LikeC4 CLI is not acquired to regenerate views; the existing renders stand.
- Link paths may be corrected freely. That is not superseding.

## Review Focus

1. A record moved or replaced must lose no wording. Compare preserved text against its predecessor, not against a summary of it.
2. An index that lists counts or claims must be checked against the repository, not written from memory. Stale structural documentation is worse than none, because it is trusted.
3. A new project README must not restate what its own source already says precisely; it should say why the project exists and what it does not cover.
4. The link checker must fail on a broken link, not merely report one, and must not pass by finding nothing to check.

## Task 1: Repository README, Documentation Index And History

**Files:** rewrite `README.md`; create `docs/README.md`, `docs/readme-history-20261123.md`.

- [x] Preserve the README's status and planning prose verbatim as a dated history record, with link paths rewritten for its new location and no wording edited.
- [x] Rewrite `README.md` reader-first: what Ceirean is, the pipeline, a nested repository tree including `.github/`, architecture with the rendered views, the real check commands, a documentation table, and a short status that links to the roadmap.
- [x] Write `docs/README.md` naming the nine kinds of document, their counts, the naming conventions, and the rule that dated records are superseded rather than edited.
- [x] Verify every relative link in all tracked markdown resolves, and that the tree and task counts match `.moon/workspace.yml` and the `moon.yml` files.

## Task 2: Per-Project READMEs

**Files:** create `README.md` in `packages/domain`, `packages/engine`, `probes/bun-effect-flue`, `probes/github-admission`, `probes/factory-binding`, `vendor/factory`.

Nine of fifteen projects document themselves; six do not, including both private packages that hold the domain and the engine. Each new README states what the project owns, what it deliberately does not, its evidence record, and how to run its tests. `vendor/factory` additionally states its provenance and that it is upstream source under MIT.

- [x] Write the six READMEs, each linking to its assessment or evidence record where one exists.
- [x] Link them from the repository README's layout section where a one-line description is insufficient.
- [x] Confirm no README restates a measured number without citing the record it came from.

## Task 3: Assessment And Evidence Indexes

**Files:** create `docs/assessments/README.md`, `docs/evidence/README.md`.

Thirty-six assessments and thirty-six evidence records across eight subjects, with no way to tell which record is current for a subject or which superseded which. The indexes group by subject in reverse date order and mark the current record for each.

- [x] Build both indexes from the files themselves, reading each record's own stated subject and date.
- [x] Mark superseded records as superseded, naming the record that replaced them, without editing the records.
- [x] Name the subjects that have a design or plan but no assessment, so the gap is visible rather than implied.

## Task 4: Record What The CI Gate Superseded

**Files:** create one dated assessment under `docs/assessments/`.

Several records describe behaviour the 2026-11-23 CI work changed. `docs/assessments/offline-executor-inputs.md` states that the preparation CLI uses macOS tar options and `/private/tmp` and is not a portable Linux builder entrypoint; both were fixed. Per the constraint above this is a new record, not an edit.

- [x] Identify every record whose stated limits the gate work invalidated, by reading them rather than by searching for keywords.
- [x] Write one dated assessment recording what now runs on Linux, what the thirteen test targets cover, what the gate does not qualify, and which records it supersedes.
- [x] Note that `packages/migration-storage` is host-gated to macOS by policy and that this is a deliberate exclusion, not a pending port.

## Task 5: Enforce The Structure In The Gate

**Files:** create a link-checking script and its Moon task; modify `moon.yml` and `.github/workflows/check.yml`.

Structure decays silently. A moved file breaks a link that nobody notices until a reader needs it. The checker resolves every relative markdown link, every image source including those inside `<picture>` elements, and fails on the first unresolvable target. It must also refuse when it finds no links at all, for the same reason the test matrix refuses an empty target list: a check that passes by doing nothing is worse than no check.

- [x] Write the checker over tracked markdown only, with no network access, so an external URL is never fetched.
- [x] Prove it RED against a deliberately broken link, then GREEN against the repository as it stands, which currently has none.
- [x] Add it to the root `moon.yml` and to the gate as a job, so it reports independently of lint and of the thirteen test targets.
- [x] Confirm the aggregate `Gate` check depends on it, since `main` requires only that context.

## Publication And Execution Gates

Each task is its own pull request through the gate. No task in this plan authorises a deployment, a credential, an image build, an external fetch, the LikeC4 CLI, auto-merge or a release. Task 5 adds a job to the gate; it changes no existing job and relaxes nothing.

## Execution Ledger

- 2026-11-23: Task 1 complete. README reduced from 392 lines to 169, history preserved verbatim at `docs/readme-history-20261123.md`, documentation index written, every relative link in tracked markdown verified to resolve. Tasks 2 to 5 not started.
- 2026-12-14: Task 5 complete. The checker is `tools/links/`: `scan.ts` holds
  every rule as a pure function and imports nothing, `check.ts` is the one
  boundary that touches `git`, the filesystem and the exit code, and
  `scan.test.ts` holds the rules under 19 tests. Over 157 tracked markdown files
  it reads 644 references, of which 165 are external and never fetched, and all
  479 internal ones resolve. Added as `workspace:links` in the root `moon.yml`
  and as the `Markdown links` job in `check.yml`; the aggregate `Gate` job now
  names it in `needs` and refuses unless it succeeded. Two departures from this
  task's text, both in the direction of checking more: it reports **every**
  unresolvable reference rather than failing at the first, for the reason the
  test matrix sets `fail-fast: false`; and it also checks `#fragment` anchors
  against the headings of the document they name, which this task did not ask
  for and which a retitled heading breaks exactly as a moved file breaks a path.
  Proved RED four ways before GREEN: a moved target, a fragment naming no
  heading, a repository with no references, and a repository with no tracked
  markdown. The checker's own rules are typechecked and tested for the first
  time at the repository root, which needed a root `tsconfig.json` and a root
  `typecheck` task, so the gate now carries 16 typecheck and 15 test targets
  where this task's text says thirteen. Nothing existing was relaxed: no rule
  disabled, no job changed, and `tools/links/check.ts` is named in
  `oxlint.config.ts` as a platform boundary rather than exempted from one.
  Tasks 2, 3 and 4 not started.
- 2026-12-14: Task 2 complete. Six READMEs written, so all fifteen projects under
  `apps/`, `packages/`, `probes/` and `vendor/` now document themselves — the
  sixteenth Moon project is the workspace root, which the repository README
  covers. The six are `packages/domain` (what a pure decision may
  conclude, and the import closure that keeps it pure), `packages/engine` (the
  ports it declares and implements none of), `probes/bun-effect-flue` (why its
  project is named `probe`, and its four phases), `probes/github-admission` (the
  refused dependency gate that preceded the approved repair),
  `probes/factory-binding` (why it has no tests) and `vendor/factory` (the two
  rules that keep vendoring from becoming a fork). Each states what it owns, what
  it deliberately does not, how to run its tasks, and links the records that
  measured it; the two private packages additionally carry a table mapping each
  area to its assessment. No measured number is restated: counts, assertion
  totals and digests stay in the records they belong to, and the only figures in
  the six files are pinned versions, a file mode and a copyright year.
  Four things worth recording about the execution. The root README's layout is a
  fenced `text` block, so a link cannot go in the tree itself; the six are linked
  from a paragraph directly beneath it, each with the clause saying why one line
  was insufficient, and that paragraph also tells a reader the other ten projects
  have READMEs too. `vendor/factory/README.md` is **not** covered by the gate's
  link check, because `tools/links/check.ts` skips `vendor/`; its six links were
  resolved by hand and the README says the exclusion exists. The link check reads
  _tracked_ markdown, so the first local run reported the unchanged 157 files and
  checked none of the new ones until they were staged — worth knowing before
  trusting a local pass on new documents. `probes/factory-binding` declares a
  `typecheck` task and no `test`, which makes it the one project absent from the
  gate's fifteen-target matrix; its README states that as deliberate and says why
  a runtime test there would need three approval gates that are not open.
  Verified on `docs/per-project-readmes`: lint and format clean, 162 tracked
  markdown files with 695 references and all 530 internal ones resolving, every
  typecheck target clean and every test target passing. No source, test,
  threshold or workflow was touched. Tasks 3 and 4 not started.
- 2026-12-15: Task 5 follow-up — the link check's `vendor/` skip narrowed. The
  entry above records that `vendor/factory/README.md` is not covered by the
  check, and the reason given there and in `check.ts` was oxfmt's and oxlint's:
  that the links in a vendored file are upstream's. That reason did not apply.
  `git ls-files 'vendor/**/*.md'` returns exactly `vendor/factory/PROVENANCE.md`
  and `vendor/factory/README.md`, both of which this repository wrote, so the
  exclusion protected no upstream document and only cost coverage of two of our
  own. The rule is now `isChecked` in `scan.ts`, a pure function the boundary
  filters with: markdown outside `vendor/` is checked, and inside it only a
  `README.md` or `PROVENANCE.md` at a vendor project's root, which is where this
  repository's documents sit because a vendored subtree keeps its upstream
  paths. What was worth keeping is kept: a broken link in a file we do not own
  could be repaired only by hand-editing vendored source, which `PROVENANCE.md`
  forbids outright, so a finding there would be a red gate with no legitimate
  fix. Proved both ways against the real tree — a deliberate broken link in
  `vendor/factory/README.md` is now reported at its line and fails the run,
  while a tracked `vendor/factory/docs/guide.md` carrying one is still not read
  at all. The checked tree goes from 162 files, 695 references and 530 resolved
  to 164, 706 and 539: the two vendored documents, plus the two links this
  change adds to `vendor/factory/README.md` in place of the sentence that stated
  the old behaviour. `scan.test.ts` goes from 19 tests to 23, the file-selection
  rule having had none before, because it lived in the one untested function.
  Nothing was relaxed: no rule disabled, no job changed, and `vendor/**` stays
  excluded from oxfmt and oxlint, whose reason — that a reformat would destroy
  every hunk in the patch series — this does not touch. Tasks 3 and 4 not
  started.
- 2026-12-19: Task 3 complete. `docs/assessments/README.md` groups the 36
  assessments under 14 subjects, newest subject first, each row giving the
  record, its date, what it measured and whether it is current. Supersession is
  recorded only where a record states it in its own opening, which is the only
  place this repository states it at document level: `github-admission` by the
  repair, the repair's peer pin by the security repair, `frozen-linux-dependencies`
  by the integrity-checked candidates, `hosted-executor-invocation` by the local
  replay, `hosted-executor-preparation` by the offline inputs, and the
  fallow/export/declaration cleanup chain in order. "Historical" appears
  throughout the records to mark facts inside them, not whole documents, and the
  index does not read those as supersession. No record was edited.
  `docs/evidence/README.md` covers the 37 records and 54 artifacts. Three things
  the directory listing does not show are now stated: markdown lives in 6 of the
  8 subject directories, `github-admission-controls` and `github-admission-gates`
  holding only logs (15 in five RED/green/red-repeat triples, and 11 install,
  check, typecheck and test logs); 8 JSON artifacts sit at the top level, each
  cited by exactly the record that produced it; and the three readonly-hosted
  replay attempts were two aborts before a verified third.
  The gap section names what has a plan or design and no assessment, by subject
  rather than by file. Matching plan slugs against assessment slugs is not
  evidence of coverage: of the three ambiguous pairs checked by hand — linux
  cache qualification, readiness canary wiring, current baseline preparation —
  not one assessment names its plan, so the index says they share a subject
  without inferring a link. The real gaps are the 2026-10-27 to 2026-10-31
  hosted-readiness sequence, which recorded results as evidence and never closed
  with an assessment, and the operator, canary, cleanup-budget and
  observer/transport plans, which have neither.
  Two stale counts in `docs/README.md` were corrected against the repository:
  plans 34 to 35, and evidence 36 records to 37, the latter also no longer
  claiming markdown in all 8 subject directories. Both drifted as records were
  added after that index was written, which is the failure its own Review Focus
  2 warns about. The root README and `docs/README.md` now link both new indexes
  in place of the bare directories.
  Verified on `docs/assessment-evidence-indexes`: lint and format clean, 166
  tracked markdown files with 830 references and all 663 internal ones
  resolving, 16 typecheck targets clean and 15 test targets passing with no
  failures. oxfmt reformatted the three markdown tables' separator rows and
  padding only, 23 lines against 23 separator rows, with no content change. No
  source, test, threshold or workflow was touched. Task 4 not started.
- 2026-12-19: Task 4 complete, and with it the plan. The record is
  `docs/assessments/ci-gate-coverage-20261219.md`, measured against `main` at
  `9aaac9c` from the gate's own run 49500841947 on that revision rather than
  from a local re-run, so the Linux figures are the gate's and not a laptop's:
  2,429 tests across 193 files, 2,321 passed, 108 skipped, none failed, over 15
  test targets and 16 typecheck targets. This task's text says thirteen test
  targets; the record states 15 and points at the 2026-12-14 entry for why.
  Four records are narrowed in part and none withdrawn.
  `offline-executor-inputs` is the one this task named, and its premise was
  checked in the source rather than taken from the task: the tar invocation in
  `source-payload.ts` now passes `--owner`/`--group` instead of libarchive's
  `--uid`/`--uname`, with its own comment recording byte-identity under bsdtar
  3.5.3 so no digest moved, and the `/private/tmp` literal is gone from that
  probe in favour of requiring a root to equal its own `realPath`. The other
  three are `local-effect-do`, whose Linux half no longer holds because
  `cloudflare-ledger:test` is green on `ubuntu-24.04`; `bun-effect-flue-compatibility`,
  whose Darwin-pinned combination now also runs as `probe:test` on Linux; and
  the four hosted-executor slices, which are all the `cloudflare-executor`
  probe. For those four the record declines to apportion which of that probe's
  762 tests belongs to which slice, and says so, rather than implying more
  coverage than it checked.
  Two findings this task did not ask for. The gate inverted which host is
  unverified: everything used to run only on a maintainer's macOS laptop, and
  `ubuntu-24.04` is now the only host anything runs on automatically, so macOS
  is the uncovered side. And the migration-storage exclusion is per-case, not
  per-project as this task's text has it: `migration-storage:test` is green in
  the gate covering 38 of 141 cases, the other 103 skipping through `hostTest`,
  while `tests/paths.test.ts` is deliberately ungated and passes on Linux in
  full. Those 103 take about 151 seconds on macOS against 377 milliseconds for
  the 38 on Linux, and nothing automated covers them. The record states the
  reason the source gives — the `/tmp` policy is the security boundary, and
  relaxing it for a second host would trade a security property for a green
  check — and contrasts it with the executor repair above, where the same
  coupling was made portable because there it only located a directory. On a
  second reading before merge, one half of that stated reason was withdrawn from
  the record: `childInput`'s `/private/tmp/...` pattern is checkable and holds,
  but under the `TestOwnedTemporary` policy the excluded-roots list is empty and
  `/tmp/` is an accepted prefix, so the claim that `prepareMigrationPaths`
  refuses a Linux `/tmp` root does not evidently apply to these cases; the `/tmp`
  exclusions that exist are on the `Production` policy. The record now says which
  half it confirmed and which it did not, and that what is established is only
  that none of the 103 runs on Linux.
  The record is indexed as its own subject in `docs/assessments/README.md`,
  which goes to 37 records, as does the count in `docs/README.md`.
  Verified on `docs/gate-supersession-assessment`: lint and format clean, 167
  tracked markdown files with 843 references, 168 of them external, and all 675
  internal ones resolving, 16 typecheck targets clean and 15 test targets passing with no
  failures. No source, test, threshold or workflow was touched, and no dated
  record was edited in place. All five tasks are now complete.
