import { expect, test } from 'bun:test';

import { fauxAssistantMessage, fauxToolCall } from '@earendil-works/pi-ai/providers/faux';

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
 * The offline limit of this slice, asserted rather than assumed.
 *
 * `fauxProvider` estimates token counts and then reports `cost.total: 0` for
 * them unconditionally — `withUsageEstimate` overwrites any cost a scripted
 * message carries. So a provider that prices nothing is the only kind available
 * here, the cross-check refuses with `CostUnpriced`, and the ledger halts. The
 * positive side of reconciliation is proven in `ledger.test.ts` against a
 * hand-built `Usage`, and end to end it needs a real provider: slice 3's gated
 * half. Making the faux provider report a cost we computed ourselves would be
 * checking this table against itself.
 */
test('a provider that prices nothing halts the ledger after one call', async () => {
  await withCheckout(async ({ policy }) => {
    await withAgent(policy, ADR_0004_BUDGET, async (agent) => {
      agent.script([
        fauxAssistantMessage(fauxToolCall('read_file', { path: 'src/index.ts' }), {
          stopReason: 'toolUse',
        }),
        fauxAssistantMessage('done'),
      ]);
      await agent.dispatch('read the file');
      // One call made, the tool ran, and the second turn was refused: the
      // reconcile failure stops the next call rather than the current one.
      expect(agent.providerCalls()).toBe(1);
      expect(agent.refusals()).toEqual(['CostUnpriced', 'CostUnpriced']);
      expect(agent.ledger()).toEqual({ run: 0, total: 0, calls: 0 });
    });
  });
});

test('a halted ledger refuses the next dispatch without calling the provider', async () => {
  await withCheckout(async ({ policy }) => {
    await withAgent(policy, ADR_0004_BUDGET, async (agent) => {
      agent.script([fauxAssistantMessage('first'), fauxAssistantMessage('second')]);
      expect(await agent.dispatch('say hello')).toBe('first');
      expect(agent.providerCalls()).toBe(1);
      await agent.dispatch('say hello again');
      // Still one. The halt from the first call's reconcile holds across
      // dispatches, not just within one.
      expect(agent.providerCalls()).toBe(1);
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
  const shallow = estimateTokens({ messages: [{ role: 'user', content: 'hello' }] });
  expect(deep).toBeGreaterThan(shallow * 10);
  expect(Number.isFinite(deep)).toBe(true);
});
