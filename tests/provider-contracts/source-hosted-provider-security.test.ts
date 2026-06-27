import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import { defaultProviderPaginationPageBudget } from "@modules/task-management/Infrastructure/ProviderPaginationBudget";
import {
  BitbucketIssueTrackerAdapter,
  GitHubIssueTrackerAdapter,
  GitLabIssueTrackerAdapter
} from "@modules/task-management/Infrastructure/SourceHostedIssueTrackerAdapters";
import type { TrackerConnection } from "@modules/task-management/Domain/TrackerConnection";

describe("source-hosted issue tracker provider security contracts", () => {
  it("rejects unsafe GitHub base URLs before dispatching provider requests", async () => {
    const fetcher = fixedFetcher({});

    await expect(
      new GitHubIssueTrackerAdapter(fetcher).fetchTrackedItem({
        itemId: "42",
        connection: {
          provider: "github-enterprise-server",
          profile: {
            baseUrl: "https://token:secret@github.company.test/api/v3",
            repository: "figops/app",
            token: "ghes_contract"
          }
        }
      })
    ).rejects.toThrow("GitHub base URL is not trusted");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("rejects unsafe GitLab base URLs before dispatching provider requests", async () => {
    const fetcher = fixedFetcher({});

    await expect(
      new GitLabIssueTrackerAdapter(fetcher).fetchTrackedItem({
        itemId: "7",
        connection: {
          provider: "gitlab-self-managed",
          profile: {
            baseUrl: "file:///C:/Users/Wilson/gitlab-token.txt",
            repository: "figops/app",
            token: "glpat_contract"
          }
        }
      })
    ).rejects.toThrow("GitLab base URL is not trusted");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("rejects unsafe Bitbucket Cloud base URLs before dispatching provider requests", async () => {
    const fetcher = fixedFetcher({});

    await expect(
      new BitbucketIssueTrackerAdapter(fetcher).fetchTrackedItem({
        itemId: "55",
        connection: {
          provider: "bitbucket-cloud",
          profile: {
            baseUrl: "http://api.bitbucket.org/2.0",
            repository: "figops/app",
            token: "bb_contract"
          }
        }
      })
    ).rejects.toThrow("Bitbucket Cloud base URL is not trusted");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("filters unsafe GitHub links and caps oversized issue text", async () => {
    const fetcher = fixtureFetcher({
      "https://api.github.com/repos/figops/app/issues/42": {
        id: 9001,
        number: 42,
        title: "A".repeat(8_000),
        state: "B".repeat(8_000),
        body: "C".repeat(30_000),
        html_url: "https://evil.example.test/figops/app/issues/42",
        milestone: { title: "D".repeat(8_000) }
      },
      "https://api.github.com/repos/figops/app/issues/42/comments": [
        {
          id: 7,
          body: "E".repeat(30_000),
          created_at: "F".repeat(8_000),
          user: { login: "G".repeat(8_000) }
        }
      ]
    });

    const item = await new GitHubIssueTrackerAdapter(fetcher).fetchTrackedItem({
      itemId: "42",
      connection: sourceHostedConnection("github")
    });

    expect(item.links).toEqual([]);
    expect(item.title.length).toBeLessThanOrEqual(512);
    expect(item.state.length).toBeLessThanOrEqual(512);
    expect(item.description?.length).toBeLessThanOrEqual(20_000);
    expect(item.acceptanceCriteria?.content.length).toBeLessThanOrEqual(20_000);
    expect(item.sprint?.length).toBeLessThanOrEqual(512);
    expect(item.comments[0]?.author?.length).toBeLessThanOrEqual(512);
    expect(item.comments[0]?.body.length).toBeLessThanOrEqual(20_000);
    expect(item.comments[0]?.createdAt?.length).toBeLessThanOrEqual(512);
    expect(item.title).toContain("[truncated]");
    expect(item.description).toContain("[truncated]");
    expect(item.comments[0]?.body).toContain("[truncated]");
  });

  it("filters unsafe GitLab links and caps oversized issue text", async () => {
    const fetcher = fixtureFetcher({
      "https://gitlab.com/api/v4/projects/figops%2Fapp/issues/7": {
        id: 700,
        iid: 7,
        title: "A".repeat(8_000),
        state: "B".repeat(8_000),
        description: "C".repeat(30_000),
        web_url: "javascript:alert(1)",
        iteration: { title: "D".repeat(8_000) }
      },
      "https://gitlab.com/api/v4/projects/figops%2Fapp/issues/7/notes": [
        {
          id: 10,
          body: "E".repeat(30_000),
          created_at: "F".repeat(8_000),
          author: { username: "G".repeat(8_000) }
        }
      ]
    });

    const item = await new GitLabIssueTrackerAdapter(fetcher).fetchTrackedItem({
      itemId: "7",
      connection: sourceHostedConnection("gitlab")
    });

    expect(item.links).toEqual([]);
    expect(item.title.length).toBeLessThanOrEqual(512);
    expect(item.state.length).toBeLessThanOrEqual(512);
    expect(item.description?.length).toBeLessThanOrEqual(20_000);
    expect(item.acceptanceCriteria?.content.length).toBeLessThanOrEqual(20_000);
    expect(item.sprint?.length).toBeLessThanOrEqual(512);
    expect(item.comments[0]?.author?.length).toBeLessThanOrEqual(512);
    expect(item.comments[0]?.body.length).toBeLessThanOrEqual(20_000);
    expect(item.comments[0]?.createdAt?.length).toBeLessThanOrEqual(512);
    expect(item.title).toContain("[truncated]");
    expect(item.description).toContain("[truncated]");
    expect(item.comments[0]?.body).toContain("[truncated]");
  });

  it("filters unsafe Bitbucket Cloud links and caps oversized issue text", async () => {
    const fetcher = fixtureFetcher({
      "https://api.bitbucket.org/2.0/repositories/figops/app/issues/55": {
        id: 55,
        title: "A".repeat(8_000),
        state: "B".repeat(8_000),
        content: { raw: "C".repeat(30_000) },
        links: { html: { href: "data:text/html,<script>alert(1)</script>" } },
        milestone: { name: "D".repeat(8_000) }
      },
      "https://api.bitbucket.org/2.0/repositories/figops/app/issues/55/comments": {
        values: [
          {
            id: 99,
            content: { raw: "E".repeat(30_000) },
            created_on: "F".repeat(8_000),
            user: { display_name: "G".repeat(8_000) }
          }
        ]
      }
    });

    const item = await new BitbucketIssueTrackerAdapter(fetcher).fetchTrackedItem({
      itemId: "55",
      connection: sourceHostedConnection("bitbucket-cloud")
    });

    expect(item.links).toEqual([]);
    expect(item.title.length).toBeLessThanOrEqual(512);
    expect(item.state.length).toBeLessThanOrEqual(512);
    expect(item.description?.length).toBeLessThanOrEqual(20_000);
    expect(item.acceptanceCriteria?.content.length).toBeLessThanOrEqual(20_000);
    expect(item.sprint?.length).toBeLessThanOrEqual(512);
    expect(item.comments[0]?.author?.length).toBeLessThanOrEqual(512);
    expect(item.comments[0]?.body.length).toBeLessThanOrEqual(20_000);
    expect(item.comments[0]?.createdAt?.length).toBeLessThanOrEqual(512);
    expect(item.title).toContain("[truncated]");
    expect(item.description).toContain("[truncated]");
    expect(item.comments[0]?.body).toContain("[truncated]");
  });

  it("caps oversized source-hosted native-field values", async () => {
    const oversized = "N".repeat(8_000);
    const githubFetcher = fixtureFetcher({
      "https://api.github.com/repos/figops/app/labels?per_page=100": [
        { id: 1, name: oversized }
      ],
      "https://api.github.com/repos/figops/app/milestones?state=all&per_page=100": [
        { number: 1, state: "open", title: oversized }
      ]
    });
    const gitlabFetcher = fixtureFetcher({
      "https://gitlab.com/api/v4/projects/figops%2Fapp/labels?per_page=100": [
        { id: 1, name: oversized }
      ],
      "https://gitlab.com/api/v4/projects/figops%2Fapp/milestones?state=all&per_page=100": [
        { id: 1, state: "active", title: oversized }
      ]
    });
    const bitbucketFetcher = fixtureFetcher({
      "https://api.bitbucket.org/2.0/repositories/figops/app/components": {
        values: [{ id: 1, name: oversized }]
      },
      "https://api.bitbucket.org/2.0/repositories/figops/app/milestones": {
        values: [{ id: 1, name: oversized }]
      },
      "https://api.bitbucket.org/2.0/repositories/figops/app/versions": {
        values: [{ id: 1, name: oversized }]
      }
    });

    const discoveries = await Promise.all([
      new GitHubIssueTrackerAdapter(githubFetcher).discoverNativeFields({
        connection: sourceHostedConnection("github")
      }),
      new GitLabIssueTrackerAdapter(gitlabFetcher).discoverNativeFields({
        connection: sourceHostedConnection("gitlab")
      }),
      new BitbucketIssueTrackerAdapter(bitbucketFetcher).discoverNativeFields({
        connection: sourceHostedConnection("bitbucket-cloud")
      })
    ]);

    const values = discoveries.flatMap((discovery) =>
      discovery.fields.flatMap((field) => field.allowedValues ?? [])
    );
    expect(values.length).toBeGreaterThan(0);
    values.forEach((value) => {
      expect(value.length).toBeLessThanOrEqual(512);
      expect(value).toContain("[truncated]");
    });
  });

  it("rejects repeated Bitbucket Cloud pagination cursors before another page fetch", async () => {
    const fetcher = fixtureFetcher({
      "https://api.bitbucket.org/2.0/repositories/figops/app/issues?q=milestone.name+%3D+%22Sprint+12%22&pagelen=100": {
        values: [{ id: 55 }],
        next: "https://api.bitbucket.org/2.0/repositories/figops/app/issues?page=2"
      },
      "https://api.bitbucket.org/2.0/repositories/figops/app/issues?page=2": {
        values: [{ id: 56 }],
        next: "https://api.bitbucket.org/2.0/repositories/figops/app/issues?page=2"
      }
    });

    await expect(
      new BitbucketIssueTrackerAdapter(fetcher).getSprintCoverage({
        connection: sourceHostedConnection("bitbucket-cloud"),
        linkedItemIds: [],
        sprintName: "Sprint 12"
      })
    ).rejects.toThrow(
      "Bitbucket Cloud page list returned repeated pagination cursor https://api.bitbucket.org/2.0/repositories/figops/app/issues?page=2."
    );
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("caps endless Bitbucket Cloud pagination", async () => {
    let page = 0;
    const fetcher = vi.fn(async () => {
      page += 1;
      return ok({
        values: [{ id: page }],
        next: `https://api.bitbucket.org/2.0/repositories/figops/app/issues?page=${page + 1}`
      });
    }) satisfies FetchLike;

    await expect(
      new BitbucketIssueTrackerAdapter(fetcher).getSprintCoverage({
        connection: sourceHostedConnection("bitbucket-cloud"),
        linkedItemIds: [],
        sprintName: "Sprint 12"
      })
    ).rejects.toThrow(
      `Bitbucket Cloud page list exceeded the ${defaultProviderPaginationPageBudget} page provider pagination budget.`
    );
    expect(fetcher).toHaveBeenCalledTimes(defaultProviderPaginationPageBudget);
  });
});

const sourceHostedConnection = (
  provider: "bitbucket-cloud" | "github" | "gitlab"
): TrackerConnection => ({
  provider,
  profile: { repository: "figops/app", token: "provider_contract" }
});

const fixtureFetcher = (fixtures: Record<string, unknown>): FetchLike =>
  vi.fn(async (input: string) => {
    if (!(input in fixtures)) {
      throw new Error(`Missing source-hosted security fixture for ${input}`);
    }

    return ok(fixtures[input]);
  });

const fixedFetcher = (fixture: unknown): FetchLike => vi.fn(async () => ok(fixture));

const ok = (json: unknown) => ({
  ok: true,
  status: 200,
  statusText: "OK",
  json: async () => json
});
