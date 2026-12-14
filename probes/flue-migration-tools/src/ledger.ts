import type { Usage } from '@earendil-works/pi-ai';
import { Data, Match, Result } from 'effect';

/**
 * The budget hard stop required by gap 3 of the Flue design and decided in
 * [ADR-0004](../../../docs/decisions/0004-model-budget-hard-stop.md).
 *
 * This module is pure: no filesystem, no platform, no provider. It owns the
 * price table, decides whether a call may be made before it is made, and prices
 * what a completed call actually used. Nothing here calls a model. The refusal
 * path exists and is tested before any spending path, which is the ADR's first
 * constraint.
 *
 * **Where each number comes from.** The token counts are the provider's: they
 * arrive on the wire and are the only part of a call's cost this repository
 * does not decide. The dollars are ours, from the table below. The ADR's third
 * amendment records why it has to be that way round — OpenAI reports no money,
 * and the `usage.cost` a provider library hands back is that library applying
 * whatever rates its model object carries, which here are the rates we gave it.
 * The independent check on the table itself lives in
 * [`catalog.ts`](./catalog.ts), compares it against the dependency's own
 * catalog, and runs before the call rather than after.
 */

export class BudgetRefused extends Data.TaggedError('BudgetRefused')<{
  readonly code:
    /** This call's worst case would carry the run past its per-run cap. */
    | 'PerRunExceeded'
    /** This call's worst case would carry the total past the total cap. */
    | 'TotalExceeded'
    /** No pinned price for this model, so its cost cannot be bounded. */
    | 'UnknownModel'
    /** The pinned table and the dependency's own catalog disagree on a rate. */
    | 'PriceMismatch'
    /** The call's input is larger than the range these rates were read for. */
    | 'TierUnpriced'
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
  /**
   * The largest input, in tokens, these rates were read for.
   *
   * The table carries one tier per model. Above this figure the vendor charges
   * something else, so the rates stop describing the price and `admit` refuses
   * rather than pricing the call wrong. This is checked before the call, where
   * a refusal is free; the cross-check it replaces could only have caught the
   * same thing afterwards, and on this stack could not have caught it at all.
   */
  pricedUpTo: number;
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
 * The input ceiling each vendor's standard rates were read against.
 *
 * OpenAI publishes a long-context tier beginning above 272K input tokens, which
 * `pi-ai`'s own catalog corroborates: every `gpt-6` entry in it carries a tier
 * at `inputTokensAbove: 272000`. The Anthropic figure is where the 2026-11-24
 * reading stopped rather than a published boundary — those entries are in the
 * table for completeness and this slice does not call them.
 */
const PRICED_UP_TO = {
  openaiShortContext: 272_000,
  anthropicAsRead: 200_000,
} as const;

/**
 * Prices pinned here rather than read from a dependency, which is the whole
 * point: `pi-ai` 1.3.0 bundles its own catalogs, and on 2026-12-14 its OpenAI
 * catalog both listed models OpenAI no longer sells (`gpt-5.3-codex`,
 * `gpt-5-mini`, `gpt-5-nano`) and was missing the three newest it does
 * (`gpt-6.1-terra`, `gpt-6.2-sol`, `gpt-6.3-astra`) — including the one this
 * slice will call. A pinned dependency moves silently on a bump; this table
 * does not move without a diff.
 *
 * Where the dependency does carry a model, [`catalog.ts`](./catalog.ts)
 * compares the two and refuses on a disagreement. On 2026-12-14 the three
 * entries it carries — `gpt-6-luna`, `claude-opus-5-5`, `claude-sonnet-5-5` —
 * all agree to the cent.
 *
 * OpenAI rates are standard speed at short context. A call whose input crosses
 * `pricedUpTo` is refused before it is made, because above that figure this
 * table no longer describes the price.
 */
export const PRICE_TABLE: Readonly<Record<string, PricedModel>> = {
  'openai/gpt-6.1-terra': {
    rates: { input: 1, output: 5, cacheRead: 0.05, cacheWrite: 1.25 },
    pricedUpTo: PRICED_UP_TO.openaiShortContext,
    verifiedOn: '2026-12-14',
    source: SOURCE.openai,
  },
  'openai/gpt-6.2-sol': {
    rates: { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
    pricedUpTo: PRICED_UP_TO.openaiShortContext,
    verifiedOn: '2026-12-14',
    source: SOURCE.openai,
  },
  'openai/gpt-6.3-astra': {
    rates: { input: 8, output: 40, cacheRead: 0.4, cacheWrite: 10 },
    pricedUpTo: PRICED_UP_TO.openaiShortContext,
    verifiedOn: '2026-12-14',
    source: SOURCE.openai,
  },
  'openai/gpt-6-luna': {
    rates: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
    pricedUpTo: PRICED_UP_TO.openaiShortContext,
    verifiedOn: '2026-12-14',
    source: SOURCE.openai,
  },
  'anthropic/claude-opus-5-5': {
    rates: { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
    pricedUpTo: PRICED_UP_TO.anthropicAsRead,
    verifiedOn: '2026-11-24',
    source: SOURCE.anthropic,
  },
  'anthropic/claude-sonnet-5-5': {
    rates: { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
    pricedUpTo: PRICED_UP_TO.anthropicAsRead,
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
export const ADR_0004_BUDGET: Budget = {
  perRun: 8,
  total: 25,
  maxTokens: 8192,
};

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
  /** Dollars charged in this run so far. */
  run: number;
  /** Dollars charged across every run so far. */
  total: number;
  calls: number;
}>;

export const OPENING_STATE: LedgerState = { run: 0, total: 0, calls: 0 };

const PER_MILLION = 1_000_000;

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
 * Three questions in order. First, whether these rates describe this call at
 * all — above `pricedUpTo` the vendor charges another tier and the arithmetic
 * below would be answering the wrong question, so it is not run. Then both
 * caps: the per-run cap bounds one attempt, and the total bounds every attempt
 * between them, so a loop of individually affordable runs cannot walk past it.
 */
export function admit(
  budget: Budget,
  state: LedgerState,
  priced: PricedModel,
  contextTokens: number,
) {
  const ceiling = worstCase(priced.rates, contextTokens, budget.maxTokens);
  const withinTier = contextTokens <= priced.pricedUpTo;
  const withinRun = state.run + ceiling <= budget.perRun;
  const withinTotal = state.total + ceiling <= budget.total;
  const tier = refuse(withinTier, 'TierUnpriced', () => ceiling);
  const run = Result.flatMap(tier, () => refuse(withinRun, 'PerRunExceeded', () => ceiling));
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
 * Tokens the provider says it read, however it charged for them.
 *
 * A call that reached a provider sent it a transcript, so a completed call that
 * read none of it has not been accounted for. Output tokens are not part of
 * this: a model that answers with nothing at all is unusual, not unaccounted
 * for.
 */
function inputTokensIn(usage: Usage) {
  return usage.input + usage.cacheRead + usage.cacheWrite;
}

/**
 * What to charge the ledger for a completed call.
 *
 * The provider's reported token counts, priced by this table. It does not
 * compare itself against the provider's own `usage.cost`, and the name says
 * `charge` rather than `reconcile` because nothing here reconciles anything:
 * ADR-0004's third amendment records why that comparison is unavailable, and a
 * function that performed it would return a tautology under a reassuring name.
 *
 * Two ways a call goes unaccounted for, and both stop the run rather than
 * charging zero. A provider that reports no usage leaves nothing to price. A
 * provider that reports a usage of all zeros is the same fact wearing a number:
 * a provider library builds an error response that way — `pi-ai` does, when a
 * response fails mid-stream — and a call that failed still reached the provider
 * and may still be billed. Charging $0 for it would let a run of failures
 * continue for nothing against a cap that cannot see them.
 */
export function chargeFor(rates: TokenRates, usage: Usage | undefined) {
  function accountedFor(reported: Usage) {
    const priced = refuse(inputTokensIn(reported) > 0, 'UsageUnreported', () =>
      priceFromTable(rates, reported),
    );
    return priced;
  }
  const present = refuse(usage !== undefined, 'UsageUnreported', () => usage as Usage);
  const amount = Result.flatMap(present, accountedFor);
  return amount;
}

/** Charge an amount. The only way spend enters the ledger. */
export function record(state: LedgerState, dollars: number): LedgerState {
  return {
    run: state.run + dollars,
    total: state.total + dollars,
    calls: state.calls + 1,
  };
}

/** Begin a new run against the same total. */
export function openRun(state: LedgerState): LedgerState {
  return { run: 0, total: state.total, calls: state.calls };
}
