import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

interface PackageJson {
  readonly dependencies?: Record<string, string>;
  readonly devDependencies?: Record<string, string>;
  readonly scripts?: Record<string, string>;
}

const readPackageJson = (): PackageJson =>
  JSON.parse(readFileSync(join(process.cwd(), "package.json"), "utf8")) as PackageJson;

const readWorkspaceFile = (path: string): string =>
  readFileSync(join(process.cwd(), ...path.split("/")), "utf8");

describe("typesafe tooling policy", () => {
  it("adds runtime-safe typesafe helpers where production code may import them", () => {
    const packageJson = readPackageJson();

    expect(packageJson.dependencies).toEqual(
      expect.objectContaining({
        "gql.tada": expect.any(String),
        "ts-pattern": expect.any(String),
        "typeid-js": expect.any(String),
        valibot: expect.any(String)
      })
    );
  });

  it("keeps generators and type-only utilities in devDependencies", () => {
    const packageJson = readPackageJson();

    expect(packageJson.devDependencies).toEqual(
      expect.objectContaining({
        orval: expect.any(String),
        "type-fest": expect.any(String)
      })
    );
    expect(packageJson.dependencies).not.toHaveProperty("orval");
    expect(packageJson.dependencies).not.toHaveProperty("type-fest");
  });

  it("pins the typesafe tooling versions exactly", () => {
    const packageJson = readPackageJson();
    const versions = [
      packageJson.dependencies?.["gql.tada"],
      packageJson.dependencies?.["ts-pattern"],
      packageJson.dependencies?.["typeid-js"],
      packageJson.dependencies?.valibot,
      packageJson.devDependencies?.orval,
      packageJson.devDependencies?.["type-fest"]
    ];

    expect(versions).toEqual([
      expect.stringMatching(/^\d+\.\d+\.\d+/),
      expect.stringMatching(/^\d+\.\d+\.\d+/),
      expect.stringMatching(/^\d+\.\d+\.\d+/),
      expect.stringMatching(/^\d+\.\d+\.\d+/),
      expect.stringMatching(/^\d+\.\d+\.\d+/),
      expect.stringMatching(/^\d+\.\d+\.\d+/)
    ]);
    versions.forEach((version) => {
      expect(version).not.toMatch(/^[~^]/);
    });
  });

  it("documents when each typesafe candidate should be used in FigOps", () => {
    const docs = readFileSync(join(process.cwd(), "docs", "typesafe-tooling.md"), "utf8");

    [
      "TS-Pattern",
      "typeid-js",
      "Orval",
      "gql.tada",
      "Valibot",
      "type-fest",
      "awesome-typesafe"
    ].forEach((toolName) => {
      expect(docs).toContain(toolName);
    });
  });

  it("keeps dev-time OpenAPI generation out of production runtime code", () => {
    const config = readWorkspaceFile("orval.config.ts");
    const packageJson = readPackageJson();
    const githubSpec = readWorkspaceFile("docs/openapi/github-source-control.openapi.yaml");
    const gitlabSpec = readWorkspaceFile("docs/openapi/gitlab-source-control.openapi.yaml");
    const bitbucketSpec = readWorkspaceFile("docs/openapi/bitbucket-source-control.openapi.yaml");
    const githubIssuesSpec = readWorkspaceFile("docs/openapi/github-issues.openapi.yaml");
    const gitlabIssuesSpec = readWorkspaceFile("docs/openapi/gitlab-issues.openapi.yaml");
    const bitbucketIssuesSpec = readWorkspaceFile("docs/openapi/bitbucket-issues.openapi.yaml");
    const generatedGithub = readWorkspaceFile("src/generated/openapi/github-source-control.ts");
    const generatedGitlab = readWorkspaceFile("src/generated/openapi/gitlab-source-control.ts");
    const generatedBitbucket = readWorkspaceFile("src/generated/openapi/bitbucket-source-control.ts");
    const generatedGithubIssues = readWorkspaceFile("src/generated/openapi/github-issues.ts");
    const generatedGitlabIssues = readWorkspaceFile("src/generated/openapi/gitlab-issues.ts");
    const generatedBitbucketIssues = readWorkspaceFile("src/generated/openapi/bitbucket-issues.ts");
    const githubAdapter = readWorkspaceFile(
      "src/modules/task-management/Infrastructure/GitHubSourceControlAdapter.ts"
    );
    const gitlabAdapter = readWorkspaceFile(
      "src/modules/task-management/Infrastructure/GitLabSourceControlAdapter.ts"
    );
    const bitbucketAdapter = readWorkspaceFile(
      "src/modules/task-management/Infrastructure/BitbucketSourceControlAdapter.ts"
    );
    const sourceHostedIssuesAdapter = readWorkspaceFile(
      "src/modules/task-management/Infrastructure/SourceHostedIssueTrackerAdapters.ts"
    );

    expect(config).toContain("figops-provider-diagnostics");
    expect(config).toContain("docs/openapi/figops-provider-diagnostics.openapi.yaml");
    expect(config).toContain("github-source-control");
    expect(config).toContain("docs/openapi/github-source-control.openapi.yaml");
    expect(config).toContain("gitlab-source-control");
    expect(config).toContain("docs/openapi/gitlab-source-control.openapi.yaml");
    expect(config).toContain("bitbucket-source-control");
    expect(config).toContain("docs/openapi/bitbucket-source-control.openapi.yaml");
    expect(config).toContain("github-issues");
    expect(config).toContain("docs/openapi/github-issues.openapi.yaml");
    expect(config).toContain("gitlab-issues");
    expect(config).toContain("docs/openapi/gitlab-issues.openapi.yaml");
    expect(config).toContain("bitbucket-issues");
    expect(config).toContain("docs/openapi/bitbucket-issues.openapi.yaml");
    expect(packageJson.scripts?.["generate:openapi"]).toBe("orval --config orval.config.ts");
    expect(githubSpec).toContain("operationId: listPullRequests");
    expect(gitlabSpec).toContain("operationId: listMergeRequests");
    expect(bitbucketSpec).toContain("operationId: listCloudPullRequests");
    expect(githubIssuesSpec).toContain("operationId: getGitHubIssue");
    expect(gitlabIssuesSpec).toContain("operationId: getGitLabIssue");
    expect(bitbucketIssuesSpec).toContain("operationId: getBitbucketIssue");
    expect(generatedGithub).toContain("export interface GitHubPullRequestDto");
    expect(generatedGithub).toContain("export const listPullRequests");
    expect(generatedGitlab).toContain("export interface GitLabMergeRequestDto");
    expect(generatedGitlab).toContain("export const listMergeRequests");
    expect(generatedBitbucket).toContain("export interface BitbucketCloudPullRequestDto");
    expect(generatedBitbucket).toContain("export const listCloudPullRequests");
    expect(generatedGithubIssues).toContain("export interface GitHubIssueDto");
    expect(generatedGithubIssues).toContain("export const getGitHubIssue");
    expect(generatedGitlabIssues).toContain("export interface GitLabIssueDto");
    expect(generatedGitlabIssues).toContain("export const getGitLabIssue");
    expect(generatedBitbucketIssues).toContain("export interface BitbucketIssueDto");
    expect(generatedBitbucketIssues).toContain("export const getBitbucketIssue");
    expect(githubAdapter).toContain("@generated/openapi/github-source-control");
    expect(gitlabAdapter).toContain("@generated/openapi/gitlab-source-control");
    expect(bitbucketAdapter).toContain("@generated/openapi/bitbucket-source-control");
    expect(sourceHostedIssuesAdapter).toContain("@generated/openapi/github-issues");
    expect(sourceHostedIssuesAdapter).toContain("@generated/openapi/gitlab-issues");
    expect(sourceHostedIssuesAdapter).toContain("@generated/openapi/bitbucket-issues");
    expect(readWorkspaceFile("docs/typesafe-tooling.md")).toContain("Generated OpenAPI");
    expect(readWorkspaceFile("src/modules/task-management/Application/OutboxHandlers.ts")).not
      .toContain("orval");
    expect(readWorkspaceFile("src/modules/task-management/Domain/TrackedItem.ts")).not.toContain(
      "@generated/openapi"
    );
    expect(readWorkspaceFile("src/modules/task-management/PublicAPI/messages.ts")).not.toContain(
      "@generated/openapi"
    );
  });

  it("uses type-only type-fest imports and keeps GraphQL typing in Infrastructure", () => {
    const outboxHandlers = readWorkspaceFile("src/modules/task-management/Application/OutboxHandlers.ts");
    const traceIds = readWorkspaceFile("src/core/ids/TraceIds.ts");
    const taskMessages = readWorkspaceFile("src/modules/task-management/PublicAPI/messages.ts");
    const providerDocuments = readWorkspaceFile(
      "src/modules/task-management/Infrastructure/ProviderGraphQlDocuments.ts"
    );
    const linearDocuments = readWorkspaceFile(
      "src/modules/task-management/Infrastructure/LinearGraphQlDocuments.ts"
    );
    const zenhubDocuments = readWorkspaceFile(
      "src/modules/task-management/Infrastructure/ZenhubGraphQlDocuments.ts"
    );
    const taskToolsDocuments = readWorkspaceFile(
      "src/modules/task-management/Infrastructure/TaskToolsGraphQlDocuments.ts"
    );
    const zenhubAdapter = readWorkspaceFile(
      "src/modules/task-management/Infrastructure/ZenhubTrackerAdapter.ts"
    );
    const taskToolsAdapters = readWorkspaceFile(
      "src/modules/task-management/Infrastructure/TaskToolsTrackerAdapters.ts"
    );

    expect(traceIds).toContain('from "typeid-js"');
    expect(outboxHandlers).toContain('from "@core/ids/TraceIds"');
    expect(outboxHandlers).not.toContain('from "typeid-js"');
    expect(outboxHandlers).toContain('import type { Simplify } from "type-fest"');
    expect(outboxHandlers).not.toContain('import { Simplify } from "type-fest"');
    expect(taskMessages).toContain('import type { ReadonlyDeep, Simplify } from "type-fest"');
    expect(taskMessages).not.toContain('import { ReadonlyDeep');
    expect(providerDocuments).toContain('from "gql.tada"');
    expect(providerDocuments).toContain("defineProviderGraphQlDocument");
    [linearDocuments, zenhubDocuments, taskToolsDocuments].forEach((documents) => {
      expect(documents).toContain("defineProviderGraphQlDocument");
    });
    expect(zenhubAdapter).not.toMatch(/const zenhub\w+(Query|Mutation)\s*=\s*`/);
    expect(taskToolsAdapters).not.toMatch(/const monday\w+(Query|Mutation)\s*=\s*`/);
    expect(readWorkspaceFile("src/modules/task-management/Domain/OutboxEntry.ts")).not.toContain(
      "gql.tada"
    );
    expect(readWorkspaceFile("src/modules/task-management/PublicAPI/messages.ts")).not.toContain(
      "gql.tada"
    );
  });

  it("keeps Valibot scoped to shared contract validation", () => {
    const validation = readWorkspaceFile("packages/contracts/src/validation.ts");
    const projects = readWorkspaceFile("packages/contracts/src/projects.ts");
    const taskDomain = readWorkspaceFile("src/modules/task-management/Domain/TrackedItem.ts");
    const taskMessages = readWorkspaceFile("src/modules/task-management/PublicAPI/messages.ts");
    const apiRouter = readWorkspaceFile("apps/api/src/Presentation/ApiRouter.ts");

    expect(validation).toContain('from "valibot"');
    expect(projects).toContain("createValibotRuntimeSchema");
    expect(taskDomain).not.toContain("valibot");
    expect(taskMessages).not.toContain("valibot");
    expect(apiRouter).not.toContain("valibot");
  });
});
