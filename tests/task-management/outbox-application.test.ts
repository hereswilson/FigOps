import { describe, expect, it } from "vitest";
import { vi } from "vitest";
import {
  DiscardOutboxEntryHandler,
  EnqueueOutboxEntryHandler,
  GetOutboxReadModelHandler,
  ReplayOutboxEntryHandler,
  TaskWriteOutbox,
  RetryOutboxEntryHandler
} from "@modules/task-management/Application/OutboxHandlers";
import {
  AddCommentCommand,
  AddCommentHandler,
  MockSourceControlReader,
  StaticTaskProviderRegistry,
  TaskCommentAddedEvent,
  TaskOutboxUpdatedEvent
} from "@modules/task-management";
import {
  createOutboxEntry,
  failOutboxEntry,
  type OutboxEntry,
  type OutboxRepository
} from "@modules/task-management/Domain/OutboxEntry";
import { createTaskReaderFixture } from "./taskFixtures";

class RecordingOutboxRepository implements OutboxRepository {
  readonly entries = new Map<string, OutboxEntry>();
  readonly saved: OutboxEntry[] = [];

  async save(entry: OutboxEntry): Promise<void> {
    this.entries.set(entry.id, entry);
    this.saved.push(entry);
  }

  async get(id: string): Promise<OutboxEntry | null> {
    return this.entries.get(id) ?? null;
  }

  async findByIdempotencyKey(idempotencyKey: string): Promise<OutboxEntry | null> {
    return [...this.entries.values()].find((entry) => entry.idempotencyKey === idempotencyKey) ?? null;
  }

  async listReady(_readyAt: string): Promise<readonly OutboxEntry[]> {
    return [...this.entries.values()];
  }

  async listUnresolved(): Promise<readonly OutboxEntry[]> {
    return [...this.entries.values()].filter((entry) =>
      ["pending", "retrying", "failed"].includes(entry.status)
    );
  }
}

describe("task-management outbox application handlers", () => {
  it("enqueues new writes and returns the existing entry for matching idempotency keys", async () => {
    const repository = new RecordingOutboxRepository();
    const handler = new EnqueueOutboxEntryHandler(repository, () => "2026-06-04T14:00:00.000Z");

    const entry = await handler.handle({
      id: "outbox-1",
      operation: "task.pushHandoffStatus",
      payload: { itemId: "UX-12", status: "Ready for dev" },
      idempotencyKey: "jira-cloud:UX-12:handoff:ready",
      correlationId: "correlation-1",
      maxAttempts: 2
    });
    const duplicate = await handler.handle({
      id: "outbox-2",
      operation: "task.pushHandoffStatus",
      payload: { itemId: "UX-12", status: "Ready for dev" },
      idempotencyKey: "jira-cloud:UX-12:handoff:ready",
      correlationId: "correlation-2",
      maxAttempts: 2
    });

    expect(entry).toMatchObject({
      id: "outbox-1",
      status: "pending",
      idempotencyKey: "jira-cloud:UX-12:handoff:ready",
      correlationId: "correlation-1"
    });
    expect(duplicate).toEqual(entry);
    expect(repository.saved).toHaveLength(1);
  });

  it("persists retry and discard transitions", async () => {
    const repository = new RecordingOutboxRepository();
    await repository.save(
      createOutboxEntry({
        id: "outbox-1",
        operation: "task.addComment",
        payload: { itemId: "UX-12", markdownMessage: "Spacing note" },
        idempotencyKey: "jira-cloud:UX-12:comment:spacing",
        correlationId: "correlation-1",
        createdAt: "2026-06-04T14:00:00.000Z",
        maxAttempts: 3
      })
    );

    const retrying = await new RetryOutboxEntryHandler(
      repository,
      () => "2026-06-04T14:01:00.000Z"
    ).handle({ entryId: "outbox-1" });
    const discarded = await new DiscardOutboxEntryHandler(
      repository,
      () => "2026-06-04T14:02:00.000Z"
    ).handle({ entryId: "outbox-1", reason: "No longer needed" });

    expect(retrying).toMatchObject({ status: "retrying", attemptCount: 1 });
    expect(discarded).toMatchObject({
      status: "discarded",
      discardReason: "No longer needed",
      discardedAt: "2026-06-04T14:02:00.000Z"
    });
    await expect(repository.get("outbox-1")).resolves.toEqual(discarded);
  });

  it("treats missing entries as application errors", async () => {
    const repository = new RecordingOutboxRepository();

    await expect(
      new RetryOutboxEntryHandler(repository, () => "2026-06-04T14:01:00.000Z").handle({
        entryId: "missing"
      })
    ).rejects.toThrow("missing");
  });

  it("queues failed task writes and replays them through provider ports", async () => {
    const repository = new RecordingOutboxRepository();
    const published = vi.fn();
    const writer = {
      addComment: vi.fn()
        .mockRejectedValueOnce(new Error("HTTP 503 provider unavailable"))
        .mockResolvedValueOnce(true),
      pushDesignSpec: vi.fn(async () => true),
      pushHandoffStatus: vi.fn(async () => true)
    };
    const registry = new StaticTaskProviderRegistry({
      "azure-devops": {
        reader: createTaskReaderFixture(),
        writer,
        sourceControl: new MockSourceControlReader()
      }
    });
    const resolver = {
      resolve: async () => ({
        provider: "azure-devops" as const,
        organization: "org",
        project: "project",
        pat: "pat"
      }),
      resolveSourceControl: async () => ({
        provider: "azure-devops" as const,
        organization: "org",
        project: "project",
        pat: "pat"
      })
    };
    const outbox = new TaskWriteOutbox(
      repository,
      () => "2026-06-04T14:00:00.000Z",
      () => "outbox-1",
      () => "correlation-1"
    );

    await expect(
      new AddCommentHandler(resolver, registry, published, outbox).handle(
        new AddCommentCommand("42", "Spacing mismatch.")
      )
    ).resolves.toBe(false);

    await expect(repository.get("outbox-1")).resolves.toMatchObject({
      id: "outbox-1",
      operation: "task.addComment",
      status: "failed",
      payload: {
        provider: "azure-devops",
        itemId: "42",
        markdownMessage: "Spacing mismatch."
      },
      lastError: "HTTP 503 provider unavailable"
    });
    expect(published).not.toHaveBeenCalledWith(expect.any(TaskCommentAddedEvent));
    expect(published).toHaveBeenCalledWith(new TaskOutboxUpdatedEvent());

    await expect(
      new ReplayOutboxEntryHandler(
        repository,
        resolver,
        registry,
        published,
        () => "2026-06-04T14:01:00.000Z"
      ).handle({ entryId: "outbox-1" })
    ).resolves.toMatchObject({
      id: "outbox-1",
      status: "succeeded",
      succeededAt: "2026-06-04T14:01:00.000Z"
    });
    expect(writer.addComment).toHaveBeenCalledTimes(2);
    expect(published).toHaveBeenCalledWith(new TaskCommentAddedEvent("42", "azure-devops"));
  });

  it("coalesces concurrent failed-write enqueues by idempotency key", async () => {
    const repository = new RecordingOutboxRepository();
    let id = 0;
    const outbox = new TaskWriteOutbox(
      repository,
      () => "2026-06-04T14:00:00.000Z",
      () => `outbox-${++id}`,
      () => `correlation-${id}`
    );

    const [first, second] = await Promise.all([
      outbox.enqueueFailedWrite({
        operation: "task.addComment",
        provider: "azure-devops",
        itemId: "42",
        payload: { markdownMessage: "Spacing mismatch." },
        error: new Error("HTTP 503")
      }),
      outbox.enqueueFailedWrite({
        operation: "task.addComment",
        provider: "azure-devops",
        itemId: "42",
        payload: { markdownMessage: "Spacing mismatch." },
        error: new Error("HTTP 503")
      })
    ]);

    expect(first).toEqual(second);
    expect(repository.entries.size).toBe(1);
    expect(repository.saved).toHaveLength(1);
  });

  it("coalesces concurrent replay attempts for the same queued write", async () => {
    const repository = new RecordingOutboxRepository();
    const published = vi.fn();
    const writer = {
      addComment: vi.fn(async () => true),
      pushDesignSpec: vi.fn(async () => true),
      pushHandoffStatus: vi.fn(async () => true)
    };
    const registry = new StaticTaskProviderRegistry({
      "azure-devops": {
        reader: createTaskReaderFixture(),
        writer,
        sourceControl: new MockSourceControlReader()
      }
    });
    const resolver = {
      resolve: async () => ({
        provider: "azure-devops" as const,
        organization: "org",
        project: "project",
        pat: "pat"
      }),
      resolveSourceControl: async () => ({
        provider: "azure-devops" as const,
        organization: "org",
        project: "project",
        pat: "pat"
      })
    };
    const failed = failOutboxEntry(
      createOutboxEntry({
        id: "outbox-1",
        operation: "task.addComment",
        payload: {
          provider: "azure-devops",
          itemId: "42",
          markdownMessage: "Spacing mismatch."
        },
        idempotencyKey: "azure-devops:task.addComment:42",
        correlationId: "correlation-1",
        createdAt: "2026-06-04T14:00:00.000Z",
        maxAttempts: 3
      }),
      {
        failedAt: "2026-06-04T14:00:00.000Z",
        error: "HTTP 503"
      }
    );
    await repository.save(failed);

    const firstHandler = new ReplayOutboxEntryHandler(
      repository,
      resolver,
      registry,
      published,
      () => "2026-06-04T14:01:00.000Z"
    );
    const secondHandler = new ReplayOutboxEntryHandler(
      repository,
      resolver,
      registry,
      published,
      () => "2026-06-04T14:01:00.000Z"
    );

    const [first, second] = await Promise.all([
      firstHandler.handle({ entryId: "outbox-1" }),
      secondHandler.handle({ entryId: "outbox-1" })
    ]);

    expect(first.status).toBe("succeeded");
    expect(second.status).toBe("succeeded");
    expect(writer.addComment).toHaveBeenCalledTimes(1);
    expect(published.mock.calls.filter(([event]) => event instanceof TaskCommentAddedEvent))
      .toHaveLength(1);
  });

  it("uses prefixed traceable IDs for default queued task writes", async () => {
    const repository = new RecordingOutboxRepository();
    const outbox = new TaskWriteOutbox(
      repository,
      () => "2026-06-04T14:00:00.000Z"
    );

    const entry = await outbox.enqueueFailedWrite({
      operation: "task.pushHandoffStatus",
      provider: "azure-devops",
      itemId: "42",
      payload: { status: "Ready for dev" },
      error: new Error("HTTP 503 provider unavailable")
    });

    expect(entry.id).toMatch(/^outbox_[0-9a-z]+$/);
    expect(entry.correlationId).toMatch(/^correlation_[0-9a-z]+$/);
    expect(entry.id).not.toContain("-");
    expect(entry.correlationId).not.toContain("-");
    await expect(repository.get(entry.id)).resolves.toEqual(entry);
  });

  it("builds copy-safe queued-write diagnostics without payload values or secrets", async () => {
    const repository = new RecordingOutboxRepository();
    const entry = createOutboxEntry({
      id: "outbox-1",
      operation: "task.addComment",
      payload: {
        itemId: "UX-12",
        markdownMessage: "Sensitive comment body should not be copied.",
        nested: {
          token: "secret-token"
        }
      },
      idempotencyKey: "jira-cloud:UX-12:comment",
      correlationId: "correlation-1",
      createdAt: "2026-06-04T14:00:00.000Z",
      maxAttempts: 3
    });
    await repository.save(entry);

    const model = await new GetOutboxReadModelHandler(repository).handle();

    expect(model.entries[0]?.safeDiagnostic).toContain("outbox-1");
    expect(model.entries[0]?.safeDiagnostic).toContain("task.addComment");
    expect(model.entries[0]?.safeDiagnostic).toContain("markdownMessage");
    expect(model.entries[0]?.safeDiagnostic).toContain("nested.token");
    expect(model.entries[0]?.safeDiagnostic).not.toContain("Sensitive comment body");
    expect(model.entries[0]?.safeDiagnostic).not.toContain("secret-token");
    expect(model.entries[0]?.safeDiagnostic).not.toContain("UX-12");
  });
});
