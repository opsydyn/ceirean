import { expect, test } from 'bun:test';

import type { AssistantMessage } from '@earendil-works/pi-ai';
import { fauxAssistantMessage } from '@earendil-works/pi-ai/providers/faux';

import { type MigrationAgentHandle, openMigrationAgent } from '../src/agent.ts';
import { ADR_0004_BUDGET, type Budget, BudgetChoice } from '../src/ledger.ts';
import { estimateTokens } from '../src/metered.ts';
import type { MigrationToolPolicy } from '../src/policy.ts';
import { withCheckout, withStateDirectory } from './checkout.ts';

/**
 * The budget as an agent actually meets it. The property that matters is not
 * that a refusal is reported but that **the provider is never reached**: a cap
 * checked after the call would report the same refusal having already spent the
 * money. Every test here asserts `providerCalls()`.
 */

async function withAgent(
  policy: MigrationToolPolicy,
  budget: Budget,
  body: (agent: MigrationAgentHandle) => Promise<void>,
) {
  await withStateDirectory(async (stateDir) => {
    let agent: MigrationAgentHandle | undefined;
    await Promise.resolve()
      .then(async () => {
        agent = await openMigrationAgent({
          stateDir,
          instanceId: 'budget',
          policy,
          budget: BudgetChoice.Metered({ budget }),
        });
        await body(agent);
      })
      .finally(() => agent?.stop());
  });
}

/** A cap too small for any call to fit under, however short the transcript. */
const EXHAUSTED: Budget = { perRun: 0.000_001, total: 25, maxTokens: 8_192 };
/** Room for one call in the run, but no room left in the total. */
const TOTAL_SPENT: Budget = { perRun: 8, total: 0.000_001, maxTokens: 8_192 };

test('a per-run cap the call cannot fit under refuses before the provider is reached', async () => {
  await withCheckout(async ({ policy }) => {
    await withAgent(policy, EXHAUSTED, async (agent) => {
      agent.script([fauxAssistantMessage('never asked')]);
      await agent.dispatch('say hello');
      expect(agent.providerCalls()).toBe(0);
      expect(agent.refusals()).toEqual(['PerRunExceeded']);
      expect(agent.ledger()).toEqual({ run: 0, total: 0, calls: 0 });
    });
  });
});

test('the total cap refuses before the provider is reached, with the run cap untouched', async () => {
  await withCheckout(async ({ policy }) => {
    await withAgent(policy, TOTAL_SPENT, async (agent) => {
      agent.script([fauxAssistantMessage('never asked')]);
      await agent.dispatch('say hello');
      expect(agent.providerCalls()).toBe(0);
      expect(agent.refusals()).toEqual(['TotalExceeded']);
    });
  });
});

test('a refused run spends nothing and leaves no scripted response consumed', async () => {
  await withCheckout(async ({ policy }) => {
    await withAgent(policy, EXHAUSTED, async (agent) => {
      agent.script([fauxAssistantMessage('never asked')]);
      await agent.dispatch('say hello');
      expect(agent.providerCalls()).toBe(0);
      // The response is still queued: nothing took it, because nothing called.
      expect(agent.ledger().calls).toBe(0);
    });
  });
});

test('a call within budget reaches the provider', async () => {
  await withCheckout(async ({ policy }) => {
    await withAgent(policy, ADR_0004_BUDGET, async (agent) => {
      agent.script([fauxAssistantMessage('hello')]);
      expect(await agent.dispatch('say hello')).toBe('hello');
      expect(agent.providerCalls()).toBe(1);
    });
  });
});

/**
 * The offline half of the charging path, which is now exercised rather than
 * only refused.
 *
 * `fauxProvider` estimates token counts and reports `cost.total: 0` for them
 * unconditionally. That used to halt the ledger, because the cost cross-check
 * read a zero and could not tell a provider that prices nothing from one that
 * prices differently. ADR-0004's third amendment removed that check — the
 * counts are the wire fact and the dollars come from the pinned table, so a
 * provider reporting no money is no obstacle to charging for what it used.
 */
function aCompletedCallIsChargedFromTheTable(agent: MigrationAgentHandle) {
  const ledger = agent.ledger();
  expect(agent.refusals()).toEqual([]);
  expect(ledger.calls).toBe(1);
  // Charged from the provider's reported token counts, so above zero and far
  // under the ceiling the call was admitted against.
  expect(ledger.run).toBeGreaterThan(0);
  expect(ledger.run).toBe(ledger.total);
  expect(ledger.run).toBeLessThan(ADR_0004_BUDGET.perRun);
}

test('a completed call is charged from the table on the reported tokens', async () => {
  await withCheckout(async ({ policy }) => {
    await withAgent(policy, ADR_0004_BUDGET, async (agent) => {
      agent.script([fauxAssistantMessage('hello')]);
      expect(await agent.dispatch('say hello')).toBe('hello');
      expect(agent.providerCalls()).toBe(1);
      aCompletedCallIsChargedFromTheTable(agent);
    });
  });
});

/**
 * The tier refusal end to end, which is the check that replaced the one
 * ADR-0004's third amendment removed. A transcript larger than the rates were
 * read for is refused before the provider is reached, where the old post-call
 * comparison could only ever have caught it afterwards — and on this stack
 * could not have caught it at all.
 */
test('a transcript past the priced tier refuses before the provider is reached', async () => {
  await withCheckout(async ({ policy }) => {
    await withAgent(policy, ADR_0004_BUDGET, async (agent) => {
      agent.script([fauxAssistantMessage('never asked')]);
      // Past 272K estimated tokens at 2.5 bytes per token, and nowhere near the
      // $8 cap, so the tier is the only thing that can be refusing it.
      await agent.dispatch('x'.repeat(800_000));
      expect(agent.providerCalls()).toBe(0);
      expect(agent.refusals()).toEqual(['TierUnpriced']);
      expect(agent.ledger()).toEqual({ run: 0, total: 0, calls: 0 });
    });
  });
});

// --- the halt ---------------------------------------------------------------

/**
 * A response that never says what it used.
 *
 * The faux provider takes a factory for a turn, so a rejected one is a real
 * stream whose result never arrives — which is what a provider dying mid-answer
 * looks like from here. The call reached the provider and may well be billed;
 * the ledger cannot know for what, so it halts.
 */
function neverReportsItsUsage(): Promise<AssistantMessage> {
  return Promise.reject(new Error('the response never reported its usage'));
}

function swallow() {
  return undefined;
}

/**
 * Let the meter's own observation of the stream finish. `settle` watches the
 * response rather than consuming it, so its verdict lands a turn of the
 * microtask queue after the dispatch that failed.
 */
function settled() {
  return new Promise(queue);
}

function queue(resolve: (value: undefined) => void) {
  setTimeout(() => resolve(undefined), 0);
}

/**
 * The property that matters after a call the ledger could not account for: it
 * stops, and the call after it does not reach the provider at all. A run that
 * kept going from there would be spending against a figure it knows to be
 * incomplete, which is the one thing a cap cannot survive.
 */
test('a call the ledger cannot account for halts it, and the next never calls', async () => {
  await withCheckout(async ({ policy }) => {
    await withAgent(policy, ADR_0004_BUDGET, async (agent) => {
      agent.script([neverReportsItsUsage, fauxAssistantMessage('never asked')]);
      await agent.dispatch('say hello').then(swallow, swallow);
      await settled();
      expect(agent.providerCalls()).toBe(1);
      expect(agent.refusals()).toContain('UsageUnreported');
      await agent.dispatch('say hello again').then(swallow, swallow);
      // Still one. The halt holds across dispatches, not just within one.
      expect(agent.providerCalls()).toBe(1);
      expect(agent.ledger()).toEqual({ run: 0, total: 0, calls: 0 });
    });
  });
});

// --- the transcript estimate ------------------------------------------------

test('the transcript estimate errs upward, never downward', () => {
  // 1000 characters of message content cannot be more than 1000 tokens, and the
  // estimate must not come in under the truth, so it sits above a realistic
  // 3.5-bytes-per-token figure and below one token per character.
  const messages = [{ role: 'user', content: 'x'.repeat(1_000) }];
  const estimated = estimateTokens({ messages });
  expect(estimated).toBeGreaterThan(Math.ceil(1_000 / 3.5));
  expect(estimated).toBeLessThan(1_100);
});

test('a transcript too deep to walk is charged generously rather than skipped', () => {
  // The walk is depth-bounded, which is what makes it total: a structure that
  // could never be serialized — and so could never reach a provider at all —
  // still returns a number instead of throwing. Past the bound a node is charged
  // generously, so the error is upward, which is the only direction allowed.
  const circular: { messages: unknown[] } = { messages: [] };
  circular.messages.push(circular);
  const deep = estimateTokens(circular);
  const shallow = estimateTokens({
    messages: [{ role: 'user', content: 'hello' }],
  });
  expect(deep).toBeGreaterThan(shallow * 10);
  expect(Number.isFinite(deep)).toBe(true);
});
