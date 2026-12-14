# Qualification Engine

`@ceirean/engine` is the application layer between the pure rules in
[`@ceirean/domain`](../domain/README.md) and the adapters that touch GitHub,
SQLite, a sandbox or a model. It sequences use cases, applies domain decisions
and enforces the execution contract;
[ADR-0001](../../docs/decisions/0001-adopt-effect-and-domain-boundaries.md) is
where that division was decided and why.

What it owns is the shape of a dependency, not its implementation. Every
capability a use case needs is an Effect `Context.Service` declared here — the
run repository, the candidate verifier, the command and live inboxes, the live
authority, the migration sandbox, the sandbox verifier, the worker journal, the
worker mechanism and the worker lifecycle among them — and not one of them is
implemented here. Service factories are pure constructions over a driver the
caller supplies, so a use case can be exercised against an in-memory driver, as
`tests/memory-repository.ts` and `tests/memory-command-inbox.ts` do.

The coordinator is also where the invariants a single decision cannot hold are
held: attempt generations, deadlines, spend reservations and repair counts
survive a restart rather than resetting with it, and a late result from a
superseded attempt cannot advance a run. Worker lifecycle is a state machine
under XState's Effect adapter, per
[ADR-0002](../../docs/decisions/0002-adopt-xstate-effect-for-worker-lifecycle.md).

## What it does not own

No live implementation of any port it declares, and no composition root. There
is deliberately no `src/adapters/` here, though
[ADR-0001](../../docs/decisions/0001-adopt-effect-and-domain-boundaries.md)
proposed one: the transports live in
[`@ceirean/github-adapter`](../github-adapter/README.md),
[`@ceirean/migration-storage`](../migration-storage/README.md) and
[`@ceirean/infrastructure`](../infrastructure/README.md), and the live Layers
are assembled by [`apps/github-ingress`](../../apps/github-ingress/README.md) at
its own composition root, never by a helper in here. The engine's only
dependencies are the domain, `effect` and XState.

It does not decide run completion from an agent's report, write Flue's storage,
or treat interruption as evidence of cleanup. A hard kill runs no finalizer, so
restart reconciliation is the mechanism and the ledger is authoritative — not an
Effect fiber and not a transcript.

Nothing here is deployed or scheduled. The operator CLI and the probes compose
it; no hosted process does.

## Tests

```sh
moon run engine:test
moon run engine:typecheck
```

Offline, against in-memory drivers and fake ports, with no credential, database
file, container or model call. `tests/xstate-compatibility.test.ts` exercises the
`@xstate/effect` primitives the lifecycle is built on directly, so an alpha that
changes them fails here rather than inside the machine.

## Records

| Area                                    | Measured in                                                                    |
| --------------------------------------- | ------------------------------------------------------------------------------ |
| Run coordinator and qualification races | [Qualification Gate](../../docs/assessments/qualification-gate.md)             |
| Worker lifecycle machine and journal    | [Worker Lifecycle](../../docs/assessments/worker-lifecycle.md)                 |
| Command inbox contract                  | [In-Memory Command Admission](../../docs/assessments/github-inbox-contract.md) |
| Migration ledger policy and recovery    | [Native Migration Ledger](../../docs/assessments/native-migration-ledger.md)   |
| Bounded, redacted verifier output       | [ADR-0003](../../docs/decisions/0003-bounded-redacted-check-output.md)         |

Each states its own limits. None of them qualifies a production run.
