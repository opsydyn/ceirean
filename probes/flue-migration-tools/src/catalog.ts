import { ANTHROPIC_MODELS } from '@earendil-works/pi-ai/providers/anthropic.models';
import { OPENAI_MODELS } from '@earendil-works/pi-ai/providers/openai.models';
import { Data, Match, Option, Result } from 'effect';

import { BudgetRefused, type TokenRates } from './ledger.ts';

/**
 * The dependency-drift alarm on the pinned price table.
 *
 * [ADR-0004](../../../docs/decisions/0004-model-budget-hard-stop.md) called for
 * the provider's reported cost to be cross-checked against the pinned table. On
 * this stack that check cannot exist: OpenAI's API reports token counts and no
 * money at all, and `pi-ai` synthesises `usage.cost` by applying the rates on
 * the model object to those counts — rates we supply. Comparing the result
 * against our own table compares the table against itself. The ADR's
 * [third amendment](../../../docs/decisions/0004-model-budget-hard-stop.md)
 * records that and replaces the check with this one.
 *
 * This is the only comparison available offline between two *independent*
 * readings of a price: ours, verified against the vendor's published figures on
 * a recorded date, and `pi-ai`'s, generated into its bundled catalogs. Neither
 * is derived from the other. A disagreement means one of them is wrong and this
 * module cannot tell which, so it refuses, exactly as the ADR requires of a
 * price disagreement.
 *
 * It is not a check on what the vendor actually billed. Nothing offline can be.
 * That is an out-of-band reconciliation against the provider's own usage
 * reporting, and the amendment says so rather than letting a green check imply
 * otherwise.
 */

/** The shape this alarm reads from a catalog entry, and nothing more. */
type CatalogCost = Readonly<{
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}>;

type Catalog = Readonly<Record<string, { readonly cost: CatalogCost } | undefined>>;

/**
 * The bundled catalogs, by the price table's own provider key. A provider the
 * table prices but this map does not carry reads as `Absent`, which is the same
 * silence as a model the catalog has never heard of.
 */
const CATALOGS: Readonly<Record<string, Catalog | undefined>> = {
  openai: OPENAI_MODELS,
  anthropic: ANTHROPIC_MODELS,
};

/**
 * What the dependency says about a model this table prices.
 *
 * `Absent` is a state, not a failure. `pi-ai` 1.3.0's OpenAI catalog does not
 * carry `gpt-6.1-terra`, `gpt-6.2-sol` or `gpt-6.3-astra` — the lag this table
 * is pinned against — so refusing on absence would refuse the model this slice
 * exists to call. It is reported rather than swallowed so that a reader can see
 * which prices the dependency corroborates and which stand on our reading
 * alone.
 */
export type CatalogAgreement = Data.TaggedEnum<{
  Agrees: {};
  Absent: {};
  Differs: { readonly pinned: TokenRates; readonly bundled: TokenRates };
}>;

export const CatalogAgreement = Data.taggedEnum<CatalogAgreement>();

/**
 * Every rate a table entry pins, so the comparison below cannot quietly cover
 * fewer of them than the table carries. A table that agreed on the input rate
 * and drifted on the output rate would be the easiest way for this alarm to be
 * worthless.
 */
const RATE_NAMES = ['input', 'output', 'cacheRead', 'cacheWrite'] as const;

type RateName = (typeof RATE_NAMES)[number];

function ratesDiffer(pinned: TokenRates, bundled: TokenRates) {
  function disagreesOn(name: RateName) {
    return pinned[name] !== bundled[name];
  }
  return RATE_NAMES.some(disagreesOn);
}

/** Only the four base rates. A tier the table does not carry is `pricedUpTo`'s business. */
function ratesOf(cost: CatalogCost): TokenRates {
  return {
    input: cost.input,
    output: cost.output,
    cacheRead: cost.cacheRead,
    cacheWrite: cost.cacheWrite,
  };
}

export function agreementFor(
  provider: string,
  model: string,
  pinned: TokenRates,
): CatalogAgreement {
  function judge(cost: CatalogCost): CatalogAgreement {
    const bundled = ratesOf(cost);
    const verdict = Match.value(ratesDiffer(pinned, bundled)).pipe(
      Match.when(true, () => CatalogAgreement.Differs({ pinned, bundled })),
      Match.orElse(() => CatalogAgreement.Agrees()),
    );
    return verdict;
  }
  const found = Option.fromNullishOr(CATALOGS[provider]?.[model]?.cost);
  return Option.match(found, {
    onNone: () => CatalogAgreement.Absent(),
    onSome: judge,
  });
}

/**
 * The alarm as the call path meets it: a disagreement refuses before the
 * provider is reached, and silence passes.
 */
export function catalogDrift(
  provider: string,
  model: string,
  pinned: TokenRates,
): Result.Result<CatalogAgreement, BudgetRefused> {
  const agreement = agreementFor(provider, model, pinned);
  const outcome = CatalogAgreement.$match(agreement, {
    Agrees: (agrees) => Result.succeed<CatalogAgreement>(agrees),
    Absent: (absent) => Result.succeed<CatalogAgreement>(absent),
    Differs: () => Result.fail(new BudgetRefused({ code: 'PriceMismatch' })),
  });
  return outcome;
}
