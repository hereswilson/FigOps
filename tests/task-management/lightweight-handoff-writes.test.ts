import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import {
  BasecampTrackerAdapter,
  HeightTrackerAdapter,
  ShortcutTrackerAdapter,
  YouTrackTrackerAdapter
} from "@modules/task-management";

describe("lightweight project handoff status writes", () => {
  it("updates Basecamp to-do completion state", async () => {
    const updates: unknown[] = [];
    const fetcher = vi.fn<FetchLike>(async (input, init) => {
      if (String(input).endsWith("/todos/123.json") && init?.method === "PUT") {
        updates.push(JSON.parse(String(init.body)));
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({ id: 123 })
        };
      }

      throw new Error(`Unexpected Basecamp URL ${String(input)}`);
    });

    await expect(
      new BasecampTrackerAdapter(fetcher).pushHandoffStatus({
        itemId: "123",
        status: "completed",
        connection: {
          provider: "basecamp",
          profile: { workspace: "999", project: "todo-list", token: "bc-token" }
        }
      })
    ).resolves.toBe(true);

    expect(updates).toEqual([{ completed: true }]);
  });

  it("updates Shortcut workflow state", async () => {
    const updates: unknown[] = [];
    const fetcher = vi.fn<FetchLike>(async (input, init) => {
      if (String(input).endsWith("/stories/42") && init?.method === "PUT") {
        updates.push(JSON.parse(String(init.body)));
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({ id: 42 })
        };
      }

      throw new Error(`Unexpected Shortcut URL ${String(input)}`);
    });

    await expect(
      new ShortcutTrackerAdapter(fetcher).pushHandoffStatus({
        itemId: "42",
        status: "500000001",
        connection: { provider: "shortcut", profile: { token: "sc-token" } }
      })
    ).resolves.toBe(true);

    expect(updates).toEqual([{ workflow_state_id: 500000001 }]);
  });

  it("updates Height task status", async () => {
    const updates: unknown[] = [];
    const fetcher = vi.fn<FetchLike>(async (input, init) => {
      if (String(input).endsWith("/tasks/T-1") && init?.method === "PATCH") {
        updates.push(JSON.parse(String(init.body)));
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({ id: "T-1" })
        };
      }

      throw new Error(`Unexpected Height URL ${String(input)}`);
    });

    await expect(
      new HeightTrackerAdapter(fetcher).pushHandoffStatus({
        itemId: "T-1",
        status: "ready",
        connection: {
          provider: "height",
          profile: { project: "list-1", token: "height-token" }
        }
      })
    ).resolves.toBe(true);

    expect(updates).toEqual([{ status: "ready" }]);
  });

  it("updates YouTrack mapped handoff custom field", async () => {
    const updates: unknown[] = [];
    const fetcher = vi.fn<FetchLike>(async (input, init) => {
      if (String(input).includes("/issues/UX-1?") && init?.method === "POST") {
        updates.push(JSON.parse(String(init.body)));
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({ idReadable: "UX-1" })
        };
      }

      throw new Error(`Unexpected YouTrack URL ${String(input)}`);
    });

    await expect(
      new YouTrackTrackerAdapter(fetcher).pushHandoffStatus({
        itemId: "UX-1",
        status: "Ready",
        connection: {
          provider: "youtrack-cloud",
          profile: { baseUrl: "https://company.youtrack.cloud", token: "yt-token" },
          fieldMappings: { handoffStatus: "Handoff Status" }
        }
      })
    ).resolves.toBe(true);

    expect(updates).toEqual([
      {
        customFields: [
          {
            $type: "SingleEnumIssueCustomField",
            name: "Handoff Status",
            value: { name: "Ready" }
          }
        ]
      }
    ]);
  });
});
