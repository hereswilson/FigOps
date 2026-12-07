import { describe, expect, it } from "vitest";
import type { AppSettings } from "@modules/settings-management";
import { createDefaultSettings } from "@modules/settings-management";
import {
  buildSettingsPanelReadModelForUi,
  credentialSectionsForSettings,
  settingsDraftForSave,
  withPlatformProfileCredential
} from "@modules/settings-management/UI/SettingsPanelModel";

describe("settings panel view model", () => {
  it.each([
    {
      issueTrackerSelectionConfirmed: true,
      sourceControlSelectionConfirmed: false,
      activeProvider: "jira-cloud" as const,
      activeIssueTracker: "jira-cloud" as const,
      expectedProvider: "jira-cloud"
    },
    {
      issueTrackerSelectionConfirmed: false,
      sourceControlSelectionConfirmed: true,
      activeSourceControl: "github" as const,
      expectedProvider: "github"
    }
  ])("only exposes explicitly selected provider credentials: $expectedProvider", ({ expectedProvider, ...selection }) => {
    const settings = { ...createDefaultSettings(), ...selection };

    expect(credentialSectionsForSettings(settings).map((section) => section.provider))
      .toEqual([expectedProvider, "confluence"]);
    expect(buildSettingsPanelReadModelForUi(settings).settings.providerSelectionConfigured)
      .toBe(false);
  });

  it("keeps confirmed legacy providers while fresh defaults remain unconfirmed", () => {
    const { providerSelectionConfigured: _newFlag, ...legacy } = createDefaultSettings();

    expect(buildSettingsPanelReadModelForUi(legacy).settings.providerSelectionConfigured)
      .toBe(true);
    expect(buildSettingsPanelReadModelForUi(legacy).credentialSections.map((section) => section.provider))
      .toEqual(["azure-devops", "confluence"]);
    expect(buildSettingsPanelReadModelForUi(createDefaultSettings()).credentialSections.map((section) => section.provider))
      .toEqual(["confluence"]);
  });

  it("builds credential sections from issue tracker and source-control settings", () => {
    const defaultSettings = createDefaultSettings();

    expect(credentialSectionsForSettings(defaultSettings)).toEqual([
      { kind: "generic-platform", provider: "confluence", role: "documentation" }
    ]);

    const hybridSettings: AppSettings = {
      ...defaultSettings,
      providerSelectionConfigured: true,
      activeProvider: "jira-cloud",
      activeIssueTracker: "jira-cloud",
      activeSourceControl: "github"
    };

    expect(credentialSectionsForSettings(hybridSettings)).toEqual([
      { kind: "jira-cloud", provider: "jira-cloud", role: "issueTracker" },
      { kind: "generic-platform", provider: "github", role: "sourceControl" },
      { kind: "generic-platform", provider: "confluence", role: "documentation" }
    ]);

    expect(
      credentialSectionsForSettings({
        ...hybridSettings,
        activeSourceControl: "none"
      })
    ).toEqual([
      { kind: "jira-cloud", provider: "jira-cloud", role: "issueTracker" },
      { kind: "generic-platform", provider: "confluence", role: "documentation" }
    ]);
  });

  it("keeps generic platform workspace and organization aliases together", () => {
    expect(
      withPlatformProfileCredential(createDefaultSettings(), "github-enterprise-server", "workspace", "figops")
        .credentials.platformProfiles?.["github-enterprise-server"]
    ).toMatchObject({
      workspace: "figops",
      organization: "figops"
    });
  });

  it("parses component dictionary drafts before save mutations run", () => {
    expect(settingsDraftForSave("not-json", createDefaultSettings())).toEqual({
      ok: false,
      message: "Component dictionary map must be valid JSON."
    });

    expect(
      settingsDraftForSave('[{"figmaComponentName":"Button","targetComponentName":"MudButton"}]', createDefaultSettings())
    ).toMatchObject({
      ok: true,
      settings: {
        componentMap: {
          entries: [{ figmaComponentName: "Button", targetComponentName: "MudButton" }]
        }
      }
    });
  });
});
