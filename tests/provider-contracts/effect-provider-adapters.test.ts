import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import { AzureDevOpsTrackerAdapter } from "@modules/task-management/Infrastructure/AzureDevOpsTrackerAdapter";
import { AsanaTrackerAdapter } from "@modules/task-management/Infrastructure/AsanaTrackerAdapter";
import { BitbucketSourceControlAdapter } from "@modules/task-management/Infrastructure/BitbucketSourceControlAdapter";
import {
  JiraCloudTrackerAdapter,
  JiraDataCenterTrackerAdapter
} from "@modules/task-management/Infrastructure/JiraTrackerAdapters";
import { GitLabSourceControlAdapter } from "@modules/task-management/Infrastructure/GitLabSourceControlAdapter";
import {
  BitbucketIssueTrackerAdapter,
  GitHubIssueTrackerAdapter,
  GitLabIssueTrackerAdapter
} from "@modules/task-management/Infrastructure/SourceHostedIssueTrackerAdapters";
import {
  ClickUpTrackerAdapter,
  MondayTrackerAdapter,
  TrelloTrackerAdapter
} from "@modules/task-management/Infrastructure/TaskToolsTrackerAdapters";
import { YouTrackTrackerAdapter } from "@modules/task-management/Infrastructure/YouTrackTrackerAdapter";
import { ZenhubTrackerAdapter } from "@modules/task-management/Infrastructure/ZenhubTrackerAdapter";

describe("Effect-backed provider adapter contracts", () => {
  it("rejects malformed Azure DevOps work items before domain mapping", async () => {
    const fetcher = fixtureFetcher({
      "https://dev.azure.com/org/project/_apis/wit/workitems/42?$expand=Relations&api-version=7.1": {
        id: "not-a-number",
        fields: { "System.Title": "Checkout" },
        relations: []
      },
      "https://dev.azure.com/org/project/_apis/wit/workItems/42/comments?api-version=7.1-preview.4": {
        comments: []
      }
    });

    await expect(
      new AzureDevOpsTrackerAdapter(fetcher).fetchTrackedItem({
        itemId: "42",
        connection: {
          provider: "azure-devops",
          organization: "org",
          project: "project",
          pat: "pat"
        }
      })
    ).rejects.toMatchObject({
      kind: "decode",
      name: "ProviderHttpError",
      provider: "Azure DevOps"
    });
  });

  it("rejects malformed Jira Cloud issues before domain mapping", async () => {
    const fetcher = fixtureFetcher({
      "https://figops.atlassian.net/rest/api/3/issue/UX-12?fields=*all": {
        id: 10000,
        key: "UX-12",
        fields: { summary: "Checkout" }
      },
      "https://figops.atlassian.net/rest/api/3/issue/UX-12/comment": { comments: [] }
    });

    await expect(
      new JiraCloudTrackerAdapter(fetcher).fetchTrackedItem({
        itemId: "UX-12",
        connection: {
          provider: "jira-cloud",
          siteUrl: "https://figops.atlassian.net",
          email: "designer@example.com",
          apiToken: "token"
        }
      })
    ).rejects.toMatchObject({
      kind: "decode",
      name: "ProviderHttpError",
      provider: "Jira Cloud"
    });
  });

  it("rejects malformed Jira Data Center issues before domain mapping", async () => {
    const fetcher = fixtureFetcher({
      "https://jira.example.test/rest/api/2/issue/WEB-9?fields=*all": {
        id: 20000,
        key: "WEB-9",
        fields: { summary: "Checkout" }
      },
      "https://jira.example.test/rest/api/2/issue/WEB-9/comment": { comments: [] }
    });

    await expect(
      new JiraDataCenterTrackerAdapter(fetcher).fetchTrackedItem({
        itemId: "WEB-9",
        connection: {
          provider: "jira-data-center",
          baseUrl: "https://jira.example.test",
          token: "token"
        }
      })
    ).rejects.toMatchObject({
      kind: "decode",
      name: "ProviderHttpError",
      provider: "Jira Data Center"
    });
  });

  it("rejects malformed GitLab source-control DTOs before domain mapping", async () => {
    const fetcher = fixtureFetcher({
      "https://gitlab.com/api/v4/projects/figops%2Fapp/merge_requests?state=all&per_page=20": [
        { iid: "not-a-number", title: "Implement checkout", state: "opened" }
      ],
      "https://gitlab.com/api/v4/projects/figops%2Fapp/repository/commits?per_page=20": [],
      "https://gitlab.com/api/v4/projects/figops%2Fapp/repository/branches?per_page=20": []
    });

    await expect(
      new GitLabSourceControlAdapter(fetcher).getDevelopmentFeed({
        itemId: "7",
        connection: {
          provider: "gitlab",
          profile: { repository: "figops/app", token: "glpat_contract" }
        }
      })
    ).rejects.toMatchObject({
      kind: "decode",
      name: "ProviderHttpError",
      provider: "GitLab"
    });
  });

  it("rejects malformed Bitbucket source-control DTOs before domain mapping", async () => {
    const fetcher = fixtureFetcher({
      "https://api.bitbucket.org/2.0/repositories/figops/app/pullrequests?state=OPEN&state=MERGED&state=DECLINED&pagelen=20": {
        values: [{ id: { bad: "shape" }, title: "Implement checkout", state: "OPEN" }]
      },
      "https://api.bitbucket.org/2.0/repositories/figops/app/commits?pagelen=20": {
        values: []
      },
      "https://api.bitbucket.org/2.0/repositories/figops/app/refs/branches?pagelen=20": {
        values: []
      }
    });

    await expect(
      new BitbucketSourceControlAdapter(fetcher).getDevelopmentFeed({
        itemId: "55",
        connection: {
          provider: "bitbucket-cloud",
          profile: { repository: "figops/app", token: "bb_contract" }
        }
      })
    ).rejects.toMatchObject({
      kind: "decode",
      name: "ProviderHttpError",
      provider: "Bitbucket"
    });
  });

  it("rejects malformed GitHub issue DTOs before domain mapping", async () => {
    const fetcher = fixtureFetcher({
      "https://api.github.com/repos/figops/app/issues/42": {
        id: 9001,
        number: 42,
        title: 123,
        state: "open"
      },
      "https://api.github.com/repos/figops/app/issues/42/comments": []
    });

    await expect(
      new GitHubIssueTrackerAdapter(fetcher).fetchTrackedItem({
        itemId: "42",
        connection: {
          provider: "github",
          profile: { repository: "figops/app", token: "ghp_contract" }
        }
      })
    ).rejects.toMatchObject({
      kind: "decode",
      name: "ProviderHttpError",
      provider: "GitHub"
    });
  });

  it("rejects malformed GitLab issue DTOs before domain mapping", async () => {
    const fetcher = fixtureFetcher({
      "https://gitlab.com/api/v4/projects/figops%2Fapp/issues/7": {
        id: 700,
        iid: 7,
        title: 123,
        state: "opened"
      },
      "https://gitlab.com/api/v4/projects/figops%2Fapp/issues/7/notes": []
    });

    await expect(
      new GitLabIssueTrackerAdapter(fetcher).fetchTrackedItem({
        itemId: "7",
        connection: {
          provider: "gitlab",
          profile: { repository: "figops/app", token: "glpat_contract" }
        }
      })
    ).rejects.toMatchObject({
      kind: "decode",
      name: "ProviderHttpError",
      provider: "GitLab"
    });
  });

  it("rejects malformed Bitbucket issue DTOs before domain mapping", async () => {
    const fetcher = fixtureFetcher({
      "https://api.bitbucket.org/2.0/repositories/figops/app/issues/55": {
        id: 55,
        title: "Design checkout",
        state: "open",
        content: { raw: 123 }
      },
      "https://api.bitbucket.org/2.0/repositories/figops/app/issues/55/comments": {
        values: []
      }
    });

    await expect(
      new BitbucketIssueTrackerAdapter(fetcher).fetchTrackedItem({
        itemId: "55",
        connection: {
          provider: "bitbucket-cloud",
          profile: { repository: "figops/app", token: "bb_contract" }
        }
      })
    ).rejects.toMatchObject({
      kind: "decode",
      name: "ProviderHttpError",
      provider: "Bitbucket"
    });
  });

  it("rejects malformed Asana task DTOs before domain mapping", async () => {
    const fetcher = fixtureFetcher({
      "https://app.asana.com/api/1.0/tasks/120?opt_fields=gid%2Cname%2Cnotes%2Chtml_notes%2Ccompleted%2Cpermalink_url%2Cmemberships.project.name%2Cmemberships.section.name%2Cassignee.name": {
        data: { gid: 120, name: "Design checkout" }
      },
      "https://app.asana.com/api/1.0/tasks/120/stories?limit=100&opt_fields=gid%2Ctype%2Ctext%2Chtml_text%2Ccreated_at%2Ccreated_by.name": {
        data: []
      }
    });

    await expect(
      new AsanaTrackerAdapter(fetcher).fetchTrackedItem({
        itemId: "120",
        connection: {
          provider: "asana",
          profile: { token: "asana_contract" }
        }
      })
    ).rejects.toMatchObject({
      kind: "decode",
      name: "ProviderHttpError",
      provider: "Asana"
    });
  });

  it("rejects malformed monday GraphQL DTOs before domain mapping", async () => {
    const fetcher = fixedFetcher({
      data: {
        items: [{ id: { bad: "shape" }, name: "Design checkout" }]
      }
    });

    await expect(
      new MondayTrackerAdapter(fetcher).fetchTrackedItem({
        itemId: "123",
        connection: {
          provider: "monday",
          profile: { token: "monday_contract" }
        }
      })
    ).rejects.toMatchObject({
      kind: "decode",
      name: "ProviderHttpError",
      provider: "monday"
    });
  });

  it("rejects malformed Trello card DTOs before domain mapping", async () => {
    const fetcher = fixtureFetcher({
      "https://api.trello.com/1/cards/card-1?fields=id%2CshortLink%2Cname%2Cdesc%2Cclosed%2Curl%2Clabels&key=trello-key&token=trello-token": {
        id: 42,
        name: "Design checkout",
        closed: false
      },
      "https://api.trello.com/1/cards/card-1/actions?filter=commentCard&limit=100&key=trello-key&token=trello-token": []
    });

    await expect(
      new TrelloTrackerAdapter(fetcher).fetchTrackedItem({
        itemId: "card-1",
        connection: {
          provider: "trello",
          profile: { username: "trello-key", token: "trello-token" }
        }
      })
    ).rejects.toMatchObject({
      kind: "decode",
      name: "ProviderHttpError",
      provider: "Trello"
    });
  });

  it("rejects malformed ClickUp task DTOs before domain mapping", async () => {
    const fetcher = fixtureFetcher({
      "https://api.clickup.com/api/v2/task/click-1?include_markdown_description=true": {
        id: 42,
        name: "Design checkout"
      },
      "https://api.clickup.com/api/v2/task/click-1/comment": { comments: [] }
    });

    await expect(
      new ClickUpTrackerAdapter(fetcher).fetchTrackedItem({
        itemId: "click-1",
        connection: {
          provider: "clickup",
          profile: { token: "click_contract" }
        }
      })
    ).rejects.toMatchObject({
      kind: "decode",
      name: "ProviderHttpError",
      provider: "ClickUp"
    });
  });

  it("rejects malformed Zenhub issue DTOs before domain mapping", async () => {
    const fetcher = fixedFetcher({
      data: {
        issueByInfo: {
          id: "issue-node-42",
          number: 42,
          title: 123,
          state: "OPEN"
        }
      }
    });

    await expect(
      new ZenhubTrackerAdapter(fetcher).fetchTrackedItem({
        itemId: "42",
        connection: {
          provider: "zenhub",
          profile: {
            repository: "123456",
            token: "zenhub_contract",
            workspace: "workspace-1"
          }
        }
      })
    ).rejects.toMatchObject({
      kind: "decode",
      name: "ProviderHttpError",
      provider: "Zenhub"
    });
  });

  it("rejects malformed YouTrack issue DTOs before domain mapping", async () => {
    const fetcher = fixtureFetcher({
      "https://figops.youtrack.cloud/api/issues/WEB-42?fields=id%2CidReadable%2Csummary%2Cdescription%2Cresolved%2Ccreated%2Cupdated%2Cproject(name)%2Ctags(name)%2CcustomFields(name%2Cvalue(name%2Cpresentation%2Ctext%2ClocalizedName%2CisResolved))": {
        id: 42,
        idReadable: "WEB-42",
        summary: "Design checkout"
      },
      "https://figops.youtrack.cloud/api/issues/WEB-42/comments?fields=id%2Ctext%2Ccreated%2Cauthor(fullName%2Clogin%2Cemail)&%24top=100&%24skip=0": []
    });

    await expect(
      new YouTrackTrackerAdapter(fetcher).fetchTrackedItem({
        itemId: "WEB-42",
        connection: {
          provider: "youtrack-cloud",
          profile: {
            baseUrl: "https://figops.youtrack.cloud",
            token: "perm:contract"
          }
        }
      })
    ).rejects.toMatchObject({
      kind: "decode",
      name: "ProviderHttpError",
      provider: "YouTrack"
    });
  });
});

const fixtureFetcher = (fixtures: Record<string, unknown>): FetchLike =>
  vi.fn(async (input: string) => {
    if (!(input in fixtures)) {
      throw new Error(`Missing provider contract fixture for ${input}`);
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
