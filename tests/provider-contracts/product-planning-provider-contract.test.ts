import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import type { TrackerConnection } from "@modules/task-management/Domain/TrackerConnection";
import {
  AhaRoadmapsTrackerAdapter,
  JiraAlignTrackerAdapter,
  ProductboardTrackerAdapter,
  RallyTrackerAdapter,
  ServiceNowAgileTrackerAdapter,
  TargetprocessTrackerAdapter
} from "@modules/task-management/Infrastructure/ProductPlanningTrackerAdapters";

describe("product and enterprise planning provider adapter contracts", () => {
  it("maps Productboard entities and paginated status coverage", async () => {
    const fetcher = fixtureFetcher({
      [productboardEntitiesUrl()]: {
        data: [
          {
            id: "feat-1",
            type: "feature",
            fields: {
              name: "Design checkout",
              description: "Checkout must validate cards.",
              status: { name: "Sprint 12" }
            },
            links: { self: "https://app.productboard.com/features/feat-1" }
          }
        ],
        links: {}
      },
      [productboardCoverageUrl()]: {
        data: [{ id: "feat-1" }],
        links: { next: "cursor-2" }
      },
      [productboardCoverageUrl("cursor-2")]: {
        data: [{ id: "feat-2" }],
        links: {}
      }
    });
    const connection: TrackerConnection = {
      provider: "productboard",
      profile: { token: "pb-token" }
    };
    const adapter = new ProductboardTrackerAdapter(fetcher);

    await expect(adapter.fetchTrackedItem({ connection, itemId: "feat-1" })).resolves.toEqual(
      expect.objectContaining({
        acceptanceCriteria: { content: "Checkout must validate cards.", format: "plain" },
        id: "feat-1",
        key: "feat-1",
        links: ["https://app.productboard.com/features/feat-1"],
        provider: "productboard",
        sprint: "Sprint 12",
        state: "Sprint 12",
        title: "Design checkout"
      })
    );
    await expect(
      adapter.getSprintCoverage({
        connection,
        linkedItemIds: ["feat-2"],
        sprintName: "Sprint 12"
      })
    ).resolves.toEqual({
      coveragePercent: 50,
      linkedItems: 1,
      provider: "productboard",
      sprintName: "Sprint 12",
      totalItems: 2,
      unlinkedItems: 1
    });
  });

  it("maps Aha! Roadmaps features and release-scoped coverage", async () => {
    const fetcher = fixtureFetcher({
      [ahaFeatureUrl("APP-1")]: {
        feature: {
          id: "1001",
          reference_num: "APP-1",
          name: "Design checkout",
          description: { body: "Checkout must validate cards." },
          workflow_status: { name: "In progress" },
          release: { name: "Sprint 12" },
          url: "https://figops.aha.io/features/APP-1"
        }
      },
      [ahaReleaseFeaturesUrl(1)]: {
        features: [{ id: "1001", reference_num: "APP-1" }],
        pagination: [{ current_page: 1, total_pages: 2 }]
      },
      [ahaReleaseFeaturesUrl(2)]: {
        features: [{ id: "1002", reference_num: "APP-2" }],
        pagination: [{ current_page: 2, total_pages: 2 }]
      }
    });
    const connection: TrackerConnection = {
      provider: "aha-roadmaps",
      profile: {
        baseUrl: "https://figops.aha.io",
        project: "REL-12",
        token: "aha-token"
      }
    };
    const adapter = new AhaRoadmapsTrackerAdapter(fetcher);

    await expect(adapter.fetchTrackedItem({ connection, itemId: "APP-1" })).resolves.toEqual(
      expect.objectContaining({
        acceptanceCriteria: { content: "Checkout must validate cards.", format: "html" },
        id: "1001",
        key: "APP-1",
        provider: "aha-roadmaps",
        sprint: "Sprint 12",
        state: "In progress",
        title: "Design checkout"
      })
    );
    await expect(
      adapter.getSprintCoverage({
        connection,
        linkedItemIds: ["APP-2"],
        sprintName: "Sprint 12"
      })
    ).resolves.toMatchObject({
      coveragePercent: 50,
      linkedItems: 1,
      totalItems: 2
    });
  });

  it("maps ServiceNow Agile stories and table pagination", async () => {
    const fetcher = fixtureFetcher({
      [serviceNowStoryUrl("STORY001")]: {
        result: {
          sys_id: "story-sys-id",
          number: "STORY001",
          short_description: "Design checkout",
          description: "Checkout must validate cards.",
          state: "In progress",
          sprint: "Sprint 12",
          sys_updated_on: "2026-01-02 05:00:00"
        }
      },
      [serviceNowCoverageUrl(0)]: {
        result: [{ sys_id: "story-sys-id", number: "STORY001" }]
      },
      [serviceNowCoverageUrl(100)]: {
        result: [{ sys_id: "story-sys-id-2", number: "STORY002" }]
      },
      [serviceNowCoverageUrl(200)]: {
        result: []
      }
    });
    const connection: TrackerConnection = {
      provider: "servicenow-agile",
      profile: {
        baseUrl: "https://figops.service-now.com",
        token: "sn-token"
      }
    };
    const adapter = new ServiceNowAgileTrackerAdapter(fetcher);

    await expect(adapter.fetchTrackedItem({ connection, itemId: "STORY001" })).resolves.toEqual(
      expect.objectContaining({
        description: "Checkout must validate cards.",
        id: "story-sys-id",
        key: "STORY001",
        provider: "servicenow-agile",
        sprint: "Sprint 12",
        state: "In progress",
        title: "Design checkout"
      })
    );
    await expect(
      adapter.getSprintCoverage({
        connection,
        linkedItemIds: ["STORY002"],
        sprintName: "Sprint 12"
      })
    ).resolves.toMatchObject({
      coveragePercent: 50,
      linkedItems: 1,
      totalItems: 2
    });
  });

  it("maps Jira Align stories and release-vehicle coverage", async () => {
    const fetcher = fixtureFetcher({
      [jiraAlignStoryUrl("42")]: {
        id: 42,
        title: "Design checkout",
        description: "Checkout must validate cards.",
        state: "In progress",
        sprint: { title: "Sprint 12" },
        releaseVehicleIds: [12]
      },
      [jiraAlignCoverageUrl(0)]: [
        { id: 42, title: "Design checkout" },
        { id: 43, title: "Payment form" }
      ],
      [jiraAlignCoverageUrl(100)]: []
    });
    const connection: TrackerConnection = {
      provider: "jira-align",
      profile: {
        baseUrl: "https://figops.agilecraft.com",
        project: "12",
        token: "ja-token"
      }
    };
    const adapter = new JiraAlignTrackerAdapter(fetcher);

    await expect(adapter.fetchTrackedItem({ connection, itemId: "42" })).resolves.toEqual(
      expect.objectContaining({
        id: "42",
        key: "42",
        provider: "jira-align",
        sprint: "Sprint 12",
        state: "In progress",
        title: "Design checkout"
      })
    );
    await expect(
      adapter.getSprintCoverage({
        connection,
        linkedItemIds: ["42"],
        sprintName: "Sprint 12"
      })
    ).resolves.toMatchObject({
      coveragePercent: 50,
      linkedItems: 1,
      totalItems: 2
    });
  });

  it("maps Rally user stories and iteration coverage", async () => {
    const fetcher = fixtureFetcher({
      [rallyStoryUrl("12345")]: {
        HierarchicalRequirement: {
          ObjectID: 12345,
          FormattedID: "US123",
          Name: "Design checkout",
          Description: "Checkout must validate cards.",
          ScheduleState: "In-Progress",
          Iteration: { _refObjectName: "Sprint 12" }
        },
        Errors: [],
        Warnings: []
      },
      [rallyCoverageUrl(1)]: {
        QueryResult: {
          Results: [{ ObjectID: 12345, FormattedID: "US123" }],
          TotalResultCount: 2
        }
      },
      [rallyCoverageUrl(201)]: {
        QueryResult: {
          Results: [{ ObjectID: 12346, FormattedID: "US124" }],
          TotalResultCount: 2
        }
      }
    });
    const connection: TrackerConnection = {
      provider: "rally",
      profile: {
        project: "456",
        token: "rally-token"
      }
    };
    const adapter = new RallyTrackerAdapter(fetcher);

    await expect(adapter.fetchTrackedItem({ connection, itemId: "12345" })).resolves.toEqual(
      expect.objectContaining({
        id: "12345",
        key: "US123",
        provider: "rally",
        sprint: "Sprint 12",
        state: "In-Progress",
        title: "Design checkout"
      })
    );
    await expect(
      adapter.getSprintCoverage({
        connection,
        linkedItemIds: ["US124"],
        sprintName: "Sprint 12"
      })
    ).resolves.toMatchObject({
      coveragePercent: 50,
      linkedItems: 1,
      totalItems: 2
    });
  });

  it("maps Targetprocess cloud and on-premise user stories", async () => {
    const fetcher = fixtureFetcher({
      [targetprocessStoryUrl("https://figops.tpondemand.com", "196")]: {
        Id: 196,
        Name: "Design checkout",
        Description: "Checkout must validate cards.",
        EntityState: { Name: "In progress" },
        Iteration: { Name: "Sprint 12" }
      },
      [targetprocessCoverageUrl("https://figops.tpondemand.com", 0)]: {
        Items: [{ Id: 196 }, { Id: 197 }],
        Next: "next"
      },
      [targetprocessCoverageUrl("https://figops.tpondemand.com", 100)]: {
        Items: [{ Id: 198 }],
        Next: null
      },
      [targetprocessStoryUrl("https://targetprocess.company.test", "220")]: {
        Id: 220,
        Name: "Design checkout on prem",
        Description: "On-premise Targetprocess story.",
        EntityState: { Name: "Planned" },
        Iteration: { Name: "Sprint 12" }
      }
    });
    const cloudConnection: TrackerConnection = {
      provider: "targetprocess-cloud",
      profile: {
        baseUrl: "https://figops.tpondemand.com",
        token: "tp-token"
      }
    };
    const onPremConnection: TrackerConnection = {
      provider: "targetprocess-on-premise",
      profile: {
        baseUrl: "https://targetprocess.company.test",
        token: "tp-on-prem-token"
      }
    };
    const adapter = new TargetprocessTrackerAdapter(fetcher);

    await expect(
      adapter.fetchTrackedItem({ connection: cloudConnection, itemId: "196" })
    ).resolves.toEqual(
      expect.objectContaining({
        id: "196",
        key: "196",
        provider: "targetprocess-cloud",
        sprint: "Sprint 12",
        state: "In progress",
        title: "Design checkout"
      })
    );
    await expect(
      adapter.fetchTrackedItem({ connection: onPremConnection, itemId: "220" })
    ).resolves.toEqual(
      expect.objectContaining({
        id: "220",
        provider: "targetprocess-on-premise",
        state: "Planned"
      })
    );
    await expect(
      adapter.getSprintCoverage({
        connection: cloudConnection,
        linkedItemIds: ["197"],
        sprintName: "Sprint 12"
      })
    ).resolves.toMatchObject({
      coveragePercent: 33,
      linkedItems: 1,
      totalItems: 3
    });
  });

  it("throws not-found errors for empty provider payloads", async () => {
    await expect(
      new ProductboardTrackerAdapter(fixedFetcher({ data: [], links: {} })).fetchTrackedItem({
        connection: { provider: "productboard", profile: { token: "pb" } },
        itemId: "missing"
      })
    ).rejects.toThrow(/missing/);
    await expect(
      new AhaRoadmapsTrackerAdapter(fixedFetcher({})).fetchTrackedItem({
        connection: { provider: "aha-roadmaps", profile: { baseUrl: "https://figops.aha.io" } },
        itemId: "APP-404"
      })
    ).rejects.toThrow(/APP-404/);
    await expect(
      new ServiceNowAgileTrackerAdapter(fixedFetcher({ result: null })).fetchTrackedItem({
        connection: {
          provider: "servicenow-agile",
          profile: { baseUrl: "https://figops.service-now.com" }
        },
        itemId: "STORY404"
      })
    ).rejects.toThrow(/STORY404/);
    await expect(
      new JiraAlignTrackerAdapter(fixedFetcher({})).fetchTrackedItem({
        connection: { provider: "jira-align", profile: { baseUrl: "https://figops.agilecraft.com" } },
        itemId: "404"
      })
    ).rejects.toThrow(/404/);
    await expect(
      new RallyTrackerAdapter(fixedFetcher({ Errors: [], Warnings: [] })).fetchTrackedItem({
        connection: { provider: "rally", profile: {} },
        itemId: "404"
      })
    ).rejects.toThrow(/404/);
    await expect(
      new TargetprocessTrackerAdapter(fixedFetcher({})).fetchTrackedItem({
        connection: {
          provider: "targetprocess-cloud",
          profile: { baseUrl: "https://figops.tpondemand.com" }
        },
        itemId: "404"
      })
    ).rejects.toThrow(/404/);
  });

  it("maps auth and rate-limit HTTP failures through Effect transport", async () => {
    const providers = contractProviders();

    for (const provider of providers) {
      await expect(
        provider.adapter(statusFetcher(401, "Unauthorized")).fetchTrackedItem({
          connection: provider.connection,
          itemId: provider.itemId
        })
      ).rejects.toMatchObject({
        kind: "auth",
        name: "ProviderHttpError",
        provider: provider.httpName
      });
      await expect(
        provider.adapter(statusFetcher(429, "Too Many Requests")).fetchTrackedItem({
          connection: provider.connection,
          itemId: provider.itemId
        })
      ).rejects.toMatchObject({
        kind: "rate-limit",
        name: "ProviderHttpError",
        provider: provider.httpName
      });
    }
  });

  it("rejects malformed provider DTOs before domain mapping", async () => {
    const malformedProviders = [
      {
        adapter: new ProductboardTrackerAdapter(fixedFetcher({ data: [{ id: 42 }], links: {} })),
        connection: { provider: "productboard", profile: { token: "pb" } } satisfies TrackerConnection,
        itemId: "42",
        httpName: "Productboard"
      },
      {
        adapter: new AhaRoadmapsTrackerAdapter(fixedFetcher({ feature: { id: 42 } })),
        connection: {
          provider: "aha-roadmaps",
          profile: { baseUrl: "https://figops.aha.io" }
        } satisfies TrackerConnection,
        itemId: "APP-1",
        httpName: "Aha! Roadmaps"
      },
      {
        adapter: new ServiceNowAgileTrackerAdapter(fixedFetcher({ result: { sys_id: 42 } })),
        connection: {
          provider: "servicenow-agile",
          profile: { baseUrl: "https://figops.service-now.com" }
        } satisfies TrackerConnection,
        itemId: "STORY001",
        httpName: "ServiceNow Agile"
      },
      {
        adapter: new JiraAlignTrackerAdapter(fixedFetcher({ id: "bad", title: "Checkout" })),
        connection: {
          provider: "jira-align",
          profile: { baseUrl: "https://figops.agilecraft.com" }
        } satisfies TrackerConnection,
        itemId: "42",
        httpName: "Jira Align"
      },
      {
        adapter: new RallyTrackerAdapter(
          fixedFetcher({ HierarchicalRequirement: { ObjectID: "bad" }, Errors: [], Warnings: [] })
        ),
        connection: { provider: "rally", profile: {} } satisfies TrackerConnection,
        itemId: "12345",
        httpName: "Rally"
      },
      {
        adapter: new TargetprocessTrackerAdapter(fixedFetcher({ Id: "bad" })),
        connection: {
          provider: "targetprocess-cloud",
          profile: { baseUrl: "https://figops.tpondemand.com" }
        } satisfies TrackerConnection,
        itemId: "196",
        httpName: "Targetprocess"
      }
    ];

    for (const provider of malformedProviders) {
      await expect(
        provider.adapter.fetchTrackedItem({
          connection: provider.connection,
          itemId: provider.itemId
        })
      ).rejects.toMatchObject({
        kind: "decode",
        name: "ProviderHttpError",
        provider: provider.httpName
      });
    }
  });

  it("rejects unsafe product planning base URLs before dispatching provider requests", async () => {
    const fetcher = fixedFetcher({});

    await expect(
      new ProductboardTrackerAdapter(fetcher).fetchTrackedItem({
        connection: {
          provider: "productboard",
          profile: { baseUrl: "http://api.productboard.com", token: "pb" }
        },
        itemId: "feat-1"
      })
    ).rejects.toThrow("Productboard base URL is not trusted");
    await expect(
      new AhaRoadmapsTrackerAdapter(fetcher).fetchTrackedItem({
        connection: {
          provider: "aha-roadmaps",
          profile: { baseUrl: "https://token:secret@figops.aha.io" }
        },
        itemId: "APP-1"
      })
    ).rejects.toThrow("Aha! Roadmaps base URL is not trusted");
    await expect(
      new ServiceNowAgileTrackerAdapter(fetcher).fetchTrackedItem({
        connection: {
          provider: "servicenow-agile",
          profile: { baseUrl: "file:///C:/Users/Wilson/servicenow-token.txt" }
        },
        itemId: "STORY001"
      })
    ).rejects.toThrow("ServiceNow Agile base URL is not trusted");
    await expect(
      new JiraAlignTrackerAdapter(fetcher).fetchTrackedItem({
        connection: {
          provider: "jira-align",
          profile: { baseUrl: "http://figops.agilecraft.com" }
        },
        itemId: "42"
      })
    ).rejects.toThrow("Jira Align base URL is not trusted");
    await expect(
      new RallyTrackerAdapter(fetcher).fetchTrackedItem({
        connection: {
          provider: "rally",
          profile: { baseUrl: "http://rally1.rallydev.com" }
        },
        itemId: "12345"
      })
    ).rejects.toThrow("Rally base URL is not trusted");
    await expect(
      new TargetprocessTrackerAdapter(fetcher).fetchTrackedItem({
        connection: {
          provider: "targetprocess-cloud",
          profile: { baseUrl: "http://figops.tpondemand.com" }
        },
        itemId: "196"
      })
    ).rejects.toThrow("Targetprocess base URL is not trusted");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("filters unsafe Productboard links and caps oversized provider text", async () => {
    const fetcher = fixtureFetcher({
      [productboardEntitiesUrl()]: {
        data: [
          {
            id: "feat-1",
            fields: {
              name: "A".repeat(8_000),
              description: "B".repeat(30_000),
              status: { name: "C".repeat(8_000) }
            },
            links: { self: "javascript:alert(1)" }
          }
        ],
        links: {}
      }
    });

    const item = await new ProductboardTrackerAdapter(fetcher).fetchTrackedItem({
      connection: { provider: "productboard", profile: { token: "pb" } },
      itemId: "feat-1"
    });

    expect(item.links).toEqual([]);
    expect(item.title.length).toBeLessThanOrEqual(512);
    expect(item.state.length).toBeLessThanOrEqual(512);
    expect(item.sprint?.length).toBeLessThanOrEqual(512);
    expect(item.description?.length).toBeLessThanOrEqual(20_000);
    expect(item.acceptanceCriteria?.content.length).toBeLessThanOrEqual(20_000);
    expect(item.title).toContain("[truncated]");
    expect(item.description).toContain("[truncated]");
  });

  it.each([
    [
      "Productboard entity search",
      () => new ProductboardTrackerAdapter(fixedFetcher({ data: [{ id: "other" }], links: { next: "cursor-1" } })),
      { provider: "productboard", profile: { token: "pb" } } satisfies TrackerConnection,
      "feat-1"
    ],
    [
      "Aha! coverage",
      () => new AhaRoadmapsTrackerAdapter(fixedFetcher({
        features: [{ id: "1001", reference_num: "APP-1" }],
        pagination: [{ current_page: 1, total_pages: 999 }]
      })),
      { provider: "aha-roadmaps", profile: { baseUrl: "https://figops.aha.io" } } satisfies TrackerConnection,
      undefined
    ],
    [
      "ServiceNow coverage",
      () => new ServiceNowAgileTrackerAdapter(fixedFetcher({
        result: Array.from({ length: 100 }, (_, index) => ({ sys_id: `story-${index}` }))
      })),
      { provider: "servicenow-agile", profile: { baseUrl: "https://figops.service-now.com" } } satisfies TrackerConnection,
      undefined
    ],
    [
      "Jira Align coverage",
      () => new JiraAlignTrackerAdapter(fixedFetcher([{ id: 42 }])),
      { provider: "jira-align", profile: { baseUrl: "https://figops.agilecraft.com" } } satisfies TrackerConnection,
      undefined
    ],
    [
      "Rally coverage",
      () => new RallyTrackerAdapter(fixedFetcher({
        QueryResult: {
          Results: [{ ObjectID: 12345 }],
          TotalResultCount: 999_999
        }
      })),
      { provider: "rally", profile: {} } satisfies TrackerConnection,
      undefined
    ],
    [
      "Targetprocess coverage",
      () => new TargetprocessTrackerAdapter(fixedFetcher({ Items: [{ Id: 196 }], Next: "again" })),
      {
        provider: "targetprocess-cloud",
        profile: { baseUrl: "https://figops.tpondemand.com" }
      } satisfies TrackerConnection,
      undefined
    ]
  ])("caps runaway %s pagination", async (_name, adapterFactory, connection, itemId) => {
    const adapter = adapterFactory();
    const promise = itemId
      ? adapter.fetchTrackedItem({ connection, itemId })
      : adapter.getSprintCoverage({ connection, linkedItemIds: [], sprintName: "Sprint 12" });

    await expect(promise).rejects.toThrow(/provider pagination budget|repeated pagination cursor/);
  });
});

const productboardEntitiesUrl = (): string =>
  withParams("https://api.productboard.com/v2/entities", [
    ["type[]", "feature"],
    ["fields[]", "all"]
  ]);

const productboardCoverageUrl = (cursor?: string): string =>
  withParams("https://api.productboard.com/v2/entities", [
    ["type[]", "feature"],
    ["fields[]", "id"],
    ["status[name]", "Sprint 12"],
    ...(cursor ? ([["pageCursor", cursor]] as const) : [])
  ]);

const ahaFeatureUrl = (featureId: string): string =>
  `https://figops.aha.io/api/v1/features/${featureId}`;

const ahaReleaseFeaturesUrl = (page: number): string =>
  withParams("https://figops.aha.io/api/v1/releases/REL-12/features", [["page", String(page)]]);

const serviceNowStoryUrl = (storyId: string): string =>
  withParams(`https://figops.service-now.com/api/now/table/rm_story/${storyId}`, [
    ["sysparm_fields", "sys_id,number,short_description,description,state,sprint,comments,sys_updated_on"],
    ["sysparm_display_value", "true"]
  ]);

const serviceNowCoverageUrl = (offset: number): string =>
  withParams("https://figops.service-now.com/api/now/table/rm_story", [
    ["sysparm_query", "sprint.name=Sprint 12"],
    ["sysparm_fields", "sys_id,number"],
    ["sysparm_limit", "100"],
    ["sysparm_offset", String(offset)],
    ["sysparm_display_value", "true"]
  ]);

const jiraAlignStoryUrl = (storyId: string): string =>
  withParams(`https://figops.agilecraft.com/rest/align/api/2/stories/${storyId}`, [
    ["expand", "true"]
  ]);

const jiraAlignCoverageUrl = (skip: number): string =>
  withParams("https://figops.agilecraft.com/rest/align/api/2/stories", [
    ["expand", "true"],
    ["$filter", "releaseVehicleIds/any(r: r eq 12)"],
    ["$top", "100"],
    ["$skip", String(skip)]
  ]);

const rallyStoryUrl = (storyId: string): string =>
  withParams(`https://rally1.rallydev.com/slm/webservice/v2.0/hierarchicalrequirement/${storyId}`, [
    ["fetch", "ObjectID,FormattedID,Name,Description,ScheduleState,Iteration"]
  ]);

const rallyCoverageUrl = (start: number): string =>
  withParams("https://rally1.rallydev.com/slm/webservice/v2.0/hierarchicalrequirement", [
    ["query", "(Iteration = /iteration/456)"],
    ["fetch", "ObjectID,FormattedID"],
    ["start", String(start)],
    ["pagesize", "200"]
  ]);

const targetprocessStoryUrl = (baseUrl: string, storyId: string): string =>
  withParams(`${baseUrl}/api/v1/UserStories/${storyId}`, [
    ["format", "json"],
    ["include", "[Name,Description,EntityState,Iteration]"]
  ]);

const targetprocessCoverageUrl = (baseUrl: string, skip: number): string =>
  withParams(`${baseUrl}/api/v1/UserStories`, [
    ["format", "json"],
    ["include", "[Id]"],
    ["where", "(Iteration.Name eq 'Sprint 12')"],
    ["take", "100"],
    ["skip", String(skip)]
  ]);

const contractProviders = () => [
  {
    adapter: (fetcher: FetchLike) => new ProductboardTrackerAdapter(fetcher),
    connection: { provider: "productboard", profile: { token: "pb" } } satisfies TrackerConnection,
    httpName: "Productboard",
    itemId: "feat-1"
  },
  {
    adapter: (fetcher: FetchLike) => new AhaRoadmapsTrackerAdapter(fetcher),
    connection: {
      provider: "aha-roadmaps",
      profile: { baseUrl: "https://figops.aha.io" }
    } satisfies TrackerConnection,
    httpName: "Aha! Roadmaps",
    itemId: "APP-1"
  },
  {
    adapter: (fetcher: FetchLike) => new ServiceNowAgileTrackerAdapter(fetcher),
    connection: {
      provider: "servicenow-agile",
      profile: { baseUrl: "https://figops.service-now.com" }
    } satisfies TrackerConnection,
    httpName: "ServiceNow Agile",
    itemId: "STORY001"
  },
  {
    adapter: (fetcher: FetchLike) => new JiraAlignTrackerAdapter(fetcher),
    connection: {
      provider: "jira-align",
      profile: { baseUrl: "https://figops.agilecraft.com" }
    } satisfies TrackerConnection,
    httpName: "Jira Align",
    itemId: "42"
  },
  {
    adapter: (fetcher: FetchLike) => new RallyTrackerAdapter(fetcher),
    connection: { provider: "rally", profile: {} } satisfies TrackerConnection,
    httpName: "Rally",
    itemId: "12345"
  },
  {
    adapter: (fetcher: FetchLike) => new TargetprocessTrackerAdapter(fetcher),
    connection: {
      provider: "targetprocess-cloud",
      profile: { baseUrl: "https://figops.tpondemand.com" }
    } satisfies TrackerConnection,
    httpName: "Targetprocess",
    itemId: "196"
  }
];

const fixtureFetcher = (fixtures: Record<string, unknown>): FetchLike =>
  vi.fn(async (input: string) => {
    if (!(input in fixtures)) {
      throw new Error(`Missing product planning provider fixture for ${input}`);
    }

    return ok(fixtures[input]);
  });

const fixedFetcher = (fixture: unknown): FetchLike => vi.fn(async () => ok(fixture));

const statusFetcher = (status: number, statusText: string): FetchLike =>
  vi.fn(async () => ({
    ok: false,
    status,
    statusText,
    json: async () => ({ error: statusText })
  }));

const ok = (json: unknown) => ({
  ok: true,
  status: 200,
  statusText: "OK",
  json: async () => json
});

const withParams = (
  url: string,
  params: readonly (readonly [string, string])[]
): string => {
  const query = new URLSearchParams();
  params.forEach(([key, value]) => query.append(key, value));
  return `${url}?${query.toString()}`;
};
