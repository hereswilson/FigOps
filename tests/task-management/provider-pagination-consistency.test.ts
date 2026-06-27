import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import {
  AsanaTrackerAdapter,
  JiraCloudTrackerAdapter
} from "@modules/task-management";
import { defaultProviderPaginationPageBudget } from "@modules/task-management/Infrastructure/ProviderPaginationBudget";

describe("provider pagination consistency", () => {
  it("rejects repeated Asana offsets before refetching the same page forever", async () => {
    let fetchCount = 0;
    const fetcher = vi.fn<FetchLike>(async (input) => {
      fetchCount += 1;
      const url = new URL(String(input));
      const offset = url.searchParams.get("offset");

      if (offset === "same") {
        if (fetchCount > 2) {
          throw new Error("Asana pagination was not bounded.");
        }

        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            data: [{ gid: "1202", memberships: [{ section: { name: "Sprint 12" } }] }],
            next_page: { offset: "same" }
          })
        };
      }

      if (!offset) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            data: [{ gid: "1201", memberships: [{ section: { name: "Sprint 12" } }] }],
            next_page: { offset: "same" }
          })
        };
      }

      throw new Error("Asana pagination was not bounded.");
    });

    await expect(
      new AsanaTrackerAdapter(fetcher).getSprintCoverage({
        sprintName: "Sprint 12",
        linkedItemIds: [],
        connection: {
          provider: "asana",
          profile: {
            project: "project-42",
            token: "asana-token"
          }
        }
      })
    ).rejects.toThrow(/Asana .*repeated pagination cursor same/);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("caps Jira sprint coverage pagination at the shared provider page budget", async () => {
    let fetchCount = 0;
    const fetcher = vi.fn<FetchLike>(async () => {
      fetchCount += 1;
      if (fetchCount > defaultProviderPaginationPageBudget + 1) {
        throw new Error("Jira pagination was not bounded.");
      }

      const page = fetchCount;
      return {
        ok: true,
        status: 200,
        statusText: "OK",
        json: async () => ({
          total: 9999,
          issues: [{ id: `100${page}`, key: `UX-${page}` }]
        })
      };
    });

    await expect(
      new JiraCloudTrackerAdapter(fetcher).getSprintCoverage({
        sprintName: "Sprint 12",
        linkedItemIds: [],
        connection: {
          provider: "jira-cloud",
          siteUrl: "https://figops.atlassian.net",
          email: "designer@example.com",
          apiToken: "token"
        }
      })
    ).rejects.toThrow(
      new RegExp(`Jira Cloud .*exceeded the ${defaultProviderPaginationPageBudget} page`)
    );
    expect(fetcher).toHaveBeenCalledTimes(defaultProviderPaginationPageBudget);
  });
});
