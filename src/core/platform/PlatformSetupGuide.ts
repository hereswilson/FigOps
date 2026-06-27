import type { PlatformProviderKind } from "./TrackerProviderKind";

export interface PlatformSetupGuide {
  readonly baseUrlPlaceholder?: string;
  readonly workspacePlaceholder?: string;
  readonly projectPlaceholder?: string;
  readonly repositoryPlaceholder: string;
  readonly usernamePlaceholder?: string;
  readonly tokenLabel: string;
  readonly manifestDomain?: string;
  readonly notes: readonly string[];
}

const cloudIssueTracker = (
  repositoryPlaceholder: string,
  manifestDomain: string,
  notes: readonly string[] = []
): PlatformSetupGuide => ({
  repositoryPlaceholder,
  tokenLabel: "Token / API Key",
  manifestDomain,
  notes
});

const selfHosted = (
  baseUrlPlaceholder: string,
  repositoryPlaceholder: string,
  manifestDomain: string,
  notes: readonly string[] = []
): PlatformSetupGuide => ({
  baseUrlPlaceholder,
  repositoryPlaceholder,
  tokenLabel: "Token / API Key",
  manifestDomain,
  notes
});

export const platformSetupGuides: Record<PlatformProviderKind, PlatformSetupGuide> = {
  "azure-devops": {
    workspacePlaceholder: "contoso",
    projectPlaceholder: "Web",
    repositoryPlaceholder: "repository-id",
    tokenLabel: "ADO PAT",
    manifestDomain: "https://dev.azure.com",
    notes: ["Use Work Items read/write and Code read scopes for the current build."]
  },
  "azure-devops-server": selfHosted(
    "https://ado.company.test/tfs",
    "repository-id",
    "https://ado.company.test",
    ["Configure collection and project in the dedicated Azure DevOps Server fields."]
  ),
  "jira-cloud": {
    baseUrlPlaceholder: "https://company.atlassian.net",
    projectPlaceholder: "WEB",
    repositoryPlaceholder: "not required",
    usernamePlaceholder: "designer@company.test",
    tokenLabel: "Jira API Token",
    manifestDomain: "https://*.atlassian.net",
    notes: ["Jira development metadata may require marketplace/app-style integration later."]
  },
  "jira-data-center": selfHosted(
    "https://jira.company.test",
    "not required",
    "https://jira.company.test",
    ["Use a Data Center token with issue read/comment permissions."]
  ),
  github: cloudIssueTracker("figops/app", "https://api.github.com", [
    "GitHub Issues and source-control metadata are implemented."
  ]),
  "github-enterprise-cloud": cloudIssueTracker("figops/app", "https://api.github.com", [
    "GitHub Enterprise Cloud issues and source-control metadata use the GitHub REST shape."
  ]),
  "github-enterprise-server": selfHosted(
    "https://github.company.test/api/v3",
    "figops/app",
    "https://github.company.test",
    ["Base URL should include /api/v3 for GitHub Enterprise Server issues and source control."]
  ),
  gitlab: cloudIssueTracker("figops/app or 12345", "https://gitlab.com", [
    "GitLab Issues and source-control metadata are implemented."
  ]),
  "gitlab-self-managed": selfHosted(
    "https://gitlab.company.test",
    "figops/app or 12345",
    "https://gitlab.company.test",
    ["Base URL can be the GitLab host; /api/v4 is added by the issue and source-control adapters."]
  ),
  "bitbucket-cloud": cloudIssueTracker("workspace/repository", "https://api.bitbucket.org", [
    "Bitbucket Cloud Issues and source-control metadata are implemented."
  ]),
  "bitbucket-data-center": selfHosted(
    "https://bitbucket.company.test",
    "project/repository",
    "https://bitbucket.company.test",
    ["Bitbucket Data Center source-control metadata is implemented; native issue tracking is not marked as a supported platform capability."]
  ),
  monday: cloudIssueTracker("board-id", "https://api.monday.com", [
    "Item reads, group-based sprint coverage, and update/comment writes are implemented."
  ]),
  "monday-dev": cloudIssueTracker("board-id", "https://api.monday.com", [
    "Uses the monday.com GraphQL adapter for item reads, group coverage, and updates."
  ]),
  linear: cloudIssueTracker("team-key", "https://api.linear.app", [
    "Issue reads, sprint coverage by cycle name, and comment writes are implemented."
  ]),
  asana: cloudIssueTracker("project-gid", "https://app.asana.com", [
    "Task reads, project-section sprint coverage, and comment writes are implemented."
  ]),
  trello: cloudIssueTracker("list-id", "https://api.trello.com", [
    "Card reads, list-based coverage, and comment action writes are implemented."
  ]),
  clickup: cloudIssueTracker("list-id", "https://api.clickup.com", [
    "Task reads, list-based coverage, and task comment writes are implemented."
  ]),
  notion: cloudIssueTracker("database-id", "https://api.notion.com", [
    "Can be used as issue tracking or documentation target in the catalog."
  ]),
  wrike: cloudIssueTracker("folder-or-project-id", "https://www.wrike.com"),
  basecamp: cloudIssueTracker("account/project-id", "https://3.basecampapi.com"),
  zenhub: {
    workspacePlaceholder: "workspace-id",
    repositoryPlaceholder: "123456",
    tokenLabel: "Zenhub Personal API Key",
    manifestDomain: "https://api.zenhub.com",
    notes: [
      "Zenhub reads require a workspace ID plus the numeric GitHub repository ID used by Zenhub GraphQL.",
      "Live comments are not marked implemented until an official comment mutation is verified."
    ]
  },
  shortcut: cloudIssueTracker("workspace-id", "https://api.app.shortcut.com"),
  height: cloudIssueTracker("workspace-id", "https://api.height.app"),
  "youtrack-cloud": {
    baseUrlPlaceholder: "https://figops.youtrack.cloud",
    projectPlaceholder: "WEB",
    repositoryPlaceholder: "not required",
    tokenLabel: "YouTrack Permanent Token",
    manifestDomain: "https://*.youtrack.cloud",
    notes: [
      "Base URL can be the YouTrack service URL; issue reads, search coverage, and comments use /api."
    ]
  },
  "youtrack-server": selfHosted(
    "https://youtrack.company.test",
    "not required",
    "https://youtrack.company.test",
    ["Use a permanent token with issue read and create-comment permissions."]
  ),
  productboard: cloudIssueTracker("workspace/features", "https://api.productboard.com"),
  "aha-roadmaps": cloudIssueTracker("workspace/product", "https://*.aha.io"),
  "servicenow-agile": cloudIssueTracker("instance/table", "https://*.service-now.com"),
  "jira-align": cloudIssueTracker("program/team", "https://*.jiraalign.com"),
  rally: cloudIssueTracker("workspace/project", "https://rally1.rallydev.com"),
  "targetprocess-cloud": cloudIssueTracker("account/project", "https://*.tpondemand.com"),
  "targetprocess-on-premise": selfHosted(
    "https://targetprocess.company.test",
    "project-id",
    "https://targetprocess.company.test"
  ),
  "microsoft-planner": cloudIssueTracker("plan-id", "https://graph.microsoft.com"),
  "microsoft-project": cloudIssueTracker("project-id", "https://graph.microsoft.com"),
  airtable: cloudIssueTracker("base/table", "https://api.airtable.com"),
  smartsheet: cloudIssueTracker("sheet-id", "https://api.smartsheet.com"),
  coda: cloudIssueTracker("doc/table", "https://coda.io"),
  confluence: cloudIssueTracker("space/page", "https://*.atlassian.net", [
    "Documentation publishing target; live publishing is future work."
  ]),
  none: {
    repositoryPlaceholder: "not required",
    tokenLabel: "not required",
    notes: ["No external source-control provider will be queried."]
  }
};
