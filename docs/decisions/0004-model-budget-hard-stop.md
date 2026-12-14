---
status: accepted
date: 2026-12-13
decision-makers: Project owner
---

# ADR-0004 Enforce the model budget as a pre-call hard stop in dollars

## Context

Gap 3 of
[the Flue design](../superpowers/specs/2026-11-23-flue-patch-generation-design.md)
is unresolved and blocks slice 3:

> A budget has to be set as a number with a hard stop, per run and in total,
> before any provider call, and the run has to refuse rather than exceed it.

Nothing in the repository spends money yet. Slices 1 and 2 ran against the faux
provider with no key, so their cost was zero by construction. Slice 3 opens the
first provider call, and the number has to exist before it does.

The figure was derived from the recorded pilot rather than estimated. The
[migration pilot](../evidence/foldkit-pilot/migration-pilot-20261121.md) took the
FoldKit `0.170.0` → `0.171.0` upgrade to green in four rounds across 18 files and
52 changed lines, with one maintainer decision. Measuring the surface that pilot
actually read — 36 manifests, 6 `SKILL.md` files, five READMEs, `CLAUDE.md`,
`tools/check-skills.ts` and the promo generators — gives 249,841 bytes, about
71,400 tokens, with context peaking near 100,000 across roughly 85 calls.

Three findings from that modelling changed the shape of the mechanism, not just
the number. All were measured on 2026-11-24.

**Cost per call, not per run.** Modelling the prompt cache as all-hit or all-miss
produces a bracket of $3.40 to $19.17 and tells you nothing. Each call's prefix
is already cached by the previous call, so the run pays cache-read on the
transcript and full price only on the delta just appended; a TTL expiry re-reads
and re-writes the prefix **once**, not on every later call. Modelled per call,
one attempt is **$4.52** on `claude-opus-5-5`, and $19.37 only if caching fails
entirely. An earlier recommendation of $20 per run was quoting the ceiling and
then budgeting for it, which makes a cap permission rather than protection.

**Whether caching survives the run is unmeasured.** The pilot's four check runs
took 2s, 1m27s, 2m06s and 7m38s. The default prompt-cache TTL is five minutes, so
the last one goes cold. `Usage` in `@earendil-works/pi-ai` exposes a
`cacheWrite1h` split, so longer retention is expressible, but nothing here has
measured it. This is the first thing slice 3 should capture.

**No repository in the organization models above the cap.** Measuring all 26
active Opsydyn repositories through the GitHub trees API on 2026-11-24 — manifest
count, `SKILL.md` count and README bytes — and scaling the pilot anchor across
them puts the mean attempt at $2.23 and the most expensive repository,
`extremely-hardcore`, at $4.66. FoldKit is near the top of the organization, not
typical of it. That scaling is an **estimate from a single measured run**: the
call-count exponent and the 12% prose fraction are modelled, not observed, and
the table could be wrong by a factor of two in either direction.

## Decision

**$8 per run. $25 in total. The total is sized for slice 4 alone** — one recorded
attempt plus retries — **and not for running the organization.**

The cap is enforced **before** each call, against that call's worst case:

```
spent + (context × input price) + (max_tokens × output price) ≤ cap
```

If the sum crosses the cap the run refuses without calling. Checking after the
response arrives permits one call's worth of overshoot, which at a 128,000
`max_tokens` ceiling is $2.96 on `claude-opus-5-5` — the cap would be advisory.

This makes `max_tokens` part of the budget mechanism rather than a truncation
setting, because it is what bounds the unknown half of each call.

Enforcement runs against **a price table pinned in this repository**, not against
prices read from a dependency. `pi-ai` 1.3.0's bundled Anthropic catalog was
checked against the authoritative table on 2026-11-24 and matched exactly, but it
is a snapshot inside a pinned dependency and a bump moves it silently. The
provider's reported `usage.cost` is cross-checked against our table on every
call, and **a mismatch is a refusal**, not a correction: if the two disagree, the
ledger does not know what the run is spending.

$8 is headroom over the worst modelled repository in the organization, not a
forecast of a typical run. A healthy attempt should cost about half of it.

## Alternatives

| Option                          | Benefit                                                 | Tradeoff / disposition                                                                                                                             |
| ------------------------------- | ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dollar cap, pre-call worst case | Expresses the real constraint; cannot be overshot       | Depends on a price table we must keep correct. **Selected.**                                                                                       |
| Token cap                       | No price table; provider-independent                    | Cannot express a 5× input/output price gap, so it either starves input or lets output run. Rejected.                                               |
| Post-call accounting            | Simplest; uses reported usage directly                  | Permits one call of overshoot, up to $2.96. Advisory, not a hard stop. Fails gap 3 as written.                                                     |
| Provider-side spend limits      | Enforced outside our code, so our bugs cannot defeat it | Per key, not per run; cannot refuse a single call; no refusal path to test offline. Useful as a backstop, not as the mechanism. Remains available. |

## Constraints

- The refusal path is built and tested **before** the spending path. A cap whose
  refusal has never fired is not evidence of anything.
- The cap is checked before the call, never after. Reported usage is for
  reconciliation and for the cross-check, not for admission.
- A price-table mismatch refuses the run. It is not resolved by trusting
  whichever number is lower.
- `max_tokens` is set deliberately per call and counted at the output price. It
  is not left at the model's ceiling.
- No cap is raised, and no check is relaxed, to let a run finish. A run that hits
  the cap has produced evidence; it has not failed to.
- This records a number and a mechanism. It approves no key, no provider call, no
  container and no repository write. Each of those stays its own gate.

## Implementation Impact

Slice 3 of the Flue design, in `probes/flue-migration-tools`:

1. A ledger owning the price table, the pre-call check and the refusal, with the
   refusal tested first and offline.
2. The `usage.cost` cross-check, with a mismatch asserted to refuse.
3. `max_tokens` threaded as a budget input rather than a client default.
4. One recorded provider call under the cap, capturing cache behaviour across a
   check long enough to cross the five-minute TTL — the open question above.
5. The package README's recorded limits updated: gap 3 is closed, and what the
   cap does not promise is written down.

Which model takes that first call is **not decided here** and remains open:
`claude-opus-5-5` at about $4.52 an attempt, or `gpt-5-mini` at about $0.36.
Slice 3's call is cents on either, so the choice belongs with slice 4.

## Consequences And Revisit

The project gains a hard stop before it gains a key, which is the right order,
and a price table it must now keep correct. A dependency bump that moves provider
prices is from now on a budget change.

**The $25 total does not cover running the organization.** One sweep of all 26
active repositories models at $58.06 on `claude-opus-5-5`, $29.03 on
`claude-sonnet-5-5` and $4.59 on `gpt-5-mini`, so this total stops a sweep around
the eleventh repository. That is deliberate: the total is sized for slice 4.
Sweeps need their own number and their own decision, and the per-run cap is the
wrong instrument for that question.

The dominant cost is failure, not success: a sweep in which 30% of runs burn the
cap without landing a patch spends more on refusals than the successful runs cost
in total. Nothing here measures that hit rate; the pilot recorded one repository
reaching green, not a rate.

Revisit when slice 4 reports a measured run. If the actual cost lands far from
$4.52, the number moves on evidence rather than on comfort — and the
organization-wide table above, which rests on one measured run, should be
re-derived before anyone plans a sweep from it.

## Amendment 2026-12-14: provider and model

The provider is **OpenAI**, against credits the project already holds, and the
model for slice 4's recorded attempt is **`gpt-6.1-terra`**. The owner decided
both on 2026-12-14. The body above stands as accepted; this records what it left
open and corrects one figure in it.

Holding our own OpenAI credits implies the **direct-key boundary** rather than
the Cloudflare AI Gateway — the narrower of the two the design put, since the
gateway path would pull in Cloudflare credentials. That boundary is still its own
gate and the key is still unapproved; nothing here changes that, and no
credential enters a repository process.

**Correction.** `gpt-5-mini`, quoted at about $0.36 an attempt in Implementation
Impact above, **does not exist**. Nor do `gpt-5.3-codex`, `gpt-5-nano`, `gpt-5`
or `gpt-5-pro`. OpenAI's catalog, read on 2026-12-14, runs GPT-6 (Astra, Sol,
Terra, Luna) with a 5.6/5.5/5.4/5.2 tail; `pi-ai` 1.3.0's pinned `openai.json` is
a full generation behind it. The $0.36 figure should be disregarded.

That is this ADR's own mechanism earning its place, one commit after it was
written: the price table must be built from prices verified against the vendor,
never from the pinned catalog, and the divergence was found before the first call
rather than after an invoice.

Prices for `gpt-6.1-terra`, verified at `developers.openai.com/api/docs/pricing`
on 2026-12-14, per million tokens at standard speed and short context — the long
tier begins above 272K input, and the run peaks near 100K:

| input | output | cached input | 30m write | 12h write |
| ----- | ------ | ------------ | --------- | --------- |
| $1.00 | $5.00  | $0.05        | $1.25     | $2.50     |

One modelled attempt is **$0.95**, which is 8.4× headroom under the $8 per-run
cap and makes the $25 total about 26 attempts. The cap is unchanged: it was
derived from the work, and cheaper tokens are not a reason to move it.

**The cold break does not arise on OpenAI.** Their shortest cache-write retention
is 30 minutes, which already outlasts the pilot's longest check at 7m38s, and a
12-hour tier exists. The single TTL expiry the Anthropic figure budgets for is an
Anthropic artifact of its five-minute default, not a property of the run. This
corrects an earlier reading that long cache retention was Anthropic-only.

**What this model is not positioned for.** OpenAI's model-selection guidance puts
`gpt-6.1-terra` at visual reasoning, computer use and "focused fixes you can
verify". For "fixing bugs and adding features in an existing codebase", and for
multistep work needing testing and revision along the way, it names `gpt-6.2-sol`
instead, at $1.90 an attempt. The pilot is the second shape, not the first. The
owner chose Terra with that on the record.

So if slice 4 fails, **the model is the first variable to change, to
`gpt-6.2-sol`, before anything is concluded about the harness** — particularly if
it fails the pilot's acceptance contract by choosing a compatibility policy at
round 4's judgement call instead of stopping to ask. A cheap model failing that
test would say nothing about the tools, and recording it as a harness result
would be wrong.

## Amendment 2026-12-14: the worst case prices context at the dearer rate

The Decision above states the pre-call check with the input price alone. The
implementation, merged as `2cfcd6f`, prices every context token at **the dearer
of the input and cache-write rates**:

```
spent + (context × max(input price, cache-write price)) + (max_tokens × output price) ≤ cap
```

This is stricter than the text above and is what
[`src/ledger.ts`](../../probes/flue-migration-tools/src/ledger.ts) enforces. The
body stands as accepted; this records where the code is deliberately tighter than
it and why.

**Why.** Before a call, nothing about cache state is known — whether the prefix
will hit the cache, be written to it, or be charged at base. On every model in
the pinned table the cache-write rate is the dearest of the three, so pricing
context at `cacheRead`, or at `input`, is an optimistic guess that a cache miss
turns into an overshoot. "That call's worst case" is the Decision's own wording,
and the worst case is the write. A token is never charged at both the input and
the write rate at once, so the bound is `max`, not a sum.

**What it changes on `gpt-6.1-terra`**, at the pilot's measured peak context of
100,747 tokens and an 8,192 output ceiling:

|                           | as written above | as implemented | difference |
| ------------------------- | ---------------- | -------------- | ---------- |
| context term              | $0.100747        | $0.125934      | +25.0%     |
| whole call ceiling        | $0.141707        | $0.166894      | +17.8%     |
| calls admitted per $8 run | 56               | 47             | −16.1%     |

**Correction to the phrasing used while this was built.** The commit and the
probe's README described the written form as understating "a call's ceiling by
25%". The 25% is the **context term**. The whole-call ceiling at this
context-and-output mix is understated by **17.8%**, because the output term is
unaffected. Both figures are above; the 25% figure alone should not be quoted
for the ceiling.

**What it does not change.** The caps stay at $8 and $25 — they were derived from
the work, and a stricter admission test is not a reason to move them. The $0.95
modelled attempt in the amendment above is also unchanged: it estimates what an
attempt actually costs, which is settled afterwards from the provider's reported
usage, not from this ceiling. What changes is only how early the run refuses: a
worst-case $8 run now stops at 47 calls having spent $7.84, where the written
form would have admitted 56.

A stricter pre-call bound can only ever refuse **earlier**, never later, so it
cannot permit the overshoot this decision exists to prevent. That asymmetry is
why the implementation was allowed to lead the text rather than wait for it.

## Amendment 2026-12-14: the cost cross-check cannot exist, and what replaces it

The Decision above requires that enforcement run "against a price table pinned in
this repository, with the provider's reported `usage.cost` cross-checked against
it and a mismatch treated as a refusal". **On this stack that check cannot
exist.** It was built as `2cfcd6f` and it was vacuous. This amendment withdraws
it and records the three checks that replace it.

**Why it cannot exist.** OpenAI's API reports token counts and no money at all.
Checked in `@earendil-works/pi-ai` 1.3.0, the library this probe calls through:

- `dist/api/openai-responses-shared.js` builds `usage` with
  `cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 }` and then
  calls `calculateCost(model, output.usage)` unconditionally. Nothing in the
  OpenAI path reads a cost from the wire; a search for one finds none.
- `dist/models.js` `calculateCost` computes those figures from `model.cost` —
  the rates carried on the model object handed to the call.

The probe supplies those rates from the pinned table, because that is what
pinning them means. So `usage.cost` was this repository's own table applied to
the provider's token counts, and the cross-check compared the table against a
number computed from the table. It agreed because it could not disagree. Letting
pi-ai resolve the rates from its own bundled catalog instead does not rescue it:
`gpt-6.1-terra` is not in that catalog, which is the reason the table is pinned.

**The 25% error in the second amendment was arithmetic in a record. This one is a
control described in a decision that was never capable of running.** It is worth
naming the difference, because a green check is more dangerous than a wrong
number: nothing about the run would have looked unhealthy.

### What replaces it

Three checks, two of them before the call rather than after it.

1. **The pinned table against the dependency's own catalog**, in
   [`src/catalog.ts`](../../probes/flue-migration-tools/src/catalog.ts), checked
   before each call and refusing `PriceMismatch` on a disagreement. This is the
   only comparison available offline between two _independent_ readings of a
   price: ours, read from the vendor's published figures on a recorded date, and
   pi-ai's, generated into its bundled catalog. Neither is computed from the
   other. A disagreement means one of the two is wrong and the ledger cannot
   tell which, which is the stance the Decision took on a price disagreement and
   the stance kept here. On 2026-12-14 the three models the catalog carries —
   `gpt-6-luna`, `claude-opus-5-5`, `claude-sonnet-5-5` — agree with the table
   to the cent, and the three it does not carry read as absent, which is
   recorded rather than refused: refusing absence would refuse the model slice 3
   exists to call.
2. **The tier boundary, before the call.** Each table entry now carries
   `pricedUpTo`, the largest input its rates were read for, and a call whose
   input would cross it is refused as `TierUnpriced`. This is the one thing the
   withdrawn check was genuinely needed for — OpenAI's long-context tier begins
   above 272K input tokens and the table carries one tier per model — and it is
   better placed: a refusal before the call costs nothing, where a post-call
   comparison could only have reported the overcharge after paying it.
3. **The charge is the table applied to the provider's reported token counts.**
   The counts are the wire fact and the only part of a call's cost this
   repository does not decide; the dollars are ours. A reported usage that is
   absent, **or all zeros**, is refused as `UsageUnreported` and halts the
   ledger.

The all-zeros case was found while making this change, and it was a real hole
rather than a hypothetical one: pi-ai builds an error response with a zeroed
usage, so a call that failed mid-stream — having reached the provider, and
possibly been billed — would have been charged $0 and let the run continue. A
run of failures would have been free to the cap that exists to see it. A call
that sent a transcript cannot have read no tokens, so a zeroed input is no usage
report.

### What is deliberately not claimed

**Nothing here checks what the vendor actually billed.** Nothing available
offline can. That is an out-of-band reconciliation against OpenAI's own usage
reporting, after the fact, and it is not a hard stop and must not be described
as one. The honest division is: the caps are enforced against this repository's
own verified prices, before each call; the dependency corroborates those prices
where it carries them; and the invoice is checked by a person afterwards.

### What does not change

The caps stay at $8 and $25. The pre-call hard stop is untouched — it computes a
worst case from the pinned table and refuses before the provider is reached, and
nothing in the withdrawn check ever fed it. The $0.95 modelled attempt is
unchanged. What changes is a claim this decision made about a check, and the
probe's README, which described reconciliation as proving something it did not.

### Correction to the staleness claim

The second amendment and the probe's README described pi-ai 1.3.0's bundled
OpenAI catalog as "a full generation stale". Read directly while making this
change, it is narrower than that and the narrower statement is the one to quote:
it still lists models OpenAI no longer sells (`gpt-5.3-codex`, `gpt-5-mini`,
`gpt-5-nano`) and is missing the three newest it does
(`gpt-6.1-terra`, `gpt-6.2-sol`, `gpt-6.3-astra`), including the one slice 3
will call — but it does carry the `gpt-6` family, at prices that match this
table wherever the two overlap. The case for pinning is unchanged; the
description of what was wrong with the dependency is now accurate.
