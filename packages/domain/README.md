# Upgrade Management Domain

`@ceirean/domain` holds the rules this service decides by, and nothing it decides
with: whether a run may qualify, whether a command may be admitted, what a replay
profile and a set of manifests amount to. One bounded context — Upgrade
Management — with `UpgradeRun` as its aggregate root, as
[ADR-0001](../../docs/decisions/0001-adopt-effect-and-domain-boundaries.md)
requires. Validated identities and digests, immutable state, commands, past-tense
facts and typed rejections live here, together with the decision functions over
them.

A decision takes state, a command and explicit validated facts, and returns new
state with facts or a rejection. It performs no I/O, executes no Effect, and
reads neither a clock nor the process environment: time arrives as a decoded
`ClockReading` supplied by the caller. The package imports `effect` and nothing
else, which is a property you can check rather than a claim to believe:

```sh
grep -rhoE "from '[^.][^']*'" packages/domain/src | sort -u
```

Effect Schema, Data and Result describe this data; they do not make the
decisions effectful.

## What it does not own

No ports, no layers, no runtime, no persistence, no transport and no retry
policy. Those belong to [`@ceirean/engine`](../engine/README.md) and the
adapters behind it, so that a rule can be tested without a database, a container
or a model.

The split is load-bearing in one direction in particular. A decision here sees
one run, so it cannot enforce anything global: cross-run spending reservations
and admission deduplication require atomic ledger transactions, and an aggregate
decision or an eventually consistent report is not a substitute for one. Refusals
such as `BudgetExceeded` and `CandidateDigestMismatch` are stated here and must
not be fed into an operational retry loop by whatever calls them.

Nothing in this package proves a run is safe to execute. It decides what the
supplied evidence permits; whether that evidence is truthful is the verifier's
question, not this one's.

## Tests

```sh
moon run domain:test
moon run domain:typecheck
```

Rules and their generated properties run offline, with no credential, database,
container or model. `tests/properties.ts` holds the shared harness that turns a
failed generated case into a named law failure with its seed, so a counterexample
can be replayed rather than guessed at.

## Records

| Area                                         | Measured in                                                                       |
| -------------------------------------------- | --------------------------------------------------------------------------------- |
| Run state, verification, qualification races | [Qualification Gate](../../docs/assessments/qualification-gate.md)                |
| Worker operation and custody evidence        | [Worker Lifecycle](../../docs/assessments/worker-lifecycle.md)                    |
| Command admission policy                     | [Pure GitHub Command Policy](../../docs/assessments/github-command-policy.md)     |
| Live admission policy and leases             | [Local GitHub Ingress](../../docs/assessments/local-github-ingress.md)            |
| Replay profile and inspection                | [FoldKit Replay Profile](../../docs/assessments/foldkit-replay-profile.md)        |
| Manifest declaration inspection              | [Pinned baseline report](../../docs/evidence/manifest-report/baseline-1183e3c.md) |

Each record states what it measured and what it does not qualify. None of them
establishes production qualification.
