# Offline GitHub Admission Probe

The first place the domain, the engine and the GitHub adapter are composed
together against a real dependency rather than a fake. It admits one command —
`/ceirean assess` on an issue comment — through `@flue/github`'s webhook surface,
decides it with the engine's command inbox, and records the decision in a
`bun:sqlite` inbox, so that the admission contract is tested as a whole and not
three units that each pass alone.

Nothing is served. No port is bound, no GitHub App is installed and no delivery
is ever received: the tests construct a signed `Request` and call the handler in
process. Signature verification is real — a tampered body is refused — but the
secret is a fixture.

```sh
moon run github-admission:test
moon run github-admission:typecheck
```

The cases worth knowing about are the two loss windows, because they are what a
single-process test cannot reach. In the committed-loss case the child is killed
after the native commit and before it replies; a fresh process must reopen the
same file, without being handed authority again, and return the original decision
identity as a historical `Duplicate` — including when the delivery is replayed
under a new delivery ID. In the uncommitted-loss case the child is killed inside
the transaction, after an insert; a fresh connection must see no partial decision
and no transport receipt. Process exit alone does not establish either, so the
parent confirms the kill.

## The dependency gate, which was refused first

The original attempt to admit `@flue/github@2.3.0` and its cohort unmodified was
**rejected**, and
[that record stands unchanged](../../docs/assessments/github-admission.md). What
runs today runs under an owner-approved repair: two declaration-only patches in
[`patches/`](../../patches/) and an explicitly installed optional peer, recorded
in [Compatibility Repair](../../docs/assessments/github-admission-repair.md) and
since upgraded by
[the security repair](../../docs/assessments/dependabot-security-20261021.md).
Strict checking was kept; the declarations were repaired rather than the checks
relaxed. That approval covers exactly those patches and nothing wider.

## What it does not establish

Not a hosted service, not an API, and not evidence that Ceirean may accept a real
delivery. There is no real repository, no real installation, no credential, no
model call, no container and no publication here. Admission is as far as it goes:
deciding that a command was validly asked for is not deciding that the work it
asks for may run.

The recovery evidence is same-host only. A killed process on one machine is not
host-loss recovery, and no test here claims otherwise.

## Records

| What                              | Where                                                                               |
| --------------------------------- | ----------------------------------------------------------------------------------- |
| Original dependency gate, refused | [GitHub Admission Compatibility](../../docs/assessments/github-admission.md)        |
| Approved declaration repair       | [Compatibility Repair](../../docs/assessments/github-admission-repair.md)           |
| Native SQLite inbox               | [GitHub SQLite Inbox](../../docs/assessments/github-sqlite-inbox.md)                |
| Signed ingress bridge             | [Bounded Verified Ingress](../../docs/assessments/github-verified-ingress.md)       |
| Restart and loss-window recovery  | [Offline Admission Recovery](../../docs/assessments/github-admission-recovery.md)   |
| Independent whole-branch review   | [Task 6 And Whole-Branch Review](../../docs/assessments/github-admission-review.md) |

The [plan](../../docs/superpowers/plans/2026-10-20-github-admission.md) these
tasks came from, and
[its design](../../docs/superpowers/specs/2026-10-20-github-admission-design.md),
state the boundary each task was approved within.
