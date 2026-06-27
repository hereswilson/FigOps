import {
  azureDevOpsCredentialFieldSpecs,
  azureDevOpsServerCredentialFieldSpecs,
  genericPlatformCredentialFieldSpecs,
  jiraCloudCredentialFieldSpecs,
  jiraDataCenterCredentialFieldSpecs
} from "@modules/settings-management/UI/SettingsCredentialFieldSpecs";
import { describe, expect, it } from "vitest";

describe("settings credential field specs", () => {
  it("marks secret token fields as password inputs", () => {
    expect(azureDevOpsCredentialFieldSpecs.find((field) => field.key === "pat"))
      .toMatchObject({ label: "ADO PAT", inputType: "password" });
    expect(azureDevOpsServerCredentialFieldSpecs.find((field) => field.key === "pat"))
      .toMatchObject({ label: "ADO Server PAT", inputType: "password" });
    expect(jiraCloudCredentialFieldSpecs.find((field) => field.key === "apiToken"))
      .toMatchObject({ label: "Jira Cloud API Token", inputType: "password" });
    expect(jiraDataCenterCredentialFieldSpecs.find((field) => field.key === "token"))
      .toMatchObject({ label: "Jira Data Center Token", inputType: "password" });
  });

  it("keeps non-secret provider fields as text inputs", () => {
    expect(azureDevOpsServerCredentialFieldSpecs.map((field) => [field.key, field.inputType]))
      .toEqual([
        ["serverUrl", "text"],
        ["collection", "text"],
        ["project", "text"],
        ["pat", "password"],
        ["repositoryId", "text"],
        ["apiVersion", "text"]
      ]);
  });

  it("adds generic base URL only for enterprise-style providers", () => {
    expect(
      genericPlatformCredentialFieldSpecs({
        baseUrlPlaceholder: "https://github.company.test/api/v3",
        providerLabel: "GitHub Enterprise Server",
        repositoryPlaceholder: "owner/repo",
        requiresBaseUrl: true
      }).map((field) => field.key)
    ).toEqual([
      "baseUrl",
      "workspace",
      "project",
      "repository",
      "username",
      "token",
      "apiVersion"
    ]);

    expect(
      genericPlatformCredentialFieldSpecs({
        providerLabel: "GitHub",
        repositoryPlaceholder: "owner/repo",
        requiresBaseUrl: false
      }).map((field) => field.key)
    ).toEqual(["workspace", "project", "repository", "username", "token", "apiVersion"]);
  });
});
