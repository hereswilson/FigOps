import type { PlatformProviderKind, PlatformRole } from "./TrackerProviderKind";

export type ProviderLiveTestMode =
  | "public-read"
  | "credentialed-sandbox"
  | "customer-owned-demo"
  | "docs-fixture-only"
  | "not-applicable";

export type ProviderPublicCanaryCoverage =
  | "documentation-read"
  | "full-read"
  | "issue-read-demo"
  | "metadata-only"
  | "none"
  | "source-control-read";

export type ProviderApiSampleMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface ProviderApiDocReference {
  readonly label: string;
  readonly url: string;
}

export interface ProviderApiSampleRequest {
  readonly role: PlatformRole;
  readonly method: ProviderApiSampleMethod;
  readonly path: string;
  readonly docsUrl: string;
  readonly operation: string;
  readonly canRunUnauthenticated?: boolean;
}

export interface ProviderApiSampleProfile {
  readonly provider: PlatformProviderKind;
  readonly officialDocs: readonly ProviderApiDocReference[];
  readonly sampleRequests: readonly ProviderApiSampleRequest[];
  readonly liveTestMode: ProviderLiveTestMode;
  readonly publicCanaryCoverage: ProviderPublicCanaryCoverage;
  readonly notes: readonly string[];
}

const docs = (label: string, url: string): ProviderApiDocReference => ({ label, url });

const sample = (
  role: PlatformRole,
  method: ProviderApiSampleMethod,
  path: string,
  docsUrl: string,
  operation: string,
  canRunUnauthenticated = false
): ProviderApiSampleRequest => ({
  role,
  method,
  path,
  docsUrl,
  operation,
  ...(canRunUnauthenticated ? { canRunUnauthenticated } : {})
});

const profile = (
  provider: PlatformProviderKind,
  officialDocs: readonly ProviderApiDocReference[],
  sampleRequests: readonly ProviderApiSampleRequest[],
  liveTestMode: ProviderLiveTestMode,
  notes: readonly string[],
  publicCanaryCoverage: ProviderPublicCanaryCoverage = "none"
): ProviderApiSampleProfile => ({
  provider,
  officialDocs,
  sampleRequests,
  liveTestMode,
  publicCanaryCoverage,
  notes
});

const githubIssuesDocs = "https://docs.github.com/en/rest/issues/issues";
const githubPullsDocs = "https://docs.github.com/en/rest/pulls/pulls";
const gitlabIssuesDocs = "https://docs.gitlab.com/api/issues/";
const gitlabMergeRequestsDocs = "https://docs.gitlab.com/api/merge_requests/";
const bitbucketCloudDocs = "https://developer.atlassian.com/cloud/bitbucket/rest/intro/";
const bitbucketCloudPullsDocs =
  "https://developer.atlassian.com/cloud/bitbucket/rest/api-group-pullrequests/";
const bitbucketDataCenterPullsDocs =
  "https://developer.atlassian.com/server/bitbucket/rest/v900/api-group-pull-requests/";
const adoSamplesDocs =
  "https://learn.microsoft.com/en-us/azure/devops/integrate/get-started/rest/samples?view=azure-devops";
const adoWorkItemsDocs =
  "https://learn.microsoft.com/en-us/rest/api/azure/devops/wit/work-items?view=azure-devops-rest-7.1";
const jiraCloudDocs = "https://developer.atlassian.com/cloud/jira/platform/rest/v3/intro/";
const jiraDataCenterDocs = "https://developer.atlassian.com/server/jira/platform/rest/latest/";
const mondayDocs = "https://developer.monday.com/api-reference/docs/querying-board-items";
const linearDocs = "https://linear.app/developers/graphql";
const asanaDocs = "https://developers.asana.com/docs/get-a-task";
const trelloDocs = "https://support.atlassian.com/trello/docs/getting-started-with-trello-rest-api/";
const clickUpDocs = "https://developer.clickup.com/reference/gettask";
const notionDocs = "https://developers.notion.com/reference/authentication";
const notionPagesDocs = "https://developers.notion.com/reference/post-page";
const wrikeDocs = "https://developers.wrike.com/overview/?language=en";
const basecampDocs = "https://github.com/basecamp/bc3-api";
const zenhubDocs = "https://developers.zenhub.com/graphql-api-docs/getting-started";
const shortcutDocs = "https://developer.shortcut.com/";
const heightDocs = "https://www.notion.so/height/API-documentation-643aea5bf01742de9232e5971cb4afda";
const productboardDocs = "https://support.productboard.com/hc/en-us/articles/23489122963859-Developer-Portal-API-Documentation";
const productboardFeaturesDocs = "https://www.productboard.com/integrations/features-api/";
const ahaDocs = "https://www.aha.io/api";
const serviceNowDocs = "https://www.servicenow.com/docs/r/api-reference/rest-api-explorer/c_RESTAPI.html";
const jiraAlignDocs =
  "https://support.atlassian.com/jira-align/kb/how-to-use-the-jira-align-rest-api-milestones-endpoints-available-for-work-items-theme-feature-capability-epic/";
const rallyDocs =
  "https://techdocs.broadcom.com/us/en/ca-enterprise-software/agile-development-and-management/rally-platform-ca-agile-central/rally/rest-api.html";
const targetprocessDocs = "https://targetprocess.com/guide/integrations/rest-api/";
const plannerDocs = "https://learn.microsoft.com/en-us/graph/planner-concept-overview";
const plannerTasksDocs =
  "https://learn.microsoft.com/en-us/graph/api/plannerplan-list-tasks?view=graph-rest-1.0";
const dataverseDocs =
  "https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/overview";
const airtableDocs = "https://support.airtable.com/docs/public-rest-api";
const smartsheetDocs = "https://developers.smartsheet.com/api/smartsheet/openapi/sheets/getsheet";
const codaDocs = "https://coda.io/developers";
const confluenceDocs = "https://developer.atlassian.com/cloud/confluence/rest/v2/api-group-page/";
const youTrackDocs = "https://www.jetbrains.com/help/youtrack/devportal/resource-api-issues.html";
const youTrackCustomFieldsDocs =
  "https://www.jetbrains.com/help/youtrack/devportal/api-concept-custom-fields.html";

const gitHubSamples = (basePath = "") => [
  sample(
    "issueTracker",
    "GET",
    `${basePath}/repos/{owner}/{repo}/issues`,
    githubIssuesDocs,
    "List repository issues",
    basePath.length === 0
  ),
  sample(
    "sourceControl",
    "GET",
    `${basePath}/repos/{owner}/{repo}/pulls`,
    githubPullsDocs,
    "List pull requests",
    basePath.length === 0
  )
] as const;

const gitLabSamples = (basePath = "/api/v4", publicRead = false) => [
  sample(
    "issueTracker",
    "GET",
    `${basePath}/projects/{projectIdOrPath}/issues/{issueIid}`,
    gitlabIssuesDocs,
    "Retrieve a project issue",
    publicRead
  ),
  sample(
    "sourceControl",
    "GET",
    `${basePath}/projects/{projectIdOrPath}/merge_requests`,
    gitlabMergeRequestsDocs,
    "List project merge requests",
    publicRead
  )
] as const;

const bitbucketCloudSamples = [
  sample(
    "issueTracker",
    "GET",
    "/2.0/repositories/{workspace}/{repo_slug}/issues/{issue_id}",
    bitbucketCloudDocs,
    "Get an issue"
  ),
  sample(
    "sourceControl",
    "GET",
    "/2.0/repositories/{workspace}/{repo_slug}/pullrequests",
    bitbucketCloudPullsDocs,
    "List pull requests"
  )
] as const;

export const providerApiSampleProfiles: Record<PlatformProviderKind, ProviderApiSampleProfile> = {
  "azure-devops": profile(
    "azure-devops",
    [docs("Azure DevOps REST samples", adoSamplesDocs), docs("Work Items API", adoWorkItemsDocs)],
    [
      sample(
        "issueTracker",
        "GET",
        "/{organization}/{project}/_apis/wit/workitems/{id}?api-version=7.1",
        adoWorkItemsDocs,
        "Get a work item"
      ),
      sample(
        "sourceControl",
        "GET",
        "/{organization}/{project}/_apis/git/repositories/{repositoryId}/pullrequests?api-version=7.1",
        adoSamplesDocs,
        "List repository pull requests"
      )
    ],
    "customer-owned-demo",
    [
      "Use Azure DevOps Demo Generator or a disposable org/project for live tests; docs samples require credentials."
    ]
  ),
  "azure-devops-server": profile(
    "azure-devops-server",
    [docs("Azure DevOps REST samples", adoSamplesDocs), docs("Work Items API", adoWorkItemsDocs)],
    [
      sample(
        "issueTracker",
        "GET",
        "/{collection}/{project}/_apis/wit/workitems/{id}?api-version=7.1",
        adoWorkItemsDocs,
        "Get a work item"
      ),
      sample(
        "sourceControl",
        "GET",
        "/{collection}/{project}/_apis/git/repositories/{repositoryId}/pullrequests?api-version=7.1",
        adoSamplesDocs,
        "List repository pull requests"
      )
    ],
    "customer-owned-demo",
    ["Azure DevOps Server live tests need a customer-owned server or lab VM with test credentials."]
  ),
  "jira-cloud": profile(
    "jira-cloud",
    [docs("Jira Cloud REST API", jiraCloudDocs)],
    [
      sample(
        "issueTracker",
        "GET",
        "/rest/api/3/issue/{issueIdOrKey}",
        jiraCloudDocs,
        "Get issue"
      )
    ],
    "credentialed-sandbox",
    [
      "Use an Atlassian developer or sandbox site for tenant-specific live tests; public Atlassian tracker canaries only prove anonymous issue/search read shape."
    ],
    "issue-read-demo"
  ),
  "jira-data-center": profile(
    "jira-data-center",
    [docs("Jira Data Center REST API", jiraDataCenterDocs)],
    [
      sample(
        "issueTracker",
        "GET",
        "/rest/api/latest/issue/{issueKey}",
        jiraDataCenterDocs,
        "Get issue"
      )
    ],
    "customer-owned-demo",
    ["Jira Data Center live tests need a customer-owned or local demo instance with credentials."]
  ),
  github: profile(
    "github",
    [docs("GitHub Issues REST API", githubIssuesDocs), docs("GitHub Pulls REST API", githubPullsDocs)],
    gitHubSamples(),
    "public-read",
    ["Read-only public repository endpoints can be smoke-tested without credentials under rate limits."],
    "full-read"
  ),
  "github-enterprise-cloud": profile(
    "github-enterprise-cloud",
    [docs("GitHub Issues REST API", githubIssuesDocs), docs("GitHub Pulls REST API", githubPullsDocs)],
    gitHubSamples(),
    "credentialed-sandbox",
    ["Enterprise Cloud tests should target an enterprise-owned sandbox repository with credentials."]
  ),
  "github-enterprise-server": profile(
    "github-enterprise-server",
    [docs("GitHub Issues REST API", githubIssuesDocs), docs("GitHub Pulls REST API", githubPullsDocs)],
    gitHubSamples("/api/v3"),
    "customer-owned-demo",
    ["GitHub Enterprise Server tests need a customer-owned sandbox/demo host and credentials on a manifest-allowed domain."]
  ),
  gitlab: profile(
    "gitlab",
    [docs("GitLab Issues API", gitlabIssuesDocs), docs("GitLab Merge Requests API", gitlabMergeRequestsDocs)],
    gitLabSamples("/api/v4", true),
    "public-read",
    ["Read-only public project endpoints can be smoke-tested without credentials under rate limits."],
    "full-read"
  ),
  "gitlab-self-managed": profile(
    "gitlab-self-managed",
    [docs("GitLab Issues API", gitlabIssuesDocs), docs("GitLab Merge Requests API", gitlabMergeRequestsDocs)],
    gitLabSamples("/api/v4"),
    "customer-owned-demo",
    ["Self-managed GitLab tests need a customer-owned sandbox/demo host and credentials on a manifest-allowed domain."]
  ),
  "bitbucket-cloud": profile(
    "bitbucket-cloud",
    [docs("Bitbucket Cloud REST API", bitbucketCloudDocs)],
    bitbucketCloudSamples,
    "credentialed-sandbox",
    [
      "Use a disposable Bitbucket workspace/repository for credentialed issue checks; public repository and pull request canaries only prove source-control read shape."
    ],
    "source-control-read"
  ),
  "bitbucket-data-center": profile(
    "bitbucket-data-center",
    [docs("Bitbucket Data Center Pull Requests API", bitbucketDataCenterPullsDocs)],
    [
      sample(
        "sourceControl",
        "GET",
        "/rest/api/latest/projects/{projectKey}/repos/{repositorySlug}/pull-requests",
        bitbucketDataCenterPullsDocs,
        "List pull requests"
      )
    ],
    "customer-owned-demo",
    ["Bitbucket Data Center source-control tests need a customer-owned sandbox/demo host and credentials; pair with Jira for issue-tracker live tests."]
  ),
  monday: profile(
    "monday",
    [docs("monday board item query guide", mondayDocs)],
    [
      sample("issueTracker", "POST", "/v2", mondayDocs, "GraphQL boards.items_page query")
    ],
    "credentialed-sandbox",
    ["Use a free developer account or sandbox board; monday sample queries require an API token."]
  ),
  "monday-dev": profile(
    "monday-dev",
    [docs("monday board item query guide", mondayDocs)],
    [
      sample("issueTracker", "POST", "/v2", mondayDocs, "GraphQL boards.items_page query")
    ],
    "credentialed-sandbox",
    ["Use a developer account or monday dev sandbox board; sample queries require credentials."]
  ),
  linear: profile(
    "linear",
    [docs("Linear GraphQL API", linearDocs)],
    [
      sample("issueTracker", "POST", "/graphql", linearDocs, "GraphQL issue query")
    ],
    "credentialed-sandbox",
    ["Linear has API keys and OAuth; live tests should use a sandbox workspace/team."]
  ),
  asana: profile(
    "asana",
    [docs("Asana Get task API", asanaDocs)],
    [
      sample("issueTracker", "GET", "/api/1.0/tasks/{task_gid}", asanaDocs, "Get a task")
    ],
    "credentialed-sandbox",
    ["Asana docs include sample requests, but live tests require a workspace and PAT/OAuth token."]
  ),
  trello: profile(
    "trello",
    [docs("Trello REST API getting started", trelloDocs)],
    [
      sample("issueTracker", "GET", "/1/cards/{id}", trelloDocs, "Get a card")
    ],
    "credentialed-sandbox",
    [
      "Trello card/board live tests require an API key/token tied to a Power-Up and accessible board/card; public metadata canaries only prove unauthenticated API reachability."
    ],
    "metadata-only"
  ),
  clickup: profile(
    "clickup",
    [docs("ClickUp Get Task API", clickUpDocs)],
    [
      sample("issueTracker", "GET", "/api/v2/task/{task_id}", clickUpDocs, "Get task")
    ],
    "credentialed-sandbox",
    ["ClickUp Try It samples require credentials and a workspace/list/task."]
  ),
  notion: profile(
    "notion",
    [docs("Notion authentication", notionDocs), docs("Notion create page", notionPagesDocs)],
    [
      sample(
        "issueTracker",
        "POST",
        "/v1/data_sources/{data_source_id}/query",
        notionDocs,
        "Query data source rows"
      ),
      sample("documentation", "POST", "/v1/pages", notionPagesDocs, "Create page")
    ],
    "credentialed-sandbox",
    ["Notion requires an integration token and explicitly shared pages/data sources for live tests."]
  ),
  wrike: profile(
    "wrike",
    [docs("Wrike API overview", wrikeDocs)],
    [
      sample("issueTracker", "GET", "/api/v4/tasks/{taskId}", wrikeDocs, "Get task")
    ],
    "credentialed-sandbox",
    ["Wrike live tests need an account token and a sandbox folder/project/task."]
  ),
  basecamp: profile(
    "basecamp",
    [docs("Basecamp API docs", basecampDocs)],
    [
      sample(
        "issueTracker",
        "GET",
        "/buckets/{bucketId}/todos/{todoId}.json",
        basecampDocs,
        "Get a to-do"
      )
    ],
    "credentialed-sandbox",
    ["Basecamp examples require an account/project and OAuth credentials."]
  ),
  zenhub: profile(
    "zenhub",
    [docs("Zenhub GraphQL getting started", zenhubDocs)],
    [
      sample("issueTracker", "POST", "/graphql", zenhubDocs, "GraphQL issueByInfo query")
    ],
    "credentialed-sandbox",
    ["Zenhub GraphQL requires a personal API key and GitHub repository/workspace identifiers."]
  ),
  shortcut: profile(
    "shortcut",
    [docs("Shortcut REST API", shortcutDocs)],
    [
      sample(
        "issueTracker",
        "GET",
        "/api/v3/stories/{story-public-id}",
        shortcutDocs,
        "Get story"
      )
    ],
    "credentialed-sandbox",
    ["Shortcut samples require a workspace token and sandbox story identifiers."]
  ),
  height: profile(
    "height",
    [docs("Height API documentation", heightDocs)],
    [
      sample("issueTracker", "GET", "/tasks/{id}", heightDocs, "Get task")
    ],
    "docs-fixture-only",
    ["Height public docs are not cleanly indexable; use documented sample shapes as fixtures unless a sandbox workspace is provided."]
  ),
  "youtrack-cloud": profile(
    "youtrack-cloud",
    [docs("YouTrack Issues API", youTrackDocs), docs("YouTrack custom fields", youTrackCustomFieldsDocs)],
    [
      sample(
        "issueTracker",
        "GET",
        "/api/issues/{issueIdOrReadable}?fields=idReadable,summary,customFields(name,value(name))",
        youTrackDocs,
        "Get issue"
      )
    ],
    "credentialed-sandbox",
    [
      "YouTrack Cloud tenant tests need a sandbox project and token; JetBrains public tracker canaries only prove anonymous issue read shape."
    ],
    "issue-read-demo"
  ),
  "youtrack-server": profile(
    "youtrack-server",
    [docs("YouTrack Issues API", youTrackDocs), docs("YouTrack custom fields", youTrackCustomFieldsDocs)],
    [
      sample(
        "issueTracker",
        "GET",
        "/api/issues/{issueIdOrReadable}?fields=idReadable,summary,customFields(name,value(name))",
        youTrackDocs,
        "Get issue"
      )
    ],
    "customer-owned-demo",
    ["YouTrack Server tests need a customer-owned sandbox/demo host and credentials on a manifest-allowed domain."]
  ),
  productboard: profile(
    "productboard",
    [docs("Productboard developer portal", productboardDocs), docs("Productboard Features API", productboardFeaturesDocs)],
    [
      sample("issueTracker", "GET", "/features/{featureId}", productboardFeaturesDocs, "Get feature")
    ],
    "credentialed-sandbox",
    ["Productboard live tests require a workspace developer token and sandbox feature data."]
  ),
  "aha-roadmaps": profile(
    "aha-roadmaps",
    [docs("Aha! REST API", ahaDocs)],
    [
      sample("issueTracker", "GET", "/api/v1/features/{featureReference}", ahaDocs, "Get feature")
    ],
    "credentialed-sandbox",
    ["Aha! sample endpoints are account-domain specific and require OAuth or bearer-token credentials."]
  ),
  "servicenow-agile": profile(
    "servicenow-agile",
    [docs("ServiceNow REST APIs", serviceNowDocs)],
    [
      sample(
        "issueTracker",
        "GET",
        "/api/now/table/rm_story/{sys_id}",
        serviceNowDocs,
        "Get Agile story through Table API"
      )
    ],
    "customer-owned-demo",
    ["ServiceNow live tests need a developer/customer sandbox instance with credentials and ACLs allowing table reads."]
  ),
  "jira-align": profile(
    "jira-align",
    [docs("Jira Align REST API guidance", jiraAlignDocs)],
    [
      sample(
        "issueTracker",
        "GET",
        "/rest/align/api/2/Stories/{id}",
        jiraAlignDocs,
        "Get story"
      )
    ],
    "customer-owned-demo",
    ["Jira Align exposes Swagger per tenant; use a customer sandbox or docs-derived fixtures."]
  ),
  rally: profile(
    "rally",
    [docs("Rally REST API", rallyDocs)],
    [
      sample(
        "issueTracker",
        "GET",
        "/slm/webservice/v2.0/hierarchicalrequirement/{objectId}",
        rallyDocs,
        "Get user story"
      )
    ],
    "credentialed-sandbox",
    ["Rally live tests need an API key and sandbox workspace/project."]
  ),
  "targetprocess-cloud": profile(
    "targetprocess-cloud",
    [docs("Targetprocess REST API", targetprocessDocs)],
    [
      sample("issueTracker", "GET", "/api/v1/UserStories/{id}", targetprocessDocs, "Get user story")
    ],
    "credentialed-sandbox",
    ["Targetprocess Cloud sample endpoints are account-specific and require credentials."]
  ),
  "targetprocess-on-premise": profile(
    "targetprocess-on-premise",
    [docs("Targetprocess REST API", targetprocessDocs)],
    [
      sample("issueTracker", "GET", "/api/v1/UserStories/{id}", targetprocessDocs, "Get user story")
    ],
    "customer-owned-demo",
    ["Targetprocess On-Premise tests need a customer-owned sandbox/demo host and credentials on a manifest-allowed domain."]
  ),
  "microsoft-planner": profile(
    "microsoft-planner",
    [docs("Microsoft Graph Planner overview", plannerDocs), docs("List Planner tasks", plannerTasksDocs)],
    [
      sample(
        "issueTracker",
        "GET",
        "/v1.0/planner/plans/{plan-id}/tasks",
        plannerTasksDocs,
        "List tasks in a plan"
      )
    ],
    "credentialed-sandbox",
    ["Planner live tests require Microsoft Graph delegated or application permissions in a test tenant."]
  ),
  "microsoft-project": profile(
    "microsoft-project",
    [docs("Dataverse Web API", dataverseDocs)],
    [
      sample(
        "issueTracker",
        "GET",
        "/api/data/v9.2/msdyn_projecttasks({projectTaskId})",
        dataverseDocs,
        "Retrieve Project task row"
      )
    ],
    "credentialed-sandbox",
    ["Project for the web data is tenant Dataverse data; live tests need a licensed test tenant."]
  ),
  airtable: profile(
    "airtable",
    [docs("Airtable Web API", airtableDocs)],
    [
      sample("issueTracker", "GET", "/v0/{baseId}/{tableName}", airtableDocs, "List records")
    ],
    "credentialed-sandbox",
    ["Airtable docs include sample record endpoints, but live tests need a base/table token."]
  ),
  smartsheet: profile(
    "smartsheet",
    [docs("Smartsheet Get Sheet API", smartsheetDocs)],
    [
      sample("issueTracker", "GET", "/2.0/sheets/{sheetId}", smartsheetDocs, "Get sheet")
    ],
    "credentialed-sandbox",
    ["Smartsheet live tests need a Business/Enterprise account token and sandbox sheet."]
  ),
  coda: profile(
    "coda",
    [docs("Coda API rows and pages", codaDocs)],
    [
      sample(
        "issueTracker",
        "GET",
        "/apis/v1/docs/{docId}/tables/{tableId}/rows",
        codaDocs,
        "List table rows"
      ),
      sample("documentation", "POST", "/apis/v1/docs/{docId}/pages", codaDocs, "Create page")
    ],
    "credentialed-sandbox",
    ["Coda live tests need an API token and sandbox doc/table/page identifiers."]
  ),
  confluence: profile(
    "confluence",
    [docs("Confluence Cloud REST API v2 pages", confluenceDocs)],
    [
      sample("documentation", "GET", "/wiki/api/v2/pages", confluenceDocs, "Get pages")
    ],
    "credentialed-sandbox",
    [
      "Confluence Cloud tenant tests require an Atlassian site and page/space permissions; public Atlassian documentation canaries only prove content read shape."
    ],
    "documentation-read"
  ),
  none: profile(
    "none",
    [],
    [],
    "not-applicable",
    ["No external provider is configured, so no sample endpoint applies."]
  )
};

export const providersForLiveReadSmokeTests = (): readonly PlatformProviderKind[] =>
  (Object.keys(providerApiSampleProfiles) as PlatformProviderKind[])
    .filter((provider) => providerApiSampleProfiles[provider].liveTestMode === "public-read")
    .sort();

export const providersForPublicCanarySmokeTests = (): readonly PlatformProviderKind[] =>
  (Object.keys(providerApiSampleProfiles) as PlatformProviderKind[])
    .filter((provider) => providerApiSampleProfiles[provider].publicCanaryCoverage !== "none")
    .sort();
