# Assessments

Thirty-seven records of what was measured when a piece of work finished, and of
what that measurement does not qualify. An assessment is not a design and not a
plan: it reports a result that was obtained, so it is written after the work and
is bound to the revision it names. None of the records here qualifies a
production run, and several record a refusal rather than a pass.

This index is maintained in place. The records are not: a dated assessment is
[superseded by a new record, never edited](../README.md#superseding-a-record-rather-than-editing-it),
so where one below is marked superseded its predecessor still stands and still
says what it said.

Grouped by subject, newest subject first. **Current** marks the record to read
first for that subject; it does not mean the others are wrong, only that they
were overtaken.

## The CI gate

| Record                                                                          | Date       | What it measured                                                                                                             | Standing |
| ------------------------------------------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------- | -------- |
| [What The CI Gate Covers, And What It Superseded](ci-gate-coverage-20261219.md) | 2026-12-19 | What the gate runs on `ubuntu-24.04`, the 2,429 tests its 15 targets ran at `9aaac9c`, and which earlier limits that narrows | Current  |

It narrows four records in part and withdraws none, and it names the host the
gate does not cover, which is now macOS.

## Factory substrate

| Record                                                              | Date       | What it measured                                                                              | Standing |
| ------------------------------------------------------------------- | ---------- | --------------------------------------------------------------------------------------------- | -------- |
| [Astro Factory As Foundation](astro-factory-foundation-20261121.md) | 2026-11-21 | Whether Factory is adoptable as the execution substrate, and by vendoring rather than forking | Current  |

Its run evidence is the seven records under
[`evidence/factory-substrate/`](../evidence/README.md#factory-substrate).

## Current FoldKit baseline

| Record                                                                        | Date       | What it measured                                                                                               | Standing |
| ----------------------------------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------- | -------- |
| [FoldKit Baseline Delivery Readiness](foldkit-baseline-readiness-20261030.md) | 2026-10-30 | A read-only source assessment of what a current baseline would need, taken immediately after the roadmap reset | Current  |

Read-only: it executed no baseline. The ten records under
[`evidence/current-baseline/`](../evidence/README.md#current-baseline) are the
preparation that followed.

## Readiness artifacts and the build boundary

| Record                                                                         | Date       | What it measured                                                        | Standing                         |
| ------------------------------------------------------------------------------ | ---------- | ----------------------------------------------------------------------- | -------------------------------- |
| [Readiness Artifact Identity Check](readiness-artifact-identities-20261028.md) | 2026-10-28 | Byte sizes and SHA-256 digests of the candidate worker bundle           | Current, candidate evidence only |
| [Builder Stdin Qualification](builder-stdin-qualification-20261028.md)         | 2026-10-28 | A scoped child process over stdin — and reports **blocked**             | Current                          |
| [Runtime Feasibility Decision](runtime-feasibility-20261027.md)                | 2026-10-27 | Whether the Cloudflare direction is feasible at the pinned Alchemy beta | Current                          |

Neither identity checking nor the stdin result authorises an image build. The
runtime decision is a conditional GO for the direction and a NO-GO for hosted
activation on the day it was taken.

## Linux dependency closure

| Record                                                                      | Date       | What it measured                                                        | Standing                                                                                                                                             |
| --------------------------------------------------------------------------- | ---------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Integrity-Checked Cache Candidates](integrity-checked-cache-candidates.md) | 2026-10-24 | Byte verification and offline metadata replay over the frozen inventory | Current                                                                                                                                              |
| [Frozen Linux Dependency Inventory](frozen-linux-dependencies.md)           | 2026-10-24 | The registry inventory and retrieval expectations, frozen               | Superseded in part by the record above, which says so in its own opening; its inventory-only scope and activation gates stand as historical evidence |

## Hosted executor feasibility

Eight records from the 2026-10-24 slice. Every one of them states that hosted
activation is blocked; none was taken against a hosted executor.

| Record                                                                    | Date       | What it measured                                                                            | Standing                                                                                     |
| ------------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| [Hosted Executor Preflight](hosted-executor-preflight.md)                 | 2026-10-24 | The sequencing decision itself: PreparationAllowed, ActivationBlocked                       | Current for the decision                                                                     |
| [Offline Admission And Evidence Budgets](hosted-executor-contracts.md)    | 2026-10-24 | Strict request and manifest schemas for a fixed revision and six operations                 | Current                                                                                      |
| [Hosted Executor Simulated Lifecycle](hosted-executor-lifecycle.md)       | 2026-10-24 | A private simulation protocol and validated driver boundary, with no Sandbox SDK installed  | Current                                                                                      |
| [Local Queue And Durable Inspection Replay](local-executor-invocation.md) | 2026-10-24 | Guarded runtime emulation over local queues and a Worker                                    | Current                                                                                      |
| [Executor Invocation Preparation](hosted-executor-invocation.md)          | 2026-10-24 | Offline invocation contracts                                                                | Superseded in part by the local replay above, which its own opening names as the follow-up   |
| [Offline Executor Inputs](offline-executor-inputs.md)                     | 2026-10-24 | Real source candidates, blob and mode validation, non-activating browser harness            | Current                                                                                      |
| [Trusted Executor Preparation](hosted-executor-preparation.md)            | 2026-10-24 | An offline recipe and contract harness — no built image, no populated cache                 | Superseded in part by the offline inputs above, which its own opening names as the follow-up |
| [Local Effect / Durable Object Compatibility](local-effect-do.md)         | 2026-10-24 | Effect and the ledger policy running inside a SQLite-backed Durable Object on local workerd | Current                                                                                      |

`offline-executor-inputs.md` still states macOS tar options and `/private/tmp`
as the reason its preparation CLI is not a portable Linux builder entrypoint.
Both were repaired afterwards, and per the superseding rule that correction is
[its own record](ci-gate-coverage-20261219.md) rather than an edit to this one.

## Container host readiness

| Record                                                                    | Date       | What it measured                                                                       | Standing |
| ------------------------------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------- | -------- |
| [Offline Colima Readiness Foundation](colima-readiness.md)                | 2026-10-23 | Host preflight and readiness under the approved Docker socket design                   | Current  |
| [Native Worker Setup: Compatibility Gate Blocked](native-worker-setup.md) | 2026-10-23 | The research gate — and **stops** it: no zero-host-sharing Colima path was established | Current  |

The second is a refusal, and the implementation plan behind it was stopped
rather than completed. It is kept because a closed gate is a result.

## Native migration ledger

| Record                                                                     | Date       | What it measured                                                   | Standing |
| -------------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------ | -------- |
| [Native Migration Ledger: Local Qualification](native-migration-ledger.md) | 2026-10-22 | Private native run and worker persistence, and local recovery only | Current  |

## FoldKit replay profile

| Record                                                                 | Date       | What it measured                                                                                                 | Standing |
| ---------------------------------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------- | -------- |
| [Offline FoldKit Replay Profile Inspection](foldkit-replay-profile.md) | 2026-10-22 | Profile inspection in an isolated worktree — not native worker readiness, and not a migrated consumer repository | Current  |

## Dependency and dead-code hygiene

A chain of four, each the approved follow-up to the one before it, and each
naming its predecessor in its own opening.

| Record                                                               | Date       | What it measured                                                                                          | Standing                                      |
| -------------------------------------------------------------------- | ---------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| [Dependabot Security Repair](dependabot-security-20261021.md)        | 2026-10-21 | Pinning the admission probe's MCP SDK peer to 1.32.0, the lowest release outside all five reported ranges | Current for the peer pin                      |
| [Unused Declaration Cleanup](unused-declaration-cleanup-20261021.md) | 2026-10-21 | Removal of the four remaining export findings, after a consumer search confirmed no users                 | Current, last in the chain                    |
| [Internal Export Cleanup](internal-export-cleanup-20261021.md)       | 2026-10-21 | Narrowing 24 unused exports across 14 files                                                               | Superseded by the cleanup above               |
| [Fallow Report-Only Audit](fallow-20261021.md)                       | 2026-10-21 | 29 findings, with nothing removed, suppressed, downgraded or gated                                        | Where the chain starts; report-only by design |

## Local GitHub ingress

| Record                                                        | Date       | What it measured                                                 | Standing |
| ------------------------------------------------------------- | ---------- | ---------------------------------------------------------------- | -------- |
| [Local GitHub Ingress Qualification](local-github-ingress.md) | 2026-10-20 | Tasks 1–7, whole-branch review and fresh controller verification | Current  |

It marks its own earlier 916-test qualification at `b7f5d4e` as historical. No
merge or live acceptance is implied by it. Its run evidence is the eight records
and nineteen artifacts under
[`evidence/local-github-ingress/`](../evidence/README.md#local-github-ingress),
including the two live rehearsals, the first of which stopped on an operational
failure.

## Offline GitHub command admission

The 2026-10-20 plan, one record per task, plus the dependency gate that was
refused before any of them and the review that closed the branch. Read in order.

| Record                                                            | Task        | What it measured                                                                             | Standing                                                                                               |
| ----------------------------------------------------------------- | ----------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| [GitHub Admission Compatibility: Blocked](github-admission.md)    | 1           | The unmodified published cohort — and **rejects** it                                         | Historical by its own opening, which points at the repair; the original failure below it is unchanged  |
| [GitHub Channel Compatibility Repair](github-admission-repair.md) | 1, repaired | The bounded owner-approved repair of that cohort                                             | Current for the repair; its 1.25.2 peer is historical, the security repair above carrying it to 1.32.0 |
| [Pure GitHub Command Policy](github-command-policy.md)            | 2           | Schema-derived command, receipt, authority and decision data in the domain                   | Current                                                                                                |
| [In-Memory Command Admission Contract](github-inbox-contract.md)  | 3           | The inbox contract against an in-memory driver                                               | Current                                                                                                |
| [Local SQLite Command Inbox](github-sqlite-inbox.md)              | 4           | The native SQLite inbox                                                                      | Current                                                                                                |
| [Bounded Verified GitHub Ingress](github-verified-ingress.md)     | 5           | Signed ingress — including a reader-lifetime gap found in review and corrected at `f5b96ba`  | Current                                                                                                |
| [Offline GitHub Admission Recovery](github-admission-recovery.md) | 6           | Recovery across a process boundary, including historical `Duplicate` under a new delivery ID | Current                                                                                                |
| [Task 6 And Whole-Branch Review](github-admission-review.md)      | review      | Spec compliance and whole-branch quality, within the offline fixture scope                   | Current                                                                                                |

Six of these eight state no date of their own. They entered the repository on
2026-10-20 with the plan they implement, and that is the date given here; it is
the repository's record of when, not the record's own claim. The two that do
state a date agree with it.

Their artifacts are the twenty-six files under
[`evidence/github-admission-controls/`](../evidence/README.md#artifact-only-directories)
and `evidence/github-admission-gates/`, neither of which holds a record of its
own.

## Qualification gate and worker lifecycle

| Record                                                                 | Date       | What it measured                                                                                      | Standing |
| ---------------------------------------------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------- | -------- |
| [Qualification Gate: Measured Synthetic Tracer](qualification-gate.md) | 2026-10-19 | A synthetic tracer through the gate, with nine independent controller acceptance commands at one head | Current  |
| [Worker Lifecycle Qualification](worker-lifecycle.md)                  | 2026-10-19 | The lifecycle machine across six task reviews, including the released-owner reconciliation fix        | Current  |

Both mark parts of their own content as historical: the gate's documentation
closure does not extend to later docs-only corrections, and the lifecycle's
Task 1 compatibility gate is evidence from 2026-10-19 whose review passed later.

## Compatibility and tooling baseline

The two oldest records, and the foundation the rest assumes.

| Record                                                            | Date       | What it measured                                                                            | Standing |
| ----------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------- | -------- |
| [Bun Effect Flue Compatibility](bun-effect-flue-compatibility.md) | 2026-10-18 | Offline compatibility of the Bun, Effect and Flue combination, against a synthetic provider | Current  |
| [Quality Tooling](code-quality-tooling.md)                        | 2026-10-18 | The lint and format policy and its exact pins                                               | Current  |

## Subjects with a design or a plan but no assessment

Sixteen specs and thirty-five plans exist against these thirty-six assessments,
so the shortfall is structural rather than accidental: much of the 2026-10-27 to
2026-10-31 hosted-readiness sequence recorded its results as evidence and never
closed with an assessment. Naming the gaps is the point of this section.

| Plan or design                                                                                                                                                                                                                                                                                                                                                                                                                        | What it covers                                                       | What exists instead                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Flue Patch Generation](../superpowers/specs/2026-11-23-flue-patch-generation-design.md)                                                                                                                                                                                                                                                                                                                                              | The three gaps in giving Flue a restricted tool surface and a budget | Two closed by [ADR-0003](../decisions/0003-bounded-redacted-check-output.md) and [ADR-0004](../decisions/0004-model-budget-hard-stop.md); no model has been called, so there is nothing to assess |
| [Documentation Structure](../superpowers/plans/2026-11-23-documentation-structure.md)                                                                                                                                                                                                                                                                                                                                                 | This restructure                                                     | Its execution ledger, and [the CI gate record](ci-gate-coverage-20261219.md) that its Task 4 produced                                                                                             |
| [Pinned Manifest Report](../superpowers/plans/2026-10-30-pinned-manifest-report.md) and [its design](../superpowers/specs/2026-10-30-pinned-manifest-report-design.md)                                                                                                                                                                                                                                                                | The pinned FoldKit manifest report                                   | [One evidence record](../evidence/manifest-report/baseline-1183e3c.md)                                                                                                                            |
| [Current Linux Cache CI](../superpowers/plans/2026-10-31-current-linux-cache-ci.md) and [its design](../superpowers/specs/2026-10-31-current-linux-cache-ci-design.md)                                                                                                                                                                                                                                                                | Linux cache CI preparation                                           | [One evidence record](../evidence/current-baseline/current-ci-local-20261031.md)                                                                                                                  |
| [Current closure and worker](../superpowers/plans/2026-10-30-current-closure-worker.md), [cache-only rehearsal](../superpowers/plans/2026-10-30-current-linux-cache.md), [generated-consumer metadata](../superpowers/plans/2026-10-30-current-npm-metadata.md), [offline cache composition](../superpowers/plans/2026-10-30-current-offline-cache.md), [sandboxed inputs](../superpowers/plans/2026-10-30-sandbox-current-inputs.md) | The five 2026-10-30 current-baseline slices                          | Evidence records under [`current-baseline/`](../evidence/README.md#current-baseline), one per slice                                                                                               |
| [Read-only hosted spine](../superpowers/plans/2026-10-28-readonly-hosted-spine.md), [rollout readiness](../superpowers/plans/2026-10-29-readonly-readiness.md), [accepted-replay rehearsal](../superpowers/plans/2026-10-29-accepted-replay-rehearsal.md)                                                                                                                                                                             | The read-only hosted rehearsal sequence                              | Eight evidence records under [`readonly-hosted/`](../evidence/README.md#readonly-hosted), including three replay attempts                                                                         |
| [Operator acquisition ownership](../superpowers/plans/2026-10-29-operator-acquisition-ownership.md), [private operator probe](../superpowers/plans/2026-10-29-private-operator-probe.md), [disabled operator command](../superpowers/plans/2026-10-29-disabled-operator-command.md)                                                                                                                                                   | The operator CLI's ownership and its disabled single-use command     | Nothing in either directory                                                                                                                                                                       |
| [Canary build recipe](../superpowers/plans/2026-10-27-canary-build-recipe.md), [readiness canary wiring](../superpowers/plans/2026-10-27-readiness-canary-wiring.md), [trusted canary staging](../superpowers/plans/2026-10-28-trusted-canary-staging.md)                                                                                                                                                                             | The canary sequence                                                  | Nothing; the readiness artifact check above is the nearest measurement and does not name these plans                                                                                              |
| [Linux cleanup budget](../superpowers/plans/2026-10-27-linux-cleanup-budget.md), [observer and transport](../superpowers/plans/2026-10-28-observer-and-transport.md)                                                                                                                                                                                                                                                                  | Cleanup budgeting, and observer/transport plumbing                   | Nothing in either directory                                                                                                                                                                       |
| [Internal Upgrade Service](../superpowers/specs/2026-10-18-internal-upgrade-service-design.md)                                                                                                                                                                                                                                                                                                                                        | The founding design for the whole service                            | No single assessment, by its nature; the records above measure its parts                                                                                                                          |

Three further plans are covered by an assessment under a different name, so they
are not gaps: [native worker readiness](../superpowers/plans/2026-10-23-native-worker-readiness.md)
by the blocked setup gate, [cache candidates](../superpowers/plans/2026-10-24-cache-candidates.md)
by the integrity-checked record, and [the stdin adapter](../superpowers/plans/2026-10-28-stdin-process-adapter.md)
by the builder stdin qualification. Where a plan and an assessment share a
subject but neither names the other, this index says so rather than inferring a
link.

## What none of these establishes

No record here qualifies a production run, and none authorises one. Each states
its own exclusions, and those exclusions are load-bearing: a local test run is
not evidence of process-kill recovery, a same-process reopen is not host-loss
evidence, and a passing probe is not production qualification. Read the
exclusions before citing a record for something it was not measured against.
