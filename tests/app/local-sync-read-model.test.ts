import { describe, expect, it } from "vitest";
import { buildLocalSyncReadModel } from "@app/localSyncReadModel";

describe("local sync read model", () => {
  it("summarizes pending sync, stale data, and degraded providers as open-plugin sync work", () => {
    expect(
      buildLocalSyncReadModel({
        degradedProviders: [
          {
            capability: "Comments",
            detail: "Token scope is missing write access.",
            providerLabel: "Azure DevOps"
          }
        ],
        staleData: [
          {
            ageMs: 15 * 60 * 1000,
            label: "ADO-42",
            providerLabel: "Azure DevOps"
          }
        ],
        queuedWrites: [
          { kind: "comment", label: "ADO-42" },
          { kind: "design-spec", label: "ADO-43" }
        ]
      })
    ).toEqual({
      badges: [
        { label: "2 pending sync items", tone: "warning" },
        { label: "1 stale item", tone: "status" },
        { label: "1 degraded provider", tone: "warning" }
      ],
      hasLocalSyncWork: true,
      notices: [
        "Open FigOps to replay 2 pending sync items.",
        "ADO-42 is showing last-known Azure DevOps data from 15m ago.",
        "Azure DevOps Comments is degraded: Token scope is missing write access."
      ],
      summary:
        "Open FigOps to sync pending local work, refresh stale provider data, and review degraded providers."
    });
  });

  it("stays quiet when there is no local sync work", () => {
    expect(buildLocalSyncReadModel({})).toEqual({
      badges: [],
      hasLocalSyncWork: false,
      notices: [],
      summary: "Local provider data is current."
    });
  });

  it("caps notice lists so provider failures cannot flood the plugin panel", () => {
    const model = buildLocalSyncReadModel({
      maxNotices: 3,
      queuedWrites: Array.from({ length: 8 }, (_, index) => ({
        kind: "comment" as const,
        label: `ADO-${index}`
      })),
      staleData: Array.from({ length: 4 }, (_, index) => ({
        ageMs: index * 60_000,
        label: `Issue ${index}`,
        providerLabel: "Jira"
      })),
      degradedProviders: Array.from({ length: 4 }, (_, index) => ({
        capability: "Pull requests",
        detail: `Failure ${index}`,
        providerLabel: `GitHub ${index}`
      }))
    });

    expect(model.notices).toHaveLength(3);
    expect(model.notices.at(-1)).toBe("7 more local sync notices are hidden.");
  });

  it("shortens long provider-supplied notice values before they reach the compact plugin panel", () => {
    const model = buildLocalSyncReadModel({
      degradedProviders: [
        {
          capability: "Comments",
          detail: `${"token scope diagnostic ".repeat(20)}still failing`,
          providerLabel: `${"Enterprise Azure DevOps Collection ".repeat(10)}West`
        }
      ],
      staleData: [
        {
          ageMs: 90_000,
          label: `${"Very long work item title ".repeat(10)}ADO-42`,
          providerLabel: `${"Jira Data Center ".repeat(10)}Main`
        }
      ]
    });

    expect(model.notices).toHaveLength(2);
    expect(model.notices.every((notice) => notice.length <= 280)).toBe(true);
    expect(model.notices.join("\n")).toContain("...");
    expect(model.notices.join("\n")).not.toContain("still failing");
    expect(model.notices.join("\n")).not.toContain("ADO-42");
    expect(model.notices[0]).toContain("is showing last-known");
    expect(model.notices[1]).toContain("Comments is degraded");
  });
});
