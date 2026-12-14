import type {
  Api,
  ApiStreamOptions,
  AssistantMessageEventStream,
  Model,
  Provider,
  SimpleStreamOptions,
  TranscriptContext,
} from '@earendil-works/pi-ai';
import { Match, Option, Result } from 'effect';

import { catalogDrift } from './catalog.ts';
import {
  admit,
  type Budget,
  BudgetRefused,
  chargeFor,
  type LedgerState,
  OPENING_STATE,
  type PricedModel,
  ratesFor,
  record,
} from './ledger.ts';

/**
 * The budget placed in front of a provider.
 *
 * Every provider call goes through `stream` or `streamSimple`, so wrapping
 * those two is what makes the cap a hard stop rather than a convention: a
 * refusal returns before the inner provider is touched, and the test for it
 * asserts the provider's own call count never moved.
 *
 * This is a runtime boundary, like `agent.ts`. The decisions live in
 * `ledger.ts`, which is pure; this module only places them in the call path.
 */

/**
 * Bytes per token used to size a transcript before it is sent.
 *
 * Deliberately low. A real tokenizer is not available here, and a pre-call hard
 * stop that *under*-estimates its input can be crossed by the very call it just
 * admitted, so every part of this estimate has to err upward. The true figure
 * arrives afterwards in the provider's reported usage, and that is what is
 * actually charged.
 */
const CONSERVATIVE_BYTES_PER_TOKEN = 2.5;

/**
 * How deep the walk below goes before it stops descending. A transcript is
 * shallow — messages, their content blocks, and those blocks' fields — so this
 * is far past anything real.
 */
const MAX_DEPTH = 16;

/**
 * What a node past the depth bound is charged. Generous on purpose: an
 * unexpectedly deep transcript then refuses earlier rather than slipping under
 * the cap, which is the only direction this estimate is allowed to be wrong in.
 */
const DEEP_NODE_ALLOWANCE = 4_096;

/** What a number, boolean or null is charged, roughly its printed width. */
const SCALAR_ALLOWANCE = 8;

/**
 * Characters in a transcript, counted by walking it.
 *
 * Keys are counted as well as values, because the provider is sent both. The
 * depth bound is what makes this total and safe on any input: nothing recurses
 * forever, so a structure that cannot be serialized at all — which could never
 * reach a provider anyway — still returns a number rather than throwing.
 */
function charactersIn(value: unknown, depth: number): number {
  function fromArray(items: ReadonlyArray<unknown>) {
    return items.reduce<number>((total, item) => total + charactersIn(item, depth + 1), 0);
  }
  function fromRecord(fields: Readonly<Record<string, unknown>>) {
    return Object.entries(fields).reduce<number>(
      (total, [key, field]) => total + key.length + charactersIn(field, depth + 1),
      0,
    );
  }
  const measure = Match.type<unknown>().pipe(
    Match.when(Match.string, (text) => text.length),
    Match.when(Array.isArray, fromArray),
    Match.when(Match.record, fromRecord),
    Match.orElse(() => SCALAR_ALLOWANCE),
  );
  const bounded = Match.value(depth > MAX_DEPTH).pipe(
    Match.when(true, () => DEEP_NODE_ALLOWANCE),
    Match.orElse(() => measure(value)),
  );
  return bounded;
}

// Typed by what it reads rather than by `TranscriptContext`, whose brand a test
// cannot construct. The transcript's messages are all this needs.
export function estimateTokens(context: { readonly messages: unknown }) {
  return Math.ceil(charactersIn(context.messages, 0) / CONSERVATIVE_BYTES_PER_TOKEN);
}

export type MeteredProvider = Readonly<{
  provider: Provider;
  /** What has been reconciled and charged so far. */
  state(): LedgerState;
  /** Every refusal in order, so a test can assert which rule fired. */
  refusals(): ReadonlyArray<BudgetRefused['code']>;
  /** Set once the ledger can no longer account for the run. */
  halted(): Option.Option<BudgetRefused['code']>;
}>;

export function meterProvider(options: {
  inner: Provider;
  /** The price table's provider key, which need not be the inner provider's id. */
  priceProvider: string;
  budget: Budget;
  initial?: LedgerState;
}): MeteredProvider {
  let ledger = options.initial ?? OPENING_STATE;
  let halted: Option.Option<BudgetRefused['code']> = Option.none();
  const refusals: BudgetRefused['code'][] = [];

  function stop(code: BudgetRefused['code']): never {
    refusals.push(code);
    throw new BudgetRefused({ code });
  }

  function require<A>(outcome: Result.Result<A, BudgetRefused>) {
    return Result.match(outcome, {
      onFailure: (error) => stop(error.code),
      onSuccess: (value) => value,
    });
  }

  /**
   * Price the completed response against the pinned table and charge the ledger.
   *
   * A response whose usage never arrives halts the ledger rather than being
   * guessed at: from that point it cannot say what the run has spent, so the
   * next call is refused before it is made. The response in flight is not
   * cancelled — it has already been paid for — but it is the last one.
   */
  function settle(stream: AssistantMessageEventStream, rates: PricedModel) {
    function charge(usage: Parameters<typeof chargeFor>[1]) {
      Result.match(chargeFor(rates.rates, usage), {
        onFailure: (error) => {
          refusals.push(error.code);
          halted = Option.some(error.code);
        },
        onSuccess: (dollars) => {
          ledger = record(ledger, dollars);
        },
      });
    }
    // The stream is observed, never consumed: `result()` resolves with the same
    // final message Flue reads, so reading it here takes nothing away.
    void stream
      .result()
      .then((message) => charge(message.usage))
      .catch(() => {
        // A failed response still reached the provider and may still be billed.
        // The ledger cannot know what it cost, so it stops rather than guessing.
        refusals.push('UsageUnreported');
        halted = Option.some('UsageUnreported');
      });
  }

  // The budget needs the model's identity and nothing else, so `guard` asks for
  // exactly that. Typing it structurally also keeps the two overrides below at
  // the provider's own generic signatures rather than widening them.
  function guard(
    model: { readonly id: string },
    context: TranscriptContext,
    send: () => AssistantMessageEventStream,
  ) {
    // A halted ledger refuses before anything else is considered: it cannot say
    // what the run has spent, so there is nothing left to decide.
    Option.match(halted, { onNone: () => undefined, onSome: stop });
    const rates = require(ratesFor(options.priceProvider, model.id));
    // The table against the dependency's own catalog, before the table is used
    // to admit anything. This is the independent price check; it is not a check
    // on what the vendor billed, and nothing offline can be.
    require(catalogDrift(options.priceProvider, model.id, rates.rates));
    const tokens = estimateTokens(context);
    require(admit(options.budget, ledger, rates, tokens));
    // Nothing above this line has reached the provider. Everything that refuses
    // refuses here, unspent.
    const stream = send();
    settle(stream, rates);
    return stream;
  }

  const provider: Provider = {
    ...options.inner,
    stream<T extends Api>(
      model: Model<T>,
      context: TranscriptContext,
      streamOptions?: ApiStreamOptions<T>,
    ) {
      return guard(model, context, () => options.inner.stream(model, context, streamOptions));
    },
    streamSimple(
      model: Model<Api>,
      context: TranscriptContext,
      streamOptions?: SimpleStreamOptions,
    ) {
      return guard(model, context, () => options.inner.streamSimple(model, context, streamOptions));
    },
  };

  return {
    provider,
    state: () => ledger,
    refusals: () => refusals,
    halted: () => halted,
  };
}
