import type { PlatformProviderKind } from "./TrackerProviderKind";

export type ProviderApiContractStrategy =
  | "orval-ready"
  | "graphql"
  | "tenant-swagger"
  | "handwritten-rest"
  | "not-applicable";

type ProviderApiGenerationStatus =
  | "generated"
  | "shares-generated"
  | "candidate"
  | "not-recommended"
  | "not-applicable";

type ProviderApiContractSource =
  | "focused-local-openapi"
  | "official-static-openapi"
  | "official-partial-openapi"
  | "official-graphql"
  | "tenant-or-instance-openapi"
  | "official-rest-docs"
  | "none";

type ProviderApiRecommendedTool =
  | "orval"
  | "gql.tada"
  | "effect-schema-rest"
  | "tenant-specific-openapi"
  | "none";

export interface ProviderApiContractInventoryEntry {
  readonly provider: PlatformProviderKind;
  readonly strategy: ProviderApiContractStrategy;
  readonly generationStatus: ProviderApiGenerationStatus;
  readonly recommendedTool: ProviderApiRecommendedTool;
  readonly source: ProviderApiContractSource;
  readonly generatedTargets: readonly string[];
  readonly sharesGeneratedTargetsWith?: PlatformProviderKind;
  readonly nextAction: string;
  readonly notes: readonly string[];
}

const generated = (
  provider: PlatformProviderKind,
  generatedTargets: readonly string[],
  notes: readonly string[]
): ProviderApiContractInventoryEntry => ({
  provider,
  strategy: "orval-ready",
  generationStatus: "generated",
  recommendedTool: "orval",
  source: "focused-local-openapi",
  generatedTargets,
  nextAction:
    "Keep generated DTOs and URL helpers behind Infrastructure adapters; compare focused contracts against official provider OpenAPI or REST docs before deepening.",
  notes
});

const sharesGenerated = (
  provider: PlatformProviderKind,
  sharesGeneratedTargetsWith: PlatformProviderKind,
  notes: readonly string[]
): ProviderApiContractInventoryEntry => ({
  provider,
  strategy: "orval-ready",
  generationStatus: "shares-generated",
  recommendedTool: "orval",
  source: "focused-local-openapi",
  generatedTargets: [],
  sharesGeneratedTargetsWith,
  nextAction:
    "Reuse the family Infrastructure adapter and generated DTO contract; verify configured base URL differences with provider-specific tests.",
  notes
});

const graphql = (
  provider: PlatformProviderKind,
  notes: readonly string[]
): ProviderApiContractInventoryEntry => ({
  provider,
  strategy: "graphql",
  generationStatus: "not-recommended",
  recommendedTool: "gql.tada",
  source: "official-graphql",
  generatedTargets: [],
  nextAction:
    "Keep provider documents in Infrastructure GraphQL modules with gql.tada typing and schema-decoded adapter responses.",
  notes
});

const tenantSwagger = (
  provider: PlatformProviderKind,
  notes: readonly string[]
): ProviderApiContractInventoryEntry => ({
  provider,
  strategy: "tenant-swagger",
  generationStatus: "not-recommended",
  recommendedTool: "tenant-specific-openapi",
  source: "tenant-or-instance-openapi",
  generatedTargets: [],
  nextAction:
    "Do not add a static Orval target yet; keep handwritten adapter DTOs until a tenant-specific generation workflow exists.",
  notes
});

const handwrittenRest = (
  provider: PlatformProviderKind,
  notes: readonly string[]
): ProviderApiContractInventoryEntry => ({
  provider,
  strategy: "handwritten-rest",
  generationStatus: "not-recommended",
  recommendedTool: "effect-schema-rest",
  source: "official-rest-docs",
  generatedTargets: [],
  nextAction:
    "Keep the current Effect-backed REST adapter shape with narrow schema DTOs unless an official static OpenAPI contract is adopted.",
  notes
});

const notApplicable = (provider: PlatformProviderKind): ProviderApiContractInventoryEntry => ({
  provider,
  strategy: "not-applicable",
  generationStatus: "not-applicable",
  recommendedTool: "none",
  source: "none",
  generatedTargets: [],
  nextAction: "No provider API contract applies.",
  notes: ["No external provider is configured."]
});

export const providerApiContractInventory: Record<
  PlatformProviderKind,
  ProviderApiContractInventoryEntry
> = {
  "azure-devops": generated(
    "azure-devops",
    ["azure-devops-work-tracking", "azure-devops-source-control"],
    ["Azure DevOps has stable versioned REST docs; use focused local contracts to avoid importing the full platform surface."]
  ),
  "azure-devops-server": sharesGenerated(
    "azure-devops-server",
    "azure-devops",
    ["Azure DevOps Server shares most REST shapes but has collection/version differences that should remain adapter-owned."]
  ),
  "jira-cloud": generated(
    "jira-cloud",
    ["jira-cloud-issues"],
    ["Atlassian publishes OpenAPI-backed Jira Cloud REST references; keep generated DTOs behind Jira Infrastructure adapters."]
  ),
  "jira-data-center": generated(
    "jira-data-center",
    ["jira-data-center-issues"],
    ["Atlassian Data Center REST references expose OpenAPI, but customer version skew should stay visible in tests."]
  ),
  github: generated(
    "github",
    ["github-issues", "github-source-control"],
    ["Current generated contracts cover issue reads/comments and source-control feed metadata through focused local OpenAPI."]
  ),
  "github-enterprise-cloud": sharesGenerated(
    "github-enterprise-cloud",
    "github",
    ["Enterprise Cloud shares the GitHub generated DTO shape; the adapter owns enterprise base URL behavior."]
  ),
  "github-enterprise-server": sharesGenerated(
    "github-enterprise-server",
    "github",
    ["Enterprise Server shares the GitHub generated DTO shape; the adapter owns `/api/v3` base URL behavior."]
  ),
  gitlab: generated(
    "gitlab",
    ["gitlab-issues", "gitlab-source-control"],
    ["Current generated contracts cover issue notes/comments and merge-request/commit/branch metadata through focused local OpenAPI."]
  ),
  "gitlab-self-managed": sharesGenerated(
    "gitlab-self-managed",
    "gitlab",
    ["Self-managed GitLab shares the generated DTO shape; the adapter owns configured host and `/api/v4` behavior."]
  ),
  "bitbucket-cloud": generated(
    "bitbucket-cloud",
    ["bitbucket-issues", "bitbucket-source-control"],
    ["Current generated contracts cover Bitbucket Cloud issues, pull requests, commits, branches, and metadata lists."]
  ),
  "bitbucket-data-center": sharesGenerated(
    "bitbucket-data-center",
    "bitbucket-cloud",
    ["The current Bitbucket source-control target includes Data Center pull request, commit, and branch paths."]
  ),
  monday: graphql(
    "monday",
    ["monday.com is GraphQL-first for the adapter surface FigOps uses, so gql.tada is the better fit than Orval."]
  ),
  "monday-dev": graphql(
    "monday-dev",
    ["monday dev shares the monday GraphQL document strategy and provider-specific board/workspace settings."]
  ),
  linear: graphql(
    "linear",
    ["Linear is GraphQL-first and already uses gql.tada-backed Infrastructure documents."]
  ),
  asana: generated(
    "asana",
    ["asana-tasks"],
    ["Asana maintains an official OpenAPI description; generate only the task/project surface FigOps uses."]
  ),
  trello: handwrittenRest(
    "trello",
    ["Trello has stable REST docs, but the current narrow card/action/custom-field adapter is small enough to keep handwritten."]
  ),
  clickup: generated(
    "clickup",
    ["clickup-tasks"],
    ["ClickUp publishes raw OpenAPI specs for public API versions; generated clients should stay adapter-private."]
  ),
  notion: handwrittenRest(
    "notion",
    ["Notion's API surface is highly block/property-shape driven; keep narrow schema DTOs until a static contract adds clear value."]
  ),
  wrike: handwrittenRest(
    "wrike",
    ["Wrike REST calls are currently narrow task/folder reads; no static OpenAPI target is planned yet."]
  ),
  basecamp: handwrittenRest(
    "basecamp",
    ["Basecamp's GitHub-hosted REST docs are straightforward enough for narrow handwritten DTOs."]
  ),
  zenhub: graphql(
    "zenhub",
    ["Zenhub uses GraphQL for the implemented issue and workspace metadata surface."]
  ),
  shortcut: handwrittenRest(
    "shortcut",
    ["Shortcut REST docs are stable, but the current story/comment/list surface is narrow and remains handwritten."]
  ),
  height: handwrittenRest(
    "height",
    ["Height docs are not cleanly machine-readable in this repo; keep docs-derived fixtures and handwritten schema DTOs."]
  ),
  "youtrack-cloud": handwrittenRest(
    "youtrack-cloud",
    ["YouTrack's field-projection REST shape is better represented by narrow adapter DTOs for now."]
  ),
  "youtrack-server": handwrittenRest(
    "youtrack-server",
    ["YouTrack Server shares the field-projection REST adapter strategy with Cloud while preserving base URL differences."]
  ),
  productboard: handwrittenRest(
    "productboard",
    ["Productboard adapter calls are narrow feature/customer-facing endpoints; keep handwritten DTOs until official static OpenAPI is verified."]
  ),
  "aha-roadmaps": handwrittenRest(
    "aha-roadmaps",
    ["Aha! account-domain REST endpoints stay handwritten until a static generated contract is worth the weight."]
  ),
  "servicenow-agile": tenantSwagger(
    "servicenow-agile",
    ["ServiceNow REST API Explorer is instance-aware; generated clients need a tenant-specific workflow and ACL context."]
  ),
  "jira-align": tenantSwagger(
    "jira-align",
    ["Jira Align exposes Swagger per tenant, so a static repo-wide Orval target would hide customer-version differences."]
  ),
  rally: handwrittenRest(
    "rally",
    ["Rally WSAPI reads are narrow and versioned; use handwritten schema DTOs unless an official static spec is adopted."]
  ),
  "targetprocess-cloud": handwrittenRest(
    "targetprocess-cloud",
    ["Targetprocess Cloud REST reads are narrow enough for handwritten DTOs in the current plugin-only adapter."]
  ),
  "targetprocess-on-premise": tenantSwagger(
    "targetprocess-on-premise",
    ["On-premise Targetprocess should be treated as instance/version-specific before any generated client is introduced."]
  ),
  "microsoft-planner": generated(
    "microsoft-planner",
    ["microsoft-planner"],
    ["Microsoft Planner uses Microsoft Graph; avoid generating the full Graph surface by keeping focused local contracts."]
  ),
  "microsoft-project": tenantSwagger(
    "microsoft-project",
    ["Project for the web uses tenant Dataverse/OData metadata, so generation should be tenant-aware rather than static."]
  ),
  airtable: tenantSwagger(
    "airtable",
    ["Airtable schema and API docs are base-specific, so generated contracts should come from explicit base metadata later."]
  ),
  smartsheet: generated(
    "smartsheet",
    ["smartsheet-sheets"],
    ["Smartsheet publishes an OpenAPI reference; keep generation focused on the grid/work-management surface FigOps uses."]
  ),
  coda: handwrittenRest(
    "coda",
    ["Coda rows/pages calls remain narrow and handwritten until a static OpenAPI source is verified."]
  ),
  confluence: generated(
    "confluence",
    ["confluence-pages"],
    ["Confluence Cloud REST v2 docs expose OpenAPI; generated DTOs should remain in documentation Infrastructure adapters."]
  ),
  none: notApplicable("none")
};

export const providerApiContractInventoryEntries: readonly ProviderApiContractInventoryEntry[] =
  Object.values(providerApiContractInventory).sort((left, right) =>
    left.provider.localeCompare(right.provider)
  );

export const providersByApiContractStrategy = (
  strategy: ProviderApiContractStrategy
): readonly PlatformProviderKind[] =>
  providerApiContractInventoryEntries.reduce<PlatformProviderKind[]>((providers, entry) => {
    if (entry.strategy === strategy) {
      providers.push(entry.provider);
    }

    return providers;
  }, []);
