import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import {
  AirtableTrackerAdapter,
  SmartsheetTrackerAdapter
} from "@modules/task-management";

describe("grid provider handoff status writes", () => {
  it("updates Airtable mapped handoff field on the record", async () => {
    const updates: unknown[] = [];
    const fetcher = vi.fn<FetchLike>(async (input, init) => {
      if (String(input).endsWith("/app123/tbl456/rec789") && init?.method === "PATCH") {
        updates.push(JSON.parse(String(init.body)));
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({ id: "rec789" })
        };
      }

      throw new Error(`Unexpected Airtable URL ${String(input)}`);
    });

    await expect(
      new AirtableTrackerAdapter(fetcher).pushHandoffStatus({
        itemId: "rec789",
        status: "Ready",
        connection: {
          provider: "airtable",
          profile: {
            workspace: "app123",
            project: "tbl456",
            token: "airtable-token"
          },
          fieldMappings: { handoffStatus: "Handoff Status" }
        }
      })
    ).resolves.toBe(true);

    expect(updates).toEqual([{ fields: { "Handoff Status": "Ready" } }]);
  });

  it("updates Smartsheet mapped handoff status cell", async () => {
    const updates: unknown[] = [];
    const fetcher = vi.fn<FetchLike>(async (input, init) => {
      if (String(input).includes("/sheets/123/rows") && init?.method === "PUT") {
        updates.push(JSON.parse(String(init.body)));
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({ resultCode: 0 })
        };
      }

      throw new Error(`Unexpected Smartsheet URL ${String(input)}`);
    });

    await expect(
      new SmartsheetTrackerAdapter(fetcher).pushHandoffStatus({
        itemId: "456",
        status: "Ready",
        connection: {
          provider: "smartsheet",
          profile: { project: "123", token: "smartsheet-token" },
          fieldMappings: { handoffStatus: "789" }
        }
      })
    ).resolves.toBe(true);

    expect(updates).toEqual([
      [{ id: 456, cells: [{ columnId: 789, value: "Ready" }] }]
    ]);
  });
});
