export type OutboxEntryStatus = "pending" | "retrying" | "succeeded" | "failed" | "discarded";

export type OutboxStateTransition = "retry" | "succeed" | "fail" | "discard";

interface TransitionableOutboxEntry {
  readonly id: string;
  readonly status: OutboxEntryStatus;
  readonly attemptCount: number;
  readonly maxAttempts: number;
}

export interface OutboxLifecycleState {
  readonly status: OutboxEntryStatus;
  readonly unresolved: boolean;
  readonly terminal: boolean;
  readonly readyForReplay: boolean;
  readonly transitionTargets: Readonly<Partial<Record<OutboxStateTransition, OutboxEntryStatus>>>;
  canTransition(entry: TransitionableOutboxEntry, transition: OutboxStateTransition): boolean;
  transition(entry: TransitionableOutboxEntry, transition: OutboxStateTransition): OutboxEntryStatus;
}

type OutboxLifecycleStateConfig = Pick<
  OutboxLifecycleState,
  "readyForReplay" | "status" | "terminal" | "transitionTargets" | "unresolved"
>;

const createOutboxLifecycleState = (
  config: OutboxLifecycleStateConfig
): OutboxLifecycleState => ({
  ...config,
  canTransition: (entry, transition) => {
    try {
      assertCanTransition(config, entry, transition);
      return true;
    } catch {
      return false;
    }
  },
  transition: (entry, transition) => {
    assertCanTransition(config, entry, transition);
    return config.transitionTargets[transition] as OutboxEntryStatus;
  }
});

const OUTBOX_LIFECYCLE_STATES: Record<OutboxEntryStatus, OutboxLifecycleState> = {
  pending: createOutboxLifecycleState({
    status: "pending",
    unresolved: true,
    terminal: false,
    readyForReplay: true,
    transitionTargets: {
      retry: "retrying",
      succeed: "succeeded",
      fail: "failed",
      discard: "discarded"
    }
  }),
  retrying: createOutboxLifecycleState({
    status: "retrying",
    unresolved: true,
    terminal: false,
    readyForReplay: false,
    transitionTargets: {
      succeed: "succeeded",
      fail: "failed",
      discard: "discarded"
    }
  }),
  failed: createOutboxLifecycleState({
    status: "failed",
    unresolved: true,
    terminal: false,
    readyForReplay: true,
    transitionTargets: {
      retry: "retrying",
      succeed: "succeeded",
      fail: "failed",
      discard: "discarded"
    }
  }),
  succeeded: createOutboxLifecycleState({
    status: "succeeded",
    unresolved: false,
    terminal: true,
    readyForReplay: false,
    transitionTargets: {}
  }),
  discarded: createOutboxLifecycleState({
    status: "discarded",
    unresolved: false,
    terminal: true,
    readyForReplay: false,
    transitionTargets: {}
  })
};

export const getOutboxLifecycleState = (status: OutboxEntryStatus): OutboxLifecycleState =>
  OUTBOX_LIFECYCLE_STATES[status];

export const canTransitionOutboxEntry = (
  entry: TransitionableOutboxEntry,
  transition: OutboxStateTransition
): boolean => getOutboxLifecycleState(entry.status).canTransition(entry, transition);

export const transitionOutboxEntryStatus = (
  entry: TransitionableOutboxEntry,
  transition: OutboxStateTransition
): OutboxEntryStatus => getOutboxLifecycleState(entry.status).transition(entry, transition);

export const isOutboxStatusTerminal = (status: OutboxEntryStatus): boolean =>
  getOutboxLifecycleState(status).terminal;

export const isOutboxStatusUnresolved = (status: OutboxEntryStatus): boolean =>
  getOutboxLifecycleState(status).unresolved;

export const isOutboxStatusReadyForReplay = (status: OutboxEntryStatus): boolean =>
  getOutboxLifecycleState(status).readyForReplay;

const assertCanTransition = (
  state: OutboxLifecycleStateConfig,
  entry: TransitionableOutboxEntry,
  transition: OutboxStateTransition
): void => {
  if (!state.transitionTargets[transition]) {
    throw invalidTransitionError(entry, transition);
  }

  if (transition === "retry" && entry.attemptCount >= entry.maxAttempts) {
    throw new Error(`Cannot retry outbox entry ${entry.id}; retry budget is exhausted.`);
  }
};

const invalidTransitionError = (
  entry: TransitionableOutboxEntry,
  transition: OutboxStateTransition
): Error => {
  if (entry.status === "retrying" && transition === "retry") {
    return new Error(`Cannot retry outbox entry ${entry.id} because it is already retrying.`);
  }

  return new Error(`Cannot ${transition} ${entry.status} outbox entry ${entry.id}.`);
};
