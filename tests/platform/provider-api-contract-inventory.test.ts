import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  providerApiContractInventory,
  providerApiContractInventoryEntries,
  providersByApiContractStrategy
} from "@core/platform/ProviderApiContractInventory";
import {
  platformProviderCatalog,
  type PlatformProviderKind
} from "@core/platform/TrackerProviderKind";

const readWorkspaceFile = (path: string): string =>
  readFileSync(join(process.cwd(), ...path.split("/")), "utf8");

describe("provider API contract inventory", () => {
  it("classifies every cataloged provider so OpenAPI work is explicit", () => {
    expect(Object.keys(providerApiContractInventory).sort()).toEqual(
      Object.keys(platformProviderCatalog).sort()
    );
  });

  it("keeps the generated Orval target inventory synchronized with local config and files", () => {
    const config = readWorkspaceFile("orval.config.ts");
    const generatedTargets = providerApiContractInventoryEntries.flatMap(
      (entry) => entry.generatedTargets
    );

    expect(generatedTargets.sort()).toEqual([
      "asana-tasks",
      "azure-devops-source-control",
      "azure-devops-work-tracking",
      "bitbucket-issues",
      "bitbucket-source-control",
      "clickup-tasks",
      "confluence-pages",
      "github-issues",
      "github-source-control",
      "gitlab-issues",
      "gitlab-source-control",
      "jira-cloud-issues",
      "jira-data-center-issues",
      "microsoft-planner",
      "smartsheet-sheets"
    ]);

    for (const target of generatedTargets) {
      expect(config).toContain(`"${target}"`);
      expect(existsSync(join(process.cwd(), "src", "generated", "openapi", `${target}.ts`))).toBe(
        true
      );
    }
  });

  it("separates Orval candidates from GraphQL, tenant Swagger, and handwritten REST adapters", () => {
    expect(providersByApiContractStrategy("graphql")).toEqual([
      "linear",
      "monday",
      "monday-dev",
      "zenhub"
    ]);

    expect(providersByApiContractStrategy("tenant-swagger")).toEqual([
      "airtable",
      "jira-align",
      "microsoft-project",
      "servicenow-agile",
      "targetprocess-on-premise"
    ]);

    expect(providersByApiContractStrategy("not-applicable")).toEqual(["none"]);

    expect(providersByApiContractStrategy("orval-ready")).toEqual([
      "asana",
      "azure-devops",
      "azure-devops-server",
      "bitbucket-cloud",
      "bitbucket-data-center",
      "clickup",
      "confluence",
      "github",
      "github-enterprise-cloud",
      "github-enterprise-server",
      "gitlab",
      "gitlab-self-managed",
      "jira-cloud",
      "jira-data-center",
      "microsoft-planner",
      "smartsheet"
    ]);
  });

  it("marks the next Orval rollout candidates without treating every REST provider as generated", () => {
    const nextCandidates = providerApiContractInventoryEntries
      .filter((entry) => entry.generationStatus === "candidate")
      .map((entry) => entry.provider);

    expect(nextCandidates).toEqual([]);

    const handwrittenRestProviders = providersByApiContractStrategy("handwritten-rest");
    expect(handwrittenRestProviders).toContain("notion");
    expect(handwrittenRestProviders).toContain("trello");
    expect(handwrittenRestProviders).toContain("youtrack-cloud");
  });

  it("keeps generated provider DTOs behind Infrastructure-only migration notes", () => {
    const generatedEntries = providerApiContractInventoryEntries.filter(
      (entry) => entry.generatedTargets.length > 0
    );

    generatedEntries.forEach((entry) => {
      expect(entry.nextAction).toMatch(/Infrastructure|adapter|DTO|contract/i);
    });

    const invalidGeneratedEntries: PlatformProviderKind[] = [];
    providerApiContractInventoryEntries.forEach((entry) => {
      if (entry.recommendedTool !== "orval" && entry.generatedTargets.length > 0) {
        invalidGeneratedEntries.push(entry.provider);
      }
    });

    expect(invalidGeneratedEntries).toEqual([]);
  });

  it("routes every Orval-assisted provider through Infrastructure adapters only", () => {
    const adapterImports = {
      "asana-tasks": readWorkspaceFile(
        "src/modules/task-management/Infrastructure/AsanaTrackerAdapter.ts"
      ),
      "azure-devops-source-control": readWorkspaceFile(
        "src/modules/task-management/Infrastructure/AzureDevOpsTrackerAdapter.ts"
      ),
      "azure-devops-work-tracking": readWorkspaceFile(
        "src/modules/task-management/Infrastructure/AzureDevOpsTrackerAdapter.ts"
      ),
      "clickup-tasks": readWorkspaceFile(
        "src/modules/task-management/Infrastructure/TaskToolsTrackerAdapters.ts"
      ),
      "confluence-pages": readWorkspaceFile(
        "src/modules/documentation-management/Infrastructure/DocumentationAdapters.ts"
      ),
      "jira-cloud-issues": readWorkspaceFile(
        "src/modules/task-management/Infrastructure/JiraTrackerAdapters.ts"
      ),
      "jira-data-center-issues": readWorkspaceFile(
        "src/modules/task-management/Infrastructure/JiraTrackerAdapters.ts"
      ),
      "microsoft-planner": readWorkspaceFile(
        "src/modules/task-management/Infrastructure/GridTrackerAdapters.ts"
      ),
      "smartsheet-sheets": readWorkspaceFile(
        "src/modules/task-management/Infrastructure/GridTrackerAdapters.ts"
      )
    };

    Object.entries(adapterImports).forEach(([target, source]) => {
      expect(source).toContain(`@generated/openapi/${target}`);
    });

    [
      "src/modules/task-management/Domain/TrackedItem.ts",
      "src/modules/task-management/Application/TaskHandlers.ts",
      "src/modules/task-management/PublicAPI/messages.ts",
      "src/modules/documentation-management/Domain/DocumentationPorts.ts"
    ].forEach((path) => {
      expect(readWorkspaceFile(path)).not.toContain("@generated/openapi");
    });
  });
});
