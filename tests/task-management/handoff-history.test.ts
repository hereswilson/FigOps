import { describe, expect, it } from "vitest";
import {
  coerceHandoffHistoryDocument,
  createHandoffHistoryEntry,
  type HandoffHistoryEntryDraft
} from "../../src/modules/task-management/Domain/HandoffHistory";
import { FigmaDocumentHandoffHistoryRepository } from "../../src/modules/task-management/Infrastructure/FigmaDocumentHandoffHistoryRepository";

describe("document-scoped handoff history", () => {
  it("stores bounded node history through document plugin data", async () => {
    const document = new FakePluginDataDocument();
    const repository = new FigmaDocumentHandoffHistoryRepository(document, {
      maxEntriesPerNode: 2
    });

    await repository.record(entry("1:2", "comment", "corr-1"));
    await repository.record(entry("1:2", "status", "corr-2"));
    await repository.record(entry("1:2", "qa", "corr-3"));
    await repository.record(entry("2:4", "link", "corr-4"));

    const reloaded = new FigmaDocumentHandoffHistoryRepository(document, {
      maxEntriesPerNode: 2
    });

    expect((await reloaded.listForNode("1:2")).map((event) => event.correlationId)).toEqual([
      "corr-2",
      "corr-3"
    ]);
    expect((await reloaded.listForNode("2:4")).map((event) => event.correlationId)).toEqual([
      "corr-4"
    ]);
    expect((await reloaded.listDocumentHistory()).map((event) => event.correlationId)).toEqual([
      "corr-2",
      "corr-3",
      "corr-4"
    ]);
  });

  it("redacts secrets and trims oversized document payloads before writing plugin data", async () => {
    const document = new FakePluginDataDocument();
    const repository = new FigmaDocumentHandoffHistoryRepository(document, {
      maxDocumentBytes: 1_400,
      maxEntriesPerNode: 10,
      maxMetadataKeys: 4,
      maxStringLength: 120
    });

    for (let index = 0; index < 8; index += 1) {
      await repository.record({
        ...entry("1:2", "spec", `corr-${index}`),
        summary:
          "Published spec with apiToken=inline-secret and https://user:pass@example.test/spec?token=query-secret " +
          "x".repeat(500),
        metadata: {
          apiToken: "metadata-secret",
          Authorization: "Bearer authorization-secret",
          callbackUrl: "https://example.test/callback?sig=signature-secret",
          notes: "refresh_token=refresh-secret " + "y".repeat(500),
          extra: "dropped once the metadata key budget is reached"
        }
      });
    }

    const raw = document.getPluginData(FigmaDocumentHandoffHistoryRepository.pluginDataKey);
    const serialized = JSON.stringify(await repository.listDocumentHistory());

    expect(new TextEncoder().encode(raw).length).toBeLessThanOrEqual(1_400);
    expect(serialized).toContain("[redacted]");
    expect(serialized).toContain("[truncated]");
    expect(serialized).not.toContain("inline-secret");
    expect(serialized).not.toContain("query-secret");
    expect(serialized).not.toContain("metadata-secret");
    expect(serialized).not.toContain("authorization-secret");
    expect(serialized).not.toContain("signature-secret");
    expect(serialized).not.toContain("refresh-secret");
  });

  it("sanitizes malformed or unsafe stored plugin data on read", async () => {
    const document = new FakePluginDataDocument();
    document.setPluginData(
      FigmaDocumentHandoffHistoryRepository.pluginDataKey,
      JSON.stringify({
        version: 1,
        nodes: {
          "1:2": [
            {
              kind: "retry",
              nodeId: "1:2",
              itemId: "UX-42",
              correlationId: "corr-stored",
              occurredAt: "2026-06-04T15:00:00.000Z",
              summary: "Retry failed with password=stored-secret",
              metadata: {
                pat: "stored-pat"
              }
            },
            {
              kind: "delete",
              nodeId: "1:2",
              correlationId: "bad",
              occurredAt: "not a date",
              summary: "invalid"
            }
          ]
        }
      })
    );

    const repository = new FigmaDocumentHandoffHistoryRepository(document);
    const stored = await repository.listForNode("1:2");
    const serialized = JSON.stringify(stored);

    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      kind: "retry",
      correlationId: "corr-stored",
      summary: "Retry failed with password=[redacted]"
    });
    expect(serialized).not.toContain("stored-secret");
    expect(serialized).not.toContain("stored-pat");
  });

  it("requires a node id and correlation id in the pure domain primitive", () => {
    expect(() =>
      createHandoffHistoryEntry({
        ...entry(" ", "status", "corr-1"),
        nodeId: " "
      })
    ).toThrow("Figma node ID is required.");

    expect(() =>
      createHandoffHistoryEntry({
        ...entry("1:2", "status", " "),
        correlationId: " "
      })
    ).toThrow("Correlation ID is required.");
  });

  it("coerces only enough latest valid stored entries to satisfy the per-node limit", () => {
    let summaryReads = 0;
    const stored = {
      version: 1,
      nodes: {
        "1:2": Array.from({ length: 60 }, (_, index) =>
          storedEntryWithObservedSummary(index, () => {
            summaryReads += 1;
          })
        )
      }
    };

    const document = coerceHandoffHistoryDocument(stored, { maxEntriesPerNode: 5 });

    expect(document.nodes["1:2"]?.map((event) => event.correlationId)).toEqual([
      "corr-55",
      "corr-56",
      "corr-57",
      "corr-58",
      "corr-59"
    ]);
    expect(summaryReads).toBe(10);
  });
});

class FakePluginDataDocument {
  private readonly data = new Map<string, string>();

  getPluginData(key: string): string {
    return this.data.get(key) ?? "";
  }

  setPluginData(key: string, value: string): void {
    this.data.set(key, value);
  }
}

const entry = (
  nodeId: string,
  kind: HandoffHistoryEntryDraft["kind"],
  correlationId: string
): HandoffHistoryEntryDraft => ({
  kind,
  nodeId,
  itemId: "UX-42",
  provider: "jira-cloud",
  correlationId,
  occurredAt: "2026-06-04T15:00:00.000Z",
  summary: `${kind} handoff`
});

const storedEntryWithObservedSummary = (index: number, recordSummaryRead: () => void) => ({
  kind: "comment",
  itemId: "UX-42",
  provider: "jira-cloud",
  correlationId: `corr-${index}`,
  occurredAt: `2026-06-04T15:${String(index % 60).padStart(2, "0")}:00.000Z`,
  get summary() {
    recordSummaryRead();
    return `Stored handoff ${index}`;
  },
  metadata: {
    note: `Stored note ${index}`
  }
});
