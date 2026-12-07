import { describe, expect, it, vi } from "vitest";
import { InMemoryStorageProvider } from "@core/storage/InMemoryStorageProvider";
import {
  ClientStorageSettingsRepository,
  GetSettingsPanelReadModelHandler,
  GetSettingsPanelReadModelQuery,
  createDefaultSettings
} from "@modules/settings-management";

describe("settings-management CQRS read models", () => {
  it("exposes only confirmed source-control credentials for a partial choice", async () => {
    const repository = new ClientStorageSettingsRepository(new InMemoryStorageProvider());
    await repository.save({
      ...createDefaultSettings(),
      issueTrackerSelectionConfirmed: false,
      sourceControlSelectionConfirmed: true,
      activeSourceControl: "github"
    });

    const readModel = await new GetSettingsPanelReadModelHandler(repository, { publish: vi.fn() } as any)
      .handle(new GetSettingsPanelReadModelQuery());

    expect(readModel.settings).toMatchObject({
      providerSelectionConfigured: false,
      issueTrackerSelectionConfirmed: false,
      sourceControlSelectionConfirmed: true
    });
    expect(readModel.credentialSections.map((section) => section.provider))
      .toEqual(["github", "confluence"]);
  });

  it("returns a settings panel read model without the UI parsing storage state", async () => {
    const repository = new ClientStorageSettingsRepository(new InMemoryStorageProvider());
    const settings = {
      ...createDefaultSettings(),
      providerSelectionConfigured: true,
      activeProvider: "jira-cloud" as const,
      activeIssueTracker: "jira-cloud" as const,
      activeSourceControl: "github" as const,
      componentMap: {
        entries: [{ figmaComponentName: "Button", targetComponentName: "MudButton" }]
      }
    };
    await repository.save(settings);
    const mediator = { publish: vi.fn() };

    await expect(
      new GetSettingsPanelReadModelHandler(repository, mediator as any).handle(
        new GetSettingsPanelReadModelQuery()
      )
    ).resolves.toEqual({
      settings,
      componentMapJson: '[\n  {\n    "figmaComponentName": "Button",\n    "targetComponentName": "MudButton"\n  }\n]',
      credentialSections: [
        { kind: "jira-cloud", provider: "jira-cloud", role: "issueTracker" },
        { kind: "generic-platform", provider: "github", role: "sourceControl" },
        { kind: "generic-platform", provider: "confluence", role: "documentation" }
      ]
    });
  });
});
