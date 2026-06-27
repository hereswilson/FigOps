import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import {
  GitHubIssueTrackerAdapter,
  GitLabIssueTrackerAdapter
} from "@modules/task-management/Infrastructure/SourceHostedIssueTrackerAdapters";
import { GitHubSourceControlAdapter } from "@modules/task-management/Infrastructure/GitHubSourceControlAdapter";
import { GitLabSourceControlAdapter } from "@modules/task-management/Infrastructure/GitLabSourceControlAdapter";
import type {
  SourceControlConnection,
  TrackerConnection
} from "@modules/task-management/Domain/TrackerConnection";

describe("provider contract fixtures", () => {
  it("maps GitHub issue DTO fixtures into the shared tracked-item contract", async () => {
    const fetcher = fixtureFetcher({
      "https://api.github.com/repos/figops/app/issues/42": {
        id: 9001,
        number: 42,
        title: "Design checkout",
        state: "open",
        body: "Acceptance Criteria",
        html_url: "https://github.com/figops/app/issues/42",
        milestone: { title: "Sprint 12" }
      },
      "https://api.github.com/repos/figops/app/issues/42/comments": [
        {
          id: 7,
          body: "Looks good",
          created_at: "2026-01-02T03:04:05Z",
          user: { login: "designer" }
        }
      ]
    });
    const connection: TrackerConnection = {
      provider: "github",
      profile: { repository: "figops/app", token: "ghp_contract" }
    };

    await expect(
      new GitHubIssueTrackerAdapter(fetcher).fetchTrackedItem({
        connection,
        itemId: "42"
      })
    ).resolves.toEqual(
      expect.objectContaining({
        acceptanceCriteria: { format: "markdown", content: "Acceptance Criteria" },
        comments: [
          {
            author: "designer",
            body: "Looks good",
            createdAt: "2026-01-02T03:04:05Z",
            id: "7"
          }
        ],
        id: "9001",
        key: "42",
        links: ["https://github.com/figops/app/issues/42"],
        provider: "github",
        sprint: "Sprint 12",
        state: "open",
        title: "Design checkout"
      })
    );
    expect(fetcher).toHaveBeenCalledWith(
      "https://api.github.com/repos/figops/app/issues/42",
      expect.objectContaining({
        headers: expect.objectContaining({
          Accept: "application/vnd.github+json",
          Authorization: "Bearer ghp_contract",
          "X-GitHub-Api-Version": "2022-11-28"
        })
      })
    );
  });

  it("maps GitHub source-control DTO fixtures into the shared development-feed contract", async () => {
    const fetcher = fixtureFetcher({
      "https://ghe.company.test/api/v3/repos/figops/app/pulls?state=all&per_page=20": [
        {
          number: 17,
          title: "Implement checkout",
          state: "closed",
          merged_at: "2026-01-03T04:05:06Z",
          html_url: "https://ghe.company.test/figops/app/pull/17",
          commits: 3
        }
      ],
      "https://ghe.company.test/api/v3/repos/figops/app/commits?per_page=20": [
        {
          sha: "abc123",
          html_url: "https://ghe.company.test/figops/app/commit/abc123",
          commit: {
            message: "Wire checkout form",
            author: { name: "Dev", date: "2026-01-03T05:00:00Z" }
          }
        }
      ],
      "https://ghe.company.test/api/v3/repos/figops/app/branches?per_page=20": [
        { name: "feature/checkout", commit: { sha: "abc123" } }
      ]
    });
    const connection: SourceControlConnection = {
      provider: "github-enterprise-server",
      profile: {
        baseUrl: "https://ghe.company.test/api/v3",
        repository: "figops/app",
        token: "ghes_contract"
      }
    };

    await expect(
      new GitHubSourceControlAdapter(fetcher).getDevelopmentFeed({
        connection,
        itemId: "42"
      })
    ).resolves.toEqual({
      branches: [
        {
          latestCommitSha: "abc123",
          name: "feature/checkout",
          url: "https://ghe.company.test/figops/app/tree/feature%2Fcheckout"
        }
      ],
      commits: [
        {
          authoredAt: "2026-01-03T05:00:00Z",
          author: "Dev",
          message: "Wire checkout form",
          sha: "abc123",
          url: "https://ghe.company.test/figops/app/commit/abc123"
        }
      ],
      itemId: "42",
      pullRequests: [
        {
          commitCount: 3,
          id: "17",
          status: "merged",
          title: "Implement checkout",
          url: "https://ghe.company.test/figops/app/pull/17"
        }
      ]
    });
  });

  it("maps GitLab issue and source-control DTO fixtures through their shared contracts", async () => {
    const issueFetcher = fixtureFetcher({
      "https://gitlab.company.test/api/v4/projects/figops%2Fapp/issues/7": {
        id: 700,
        iid: 7,
        title: "Design checkout",
        state: "opened",
        description: "Acceptance Criteria",
        web_url: "https://gitlab.company.test/figops/app/-/issues/7",
        iteration: { title: "Sprint 12" }
      },
      "https://gitlab.company.test/api/v4/projects/figops%2Fapp/issues/7/notes": [
        {
          id: 9,
          body: "System note should be ignored",
          system: true,
          author: { name: "GitLab" }
        },
        {
          id: 10,
          body: "Ready for QA",
          created_at: "2026-01-04T01:02:03Z",
          author: { username: "developer" }
        }
      ]
    });
    const sourceFetcher = fixtureFetcher({
      "https://gitlab.company.test/api/v4/projects/figops%2Fapp/merge_requests?state=all&per_page=20": [
        {
          iid: 8,
          title: "Implement checkout",
          state: "opened",
          web_url: "https://gitlab.company.test/figops/app/-/merge_requests/8"
        }
      ],
      "https://gitlab.company.test/api/v4/projects/figops%2Fapp/repository/commits?per_page=20": [
        {
          id: "def456",
          message: "Implement checkout",
          author_name: "Dev",
          authored_date: "2026-01-04T03:04:05Z",
          web_url: "https://gitlab.company.test/figops/app/-/commit/def456"
        }
      ],
      "https://gitlab.company.test/api/v4/projects/figops%2Fapp/repository/branches?per_page=20": [
        {
          name: "feature/checkout",
          web_url: "https://gitlab.company.test/figops/app/-/tree/feature/checkout",
          commit: { id: "def456" }
        }
      ]
    });
    const connection = {
      provider: "gitlab-self-managed" as const,
      profile: {
        baseUrl: "https://gitlab.company.test",
        repository: "figops/app",
        token: "glpat_contract"
      }
    };

    await expect(
      new GitLabIssueTrackerAdapter(issueFetcher).fetchTrackedItem({
        connection,
        itemId: "7"
      })
    ).resolves.toEqual(
      expect.objectContaining({
        acceptanceCriteria: { format: "markdown", content: "Acceptance Criteria" },
        comments: [
          {
            author: "developer",
            body: "Ready for QA",
            createdAt: "2026-01-04T01:02:03Z",
            id: "10"
          }
        ],
        id: "700",
        key: "7",
        links: ["https://gitlab.company.test/figops/app/-/issues/7"],
        provider: "gitlab-self-managed",
        sprint: "Sprint 12",
        state: "opened",
        title: "Design checkout"
      })
    );

    await expect(
      new GitLabSourceControlAdapter(sourceFetcher).getDevelopmentFeed({
        connection,
        itemId: "7"
      })
    ).resolves.toEqual({
      branches: [
        {
          latestCommitSha: "def456",
          name: "feature/checkout",
          url: "https://gitlab.company.test/figops/app/-/tree/feature/checkout"
        }
      ],
      commits: [
        {
          authoredAt: "2026-01-04T03:04:05Z",
          author: "Dev",
          message: "Implement checkout",
          sha: "def456",
          url: "https://gitlab.company.test/figops/app/-/commit/def456"
        }
      ],
      itemId: "7",
      pullRequests: [
        {
          id: "8",
          status: "open",
          title: "Implement checkout",
          url: "https://gitlab.company.test/figops/app/-/merge_requests/8"
        }
      ]
    });
  });
});

const fixtureFetcher = (fixtures: Record<string, unknown>): FetchLike =>
  vi.fn(async (input: string) => {
    if (!(input in fixtures)) {
      throw new Error(`Missing provider contract fixture for ${input}`);
    }

    return {
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => fixtures[input]
    };
  });
