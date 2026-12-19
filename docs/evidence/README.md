# Evidence

Thirty-seven records bound to exact revisions, and the fifty-four logs, JSON
files and archives they cite. Evidence is not an assessment: an assessment
judges what a body of work qualified, while a record here reports one run
against one revision and keeps the output it produced. Where the two disagree
about a number, the record is what was observed and the assessment is what was
concluded from it.

The records live in eight subject directories. Two of those hold no record at
all — only the logs an assessment cites — and eight further artifacts sit at the
top level of this directory beside the subjects. Grouped below by subject,
newest first; inside a subject, oldest first, because these read as sequences.

## factory-substrate

Seven records, 2026-11-21 to 2026-11-22. The reading of Astro's Factory that
[Astro Factory As Foundation](../assessments/astro-factory-foundation-20261121.md)
concluded from.

| Record                                                                                                  | What it holds                                                                               |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| [Reading Factory's Triage Workflow](factory-substrate/triage-pipeline-read-20261121.md)                 | What the upstream triage pipeline does, read from its source                                |
| [Router: What We Took And What We Did Not](factory-substrate/router-differences-20261121.md)            | The routing we adopted, and the routing we deliberately left behind                         |
| [Two Alchemy Claims, Settled Against The Installed Package](factory-substrate/alchemy-gaps-20261121.md) | Two claims about Alchemy checked against the installed source rather than its documentation |
| [Factory's Own Suite, Run Locally](factory-substrate/upstream-suite-20261121.md)                        | Upstream's test suite run here, outside Astro's CI                                          |
| [Factory Binding Probe](factory-substrate/binding-probe-20261121.md)                                    | The binding claims typechecked against the installed Alchemy beta                           |
| [Migration Capability: Where Slice 4 Got To](factory-substrate/migration-capability-20261121.md)        | What the migration capability reached, and where it stopped                                 |
| [Container Economics: A Number Before A Hosted Run](factory-substrate/container-economics-20261122.md)  | A container cost figure, taken before any hosted run existed to measure                     |

The economics record is the source of the $0.13 per candidate figure. It is the
vendored substrate's container cost and not model spend; the roadmap says so
where it cites it.

## foldkit-pilot

Three records, 2026-11-21 to 2026-11-23. The FoldKit migration pilot that stands
in for the parked owned runtime in the roadmap's second milestone.

| Record                                                                                                | What it holds                                                                                                                                    |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| [foldkit 0.171.0 Is A Genuine Breaking Upgrade](foldkit-pilot/breaking-upgrade-candidate-20261121.md) | Why the upgrade is breaking, settled by diffing published declarations rather than the manifest, which is byte-identical across the two versions |
| [FoldKit Migration Pilot: foldkit 0.170.0 to 0.171.0](foldkit-pilot/migration-pilot-20261121.md)      | The pilot run itself                                                                                                                             |
| [Acceptance, And What Acceptance Did Not Cover](foldkit-pilot/acceptance-20261123.md)                 | Maintainer acceptance, four rework rounds, and the exclusions                                                                                    |

The patch came from a human-triggered agent and the verdict from the target
repository's own CI. No model key, provider call or budget was used, which is
why the roadmap's remaining item in that milestone is untested rather than met.

## current-baseline

Ten records, 2026-10-30 to 2026-10-31, one per slice of the current-baseline
preparation sequence. This is the largest group with no assessment of its own:
[FoldKit Baseline Delivery Readiness](../assessments/foldkit-baseline-readiness-20261030.md)
is a read-only source assessment taken before them, not a conclusion drawn from
them.

| Record                                                                                         | What it holds                                 |
| ---------------------------------------------------------------------------------------------- | --------------------------------------------- |
| [Current Baseline Preparation Evidence](current-baseline/preparation-20261030.md)              | The `1183e3c` baseline contract preparation   |
| [Current Registry Candidate Evidence](current-baseline/registry-20261030.md)                   | Registry candidates for the current baseline  |
| [Current Npm Metadata And Lock Replay](current-baseline/npm-20261030.md)                       | Generated-consumer metadata and a lock replay |
| [Current Offline Cache Composition](current-baseline/offline-cache-20261030.md)                | How the offline cache was composed            |
| [Complete Offline Archive Admission](current-baseline/archive-admission-20261030.md)           | Admission of the complete offline archive     |
| [Legacy Roots And Bun Identity Readback](current-baseline/legacy-roots-identities-20261030.md) | Legacy roots and a Bun identity readback      |
| [Guarded Current Worker Candidate](current-baseline/worker-20261030.md)                        | The guarded worker candidate                  |
| [Sandboxed Baseline And Local Input Evidence](current-baseline/sandbox-inputs-20261030.md)     | Sandboxed baseline and local inputs           |
| [Linux Cache Rehearsal Preflight](current-baseline/linux-preflight-20261030.md)                | The Linux cache rehearsal preflight           |
| [Current Linux CI Preparation: Local Evidence](current-baseline/current-ci-local-20261031.md)  | Linux CI preparation, measured locally        |

## manifest-report

| Record                                                                | What it holds                                                             |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| [Local Pinned Manifest Evidence](manifest-report/baseline-1183e3c.md) | The pinned manifest report at `1183e3c`, with one JSON artifact beside it |

[`@ceirean/domain`](../../packages/domain/README.md) cites this record for
manifest declaration inspection. It is the whole of the manifest-report plan's
output; no assessment closed that plan.

## readonly-hosted

Eight records, 2026-10-28 to 2026-10-30. The read-only hosted rehearsal
sequence, and the only place in this directory where consecutive records show a
run being attempted, failing, and succeeding.

| Record                                                                                                     | What it holds                               |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| [Read-Only Hosted Rehearsal Preflight](readonly-hosted/preflight-20261028.md)                              | The preflight before any rehearsal ran      |
| [Read-Only Hosted Rehearsal: 29 October 2026](readonly-hosted/rehearsal-20261029.md)                       | The rehearsal itself                        |
| [Private Readiness Follow-Up: 29 October 2026](readonly-hosted/private-readiness-20261029.md)              | A readiness follow-up the same day          |
| [Accepted-Replay Preflight: 29 October 2026](readonly-hosted/accepted-replay-preflight-20261029.md)        | The preflight for accepted-duplicate replay |
| [Accepted-Replay Attempt: 29 October 2026, 23:12 UTC](readonly-hosted/accepted-replay-20261029-231248.md)  | First attempt                               |
| [Scheduled Replay Preparation: 30 October 2026](readonly-hosted/scheduled-replay-20261030-0835.md)         | Preparation for the scheduled replay        |
| [Accepted-Replay Attempt: 30 October 2026, 07:55 UTC](readonly-hosted/accepted-replay-20261030-075551.md)  | Second attempt                              |
| [Accepted Replay Verified: 30 October 2026, 08:48 UTC](readonly-hosted/accepted-replay-20261030-084800.md) | Third attempt, verified                     |

Three plans cover this sequence and none of them closed with an assessment; the
records are the only account of it.

## local-github-ingress

Eight records and nineteen artifacts, 2026-10-21, the evidence behind
[Local GitHub Ingress Qualification](../assessments/local-github-ingress.md).
The largest subject here, and the only one with a nested `final-fix/`
subdirectory.

| Record                                                                                                  | What it holds                                                                 |
| ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| [Execution Decisions](local-github-ingress/execution-decisions.md)                                      | The decisions taken during execution                                          |
| [Task 7 Candidate Report](local-github-ingress/task-7-report.md)                                        | The Task 7 candidate                                                          |
| [Final Controller Rulings](local-github-ingress/controller-rulings.md)                                  | What the controller ruled                                                     |
| [Local GitHub Ingress Controller Closure](local-github-ingress/controller-closure.md)                   | Controller closure, cited by the assessment for its test and assertion counts |
| [Local GitHub Ingress Final Fix](local-github-ingress/final-fix/final-fix-report.md)                    | The final fix                                                                 |
| [Final Fix Disposition Ledger](local-github-ingress/final-fix/ledger.md)                                | How each finding in that fix was disposed of                                  |
| [First Live Rehearsal: Stopped On Operational Failure](local-github-ingress/live-rehearsal-20261021.md) | A live rehearsal that stopped rather than completing                          |
| [Second Live Rehearsal: Bounded Admission Passed](local-github-ingress/live-rehearsal-20261021-r2.md)   | The rehearsal that passed, within bounded admission                           |

The artifacts are source and tooling manifests, index JSON, six `.tar.gz`
archives and one `qualify.py`. They are the raw material the records cite, kept
so a claim can be checked rather than taken.

## Artifact-only directories

Two subject directories hold logs and nothing else. They are not records and
state no conclusions; the [offline GitHub command admission](../assessments/README.md#offline-github-command-admission)
assessments cite them.

| Directory                    | Holds   | Shape                                                                                                                                               |
| ---------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `github-admission-controls/` | 15 logs | Five controls — key, native, reject, revision and rollback — each with a RED, a green and a red-repeat run                                          |
| `github-admission-gates/`    | 11 logs | The install, check and diff-check logs, plus a typecheck and a test log for each of domain, engine, the admission probe and the compatibility probe |

The red-repeat run in each triple is what makes the first RED reproducible
rather than anecdotal.

## Top-level artifacts

Eight JSON files sit directly in this directory rather than in a subject.
Each is cited by exactly the record that produced it.

| Artifact                                                                                          | Cited by                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fallow-20261021.json`                                                                            | [Fallow Report-Only Audit](../assessments/fallow-20261021.md)                                                                                                                                            |
| `fallow-20261021-narrowed.json`                                                                   | [Internal Export Cleanup](../assessments/internal-export-cleanup-20261021.md)                                                                                                                            |
| `fallow-20261021-declarations.json`                                                               | [Unused Declaration Cleanup](../assessments/unused-declaration-cleanup-20261021.md)                                                                                                                      |
| `security-audit-20261021.json`                                                                    | [Dependabot Security Repair](../assessments/dependabot-security-20261021.md)                                                                                                                             |
| `github-admission-report.json`, `github-admission-review.json`, `github-admission-artifacts.json` | [Offline GitHub Admission Recovery](../assessments/github-admission-recovery.md)                                                                                                                         |
| `local-github-ingress.json`                                                                       | [Local GitHub Ingress Qualification](../assessments/local-github-ingress.md), its [runbook](../runbooks/local-github-ingress.md) and its [plan](../superpowers/plans/2026-10-20-local-github-ingress.md) |

## What none of this establishes

A record here says what happened on one revision, under the conditions it names.
It does not say the same thing would happen now, on another host, or at another
revision — and several say so explicitly. No record in this directory qualifies
a production run. The three readonly-hosted replay attempts show why that
caution is not decorative: the first two were aborted — one by an approval
control that demanded a further confirmation, one by a missed activation cutoff
— before the third was verified, against the same intent throughout.

Records are not edited once accepted. Where later work overtakes one, a new
dated record is added and the old one stands, as
[the documentation index](../README.md#superseding-a-record-rather-than-editing-it)
sets out.
