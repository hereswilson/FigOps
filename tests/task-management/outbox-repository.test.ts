import { describe, expect, it, vi } from "vitest";
import { InMemoryStorageProvider } from "@core/storage/InMemoryStorageProvider";
import type { IStorageProvider } from "@core/storage/IStorageProvider";
import {
  createOutboxEntry,
  failOutboxEntry,
  retryOutboxEntry,
  succeedOutboxEntry
} from "@modules/task-management/Domain/OutboxEntry";
import {
  ClientStorageOutboxRepository,
  TASK_OUTBOX_STORAGE_KEY
} from "@modules/task-management/Infrastructure/ClientStorageOutboxRepository";

const entry = (id: string, createdAt = "2026-06-04T14:00:00.000Z") =>
  createOutboxEntry({
    id,
    operation: "task.addComment",
    payload: { itemId: "UX-12", markdownMessage: "Spacing note" },
    idempotencyKey: `jira-cloud:UX-12:comment:${id}`,
    correlationId: `correlation-${id}`,
    createdAt,
    maxAttempts: 3
  });

describe("clientStorage task outbox repository", () => {
  it("persists entries and looks them up by id, idempotency key, and ready status", async () => {
    const repository = new ClientStorageOutboxRepository(new InMemoryStorageProvider());
    const due = entry("due", "2026-06-04T14:00:00.000Z");
    const scheduled = failOutboxEntry(
      retryOutboxEntry(entry("scheduled", "2026-06-04T14:01:00.000Z"), {
        retriedAt: "2026-06-04T14:02:00.000Z"
      }),
      {
        failedAt: "2026-06-04T14:03:00.000Z",
        error: "Offline",
        nextAttemptAt: "2026-06-04T14:30:00.000Z"
      }
    );
    const completed = succeedOutboxEntry(
      retryOutboxEntry(entry("completed", "2026-06-04T14:04:00.000Z"), {
        retriedAt: "2026-06-04T14:05:00.000Z"
      }),
      { succeededAt: "2026-06-04T14:06:00.000Z" }
    );

    await repository.save(scheduled);
    await repository.save(completed);
    await repository.save(due);

    await expect(repository.get("due")).resolves.toEqual(due);
    await expect(repository.findByIdempotencyKey(due.idempotencyKey)).resolves.toEqual(due);
    await expect(repository.listReady("2026-06-04T14:10:00.000Z")).resolves.toEqual([due]);
  });

  it("preserves entries saved concurrently by repositories sharing clientStorage", async () => {
    const storage = new InMemoryStorageProvider();
    const firstRepository = new ClientStorageOutboxRepository(storage);
    const secondRepository = new ClientStorageOutboxRepository(storage);
    const first = entry("first", "2026-06-04T14:00:00.000Z");
    const second = entry("second", "2026-06-04T14:01:00.000Z");

    await Promise.all([
      firstRepository.save(first),
      secondRepository.save(second)
    ]);

    await expect(new ClientStorageOutboxRepository(storage).listUnresolved()).resolves.toEqual([
      first,
      second
    ]);
  });

  it("survives corrupted stored entries as safe misses", async () => {
    const storage = new InMemoryStorageProvider();
    const valid = entry("valid");
    await storage.set(TASK_OUTBOX_STORAGE_KEY, {
      version: 1,
      entries: [
        valid,
        {
          id: "corrupt",
          operation: "task.addComment",
          status: "pending",
          payload: { itemId: "UX-12" },
          idempotencyKey: "corrupt-key"
        },
        "not an entry"
      ]
    });
    const repository = new ClientStorageOutboxRepository(storage);

    await expect(repository.get("corrupt")).resolves.toBeNull();
    await expect(repository.findByIdempotencyKey("corrupt-key")).resolves.toBeNull();
    await expect(repository.listReady("2026-06-04T14:10:00.000Z")).resolves.toEqual([valid]);
  });

  it("treats a corrupted collection as empty even when cleanup fails", async () => {
    const deleteValue = vi.fn(async (_key: string): Promise<void> => {
      throw new Error("clientStorage delete failed");
    });
    const storage: IStorageProvider = {
      get: async <TValue,>(_key: string): Promise<TValue | null> => "not a collection" as TValue,
      set: async <TValue,>(_key: string, _value: TValue): Promise<void> => undefined,
      delete: deleteValue
    };
    const repository = new ClientStorageOutboxRepository(storage);

    await expect(repository.get("anything")).resolves.toBeNull();
    await expect(repository.listReady("2026-06-04T14:10:00.000Z")).resolves.toEqual([]);
    expect(storage.delete).toHaveBeenCalledWith(TASK_OUTBOX_STORAGE_KEY);
  });
});
