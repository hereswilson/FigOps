import { afterAll, describe, expect, it, vi } from "vitest";
import { Schema } from "effect";
import type { FetchLike } from "@core/http/FetchLike";
import { EffectJsonHttpClient } from "@core/http/EffectProviderHttp";
import type { IStorageProvider } from "@core/storage/IStorageProvider";
import { apiRoutes, type ApiEnvelope } from "@figops/contracts";
import { InMemoryBackendStateRepository } from "@figops/api/Infrastructure/InMemoryBackendStateRepository";
import { InMemoryProjectRepository } from "@figops/api/Infrastructure/InMemoryProjectRepository";
import { createApiHandler } from "@figops/api/Presentation/ApiRouter";
import type {
  DevelopmentFeed,
  TrackedItem,
  TrackerComment
} from "@modules/task-management/Domain/TrackedItem";
import { StorageBackedLastKnownTaskDataCache } from "@modules/task-management/Infrastructure/StorageBackedLastKnownTaskDataCache";
import {
  mapBitbucketComment,
  mapGitHubComment,
  mapGitLabNote
} from "@modules/task-management/Infrastructure/SourceHostedIssueProviderMapping";
import {
  mapClickUpTask,
  mapMondayItem,
  mapTrelloCard
} from "@modules/task-management/Infrastructure/TaskToolsProviderMapping";
import { coverage as taskToolsCoverage } from "@modules/task-management/Infrastructure/TaskToolsProviderUtilities";
import {
  mapAirtableRecord,
  mapPlannerTask,
  mapProjectTask,
  mapSmartsheetRow
} from "@modules/task-management/Infrastructure/GridProviderMapping";
import {
  mapAhaFeature,
  mapJiraAlignStory,
  mapProductboardEntity,
  mapRallyStory,
  mapServiceNowStory,
  mapTargetprocessStory
} from "@modules/task-management/Infrastructure/ProductPlanningProviderMapping";
import {
  expectTailLatencyWithinBudget,
  measureTailLatency
} from "./latencyBudget";
import {
  recordPerformanceEntry,
  writePerformanceReport
} from "./performanceReport";

const PayloadCapSchema = Schema.Struct({
  ok: Schema.Boolean
});

describe("infrastructure provider/backend performance coverage", () => {
  afterAll(() => {
    writePerformanceReport(recordedInfrastructureEntries, {
      directory: "reports/performance",
      basename: "infrastructure-provider-latest"
    });
  });

  it("keeps expanded provider DTO normalization within p95 and p99 budgets", async () => {
    const fixtureIndexes = Array.from({ length: 80 }, (_value, index) => index);
    let mappedItemCount = 0;
    let commentCount = 0;
    let cappedDescriptions = 0;

    const metrics = await measureTailLatency(
      () => {
        const items: TrackedItem[] = [];
        const comments: TrackerComment[] = [];

        for (const index of fixtureIndexes) {
          items.push(
            mapMondayItem(mondayItem(index), `M-${index}`, mondayConnection),
            mapTrelloCard(trelloCard(index), `T-${index}`, trelloActions(index)),
            mapClickUpTask(clickUpTask(index), `C-${index}`, clickUpComments(index)),
            mapPlannerTask(plannerTask(index), plannerTaskDetails(index)),
            mapProjectTask(projectTask(index)),
            mapAirtableRecord(airtableConnection, airtableRecord(index), airtableComments(index)),
            mapSmartsheetRow(smartsheetConnection, smartsheetRow(index), smartsheetDiscussions(index)),
            mapProductboardEntity(productboardConnection, productboardEntity(index)),
            mapAhaFeature(ahaFeature(index), `AHA-${index}`),
            mapServiceNowStory(serviceNowStory(index), `SN-${index}`),
            mapJiraAlignStory(jiraAlignStory(index)),
            mapRallyStory(rallyStory(index), `RALLY-${index}`),
            mapTargetprocessStory(targetprocessConnection, targetprocessStory(index))
          );
          comments.push(
            mapGitHubComment(githubComment(index)),
            mapGitLabNote(gitlabNote(index)),
            mapBitbucketComment(bitbucketComment(index))
          );
        }

        mappedItemCount = items.length;
        commentCount = comments.length;
        cappedDescriptions = items.filter(
          (item) => item.acceptanceCriteria?.content.includes("[truncated]")
        ).length;
      },
      { samples: 20, warmup: 4 }
    );

    expect(mappedItemCount).toBe(fixtureIndexes.length * 13);
    expect(commentCount).toBe(fixtureIndexes.length * 3);
    expect(cappedDescriptions).toBeGreaterThan(0);
    record("Expanded provider DTO normalization", "Infrastructure", metrics, { p50Ms: 128, p95Ms: 170, p99Ms: 340 }, "Covers task-tools, grid, product-planning, and source-hosted issue DTO mapping.");
    expectTailLatencyWithinBudget(metrics, { p50Ms: 128, p95Ms: 170, p99Ms: 340 });
  });

  it("keeps provider coverage membership counting linear for large linked sets", async () => {
    const itemIds = Array.from({ length: 9_000 }, (_value, index) => `ITEM-${index}`);
    const linkedItemIds = [...itemIds].reverse();
    let linkedItems = 0;

    const metrics = await measureTailLatency(
      () => {
        const result = taskToolsCoverage("monday", "Sprint 12", itemIds, linkedItemIds);
        linkedItems = result.linkedItems;
      },
      { samples: 20, warmup: 3 }
    );

    expect(linkedItems).toBe(itemIds.length);
    record("Provider coverage membership counting", "Infrastructure", metrics, { p50Ms: 19, p95Ms: 25, p99Ms: 50 }, "Protects sprint coverage calculations from O(n*m) linked-id membership checks.");
    expectTailLatencyWithinBudget(metrics, { p50Ms: 19, p95Ms: 25, p99Ms: 50 });
  });

  it("keeps last-known provider cache JSON round-trips within p95 and p99 budgets", async () => {
    let now = 1_000;
    const storage = new JsonRoundTripStorageProvider();
    const cache = new StorageBackedLastKnownTaskDataCache(storage, () => now);
    const feed = largeDevelopmentFeed(260);
    const developmentFeedRequest = {
      itemId: "US-42",
      connection: {
        provider: "github" as const,
        profile: {
          repository: "figops/app",
          token: "ghp_secret"
        }
      }
    };
    const sprintRequest = {
      sprintName: "Sprint 12",
      connection: {
        provider: "airtable" as const,
        profile: {
          workspace: "appBase",
          project: "tblTasks",
          token: "airtable-secret"
        }
      },
      linkedItemIds: Array.from({ length: 260 }, (_value, index) => `AIR-${259 - index}`)
    };
    let commitCount = 0;
    let linkedItems = 0;

    const metrics = await measureTailLatency(
      async () => {
        await cache.setDevelopmentFeed(developmentFeedRequest, feed, { ttlMs: 60_000 });
        const cachedFeed = await cache.getDevelopmentFeed(developmentFeedRequest);
        await cache.setSprintCoverage(
          sprintRequest,
          {
            provider: "airtable",
            sprintName: "Sprint 12",
            totalItems: 260,
            linkedItems: 130,
            unlinkedItems: 130,
            coveragePercent: 50
          },
          { ttlMs: 30_000 }
        );
        const cachedCoverage = await cache.getSprintCoverage(sprintRequest);
        commitCount = cachedFeed?.value.commits.length ?? 0;
        linkedItems = cachedCoverage?.value.linkedItems ?? 0;
        now += 1;
      },
      { samples: 25, warmup: 5 }
    );

    expect(commitCount).toBe(260);
    expect(linkedItems).toBe(130);
    expect(storage.serializedBytes()).toBeGreaterThan(20_000);
    record("Last-known provider cache JSON round-trips", "Infrastructure", metrics, { p50Ms: 57, p95Ms: 75, p99Ms: 150 }, "Simulates clientStorage-style serialization for source-control feeds and sprint coverage keys.");
    expectTailLatencyWithinBudget(metrics, { p50Ms: 57, p95Ms: 75, p99Ms: 150 });
  });

  it("keeps provider transport payload-cap rejection within p95 and p99 budgets", async () => {
    const oversizedJson = JSON.stringify({ ok: true, payload: "A".repeat(32_000) });
    const fetcher = vi.fn<FetchLike>(async () => ({
      ok: true,
      status: 200,
      statusText: "OK",
      headers: headerMap({ "content-type": "application/json" }),
      text: async () => oversizedJson,
      json: async () => {
        throw new Error("Oversized provider payload should be rejected before json().");
      }
    }));
    const client = new EffectJsonHttpClient(fetcher, "GitHub");
    let rejectedPayloads = 0;
    let lastRejectedPayloadError: unknown;

    const metrics = await measureTailLatency(
      async () => {
        try {
          await client.getJsonDecoded(
            "https://api.github.com/repos/figops/app/issues/42",
            PayloadCapSchema,
            { maxResponseBytes: 512, timeoutMs: 1_000 }
          );
          throw new Error("Expected provider payload cap to reject oversized JSON.");
        } catch (error) {
          lastRejectedPayloadError = error;
          rejectedPayloads += 1;
        }
      },
      { samples: 25, warmup: 5 }
    );

    expect(rejectedPayloads).toBe(30);
    expect(lastRejectedPayloadError).toMatchObject({ kind: "payload", provider: "GitHub" });
    expect(fetcher).toHaveBeenCalledTimes(30);
    record("Provider transport payload-cap rejection", "Infrastructure", metrics, { p50Ms: 45, p95Ms: 60, p99Ms: 120 }, "Measures content-type and maxResponseBytes enforcement before provider JSON parsing.");
    expectTailLatencyWithinBudget(metrics, { p50Ms: 45, p95Ms: 60, p99Ms: 120 });
  });

  it("keeps backend Worker payload-cap route rejection within p95 and p99 budgets", async () => {
    const handleRequest = createApiHandler({
      requiredBearerToken: "plugin-api-token",
      projectRepository: new InMemoryProjectRepository(),
      backendStateRepository: new InMemoryBackendStateRepository(),
      createCorrelationId: () => "corr_perf_payload_cap",
      maxRequestBodyBytes: 96,
      now: () => new Date("2026-06-05T12:00:00.000Z"),
      nowMs: () => 1_000
    });
    const body = JSON.stringify({
      sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
      operation: "sync",
      targetProvider: "azure-devops",
      payloadSummary: "A".repeat(512)
    });
    let rejected = 0;

    const metrics = await measureTailLatency(
      async () => {
        const response = await handleRequest(
          new Request(`https://api.figops.test${apiRoutes.handoffSync}`, {
            body,
            headers: {
              authorization: "Bearer plugin-api-token",
              "content-length": String(new TextEncoder().encode(body).byteLength),
              "content-type": "application/json"
            },
            method: "POST"
          })
        );
        const envelope = (await response.json()) as ApiEnvelope<unknown>;
        expect(response.status).toBe(413);
        expect(envelope).toMatchObject({
          ok: false,
          error: { code: "payload-too-large" }
        });
        rejected += 1;
      },
      { samples: 30, warmup: 5 }
    );

    expect(rejected).toBe(35);
    record("Backend Worker payload-cap route rejection", "backend", metrics, { p50Ms: 19, p95Ms: 25, p99Ms: 50 }, "Covers the Cloudflare-style route path that rejects oversized handoff payloads before use cases run.");
    expectTailLatencyWithinBudget(metrics, { p50Ms: 19, p95Ms: 25, p99Ms: 50 });
  });
});

const recordedInfrastructureEntries: ReturnType<typeof recordPerformanceEntry>[] = [];

const record = (
  name: string,
  layer: string,
  metrics: Parameters<typeof recordPerformanceEntry>[0]["metrics"],
  budget: Parameters<typeof recordPerformanceEntry>[0]["budget"],
  notes: string
) => {
  recordedInfrastructureEntries.push(
    recordPerformanceEntry({
      name,
      layer,
      kind: "diagnostic",
      metrics,
      budget,
      notes
    })
  );
};

const oversizedProviderText = `${"Acceptance criterion. ".repeat(1_400)}Done.`;

const mondayConnection: Parameters<typeof mapMondayItem>[2] = {
  provider: "monday",
  profile: { repository: "board-1", token: "token" },
  fieldMappings: { acceptanceCriteria: "acceptance" }
};

const airtableConnection: Parameters<typeof mapAirtableRecord>[0] = {
  provider: "airtable",
  profile: { workspace: "appBase", project: "tblTasks", token: "token" },
  fieldMappings: {
    acceptanceCriteria: "Acceptance Criteria",
    description: "Description",
    sprint: "Sprint",
    state: "Status",
    title: "Title"
  }
};

const smartsheetConnection: Parameters<typeof mapSmartsheetRow>[0] = {
  provider: "smartsheet",
  profile: { repository: "sheet-1", token: "token" },
  fieldMappings: {
    acceptanceCriteria: "4",
    description: "3",
    sprint: "5",
    state: "2",
    title: "1"
  }
};

const productboardConnection: Parameters<typeof mapProductboardEntity>[0] = {
  provider: "productboard",
  profile: { token: "token" }
};

const targetprocessConnection: Parameters<typeof mapTargetprocessStory>[0] = {
  provider: "targetprocess-cloud",
  profile: { baseUrl: "https://figops.tpondemand.com", token: "token" }
};

const mondayItem = (index: number): Parameters<typeof mapMondayItem>[0] => ({
  id: `M-${index}`,
  name: `Monday item ${index}`,
  state: "active",
  url: `https://figops.monday.com/boards/1/pulses/${index}`,
  group: { title: "Sprint 12" },
  column_values: [
    { id: "status", text: "Ready", type: "status" },
    { id: "acceptance", text: oversizedProviderText, type: "long_text" }
  ],
  updates: [
    {
      id: `MU-${index}`,
      text_body: `Monday update ${index}`,
      created_at: "2026-06-05T12:00:00Z",
      creator: { name: "Ada" }
    }
  ]
});

const trelloCard = (index: number): Parameters<typeof mapTrelloCard>[0] => ({
  id: `T-${index}`,
  shortLink: `T${index}`,
  name: `Trello card ${index}`,
  desc: oversizedProviderText,
  closed: index % 7 === 0,
  url: `https://trello.com/c/card-${index}`,
  labels: [{ name: "Sprint 12" }]
});

const trelloActions = (index: number): Parameters<typeof mapTrelloCard>[2] => [
  {
    id: `TA-${index}`,
    type: "commentCard",
    date: "2026-06-05T12:00:00Z",
    data: { text: `Trello comment ${index}` },
    memberCreator: { fullName: "Ada Lovelace" }
  },
  { id: `TA-system-${index}`, type: "updateCard" }
];

const clickUpTask = (index: number): Parameters<typeof mapClickUpTask>[0] => ({
  id: `C-${index}`,
  custom_id: `CU-${index}`,
  name: `ClickUp task ${index}`,
  markdown_description: oversizedProviderText,
  status: { status: "ready", type: "custom", color: "#00aa66" },
  list: { name: "Sprint 12" },
  url: `https://app.clickup.com/t/${index}`
} as Parameters<typeof mapClickUpTask>[0]);

const clickUpComments = (index: number): Parameters<typeof mapClickUpTask>[2] => [
  {
    id: `CC-${index}`,
    comment_text: `ClickUp comment ${index}`,
    date: "2026-06-05T12:00:00Z",
    user: { username: "ada" }
  } as Parameters<typeof mapClickUpTask>[2][number]
];

const plannerTask = (index: number): Parameters<typeof mapPlannerTask>[0] => ({
  id: `P-${index}`,
  title: `Planner task ${index}`,
  bucketId: "Sprint 12",
  percentComplete: index % 3 === 0 ? 100 : 50
} as Parameters<typeof mapPlannerTask>[0]);

const plannerTaskDetails = (index: number): Parameters<typeof mapPlannerTask>[1] => ({
  description: oversizedProviderText,
  references: {
    [encodeURIComponent(`https://contoso.sharepoint.com/specs/${index}`)]: {
      alias: `Spec ${index}`
    }
  }
} as Parameters<typeof mapPlannerTask>[1]);

const projectTask = (index: number): Parameters<typeof mapProjectTask>[0] => ({
  msdyn_projecttaskid: `MP-${index}`,
  msdyn_subject: `Project task ${index}`,
  msdyn_description: oversizedProviderText,
  msdyn_progress: index % 2 === 0 ? 100 : 35,
  msdyn_sprintname: "Sprint 12",
  _msdyn_project_value: "project-1"
});

const airtableRecord = (index: number): Parameters<typeof mapAirtableRecord>[1] => ({
  id: `rec${index}`,
  createdTime: "2026-06-05T12:00:00Z",
  fields: {
    "Acceptance Criteria": oversizedProviderText,
    Description: `Description ${index}`,
    Sprint: "Sprint 12",
    Status: { name: "Ready" },
    Title: `Airtable record ${index}`
  }
});

const airtableComments = (index: number): Parameters<typeof mapAirtableRecord>[2] => [
  {
    id: `AC-${index}`,
    author: "Ada",
    body: `Airtable comment ${index}`,
    createdAt: "2026-06-05T12:00:00Z"
  }
];

const smartsheetRow = (index: number): Parameters<typeof mapSmartsheetRow>[1] => ({
  id: index,
  rowNumber: index + 1,
  permalink: `https://app.smartsheet.com/sheets/sheet-1/rows/${index}`,
  cells: [
    { columnId: 1, value: `Smartsheet row ${index}` },
    { columnId: 2, value: "Ready" },
    { columnId: 3, value: `Description ${index}` },
    { columnId: 4, value: oversizedProviderText },
    { columnId: 5, value: "Sprint 12" }
  ]
} as Parameters<typeof mapSmartsheetRow>[1]);

const smartsheetDiscussions = (index: number): Parameters<typeof mapSmartsheetRow>[2] => [
  {
    comments: [
      {
        id: index,
        text: `Smartsheet comment ${index}`,
        createdAt: "2026-06-05T12:00:00Z",
        createdBy: { name: "Ada" }
      }
    ]
  } as Parameters<typeof mapSmartsheetRow>[2][number]
];

const productboardEntity = (index: number): Parameters<typeof mapProductboardEntity>[1] => ({
  id: `PB-${index}`,
  type: "feature",
  fields: {
    body: oversizedProviderText,
    name: `Productboard feature ${index}`,
    status: "Sprint 12"
  },
  links: { self: `https://app.productboard.com/features/${index}` }
});

const ahaFeature = (index: number): Parameters<typeof mapAhaFeature>[0] => ({
  id: `AHA-${index}`,
  reference_num: `AHA-${index}`,
  name: `Aha feature ${index}`,
  description: { body: oversizedProviderText },
  workflow_status: { name: "Ready" },
  release: { name: "Sprint 12" },
  url: `https://figops.aha.io/features/${index}`
});

const serviceNowStory = (index: number): Parameters<typeof mapServiceNowStory>[0] => ({
  sys_id: `SN-${index}`,
  number: `SN-${index}`,
  short_description: `ServiceNow story ${index}`,
  description: oversizedProviderText,
  state: { display_value: "Ready" },
  sprint: { display_value: "Sprint 12" },
  comments: `ServiceNow comment ${index}`,
  sys_updated_on: "2026-06-05T12:00:00Z"
});

const jiraAlignStory = (index: number): Parameters<typeof mapJiraAlignStory>[0] => ({
  id: index,
  title: `Jira Align story ${index}`,
  description: oversizedProviderText,
  state: { name: "Ready" },
  sprint: { title: "Sprint 12" },
  releaseVehicleIds: [index]
});

const rallyStory = (index: number): Parameters<typeof mapRallyStory>[0] => ({
  ObjectID: index,
  FormattedID: `US${index}`,
  Name: `Rally story ${index}`,
  Description: oversizedProviderText,
  ScheduleState: "Defined",
  Iteration: { _refObjectName: "Sprint 12" }
});

const targetprocessStory = (index: number): Parameters<typeof mapTargetprocessStory>[1] => ({
  Id: index,
  Name: `Targetprocess story ${index}`,
  Description: oversizedProviderText,
  EntityState: { Name: "Ready" },
  Iteration: { Name: "Sprint 12" }
});

const githubComment = (index: number): Parameters<typeof mapGitHubComment>[0] => ({
  id: index,
  body: `GitHub comment ${index}`,
  created_at: "2026-06-05T12:00:00Z",
  user: { login: "ada" }
} as Parameters<typeof mapGitHubComment>[0]);

const gitlabNote = (index: number): Parameters<typeof mapGitLabNote>[0] => ({
  id: index,
  body: `GitLab note ${index}`,
  created_at: "2026-06-05T12:00:00Z",
  system: false,
  author: { name: "Ada" }
} as Parameters<typeof mapGitLabNote>[0]);

const bitbucketComment = (index: number): Parameters<typeof mapBitbucketComment>[0] => ({
  id: index,
  content: { raw: `Bitbucket comment ${index}` },
  created_on: "2026-06-05T12:00:00Z",
  user: { display_name: "Ada" }
} as Parameters<typeof mapBitbucketComment>[0]);

class JsonRoundTripStorageProvider implements IStorageProvider {
  private readonly values = new Map<string, string>();

  async get<TValue>(key: string): Promise<TValue | null> {
    const stored = this.values.get(key);
    return stored === undefined ? null : (JSON.parse(stored) as TValue);
  }

  async set<TValue>(key: string, value: TValue): Promise<void> {
    this.values.set(key, JSON.stringify(value));
  }

  async delete(key: string): Promise<void> {
    this.values.delete(key);
  }

  serializedBytes(): number {
    const encoder = new TextEncoder();
    return Array.from(this.values.values()).reduce(
      (total, value) => total + encoder.encode(value).byteLength,
      0
    );
  }
}

const largeDevelopmentFeed = (count: number): DevelopmentFeed => ({
  itemId: "US-42",
  pullRequests: Array.from({ length: count }, (_value, index) => ({
    id: `PR-${index}`,
    title: `Checkout PR ${index}`,
    status: index % 3 === 0 ? "merged" : "open",
    url: `https://github.com/figops/app/pull/${index}`,
    commitCount: index + 1
  })),
  commits: Array.from({ length: count }, (_value, index) => ({
    sha: `sha-${index}`,
    message: `Commit ${index}`,
    author: "Ada",
    authoredAt: "2026-06-05T12:00:00Z",
    url: `https://github.com/figops/app/commit/${index}`
  })),
  branches: Array.from({ length: count }, (_value, index) => ({
    name: `feature/${index}`,
    latestCommitSha: `sha-${index}`,
    url: `https://github.com/figops/app/tree/feature/${index}`
  }))
});

const headerMap = (headers: Record<string, string>) => ({
  get: (name: string) =>
    headers[
      Object.keys(headers).find((header) => header.toLowerCase() === name.toLowerCase()) ?? ""
    ] ?? null
});
