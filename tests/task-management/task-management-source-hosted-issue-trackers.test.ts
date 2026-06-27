import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import {
  BitbucketIssueTrackerAdapter,
  GitHubIssueTrackerAdapter,
  GitLabIssueTrackerAdapter
} from "@modules/task-management";

describe("task management source-hosted issue trackers", () => {
  it("maps GitHub issues, comments, label coverage, and comment writes", async () => {
    const createdComments: unknown[] = [];
    const handoffLabels: unknown[] = [];
    const fetcher = vi.fn<FetchLike>(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/issues/123")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            id: 1001,
            number: 123,
            title: "Design checkout form",
            state: "open",
            body: "Acceptance Criteria\n- Submit button is primary",
            html_url: "https://github.com/figops/app/issues/123",
            milestone: { title: "Sprint 12" }
          })
        };
      }

      if (url.endsWith("/issues/123/labels")) {
        handoffLabels.push(JSON.parse(String(init?.body)));
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => [{ name: "handoff: ready" }]
        };
      }

      if (url.endsWith("/issues/123/comments")) {
        if (init?.method === "POST") {
          createdComments.push(JSON.parse(String(init.body)));
          return {
            ok: true,
            status: 201,
            statusText: "Created",
            json: async () => ({ id: 9002 })
          };
        }

        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => [
            {
              id: 9001,
              body: "Looks ready for handoff.",
              created_at: "2026-01-04T05:06:07Z",
              user: { login: "pm" }
            }
          ]
        };
      }

      if (url.endsWith("/issues?state=all&labels=Sprint+12&per_page=100")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => [
            { id: 1001, number: 123, pull_request: undefined },
            { id: 1002, number: 124, pull_request: undefined },
            { id: 1003, number: 125, pull_request: { url: "https://api.github.com/pr" } }
          ]
        };
      }

      throw new Error(`Unexpected GitHub issue URL ${url}`);
    });
    const connection = {
      provider: "github" as const,
      profile: {
        repository: "figops/app",
        token: "ghp_issues"
      }
    };
    const adapter = new GitHubIssueTrackerAdapter(fetcher);

    await expect(adapter.fetchTrackedItem({ itemId: "123", connection })).resolves.toMatchObject({
      provider: "github",
      id: "1001",
      key: "123",
      title: "Design checkout form",
      state: "open",
      description: "Acceptance Criteria\n- Submit button is primary",
      acceptanceCriteria: {
        format: "markdown",
        content: "Acceptance Criteria\n- Submit button is primary"
      },
      sprint: "Sprint 12",
      comments: [
        {
          id: "9001",
          author: "pm",
          body: "Looks ready for handoff.",
          createdAt: "2026-01-04T05:06:07Z"
        }
      ],
      links: ["https://github.com/figops/app/issues/123"]
    });

    await expect(
      adapter.getSprintCoverage({
        sprintName: "Sprint 12",
        linkedItemIds: ["123"],
        connection
      })
    ).resolves.toEqual({
      provider: "github",
      sprintName: "Sprint 12",
      totalItems: 2,
      linkedItems: 1,
      unlinkedItems: 1,
      coveragePercent: 50
    });

    await expect(
      adapter.addComment({
        itemId: "123",
        markdownMessage: "Visual QA mismatch logged.",
        connection
      })
    ).resolves.toBe(true);
    expect(createdComments).toEqual([{ body: "Visual QA mismatch logged." }]);
    await expect(
      adapter.pushHandoffStatus({
        itemId: "123",
        status: "handoff: ready",
        connection
      })
    ).resolves.toBe(true);
    expect(handoffLabels).toEqual([{ labels: ["handoff: ready"] }]);
    expect(fetcher).toHaveBeenCalledWith(
      "https://api.github.com/repos/figops/app/issues/123",
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer ghp_issues",
          "X-GitHub-Api-Version": "2022-11-28"
        })
      })
    );
  });

  it("maps GitLab issues, notes, iteration coverage, and note writes", async () => {
    const createdNotes: unknown[] = [];
    const handoffUpdates: unknown[] = [];
    const fetcher = vi.fn<FetchLike>(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/issues/77") && init?.method === "PUT") {
        handoffUpdates.push(JSON.parse(String(init.body)));
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({ iid: 77 })
        };
      }

      if (url.endsWith("/issues/77")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            id: 2001,
            iid: 77,
            title: "Design checkout form",
            state: "opened",
            description: "Acceptance Criteria\n- Submit button is primary",
            web_url: "https://gitlab.com/figops/app/-/issues/77",
            iteration: { title: "Sprint 12" }
          })
        };
      }

      if (url.endsWith("/issues/77/notes")) {
        if (init?.method === "POST") {
          createdNotes.push(JSON.parse(String(init.body)));
          return {
            ok: true,
            status: 201,
            statusText: "Created",
            json: async () => ({ id: 3002 })
          };
        }

        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => [
            {
              id: 3001,
              body: "Looks ready for handoff.",
              created_at: "2026-01-04T05:06:07Z",
              author: { name: "Product Manager" },
              system: false
            },
            {
              id: 3000,
              body: "changed title",
              system: true
            }
          ]
        };
      }

      if (url.endsWith("/issues?iteration_title=Sprint+12&per_page=100")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => [
            { id: 2001, iid: 77 },
            { id: 2002, iid: 78 }
          ]
        };
      }

      throw new Error(`Unexpected GitLab issue URL ${url}`);
    });
    const connection = {
      provider: "gitlab" as const,
      profile: {
        repository: "figops/app",
        token: "glpat_issues"
      }
    };
    const adapter = new GitLabIssueTrackerAdapter(fetcher);

    await expect(adapter.fetchTrackedItem({ itemId: "77", connection })).resolves.toMatchObject({
      provider: "gitlab",
      id: "2001",
      key: "77",
      title: "Design checkout form",
      state: "opened",
      sprint: "Sprint 12",
      comments: [
        {
          id: "3001",
          author: "Product Manager",
          body: "Looks ready for handoff.",
          createdAt: "2026-01-04T05:06:07Z"
        }
      ]
    });

    await expect(
      adapter.getSprintCoverage({
        sprintName: "Sprint 12",
        linkedItemIds: ["77"],
        connection
      })
    ).resolves.toMatchObject({
      provider: "gitlab",
      totalItems: 2,
      linkedItems: 1,
      coveragePercent: 50
    });

    await expect(
      adapter.addComment({
        itemId: "77",
        markdownMessage: "Visual QA mismatch logged.",
        connection
      })
    ).resolves.toBe(true);
    expect(createdNotes).toEqual([{ body: "Visual QA mismatch logged." }]);
    await expect(
      adapter.pushHandoffStatus({
        itemId: "77",
        status: "handoff: ready",
        connection
      })
    ).resolves.toBe(true);
    expect(handoffUpdates).toEqual([{ add_labels: "handoff: ready" }]);
    expect(fetcher).toHaveBeenCalledWith(
      "https://gitlab.com/api/v4/projects/figops%2Fapp/issues/77",
      expect.objectContaining({
        headers: expect.objectContaining({
          "PRIVATE-TOKEN": "glpat_issues"
        })
      })
    );
  });

  it("maps Bitbucket Cloud issues, comments, milestone coverage, and comment writes", async () => {
    const createdComments: unknown[] = [];
    const handoffUpdates: unknown[] = [];
    const fetcher = vi.fn<FetchLike>(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/issues/55") && init?.method === "PUT") {
        handoffUpdates.push(JSON.parse(String(init.body)));
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({ id: 55 })
        };
      }

      if (url.endsWith("/issues/55")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            id: 55,
            title: "Design checkout form",
            state: "open",
            content: { raw: "Acceptance Criteria\n- Submit button is primary" },
            links: { html: { href: "https://bitbucket.org/figops/app/issues/55" } },
            milestone: { name: "Sprint 12" }
          })
        };
      }

      if (url.endsWith("/issues/55/comments")) {
        if (init?.method === "POST") {
          createdComments.push(JSON.parse(String(init.body)));
          return {
            ok: true,
            status: 201,
            statusText: "Created",
            json: async () => ({ id: 7002 })
          };
        }

        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            values: [
              {
                id: 7001,
                content: { raw: "Looks ready for handoff." },
                created_on: "2026-01-04T05:06:07Z",
                user: { display_name: "Product Manager" }
              }
            ]
          })
        };
      }

      if (url.includes("/issues?q=milestone.name+%3D+%22Sprint+12%22&pagelen=100")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            values: [{ id: 55 }, { id: 56 }]
          })
        };
      }

      throw new Error(`Unexpected Bitbucket issue URL ${url}`);
    });
    const connection = {
      provider: "bitbucket-cloud" as const,
      profile: {
        repository: "figops/app",
        token: "bb_issues"
      }
    };
    const adapter = new BitbucketIssueTrackerAdapter(fetcher);

    await expect(adapter.fetchTrackedItem({ itemId: "55", connection })).resolves.toMatchObject({
      provider: "bitbucket-cloud",
      id: "55",
      key: "55",
      title: "Design checkout form",
      state: "open",
      sprint: "Sprint 12",
      comments: [
        {
          id: "7001",
          author: "Product Manager",
          body: "Looks ready for handoff.",
          createdAt: "2026-01-04T05:06:07Z"
        }
      ]
    });

    await expect(
      adapter.getSprintCoverage({
        sprintName: "Sprint 12",
        linkedItemIds: ["55"],
        connection
      })
    ).resolves.toMatchObject({
      provider: "bitbucket-cloud",
      totalItems: 2,
      linkedItems: 1,
      coveragePercent: 50
    });

    await expect(
      adapter.addComment({
        itemId: "55",
        markdownMessage: "Visual QA mismatch logged.",
        connection
      })
    ).resolves.toBe(true);
    expect(createdComments).toEqual([{ content: { raw: "Visual QA mismatch logged." } }]);
    await expect(
      adapter.pushHandoffStatus({
        itemId: "55",
        status: "resolved",
        connection
      })
    ).resolves.toBe(true);
    expect(handoffUpdates).toEqual([{ state: "resolved" }]);
  });
});
