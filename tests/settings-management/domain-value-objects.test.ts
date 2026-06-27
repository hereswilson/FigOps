import { describe, expect, it } from "vitest";
import {
  createComponentMap,
  createGenericProviderProfile,
  validateComponentMap,
  validateSettings,
  createDefaultSettings
} from "@modules/settings-management";

describe("settings-management domain value objects", () => {
  it("creates normalized component maps and rejects duplicate mappings as a domain invariant", () => {
    expect(
      createComponentMap({
        entries: [
          {
            figmaComponentName: " Primary Button ",
            targetComponentName: " MudButton ",
            framework: "mudBlazor",
            imports: [" MudBlazor "],
            defaultProps: { disabled: false }
          }
        ]
      })
    ).toEqual({
      ok: true,
      value: {
        entries: [
          {
            figmaComponentName: "Primary Button",
            targetComponentName: "MudButton",
            framework: "mudBlazor",
            imports: ["MudBlazor"],
            defaultProps: { disabled: false }
          }
        ]
      }
    });

    expect(
      createComponentMap({
        entries: [
          { figmaComponentName: "Button", targetComponentName: "MudButton" },
          { figmaComponentName: " button ", targetComponentName: "RadzenButton" }
        ]
      })
    ).toEqual({
      ok: false,
      errors: ["Entry 2 duplicates a previous component mapping."]
    });

    expect(
      validateComponentMap({
        entries: [
          { figmaComponentName: "Button", targetComponentName: "MudButton" },
          { figmaComponentName: " button ", targetComponentName: "RadzenButton" }
        ]
      })
    ).toEqual(["Entry 2 duplicates a previous component mapping."]);
  });

  it("normalizes generic provider profiles and reports missing enterprise host invariants", () => {
    expect(
      createGenericProviderProfile("github-enterprise-server", {
        baseUrl: " https://github.company.test/api/v3/ ",
        repository: " figops/app ",
        token: " ghp_test ",
        workspace: " DesignOps "
      })
    ).toEqual({
      ok: true,
      value: {
        baseUrl: "https://github.company.test/api/v3",
        repository: "figops/app",
        token: "ghp_test",
        workspace: "DesignOps",
        organization: "DesignOps"
      }
    });

    expect(createGenericProviderProfile("github-enterprise-server", { token: "secret" })).toEqual({
      ok: false,
      errors: ["GitHub Enterprise Server base URL is required."]
    });
  });

  it("uses provider profile invariants during settings validation", () => {
    expect(
      validateSettings({
        ...createDefaultSettings(),
        activeProvider: "github-enterprise-server",
        activeIssueTracker: "github-enterprise-server",
        activeSourceControl: "none",
        credentials: {
          platformProfiles: {
            "github-enterprise-server": {
              token: "secret",
              baseUrl: "javascript:alert(1)"
            }
          }
        }
      })
    ).toMatchObject({
      valid: false,
      errors: expect.arrayContaining(["GitHub Enterprise Server base URL must be an HTTP(S) URL."])
    });
  });
});
