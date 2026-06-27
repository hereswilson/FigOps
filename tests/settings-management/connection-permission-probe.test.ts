import { describe, expect, it, vi } from "vitest";
import type { FetchLike, FetchResponseLike } from "@core/http/FetchLike";
import { ProviderConnectionPermissionProbe } from "@modules/settings-management/Infrastructure/ProviderConnectionPermissionProbe";
import { createDefaultSettings } from "@modules/settings-management";

describe("provider connection permission probe", () => {
  it("maps GitHub repository permissions into issue and source-control capabilities", async () => {
    const { fetcher, requests } = jsonFetcher({
      permissions: {
        pull: true,
        push: false,
        triage: false,
        maintain: false,
        admin: false
      }
    });
    const settings = {
      ...createDefaultSettings(),
      activeIssueTracker: "github" as const,
      credentials: {
        platformProfiles: {
          github: {
            repository: "figops/app",
            token: "github-token"
          }
        }
      }
    };

    const result = await new ProviderConnectionPermissionProbe(fetcher).probe({
      provider: "github",
      settings,
      target: "issueTracker"
    });

    expect(result.permissions).toMatchObject({
      canReadItems: true,
      canWriteComments: false,
      canReadPullRequests: true,
      canReadCommits: true,
      canReadBranches: true,
      canLinkBranches: true
    });
    expect(requests[0]?.url).toBe("https://api.github.com/repos/figops/app");
    expect(requests[0]?.headers).toMatchObject({
      Authorization: "Bearer github-token",
      "X-GitHub-Api-Version": "2022-11-28"
    });
  });

  it("uses the configured GitHub Enterprise API base URL", async () => {
    const { fetcher, requests } = jsonFetcher({
      permissions: {
        pull: true,
        push: true
      }
    });
    const settings = {
      ...createDefaultSettings(),
      activeSourceControl: "github-enterprise-server" as const,
      credentials: {
        platformProfiles: {
          "github-enterprise-server": {
            baseUrl: "https://github.company.test/api/v3",
            repository: "figops/app",
            token: "enterprise-token"
          }
        }
      }
    };

    const result = await new ProviderConnectionPermissionProbe(fetcher).probe({
      provider: "github-enterprise-server",
      settings,
      target: "sourceControl"
    });

    expect(result.permissions).toMatchObject({
      canReadBranches: true,
      canLinkBranches: true
    });
    expect(requests[0]?.url).toBe("https://github.company.test/api/v3/repos/figops/app");
  });

  it("rejects credentialed GitHub Enterprise probe URLs before fetch", async () => {
    const fetcher = vi.fn(async () => response({}));
    const settings = {
      ...createDefaultSettings(),
      activeSourceControl: "github-enterprise-server" as const,
      credentials: {
        platformProfiles: {
          "github-enterprise-server": {
            baseUrl: "https://token@github.company.test/api/v3",
            repository: "figops/app",
            token: "enterprise-token"
          }
        }
      }
    };

    const result = await new ProviderConnectionPermissionProbe(fetcher).probe({
      provider: "github-enterprise-server",
      settings,
      target: "sourceControl"
    });

    expect(fetcher).not.toHaveBeenCalled();
    expect(result.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "settings.diagnostics.provider_probe_failed",
          severity: "error"
        })
      ])
    );
  });

  it("rejects untrusted GitHub Cloud probe hosts before fetch", async () => {
    const fetcher = vi.fn(async () => response({}));
    const settings = {
      ...createDefaultSettings(),
      activeSourceControl: "github" as const,
      credentials: {
        platformProfiles: {
          github: {
            baseUrl: "https://api.github.example.test",
            repository: "figops/app",
            token: "github-token"
          }
        }
      }
    };

    const result = await new ProviderConnectionPermissionProbe(fetcher).probe({
      provider: "github",
      settings,
      target: "sourceControl"
    });

    expect(fetcher).not.toHaveBeenCalled();
    expect(result.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "settings.diagnostics.provider_probe_failed",
          severity: "error"
        })
      ])
    );
  });

  it("uses Jira mypermissions to distinguish read, comment, and field-write access", async () => {
    const { fetcher, requests } = jsonFetcher({
      permissions: {
        BROWSE_PROJECTS: { havePermission: true },
        ADD_COMMENTS: { havePermission: false },
        EDIT_ISSUES: { havePermission: true }
      }
    });
    const settings = {
      ...createDefaultSettings(),
      activeIssueTracker: "jira-cloud" as const,
      credentials: {
        jiraCloud: {
          siteUrl: "https://figops.atlassian.net",
          email: "designer@example.test",
          apiToken: "jira-token"
        }
      }
    };

    const result = await new ProviderConnectionPermissionProbe(fetcher).probe({
      provider: "jira-cloud",
      settings,
      target: "issueTracker"
    });

    expect(result.permissions).toMatchObject({
      canReadItems: true,
      canWriteComments: false,
      canPushDesignSpec: true,
      canPushHandoffStatus: true
    });
    expect(requests[0]?.url).toBe(
      "https://figops.atlassian.net/rest/api/3/mypermissions?permissions=BROWSE_PROJECTS,ADD_COMMENTS,EDIT_ISSUES"
    );
    expect(requests[0]?.headers.Authorization).toBe(
      `Basic ${Buffer.from("designer@example.test:jira-token").toString("base64")}`
    );
  });

  it("probes ADO project and repository read access without mutating work items", async () => {
    const { fetcher, requests } = sequentialJsonFetcher([
      { id: "project-id", name: "Web" },
      { id: "repo-id", name: "web-app" }
    ]);
    const settings = {
      ...createDefaultSettings(),
      activeIssueTracker: "azure-devops" as const,
      credentials: {
        azureDevOps: {
          organization: "figops",
          project: "Web",
          pat: "ado-token",
          repositoryId: "web-app"
        }
      }
    };

    const result = await new ProviderConnectionPermissionProbe(fetcher).probe({
      provider: "azure-devops",
      settings,
      target: "issueTracker"
    });

    expect(result.permissions).toMatchObject({
      canReadItems: true,
      canReadPullRequests: true,
      canReadCommits: true,
      canReadBranches: true,
      canLinkBranches: true
    });
    expect(requests.map((request) => request.url)).toEqual([
      "https://dev.azure.com/figops/_apis/projects/Web?api-version=7.1",
      "https://dev.azure.com/figops/Web/_apis/git/repositories/web-app?api-version=7.1"
    ]);
  });

  it("uses Linear GraphQL viewer access as a safe read probe", async () => {
    const { fetcher, requests } = jsonFetcher({
      data: {
        viewer: {
          id: "user-1"
        }
      }
    });
    const settings = {
      ...createDefaultSettings(),
      activeIssueTracker: "linear" as const,
      credentials: {
        platformProfiles: {
          linear: {
            repository: "ENG",
            token: "linear-token"
          }
        }
      }
    };

    const result = await new ProviderConnectionPermissionProbe(fetcher).probe({
      provider: "linear",
      settings,
      target: "issueTracker"
    });

    expect(result.permissions).toMatchObject({
      canReadItems: true
    });
    expect(requests[0]?.url).toBe("https://api.linear.app/graphql");
    expect(JSON.parse(String(requests[0]?.body))).toMatchObject({
      query: expect.stringContaining("viewer")
    });
  });

  it("maps provider auth failures to denied implemented capabilities", async () => {
    const fetcher = vi.fn(async () => response({ ok: false, status: 403, statusText: "Forbidden" }));
    const settings = {
      ...createDefaultSettings(),
      activeIssueTracker: "github" as const,
      credentials: {
        platformProfiles: {
          github: {
            repository: "figops/app",
            token: "bad-token"
          }
        }
      }
    };

    const result = await new ProviderConnectionPermissionProbe(fetcher).probe({
      provider: "github",
      settings,
      target: "issueTracker"
    });

    expect(result.permissions).toMatchObject({
      canReadItems: false,
      canWriteComments: false,
      canReadPullRequests: false,
      canReadCommits: false,
      canReadBranches: false,
      canLinkBranches: false
    });
    expect(result.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "settings.diagnostics.provider_auth_failed",
          severity: "error"
        })
      ])
    );
  });
});

const jsonFetcher = (body: unknown): { readonly fetcher: FetchLike; readonly requests: RequestLog[] } => {
  const requests: RequestLog[] = [];
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    requests.push({
      url,
      headers: headersRecord(init?.headers),
      body: init?.body
    });
    return response({ body });
  });

  return { fetcher, requests };
};

const sequentialJsonFetcher = (
  bodies: readonly unknown[]
): { readonly fetcher: FetchLike; readonly requests: RequestLog[] } => {
  const requests: RequestLog[] = [];
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    requests.push({
      url,
      headers: headersRecord(init?.headers),
      body: init?.body
    });
    return response({ body: bodies[requests.length - 1] });
  });

  return { fetcher, requests };
};

interface RequestLog {
  readonly url: string;
  readonly headers: Record<string, string>;
  readonly body?: BodyInit | null;
}

const response = ({
  body = {},
  ok = true,
  status = 200,
  statusText = "OK"
}: {
  readonly body?: unknown;
  readonly ok?: boolean;
  readonly status?: number;
  readonly statusText?: string;
}): FetchResponseLike => ({
  ok,
  status,
  statusText,
  json: async () => body
});

const headersRecord = (headers: HeadersInit | undefined): Record<string, string> => {
  if (!headers) {
    return {};
  }

  if (headers instanceof Headers) {
    return Object.fromEntries(headers.entries());
  }

  if (Array.isArray(headers)) {
    return Object.fromEntries(headers);
  }

  return headers;
};
