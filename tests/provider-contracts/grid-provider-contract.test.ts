import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import {
  AirtableTrackerAdapter,
  MicrosoftPlannerTrackerAdapter,
  MicrosoftProjectTrackerAdapter,
  SmartsheetTrackerAdapter
} from "@modules/task-management/Infrastructure/GridTrackerAdapters";
import type { TrackerConnection } from "@modules/task-management/Domain/TrackerConnection";

describe("grid/work-management provider adapter contracts", () => {
  describe("Microsoft Planner", () => {
    it("maps a Planner task and details into the tracked-item contract", async () => {
      const fetcher = fixtureFetcher({
        [graphUrl("planner/tasks/task-1", { $select: plannerTaskSelect })]: {
          id: "task-1",
          title: "Design checkout",
          percentComplete: 50,
          bucketId: "bucket-12",
          planId: "plan-1",
          createdDateTime: "2026-01-01T00:00:00Z",
          dueDateTime: "2026-01-10T00:00:00Z"
        },
        [graphUrl("planner/tasks/task-1/details")]: {
          id: "task-1",
          description: "Checkout must validate cards.",
          references: {
            "https%3A//figma%2Ecom/file/abc": {
              alias: "Figma design",
              type: "Other"
            }
          }
        }
      });

      await expect(
        new MicrosoftPlannerTrackerAdapter(fetcher).fetchTrackedItem({
          connection: plannerConnection,
          itemId: "task-1"
        })
      ).resolves.toEqual(
        expect.objectContaining({
          acceptanceCriteria: {
            content: "Checkout must validate cards.",
            format: "plain"
          },
          comments: [],
          description: "Checkout must validate cards.",
          id: "task-1",
          key: "task-1",
          links: ["https://figma.com/file/abc"],
          provider: "microsoft-planner",
          sprint: "bucket-12",
          state: "In Progress",
          title: "Design checkout"
        })
      );
      expect(fetcher).toHaveBeenCalledWith(
        expect.stringContaining("/planner/tasks/task-1"),
        expect.objectContaining({
          headers: expect.objectContaining({
            Accept: "application/json",
            Authorization: "Bearer graph-token"
          })
        })
      );
    });

    it("uses Planner buckets and task pagination for sprint coverage", async () => {
      const nextLink = graphUrl("planner/buckets/bucket-12/tasks", { $skiptoken: "page-2" });
      const fetcher = fixtureFetcher({
        [graphUrl("planner/buckets", { $filter: "planId eq 'plan-1'" })]: {
          value: [
            { id: "bucket-7", name: "Backlog" },
            { id: "bucket-12", name: "Sprint 12" }
          ]
        },
        [graphUrl("planner/buckets/bucket-12/tasks")]: {
          value: [
            { id: "task-1", title: "Checkout", percentComplete: 50 },
            { id: "task-2", title: "Receipt", percentComplete: 100 }
          ],
          "@odata.nextLink": nextLink
        },
        [nextLink]: {
          value: [{ id: "task-3", title: "Shipping", percentComplete: 0 }]
        }
      });

      await expect(
        new MicrosoftPlannerTrackerAdapter(fetcher).getSprintCoverage({
          connection: plannerConnection,
          linkedItemIds: ["task-1", "task-3"],
          sprintName: "Sprint 12"
        })
      ).resolves.toEqual({
        coveragePercent: 67,
        linkedItems: 2,
        provider: "microsoft-planner",
        sprintName: "Sprint 12",
        totalItems: 3,
        unlinkedItems: 1
      });
    });

    it("maps Planner auth, rate-limit, not-found, and malformed DTO failures", async () => {
      await expect(
        new MicrosoftPlannerTrackerAdapter(statusFetcher(401, "Unauthorized")).fetchTrackedItem({
          connection: plannerConnection,
          itemId: "task-1"
        })
      ).rejects.toMatchObject({ kind: "auth", provider: "Microsoft Planner" });
      await expect(
        new MicrosoftPlannerTrackerAdapter(statusFetcher(429, "Too Many Requests")).fetchTrackedItem({
          connection: plannerConnection,
          itemId: "task-1"
        })
      ).rejects.toMatchObject({ kind: "rate-limit", provider: "Microsoft Planner" });
      await expect(
        new MicrosoftPlannerTrackerAdapter(statusFetcher(404, "Not Found")).fetchTrackedItem({
          connection: plannerConnection,
          itemId: "missing"
        })
      ).rejects.toMatchObject({ kind: "not-found", provider: "Microsoft Planner" });

      const malformed = fixtureFetcher({
        [graphUrl("planner/tasks/task-1", { $select: plannerTaskSelect })]: {
          id: 42,
          title: "Design checkout"
        },
        [graphUrl("planner/tasks/task-1/details")]: { id: "task-1" }
      });
      await expect(
        new MicrosoftPlannerTrackerAdapter(malformed).fetchTrackedItem({
          connection: plannerConnection,
          itemId: "task-1"
        })
      ).rejects.toMatchObject({ kind: "decode", provider: "Microsoft Planner" });
    });

    it("rejects unsafe Planner base URLs before dispatching provider requests", async () => {
      const fetcher = fixedFetcher({});

      await expect(
        new MicrosoftPlannerTrackerAdapter(fetcher).fetchTrackedItem({
          connection: {
            provider: "microsoft-planner",
            profile: { baseUrl: "http://graph.microsoft.com", repository: "plan-1" }
          },
          itemId: "task-1"
        })
      ).rejects.toThrow("Microsoft Planner base URL is not trusted");
      expect(fetcher).not.toHaveBeenCalled();
    });

    it("filters unsafe Planner reference links and caps oversized provider text", async () => {
      const fetcher = fixtureFetcher({
        [graphUrl("planner/tasks/task-1", { $select: plannerTaskSelect })]: {
          id: "task-1",
          title: "A".repeat(8_000),
          percentComplete: 50,
          bucketId: "B".repeat(8_000)
        },
        [graphUrl("planner/tasks/task-1/details")]: {
          id: "task-1",
          description: "C".repeat(30_000),
          references: {
            "javascript%3Aalert(1)": {},
            "https%3A//figma%2Ecom/file/abc": {}
          }
        }
      });

      const item = await new MicrosoftPlannerTrackerAdapter(fetcher).fetchTrackedItem({
        connection: plannerConnection,
        itemId: "task-1"
      });

      expect(item.links).toEqual(["https://figma.com/file/abc"]);
      expect(item.title.length).toBeLessThanOrEqual(512);
      expect(item.sprint?.length).toBeLessThanOrEqual(512);
      expect(item.description?.length).toBeLessThanOrEqual(20_000);
      expect(item.acceptanceCriteria?.content.length).toBeLessThanOrEqual(20_000);
      expect(item.title).toContain("[truncated]");
      expect(item.description).toContain("[truncated]");
    });
  });

  describe("Microsoft Project", () => {
    it("maps a Dataverse Project task into the tracked-item contract", async () => {
      const fetcher = fixtureFetcher({
        [projectUrl("msdyn_projecttasks(task-guid)", { $select: projectTaskSelect })]: {
          msdyn_projecttaskid: "task-guid",
          msdyn_subject: "Design checkout",
          msdyn_description: "Acceptance criteria from Project",
          msdyn_progress: 25,
          msdyn_sprintname: "Sprint 12",
          _msdyn_project_value: "project-guid"
        }
      });

      await expect(
        new MicrosoftProjectTrackerAdapter(fetcher).fetchTrackedItem({
          connection: projectConnection,
          itemId: "task-guid"
        })
      ).resolves.toEqual(
        expect.objectContaining({
          acceptanceCriteria: {
            content: "Acceptance criteria from Project",
            format: "plain"
          },
          comments: [],
          description: "Acceptance criteria from Project",
          id: "task-guid",
          key: "task-guid",
          provider: "microsoft-project",
          sprint: "Sprint 12",
          state: "In Progress",
          title: "Design checkout"
        })
      );
    });

    it("uses Dataverse paging for Project sprint coverage", async () => {
      const nextLink = projectUrl("msdyn_projecttasks", {
        $select: projectCoverageSelect,
        $filter: "_msdyn_project_value eq project-guid",
        $skiptoken: "page-2"
      });
      const fetcher = fixtureFetcher({
        [projectUrl("msdyn_projecttasks", {
          $select: projectCoverageSelect,
          $filter: "_msdyn_project_value eq project-guid"
        })]: {
          value: [
            { msdyn_projecttaskid: "task-guid", msdyn_sprintname: "Sprint 12" },
            { msdyn_projecttaskid: "task-2", msdyn_sprintname: "Sprint 11" }
          ],
          "@odata.nextLink": nextLink
        },
        [nextLink]: {
          value: [{ msdyn_projecttaskid: "task-3", msdyn_sprintname: "Sprint 12" }]
        }
      });

      await expect(
        new MicrosoftProjectTrackerAdapter(fetcher).getSprintCoverage({
          connection: projectConnection,
          linkedItemIds: ["task-guid"],
          sprintName: "Sprint 12"
        })
      ).resolves.toEqual({
        coveragePercent: 50,
        linkedItems: 1,
        provider: "microsoft-project",
        sprintName: "Sprint 12",
        totalItems: 2,
        unlinkedItems: 1
      });
    });

    it("maps Project auth, rate-limit, not-found, and malformed DTO failures", async () => {
      await expect(
        new MicrosoftProjectTrackerAdapter(statusFetcher(401, "Unauthorized")).fetchTrackedItem({
          connection: projectConnection,
          itemId: "task-guid"
        })
      ).rejects.toMatchObject({ kind: "auth", provider: "Microsoft Project" });
      await expect(
        new MicrosoftProjectTrackerAdapter(statusFetcher(429, "Too Many Requests")).fetchTrackedItem({
          connection: projectConnection,
          itemId: "task-guid"
        })
      ).rejects.toMatchObject({ kind: "rate-limit", provider: "Microsoft Project" });
      await expect(
        new MicrosoftProjectTrackerAdapter(statusFetcher(404, "Not Found")).fetchTrackedItem({
          connection: projectConnection,
          itemId: "missing"
        })
      ).rejects.toMatchObject({ kind: "not-found", provider: "Microsoft Project" });

      const malformed = fixtureFetcher({
        [projectUrl("msdyn_projecttasks(task-guid)", { $select: projectTaskSelect })]: {
          msdyn_projecttaskid: 42,
          msdyn_subject: "Design checkout"
        }
      });
      await expect(
        new MicrosoftProjectTrackerAdapter(malformed).fetchTrackedItem({
          connection: projectConnection,
          itemId: "task-guid"
        })
      ).rejects.toMatchObject({ kind: "decode", provider: "Microsoft Project" });
    });

    it("rejects unsafe Project base URLs before dispatching provider requests", async () => {
      const fetcher = fixedFetcher({});

      await expect(
        new MicrosoftProjectTrackerAdapter(fetcher).fetchTrackedItem({
          connection: {
            provider: "microsoft-project",
            profile: { baseUrl: "http://org.crm.dynamics.com", repository: "project-guid" }
          },
          itemId: "task-guid"
        })
      ).rejects.toThrow("Microsoft Project base URL is not trusted");
      expect(fetcher).not.toHaveBeenCalled();
    });
  });

  describe("Airtable", () => {
    it("maps an Airtable record and comments into the tracked-item contract", async () => {
      const fetcher = fixtureFetcher({
        [airtableUrl("recA")]: {
          id: "recA",
          createdTime: "2026-01-01T00:00:00.000Z",
          fields: {
            "Acceptance Criteria": "Checkout must validate cards.",
            Description: "PM notes",
            Sprint: "Sprint 12",
            Status: "In Progress",
            Title: "Design checkout"
          }
        },
        [airtableUrl("recA/comments")]: {
          comments: [
            {
              id: "comA",
              text: "Ready for QA",
              createdTime: "2026-01-02T00:00:00.000Z",
              author: { name: "Designer", email: "designer@example.com" }
            }
          ]
        }
      });

      await expect(
        new AirtableTrackerAdapter(fetcher).fetchTrackedItem({
          connection: airtableConnection,
          itemId: "recA"
        })
      ).resolves.toEqual(
        expect.objectContaining({
          acceptanceCriteria: {
            content: "Checkout must validate cards.",
            format: "plain"
          },
          comments: [
            {
              author: "Designer",
              body: "Ready for QA",
              createdAt: "2026-01-02T00:00:00.000Z",
              id: "comA"
            }
          ],
          description: "PM notes",
          id: "recA",
          key: "recA",
          links: ["https://airtable.com/appBase/tblTasks/recA"],
          provider: "airtable",
          sprint: "Sprint 12",
          state: "In Progress",
          title: "Design checkout"
        })
      );
    });

    it("uses Airtable offset pagination for sprint coverage and creates comments", async () => {
      const fetcher = fixtureFetcher({
        [airtableListUrl({ filterByFormula: "{Sprint}='Sprint 12'", pageSize: "100" })]: {
          records: [{ id: "recA", fields: { Sprint: "Sprint 12" } }],
          offset: "itr-next"
        },
        [airtableListUrl({
          filterByFormula: "{Sprint}='Sprint 12'",
          pageSize: "100",
          offset: "itr-next"
        })]: {
          records: [{ id: "recB", fields: { Sprint: "Sprint 12" } }]
        },
        [airtableUrl("recA/comments")]: {
          id: "comB",
          text: "Padding is off."
        }
      });
      const adapter = new AirtableTrackerAdapter(fetcher);

      await expect(
        adapter.getSprintCoverage({
          connection: airtableConnection,
          linkedItemIds: ["recA"],
          sprintName: "Sprint 12"
        })
      ).resolves.toEqual({
        coveragePercent: 50,
        linkedItems: 1,
        provider: "airtable",
        sprintName: "Sprint 12",
        totalItems: 2,
        unlinkedItems: 1
      });
      await expect(
        adapter.addComment({
          connection: airtableConnection,
          itemId: "recA",
          markdownMessage: "Padding is off."
        })
      ).resolves.toBe(true);
      expect(fetcher).toHaveBeenCalledWith(
        airtableUrl("recA/comments"),
        expect.objectContaining({
          body: JSON.stringify({ text: "Padding is off." }),
          method: "POST"
        })
      );
    });

    it("maps Airtable auth, rate-limit, not-found, and malformed DTO failures", async () => {
      await expect(
        new AirtableTrackerAdapter(statusFetcher(401, "Unauthorized")).fetchTrackedItem({
          connection: airtableConnection,
          itemId: "recA"
        })
      ).rejects.toMatchObject({ kind: "auth", provider: "Airtable" });
      await expect(
        new AirtableTrackerAdapter(statusFetcher(429, "Too Many Requests")).fetchTrackedItem({
          connection: airtableConnection,
          itemId: "recA"
        })
      ).rejects.toMatchObject({ kind: "rate-limit", provider: "Airtable" });
      await expect(
        new AirtableTrackerAdapter(statusFetcher(404, "Not Found")).fetchTrackedItem({
          connection: airtableConnection,
          itemId: "missing"
        })
      ).rejects.toMatchObject({ kind: "not-found", provider: "Airtable" });

      const malformed = fixtureFetcher({
        [airtableUrl("recA")]: { id: 42, fields: {} },
        [airtableUrl("recA/comments")]: { comments: [] }
      });
      await expect(
        new AirtableTrackerAdapter(malformed).fetchTrackedItem({
          connection: airtableConnection,
          itemId: "recA"
        })
      ).rejects.toMatchObject({ kind: "decode", provider: "Airtable" });
    });

    it("rejects unsafe Airtable base URLs before dispatching provider requests", async () => {
      const fetcher = fixedFetcher({});

      await expect(
        new AirtableTrackerAdapter(fetcher).fetchTrackedItem({
          connection: {
            provider: "airtable",
            profile: {
              baseUrl: "http://api.airtable.com/v0",
              repository: "appBase/tblTasks"
            }
          },
          itemId: "recA"
        })
      ).rejects.toThrow("Airtable base URL is not trusted");
      expect(fetcher).not.toHaveBeenCalled();
    });

    it("caps oversized Airtable provider text before tracked-item mapping completes", async () => {
      const fetcher = fixtureFetcher({
        [airtableUrl("recA")]: {
          id: "recA",
          fields: {
            "Acceptance Criteria": "A".repeat(30_000),
            Description: "B".repeat(30_000),
            Sprint: "C".repeat(8_000),
            Status: "D".repeat(8_000),
            Title: "E".repeat(8_000)
          }
        },
        [airtableUrl("recA/comments")]: {
          comments: [
            {
              id: "comA",
              text: "F".repeat(30_000),
              createdTime: "G".repeat(8_000),
              author: { name: "H".repeat(8_000) }
            }
          ]
        }
      });

      const item = await new AirtableTrackerAdapter(fetcher).fetchTrackedItem({
        connection: airtableConnection,
        itemId: "recA"
      });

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

  describe("Smartsheet", () => {
    it("maps a Smartsheet row and row discussions into the tracked-item contract", async () => {
      const fetcher = fixtureFetcher({
        [smartsheetUrl("sheets/sheet-1/rows/row-1", { include: "discussions" })]: {
          id: 1,
          rowNumber: 7,
          permalink: "https://app.smartsheet.com/sheets/sheet-1?rowId=1",
          cells: smartsheetCells({
            "101": "Design checkout",
            "102": "In Progress",
            "103": "PM notes",
            "104": "Checkout must validate cards.",
            "105": "Sprint 12"
          })
        },
        [smartsheetUrl("sheets/sheet-1/rows/row-1/discussions", {
          include: "comments",
          page: "1",
          pageSize: "100"
        })]: {
          data: [
            {
              id: 9001,
              comments: [
                {
                  id: 5001,
                  text: "Ready for QA",
                  createdAt: "2026-01-02T00:00:00Z",
                  createdBy: { name: "Designer", email: "designer@example.com" }
                }
              ]
            }
          ],
          pageNumber: 1,
          totalPages: 1
        }
      });

      await expect(
        new SmartsheetTrackerAdapter(fetcher).fetchTrackedItem({
          connection: smartsheetConnection,
          itemId: "row-1"
        })
      ).resolves.toEqual(
        expect.objectContaining({
          acceptanceCriteria: {
            content: "Checkout must validate cards.",
            format: "plain"
          },
          comments: [
            {
              author: "Designer",
              body: "Ready for QA",
              createdAt: "2026-01-02T00:00:00Z",
              id: "5001"
            }
          ],
          description: "PM notes",
          id: "1",
          key: "7",
          links: ["https://app.smartsheet.com/sheets/sheet-1?rowId=1"],
          provider: "smartsheet",
          sprint: "Sprint 12",
          state: "In Progress",
          title: "Design checkout"
        })
      );
    });

    it("uses Smartsheet sheet paging for sprint coverage and creates row discussions", async () => {
      const fetcher = fixtureFetcher({
        [smartsheetUrl("sheets/sheet-1", { page: "1", pageSize: "100" })]: {
          rows: [
            { id: 1, cells: smartsheetCells({ "105": "Sprint 12" }) },
            { id: 2, cells: smartsheetCells({ "105": "Sprint 11" }) }
          ],
          pageNumber: 1,
          totalPages: 2
        },
        [smartsheetUrl("sheets/sheet-1", { page: "2", pageSize: "100" })]: {
          rows: [{ id: 3, cells: smartsheetCells({ "105": "Sprint 12" }) }],
          pageNumber: 2,
          totalPages: 2
        },
        [smartsheetUrl("sheets/sheet-1/rows/row-1/discussions")]: {
          result: { id: 9002 }
        }
      });
      const adapter = new SmartsheetTrackerAdapter(fetcher);

      await expect(
        adapter.getSprintCoverage({
          connection: smartsheetConnection,
          linkedItemIds: ["1"],
          sprintName: "Sprint 12"
        })
      ).resolves.toEqual({
        coveragePercent: 50,
        linkedItems: 1,
        provider: "smartsheet",
        sprintName: "Sprint 12",
        totalItems: 2,
        unlinkedItems: 1
      });
      await expect(
        adapter.addComment({
          connection: smartsheetConnection,
          itemId: "row-1",
          markdownMessage: "Padding is off."
        })
      ).resolves.toBe(true);
      expect(fetcher).toHaveBeenCalledWith(
        smartsheetUrl("sheets/sheet-1/rows/row-1/discussions"),
        expect.objectContaining({
          body: JSON.stringify({ comment: { text: "Padding is off." } }),
          method: "POST"
        })
      );
    });

    it("maps Smartsheet auth, rate-limit, not-found, and malformed DTO failures", async () => {
      await expect(
        new SmartsheetTrackerAdapter(statusFetcher(401, "Unauthorized")).fetchTrackedItem({
          connection: smartsheetConnection,
          itemId: "row-1"
        })
      ).rejects.toMatchObject({ kind: "auth", provider: "Smartsheet" });
      await expect(
        new SmartsheetTrackerAdapter(statusFetcher(429, "Too Many Requests")).fetchTrackedItem({
          connection: smartsheetConnection,
          itemId: "row-1"
        })
      ).rejects.toMatchObject({ kind: "rate-limit", provider: "Smartsheet" });
      await expect(
        new SmartsheetTrackerAdapter(statusFetcher(404, "Not Found")).fetchTrackedItem({
          connection: smartsheetConnection,
          itemId: "missing"
        })
      ).rejects.toMatchObject({ kind: "not-found", provider: "Smartsheet" });

      const malformed = fixtureFetcher({
        [smartsheetUrl("sheets/sheet-1/rows/row-1", { include: "discussions" })]: {
          id: "row-1",
          cells: {}
        },
        [smartsheetUrl("sheets/sheet-1/rows/row-1/discussions", {
          include: "comments",
          page: "1",
          pageSize: "100"
        })]: {
          data: [],
          pageNumber: 1,
          totalPages: 1
        }
      });
      await expect(
        new SmartsheetTrackerAdapter(malformed).fetchTrackedItem({
          connection: smartsheetConnection,
          itemId: "row-1"
        })
      ).rejects.toMatchObject({ kind: "decode", provider: "Smartsheet" });
    });

    it("rejects unsafe Smartsheet base URLs before dispatching provider requests", async () => {
      const fetcher = fixedFetcher({});

      await expect(
        new SmartsheetTrackerAdapter(fetcher).fetchTrackedItem({
          connection: {
            provider: "smartsheet",
            profile: { baseUrl: "file:///C:/Users/Wilson/smartsheet-token.txt", repository: "sheet-1" }
          } satisfies TrackerConnection,
          itemId: "row-1"
        })
      ).rejects.toThrow("Smartsheet base URL is not trusted");
      expect(fetcher).not.toHaveBeenCalled();
    });

    it("filters unsafe Smartsheet row links", async () => {
      const fetcher = fixtureFetcher({
        [smartsheetUrl("sheets/sheet-1/rows/row-1", { include: "discussions" })]: {
          id: 1,
          permalink: "javascript:alert(1)",
          cells: smartsheetCells({ "101": "Design checkout" })
        },
        [smartsheetUrl("sheets/sheet-1/rows/row-1/discussions", {
          include: "comments",
          page: "1",
          pageSize: "100"
        })]: {
          data: [],
          pageNumber: 1,
          totalPages: 1
        }
      });

      const item = await new SmartsheetTrackerAdapter(fetcher).fetchTrackedItem({
        connection: smartsheetConnection,
        itemId: "row-1"
      });

      expect(item.links).toEqual([]);
    });
  });

  it.each([
    [
      "Planner nextLink",
      () => new MicrosoftPlannerTrackerAdapter(fixedFetcher({
        value: [{ id: "bucket-12", name: "Sprint 12" }],
        "@odata.nextLink": graphUrl("planner/plans/plan-1/buckets", { $skiptoken: "same" })
      })),
      (adapter: MicrosoftPlannerTrackerAdapter) =>
        adapter.discoverNativeFields({ connection: plannerConnection, projectKey: "plan-1" })
    ],
    [
      "Project nextLink",
      () => new MicrosoftProjectTrackerAdapter(fixedFetcher({
        value: [],
        "@odata.nextLink": projectUrl("EntityDefinitions(LogicalName='msdyn_projecttask')/Attributes", {
          $skiptoken: "same"
        })
      })),
      (adapter: MicrosoftProjectTrackerAdapter) =>
        adapter.discoverNativeFields({ connection: projectConnection })
    ],
    [
      "Airtable offset",
      () => new AirtableTrackerAdapter(fixedFetcher({ records: [{ id: "recA" }], offset: "same" })),
      (adapter: AirtableTrackerAdapter) =>
        adapter.getSprintCoverage({ connection: airtableConnection, linkedItemIds: [], sprintName: "Sprint 12" })
    ],
    [
      "Smartsheet page",
      () => new SmartsheetTrackerAdapter(fixedFetcher({
        rows: [],
        pageNumber: 1,
        totalPages: 999
      })),
      (adapter: SmartsheetTrackerAdapter) =>
        adapter.getSprintCoverage({ connection: smartsheetConnection, linkedItemIds: [], sprintName: "Sprint 12" })
    ]
  ])("caps runaway Grid %s pagination", async (_name, adapterFactory, run) => {
    const adapter = adapterFactory();
    await expect(run(adapter as never)).rejects.toThrow(/provider pagination budget|repeated pagination cursor/);
  });
});

const plannerTaskSelect = [
  "id",
  "title",
  "percentComplete",
  "bucketId",
  "planId",
  "createdDateTime",
  "dueDateTime",
  "completedDateTime",
  "conversationThreadId"
].join(",");

const projectTaskSelect = [
  "msdyn_projecttaskid",
  "msdyn_subject",
  "msdyn_description",
  "msdyn_progress",
  "msdyn_sprintname",
  "_msdyn_project_value"
].join(",");

const projectCoverageSelect = "msdyn_projecttaskid,msdyn_subject,msdyn_sprintname,_msdyn_project_value";

const plannerConnection: TrackerConnection = {
  provider: "microsoft-planner",
  profile: {
    repository: "plan-1",
    token: "graph-token"
  }
};

const projectConnection: TrackerConnection = {
  provider: "microsoft-project",
  profile: {
    baseUrl: "https://org.crm.dynamics.com",
    repository: "project-guid",
    token: "dataverse-token"
  }
};

const airtableConnection: TrackerConnection = {
  provider: "airtable",
  profile: {
    repository: "appBase/tblTasks",
    token: "airtable-token"
  }
};

const smartsheetConnection: TrackerConnection = {
  provider: "smartsheet",
  profile: {
    repository: "sheet-1",
    token: "smartsheet-token"
  },
  fieldMappings: {
    acceptanceCriteria: "104",
    description: "103",
    sprint: "105",
    state: "102",
    title: "101"
  }
};

const graphUrl = (path: string, query: Record<string, string> = {}): string =>
  url("https://graph.microsoft.com/v1.0", path, query);

const projectUrl = (path: string, query: Record<string, string> = {}): string =>
  url("https://org.crm.dynamics.com/api/data/v9.2", path, query);

const airtableUrl = (path: string): string => `https://api.airtable.com/v0/appBase/tblTasks/${path}`;

const airtableListUrl = (query: Record<string, string>): string =>
  url("https://api.airtable.com/v0", "appBase/tblTasks", query);

const smartsheetUrl = (path: string, query: Record<string, string> = {}): string =>
  url("https://api.smartsheet.com/2.0", path, query);

const url = (baseUrl: string, path: string, query: Record<string, string>): string => {
  const params = new URLSearchParams(query);
  const queryString = params.toString();
  return `${baseUrl}/${path}${queryString ? `?${queryString}` : ""}`;
};

const smartsheetCells = (values: Record<string, string>) =>
  Object.entries(values).map(([columnId, displayValue]) => ({
    columnId: Number(columnId),
    displayValue,
    value: displayValue
  }));

const fixtureFetcher = (fixtures: Record<string, unknown>): FetchLike =>
  vi.fn(async (input: string) => {
    if (!(input in fixtures)) {
      throw new Error(`Missing grid provider fixture for ${input}`);
    }

    return {
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => fixtures[input]
    };
  });

const fixedFetcher = (fixture: unknown): FetchLike =>
  vi.fn(async () => ({
    ok: true,
    status: 200,
    statusText: "OK",
    json: async () => fixture
  }));

const statusFetcher = (status: number, statusText: string): FetchLike =>
  vi.fn(async () => ({
    ok: false,
    status,
    statusText,
    json: async () => ({ error: statusText })
  }));
