import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import { AzureDevOpsTrackerAdapter } from "@modules/task-management/Infrastructure/AzureDevOpsTrackerAdapter";
import { AsanaTrackerAdapter } from "@modules/task-management/Infrastructure/AsanaTrackerAdapter";
import { BitbucketSourceControlAdapter } from "@modules/task-management/Infrastructure/BitbucketSourceControlAdapter";
import { GitHubSourceControlAdapter } from "@modules/task-management/Infrastructure/GitHubSourceControlAdapter";
import { GitLabSourceControlAdapter } from "@modules/task-management/Infrastructure/GitLabSourceControlAdapter";
import {
  JiraCloudTrackerAdapter,
  JiraDataCenterTrackerAdapter
} from "@modules/task-management/Infrastructure/JiraTrackerAdapters";
import { YouTrackTrackerAdapter } from "@modules/task-management/Infrastructure/YouTrackTrackerAdapter";
import {
  CodaTrackerAdapter,
  NotionTrackerAdapter
} from "@modules/task-management/Infrastructure/WorkspaceDocsTrackerAdapters";
import {
  ClickUpTrackerAdapter,
  MondayTrackerAdapter,
  TrelloTrackerAdapter
} from "@modules/task-management/Infrastructure/TaskToolsTrackerAdapters";
import { trustedProviderLinks } from "@modules/task-management/Infrastructure/ProviderContentTrust";
import type {
  SourceControlConnection
} from "@modules/task-management/Domain/TrackerConnection";

describe("provider content trust rollout", () => {
  it("requires provider-returned links to name trusted provider hosts explicitly", () => {
    expect(
      trustedProviderLinks(["https://evil.example.test/phish"], {
        allowedHosts: [],
        providerName: "Fixture Provider"
      })
    ).toEqual([]);
  });

  describe("Azure DevOps", () => {
    it("rejects unsafe Azure DevOps Server base URLs before dispatching provider requests", async () => {
      const fetcher = fixedFetcher({});

      await expect(
        new AzureDevOpsTrackerAdapter(fetcher).fetchTrackedItem({
          itemId: "42",
          connection: {
            provider: "azure-devops-server",
            serverUrl: "https://token:secret@ado.company.test/tfs",
            collection: "DefaultCollection",
            project: "Project",
            pat: "pat"
          }
        })
      ).rejects.toThrow("Azure DevOps Server base URL is not trusted");
      expect(fetcher).not.toHaveBeenCalled();
    });

    it("filters unsafe Azure DevOps links and caps oversized provider text", async () => {
      const fetcher = fixtureFetcher({
        "https://dev.azure.com/org/project/_apis/wit/workitems/42?$expand=Relations&api-version=7.1": {
          id: 42,
          fields: {
            "System.Title": "A".repeat(8_000),
            "System.State": "B".repeat(8_000),
            "System.Description": "C".repeat(30_000),
            "Microsoft.VSTS.Common.AcceptanceCriteria": "D".repeat(30_000),
            "System.IterationPath": "E".repeat(8_000)
          },
          relations: [
            {
              rel: "ArtifactLink",
              url: "vstfs:///Git/PullRequestId/project%2Frepo%2F442",
              attributes: { name: "F".repeat(8_000) }
            },
            {
              rel: "Hyperlink",
              url: "javascript:alert(1)"
            }
          ]
        },
        "https://dev.azure.com/org/project/_apis/wit/workItems/42/comments?api-version=7.1-preview.4": {
          comments: [
            {
              id: 7,
              text: "G".repeat(30_000),
              createdDate: "H".repeat(8_000),
              createdBy: { displayName: "I".repeat(8_000) }
            }
          ]
        }
      });

      const item = await new AzureDevOpsTrackerAdapter(fetcher).fetchTrackedItem({
        itemId: "42",
        connection: {
          provider: "azure-devops",
          organization: "org",
          project: "project",
          pat: "pat"
        }
      });

      expect(item.links).toEqual(["https://dev.azure.com/org/project/_workitems/edit/42"]);
      expect(item.pullRequests[0]?.url).toBeUndefined();
      expect(item.title.length).toBeLessThanOrEqual(512);
      expect(item.state.length).toBeLessThanOrEqual(512);
      expect(item.sprint?.length).toBeLessThanOrEqual(512);
      expect(item.description?.length).toBeLessThanOrEqual(20_000);
      expect(item.acceptanceCriteria?.content.length).toBeLessThanOrEqual(20_000);
      expect(item.comments[0]?.author?.length).toBeLessThanOrEqual(512);
      expect(item.comments[0]?.body.length).toBeLessThanOrEqual(20_000);
      expect(item.comments[0]?.createdAt?.length).toBeLessThanOrEqual(512);
      expect(item.title).toContain("[truncated]");
      expect(item.description).toContain("[truncated]");
    });
  });

  describe("Jira", () => {
    it("rejects unsafe Jira Cloud and Data Center base URLs before dispatching provider requests", async () => {
      const fetcher = fixedFetcher({});

      await expect(
        new JiraCloudTrackerAdapter(fetcher).fetchTrackedItem({
          itemId: "UX-12",
          connection: {
            provider: "jira-cloud",
            siteUrl: "http://figops.atlassian.net",
            email: "designer@example.com",
            apiToken: "token"
          }
        })
      ).rejects.toThrow("Jira Cloud base URL is not trusted");
      await expect(
        new JiraDataCenterTrackerAdapter(fetcher).fetchTrackedItem({
          itemId: "WEB-9",
          connection: {
            provider: "jira-data-center",
            baseUrl: "file:///C:/Users/Wilson/jira-token.txt",
            token: "token"
          }
        })
      ).rejects.toThrow("Jira Data Center base URL is not trusted");
      expect(fetcher).not.toHaveBeenCalled();
    });

    it("caps oversized Jira Cloud provider text before tracked-item mapping completes", async () => {
      const fetcher = fixtureFetcher({
        "https://figops.atlassian.net/rest/api/3/issue/UX-12?fields=*all": {
          id: "10000",
          key: "UX-12",
          fields: {
            summary: "A".repeat(8_000),
            status: { name: "B".repeat(8_000) },
            description: "C".repeat(30_000),
            sprint: "D".repeat(8_000),
            customfield_10010: "E".repeat(30_000)
          }
        },
        "https://figops.atlassian.net/rest/api/3/issue/UX-12/comment": {
          comments: [
            {
              id: "10001",
              author: { displayName: "F".repeat(8_000) },
              body: "G".repeat(30_000),
              created: "H".repeat(8_000)
            }
          ]
        }
      });

      const item = await new JiraCloudTrackerAdapter(fetcher).fetchTrackedItem({
        itemId: "UX-12",
        connection: {
          provider: "jira-cloud",
          siteUrl: "https://figops.atlassian.net",
          email: "designer@example.com",
          apiToken: "token",
          fieldMappings: { acceptanceCriteria: "customfield_10010" }
        }
      });

      expect(item.links).toEqual(["https://figops.atlassian.net/browse/UX-12"]);
      expect(item.title.length).toBeLessThanOrEqual(512);
      expect(item.state.length).toBeLessThanOrEqual(512);
      expect(item.sprint?.length).toBeLessThanOrEqual(512);
      expect(item.description?.length).toBeLessThanOrEqual(20_000);
      expect(item.acceptanceCriteria?.content.length).toBeLessThanOrEqual(20_000);
      expect(item.comments[0]?.author?.length).toBeLessThanOrEqual(512);
      expect(item.comments[0]?.body.length).toBeLessThanOrEqual(20_000);
      expect(item.comments[0]?.createdAt?.length).toBeLessThanOrEqual(512);
      expect(item.title).toContain("[truncated]");
      expect(item.description).toContain("[truncated]");
    });
  });

  describe("Asana", () => {
    it("rejects unsafe Asana base URLs before dispatching provider requests", async () => {
      const fetcher = fixedFetcher({});

      await expect(
        new AsanaTrackerAdapter(fetcher).fetchTrackedItem({
          itemId: "120",
          connection: {
            provider: "asana",
            profile: {
              baseUrl: "http://app.asana.com/api/1.0",
              token: "asana_contract"
            }
          }
        })
      ).rejects.toThrow("Asana base URL is not trusted");
      expect(fetcher).not.toHaveBeenCalled();
    });

    it("filters unsafe Asana links and caps oversized provider text", async () => {
      const fetcher = fixtureFetcher({
        "https://app.asana.com/api/1.0/tasks/120?opt_fields=gid%2Cname%2Cnotes%2Chtml_notes%2Ccompleted%2Cpermalink_url%2Cmemberships.project.name%2Cmemberships.section.name%2Cassignee.name": {
          data: {
            gid: "120",
            name: "A".repeat(8_000),
            notes: "B".repeat(30_000),
            html_notes: "C".repeat(30_000),
            completed: false,
            permalink_url: "https://evil.example.test/0/42/120",
            memberships: [{ section: { name: "D".repeat(8_000) } }]
          }
        },
        "https://app.asana.com/api/1.0/tasks/120/stories?limit=100&opt_fields=gid%2Ctype%2Ctext%2Chtml_text%2Ccreated_at%2Ccreated_by.name": {
          data: [
            {
              gid: "story-1",
              type: "comment",
              text: "E".repeat(30_000),
              created_at: "F".repeat(8_000),
              created_by: { name: "G".repeat(8_000) }
            }
          ]
        }
      });

      const item = await new AsanaTrackerAdapter(fetcher).fetchTrackedItem({
        itemId: "120",
        connection: {
          provider: "asana",
          profile: { token: "asana_contract" }
        }
      });

      expect(item.links).toEqual([]);
      expect(item.title.length).toBeLessThanOrEqual(512);
      expect(item.description?.length).toBeLessThanOrEqual(20_000);
      expect(item.acceptanceCriteria?.content.length).toBeLessThanOrEqual(20_000);
      expect(item.sprint?.length).toBeLessThanOrEqual(512);
      expect(item.comments[0]?.author?.length).toBeLessThanOrEqual(512);
      expect(item.comments[0]?.body.length).toBeLessThanOrEqual(20_000);
      expect(item.comments[0]?.createdAt?.length).toBeLessThanOrEqual(512);
      expect(item.title).toContain("[truncated]");
      expect(item.description).toContain("[truncated]");
    });
  });

  describe("task tools", () => {
    it("rejects unsafe monday, Trello, and ClickUp base URLs before dispatching provider requests", async () => {
      const fetcher = fixedFetcher({});

      await expect(
        new MondayTrackerAdapter(fetcher).fetchTrackedItem({
          itemId: "123",
          connection: {
            provider: "monday",
            profile: {
              baseUrl: "https://token:secret@api.monday.com/v2",
              token: "monday_contract"
            }
          }
        })
      ).rejects.toThrow("monday base URL is not trusted");
      await expect(
        new TrelloTrackerAdapter(fetcher).fetchTrackedItem({
          itemId: "card-1",
          connection: {
            provider: "trello",
            profile: {
              baseUrl: "http://api.trello.com/1",
              username: "trello-key",
              token: "trello-token"
            }
          }
        })
      ).rejects.toThrow("Trello base URL is not trusted");
      await expect(
        new ClickUpTrackerAdapter(fetcher).fetchTrackedItem({
          itemId: "task-1",
          connection: {
            provider: "clickup",
            profile: {
              baseUrl: "file:///C:/Users/Wilson/clickup-token.txt",
              token: "click_contract"
            }
          }
        })
      ).rejects.toThrow("ClickUp base URL is not trusted");
      expect(fetcher).not.toHaveBeenCalled();
    });

    it("filters unsafe task-tool links and caps oversized provider text", async () => {
      const mondayItem = await new MondayTrackerAdapter(mondayTrustFetcher()).fetchTrackedItem({
        itemId: "monday-1",
        connection: {
          provider: "monday",
          profile: { token: "monday_contract" }
        }
      });
      const trelloItem = await new TrelloTrackerAdapter(
        fixtureFetcher({
          "https://api.trello.com/1/cards/card-1?fields=id%2CshortLink%2Cname%2Cdesc%2Cclosed%2Curl%2Clabels&key=trello-key&token=trello-token": {
            id: "card-1",
            shortLink: "short-1",
            name: "D".repeat(8_000),
            desc: "E".repeat(30_000),
            closed: false,
            url: "javascript:alert(1)",
            labels: [{ name: "F".repeat(8_000) }]
          },
          "https://api.trello.com/1/cards/card-1/actions?filter=commentCard&limit=100&key=trello-key&token=trello-token": [
            {
              id: "action-1",
              type: "commentCard",
              date: "G".repeat(8_000),
              data: { text: "H".repeat(30_000) },
              memberCreator: { fullName: "I".repeat(8_000) }
            }
          ]
        })
      ).fetchTrackedItem({
        itemId: "card-1",
        connection: {
          provider: "trello",
          profile: { username: "trello-key", token: "trello-token" }
        }
      });
      const clickUpItem = await new ClickUpTrackerAdapter(
        fixtureFetcher({
          "https://api.clickup.com/api/v2/task/task-1?include_markdown_description=true": {
            id: "task-1",
            custom_id: "CU-1",
            name: "J".repeat(8_000),
            markdown_description: "K".repeat(30_000),
            url: "https://evil.example.test/t/task-1",
            status: { status: "L".repeat(8_000) },
            list: { id: "list-1", name: "M".repeat(8_000) }
          },
          "https://api.clickup.com/api/v2/task/task-1/comment": {
            comments: [
              {
                id: "comment-1",
                comment_text: "N".repeat(30_000),
                date: "O".repeat(8_000),
                user: { username: "P".repeat(8_000) }
              }
            ]
          }
        })
      ).fetchTrackedItem({
        itemId: "task-1",
        connection: {
          provider: "clickup",
          profile: { token: "click_contract" }
        }
      });

      expect(mondayItem.links).toEqual([]);
      expect(mondayItem.title.length).toBeLessThanOrEqual(512);
      expect(mondayItem.state.length).toBeLessThanOrEqual(512);
      expect(mondayItem.sprint?.length).toBeLessThanOrEqual(512);
      expect(mondayItem.description?.length).toBeLessThanOrEqual(20_000);
      expect(mondayItem.acceptanceCriteria?.content.length).toBeLessThanOrEqual(20_000);
      expect(mondayItem.comments[0]?.author?.length).toBeLessThanOrEqual(512);
      expect(mondayItem.comments[0]?.body.length).toBeLessThanOrEqual(20_000);
      expect(mondayItem.comments[0]?.createdAt?.length).toBeLessThanOrEqual(512);
      expect(mondayItem.title).toContain("[truncated]");
      expect(mondayItem.description).toContain("[truncated]");

      expect(trelloItem.links).toEqual([]);
      expect(trelloItem.title.length).toBeLessThanOrEqual(512);
      expect(trelloItem.description?.length).toBeLessThanOrEqual(20_000);
      expect(trelloItem.acceptanceCriteria?.content.length).toBeLessThanOrEqual(20_000);
      expect(trelloItem.sprint?.length).toBeLessThanOrEqual(512);
      expect(trelloItem.comments[0]?.author?.length).toBeLessThanOrEqual(512);
      expect(trelloItem.comments[0]?.body.length).toBeLessThanOrEqual(20_000);
      expect(trelloItem.comments[0]?.createdAt?.length).toBeLessThanOrEqual(512);
      expect(trelloItem.title).toContain("[truncated]");
      expect(trelloItem.description).toContain("[truncated]");

      expect(clickUpItem.links).toEqual([]);
      expect(clickUpItem.title.length).toBeLessThanOrEqual(512);
      expect(clickUpItem.state.length).toBeLessThanOrEqual(512);
      expect(clickUpItem.description?.length).toBeLessThanOrEqual(20_000);
      expect(clickUpItem.acceptanceCriteria?.content.length).toBeLessThanOrEqual(20_000);
      expect(clickUpItem.sprint?.length).toBeLessThanOrEqual(512);
      expect(clickUpItem.comments[0]?.author?.length).toBeLessThanOrEqual(512);
      expect(clickUpItem.comments[0]?.body.length).toBeLessThanOrEqual(20_000);
      expect(clickUpItem.comments[0]?.createdAt?.length).toBeLessThanOrEqual(512);
      expect(clickUpItem.title).toContain("[truncated]");
      expect(clickUpItem.description).toContain("[truncated]");
    });

    it("stops monday sprint coverage when a provider repeats a cursor", async () => {
      const fetcher = vi.fn<FetchLike>(async (_input, init) => {
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          readonly query?: string;
        };

        if (body.query?.includes("FigOpsMondaySprintCoverage")) {
          return ok({
            data: {
              boards: [
                {
                  items_page: {
                    cursor: "same-cursor",
                    items: [{ id: "monday-1", group: { title: "Sprint 12" } }]
                  }
                }
              ]
            }
          });
        }

        return ok({
          data: {
            next_items_page: {
              cursor: "same-cursor",
              items: [{ id: "monday-2", group: { title: "Sprint 12" } }]
            }
          }
        });
      });

      await expect(
        new MondayTrackerAdapter(fetcher).getSprintCoverage({
          sprintName: "Sprint 12",
          linkedItemIds: [],
          connection: {
            provider: "monday",
            profile: { project: "board-1", token: "monday_contract" }
          }
        })
      ).rejects.toThrow("monday sprint coverage returned repeated pagination cursor same-cursor.");
      expect(fetcher).toHaveBeenCalledTimes(2);
    });

    it("stops ClickUp sprint coverage before fetching beyond the provider pagination budget", async () => {
      const fetcher = vi.fn<FetchLike>(async () =>
        ok({
          tasks: [{ id: "task-1", archived: false }]
        })
      );

      await expect(
        new ClickUpTrackerAdapter(fetcher).getSprintCoverage({
          sprintName: "Sprint 12",
          linkedItemIds: [],
          connection: {
            provider: "clickup",
            profile: { project: "list-1", token: "click_contract" }
          }
        })
      ).rejects.toThrow(
        "ClickUp sprint coverage exceeded the 25 page provider pagination budget."
      );
      expect(fetcher).toHaveBeenCalledTimes(25);
    });
  });

  describe("YouTrack", () => {
    it("rejects unsafe YouTrack base URLs before dispatching provider requests", async () => {
      const fetcher = fixedFetcher({});

      await expect(
        new YouTrackTrackerAdapter(fetcher).fetchTrackedItem({
          itemId: "WEB-42",
          connection: {
            provider: "youtrack-server",
            profile: {
              baseUrl: "https://token:secret@youtrack.company.test",
              token: "yt_contract"
            }
          }
        })
      ).rejects.toThrow("YouTrack base URL is not trusted");
      expect(fetcher).not.toHaveBeenCalled();
    });

    it("filters YouTrack links through the trusted base URL and caps provider text", async () => {
      const fetcher = fixtureFetcher({
        "https://figops.youtrack.cloud/api/issues/WEB-42?fields=id%2CidReadable%2Csummary%2Cdescription%2Cresolved%2Ccreated%2Cupdated%2Cproject(name)%2Ctags(name)%2CcustomFields(name%2Cvalue(name%2Cpresentation%2Ctext%2ClocalizedName%2CisResolved))": {
          id: "2-42",
          idReadable: "WEB-42",
          summary: "A".repeat(8_000),
          description: "B".repeat(30_000),
          resolved: null,
          customFields: [
            { name: "State", value: { name: "C".repeat(8_000) } },
            { name: "Sprint", value: { name: "D".repeat(8_000) } },
            { name: "Acceptance Criteria", value: { text: "E".repeat(30_000) } }
          ]
        },
        "https://figops.youtrack.cloud/api/issues/WEB-42/comments?fields=id%2Ctext%2Ccreated%2Cauthor(fullName%2Clogin%2Cemail)&%24top=100&%24skip=0": [
          {
            id: "comment-1",
            text: "F".repeat(30_000),
            created: 1767330000000,
            author: { fullName: "G".repeat(8_000) }
          }
        ]
      });

      const item = await new YouTrackTrackerAdapter(fetcher).fetchTrackedItem({
        itemId: "WEB-42",
        connection: {
          provider: "youtrack-cloud",
          profile: {
            baseUrl: "https://figops.youtrack.cloud",
            token: "yt_contract"
          }
        }
      });

      expect(item.links).toEqual(["https://figops.youtrack.cloud/issue/WEB-42"]);
      expect(item.title.length).toBeLessThanOrEqual(512);
      expect(item.state.length).toBeLessThanOrEqual(512);
      expect(item.sprint?.length).toBeLessThanOrEqual(512);
      expect(item.description?.length).toBeLessThanOrEqual(20_000);
      expect(item.acceptanceCriteria?.content.length).toBeLessThanOrEqual(20_000);
      expect(item.comments[0]?.author?.length).toBeLessThanOrEqual(512);
      expect(item.comments[0]?.body.length).toBeLessThanOrEqual(20_000);
      expect(item.title).toContain("[truncated]");
      expect(item.description).toContain("[truncated]");
    });
  });

  describe("workspace docs", () => {
    it("rejects unsafe Notion and Coda base URLs before dispatching provider requests", async () => {
      const fetcher = fixedFetcher({});

      await expect(
        new NotionTrackerAdapter(fetcher).fetchTrackedItem({
          itemId: "page-1",
          connection: {
            provider: "notion",
            profile: {
              baseUrl: "file:///C:/Users/Wilson/notion-token.txt",
              repository: "data-source-1",
              token: "notion_contract"
            }
          }
        })
      ).rejects.toThrow("Notion base URL is not trusted");
      await expect(
        new CodaTrackerAdapter(fetcher).fetchTrackedItem({
          itemId: "row-1",
          connection: {
            provider: "coda",
            profile: {
              baseUrl: "http://coda.io/apis/v1",
              project: "doc-1",
              repository: "table-1",
              token: "coda_contract"
            }
          }
        })
      ).rejects.toThrow("Coda base URL is not trusted");
      expect(fetcher).not.toHaveBeenCalled();
    });

    it("filters unsafe workspace-doc links and caps provider text", async () => {
      const notionItem = await new NotionTrackerAdapter(
        fixtureFetcher({
          "https://api.notion.com/v1/pages/page-1": {
            id: "page-1",
            url: "javascript:alert(1)",
            properties: {
              Name: { title: [{ plain_text: "A".repeat(8_000) }] },
              Status: { select: { name: "B".repeat(8_000) } },
              Sprint: { rich_text: [{ plain_text: "C".repeat(8_000) }] },
              "Acceptance Criteria": { rich_text: [{ plain_text: "D".repeat(30_000) }] }
            }
          },
          "https://api.notion.com/v1/comments?block_id=page-1&page_size=100": {
            results: [
              {
                id: "comment-1",
                created_time: "E".repeat(8_000),
                created_by: { name: "F".repeat(8_000) },
                rich_text: [{ plain_text: "G".repeat(30_000) }]
              }
            ],
            has_more: false,
            next_cursor: null
          }
        })
      ).fetchTrackedItem({
        itemId: "page-1",
        connection: {
          provider: "notion",
          profile: { repository: "data-source-1", token: "notion_contract" }
        }
      });

      const codaItem = await new CodaTrackerAdapter(
        fixtureFetcher({
          "https://coda.io/apis/v1/docs/doc-1/tables/table-1/rows/row-1?useColumnNames=true": {
            id: "row-1",
            browserLink: "https://evil.example.test/d/doc-1/table-1/row-1",
            values: {
              Name: "H".repeat(8_000),
              Status: "I".repeat(8_000),
              Sprint: "J".repeat(8_000),
              "Acceptance Criteria": "K".repeat(30_000)
            }
          }
        })
      ).fetchTrackedItem({
        itemId: "row-1",
        connection: {
          provider: "coda",
          profile: { project: "doc-1", repository: "table-1", token: "coda_contract" }
        }
      });

      expect(notionItem.links).toEqual([]);
      expect(notionItem.title.length).toBeLessThanOrEqual(512);
      expect(notionItem.state.length).toBeLessThanOrEqual(512);
      expect(notionItem.sprint?.length).toBeLessThanOrEqual(512);
      expect(notionItem.acceptanceCriteria?.content.length).toBeLessThanOrEqual(20_000);
      expect(notionItem.comments[0]?.author?.length).toBeLessThanOrEqual(512);
      expect(notionItem.comments[0]?.body.length).toBeLessThanOrEqual(20_000);
      expect(notionItem.comments[0]?.createdAt?.length).toBeLessThanOrEqual(512);
      expect(notionItem.title).toContain("[truncated]");
      expect(notionItem.acceptanceCriteria?.content).toContain("[truncated]");

      expect(codaItem.links).toEqual([]);
      expect(codaItem.title.length).toBeLessThanOrEqual(512);
      expect(codaItem.state.length).toBeLessThanOrEqual(512);
      expect(codaItem.sprint?.length).toBeLessThanOrEqual(512);
      expect(codaItem.acceptanceCriteria?.content.length).toBeLessThanOrEqual(20_000);
      expect(codaItem.title).toContain("[truncated]");
      expect(codaItem.acceptanceCriteria?.content).toContain("[truncated]");
    });
  });

  describe("GitHub source control", () => {
    it("rejects unsafe GitHub base URLs before dispatching provider requests", async () => {
      const fetcher = fixedFetcher({});

      await expect(
        new GitHubSourceControlAdapter(fetcher).getDevelopmentFeed({
          itemId: "GH-1",
          connection: {
            provider: "github-enterprise-server",
            profile: {
              baseUrl: "https://token:secret@github.company.test/api/v3",
              repository: "figops/app",
              token: "ghe_token"
            }
          }
        })
      ).rejects.toThrow("GitHub base URL is not trusted");
      expect(fetcher).not.toHaveBeenCalled();
    });

    it("filters unsafe GitHub links and caps oversized source-control text", async () => {
      const fetcher = fixtureFetcher({
        "https://api.github.com/repos/figops/app/pulls?state=all&per_page=20": [
          {
            number: 17,
            title: "A".repeat(8_000),
            state: "open",
            html_url: "https://evil.example.test/figops/app/pull/17",
            commits: 3
          }
        ],
        "https://api.github.com/repos/figops/app/commits?per_page=20": [
          {
            sha: "abc123456789",
            html_url: "data:text/html,<script>alert(1)</script>",
            commit: {
              message: "B".repeat(30_000),
              author: { name: "C".repeat(8_000), date: "D".repeat(8_000) }
            }
          }
        ],
        "https://api.github.com/repos/figops/app/branches?per_page=20": [
          { name: "E".repeat(8_000), commit: { sha: "def456" } }
        ]
      });

      const feed = await new GitHubSourceControlAdapter(fetcher).getDevelopmentFeed({
        itemId: "GH-1",
        connection: sourceConnection("github")
      });

      expect(feed.pullRequests[0]?.url).toBeUndefined();
      expect(feed.commits[0]?.url).toBeUndefined();
      expect(feed.pullRequests[0]?.title.length).toBeLessThanOrEqual(512);
      expect(feed.commits[0]?.message.length).toBeLessThanOrEqual(20_000);
      expect(feed.commits[0]?.author?.length).toBeLessThanOrEqual(512);
      expect(feed.commits[0]?.authoredAt?.length).toBeLessThanOrEqual(512);
      expect(feed.branches[0]?.name.length).toBeLessThanOrEqual(512);
      expect(feed.branches[0]?.url).toContain("https://github.com/figops/app/tree/");
      expect(feed.pullRequests[0]?.title).toContain("[truncated]");
      expect(feed.commits[0]?.message).toContain("[truncated]");
    });
  });

  describe("GitLab source control", () => {
    it("rejects unsafe GitLab base URLs before dispatching provider requests", async () => {
      const fetcher = fixedFetcher({});

      await expect(
        new GitLabSourceControlAdapter(fetcher).getDevelopmentFeed({
          itemId: "GL-1",
          connection: {
            provider: "gitlab-self-managed",
            profile: {
              baseUrl: "file:///C:/Users/Wilson/gitlab-token.txt",
              repository: "figops/app",
              token: "glpat_self_managed"
            }
          }
        })
      ).rejects.toThrow("GitLab base URL is not trusted");
      expect(fetcher).not.toHaveBeenCalled();
    });

    it("filters unsafe GitLab links and caps oversized source-control text", async () => {
      const fetcher = fixtureFetcher({
        "https://gitlab.com/api/v4/projects/figops%2Fapp/merge_requests?state=all&per_page=20": [
          {
            iid: 7,
            title: "A".repeat(8_000),
            state: "opened",
            web_url: "https://evil.example.test/figops/app/-/merge_requests/7"
          }
        ],
        "https://gitlab.com/api/v4/projects/figops%2Fapp/repository/commits?per_page=20": [
          {
            id: "abc123456789",
            message: "B".repeat(30_000),
            author_name: "C".repeat(8_000),
            authored_date: "D".repeat(8_000),
            web_url: "javascript:alert(1)"
          }
        ],
        "https://gitlab.com/api/v4/projects/figops%2Fapp/repository/branches?per_page=20": [
          {
            name: "E".repeat(8_000),
            web_url: "https://evil.example.test/figops/app/-/tree/main",
            commit: { id: "def456" }
          }
        ]
      });

      const feed = await new GitLabSourceControlAdapter(fetcher).getDevelopmentFeed({
        itemId: "GL-1",
        connection: sourceConnection("gitlab")
      });

      expect(feed.pullRequests[0]?.url).toBeUndefined();
      expect(feed.commits[0]?.url).toBeUndefined();
      expect(feed.pullRequests[0]?.title.length).toBeLessThanOrEqual(512);
      expect(feed.commits[0]?.message.length).toBeLessThanOrEqual(20_000);
      expect(feed.commits[0]?.author?.length).toBeLessThanOrEqual(512);
      expect(feed.commits[0]?.authoredAt?.length).toBeLessThanOrEqual(512);
      expect(feed.branches[0]?.name.length).toBeLessThanOrEqual(512);
      expect(feed.branches[0]?.url).toContain("https://gitlab.com/figops/app/-/tree/");
      expect(feed.pullRequests[0]?.title).toContain("[truncated]");
      expect(feed.commits[0]?.message).toContain("[truncated]");
    });
  });

  describe("Bitbucket source control", () => {
    it("rejects unsafe Bitbucket Data Center base URLs before dispatching provider requests", async () => {
      const fetcher = fixedFetcher({});

      await expect(
        new BitbucketSourceControlAdapter(fetcher).getDevelopmentFeed({
          itemId: "BB-1",
          connection: {
            provider: "bitbucket-data-center",
            profile: {
              baseUrl: "http://bitbucket.company.test",
              repository: "PROJ/app",
              token: "bb_contract"
            }
          }
        })
      ).rejects.toThrow("Bitbucket Data Center base URL is not trusted");
      expect(fetcher).not.toHaveBeenCalled();
    });

    it("filters unsafe Bitbucket Cloud links and caps oversized source-control text", async () => {
      const fetcher = fixtureFetcher({
        "https://api.bitbucket.org/2.0/repositories/figops/app/pullrequests?state=OPEN&state=MERGED&state=DECLINED&pagelen=20": {
          values: [
            {
              id: 42,
              title: "A".repeat(8_000),
              state: "OPEN",
              links: { html: { href: "https://evil.example.test/figops/app/pull-requests/42" } }
            }
          ]
        },
        "https://api.bitbucket.org/2.0/repositories/figops/app/commits?pagelen=20": {
          values: [
            {
              hash: "abc123456789",
              message: "B".repeat(30_000),
              date: "C".repeat(8_000),
              author: { user: { display_name: "D".repeat(8_000) } },
              links: { html: { href: "javascript:alert(1)" } }
            }
          ]
        },
        "https://api.bitbucket.org/2.0/repositories/figops/app/refs/branches?pagelen=20": {
          values: [
            {
              name: "E".repeat(8_000),
              links: { html: { href: "data:text/html,<script>alert(1)</script>" } },
              target: { hash: "def456" }
            }
          ]
        }
      });

      const feed = await new BitbucketSourceControlAdapter(fetcher).getDevelopmentFeed({
        itemId: "BB-1",
        connection: sourceConnection("bitbucket-cloud")
      });

      expect(feed.pullRequests[0]?.url).toBeUndefined();
      expect(feed.commits[0]?.url).toBeUndefined();
      expect(feed.branches[0]?.url).toBeUndefined();
      expect(feed.pullRequests[0]?.title.length).toBeLessThanOrEqual(512);
      expect(feed.commits[0]?.message.length).toBeLessThanOrEqual(20_000);
      expect(feed.commits[0]?.author?.length).toBeLessThanOrEqual(512);
      expect(feed.commits[0]?.authoredAt?.length).toBeLessThanOrEqual(512);
      expect(feed.branches[0]?.name.length).toBeLessThanOrEqual(512);
      expect(feed.pullRequests[0]?.title).toContain("[truncated]");
      expect(feed.commits[0]?.message).toContain("[truncated]");
    });
  });
});

const fixtureFetcher = (fixtures: Record<string, unknown>): FetchLike =>
  vi.fn(async (input: string) => {
    if (!(input in fixtures)) {
      throw new Error(`Missing trust rollout fixture for ${input}`);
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

const mondayTrustFetcher = (): FetchLike =>
  vi.fn(async (_input, init) => {
    const body = JSON.parse(String(init?.body ?? "{}")) as {
      readonly query?: string;
    };
    if (!body.query?.includes("FigOpsMondayItem")) {
      throw new Error(`Missing monday trust rollout fixture for ${body.query ?? ""}`);
    }

    return ok({
      data: {
        items: [
          {
            id: "monday-1",
            name: "A".repeat(8_000),
            state: "B".repeat(8_000),
            url: "data:text/html,<script>alert(1)</script>",
            group: { title: "C".repeat(8_000) },
            column_values: [
              {
                id: "acceptance",
                text: "D".repeat(30_000),
                type: "long_text"
              }
            ],
            updates: [
              {
                id: "update-1",
                text_body: "E".repeat(30_000),
                created_at: "F".repeat(8_000),
                creator: { name: "G".repeat(8_000) }
              }
            ]
          }
        ]
      }
    });
  });

const sourceConnection = (
  provider: "bitbucket-cloud" | "github" | "gitlab"
): SourceControlConnection => ({
  provider,
  profile: { repository: "figops/app", token: "contract_token" }
});
