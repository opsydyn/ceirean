# flue-migration-tools

The tool surface a Flue agent uses to produce a migration patch, the confinement
around it, and the budget in front of its provider. Slices 1 and 2 of
[the Flue patch-generation design](../../docs/superpowers/specs/2026-11-23-flue-patch-generation-design.md),
and the offline half of slice 3: no credential, no provider, no spend.

Four tools over one checkout:

| Tool           | What it does                                            |
| -------------- | ------------------------------------------------------- |
| `read_file`    | One UTF-8 file, by a path relative to the checkout root |
| `write_file`   | Replaces one file under a writable prefix               |
| `search_files` | Lines containing a literal substring, bounded           |
| `run_check`    | One check the policy names, with its bounded output     |

## The boundary

[`src/policy.ts`](src/policy.ts) resolves every path and is the only thing that
decides what a tool may touch. It is deliberately stricter than "the resolved
path starts with the root":

- Only relative candidates are accepted. An absolute path is refused even when
  it names a file inside the root, because accepting one would mean trusting a
  prefix comparison on a string the agent composed.
- `Path.resolveWithin` refuses anything that leaves the root at any point,
  including a traversal that leaves and returns.
- A `.git` component is refused anywhere in a path. It is inside the root and
  would otherwise be readable, and writable under a writable prefix.
- `realPath` equality refuses a symlink at the leaf and at every ancestor, since
  `realPath` resolves the whole chain. This is what stops a link inside `src/`
  from reaching a file outside the checkout.
- Writable prefixes match by whole path component, so `src` admits `src/a.ts`
  and refuses `srcx/a.ts`.

`run_check` takes a name, never a command line: there is no shell, no argument
composition and no path lookup, and a check that is not in the policy is
refused. `search_files` takes a literal substring, never a pattern, because a
regular expression composed by a model is a denial-of-service surface and
nothing in the migration task needs one.

## Check output

Slice 1 discarded a check's output. An agent given only an exit code cannot tell
a lint failure from a test failure from a crash, and the pilot's real surface —
18 files rather than 7 — was discovered from checker output naming the files it
objected to. [ADR-0003](../../docs/decisions/0003-bounded-redacted-check-output.md)
decided to return it, bounded and redacted:

```
run_check -> { name, exitCode, timedOut, output: { stdout, stderr, omitted } }
```

That reopens a channel closed on purpose, so [`src/redact.ts`](src/redact.ts) is
a security module and [`tests/redact.test.ts`](tests/redact.test.ts) holds its
rules rather than examples of them. The order is fixed: decode, strip escapes,
remove secrets, rewrite paths, then bound — bounding first could cut a secret in
half and pass both halves through as ordinary text.

- **No absolute path reaches the agent.** A path under the root is rewritten
  relative to it, and anything else becomes `<path>`. Normalising before the
  comparison is what makes `<root>/../outside/secret.ts` land outside rather
  than being rewritten into a readable relative path.
- **The root never appears**, including on its own, where it becomes `.`.
- **Escape sequences and control characters are stripped.** A carriage return
  becomes a newline, so output that used it to overwrite a progress line arrives
  as two readable lines rather than one misleading one.
- **Decoding is lossy**, unlike `read_file`, which refuses invalid UTF-8 to
  protect file fidelity. A checker that emits odd bytes still says something.
- **Each line is bounded as well as the total**, and the total keeps the head and
  the tail with the dropped byte count between them.

A refusal reaching the agent carries a code and nothing else — no path, no root,
no errno. [`src/agent.ts`](src/agent.ts) narrows every failure to
`Refused: <code>`, which is what Flue serialises into the tool result the model
reads, so a refusal cannot be used to map the filesystem outside the checkout by
reading error text.

## The budget

[`src/ledger.ts`](src/ledger.ts) owns the hard stop that gap 3 of the design
required and [ADR-0004](../../docs/decisions/0004-model-budget-hard-stop.md)
decided: **$8 per run, $25 in total**, the total sized for one recorded attempt
rather than for running an organization. It is pure — no filesystem, no
provider — and it holds the price table, admits or refuses a call, and prices
what a completed call reported using.

[`src/metered.ts`](src/metered.ts) puts that decision in the call path. Every
provider call goes through `stream` or `streamSimple`, so wrapping those two is
what makes the cap a hard stop rather than a convention: a refusal returns
**before the inner provider is touched**, and every test for it asserts that the
provider's own call count never moved.

Three things follow from the decision rather than from convenience:

- **The check runs before the call, against that call's worst case.** Spend, plus
  the whole transcript at the dearer of the input and cache-write rates, plus
  `maxTokens` at the output rate. Checking afterwards would permit one call of
  overshoot and make the cap advisory. ADR-0004's body states this with the input
  rate alone; using the dearer of the two is stricter than that text, matches its
  stated intent, and can only ever refuse earlier. Its second amendment records
  the departure and what it costs in admitted calls.
- **`maxTokens` is a budget input, not a truncation setting.** It is the only
  bound on the unknown half of a call, so leaving it at a model's ceiling would
  empty the pre-call check of meaning.
- **A disagreement is a refusal, not a correction.** If the pinned table and the
  dependency's own catalog differ on a rate, one of them is wrong about what a
  token costs and the ledger cannot tell which — so it stops. Taking the lower
  figure would discard the only price check there is.

The table is pinned here rather than read from a dependency, which is the point:
on 2026-12-14 `pi-ai` 1.3.0's bundled OpenAI catalog still listed models OpenAI
no longer sells (`gpt-5.3-codex`, `gpt-5-mini`, `gpt-5-nano`) and was missing the
three newest it does (`gpt-6.1-terra`, `gpt-6.2-sol`, `gpt-6.3-astra`) —
including the one slice 3 will call. A pinned dependency moves silently on a
bump; this table does not move without a diff.

## What is checked, and by what

The Decision required the provider's reported `usage.cost` to be cross-checked
against the pinned table. **On this stack that check cannot exist**, and
ADR-0004's [third amendment](../../docs/decisions/0004-model-budget-hard-stop.md)
withdraws it: OpenAI reports token counts and no money, and `pi-ai` fills
`usage.cost` in by applying the rates on the model object — which this package
supplies from the table. The check compared the table against itself and agreed
because it could not disagree.

[`src/catalog.ts`](src/catalog.ts) is what replaced it, and the three checks now
divide like this:

| Check             | When            | On what                                                                                                      |
| ----------------- | --------------- | ------------------------------------------------------------------------------------------------------------ |
| `PriceMismatch`   | before the call | The pinned table against `pi-ai`'s bundled catalog — two readings of a price, neither derived from the other |
| `TierUnpriced`    | before the call | Whether the input is inside the range these rates were read for, `pricedUpTo`                                |
| `UsageUnreported` | after the call  | Whether the provider accounted for the call at all; an absent or all-zero usage halts the ledger             |

The charge itself is the pinned table applied to the provider's reported token
counts. The counts are the wire fact and the only part of a call's cost this
repository does not decide; the dollars are ours.

**What none of this checks is the invoice.** Nothing available offline can. That
is a reconciliation against OpenAI's own usage reporting, after the fact, by a
person — and it is not a hard stop, so it is not described as one here.

On 2026-12-14 the catalog carries three of the six pinned models and agrees with
all three to the cent; the other three are absent, which `tests/catalog.test.ts`
asserts rather than assumes. Absence is recorded, not refused: refusing it would
refuse the model this slice exists to call.

## What this does not qualify

- **Redaction is pattern matching, not entropy analysis.** It catches the
  credential shapes a checker is likely to echo — `ghp_`, `sk-`, `Bearer`, a PEM
  header, an environment assignment naming a key — and does not claim to catch
  an arbitrary secret. The real control is that the child's environment holds
  none: `PATH`, `LANG`, `LC_ALL` and `HOME` only, with `extendEnv: false`.
- **A secret straddling the capture ceiling can survive in halves.** Memory has
  to be bounded before anything can be redacted, so there are two bounds and
  only the output bound runs after redaction.
  [`src/capture.ts`](src/capture.ts) records why, and the ceiling is set where a
  check would have to be pathological to reach it.
- **A relative path that escapes is not rewritten.** `../outside/x` passes
  through, because it discloses no absolute structure. Only absolute paths are
  placed.
- **No model has been called.** The provider is `fauxProvider` and `env` is
  empty, so there is no credential to read and no provider that could reach the
  network. Every test scripts the model's turns. Nothing here measures whether
  an agent can actually produce a correct patch — that is slices 3 and 4, and
  each is its own approval gate.
- **The drift alarm is as good as the dependency, which is not very.** It
  catches a pinned price that disagrees with `pi-ai`'s catalog, and that is
  worth having because the two readings are independent. It catches nothing
  about a model the catalog does not carry, which today is half the table and
  includes `gpt-6.1-terra`. And both readings go stale the same way: a vendor
  price change makes the table wrong and leaves the alarm silent, because the
  bundled catalog is no fresher.
- **No offline check reaches the invoice.** The charge is this table applied to
  the provider's reported counts, so a run can be internally consistent to the
  cent and still disagree with what OpenAI billed. The only way to know is to
  read the vendor's own usage reporting afterwards. That is a person's job and
  is deliberately not dressed up as a control here.
- **The transcript estimate is not a tokenizer.** No tokenizer is available here,
  so `estimateTokens` walks the transcript, counts the characters in its keys and
  values, and divides by a deliberately low bytes-per-token figure. Every part of
  it errs upward, because a pre-call stop that under-counts its input can be
  crossed by the call it just admitted: the walk is depth-bounded, and a node
  past the bound is charged generously rather than skipped. That bound is also
  what makes the walk total — a structure that could not be serialized at all,
  and so could never reach a provider, still yields a number. The true figure
  arrives afterwards in the provider's reported usage, and that is what is
  charged. A model whose tokenizer is far denser than this estimate would be
  refused earlier than it needs to be, never later.
- **The budget can be declined, and saying so is mandatory.** `openMigrationAgent`
  requires `budget`, and `BudgetChoice.Unmetered()` removes the cap entirely. It
  is sound only where nothing can be spent — faux provider, empty environment,
  every turn scripted — which is what the tool-surface tests are. It is a tagged
  choice rather than an optional field precisely so that there is no default: a
  cap lost by forgetting an argument would not be a hard stop, and `Unmetered` is
  a constructor a reviewer can grep for.
- **The table carries one tier per model.** OpenAI's long-context rates begin
  above 272K input tokens and are not in it, so a run that crosses that boundary
  reconciles as a `PriceMismatch` and stops. That is intended: the table no
  longer describes the price.
- **A price is as current as the day it was read.** Each entry records when and
  against what it was verified. Nothing re-checks them, and a vendor price change
  makes this table wrong in exactly the way it was written to catch in `pi-ai`.
- **Confinement is checked, not isolated.** The window between a resolution and
  the caller's own open is not closed. A process that can replace a component of
  a path between the two can still redirect it; closing that needs `openat` with
  `O_NOFOLLOW` per component, which this runtime does not expose. The checkout
  is assumed not to be concurrently writable by another writer.
- **`search_files` is bounded, not cheap.** At worst it reads 2048 entries at
  `readMaximum` bytes each, one at a time. The bound is on the work, not on the
  cost.
- **No sandbox.** These tools run in the test process against a temporary
  directory. Placing them behind `MigrationSandboxDriver` is a later slice;
  `TIMEOUT_EXIT_CODE` is duplicated here so the two agree when that happens.

## Checks

```sh
moon run flue-migration-tools:policy      # Confinement properties
moon run flue-migration-tools:redact      # The redaction rules, adversarially
moon run flue-migration-tools:tools       # The four tools and their bounds
moon run flue-migration-tools:agent       # The tools as a Flue agent reaches them
moon run flue-migration-tools:ledger      # The budget's arithmetic and refusals
moon run flue-migration-tools:budget      # The budget as an agent meets it
moon run flue-migration-tools:test        # All six
```

`tests/checkout.ts` builds the fixture checkout and `tests/run.ts` is the one
place an effect is executed. Both are named in `oxlint.config.ts`:
`tests/checkout.ts` owns this package's Node filesystem access, as
`probes/bun-effect-flue/tests/process.ts` does for its own.
