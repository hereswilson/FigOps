import { describe, expect, it, vi } from "vitest";
import { setupMediator } from "@app/MediatorSetup";
import { createTaskProviderRegistry } from "@app/TaskProviderRegistrySetup";
import { createDefaultSettings } from "@modules/settings-management";
import { SaveSettingsCommand } from "@modules/settings-management/PublicAPI";
import { GetDevelopmentFeedQuery } from "@modules/task-management/PublicAPI";

describe("provider adapter through composition integration", () => {
  it("routes source-control reads through settings, composition, and the GitHub adapter", async () => {
    const fetcher = vi.fn(async (input: string) => {
      const url = String(input);
      if (url.endsWith("/pulls?state=all&per_page=20")) {
        return jsonResponse([
          {
            html_url: "https://github.com/figops/app/pull/17",
            merged_at: "2026-01-03T04:05:06Z",
            number: 17,
            state: "closed",
            title: "Implement checkout form"
          }
        ]);
      }

      if (url.endsWith("/commits?per_page=20")) {
        return jsonResponse([
          {
            html_url: "https://github.com/figops/app/commit/abc123",
            sha: "abc123",
            commit: {
              message: "Connect checkout handoff",
              author: { date: "2026-01-02T03:04:05Z", name: "Dev" }
            }
          }
        ]);
      }

      if (url.endsWith("/branches?per_page=20")) {
        return jsonResponse([{ name: "feature/checkout-handoff" }]);
      }

      throw new Error(`Unexpected GitHub URL ${url}`);
    });
    vi.stubGlobal("fetch", fetcher);

    try {
      const mediator = setupMediator({
        providerRegistryFactory: createTaskProviderRegistry,
        runtime: "memory"
      });
      await mediator.send(
        new SaveSettingsCommand({
          ...createDefaultSettings(),
          activeIssueTracker: "asana",
          activeProvider: "asana",
          activeSourceControl: "github",
          credentials: {
            platformProfiles: {
              asana: { token: "asana-token", workspace: "Design" },
              github: { repository: "figops/app", token: "ghp_integration" }
            }
          }
        })
      );

      const feed = await mediator.send(new GetDevelopmentFeedQuery("GH-17", "github"));

      expect(feed).toMatchObject({
        branches: [{ name: "feature/checkout-handoff" }],
        commits: [{ message: "Connect checkout handoff", sha: "abc123" }],
        itemId: "GH-17",
        pullRequests: [{ id: "17", status: "merged" }]
      });
      expect(fetcher).toHaveBeenCalledWith(
        "https://api.github.com/repos/figops/app/pulls?state=all&per_page=20",
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: "Bearer ghp_integration"
          })
        })
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

const jsonResponse = (value: unknown): Response =>
  new Response(JSON.stringify(value), {
    headers: { "content-type": "application/json" },
    status: 200,
    statusText: "OK"
  });
