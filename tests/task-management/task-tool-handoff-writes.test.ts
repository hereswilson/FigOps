import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import {
  AsanaTrackerAdapter,
  ClickUpTrackerAdapter,
  LinearTrackerAdapter,
  MondayTrackerAdapter,
  TrelloTrackerAdapter
} from "@modules/task-management";

describe("task tool handoff status writes", () => {
  it("updates Linear handoff status through the native issue state", async () => {
    const variables: Record<string, unknown>[] = [];
    const fetcher = vi.fn<FetchLike>(async (_input, init) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        query?: string;
        variables?: Record<string, unknown>;
      };
      if (body.query?.includes("mutation FigOpsLinearUpdateHandoffStatus")) {
        variables.push(body.variables ?? {});
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({ data: { issueUpdate: { success: true } } })
        };
      }

      throw new Error(`Unexpected Linear GraphQL query ${body.query ?? ""}`);
    });

    await expect(
      new LinearTrackerAdapter(fetcher).pushHandoffStatus({
        itemId: "LIN-123",
        status: "state-ready",
        connection: { provider: "linear", profile: { token: "lin-token" } }
      })
    ).resolves.toBe(true);

    expect(variables).toEqual([{ issueId: "LIN-123", stateId: "state-ready" }]);
  });

  it("updates Asana handoff status through the configured custom field", async () => {
    const updates: unknown[] = [];
    const fetcher = vi.fn<FetchLike>(async (input, init) => {
      if (String(input).endsWith("/tasks/task-1") && init?.method === "PUT") {
        updates.push(JSON.parse(String(init.body)));
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({ data: { gid: "task-1" } })
        };
      }

      throw new Error(`Unexpected Asana URL ${String(input)}`);
    });

    await expect(
      new AsanaTrackerAdapter(fetcher).pushHandoffStatus({
        itemId: "task-1",
        status: "enum-ready",
        connection: {
          provider: "asana",
          profile: { token: "asana-token" },
          fieldMappings: { handoffStatus: "cf-handoff" }
        }
      })
    ).resolves.toBe(true);

    expect(updates).toEqual([
      { data: { custom_fields: { "cf-handoff": "enum-ready" } } }
    ]);
  });

  it("updates monday handoff status through the mapped status column", async () => {
    const variables: Record<string, unknown>[] = [];
    const fetcher = vi.fn<FetchLike>(async (_input, init) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        query?: string;
        variables?: Record<string, unknown>;
      };
      if (body.query?.includes("mutation FigOpsMondayUpdateHandoffStatus")) {
        variables.push(body.variables ?? {});
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({ data: { change_column_value: { id: "item-1" } } })
        };
      }

      throw new Error(`Unexpected monday GraphQL query ${body.query ?? ""}`);
    });

    await expect(
      new MondayTrackerAdapter(fetcher).pushHandoffStatus({
        itemId: "item-1",
        status: "Ready",
        connection: {
          provider: "monday",
          profile: { project: "board-1", token: "monday-token" },
          fieldMappings: { handoffStatus: "status" }
        }
      })
    ).resolves.toBe(true);

    expect(variables).toEqual([
      {
        boardId: "board-1",
        columnId: "status",
        itemId: "item-1",
        value: JSON.stringify({ label: "Ready" })
      }
    ]);
  });

  it("moves Trello cards to the handoff list", async () => {
    const updates: unknown[] = [];
    const fetcher = vi.fn<FetchLike>(async (input, init) => {
      if (String(input).includes("/cards/card-1?") && init?.method === "PUT") {
        updates.push(JSON.parse(String(init.body)));
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({ id: "card-1" })
        };
      }

      throw new Error(`Unexpected Trello URL ${String(input)}`);
    });

    await expect(
      new TrelloTrackerAdapter(fetcher).pushHandoffStatus({
        itemId: "card-1",
        status: "list-ready",
        connection: {
          provider: "trello",
          profile: {
            username: "trello-key",
            token: "trello-token",
            workspace: "board-1",
            project: "todo-list"
          }
        }
      })
    ).resolves.toBe(true);

    expect(updates).toEqual([{ idList: "list-ready" }]);
  });

  it("updates ClickUp task status natively", async () => {
    const updates: unknown[] = [];
    const fetcher = vi.fn<FetchLike>(async (input, init) => {
      if (String(input).endsWith("/task/task-1") && init?.method === "PUT") {
        updates.push(JSON.parse(String(init.body)));
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({ id: "task-1" })
        };
      }

      throw new Error(`Unexpected ClickUp URL ${String(input)}`);
    });

    await expect(
      new ClickUpTrackerAdapter(fetcher).pushHandoffStatus({
        itemId: "task-1",
        status: "ready",
        connection: {
          provider: "clickup",
          profile: { project: "list-1", token: "clickup-token" }
        }
      })
    ).resolves.toBe(true);

    expect(updates).toEqual([{ status: "ready" }]);
  });
});
