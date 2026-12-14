import { expect, test } from 'bun:test';

import type { Usage } from '@earendil-works/pi-ai';
import { Result } from 'effect';

import {
  ADR_0004_BUDGET,
  admit,
  type Budget,
  type BudgetRefused,
  type LedgerState,
  OPENING_STATE,
  openRun,
  PRICE_TABLE,
  priceFromTable,
  ratesFor,
  reconcile,
  record,
  type TokenRates,
  worstCase,
} from '../src/ledger.ts';

/**
 * The refusals come first, before any test of the spending path, because
 * ADR-0004 requires exactly that order: a cap whose refusal has never fired is
 * not evidence of anything. A relaxation that turns one of these green — a
 * widened tolerance, a cap read after the call, a mismatch resolved by trusting
 * the provider — is a loss of the hard stop, not a fix.
 */

function reported<A>(outcome: Result.Result<A, { readonly code: string }>) {
  return Result.match(outcome, {
    onFailure: (error) => ({ code: error.code }),
    onSuccess: (value) => ({ value }),
  });
}

/**
 * The refusal vocabulary, named once. These are domain states, not text: a
 * comparison against a bare string scatters the vocabulary and loses the
 * exhaustiveness the tagged code gives.
 */
const REFUSAL = {
  perRun: 'PerRunExceeded',
  total: 'TotalExceeded',
  unknownModel: 'UnknownModel',
  priceMismatch: 'PriceMismatch',
  usageUnreported: 'UsageUnreported',
} as const satisfies Record<string, BudgetRefused['code']>;

/** The model ADR-0004's amendment chose, and the pilot's measured peak context. */
const MODEL = { provider: 'openai', id: 'gpt-6.1-terra', key: 'openai/gpt-6.1-terra' } as const;
const terra: TokenRates = { input: 1, output: 5, cacheRead: 0.05, cacheWrite: 1.25 };
const PEAK = 100_747;
const CEILING_AT_PEAK = 0.16689375;

/** 100K input, 2K output, 900K cache reads and 100K cache writes price at $0.28. */
const SAMPLE_TOKENS = { input: 100_000, output: 2_000, cacheRead: 900_000, cacheWrite: 100_000 };
const SAMPLE_PRICE = 0.28;

/** One named step: look a model up and report the outcome. */
function lookupOf(provider: string, model: string) {
  const lookup = ratesFor(provider, model);
  return reported(lookup);
}

/** One named step: reconcile a reported usage against terra's pinned rates. */
function reconciliationOf(sample: Usage | undefined) {
  const outcome = reconcile(terra, sample);
  return reported(outcome);
}

/** Whether reconciliation accepted the reported usage at all. */
function reconciles(sample: Usage) {
  const outcome = reconcile(terra, sample);
  return Result.isSuccess(outcome);
}

function state(partial: Partial<LedgerState>): LedgerState {
  return { ...OPENING_STATE, ...partial };
}

function priced(tokens: Partial<Usage>, total: number): Usage {
  const counts = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, ...tokens };
  return {
    ...counts,
    totalTokens: 0,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total },
  };
}

/** A ledger with almost all of one run spent, and nothing else. */
const NEARLY_SPENT = state({ run: 7.95, total: 7.95 });
/** A fresh run whose own cap is untouched, against a nearly exhausted total. */
const TOTAL_NEARLY_GONE = state({ run: 0, total: 24.9 });
/** Part-way through a run, where the output ceiling decides the verdict. */
const PART_SPENT = state({ run: 7.5, total: 7.5 });

/** The same context and spend; only the output ceiling differs. */
const MODEST_OUTPUT: Budget = { ...ADR_0004_BUDGET, maxTokens: 8_192 };
const CEILING_OUTPUT: Budget = { ...ADR_0004_BUDGET, maxTokens: 128_000 };

/** What ADR-0004's written formula gives, and what an optimistic one would. */
const AS_WRITTEN = (PEAK / 1e6) * terra.input + (8192 / 1e6) * terra.output;
const IF_OPTIMISTIC = (PEAK / 1e6) * terra.cacheRead + (8192 / 1e6) * terra.output;

// --- refusals ---------------------------------------------------------------

function perRunCapRefusesTheCall() {
  const outcome = admit(ADR_0004_BUDGET, NEARLY_SPENT, terra, PEAK);
  expect(reported(outcome)).toEqual({ code: REFUSAL.perRun });
}

test('a call whose worst case would cross the per-run cap is refused', perRunCapRefusesTheCall);

function totalCapRefusesWhatTheRunWouldAllow() {
  // A fresh run: nothing spent in it, so its own cap has the whole $8 free.
  // Only the total has been consumed, by runs that came before this one.
  const outcome = admit(ADR_0004_BUDGET, TOTAL_NEARLY_GONE, terra, PEAK);
  expect(reported(outcome)).toEqual({ code: REFUSAL.total });
}

test(
  'the total cap refuses a call the per-run cap would allow',
  totalCapRefusesWhatTheRunWouldAllow,
);

function unpricedModelsAreRefused() {
  // Every one of these was in `pi-ai` 1.3.0's pinned OpenAI catalog and none is
  // in OpenAI's own. A model with no pinned price cannot have its cost bounded.
  expect(lookupOf('openai', 'gpt-5-mini')).toEqual({ code: REFUSAL.unknownModel });
  expect(lookupOf('openai', 'gpt-5.3-codex')).toEqual({ code: REFUSAL.unknownModel });
  expect(lookupOf('anthropic', 'claude-does-not-exist')).toEqual({ code: REFUSAL.unknownModel });
}

test('a model with no pinned price is refused', unpricedModelsAreRefused);

function reportedCostMustMatchTheTable() {
  const sample = priced(SAMPLE_TOKENS, 0);
  expect(priceFromTable(terra, sample)).toBeCloseTo(SAMPLE_PRICE, 10);
  // A provider claiming $0.35 for these tokens is charging a rate this table
  // does not describe, so the ledger cannot say what the run has spent.
  const overcharged = priced(SAMPLE_TOKENS, 0.35);
  expect(reconciliationOf(overcharged)).toEqual({ code: REFUSAL.priceMismatch });
}

test(
  'a reported cost that disagrees with the pinned table is refused',
  reportedCostMustMatchTheTable,
);

function missingUsageIsRefused() {
  expect(reconciliationOf(undefined)).toEqual({ code: REFUSAL.usageUnreported });
}

test('a provider that reports no usage is refused', missingUsageIsRefused);

function maxTokensDecidesTheRefusal() {
  // Which is why it is a budget input rather than a truncation setting.
  const modest = admit(MODEST_OUTPUT, PART_SPENT, terra, PEAK);
  const atCeilingOfOutput = admit(CEILING_OUTPUT, PART_SPENT, terra, PEAK);
  expect(Result.isSuccess(modest)).toBe(true);
  expect(reported(atCeilingOfOutput)).toEqual({ code: REFUSAL.perRun });
}

test('max_tokens is what decides the refusal, not the context alone', maxTokensDecidesTheRefusal);

function contextIsPricedAtTheDearerRate() {
  // terra writes at $1.25 against a $1.00 base, so the context term is 25% above
  // ADR-0004's written formula and the whole ceiling 17.8% above it at this
  // context-and-output mix. Pricing at cacheRead would be an optimistic guess
  // that a cache miss turns into an overshoot.
  const actual = worstCase(terra, PEAK, 8192);
  expect(actual).toBeGreaterThan(AS_WRITTEN);
  expect(actual).toBeGreaterThan(IF_OPTIMISTIC);
  expect(actual).toBeCloseTo(CEILING_AT_PEAK, 8);
}

test(
  'the worst case prices context at the dearer of input and cache write',
  contextIsPricedAtTheDearerRate,
);

function aRefusalChargesNothing() {
  const outcome = admit(ADR_0004_BUDGET, NEARLY_SPENT, terra, PEAK);
  expect(reported(outcome)).toEqual({ code: REFUSAL.perRun });
  // Nothing in this module can charge the ledger except `record`, and `admit`
  // does not call it. The refusal costs nothing because no call was made.
  expect(NEARLY_SPENT).toEqual({ run: 7.95, total: 7.95, calls: 0 });
}

test('a refusal leaves the ledger untouched', aRefusalChargesNothing);

// --- the spending path ------------------------------------------------------

function aCallWithinBudgetIsAdmitted() {
  const outcome = admit(ADR_0004_BUDGET, OPENING_STATE, terra, PEAK);
  expect(reported(outcome)).toEqual({ value: CEILING_AT_PEAK });
}

test('a call within both caps is admitted and reports its ceiling', aCallWithinBudgetIsAdmitted);

function aReconciledCostIsCharged() {
  const sample = priced(SAMPLE_TOKENS, SAMPLE_PRICE);
  const outcome = reconcile(terra, sample);
  const amount = Result.getOrElse(outcome, () => Number.NaN);
  expect(amount).toBeCloseTo(SAMPLE_PRICE, 10);
  expect(record(OPENING_STATE, amount)).toEqual({ run: 0.28, total: 0.28, calls: 1 });
}

test('a reconciled cost is charged to the run and the total together', aReconciledCostIsCharged);

function roundingIsNotADisagreement() {
  const sample = priced(SAMPLE_TOKENS, 0.2801);
  expect(reconciles(sample)).toBe(true);
}

test('rounding does not read as a price disagreement', roundingIsNotADisagreement);

function aNewRunKeepsTheTotal() {
  const after = record(state({ run: 3, total: 11, calls: 40 }), 1);
  expect(after).toEqual({ run: 4, total: 12, calls: 41 });
  expect(openRun(after)).toEqual({ run: 0, total: 12, calls: 41 });
}

test('a new run clears its own spend and keeps the total', aNewRunKeepsTheTotal);

/**
 * `admit` bounds one call, so it is only a hard stop if it is honoured on every
 * call and the amount charged never exceeds the ceiling it admitted. The two
 * below assert that invariant directly, because it is the whole of what the cap
 * is: a budget checked per call but charged per run would leak by the difference.
 */

/** The worst case realised on every call: the actual cost equals the ceiling. */
function atCeiling(ceiling: number) {
  return ceiling;
}

function spend(budget: Budget, from: LedgerState, charge: (ceiling: number) => number) {
  let ledger = from;
  let stopped: BudgetRefused['code'] | undefined;
  while (stopped === undefined && ledger.calls < 1_000) {
    const outcome = admit(budget, ledger, terra, PEAK);
    stopped = Result.match(outcome, {
      onFailure: (error) => error.code,
      onSuccess: (ceiling) => {
        ledger = record(ledger, charge(ceiling));
        return undefined;
      },
    });
  }
  return { ledger, stopped };
}

/** Open capped runs against one total until the total is what stops them. */
function exhaustTotal() {
  const totals: number[] = [];
  let carried = OPENING_STATE;
  let stopped: BudgetRefused['code'] | undefined;
  let runs = 0;
  while (stopped !== REFUSAL.total && runs < 50) {
    const outcome = spend(ADR_0004_BUDGET, openRun(carried), atCeiling);
    carried = outcome.ledger;
    stopped = outcome.stopped;
    runs += Number(stopped === REFUSAL.perRun);
    totals.push(carried.total);
  }
  return { carried, stopped, runs, totals };
}

function aRunStopsInsideItsOwnCap() {
  const { ledger, stopped } = spend(ADR_0004_BUDGET, OPENING_STATE, atCeiling);
  expect(stopped).toBe(REFUSAL.perRun);
  expect(ledger.calls).toBe(47);
  expect(ledger.run).toBeLessThanOrEqual(ADR_0004_BUDGET.perRun);
  expect(ledger.total).toBeLessThanOrEqual(ADR_0004_BUDGET.total);
}

test(
  'a run spending its admitted ceiling every time stops inside its cap',
  aRunStopsInsideItsOwnCap,
);

/** The invariant: the total is never crossed, not even transiently mid-sequence. */
function neverPastTheTotal(total: number) {
  expect(total).toBeLessThanOrEqual(ADR_0004_BUDGET.total);
}

function theTotalStopsASequenceOfRuns() {
  const { carried, stopped, runs, totals } = exhaustTotal();
  totals.forEach(neverPastTheTotal);
  // Three runs fit; the fourth is stopped part-way by the total, not by its own
  // cap, which still had room.
  expect({ runs, stopped }).toEqual({ runs: 3, stopped: REFUSAL.total });
  expect(carried.run).toBeLessThan(ADR_0004_BUDGET.perRun);
}

test(
  'the total stops a sequence of runs each inside the per-run cap',
  theTotalStopsASequenceOfRuns,
);

// --- the table itself -------------------------------------------------------

function isAPositiveRate(rate: number) {
  expect(rate).toBeGreaterThan(0);
}

function isAProviderAndModelKey(key: string) {
  expect(key).toMatch(/^[a-z-]+\/[a-z0-9.-]+$/);
}

function pinnedPriceCarriesItsProvenance(entry: (typeof PRICE_TABLE)[string]) {
  expect(entry.verifiedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(entry.source.length).toBeGreaterThan(0);
  Object.values(entry.rates).forEach(isAPositiveRate);
}

function everyPinnedPriceIsAttributed() {
  Object.keys(PRICE_TABLE).forEach(isAProviderAndModelKey);
  Object.values(PRICE_TABLE).forEach(pinnedPriceCarriesItsProvenance);
}

test('every pinned price carries where and when it was verified', everyPinnedPriceIsAttributed);

function theChosenModelIsPricedAsRecorded() {
  expect(lookupOf(MODEL.provider, MODEL.id)).toEqual({ value: PRICE_TABLE[MODEL.key] });
  expect(PRICE_TABLE[MODEL.key]?.rates).toEqual(terra);
}

test('the chosen model is priced as the decision recorded it', theChosenModelIsPricedAsRecorded);
