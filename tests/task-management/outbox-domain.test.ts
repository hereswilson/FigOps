import { describe, expect, it } from "vitest";
import {
  createOutboxEntry,
  discardOutboxEntry,
  failOutboxEntry,
  retryOutboxEntry,
  succeedOutboxEntry
} from "@modules/task-management/Domain/OutboxEntry";

const pendingEntry = () =>
  createOutboxEntry({
    id: "outbox-1",
    operation: "task.addComment",
    payload: {
      itemId: "UX-12",
      markdownMessage: "Private design note with customer@example.com",
      connection: {
        provider: "jira-cloud",
        email: "designer@example.com",
        apiToken: "secret-token"
      }
    },
    idempotencyKey: "jira-cloud:UX-12:add-comment:content-hash",
    correlationId: "correlation-1",
    createdAt: "2026-06-04T14:00:00.000Z",
    maxAttempts: 3
  });

describe("task-management local resilient outbox domain", () => {
  it("creates pending entries with redacted payload summaries and recovery identities", () => {
    const entry = pendingEntry();

    expect(entry).toMatchObject({
      id: "outbox-1",
      operation: "task.addComment",
      status: "pending",
      attemptCount: 0,
      maxAttempts: 3,
      idempotencyKey: "jira-cloud:UX-12:add-comment:content-hash",
      correlationId: "correlation-1",
      createdAt: "2026-06-04T14:00:00.000Z",
      updatedAt: "2026-06-04T14:00:00.000Z"
    });
    expect(entry.payloadSummary).toEqual({
      format: "redacted-json",
      fieldPaths: [
        "connection.apiToken",
        "connection.email",
        "connection.provider",
        "itemId",
        "markdownMessage"
      ],
      redactedFieldPaths: ["connection.apiToken", "connection.email"],
      sizeBytes: expect.any(Number)
    });
    expect(JSON.stringify(entry.payloadSummary)).not.toContain("secret-token");
    expect(JSON.stringify(entry.payloadSummary)).not.toContain("designer@example.com");
    expect(JSON.stringify(entry.payloadSummary)).not.toContain("Private design note");
  });

  it("moves entries through retry, success, failed, and discard transitions", () => {
    const retrying = retryOutboxEntry(pendingEntry(), {
      retriedAt: "2026-06-04T14:01:00.000Z"
    });

    expect(retrying).toMatchObject({
      status: "retrying",
      attemptCount: 1,
      updatedAt: "2026-06-04T14:01:00.000Z"
    });
    expect(retrying.nextAttemptAt).toBeUndefined();

    expect(
      succeedOutboxEntry(retrying, { succeededAt: "2026-06-04T14:02:00.000Z" })
    ).toMatchObject({
      status: "succeeded",
      succeededAt: "2026-06-04T14:02:00.000Z",
      updatedAt: "2026-06-04T14:02:00.000Z"
    });

    const failed = failOutboxEntry(retrying, {
      failedAt: "2026-06-04T14:03:00.000Z",
      error: "Network unavailable",
      nextAttemptAt: "2026-06-04T14:08:00.000Z"
    });
    expect(failed).toMatchObject({
      status: "failed",
      lastError: "Network unavailable",
      nextAttemptAt: "2026-06-04T14:08:00.000Z",
      updatedAt: "2026-06-04T14:03:00.000Z"
    });

    expect(
      discardOutboxEntry(failed, {
        discardedAt: "2026-06-04T14:04:00.000Z",
        reason: "Superseded by a newer write"
      })
    ).toMatchObject({
      status: "discarded",
      discardReason: "Superseded by a newer write",
      discardedAt: "2026-06-04T14:04:00.000Z"
    });
  });

  it("protects terminal entries and retry budgets", () => {
    const retrying = retryOutboxEntry(pendingEntry(), {
      retriedAt: "2026-06-04T14:01:00.000Z"
    });
    const succeeded = succeedOutboxEntry(retrying, {
      succeededAt: "2026-06-04T14:02:00.000Z"
    });
    const exhausted = {
      ...failOutboxEntry(retrying, {
        failedAt: "2026-06-04T14:03:00.000Z",
        error: "Still offline"
      }),
      attemptCount: 3
    };

    expect(() =>
      retryOutboxEntry(succeeded, { retriedAt: "2026-06-04T14:05:00.000Z" })
    ).toThrow("succeeded");
    expect(() =>
      discardOutboxEntry(succeeded, {
        discardedAt: "2026-06-04T14:05:00.000Z",
        reason: "Already sent"
      })
    ).toThrow("succeeded");
    expect(() =>
      retryOutboxEntry(exhausted, { retriedAt: "2026-06-04T14:05:00.000Z" })
    ).toThrow("retry budget");
  });
});
