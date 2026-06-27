import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import { LinearTrackerAdapter } from "@modules/task-management/Infrastructure/LinearTrackerAdapter";
import type { TrackerConnection } from "@modules/task-management/Domain/TrackerConnection";

describe("Effect-backed Linear GraphQL contract", () => {
  it("rejects unsafe Linear base URLs before dispatching provider requests", async () => {
    const fetcher = fixtureFetcher({ data: { issue: null } });
    const connection: TrackerConnection = {
      provider: "linear",
      profile: {
        baseUrl: "https://token:secret@api.linear.app/graphql",
        token: "lin_api_key"
      }
    };

    await expect(
      new LinearTrackerAdapter(fetcher).fetchTrackedItem({
        connection,
        itemId: "LIN-42"
      })
    ).rejects.toThrow("Linear base URL is not trusted");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("filters unsafe Linear links and caps oversized provider text before tracked-item mapping completes", async () => {
    const fetcher = fixtureFetcher({
      data: {
        issue: {
          id: "issue-node-42",
          identifier: "LIN-42",
          title: "A".repeat(8_000),
          description: "B".repeat(30_000),
          url: "javascript:alert(1)",
          state: { name: "In Progress" }
        }
      }
    });
    const connection: TrackerConnection = {
      provider: "linear",
      profile: { token: "lin_api_key" }
    };

    const item = await new LinearTrackerAdapter(fetcher).fetchTrackedItem({
      connection,
      itemId: "LIN-42"
    });

    expect(item.links).toEqual([]);
    expect(item.title.length).toBeLessThanOrEqual(512);
    expect(item.title).toContain("[truncated]");
    expect(item.description?.length).toBeLessThanOrEqual(20_000);
    expect(item.description).toContain("[truncated]");
    expect(item.acceptanceCriteria?.content).toBe(item.description);
  });

  it("rejects malformed Linear GraphQL DTOs before domain mapping", async () => {
    const fetcher = fixtureFetcher({
      data: {
        issue: {
          id: 42,
          identifier: "LIN-42",
          title: "Checkout",
          description: "Acceptance Criteria",
          url: "https://linear.app/figops/issue/LIN-42/checkout"
        }
      }
    });
    const connection: TrackerConnection = {
      provider: "linear",
      profile: { token: "lin_api_key" }
    };

    await expect(
      new LinearTrackerAdapter(fetcher).fetchTrackedItem({
        connection,
        itemId: "LIN-42"
      })
    ).rejects.toMatchObject({
      kind: "decode",
      name: "ProviderHttpError",
      provider: "Linear"
    });
  });
});

const fixtureFetcher = (fixture: unknown): FetchLike =>
  vi.fn(async () => ({
    ok: true,
    status: 200,
    statusText: "OK",
    json: async () => fixture
  }));
