import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import { WrikeTrackerAdapter } from "@modules/task-management";

describe("Wrike provider writes", () => {
  it("writes comments and mapped handoff custom field updates", async () => {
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
        json: async () => ({ data: [{ id: "IEADK" }] })
      };
    });
    const adapter = new WrikeTrackerAdapter(fetcher);
    const connection = {
      provider: "wrike" as const,
      profile: { project: "folder-1", token: "wrike-token" },
      fieldMappings: { handoffStatus: "cf-status" }
    };

    await expect(
      adapter.addComment({
        itemId: "IEADK",
        markdownMessage: "Ready for implementation.",
        connection
      })
    ).resolves.toBe(true);
    await expect(
      adapter.pushHandoffStatus({
        itemId: "IEADK",
        status: "Ready",
        connection
      })
    ).resolves.toBe(true);

    expect(writes).toEqual([
      {
        method: "POST",
        url: "https://www.wrike.com/api/v4/tasks/IEADK/comments",
        body: { text: "Ready for implementation." }
      },
      {
        method: "PUT",
        url: "https://www.wrike.com/api/v4/tasks/IEADK",
        body: { customFields: [{ id: "cf-status", value: "Ready" }] }
      }
    ]);
  });
});
