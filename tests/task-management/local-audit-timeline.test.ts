import { describe, expect, it } from "vitest";
import {
  auditEventKinds,
  type AuditEventKind,
  createLocalAuditEvent
} from "../../src/modules/task-management/Domain/LocalAuditTimeline";
import { InMemoryStorageProvider } from "../../src/core/storage/InMemoryStorageProvider";
import { ClientStorageLocalAuditTimelineRepository } from "../../src/modules/task-management/Infrastructure/ClientStorageLocalAuditTimelineRepository";
import { InMemoryLocalAuditTimelineRepository } from "../../src/modules/task-management/Infrastructure/InMemoryLocalAuditTimelineRepository";

describe("local audit timeline", () => {
  it("creates redacted file-scoped audit events for each supported handoff action", async () => {
    const timeline = new InMemoryLocalAuditTimelineRepository();

    for (const kind of auditEventKinds) {
      await timeline.append({
        kind,
        fileKey: " file-A ",
        itemId: " UX-42 ",
        nodeId: " 1:2 ",
        correlationId: `corr-${kind}`,
        occurredAt: "2026-06-04T15:00:00.000Z",
        summary:
          "Synced with Authorization: Bearer raw-token and https://user:pass@example.test/spec?access_token=abc123",
        metadata: {
          apiToken: "raw-api-token",
          attempt: 2,
          nested: {
            callbackUrl: "https://example.test/callback?sig=signature-value",
            note: "status token=inline-secret"
          }
        }
      });
    }

    const events = await timeline.list({ fileKey: "file-A" });
    const serialized = JSON.stringify(events);

    expect(events.map((event) => event.kind)).toEqual(auditEventKinds);
    expect(events.map((event) => event.correlationId)).toEqual(
      auditEventKinds.map((kind) => `corr-${kind}`)
    );
    expect(events.every((event) => event.fileKey === "file-A")).toBe(true);
    expect(events.every((event) => event.itemId === "UX-42")).toBe(true);
    expect(events.every((event) => event.nodeId === "1:2")).toBe(true);
    expect(serialized).toContain("[redacted]");
    expect(serialized).not.toContain("raw-token");
    expect(serialized).not.toContain("pass@example");
    expect(serialized).not.toContain("abc123");
    expect(serialized).not.toContain("raw-api-token");
    expect(serialized).not.toContain("signature-value");
    expect(serialized).not.toContain("inline-secret");
  });

  it("keeps events scoped to the local file and filters by correlation id", async () => {
    const timeline = new InMemoryLocalAuditTimelineRepository();

    await timeline.append(auditEvent("file-A", "link", "corr-1"));
    await timeline.append(auditEvent("file-B", "comment", "corr-2"));
    await timeline.append(auditEvent("file-A", "retry", "corr-3"));

    expect((await timeline.list({ fileKey: "file-A" })).map((event) => event.correlationId)).toEqual([
      "corr-1",
      "corr-3"
    ]);
    expect(await timeline.list({ fileKey: "file-A", correlationId: "corr-2" })).toEqual([]);
    expect((await timeline.list({ fileKey: "file-B" })).map((event) => event.kind)).toEqual([
      "comment"
    ]);
  });

  it("requires known event kinds and correlation ids at the domain boundary", () => {
    expect(() =>
      createLocalAuditEvent({
        ...auditEvent("file-A", "link", "corr-1"),
        kind: "delete" as AuditEventKind
      })
    ).toThrow("Unsupported audit event kind.");

    expect(() =>
      createLocalAuditEvent({
        ...auditEvent("file-A", "link", " "),
        correlationId: " "
      })
    ).toThrow("Correlation ID is required.");
  });

  it("bounds the local timeline per file without mixing file scopes", async () => {
    const timeline = new InMemoryLocalAuditTimelineRepository({ maxEventsPerFile: 2 });

    await timeline.append(auditEvent("file-A", "link", "corr-1"));
    await timeline.append(auditEvent("file-A", "status", "corr-2"));
    await timeline.append(auditEvent("file-A", "qa", "corr-3"));
    await timeline.append(auditEvent("file-B", "discard", "corr-4"));

    expect((await timeline.list({ fileKey: "file-A" })).map((event) => event.correlationId)).toEqual([
      "corr-2",
      "corr-3"
    ]);
    expect((await timeline.list({ fileKey: "file-B" })).map((event) => event.correlationId)).toEqual([
      "corr-4"
    ]);
  });

  it("persists a bounded redacted timeline through clientStorage", async () => {
    const storage = new InMemoryStorageProvider();
    const timeline = new ClientStorageLocalAuditTimelineRepository(storage, {
      maxEventsPerFile: 2
    });

    await timeline.append({
      ...auditEvent("file-A", "comment", "corr-1"),
      summary: "Commented with token=raw-secret",
      metadata: {
        token: "raw-secret",
        href: "https://example.test?access_token=abc"
      }
    });
    await timeline.append(auditEvent("file-A", "spec", "corr-2"));
    await timeline.append(auditEvent("file-A", "status", "corr-3"));

    const rehydrated = new ClientStorageLocalAuditTimelineRepository(storage, {
      maxEventsPerFile: 2
    });
    const events = await rehydrated.list({ fileKey: "file-A" });
    const serialized = JSON.stringify(events);

    expect(events.map((event) => event.correlationId)).toEqual(["corr-2", "corr-3"]);
    expect(serialized).not.toContain("raw-secret");
    expect(serialized).not.toContain("abc");
  });

  it("preserves events appended concurrently by repositories sharing clientStorage", async () => {
    const storage = new InMemoryStorageProvider();
    const firstTimeline = new ClientStorageLocalAuditTimelineRepository(storage);
    const secondTimeline = new ClientStorageLocalAuditTimelineRepository(storage);

    await Promise.all([
      firstTimeline.append(auditEvent("file-A", "link", "corr-1")),
      secondTimeline.append(auditEvent("file-A", "status", "corr-2"))
    ]);

    await expect(
      new ClientStorageLocalAuditTimelineRepository(storage)
        .list({ fileKey: "file-A" })
        .then((events) => events.map((event) => event.correlationId))
    ).resolves.toEqual(["corr-1", "corr-2"]);
  });
});

const auditEvent = (fileKey: string, kind: AuditEventKind, correlationId: string) => ({
  kind,
  fileKey,
  correlationId,
  occurredAt: "2026-06-04T15:00:00.000Z",
  summary: `${kind} action`
});
