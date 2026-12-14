import type { Usage } from '@earendil-works/pi-ai';
import { Data, Match, Result } from 'effect';

/**
 * The budget hard stop required by gap 3 of the Flue design and decided in
 * [ADR-0004](../../../docs/decisions/0004-model-budget-hard-stop.md).
 *
 * This module is pure: no filesystem, no platform, no provider. It owns the
 * price table, decides whether a call may be made before it is made, and
 * reconciles what the provider says it cost against what this table says it
 * should have cost. Nothing here calls a model. The refusal path exists and is
 * tested before any spending path, which is the ADR's first constraint.
 */

export class BudgetRefused extends Data.TaggedError('BudgetRefused')<{
  readonly code:
    /** This call's worst case would carry the run past its per-run cap. */
    | 'PerRunExceeded'
    /** This call's worst case would carry the total past the total cap. */
    | 'TotalExceeded'
    /** No pinned price for this model, so its cost cannot be bounded. */
    | 'UnknownModel'
    /** The provider's reported cost disagrees with the pinned table. */
    | 'PriceMismatch'
    /** The provider reported tokens but priced them at nothing. */
    | 'CostUnpriced'
    /** The provider reported no usage, so the run cannot be accounted for. */
    | 'UsageUnreported';
}> {}

/** Dollars per million tokens. */
export type TokenRates = Readonly<{
  input: number;
  output: number;
  cacheRead: number;
  /**
   * Writing the prefix into the cache, at the provider's *shortest* paid
   * retention — Anthropic's default window, OpenAI's 30-minute tier. pi-ai
   * models retention as `short` / `long` and the provider maps it, so a longer
   * retention is a different rate this table does not carry.
   */
  cacheWrite: number;
}>;

export type PricedModel = Readonly<{
  rates: TokenRates;
  /** When these rates were last read from the vendor's own published prices. */
  verifiedOn: string;
  source: string;
}>;

/** Where each rate below was read from. */
const SOURCE = {
  openai: 'developers.openai.com/api/docs/pricing',
  anthropic: 'the authoritative Claude pricing table',
} as const;

/**
 * Prices pinned here rather than read from a dependency, which is the whole
 * point: `pi-ai` 1.3.0 bundles its own catalogs, and on 2026-12-14 its OpenAI
 * catalog was a full generation stale — it still listed `gpt-5.3-codex`,
 * `gpt-5-mini` and `gpt-5-nano`, none of which OpenAI sells. A pinned
 * dependency moves silently on a bump; this table does not move without a diff.
 *
 * OpenAI rates are standard speed at short context. Their long-context tier
 * begins above 272K input tokens, which this table does not carry, so a run
 * that crosses it reconciles as a `PriceMismatch` rather than being silently
 * priced wrong. That is the intended behaviour: the table no longer describes
 * the price, so the ledger stops.
 */
export const PRICE_TABLE: Readonly<Record<string, PricedModel>> = {
  'openai/gpt-6.1-terra': {
    rates: { input: 1, output: 5, cacheRead: 0.05, cacheWrite: 1.25 },
    verifiedOn: '2026-12-14',
    source: SOURCE.openai,
  },
  'openai/gpt-6.2-sol': {
    rates: { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
    verifiedOn: '2026-12-14',
    source: SOURCE.openai,
  },
  'openai/gpt-6.3-astra': {
    rates: { input: 8, output: 40, cacheRead: 0.4, cacheWrite: 10 },
    verifiedOn: '2026-12-14',
    source: SOURCE.openai,
  },
  'openai/gpt-6-luna': {
    rates: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
    verifiedOn: '2026-12-14',
    source: SOURCE.openai,
  },
  'anthropic/claude-opus-5-5': {
    rates: { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
    verifiedOn: '2026-11-24',
    source: SOURCE.anthropic,
  },
  'anthropic/claude-sonnet-5-5': {
    rates: { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
    verifiedOn: '2026-11-24',
    source: SOURCE.anthropic,
  },
};

export type Budget = Readonly<{
  /** Dollars this one run may spend. */
  perRun: number;
  /** Dollars every run may spend between them. */
  total: number;
  /**
   * The output ceiling counted against the budget on every call. It is a budget
   * input, not a truncation setting: it is the only bound on the unknown half of
   * a call's cost, so leaving it at a model's ceiling would make the pre-call
   * check meaningless.
   */
  maxTokens: number;
}>;

/**
 * The numbers ADR-0004 accepted. The total is sized for slice 4 alone — one
 * recorded attempt plus retries — and explicitly not for running an
 * organization: a sweep of all 26 repositories models well past it.
 */
export const ADR_0004_BUDGET: Budget = { perRun: 8, total: 25, maxTokens: 8192 };

/**
 * Whether a provider has a budget in front of it.
 *
 * A tagged choice rather than an optional field, because a cap that can be lost
 * by forgetting an argument is not a hard stop. Every call site has to say which
 * it means, `Unmetered` is a constructor someone can grep for, and matching on
 * it is exhaustive.
 */
export type BudgetChoice = Data.TaggedEnum<{
  Metered: { readonly budget: Budget };
  Unmetered: {};
}>;

export const BudgetChoice = Data.taggedEnum<BudgetChoice>();

export type LedgerState = Readonly<{
  /** Dollars reconciled in this run so far. */
  run: number;
  /** Dollars reconciled across every run so far. */
  total: number;
  calls: number;
}>;

export const OPENING_STATE: LedgerState = { run: 0, total: 0, calls: 0 };

const PER_MILLION = 1_000_000;

/**
 * How far the provider's own cost may sit from this table before the ledger
 * stops. The check is for a *price* disagreement, not for arithmetic drift, so
 * the tolerance is relative and the floor only keeps a near-zero expectation
 * from being compared against zero.
 */
const RECONCILE_TOLERANCE = 0.01;
const RECONCILE_FLOOR = 1e-9;

function refuse<A>(valid: boolean, code: BudgetRefused['code'], value: () => A) {
  const outcome = Match.value(valid).pipe(
    Match.when(true, () => Result.succeed(value())),
    Match.orElse(() => Result.fail(new BudgetRefused({ code }))),
  );
  return outcome;
}

/** `provider/id`, the key this table is cut by. */
export function priceKey(provider: string, model: string) {
  return `${provider}/${model}`;
}

export function ratesFor(provider: string, model: string) {
  const priced = PRICE_TABLE[priceKey(provider, model)];
  return refuse(priced !== undefined, 'UnknownModel', () => priced as PricedModel);
}

/**
 * What this one call could cost at most.
 *
 * Two deliberate pessimisms, because this runs *before* the call and nothing
 * about the response is known yet:
 *
 * - Every context token is priced at the dearer of the input and cache-write
 *   rates. Before the call you cannot know whether the prefix will hit the
 *   cache, be written to it, or be charged at base — and on every model in the
 *   table the write rate is the dearest of the three. Pricing the context at
 *   `cacheRead` would be an optimistic guess that a cache miss turns into an
 *   overshoot. A token is never charged at both rates at once, so the bound is
 *   `max`, not a sum.
 * - Every one of `maxTokens` output tokens is assumed to be generated, because
 *   nothing can promise the model will stop sooner.
 *
 * ADR-0004's body states this formula with the input rate alone. Using the
 * dearer of input and cache-write is stricter than that text and matches its
 * stated intent — "that call's worst case" — and its
 * [second amendment](../../../docs/decisions/0004-model-budget-hard-stop.md)
 * records the departure. It can only ever refuse earlier, never later, so it
 * cannot permit the overshoot the decision exists to prevent. On
 * `gpt-6.1-terra` at the pilot's peak context the written form understates the
 * context term by 25% and the whole call ceiling by 17.8%, which admits 47
 * calls against a $8 run rather than 56.
 */
export function worstCase(rates: TokenRates, contextTokens: number, maxTokens: number) {
  const dearestInput = Math.max(rates.input, rates.cacheWrite);
  const context = (contextTokens / PER_MILLION) * dearestInput;
  const generated = (maxTokens / PER_MILLION) * rates.output;
  return context + generated;
}

/**
 * Decide whether this call may be made, before making it. A refusal means the
 * provider is never reached: the run stops here rather than spending and then
 * discovering it should not have.
 *
 * Both caps are checked. The per-run cap bounds one attempt; the total bounds
 * every attempt between them, so a loop of individually affordable runs cannot
 * walk past it.
 */
export function admit(
  budget: Budget,
  state: LedgerState,
  rates: TokenRates,
  contextTokens: number,
) {
  const ceiling = worstCase(rates, contextTokens, budget.maxTokens);
  const withinRun = state.run + ceiling <= budget.perRun;
  const withinTotal = state.total + ceiling <= budget.total;
  const run = refuse(withinRun, 'PerRunExceeded', () => ceiling);
  const both = Result.flatMap(run, () => refuse(withinTotal, 'TotalExceeded', () => ceiling));
  return both;
}

/** What this table says the reported tokens cost. */
export function priceFromTable(rates: TokenRates, usage: Usage) {
  const input = (usage.input / PER_MILLION) * rates.input;
  const output = (usage.output / PER_MILLION) * rates.output;
  const cacheRead = (usage.cacheRead / PER_MILLION) * rates.cacheRead;
  const cacheWrite = (usage.cacheWrite / PER_MILLION) * rates.cacheWrite;
  return input + output + cacheRead + cacheWrite;
}

/**
 * Reconcile the provider's own reported cost against this table, and return the
 * amount to charge the ledger.
 *
 * A disagreement is a refusal, not a correction. If the two do not match then
 * one of them is wrong about what a token costs, and the ledger does not know
 * which — so it cannot know what the run has spent, and a cap it cannot measure
 * is not a cap. Taking the lower figure, or trusting the provider, would quietly
 * discard the only check that catches a stale price.
 *
 * A provider that reports no usage at all is the same problem arriving earlier:
 * there is nothing to reconcile and nothing to charge, so the run stops.
 */
export function reconcile(rates: TokenRates, usage: Usage | undefined) {
  function compare(reported: Usage) {
    const expected = priceFromTable(rates, reported);
    const difference = Math.abs(reported.cost.total - expected);
    const allowed = Math.max(RECONCILE_FLOOR, expected * RECONCILE_TOLERANCE);
    // A provider that counts tokens but prices them at nothing is separated out
    // from one that prices them differently. Both refuse — the table and the
    // provider cannot both be right, and the ledger does not get to pick — but
    // they are different facts, and only one of them means the provider does no
    // pricing at all. `fauxProvider` is the second kind, which is why the
    // positive side of this check cannot be exercised without a real provider.
    const unpriced = reported.cost.total === 0 && expected > allowed;
    const priced = refuse(!unpriced, 'CostUnpriced', () => expected);
    const agrees = Result.flatMap(priced, () =>
      refuse(difference <= allowed, 'PriceMismatch', () => expected),
    );
    return agrees;
  }
  const present = refuse(usage !== undefined, 'UsageUnreported', () => usage as Usage);
  const reconciled = Result.flatMap(present, compare);
  return reconciled;
}

/** Charge a reconciled amount. The only way spend enters the ledger. */
export function record(state: LedgerState, dollars: number): LedgerState {
  return { run: state.run + dollars, total: state.total + dollars, calls: state.calls + 1 };
}

/** Begin a new run against the same total. */
export function openRun(state: LedgerState): LedgerState {
  return { run: 0, total: state.total, calls: state.calls };
}
