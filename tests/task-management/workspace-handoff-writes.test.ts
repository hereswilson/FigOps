import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import { NotionTrackerAdapter } from "@modules/task-management";

describe("workspace provider handoff status writes", () => {
  it("updates Notion mapped handoff status property", async () => {
    const updates: unknown[] = [];
    const fetcher = vi.fn<FetchLike>(async (input, init) => {
      if (String(input).endsWith("/pages/page-1") && init?.method === "PATCH") {
        updates.push(JSON.parse(String(init.body)));
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({ id: "page-1" })
        };
      }

      throw new Error(`Unexpected Notion URL ${String(input)}`);
    });

    await expect(
      new NotionTrackerAdapter(fetcher).pushHandoffStatus({
        itemId: "page-1",
        status: "Ready",
        connection: {
          provider: "notion",
          profile: { project: "ds-1", token: "notion-token" },
          fieldMappings: { handoffStatus: "Status" }
        }
      })
    ).resolves.toBe(true);

    expect(updates).toEqual([
      {
        properties: {
          Status: {
            status: { name: "Ready" }
          }
        }
      }
    ]);
  });
});
