import { describe, expect, it } from "vitest";
import { createDefaultSettings } from "@modules/settings-management/Domain/Settings";
import { SettingsBackedTrackerConnectionResolver } from "@modules/task-management/Infrastructure/SettingsBackedTrackerConnectionResolver";
import type { Mediator } from "@core/messaging/Mediator";

describe("provider activation matches explicit selections", () => {
  const settings = {
    ...createDefaultSettings(), issueTrackerSelectionConfirmed: true, sourceControlSelectionConfirmed: false,
    activeIssueTracker: "jira-cloud" as const,
    credentials: { azureDevOps: { organization: "acme", project: "Design", pat: "example" }, jiraCloud: { siteUrl: "https://acme.atlassian.net", email: "test@example.com", apiToken: "example" } }
  };
  const resolverFor = (value: unknown) => new SettingsBackedTrackerConnectionResolver({ send: async () => value } as unknown as Mediator);

  it("does not activate the hidden compatibility source-control default after selecting an issue tracker", async () => {
    expect(await resolverFor(settings).resolveSourceControl()).toEqual({ provider: "none" });
    expect(await resolverFor(settings).resolve()).toMatchObject({ provider: "jira-cloud" });
  });
  it("does not activate an explicitly unconfirmed issue tracker", async () => {
    await expect(resolverFor({ ...settings, issueTrackerSelectionConfirmed: false }).resolve()).rejects.toThrow(/choose|select/i);
  });
  it("preserves legacy confirmed profiles", async () => {
    expect(await resolverFor({ ...settings, providerSelectionConfigured: true, sourceControlSelectionConfirmed: undefined }).resolveSourceControl()).toMatchObject({ provider: "azure-devops" });
  });
});
