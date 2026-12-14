import { expect, test } from 'bun:test';

import { Result } from 'effect';

import { agreementFor, catalogDrift } from '../src/catalog.ts';
import { PRICE_TABLE, priceKey, type TokenRates } from '../src/ledger.ts';

/**
 * The drift alarm that replaced ADR-0004's cross-check.
 *
 * What makes it worth having is that the two figures it compares are
 * independent: ours was read from the vendor's published prices on a recorded
 * date, `pi-ai`'s was generated into its bundled catalog. Neither is computed
 * from the other, which is exactly what the check it replaced could not say.
 *
 * It does not check what the vendor billed. Nothing available offline can.
 */

const MODEL = {
  /** In both, and agreeing: the cheap model a first real call would use. */
  shared: { provider: 'openai', id: 'gpt-6-luna' },
  /** Priced here, absent from the dependency: the lag the table is pinned against. */
  ahead: { provider: 'openai', id: 'gpt-6.1-terra' },
  /** In both, and agreeing, on the other provider. */
  anthropic: { provider: 'anthropic', id: 'claude-opus-5-5' },
  /** A provider this alarm holds no catalog for at all. */
  unknownProvider: { provider: 'ceirean-migration', id: 'gpt-6-luna' },
} as const;

const TAG = { agrees: 'Agrees', absent: 'Absent', differs: 'Differs' } as const;

function pinnedRates(provider: string, id: string): TokenRates {
  const entry = PRICE_TABLE[priceKey(provider, id)];
  expect(entry).toBeDefined();
  return entry?.rates ?? { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
}

function tagFor(provider: string, id: string) {
  const agreement = agreementFor(provider, id, pinnedRates(provider, id));
  return agreement._tag;
}

function driftOf(provider: string, id: string, rates: TokenRates) {
  const outcome = catalogDrift(provider, id, rates);
  return Result.match(outcome, {
    onFailure: (error) => ({ code: error.code }),
    onSuccess: (agreement) => ({ tag: agreement._tag }),
  });
}

// --- the alarm's own states -------------------------------------------------

function theDependencyCorroboratesWhatItCarries() {
  // Both prices were arrived at separately. That they match to the cent is the
  // only evidence available offline that either is right.
  expect(tagFor(MODEL.shared.provider, MODEL.shared.id)).toBe(TAG.agrees);
  expect(tagFor(MODEL.anthropic.provider, MODEL.anthropic.id)).toBe(TAG.agrees);
}

test('the dependency corroborates every price it carries', theDependencyCorroboratesWhatItCarries);

function theNewestModelsAreNotInTheDependency() {
  // The reason the table is pinned at all. Absence is a state, not a refusal:
  // refusing it would refuse the model this slice exists to call.
  expect(tagFor(MODEL.ahead.provider, MODEL.ahead.id)).toBe(TAG.absent);
  expect(tagFor('openai', 'gpt-6.2-sol')).toBe(TAG.absent);
  expect(tagFor('openai', 'gpt-6.3-astra')).toBe(TAG.absent);
}

test(
  'the models the dependency has not caught up to read as absent',
  theNewestModelsAreNotInTheDependency,
);

function anUnknownProviderIsSilenceNotAgreement() {
  const rates = pinnedRates(MODEL.shared.provider, MODEL.shared.id);
  const agreement = agreementFor(MODEL.unknownProvider.provider, MODEL.unknownProvider.id, rates);
  expect(agreement._tag).toBe(TAG.absent);
}

test(
  'a provider with no bundled catalog is silence, not agreement',
  anUnknownProviderIsSilenceNotAgreement,
);

// --- what it refuses --------------------------------------------------------

function aDisagreementRefuses() {
  // One cent out on one of the four rates. A disagreement means one of the two
  // readings is wrong and this module cannot tell which, so it stops rather
  // than picking — the same stance ADR-0004 took on a price disagreement.
  const pinned = pinnedRates(MODEL.shared.provider, MODEL.shared.id);
  const drifted: TokenRates = {
    ...pinned,
    cacheWrite: pinned.cacheWrite + 0.01,
  };
  const agreement = agreementFor(MODEL.shared.provider, MODEL.shared.id, drifted);
  expect(agreement._tag).toBe(TAG.differs);
  expect(driftOf(MODEL.shared.provider, MODEL.shared.id, drifted)).toEqual({
    code: 'PriceMismatch',
  });
}

test('a rate the dependency prices differently is refused', aDisagreementRefuses);

function everyOtherRateIsAlsoCompared() {
  // Not just the input rate. A table that matched on input and drifted on
  // output would be the easiest way for this alarm to be useless.
  const pinned = pinnedRates(MODEL.anthropic.provider, MODEL.anthropic.id);
  const outputDrift: TokenRates = { ...pinned, output: pinned.output * 2 };
  const readDrift: TokenRates = { ...pinned, cacheRead: pinned.cacheRead * 3 };
  const inputDrift: TokenRates = { ...pinned, input: pinned.input + 1 };
  expect(driftOf(MODEL.anthropic.provider, MODEL.anthropic.id, outputDrift)).toEqual({
    code: 'PriceMismatch',
  });
  expect(driftOf(MODEL.anthropic.provider, MODEL.anthropic.id, readDrift)).toEqual({
    code: 'PriceMismatch',
  });
  expect(driftOf(MODEL.anthropic.provider, MODEL.anthropic.id, inputDrift)).toEqual({
    code: 'PriceMismatch',
  });
}

test('a disagreement on any of the four rates is refused', everyOtherRateIsAlsoCompared);

function silenceAndAgreementBothPass() {
  const shared = pinnedRates(MODEL.shared.provider, MODEL.shared.id);
  const ahead = pinnedRates(MODEL.ahead.provider, MODEL.ahead.id);
  expect(driftOf(MODEL.shared.provider, MODEL.shared.id, shared)).toEqual({
    tag: TAG.agrees,
  });
  expect(driftOf(MODEL.ahead.provider, MODEL.ahead.id, ahead)).toEqual({
    tag: TAG.absent,
  });
}

test('agreement and silence both pass the alarm', silenceAndAgreementBothPass);

// --- the table as a whole ---------------------------------------------------

function noPinnedPriceDisagreesWithTheDependency() {
  // The whole table at once, so a price corrected in one place and not the
  // other cannot sit unnoticed between releases.
  const tags = Object.keys(PRICE_TABLE).map(keyTag);
  expect(tags.filter(isDiffering)).toEqual([]);
}

function keyTag(key: string) {
  const [provider, ...rest] = key.split('/');
  const id = rest.join('/');
  return { key, tag: tagFor(provider ?? '', id) };
}

function isDiffering(entry: { readonly tag: string }) {
  return entry.tag === TAG.differs;
}

test('no pinned price disagrees with the dependency', noPinnedPriceDisagreesWithTheDependency);
