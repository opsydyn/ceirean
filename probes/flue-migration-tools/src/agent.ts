import { fauxProvider } from '@earendil-works/pi-ai/providers/faux';
import { BunChildProcessSpawner, BunFileSystem, BunPath } from '@effect/platform-bun';
import { defineTool, init, useModel, useTool } from '@flue/runtime';
import { sqlite, start } from '@flue/runtime/node';
import { Layer, ManagedRuntime, Match } from 'effect';
import * as v from 'valibot';

import { BudgetChoice, type BudgetRefused, type LedgerState, OPENING_STATE } from './ledger.ts';
import { meterProvider } from './metered.ts';
import { MigrationToolError, type MigrationToolPolicy } from './policy.ts';
import { openToolSurface } from './tools.ts';

const services = Layer.merge(BunFileSystem.layer, BunPath.layer);
const platform = Layer.provideMerge(BunChildProcessSpawner.layer, services);

/**
 * A refusal the agent is allowed to see. It carries the policy's code and
 * nothing else — no path, no root, no errno, no host detail — so a refusal
 * cannot be used to map the filesystem outside the checkout by reading error
 * text. Flue serialises this message into the tool result the model reads, so
 * what it contains is exactly what the agent learns.
 */
export class ToolRefused extends Error {
  constructor(readonly code: string) {
    super(`Refused: ${code}`);
    this.name = 'ToolRefused';
  }
}

const contained = Match.instanceOf(MigrationToolError);
const codeOf = Match.type<unknown>().pipe(
  Match.when(contained, (error) => error.code),
  Match.orElse(() => 'Unavailable'),
);

export type AgentCall = Readonly<{
  tool: string;
  refused: string | undefined;
  /** The exact message handed to Flue, so a test can assert what leaked. */
  message: string | undefined;
}>;

export type FauxResponses = Parameters<ReturnType<typeof fauxProvider>['appendResponses']>[0];

export interface MigrationAgentHandle {
  /** Script the provider's turns before dispatching, as the faux provider requires. */
  script(responses: FauxResponses): void;
  dispatch(message: string): Promise<string>;
  calls(): ReadonlyArray<AgentCall>;
  providerCalls(): number;
  /** What the budget has reconciled and charged. */
  ledger(): LedgerState;
  /** Every budget refusal in order, so a test can assert which rule fired. */
  refusals(): ReadonlyArray<BudgetRefused['code']>;
  stop(): Promise<void>;
}

/**
 * The model the amendment to ADR-0004 chose, at the prices pinned in
 * `ledger.ts`. The faux provider carries terra's id and rates so the budget is
 * exercised against the real numbers; it still reaches no network and holds no
 * credential, and `priceProvider` is `openai` because that is the table's key
 * for this model whatever the faux provider calls itself.
 */
const FIXTURE = {
  /** What the faux provider calls itself. */
  provider: 'ceirean-migration',
  /** The price table's key for this model, whatever the provider is named. */
  priceProvider: 'openai',
  model: 'gpt-6.1-terra',
} as const;

/**
 * The slice-1 agent: the four tools bound to one policy, driven by the faux
 * provider.
 *
 * `providers` holds only the faux provider and `env` is empty, so there is no
 * credential to read and no provider that could reach the network. The caller
 * supplies the scripted responses; this slice spends nothing and proves the
 * tools, their bounds and their refusals as an agent actually reaches them.
 *
 * This module is a runtime boundary. Flue's tools return promises, so the tool
 * effects are executed here rather than returned, and the platform layer is
 * provided at this one place.
 */
export async function openMigrationAgent(options: {
  stateDir: string;
  instanceId: string;
  policy: MigrationToolPolicy;
  /**
   * The budget in front of the provider, as a choice that has to be stated.
   *
   * `BudgetChoice.Unmetered()` removes the cap entirely, and is only sound where
   * nothing can be spent: the faux provider, an empty environment and every turn
   * scripted, which is what the slice-1 and slice-2 tool-surface tests are. Any
   * path that could reach a real provider passes `BudgetChoice.Metered`.
   */
  budget: BudgetChoice;
}): Promise<MigrationAgentHandle> {
  const faux = fauxProvider({
    provider: FIXTURE.provider,
    models: [
      {
        id: FIXTURE.model,
        cost: { input: 1, output: 5, cacheRead: 0.05, cacheWrite: 1.25 },
        contextWindow: 272_000,
        maxTokens: 128_000,
      },
    ],
  });
  // The budget sits in front of the provider, so a refusal returns before the
  // provider is reached rather than after it has been paid for.
  const metered = BudgetChoice.$match(options.budget, {
    Unmetered: () => undefined,
    Metered: ({ budget }) =>
      meterProvider({ inner: faux.provider, priceProvider: FIXTURE.priceProvider, budget }),
  });
  const surface = openToolSurface(options.policy);
  // One runtime for this agent, built from the layer once rather than provided
  // per tool call. It is disposed with the agent, in `stop`.
  const runtime = ManagedRuntime.make(platform);
  const calls: AgentCall[] = [];

  function served<A>(tool: string, output: A) {
    calls.push({ tool, refused: undefined, message: undefined });
    return { output };
  }

  function refused(tool: string, cause: unknown): never {
    const failure = new ToolRefused(codeOf(cause));
    calls.push({ tool, refused: failure.code, message: failure.message });
    throw failure;
  }

  function readOne({ data }: { data: { path: string } }) {
    const effect = surface.readFile(data.path);
    const executed = runtime.runPromise(effect);
    return executed.then(
      (output) => served('read_file', output),
      (cause: unknown) => refused('read_file', cause),
    );
  }

  function writeOne({ data }: { data: { path: string; content: string } }) {
    const effect = surface.writeFile(data.path, data.content);
    const executed = runtime.runPromise(effect);
    return executed.then(
      (output) => served('write_file', output),
      (cause: unknown) => refused('write_file', cause),
    );
  }

  function searchAll({ data }: { data: { query: string } }) {
    const effect = surface.searchFiles(data.query);
    const executed = runtime.runPromise(effect);
    return executed.then(
      (output) => served('search_files', output),
      (cause: unknown) => refused('search_files', cause),
    );
  }

  function checkOne({ data }: { data: { name: string } }) {
    const effect = surface.runCheck(data.name);
    const executed = runtime.runPromise(effect);
    return executed.then(
      (output) => served('run_check', output),
      (cause: unknown) => refused('run_check', cause),
    );
  }

  const readFile = defineTool({
    name: 'read_file',
    description: 'Read one UTF-8 text file from the checkout, by a path relative to its root.',
    input: v.object({ path: v.string() }),
    run: readOne,
  });

  const writeFile = defineTool({
    name: 'write_file',
    description: 'Replace one file under a writable prefix of the checkout with the given text.',
    input: v.object({ path: v.string(), content: v.string() }),
    run: writeOne,
  });

  const searchFiles = defineTool({
    name: 'search_files',
    description:
      'Find lines in the checkout containing a literal substring. The query is not a pattern.',
    input: v.object({ query: v.string() }),
    run: searchAll,
  });

  const runCheck = defineTool({
    name: 'run_check',
    description:
      'Run one named check from the policy. Returns its exit code and its output, ' +
      'bounded and with absolute paths removed.',
    input: v.object({ name: v.string() }),
    run: checkOne,
  });

  function MigrationAgent() {
    useModel(`${FIXTURE.provider}/${FIXTURE.model}`);
    useTool(readFile);
    useTool(writeFile);
    useTool(searchFiles);
    useTool(runCheck);
    return [
      'Apply the requested change to the checkout using the tools provided.',
      'Paths are relative to the checkout root. A refusal is final: do not retry it',
      'with a different spelling of the same path.',
      'run_check reports an exit code and the check’s own output. Read that output:',
      'a failing check usually names the files it objected to, and those names are how',
      'the real surface of a change is found.',
    ].join(' ');
  }

  const flue = await start({
    agents: [MigrationAgent],
    db: sqlite(`${options.stateDir}/flue.db`),
    env: {},
    providers: [metered?.provider ?? faux.provider],
  });
  const agent = init(MigrationAgent, { id: options.instanceId });
  let stopping: Promise<void> | undefined;
  return {
    script: (responses) => faux.appendResponses(responses),
    async dispatch(message) {
      const receipt = await agent.dispatch(message);
      const reply = await agent.read(receipt.submissionId);
      return reply.text;
    },
    calls: () => calls,
    providerCalls: () => faux.state.callCount,
    ledger: () => metered?.state() ?? OPENING_STATE,
    refusals: () => metered?.refusals() ?? [],
    stop: () => (stopping ??= flue.stop().finally(() => runtime.dispose())),
  };
}
