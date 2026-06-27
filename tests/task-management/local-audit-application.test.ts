import { describe, expect, it, vi } from "vitest";
import {
  GetLocalAuditTimelineHandler,
  RecordLocalAuditEventHandler
} from "../../src/modules/task-management/Application/LocalAuditTimelineHandlers";
import { auditEventKinds } from "../../src/modules/task-management/Domain/LocalAuditTimeline";
import { InMemoryLocalAuditTimelineRepository } from "../../src/modules/task-management/Infrastructure/InMemoryLocalAuditTimelineRepository";
import { TaskAuditTimelineUpdatedEvent } from "../../src/modules/task-management/PublicAPI";

describe("local audit timeline application", () => {
  it("records sanitized audit events and publishes an update event", async () => {
    const timeline = new InMemoryLocalAuditTimelineRepository();
    const publishEvent = vi.fn();
    const record = new RecordLocalAuditEventHandler(timeline, publishEvent, () =>
      new Date("2026-06-04T16:00:00.000Z")
    );
    const read = new GetLocalAuditTimelineHandler(timeline);

    await record.handle({
      kind: "comment",
      fileKey: "file-A",
      itemId: "UX-42",
      correlationId: "corr-1",
      summary: "Added comment with Authorization: Bearer raw-token",
      metadata: {
        provider: "azure-devops",
        token: "raw-token",
        callbackUrl: "https://example.test/callback?sig=signature-value"
      }
    });

    const model = await read.handle({ fileKey: "file-A" });
    const serialized = JSON.stringify(model);

    expect(model.hasEntries).toBe(true);
    expect(model.entries).toEqual([
      expect.objectContaining({
        correlationId: "corr-1",
        itemId: "UX-42",
        kind: "comment",
        kindLabel: "Comment",
        safeDiagnostic: expect.stringContaining('"kind":"comment"'),
        summary: expect.stringContaining("[redacted]")
      })
    ]);
    expect(serialized).not.toContain("raw-token");
    expect(serialized).not.toContain("signature-value");
    expect(publishEvent).toHaveBeenCalledWith(new TaskAuditTimelineUpdatedEvent("file-A"));
  });

  it("maps every audit kind to an explicit label and tone", async () => {
    const timeline = new InMemoryLocalAuditTimelineRepository();
    const record = new RecordLocalAuditEventHandler(timeline, vi.fn(), () =>
      new Date("2026-06-04T16:00:00.000Z")
    );
    const read = new GetLocalAuditTimelineHandler(timeline);

    for (const kind of auditEventKinds) {
      await record.handle({
        kind,
        fileKey: "file-A",
        correlationId: `corr-${kind}`,
        summary: `${kind} happened`
      });
    }

    await expect(read.handle({ fileKey: "file-A" })).resolves.toMatchObject({
      entries: expect.arrayContaining([
        expect.objectContaining({ kind: "link", kindLabel: "Link", tone: "success" }),
        expect.objectContaining({ kind: "comment", kindLabel: "Comment", tone: "success" }),
        expect.objectContaining({ kind: "spec", kindLabel: "Spec", tone: "success" }),
        expect.objectContaining({ kind: "status", kindLabel: "Status", tone: "success" }),
        expect.objectContaining({ kind: "qa", kindLabel: "Visual QA", tone: "info" }),
        expect.objectContaining({ kind: "retry", kindLabel: "Retry", tone: "warning" }),
        expect.objectContaining({ kind: "discard", kindLabel: "Discard", tone: "warning" })
      ])
    });
  });

  it("returns most recent timeline entries first for the UI", async () => {
    const timeline = new InMemoryLocalAuditTimelineRepository();
    const record = new RecordLocalAuditEventHandler(timeline, vi.fn(), () =>
      new Date("2026-06-04T16:00:00.000Z")
    );
    const read = new GetLocalAuditTimelineHandler(timeline);

    await record.handle({
      kind: "link",
      fileKey: "file-A",
      correlationId: "corr-1",
      occurredAt: "2026-06-04T15:00:00.000Z",
      summary: "Linked selection"
    });
    await record.handle({
      kind: "status",
      fileKey: "file-A",
      correlationId: "corr-2",
      occurredAt: "2026-06-04T16:00:00.000Z",
      summary: "Pushed status"
    });

    const model = await read.handle({ fileKey: "file-A" });

    expect(model.entries.map((entry) => entry.correlationId)).toEqual(["corr-2", "corr-1"]);
  });
});
