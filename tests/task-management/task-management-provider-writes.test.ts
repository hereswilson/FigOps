import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import type { ITaskCommentWriter } from "@modules/task-management";
import {
  AzureDevOpsTrackerAdapter,
  CommentBackedDesignSpecWriter,
  InMemoryTaskWriter,
  JiraCloudTrackerAdapter,
  JiraDataCenterTrackerAdapter,
  MockSourceControlReader,
  MockTaskReader,
  PushDesignSpecHandler,
  SettingsBackedTrackerConnectionResolver,
  StaticTaskProviderRegistry
} from "@modules/task-management";
import { adoResolver } from "./taskManagementTestHelpers";

describe("task management provider writes", () => {
  it("pushes design specs through existing provider comment APIs with redaction and size caps", async () => {
    const commentWriter: ITaskCommentWriter & {
      readonly addComment: ReturnType<typeof vi.fn<ITaskCommentWriter["addComment"]>>;
    } = {
      addComment: vi.fn(async () => true)
    };
    const writer = new CommentBackedDesignSpecWriter(commentWriter, {
      maxCommentLength: 240
    });

    await expect(
      writer.pushDesignSpec({
        itemId: "TASK-1",
        markdownSpec:
          "Spec body with apiToken=abc123 and https://user:secret@example.test/path " +
          "A".repeat(500),
        designTokens: {
          "Color/Primary": "#1a334d",
          access_token: "secret-token"
        },
        connection: {
          provider: "asana",
          profile: { token: "asana-token" }
        }
      })
    ).resolves.toBe(true);

    expect(commentWriter.addComment).toHaveBeenCalledOnce();
    const request = commentWriter.addComment.mock.calls[0]?.[0];

    expect(request).toMatchObject({
      itemId: "TASK-1",
      connection: {
        provider: "asana"
      }
    });
    expect(request?.markdownMessage).toContain("FigOps design spec");
    expect(request?.markdownMessage).toContain("Color/Primary");
    expect(request?.markdownMessage).toContain("[redacted]");
    expect(request?.markdownMessage).not.toContain("abc123");
    expect(request?.markdownMessage).not.toContain("secret-token");
    expect(request?.markdownMessage.length).toBeLessThanOrEqual(240);
  });

  it("maps Azure DevOps fields, comments, and PR artifact links into a TrackedItem", async () => {
    const fetcher = vi.fn<FetchLike>(async (input) => ({
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => {
        const url = String(input);
        if (url.includes("/comments?")) {
          return {
            comments: [
              {
                id: 7,
                text: "Please match the PM spacing notes.",
                createdDate: "2026-01-02T03:04:05Z",
                createdBy: { displayName: "PM" }
              }
            ]
          };
        }

        return {
          id: 42,
          fields: {
            "System.Title": "Checkout",
            "System.State": "Active",
            "System.Description": "Build checkout",
            "Microsoft.VSTS.Common.AcceptanceCriteria": "<p>Can submit</p>",
            "System.IterationPath": "Project\\Sprint 12"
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

    const item = await new AzureDevOpsTrackerAdapter(fetcher).fetchTrackedItem({
      itemId: "42",
      connection: {
        provider: "azure-devops",
        organization: "org",
        project: "project",
        pat: "pat"
      }
    });

    expect(item).toMatchObject({
      provider: "azure-devops",
      id: "42",
      title: "Checkout",
      acceptanceCriteria: { format: "html", content: "<p>Can submit</p>" },
      comments: [{ id: "7", author: "PM", body: "Please match the PM spacing notes." }],
      pullRequests: [{ id: "442" }],
      links: expect.arrayContaining(["https://dev.azure.com/org/project/_workitems/edit/42"])
    });
    expect(fetcher).toHaveBeenCalledWith(
      expect.stringContaining("_apis/wit/workitems/42"),
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: expect.any(String) }) })
    );
  });

  it("maps Azure DevOps Server URLs through collection and project paths", async () => {
    const fetcher = vi.fn<FetchLike>(async (input) => ({
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => {
        const url = String(input);
        if (url.includes("/comments?")) {
          return { comments: [] };
        }

        return {
          id: 42,
          fields: {
            "System.Title": "Checkout",
            "System.State": "Active"
          },
          relations: []
        };
      }
    }));

    const item = await new AzureDevOpsTrackerAdapter(fetcher).fetchTrackedItem({
      itemId: "42",
      connection: {
        provider: "azure-devops-server",
        serverUrl: "https://ado.company.test/tfs",
        collection: "DefaultCollection",
        project: "Web",
        pat: "pat",
        repositoryId: "repo",
        apiVersion: "6.0"
      } as any
    });

    expect(item).toMatchObject({
      provider: "azure-devops-server",
      links: ["https://ado.company.test/tfs/DefaultCollection/Web/_workitems/edit/42"]
    });
    expect(fetcher).toHaveBeenCalledWith(
      "https://ado.company.test/tfs/DefaultCollection/Web/_apis/wit/workitems/42?$expand=Relations&api-version=6.0",
      expect.any(Object)
    );
    expect(fetcher).toHaveBeenCalledWith(
      "https://ado.company.test/tfs/DefaultCollection/Web/_apis/wit/workItems/42/comments?api-version=6.0-preview.4",
      expect.any(Object)
    );
  });

  it("resolves Azure DevOps Server settings into a provider connection", async () => {
    const resolver = new SettingsBackedTrackerConnectionResolver({
      send: async () =>
        ({
          activeProvider: "azure-devops-server",
          credentials: {
            azureDevOpsServer: {
              serverUrl: "https://ado.company.test/tfs",
              collection: "DefaultCollection",
              project: "Web",
              pat: "pat",
              repositoryId: "repo",
              apiVersion: "6.0"
            }
          },
          fieldMappings: [
            {
              provider: "azure-devops-server",
              acceptanceCriteriaField: "Custom.AcceptanceCriteria",
              handoffStatusField: "Custom.Handoff",
              designSpecField: "Custom.DesignSpec"
            }
          ]
        }) as any
    } as any);

    await expect(resolver.resolve()).resolves.toEqual({
      provider: "azure-devops-server",
      serverUrl: "https://ado.company.test/tfs",
      collection: "DefaultCollection",
      project: "Web",
      pat: "pat",
      repositoryId: "repo",
      apiVersion: "6.0",
      fieldMappings: {
        acceptanceCriteria: "Custom.AcceptanceCriteria",
        handoffStatus: "Custom.Handoff",
        designSpec: "Custom.DesignSpec"
      }
    });
  });

  it("maps Jira Cloud comments into a TrackedItem", async () => {
    const fetcher = vi.fn<FetchLike>(async (input) => ({
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => {
        if (String(input).endsWith("/comment")) {
          return {
            comments: [
              {
                id: "10001",
                author: { displayName: "Designer" },
                created: "2026-02-03T04:05:06.000+0000",
                body: {
                  content: [
                    {
                      content: [{ text: "Acceptance criteria clarified." }]
                    }
                  ]
                }
              }
            ]
          };
        }

        return {
          id: "10000",
          key: "UX-12",
          fields: {
            summary: "Checkout",
            status: { name: "In Progress" },
            description: "Build checkout"
          }
        };
      }
    }));

    const item = await new JiraCloudTrackerAdapter(fetcher).fetchTrackedItem({
      itemId: "UX-12",
      connection: {
        provider: "jira-cloud",
        siteUrl: "https://figops.atlassian.net",
        email: "designer@example.com",
        apiToken: "token"
      }
    });

    expect(item.comments).toEqual([
      {
        id: "10001",
        author: "Designer",
        body: "Acceptance criteria clarified.",
        createdAt: "2026-02-03T04:05:06.000+0000"
      }
    ]);
    expect(item.links).toContain("https://figops.atlassian.net/browse/UX-12");
  });

  it("maps Jira Data Center comments into a TrackedItem", async () => {
    const fetcher = vi.fn<FetchLike>(async (input) => ({
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => {
        if (String(input).endsWith("/comment")) {
          return {
            comments: [
              {
                id: "20001",
                author: { name: "qa" },
                created: "2026-03-04T05:06:07.000+0000",
                body: "Spacing mismatch logged."
              }
            ]
          };
        }

        return {
          id: "20000",
          key: "WEB-9",
          fields: {
            summary: "Checkout",
            status: { name: "Selected for Development" }
          }
        };
      }
    }));

    const item = await new JiraDataCenterTrackerAdapter(fetcher).fetchTrackedItem({
      itemId: "WEB-9",
      connection: {
        provider: "jira-data-center",
        baseUrl: "https://jira.example.test",
        token: "token"
      }
    });

    expect(item.comments).toEqual([
      {
        id: "20001",
        author: "qa",
        body: "Spacing mismatch logged.",
        createdAt: "2026-03-04T05:06:07.000+0000"
      }
    ]);
    expect(item.links).toContain("https://jira.example.test/browse/WEB-9");
  });

  it("uses provider write payloads for live handoff and design spec updates", async () => {
    const fetcher = vi.fn<FetchLike>(async () => ({
      ok: true,
      status: 204,
      statusText: "No Content",
      json: async () => ({})
    }));

    await new AzureDevOpsTrackerAdapter(fetcher).pushHandoffStatus({
      itemId: "42",
      status: "Ready",
      connection: {
        provider: "azure-devops",
        organization: "org",
        project: "project",
        pat: "pat",
        fieldMappings: { handoffStatus: "Custom.HandoffStatus" }
      }
    });

    expect(fetcher).toHaveBeenCalledWith(
      expect.stringContaining("_apis/wit/workitems/42"),
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify([
          { op: "add", path: "/fields/Custom.HandoffStatus", value: "Ready" }
        ])
      })
    );
  });

  it("uses Azure DevOps live-write payloads for comments and design specs", async () => {
    const fetcher = vi.fn<FetchLike>(async () => ({
      ok: true,
      status: 204,
      statusText: "No Content",
      json: async () => ({})
    }));
    const adapter = new AzureDevOpsTrackerAdapter(fetcher);
    const connection = {
      provider: "azure-devops" as const,
      organization: "org",
      project: "project",
      pat: "pat",
      fieldMappings: { designSpec: "Custom.DesignSpec" }
    };

    await adapter.addComment({
      itemId: "42",
      markdownMessage: "Spacing is off.",
      connection
    });
    await adapter.pushDesignSpec({
      itemId: "42",
      markdownSpec: "Spec body",
      designTokens: { "Color/Primary": "#1a334d" },
      connection
    });

    expect(fetcher).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("_apis/wit/workItems/42/comments"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ text: "Spacing is off." })
      })
    );
    expect(fetcher).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("_apis/wit/workitems/42"),
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify([
          {
            op: "add",
            path: "/fields/Custom.DesignSpec",
            value: 'Spec body\n\n{\n  "Color/Primary": "#1a334d"\n}'
          }
        ])
      })
    );
  });

  it("uses Jira Cloud live-write payloads with ADF comments and field updates", async () => {
    const fetcher = vi.fn<FetchLike>(async () => ({
      ok: true,
      status: 204,
      statusText: "No Content",
      json: async () => ({})
    }));
    const adapter = new JiraCloudTrackerAdapter(fetcher);
    const connection = {
      provider: "jira-cloud" as const,
      siteUrl: "https://figops.atlassian.net",
      email: "designer@example.com",
      apiToken: "token",
      fieldMappings: {
        handoffStatus: "customfield_10010",
        designSpec: "customfield_10011"
      }
    };

    await adapter.addComment({
      itemId: "UX-12",
      markdownMessage: "Padding is off.",
      connection
    });
    await adapter.pushHandoffStatus({
      itemId: "UX-12",
      status: "Design handoff ready",
      connection
    });
    await adapter.pushDesignSpec({
      itemId: "UX-12",
      markdownSpec: "Spec body",
      designTokens: { "Color/Primary": "#1a334d" },
      connection
    });

    expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toEqual({
      body: {
        type: "doc",
        version: 1,
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Padding is off." }]
          }
        ]
      }
    });
    expect(JSON.parse(String(fetcher.mock.calls[1][1]?.body))).toEqual({
      fields: { customfield_10010: "Design handoff ready" }
    });
    expect(JSON.parse(String(fetcher.mock.calls[2][1]?.body))).toEqual({
      fields: {
        customfield_10011: 'Spec body\n\n{\n  "Color/Primary": "#1a334d"\n}'
      }
    });
  });

  it("uses Jira Data Center live-write payloads for comments and field updates", async () => {
    const fetcher = vi.fn<FetchLike>(async () => ({
      ok: true,
      status: 204,
      statusText: "No Content",
      json: async () => ({})
    }));
    const adapter = new JiraDataCenterTrackerAdapter(fetcher);
    const connection = {
      provider: "jira-data-center" as const,
      baseUrl: "https://jira.example.test",
      token: "token",
      fieldMappings: {
        handoffStatus: "customfield_20010",
        designSpec: "customfield_20011"
      }
    };

    await adapter.addComment({
      itemId: "WEB-9",
      markdownMessage: "Spacing mismatch.",
      connection
    });
    await adapter.pushHandoffStatus({
      itemId: "WEB-9",
      status: "Design handoff ready",
      connection
    });
    await adapter.pushDesignSpec({
      itemId: "WEB-9",
      markdownSpec: "Spec body",
      designTokens: { "Color/Primary": "#1a334d" },
      connection
    });

    expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toEqual({
      body: "Spacing mismatch."
    });
    expect(JSON.parse(String(fetcher.mock.calls[1][1]?.body))).toEqual({
      fields: { customfield_20010: "Design handoff ready" }
    });
    expect(JSON.parse(String(fetcher.mock.calls[2][1]?.body))).toEqual({
      fields: {
        customfield_20011: 'Spec body\n\n{\n  "Color/Primary": "#1a334d"\n}'
      }
    });
  });

  it("extracts design tokens from the current selection when pushing a design spec", async () => {
    const writer = new InMemoryTaskWriter();
    const reader = new MockTaskReader();
    const registry = new StaticTaskProviderRegistry({
      "azure-devops": { reader, writer, sourceControl: new MockSourceControlReader() },
      "azure-devops-server": { reader, writer, sourceControl: new MockSourceControlReader() },
      "jira-cloud": { reader, writer, sourceControl: new MockSourceControlReader() },
      "jira-data-center": { reader, writer, sourceControl: new MockSourceControlReader() }
    });

    await new PushDesignSpecHandler(
      adoResolver(),
      registry,
      {
        getCurrentSelection: async () => ({
          selectedNodeIds: ["1:1"],
          nodes: [
            {
              id: "1:1",
              name: "Primary CTA",
              type: "FRAME",
              boundVariables: { fills: ["Color/Primary"] },
              fills: [{ type: "SOLID", color: { r: 0.1, g: 0.2, b: 0.3 } }]
            }
          ]
        })
      }
    ).handle({
      type: "task.pushDesignSpec",
      itemId: "42",
      markdownSpec: "Spec body",
      designTokens: {}
    });

    expect(writer.writes).toContainEqual({
      kind: "design-spec",
      itemId: "42",
      payload: {
        markdownSpec: "Spec body",
        designTokens: {
          "Primary CTA.fills": "Color/Primary",
          "Primary CTA.fill.1": "#1a334d"
        }
      }
    });
  });

  it("saves a Figma version audit snapshot before pushing a design spec", async () => {
    const writer = new InMemoryTaskWriter();
    const reader = new MockTaskReader();
    const registry = new StaticTaskProviderRegistry({
      "azure-devops": { reader, writer, sourceControl: new MockSourceControlReader() },
      "azure-devops-server": { reader, writer, sourceControl: new MockSourceControlReader() },
      "jira-cloud": { reader, writer, sourceControl: new MockSourceControlReader() },
      "jira-data-center": { reader, writer, sourceControl: new MockSourceControlReader() }
    });
    const versionHistory = {
      saveVersionSnapshot: vi.fn(async () => ({ id: "version-1" }))
    };

    await new PushDesignSpecHandler(
      adoResolver(),
      registry,
      undefined,
      versionHistory
    ).handle({
      type: "task.pushDesignSpec",
      itemId: "42",
      markdownSpec: "Spec body",
      designTokens: { "Color/Primary": "#1a334d" }
    });

    expect(versionHistory.saveVersionSnapshot).toHaveBeenCalledWith({
      title: "FigOps design spec for 42",
      description: "Spec body"
    });
    expect(writer.writes).toContainEqual({
      kind: "design-spec",
      itemId: "42",
      payload: {
        markdownSpec: "Spec body\n\nFigma version snapshot: version-1",
        designTokens: { "Color/Primary": "#1a334d" }
      }
    });
  });

});
