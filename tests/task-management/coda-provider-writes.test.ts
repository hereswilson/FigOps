import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import { CodaTrackerAdapter } from "@modules/task-management";

describe("Coda provider writes", () => {
  it("writes row comments and mapped handoff status cells", async () => {
    const writes: { readonly method?: string; readonly url: string; readonly body: unknown }[] = [];
    const fetcher = vi.fn<FetchLike>(async (input, init) => {
      writes.push({
        method: init?.method,
        url: String(input),
        body: JSON.parse(String(init?.body ?? "{}"))
      });
      return {
        ok: true,
        status: 200,
        statusText: "OK",
        json: async () => ({ id: "row-1" })
      };
    });
    const adapter = new CodaTrackerAdapter(fetcher);
    const connection = {
      provider: "coda" as const,
      profile: { project: "doc-1", repository: "table-1", token: "coda-token" },
      fieldMappings: { handoffStatus: "Status" }
    };

    await expect(
      adapter.addComment({
        itemId: "row-1",
        markdownMessage: "Design spec ready.",
        connection
      })
    ).resolves.toBe(true);
    await expect(
      adapter.pushHandoffStatus({
        itemId: "row-1",
        status: "Ready",
        connection
      })
    ).resolves.toBe(true);

    expect(writes).toEqual([
      {
        method: "POST",
        url: "https://coda.io/apis/v1/docs/doc-1/tables/table-1/rows/row-1/comments",
        body: { content: "Design spec ready." }
      },
      {
        method: "PUT",
        url: "https://coda.io/apis/v1/docs/doc-1/tables/table-1/rows/row-1",
        body: {
          row: {
            cells: [{ column: "Status", value: "Ready" }]
          }
        }
      }
    ]);
  });
});
