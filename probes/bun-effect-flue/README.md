# Bun, Effect And Flue Compatibility Probe

The first Moon project in this repository, and the question it was built to
answer is whether the three runtimes this service is made of can be composed at
all: Effect 4 for orchestration, Flue for agent reasoning, Bun as the controller.
[ADR-0001](../../docs/decisions/0001-adopt-effect-and-domain-boundaries.md)
required that probe before any service code was written, which is why this
directory predates `packages/`.

Its Moon project is named `probe`, not `bun-effect-flue`, because it was the
only one when it was created.

Four things are exercised, each as its own task: pure run decisions under Bun; a
real Flue tool loop bridged into one Effect Layer and runtime; recovery of a
committed receipt after the writer is killed with `SIGKILL`; and cancellation,
where an aborted read must reach a distinct aborted settlement and late work must
not advance a cancelled fixture. The provider throughout is `pi-ai`'s faux
provider with an explicit faux-only provider list, so the loop is real and the
model is not.

```sh
moon run probe:test          # all of it
moon run probe:domain        # pure decisions
moon run probe:flue          # the Flue/Effect bridge
moon run probe:restart       # same-host SIGKILL recovery
moon run probe:cancellation  # abort propagation
moon run probe:report        # the report validator
moon run probe:typecheck
```

Every task is uncached with retries disabled, and tests run with
`--no-env-file --no-install`. Application state uses its own `bun:sqlite` file;
Flue uses its unmodified published SQLite adapter in a different one. Neither
process reads the other's tables, and no test claims one transaction spans both.

`skipLibCheck: true` is set in this project's `tsconfig.json` only, for the
published declaration errors three dependencies reproduce from a single Flue
import. `strict` stays on for every source and test file here. That setting is
not a claim that the vendor declarations are clean — the opposite, and
[the assessment](../../docs/assessments/bun-effect-flue-compatibility.md) names
each error.

## What it does not establish

No real provider call was ever made from here, and `productionQualification` in
its report is always false however many phases pass. Real cancellation against a
provider, Docker, actual worker cleanup, host-loss recovery, active-job crash
recovery, production budget transactions, consumer migrations and publication are
all recorded as `not_run` rather than quietly omitted.

The report validator classifies the evidence it is given. It is not an authority
on whether that evidence is true.

Environment hygiene here — `env -i`, an empty Flue environment, a fresh 0700
temporary directory per process test — is hygiene, not a sandbox against hostile
code, and the cleanup claims cover the children the tests explicitly awaited
rather than an independent scan of the host process table.

## Record

[Bun Effect Flue Compatibility](../../docs/assessments/bun-effect-flue-compatibility.md)
holds the pinned cohort, the exact commands and exits, the four phase results and
the full exclusion list. Its historical lockfile digest and project count
describe that checkpoint, not the current worktree;
[Quality Tooling](../../docs/assessments/code-quality-tooling.md) carries the
current gate identity.
