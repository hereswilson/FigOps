import { describe, expect, it, vi } from "vitest";
import { setupMediator } from "@app/MediatorSetup";
import { createTaskProviderRegistry } from "@app/TaskProviderRegistrySetup";
import {
  GenerateSnippetQuery,
  GetHandoffPreparationQuery,
  SetCodegenFrameworkCommand
} from "@modules/code-generation/PublicAPI";
import { PublishDocumentationCommand } from "@modules/documentation-management/PublicAPI";
import {
  CompareImplementationQuery,
  GetComponentWorkbenchQuery
} from "@modules/implementation-intake/PublicAPI";
import {
  ClearCredentialsCommand,
  GetActiveSettingsQuery,
  SaveSettingsCommand
} from "@modules/settings-management/PublicAPI";
import { createDefaultSettings } from "@modules/settings-management";
import {
  FetchTrackedItemQuery,
  GetDevelopmentFeedQuery,
  GetLinkedTaskQuery
} from "@modules/task-management/PublicAPI";
import {
  ApproveVisualBaselineCommand,
  CompareVisualSnapshotsQuery,
  GetVisualBaselineSummaryQuery,
  LoadQaTargetCommand,
  SetOverlayOpacityCommand
} from "@modules/visual-qa/PublicAPI";

describe("mediator setup", () => {
  it("wires memory-runtime handlers across settings, codegen, task, and visual QA slices", async () => {
    const mediator = setupMediator({ runtime: "memory" });
    const settings = {
      ...createDefaultSettings(),
      credentials: {
        azureDevOps: {
          organization: "org",
          project: "project",
          pat: "pat"
        }
      }
    };

    await expect(mediator.send(new SaveSettingsCommand(settings))).resolves.toMatchObject({
      credentials: settings.credentials
    });
    await mediator.send(new SetCodegenFrameworkCommand("reactJsx"));
    await expect(mediator.send(new GetActiveSettingsQuery())).resolves.toMatchObject({
      defaultFramework: "reactJsx"
    });

    await expect(
      mediator.send(
        new GenerateSnippetQuery(undefined, {
          selectedNodeIds: ["1:1"],
          nodes: [{ id: "1:1", name: "Button", type: "TEXT", text: "Submit" }]
        })
      )
    ).resolves.toMatchObject({
      framework: "reactJsx",
      language: "TYPESCRIPT"
    });

    await expect(
      mediator.send(
        new GetHandoffPreparationQuery(undefined, {
          selectedNodeIds: ["1:2"],
          nodes: [
            {
              id: "1:2",
              name: "Primary Button",
              type: "INSTANCE",
              componentName: "Primary Button"
            }
          ]
        })
      )
    ).resolves.toMatchObject({
      snippet: expect.objectContaining({ framework: "reactJsx" })
    });

    await expect(
      mediator.send(
        new GetHandoffPreparationQuery("mui", {
          selectedNodeIds: ["1:2"],
          nodes: [
            {
              id: "1:2",
              name: "Primary Button",
              type: "INSTANCE",
              componentName: "Primary Button"
            }
          ]
        })
      )
    ).resolves.toMatchObject({
      readiness: expect.objectContaining({ score: expect.any(Number) }),
      tokenInspection: expect.objectContaining({ summary: expect.any(Object) }),
      snippet: expect.objectContaining({ framework: "mui" })
    });

    await expect(
      mediator.send(
        new PublishDocumentationCommand({
          connection: {
            provider: "confluence",
            profile: {
              baseUrl: "https://confluence.example.test",
              token: "test-token",
              workspace: "SPACE"
            }
          },
          markdown: "Checkout handoff notes",
          parentId: "SPACE",
          title: "Checkout Handoff"
        })
      )
    ).resolves.toMatchObject({
      provider: "confluence",
      title: "Checkout Handoff"
    });

    await expect(
      mediator.send(
        new CompareImplementationQuery(
          {
            sourceNodeIds: ["1:2"],
            warnings: [],
            roots: [
              {
                id: "1:2",
                kind: "component",
                name: "Primary Button",
                sourceType: "INSTANCE",
                tokens: [],
                children: [],
                component: {
                  figmaComponentName: "Primary Button",
                  targetComponentName: "BaseButton",
                  variants: [{ name: "Variant", value: "Primary" }]
                }
              }
            ]
          },
          `export const Primary = {
            args: { variant: "Secondary" },
            render: (args) => <BaseButton {...args} />
          };`,
          "storybook",
          "storybook:checkout"
        )
      )
    ).resolves.toMatchObject({
      differences: [
        {
          id: "variant-mismatch:1:2:variant"
        }
      ]
    });

    await expect(
      mediator.send(
        new GetComponentWorkbenchQuery(
          {
            sourceNodeIds: ["1:2"],
            warnings: [],
            roots: [
              {
                id: "1:2",
                kind: "component",
                name: "Primary Button",
                sourceType: "INSTANCE",
                tokens: [],
                children: [],
                component: {
                  figmaComponentName: "Primary Button",
                  targetComponentName: "BaseButton",
                  variants: [{ name: "Variant", value: "Primary" }]
                }
              }
            ]
          },
          '<BaseButton variant="Primary" storyId="button--primary" />',
          "jsx",
          "ui-source"
        )
      )
    ).resolves.toMatchObject({
      workbench: expect.objectContaining({ suggestions: expect.any(Array) }),
      playground: expect.any(Array),
      responsivePackage: expect.objectContaining({ missingBreakpoints: expect.any(Array) })
    });

    await expect(mediator.send(new GetLinkedTaskQuery("missing"))).resolves.toBeNull();
    await expect(mediator.send(new LoadQaTargetCommand("https://staging.example.test"))).resolves
      .toMatchObject({
        url: "https://staging.example.test"
      });
    await expect(mediator.send(new SetOverlayOpacityCommand(2))).resolves.toMatchObject({
      opacity: 1
    });
    await expect(
      mediator.send(
        new CompareVisualSnapshotsQuery(
          { width: 1, height: 1, data: new Uint8ClampedArray([0, 0, 0, 255]) },
          { width: 1, height: 1, data: new Uint8ClampedArray([0, 0, 0, 255]) }
        )
      )
    ).resolves.toMatchObject({ passes: true });
    await expect(
      mediator.send(
        new ApproveVisualBaselineCommand("accepted", "https://staging.example.test", {
          name: "desktop",
          width: 1440,
          height: 900
        })
      )
    ).resolves.toMatchObject({
      status: "accepted",
      viewport: { name: "desktop", width: 1440, height: 900 }
    });
    await expect(mediator.send(new GetVisualBaselineSummaryQuery())).resolves.toMatchObject({
      accepted: 1,
      latestStatus: "accepted"
    });

    await expect(mediator.send(new ClearCredentialsCommand())).resolves.toMatchObject({
      credentials: {}
    });
  });

  it("routes GitHub source-control queries through the live adapter", async () => {
    const fetcher = vi.fn(async (input: string) => {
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
              html_url: "https://github.com/figops/app/pull/17"
            }
          ]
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
          json: async () => []
        };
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
          activeProvider: "asana",
          activeIssueTracker: "asana",
          activeSourceControl: "github",
          credentials: {
            platformProfiles: {
              asana: { token: "asana-token", workspace: "Design" },
              github: { token: "ghp_test", repository: "figops/app" }
            }
          }
        })
      );

      await expect(mediator.send(new GetDevelopmentFeedQuery("GH-1", "github"))).resolves
        .toMatchObject({
          itemId: "GH-1",
          pullRequests: [{ id: "17", status: "merged" }]
        });
      expect(fetcher).toHaveBeenCalledWith(
        "https://api.github.com/repos/figops/app/pulls?state=all&per_page=20",
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: "Bearer ghp_test"
          })
        })
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("routes GitHub issue-tracker queries through the live adapter", async () => {
    const fetcher = vi.fn(async (input: string) => {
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
            body: "Acceptance Criteria",
            html_url: "https://github.com/figops/app/issues/123"
          })
        };
      }

      if (url.endsWith("/issues/123/comments")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => []
        };
      }

      throw new Error(`Unexpected GitHub issue URL ${url}`);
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
          activeProvider: "github",
          activeIssueTracker: "github",
          activeSourceControl: "none",
          credentials: {
            platformProfiles: {
              github: { token: "ghp_issues", repository: "figops/app" }
            }
          }
        })
      );

      await expect(mediator.send(new FetchTrackedItemQuery("123", "github"))).resolves
        .toMatchObject({
          provider: "github",
          key: "123",
          title: "Design checkout form"
        });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("routes GitLab source-control queries through the live adapter", async () => {
    const fetcher = vi.fn(async (input: string) => {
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
            }
          ]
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
          json: async () => []
        };
      }

      throw new Error(`Unexpected GitLab URL ${url}`);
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
          activeProvider: "asana",
          activeIssueTracker: "asana",
          activeSourceControl: "gitlab",
          credentials: {
            platformProfiles: {
              asana: { token: "asana-token", workspace: "Design" },
              gitlab: { token: "glpat_test", repository: "figops/app" }
            }
          }
        })
      );

      await expect(mediator.send(new GetDevelopmentFeedQuery("GL-1", "gitlab"))).resolves
        .toMatchObject({
          itemId: "GL-1",
          pullRequests: [{ id: "7", status: "merged" }]
        });
      expect(fetcher).toHaveBeenCalledWith(
        "https://gitlab.com/api/v4/projects/figops%2Fapp/merge_requests?state=all&per_page=20",
        expect.objectContaining({
          headers: expect.objectContaining({
            "PRIVATE-TOKEN": "glpat_test"
          })
        })
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("routes Bitbucket source-control queries through the live adapter", async () => {
    const fetcher = vi.fn(async (input: string) => {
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
                }
              }
            ]
          })
        };
      }

      if (url.endsWith("/commits?pagelen=20") || url.endsWith("/refs/branches?pagelen=20")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({ values: [] })
        };
      }

      throw new Error(`Unexpected Bitbucket URL ${url}`);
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
          activeProvider: "asana",
          activeIssueTracker: "asana",
          activeSourceControl: "bitbucket-cloud",
          credentials: {
            platformProfiles: {
              asana: { token: "asana-token", workspace: "Design" },
              "bitbucket-cloud": { token: "bb_cloud_token", repository: "figops/app" }
            }
          }
        })
      );

      await expect(
        mediator.send(new GetDevelopmentFeedQuery("BB-1", "bitbucket-cloud"))
      ).resolves.toMatchObject({
        itemId: "BB-1",
        pullRequests: [{ id: "42", status: "merged" }]
      });
      expect(fetcher).toHaveBeenCalledWith(
        "https://api.bitbucket.org/2.0/repositories/figops/app/pullrequests?state=OPEN&state=MERGED&state=DECLINED&pagelen=20",
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: "Bearer bb_cloud_token"
          })
        })
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("routes Linear issue-tracker queries through the live adapter", async () => {
    const fetcher = vi.fn(async (_input: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { query?: string };
      if (body.query?.includes("query FigOpsLinearIssue")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            data: {
              issue: {
                id: "linear-issue-uuid",
                identifier: "LIN-123",
                title: "Design checkout form",
                description: "Acceptance Criteria",
                url: "https://linear.app/figops/issue/LIN-123/design-checkout-form",
                state: { name: "In Progress" },
                comments: { nodes: [] }
              }
            }
          })
        };
      }

      throw new Error(`Unexpected Linear query ${body.query ?? ""}`);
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
          activeProvider: "linear",
          activeIssueTracker: "linear",
          activeSourceControl: "none",
          credentials: {
            platformProfiles: {
              linear: { token: "lin_api_key" }
            }
          }
        })
      );

      await expect(mediator.send(new FetchTrackedItemQuery("LIN-123", "linear"))).resolves
        .toMatchObject({
          provider: "linear",
          key: "LIN-123",
          title: "Design checkout form",
          state: "In Progress"
        });
      expect(fetcher).toHaveBeenCalledWith(
        "https://api.linear.app/graphql",
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            Authorization: "Bearer lin_api_key"
          })
        })
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("routes Zenhub issue-tracker queries through the live reader adapter", async () => {
    const fetcher = vi.fn(async (_input: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { query?: string };
      if (body.query?.includes("query FigOpsZenhubIssue")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            data: {
              issueByInfo: {
                id: "zenhub-issue-42",
                number: 42,
                title: "Design checkout form",
                state: "OPEN",
                body: "Acceptance Criteria",
                htmlUrl: "https://github.com/figops/app/issues/42",
                sprints: { nodes: [{ id: "sprint-12", name: "Sprint 12" }] }
              }
            }
          })
        };
      }

      throw new Error(`Unexpected Zenhub query ${body.query ?? ""}`);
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
          activeProvider: "zenhub",
          activeIssueTracker: "zenhub",
          activeSourceControl: "none",
          credentials: {
            platformProfiles: {
              zenhub: {
                repository: "123456",
                token: "zenhub-token",
                workspace: "workspace-1"
              }
            }
          }
        })
      );

      await expect(mediator.send(new FetchTrackedItemQuery("42", "zenhub"))).resolves
        .toMatchObject({
          provider: "zenhub",
          key: "42",
          title: "Design checkout form",
          state: "OPEN",
          capabilities: {
            canReadComments: false,
            canWriteComments: false
          }
        });
      expect(fetcher).toHaveBeenCalledWith(
        "https://api.zenhub.com/public/graphql",
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            Authorization: "Bearer zenhub-token"
          })
        })
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("routes YouTrack issue-tracker queries through the live reader adapter", async () => {
    const fetcher = vi.fn(async (input: string) => {
      const url = String(input);
      if (url.startsWith("https://figops.youtrack.cloud/api/issues/WEB-42?")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            id: "2-42",
            idReadable: "WEB-42",
            summary: "Design checkout form",
            description: "Acceptance Criteria",
            resolved: null,
            customFields: [
              { name: "State", value: { name: "In Progress" } },
              { name: "Sprint", value: { name: "Sprint 12" } }
            ]
          })
        };
      }

      if (url.startsWith("https://figops.youtrack.cloud/api/issues/WEB-42/comments?")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => []
        };
      }

      throw new Error(`Unexpected YouTrack URL ${url}`);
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
          activeProvider: "youtrack-cloud",
          activeIssueTracker: "youtrack-cloud",
          activeSourceControl: "none",
          credentials: {
            platformProfiles: {
              "youtrack-cloud": {
                baseUrl: "https://figops.youtrack.cloud",
                token: "perm:test-token"
              }
            }
          }
        })
      );

      await expect(mediator.send(new FetchTrackedItemQuery("WEB-42", "youtrack-cloud"))).resolves
        .toMatchObject({
          provider: "youtrack-cloud",
          key: "WEB-42",
          title: "Design checkout form",
          state: "In Progress"
        });
      expect(fetcher).toHaveBeenCalledWith(
        expect.stringContaining("https://figops.youtrack.cloud/api/issues/WEB-42?"),
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: "Bearer perm:test-token"
          })
        })
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("routes Asana issue-tracker queries through the live adapter", async () => {
    const fetcher = vi.fn(async (input: string, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith("https://app.asana.com/api/1.0/tasks/1201?")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            data: {
              gid: "1201",
              name: "Design checkout form",
              notes: "Acceptance Criteria",
              completed: false,
              permalink_url: "https://app.asana.com/0/42/1201",
              memberships: [{ section: { name: "Sprint 12" } }]
            }
          })
        };
      }

      if (url.startsWith("https://app.asana.com/api/1.0/tasks/1201/stories?")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({ data: [], next_page: null })
        };
      }

      throw new Error(`Unexpected Asana URL ${url} ${String(init?.method ?? "GET")}`);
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
          activeProvider: "asana",
          activeIssueTracker: "asana",
          activeSourceControl: "none",
          credentials: {
            platformProfiles: {
              asana: { token: "asana-token", project: "project-42" }
            }
          }
        })
      );

      await expect(mediator.send(new FetchTrackedItemQuery("1201", "asana"))).resolves
        .toMatchObject({
          provider: "asana",
          key: "1201",
          title: "Design checkout form",
          state: "Open"
        });
      expect(fetcher).toHaveBeenCalledWith(
        expect.stringContaining("https://app.asana.com/api/1.0/tasks/1201?"),
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: "Bearer asana-token"
          })
        })
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("routes ClickUp issue-tracker queries through the live adapter", async () => {
    const fetcher = vi.fn(async (input: string) => {
      const url = String(input);
      if (url.startsWith("https://api.clickup.com/api/v2/task/task-1?")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({
            id: "task-1",
            name: "Design checkout form",
            markdown_description: "Acceptance Criteria",
            status: { status: "in progress" },
            url: "https://app.clickup.com/t/task-1"
          })
        };
      }

      if (url.startsWith("https://api.clickup.com/api/v2/task/task-1/comment")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          json: async () => ({ comments: [] })
        };
      }

      throw new Error(`Unexpected ClickUp URL ${url}`);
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
          activeProvider: "clickup",
          activeIssueTracker: "clickup",
          activeSourceControl: "none",
          credentials: {
            platformProfiles: {
              clickup: { token: "clickup-token", project: "list-1" }
            }
          }
        })
      );

      await expect(mediator.send(new FetchTrackedItemQuery("task-1", "clickup"))).resolves
        .toMatchObject({
          provider: "clickup",
          id: "task-1",
          title: "Design checkout form",
          state: "in progress"
        });
      expect(fetcher).toHaveBeenCalledWith(
        expect.stringContaining("https://api.clickup.com/api/v2/task/task-1?"),
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: "clickup-token"
          })
        })
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
