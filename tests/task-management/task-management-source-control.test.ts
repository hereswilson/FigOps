import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import {
  AzureDevOpsTrackerAdapter,
  BitbucketSourceControlAdapter,
  GitHubSourceControlAdapter,
  GitLabSourceControlAdapter
} from "@modules/task-management";

describe("task management source control", () => {
  it("enriches Azure DevOps development feeds with PR status, commits, and branch metadata", async () => {
    const fetcher = vi.fn<FetchLike>(async (input) => ({
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => {
        const url = String(input);
        if (url.includes("/comments?")) {
          return { comments: [] };
        }

        if (url.includes("_apis/git/repositories/repo/pullrequests/442")) {
          return {
            pullRequestId: 442,
            title: "Checkout PR",
            status: "completed",
            remoteUrl: "https://dev.azure.com/org/project/_git/repo/pullrequest/442",
            sourceRefName: "refs/heads/feature/checkout-form",
            lastMergeSourceCommit: { commitId: "def456" },
            commits: [
              {
                commitId: "abc123",
                comment: "Implement checkout form",
                author: {
                  name: "Developer",
                  date: "2026-04-05T06:07:08Z"
                },
                remoteUrl: "https://dev.azure.com/org/project/_git/repo/commit/abc123"
              }
            ]
          };
        }

        return {
          id: 42,
          fields: {
            "System.Title": "Checkout",
            "System.State": "Active"
          },
          relations: [
            {
              rel: "ArtifactLink",
              url: "vstfs:///Git/PullRequestId/project%2Frepo%2F442",
              attributes: { name: "Pull Request" }
            }
          ]
        };
      }
    }));

    const feed = await new AzureDevOpsTrackerAdapter(fetcher).getDevelopmentFeed({
      itemId: "42",
      connection: {
        provider: "azure-devops",
        organization: "org",
        project: "project",
        repositoryId: "repo",
        pat: "pat"
      }
    });

    expect(feed.pullRequests).toEqual([
      {
        id: "442",
        title: "Checkout PR",
        status: "merged",
        url: "https://dev.azure.com/org/project/_git/repo/pullrequest/442",
        commitCount: 1
      }
    ]);
    expect(feed.commits).toEqual([
      {
        sha: "abc123",
        message: "Implement checkout form",
        author: "Developer",
        authoredAt: "2026-04-05T06:07:08Z",
        url: "https://dev.azure.com/org/project/_git/repo/commit/abc123"
      }
    ]);
    expect(feed.branches).toEqual([
      {
        name: "feature/checkout-form",
        url: "https://dev.azure.com/org/project/_git/repo?version=GBfeature%2Fcheckout-form",
        latestCommitSha: "def456"
      }
    ]);
    expect(fetcher).toHaveBeenCalledWith(
      expect.stringContaining(
        "_apis/git/repositories/repo/pullrequests/442?includeCommits=true&api-version=7.1"
      ),
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: expect.any(String) }) })
    );
  });

  it("falls back to ADO PR artifact links when Git enrichment is unavailable", async () => {
    const fetcher = vi.fn<FetchLike>(async (input) => {
      const url = String(input);
      if (url.includes("_apis/git/repositories/repo/pullrequests/442")) {
        return {
          ok: false,
          status: 403,
          statusText: "Forbidden",
          json: async () => ({})
        };
      }

      return {
        ok: true,
        status: 200,
        statusText: "OK",
        json: async () => {
          if (url.includes("/comments?")) {
            return { comments: [] };
          }

          return {
            id: 42,
            fields: {
              "System.Title": "Checkout",
              "System.State": "Active"
            },
            relations: [
              {
                rel: "ArtifactLink",
                url: "vstfs:///Git/PullRequestId/project%2Frepo%2F442",
                attributes: { name: "Pull Request" }
              }
            ]
          };
        }
      };
    });

    const feed = await new AzureDevOpsTrackerAdapter(fetcher).getDevelopmentFeed({
      itemId: "42",
      connection: {
        provider: "azure-devops",
        organization: "org",
        project: "project",
        repositoryId: "repo",
        pat: "pat"
      }
    });

    expect(feed).toMatchObject({
      pullRequests: [
        {
          id: "442",
          title: "Pull Request",
          status: "unknown"
        }
      ],
      commits: [],
      branches: []
    });
  });

  it("maps GitHub pull requests, commits, and branches as a source-control feed", async () => {
    const fetcher = vi.fn<FetchLike>(async (input) => {
      const url = String(input);
      if (url.endsWith("/pulls?state=all&per_page=20")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => [
            {
              number: 17,
              title: "Implement checkout form",
              state: "closed",
              merged_at: "2026-01-03T04:05:06Z",
              html_url: "https://github.com/figops/app/pull/17",
              commits: 3
            },
            {
              number: 18,
              title: "Adjust checkout spacing",
              state: "open",
              html_url: "https://github.com/figops/app/pull/18"
            }
          ]
        };
      }

      if (url.endsWith("/commits?per_page=20")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => [
            {
              sha: "abc123456789",
              html_url: "https://github.com/figops/app/commit/abc123456789",
              commit: {
                message: "Implement checkout form",
                author: {
                  name: "Developer",
                  date: "2026-01-02T03:04:05Z"
                }
              }
            }
          ]
        };
      }

      if (url.endsWith("/branches?per_page=20")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => [
            {
              name: "feature/checkout-form",
              commit: { sha: "abc123456789" }
            }
          ]
        };
      }

      throw new Error(`Unexpected GitHub URL ${url}`);
    });
    const connection = {
      provider: "github" as const,
      profile: {
        repository: "figops/app",
        token: "ghp_test"
      }
    };
    const adapter = new GitHubSourceControlAdapter(fetcher);

    await expect(
      adapter.getDevelopmentFeed({ itemId: "GH-1", connection })
    ).resolves.toEqual({
      itemId: "GH-1",
      pullRequests: [
        {
          id: "17",
          title: "Implement checkout form",
          status: "merged",
          url: "https://github.com/figops/app/pull/17",
          commitCount: 3
        },
        {
          id: "18",
          title: "Adjust checkout spacing",
          status: "open",
          url: "https://github.com/figops/app/pull/18"
        }
      ],
      commits: [
        {
          sha: "abc123456789",
          message: "Implement checkout form",
          author: "Developer",
          authoredAt: "2026-01-02T03:04:05Z",
          url: "https://github.com/figops/app/commit/abc123456789"
        }
      ],
      branches: [
        {
          name: "feature/checkout-form",
          url: "https://github.com/figops/app/tree/feature%2Fcheckout-form",
          latestCommitSha: "abc123456789"
        }
      ]
    });
    expect(fetcher).toHaveBeenCalledWith(
      "https://api.github.com/repos/figops/app/pulls?state=all&per_page=20",
      expect.objectContaining({
        headers: expect.objectContaining({
          Accept: "application/vnd.github+json",
          Authorization: "Bearer ghp_test",
          "X-GitHub-Api-Version": "2022-11-28"
        })
      })
    );

    await expect(
      adapter.linkBranch({
        itemId: "GH-1",
        branchName: "feature/checkout-form",
        connection
      })
    ).resolves.toEqual({
      name: "feature/checkout-form",
      url: "https://github.com/figops/app/tree/feature%2Fcheckout-form"
    });
  });

  it("maps GitHub Enterprise Server API and HTML URLs through a configured base URL", async () => {
    const fetcher = vi.fn<FetchLike>(async (input) => {
      const url = String(input);
      if (url.endsWith("/pulls?state=all&per_page=20")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => []
        };
      }

      if (url.endsWith("/commits?per_page=20")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => []
        };
      }

      if (url.endsWith("/branches?per_page=20")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => [
            {
              name: "feature/enterprise-checkout",
              commit: { sha: "def456" }
            }
          ]
        };
      }

      throw new Error(`Unexpected GitHub Enterprise URL ${url}`);
    });
    const connection = {
      provider: "github-enterprise-server" as const,
      profile: {
        baseUrl: "https://github.company.test/api/v3",
        repository: "figops/app",
        token: "ghe_token"
      }
    };
    const adapter = new GitHubSourceControlAdapter(fetcher);

    await expect(
      adapter.getDevelopmentFeed({ itemId: "GHE-1", connection })
    ).resolves.toMatchObject({
      branches: [
        {
          name: "feature/enterprise-checkout",
          url: "https://github.company.test/figops/app/tree/feature%2Fenterprise-checkout",
          latestCommitSha: "def456"
        }
      ]
    });
    expect(fetcher).toHaveBeenCalledWith(
      "https://github.company.test/api/v3/repos/figops/app/pulls?state=all&per_page=20",
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer ghe_token"
        })
      })
    );
  });

  it("maps GitLab merge requests, commits, and branches as a source-control feed", async () => {
    const fetcher = vi.fn<FetchLike>(async (input) => {
      const url = String(input);
      if (url.endsWith("/merge_requests?state=all&per_page=20")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => [
            {
              iid: 7,
              title: "Implement checkout form",
              state: "merged",
              web_url: "https://gitlab.com/figops/app/-/merge_requests/7"
            },
            {
              iid: 8,
              title: "Adjust checkout spacing",
              state: "opened",
              web_url: "https://gitlab.com/figops/app/-/merge_requests/8"
            }
          ]
        };
      }

      if (url.endsWith("/repository/commits?per_page=20")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => [
            {
              id: "abc123456789",
              message: "Implement checkout form",
              author_name: "Developer",
              authored_date: "2026-01-02T03:04:05Z",
              web_url: "https://gitlab.com/figops/app/-/commit/abc123456789"
            }
          ]
        };
      }

      if (url.endsWith("/repository/branches?per_page=20")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => [
            {
              name: "feature/checkout-form",
              web_url: "https://gitlab.com/figops/app/-/tree/feature%2Fcheckout-form",
              commit: { id: "abc123456789" }
            }
          ]
        };
      }

      throw new Error(`Unexpected GitLab URL ${url}`);
    });
    const connection = {
      provider: "gitlab" as const,
      profile: {
        repository: "figops/app",
        token: "glpat_test"
      }
    };
    const adapter = new GitLabSourceControlAdapter(fetcher);

    await expect(
      adapter.getDevelopmentFeed({ itemId: "GL-1", connection })
    ).resolves.toEqual({
      itemId: "GL-1",
      pullRequests: [
        {
          id: "7",
          title: "Implement checkout form",
          status: "merged",
          url: "https://gitlab.com/figops/app/-/merge_requests/7"
        },
        {
          id: "8",
          title: "Adjust checkout spacing",
          status: "open",
          url: "https://gitlab.com/figops/app/-/merge_requests/8"
        }
      ],
      commits: [
        {
          sha: "abc123456789",
          message: "Implement checkout form",
          author: "Developer",
          authoredAt: "2026-01-02T03:04:05Z",
          url: "https://gitlab.com/figops/app/-/commit/abc123456789"
        }
      ],
      branches: [
        {
          name: "feature/checkout-form",
          url: "https://gitlab.com/figops/app/-/tree/feature%2Fcheckout-form",
          latestCommitSha: "abc123456789"
        }
      ]
    });
    expect(fetcher).toHaveBeenCalledWith(
      "https://gitlab.com/api/v4/projects/figops%2Fapp/merge_requests?state=all&per_page=20",
      expect.objectContaining({
        headers: expect.objectContaining({
          Accept: "application/json",
          "PRIVATE-TOKEN": "glpat_test"
        })
      })
    );

    await expect(
      adapter.linkBranch({
        itemId: "GL-1",
        branchName: "feature/checkout-form",
        connection
      })
    ).resolves.toEqual({
      name: "feature/checkout-form",
      url: "https://gitlab.com/figops/app/-/tree/feature%2Fcheckout-form"
    });
  });

  it("maps GitLab Self-Managed API and HTML URLs through a configured base URL", async () => {
    const fetcher = vi.fn<FetchLike>(async (input) => {
      const url = String(input);
      if (url.endsWith("/merge_requests?state=all&per_page=20")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => []
        };
      }

      if (url.endsWith("/repository/commits?per_page=20")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => []
        };
      }

      if (url.endsWith("/repository/branches?per_page=20")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => [
            {
              name: "feature/self-managed-checkout",
              commit: { id: "def456" }
            }
          ]
        };
      }

      throw new Error(`Unexpected GitLab Self-Managed URL ${url}`);
    });
    const connection = {
      provider: "gitlab-self-managed" as const,
      profile: {
        baseUrl: "https://gitlab.company.test",
        repository: "figops/app",
        token: "glpat_self_managed"
      }
    };
    const adapter = new GitLabSourceControlAdapter(fetcher);

    await expect(
      adapter.getDevelopmentFeed({ itemId: "GLSM-1", connection })
    ).resolves.toMatchObject({
      branches: [
        {
          name: "feature/self-managed-checkout",
          url: "https://gitlab.company.test/figops/app/-/tree/feature%2Fself-managed-checkout",
          latestCommitSha: "def456"
        }
      ]
    });
    expect(fetcher).toHaveBeenCalledWith(
      "https://gitlab.company.test/api/v4/projects/figops%2Fapp/merge_requests?state=all&per_page=20",
      expect.objectContaining({
        headers: expect.objectContaining({
          "PRIVATE-TOKEN": "glpat_self_managed"
        })
      })
    );
  });

  it("maps Bitbucket Cloud pull requests, commits, and branches as a source-control feed", async () => {
    const fetcher = vi.fn<FetchLike>(async (input) => {
      const url = String(input);
      if (url.endsWith("/pullrequests?state=OPEN&state=MERGED&state=DECLINED&pagelen=20")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            values: [
              {
                id: 42,
                title: "Implement checkout form",
                state: "MERGED",
                links: {
                  html: { href: "https://bitbucket.org/figops/app/pull-requests/42" }
                },
                source: {
                  branch: { name: "feature/checkout-form" }
                }
              },
              {
                id: 43,
                title: "Adjust checkout spacing",
                state: "OPEN",
                links: {
                  html: { href: "https://bitbucket.org/figops/app/pull-requests/43" }
                }
              }
            ]
          })
        };
      }

      if (url.endsWith("/commits?pagelen=20")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            values: [
              {
                hash: "abc123456789",
                message: "Implement checkout form",
                author: {
                  raw: "Developer <developer@example.test>",
                  user: { display_name: "Developer" }
                },
                date: "2026-01-02T03:04:05+00:00",
                links: {
                  html: { href: "https://bitbucket.org/figops/app/commits/abc123456789" }
                }
              }
            ]
          })
        };
      }

      if (url.endsWith("/refs/branches?pagelen=20")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            values: [
              {
                name: "feature/checkout-form",
                target: { hash: "abc123456789" },
                links: {
                  html: { href: "https://bitbucket.org/figops/app/branch/feature/checkout-form" }
                }
              }
            ]
          })
        };
      }

      throw new Error(`Unexpected Bitbucket Cloud URL ${url}`);
    });
    const connection = {
      provider: "bitbucket-cloud" as const,
      profile: {
        repository: "figops/app",
        token: "bb_cloud_token"
      }
    };
    const adapter = new BitbucketSourceControlAdapter(fetcher);

    await expect(
      adapter.getDevelopmentFeed({ itemId: "BB-1", connection })
    ).resolves.toEqual({
      itemId: "BB-1",
      pullRequests: [
        {
          id: "42",
          title: "Implement checkout form",
          status: "merged",
          url: "https://bitbucket.org/figops/app/pull-requests/42"
        },
        {
          id: "43",
          title: "Adjust checkout spacing",
          status: "open",
          url: "https://bitbucket.org/figops/app/pull-requests/43"
        }
      ],
      commits: [
        {
          sha: "abc123456789",
          message: "Implement checkout form",
          author: "Developer",
          authoredAt: "2026-01-02T03:04:05+00:00",
          url: "https://bitbucket.org/figops/app/commits/abc123456789"
        }
      ],
      branches: [
        {
          name: "feature/checkout-form",
          url: "https://bitbucket.org/figops/app/branch/feature/checkout-form",
          latestCommitSha: "abc123456789"
        }
      ]
    });
    expect(fetcher).toHaveBeenCalledWith(
      "https://api.bitbucket.org/2.0/repositories/figops/app/pullrequests?state=OPEN&state=MERGED&state=DECLINED&pagelen=20",
      expect.objectContaining({
        headers: expect.objectContaining({
          Accept: "application/json",
          Authorization: "Bearer bb_cloud_token"
        })
      })
    );

    await expect(
      adapter.linkBranch({
        itemId: "BB-1",
        branchName: "feature/checkout-form",
        connection
      })
    ).resolves.toEqual({
      name: "feature/checkout-form",
      url: "https://bitbucket.org/figops/app/branch/feature%2Fcheckout-form"
    });
  });

  it("maps Bitbucket Data Center URLs through project and repository paths", async () => {
    const fetcher = vi.fn<FetchLike>(async (input) => {
      const url = String(input);
      if (url.endsWith("/pull-requests?state=ALL&limit=20")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            values: [
              {
                id: 91,
                title: "Enterprise checkout form",
                state: "OPEN"
              }
            ]
          })
        };
      }

      if (url.endsWith("/commits?limit=20")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            values: [
              {
                id: "def456",
                message: "Enterprise checkout form",
                author: { name: "Enterprise Developer" },
                authorTimestamp: Date.parse("2026-01-05T06:07:08Z")
              }
            ]
          })
        };
      }

      if (url.endsWith("/branches?limit=20")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            values: [
              {
                displayId: "feature/enterprise-checkout",
                latestCommit: "def456"
              }
            ]
          })
        };
      }

      throw new Error(`Unexpected Bitbucket Data Center URL ${url}`);
    });
    const connection = {
      provider: "bitbucket-data-center" as const,
      profile: {
        baseUrl: "https://bitbucket.company.test",
        repository: "PROJ/app",
        token: "bb_dc_token"
      }
    };
    const adapter = new BitbucketSourceControlAdapter(fetcher);

    await expect(
      adapter.getDevelopmentFeed({ itemId: "BBDC-1", connection })
    ).resolves.toMatchObject({
      pullRequests: [
        {
          id: "91",
          title: "Enterprise checkout form",
          status: "open",
          url: "https://bitbucket.company.test/projects/PROJ/repos/app/pull-requests/91/overview"
        }
      ],
      commits: [
        {
          sha: "def456",
          message: "Enterprise checkout form",
          author: "Enterprise Developer",
          authoredAt: "2026-01-05T06:07:08.000Z",
          url: "https://bitbucket.company.test/projects/PROJ/repos/app/commits/def456"
        }
      ],
      branches: [
        {
          name: "feature/enterprise-checkout",
          url: "https://bitbucket.company.test/projects/PROJ/repos/app/browse?at=refs%2Fheads%2Ffeature%2Fenterprise-checkout",
          latestCommitSha: "def456"
        }
      ]
    });
    expect(fetcher).toHaveBeenCalledWith(
      "https://bitbucket.company.test/rest/api/latest/projects/PROJ/repos/app/pull-requests?state=ALL&limit=20",
      expect.objectContaining({
        headers: expect.objectContaining({
          Accept: "application/json;charset=UTF-8",
          Authorization: "Bearer bb_dc_token"
        })
      })
    );
  });

});
