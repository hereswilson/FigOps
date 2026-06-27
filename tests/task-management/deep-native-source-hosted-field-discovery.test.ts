import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import { platformProviderCatalog } from "@core/platform/TrackerProviderKind";
import {
  BitbucketIssueTrackerAdapter,
  GitHubIssueTrackerAdapter,
  GitLabIssueTrackerAdapter
} from "@modules/task-management";
import type { TrackerConnection } from "@modules/task-management";

describe("deep-native source-hosted issue field discovery", () => {
  it("discovers GitHub labels and milestones as native issue metadata", async () => {
    const { fetcher, requests } = fixtureFetcher({
      "https://api.github.com/repos/figops/app/labels?per_page=100": [
        { id: 1, name: "handoff: ready", color: "0e8a16" },
        { id: 2, name: "visual qa", color: "5319e7" }
      ],
      "https://api.github.com/repos/figops/app/milestones?state=all&per_page=100": [
        { number: 12, title: "Sprint 12", state: "open" },
        { number: 13, title: "Sprint 13", state: "closed" }
      ]
    });

    const discovery = await new GitHubIssueTrackerAdapter(fetcher).discoverNativeFields({
      connection: githubConnection
    });

    expect(requests).toEqual([
      "https://api.github.com/repos/figops/app/labels?per_page=100",
      "https://api.github.com/repos/figops/app/milestones?state=all&per_page=100"
    ]);
    expect(discovery).toMatchObject({
      provider: "github",
      suggestedMappings: {
        acceptanceCriteria: "body",
        handoffStatus: "labels",
        sprint: "milestone"
      }
    });
    expect(discovery.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          allowedValues: ["handoff: ready", "visual qa"],
          custom: false,
          id: "labels",
          name: "Labels / Handoff Status",
          type: "label[]"
        }),
        expect.objectContaining({
          allowedValues: ["Sprint 12", "Sprint 13"],
          custom: false,
          id: "milestone",
          name: "Milestone / Sprint",
          type: "milestone"
        })
      ])
    );
    expect(discovery.workflowStates).toEqual([
      { category: "built-in", name: "open" },
      { category: "built-in", name: "closed" }
    ]);
  });

  it("discovers GitLab labels and milestones for cloud or self-managed projects", async () => {
    const { fetcher, requests } = fixtureFetcher({
      "https://gitlab.com/api/v4/projects/figops%2Fapp/labels?per_page=100": [
        { id: 21, name: "handoff::ready", color: "#00c875" }
      ],
      "https://gitlab.com/api/v4/projects/figops%2Fapp/milestones?state=all&per_page=100": [
        { id: 31, title: "Sprint 12", state: "active" },
        { id: 32, title: "Sprint 11", state: "closed" }
      ]
    });

    const discovery = await new GitLabIssueTrackerAdapter(fetcher).discoverNativeFields({
      connection: gitlabConnection
    });

    expect(requests).toEqual([
      "https://gitlab.com/api/v4/projects/figops%2Fapp/labels?per_page=100",
      "https://gitlab.com/api/v4/projects/figops%2Fapp/milestones?state=all&per_page=100"
    ]);
    expect(discovery.suggestedMappings).toEqual({
      acceptanceCriteria: "description",
      handoffStatus: "labels",
      sprint: "milestone"
    });
    expect(discovery.workflowStates).toEqual([
      { category: "built-in", name: "opened" },
      { category: "built-in", name: "closed" }
    ]);
  });

  it("discovers Bitbucket Cloud issue tracker metadata without inventing custom fields", async () => {
    const { fetcher, requests } = fixtureFetcher({
      "https://api.bitbucket.org/2.0/repositories/figops/app/components": {
        values: [{ id: 1, name: "Design System" }]
      },
      "https://api.bitbucket.org/2.0/repositories/figops/app/milestones": {
        values: [{ id: 2, name: "Sprint 12" }]
      },
      "https://api.bitbucket.org/2.0/repositories/figops/app/versions": {
        values: [{ id: 3, name: "v1.2" }]
      }
    });

    const discovery = await new BitbucketIssueTrackerAdapter(fetcher).discoverNativeFields({
      connection: bitbucketConnection
    });

    expect(requests).toEqual([
      "https://api.bitbucket.org/2.0/repositories/figops/app/components",
      "https://api.bitbucket.org/2.0/repositories/figops/app/milestones",
      "https://api.bitbucket.org/2.0/repositories/figops/app/versions"
    ]);
    expect(discovery.suggestedMappings).toEqual({
      acceptanceCriteria: "content.raw",
      handoffStatus: "state",
      sprint: "milestone"
    });
    expect(discovery.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          allowedValues: ["Design System"],
          custom: false,
          id: "component",
          type: "component"
        }),
        expect.objectContaining({
          allowedValues: ["Sprint 12"],
          custom: false,
          id: "milestone",
          type: "milestone"
        })
      ])
    );
    expect(discovery.workflowStates).toEqual([
      { category: "built-in", name: "submitted" },
      { category: "built-in", name: "new" },
      { category: "built-in", name: "open" },
      { category: "built-in", name: "on hold" },
      { category: "terminal", name: "resolved" },
      { category: "terminal", name: "duplicate" },
      { category: "terminal", name: "invalid" },
      { category: "terminal", name: "wontfix" },
      { category: "terminal", name: "closed" }
    ]);
  });

  it("keeps Bitbucket Data Center task-field discovery behind Jira/work-item configuration instead of faking an issue tracker", () => {
    const dataCenter = platformProviderCatalog["bitbucket-data-center"];

    expect(dataCenter.roles).toEqual(["sourceControl"]);
    expect(dataCenter.implementedCapabilities.canReadItems).toBe(false);
    expect(dataCenter.implementedCapabilities.canWriteComments).toBe(false);
    expect(dataCenter.implementedCapabilities.canReadPullRequests).toBe(true);
    expect(dataCenter.nativeCapabilityGaps).not.toContain(
      "Provider-specific native fields, workflow states, hierarchy, and custom metadata."
    );
  });
});

const githubConnection: TrackerConnection = {
  provider: "github",
  profile: {
    repository: "figops/app",
    token: "ghp_test"
  }
};

const gitlabConnection: TrackerConnection = {
  provider: "gitlab",
  profile: {
    repository: "figops/app",
    token: "glpat_test"
  }
};

const bitbucketConnection: TrackerConnection = {
  provider: "bitbucket-cloud",
  profile: {
    repository: "figops/app",
    token: "bb-token"
  }
};

const fixtureFetcher = (
  fixtures: Record<string, unknown>
): { readonly fetcher: FetchLike; readonly requests: readonly string[] } => {
  const requests: string[] = [];
  const fetcher = vi.fn(async (input: string) => {
    requests.push(input);
    if (!(input in fixtures)) {
      throw new Error(`Missing source-hosted discovery fixture for ${input}`);
    }

    return {
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => fixtures[input]
    };
  });

  return { fetcher, requests };
};
