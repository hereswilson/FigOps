import { describe, expect, it } from "vitest";
import type {
  OutboxEntry,
  OutboxEntryStatus
} from "@modules/task-management/Domain/OutboxEntry";
import {
  canTransitionOutboxEntry,
  getOutboxLifecycleState,
  transitionOutboxEntryStatus,
  type OutboxStateTransition
} from "@modules/task-management/Domain/OutboxStateMachine";

const entryWithStatus = (
  status: OutboxEntryStatus,
  overrides: Partial<OutboxEntry> = {}
): OutboxEntry => ({
  id: `outbox-${status}`,
  operation: "task.addComment",
  payload: {
    itemId: "UX-12",
    markdownMessage: "Spacing note"
  },
  payloadSummary: {
    format: "redacted-json",
    fieldPaths: ["itemId", "markdownMessage"],
    redactedFieldPaths: [],
    sizeBytes: 64
  },
  idempotencyKey: `idempotency-${status}`,
  correlationId: "correlation-1",
  status,
  attemptCount: status === "retrying" ? 1 : 0,
  maxAttempts: 3,
  createdAt: "2026-06-04T14:00:00.000Z",
  updatedAt: "2026-06-04T14:00:00.000Z",
  ...overrides
});

const validTransitions = [
  ["pending", "retry", "retrying"],
  ["pending", "succeed", "succeeded"],
  ["pending", "fail", "failed"],
  ["pending", "discard", "discarded"],
  ["retrying", "succeed", "succeeded"],
  ["retrying", "fail", "failed"],
  ["retrying", "discard", "discarded"],
  ["failed", "retry", "retrying"],
  ["failed", "succeed", "succeeded"],
  ["failed", "fail", "failed"],
  ["failed", "discard", "discarded"]
] as const satisfies readonly (readonly [
  OutboxEntryStatus,
  OutboxStateTransition,
  OutboxEntryStatus
])[];

describe("task-management outbox State pattern", () => {
  it("makes queued, retrying, failed, and terminal state capabilities explicit", () => {
    expect(getOutboxLifecycleState("pending")).toMatchObject({
      status: "pending",
      unresolved: true,
      terminal: false,
      readyForReplay: true
    });
    expect(getOutboxLifecycleState("retrying")).toMatchObject({
      status: "retrying",
      unresolved: true,
      terminal: false,
      readyForReplay: false
    });
    expect(getOutboxLifecycleState("failed")).toMatchObject({
      status: "failed",
      unresolved: true,
      terminal: false,
      readyForReplay: true
    });
    expect(getOutboxLifecycleState("succeeded")).toMatchObject({
      status: "succeeded",
      unresolved: false,
      terminal: true,
      readyForReplay: false
    });
    expect(getOutboxLifecycleState("discarded")).toMatchObject({
      status: "discarded",
      unresolved: false,
      terminal: true,
      readyForReplay: false
    });
  });

  it.each(validTransitions)(
    "allows %s entries to %s into %s",
    (status, transition, expectedStatus) => {
      const entry = entryWithStatus(status);

      expect(canTransitionOutboxEntry(entry, transition)).toBe(true);
      expect(transitionOutboxEntryStatus(entry, transition)).toBe(expectedStatus);
    }
  );

  it("rejects retrying entries that are already in flight", () => {
    const entry = entryWithStatus("retrying");

    expect(canTransitionOutboxEntry(entry, "retry")).toBe(false);
    expect(() => transitionOutboxEntryStatus(entry, "retry")).toThrow("already retrying");
  });

  it("rejects failed queued entries with exhausted retry budgets", () => {
    const entry = entryWithStatus("failed", {
      attemptCount: 3,
      maxAttempts: 3
    });

    expect(canTransitionOutboxEntry(entry, "retry")).toBe(false);
    expect(() => transitionOutboxEntryStatus(entry, "retry")).toThrow("retry budget");
  });

  it("rejects all transitions from terminal states", () => {
    const transitions = ["retry", "succeed", "fail", "discard"] as const;

    for (const status of ["succeeded", "discarded"] as const) {
      const entry = entryWithStatus(status);

      for (const transition of transitions) {
        expect(canTransitionOutboxEntry(entry, transition)).toBe(false);
        expect(() => transitionOutboxEntryStatus(entry, transition)).toThrow(
          `Cannot ${transition} ${status} outbox entry ${entry.id}.`
        );
      }
    }
  });
});
