import { describe, expect, it, vi } from "vitest";
import { InMemoryStorageProvider } from "@core/storage/InMemoryStorageProvider";
import { StorageBackedVisualBaselineApprovalRepository, VISUAL_BASELINE_STORAGE_KEY } from "@modules/visual-qa/Infrastructure/StorageBackedVisualBaselineApprovalRepository";
import { StorageBackedImplementationApprovalIntentRepository, IMPLEMENTATION_APPROVAL_STORAGE_KEY } from "@modules/implementation-intake/Infrastructure/StorageBackedImplementationApprovalIntentRepository";
import type { VisualBaselineApprovalRecord } from "@modules/visual-qa/Domain/VisualBaselineApproval";

const baseline: VisualBaselineApprovalRecord = {
  id: "baseline-1", nodeId: "1:2", targetUrl: "https://staging.example.test", status: "accepted",
  viewport: { width: 1440, height: 900, name: "desktop" }, theme: "light", ignoredRegions: [],
  handoffHistoryCorrelationId: "handoff-1", diffSummary: { differentPixels: 0, differencePercent: 0, passes: true },
  approvedAt: "2026-06-27T12:00:00.000Z"
};
const intent = { differenceId: "difference-1", action: "keep-design" as const };
const cases = [
  {
    name: "visual baseline", key: VISUAL_BASELINE_STORAGE_KEY, field: "records", record: baseline,
    create: (storage: InMemoryStorageProvider) => {
      const repo = new StorageBackedVisualBaselineApprovalRepository(storage);
      return { list: () => repo.list(), save: () => repo.save(baseline) };
    }
  },
  {
    name: "implementation intent", key: IMPLEMENTATION_APPROVAL_STORAGE_KEY, field: "intents", record: intent,
    create: (storage: InMemoryStorageProvider) => {
      const repo = new StorageBackedImplementationApprovalIntentRepository(storage);
      return { list: () => repo.list(), save: () => repo.save(intent) };
    }
  }
];

describe.each(cases)("$name storage safety", ({ key, field, record, create }) => {
  it("filters invalid rows and strips unrecognized payload fields on reopen", async () => {
    const storage = new InMemoryStorageProvider();
    await storage.set(key, { version: 1, [field]: [null, {}, { ...record, rawProviderPayload: "fixture-secret" }] });
    await expect(create(storage).list()).resolves.toEqual([record]);
  });

  it("does not overwrite unreadable or future-version collections", async () => {
    const storage = new InMemoryStorageProvider();
    const stored = { version: 2, [field]: [record] };
    await storage.set(key, stored);
    const repository = create(storage);
    await expect(repository.list()).resolves.toEqual([]);
    await expect(repository.save()).rejects.toThrow(/unreadable/);
    expect(await storage.get(key)).toEqual(stored);
  });

  it("propagates storage failure and permits a subsequent save", async () => {
    const storage = new InMemoryStorageProvider();
    vi.spyOn(storage, "set").mockRejectedValueOnce(new Error("Storage unavailable"));
    await expect(create(storage).save()).rejects.toThrow("Storage unavailable");
    await create(storage).save();
    await expect(create(storage).list()).resolves.toEqual([record]);
  });
});
