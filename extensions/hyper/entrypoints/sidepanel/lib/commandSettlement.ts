import type {
  CommandSettlementOutcome,
  CommandStatus,
  CommandStatusTable,
} from '../../lib/modelActions';

/**
 * Folds reported statuses into the table a view has accumulated. The overlay
 * layer reads it to retire an optimistic edit against the command that carries
 * it, and a settlement waiter reads it for a command that settled early.
 */
export function mergeCommandStatuses(
  table: CommandStatusTable,
  statuses: readonly CommandStatus[],
): CommandStatusTable {
  if (statuses.length === 0) return table;
  return {
    ...table,
    ...Object.fromEntries(statuses.map((status) => [status.commandId, status])),
  };
}

/**
 * Resolves the waiters a caller registered when it asked to be told an intent
 * had settled. The status table is view state and lives with the rest of it;
 * the waiters are promises, so they live here.
 *
 * It holds no React or browser state, so the settlement rules - a pending status
 * never settles a waiter, a waiter settles at most once, and a dropped port
 * fails every outstanding one - can be tested without a rendered hook.
 *
 * A waiter is taken only once its intent is accepted. Until then the command is
 * not in the model, and the client may still send it on a later connection, so a
 * drop before acceptance has nothing of it to settle.
 */
export interface CommandSettlementTracker {
  /**
   * Waits for an accepted command to settle. Its terminal status can be reported
   * before its acceptance, so one already recorded settles the waiter at once.
   */
  waitFor(commandId: string): Promise<CommandSettlementOutcome>;
  /** Settles every waiter the reported statuses resolve. */
  settle(statuses: readonly CommandStatus[]): void;
  /** Fails every outstanding waiter, because a dropped port settles nothing. */
  releaseAll(): void;
}

const settlementOf = (status: CommandStatus): CommandSettlementOutcome =>
  ({ result: status.result, succeeded: status.phase === 'succeeded' });

/** Creates the waiters over the status table that `statuses` reads. */
export function createCommandSettlementTracker(
  statuses: () => CommandStatusTable,
): CommandSettlementTracker {
  const waiters = new Map<string, (outcome: CommandSettlementOutcome) => void>();
  return {
    waitFor(commandId) {
      const known = statuses()[commandId];
      if (known && known.phase !== 'pending') return Promise.resolve(settlementOf(known));
      return new Promise<CommandSettlementOutcome>((resolve) => {
        waiters.set(commandId, resolve);
      });
    },
    settle(reported) {
      for (const status of reported) {
        if (status.phase === 'pending') continue;
        const settle = waiters.get(status.commandId);
        if (!settle) continue;
        waiters.delete(status.commandId);
        settle(settlementOf(status));
      }
    },
    releaseAll() {
      for (const settle of [...waiters.values()]) settle({ dropped: true, succeeded: false });
      waiters.clear();
    },
  };
}
