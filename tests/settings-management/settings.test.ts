import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  issueTrackerProviderKinds,
  platformProviderCatalog,
  type PlatformProviderKind,
  type PlatformProviderMetadata,
  sourceControlProviderKinds
} from "@core/platform/TrackerProviderKind";
import { platformSetupGuides } from "@core/platform/PlatformSetupGuide";
import { InMemoryStorageProvider } from "@core/storage/InMemoryStorageProvider";
import {
  ClientStorageSettingsRepository,
  FigmaClientStorageProvider,
  OAuthBearerAuthProvider,
  createDefaultSettings,
  normalizeSettings,
  validateComponentMap,
  validateSettings
} from "@modules/settings-management";

const SETTINGS_STORAGE_KEY = "figops.settings.v1";

describe("settings-management", () => {
  it("persists settings and can clear credentials", async () => {
    const repository = new ClientStorageSettingsRepository(new InMemoryStorageProvider());
    const settings = {
      ...createDefaultSettings(),
      credentials: {
        azureDevOps: {
          organization: "org",
          project: "project",
          pat: "secret"
        }
      }
    };

    await repository.save(settings);
    await expect(repository.load()).resolves.toEqual(settings);
    await expect(repository.clearCredentials()).resolves.toMatchObject({ credentials: {} });
  });

  it("loads saved settings across Figma clientStorage-backed repository instances and clears credentials on reopen", async () => {
    const { figma } = installFakeFigmaClientStorage();
    const firstBootRepository = new ClientStorageSettingsRepository(new FigmaClientStorageProvider());
    const settings = {
      ...createDefaultSettings(),
      activeProvider: "github" as const,
      activeIssueTracker: "github" as const,
      activeSourceControl: "github" as const,
      componentMap: {
        entries: [
          {
            figmaComponentName: "Button",
            targetComponentName: "AppButton",
            framework: "reactJsx" as const,
            defaultProps: { disabled: false, variant: "primary" },
            imports: ["import { AppButton } from './AppButton';"],
            storybookLinks: [
              {
                args: { disabled: false },
                storyId: "button--primary",
                storyUrl: "https://storybook.example.test/?path=/story/button--primary",
                variant: { name: "state", value: "primary" }
              }
            ]
          }
        ]
      },
      credentials: {
        platformProfiles: {
          github: {
            repository: "figops/app",
            token: "test-token"
          }
        }
      },
      defaultFramework: "reactJsx" as const,
      qa: {
        allowedOrigins: ["https://preview.example.test"],
        lastStagingUrl: "https://preview.example.test/storybook"
      }
    };

    try {
      await firstBootRepository.save(settings);

      const reopenedRepository = new ClientStorageSettingsRepository(new FigmaClientStorageProvider());
      await expect(reopenedRepository.load()).resolves.toEqual(settings);
      await expect(reopenedRepository.clearCredentials()).resolves.toEqual({
        ...settings,
        credentials: {}
      });

      const reopenedAfterClearRepository = new ClientStorageSettingsRepository(
        new FigmaClientStorageProvider()
      );
      await expect(reopenedAfterClearRepository.load()).resolves.toEqual({
        ...settings,
        credentials: {}
      });
      expect(figma.clientStorage.setAsync).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("degrades missing or corrupted Figma clientStorage settings to safe defaults", async () => {
    const defaults = createDefaultSettings();
    const { values } = installFakeFigmaClientStorage();

    try {
      await expect(
        new ClientStorageSettingsRepository(new FigmaClientStorageProvider()).load()
      ).resolves.toEqual(defaults);

      values.set(SETTINGS_STORAGE_KEY, "not a settings record");
      await expect(
        new ClientStorageSettingsRepository(new FigmaClientStorageProvider()).load()
      ).resolves.toEqual(defaults);

      values.set(SETTINGS_STORAGE_KEY, {
        activeIssueTracker: "github",
        activeSourceControl: "gitlab",
        activeDocumentationProvider: "notion",
        componentMap: { entries: "not an array" },
        credentials: "test-token",
        defaultFramework: "not-a-framework",
        fieldMappings: "not field mappings",
        qa: { allowedOrigins: "not origins", lastStagingUrl: 42 }
      });

      const loaded = await new ClientStorageSettingsRepository(
        new FigmaClientStorageProvider()
      ).load();

      expect(loaded).toEqual({
        ...defaults,
        providerSelectionConfigured: true,
        activeProvider: "github",
        activeIssueTracker: "github",
        activeSourceControl: "gitlab",
        activeDocumentationProvider: "notion"
      });
      expect(JSON.stringify(loaded)).not.toContain("test-token");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("starts fresh installs without an implied provider selection", () => {
    expect(createDefaultSettings()).toMatchObject({
      providerSelectionConfigured: false,
      activeIssueTracker: "azure-devops",
      activeSourceControl: "azure-devops"
    });
  });

  it("round-trips partial choices without confirming compatibility defaults", async () => {
    const repository = new ClientStorageSettingsRepository(new InMemoryStorageProvider());
    const settings = {
      ...createDefaultSettings(),
      issueTrackerSelectionConfirmed: true,
      sourceControlSelectionConfirmed: false,
      activeProvider: "jira-cloud" as const,
      activeIssueTracker: "jira-cloud" as const,
      activeSourceControl: "none" as const
    };

    await repository.save(settings);
    await expect(repository.load()).resolves.toEqual(settings);
    expect(validateSettings(settings)).toMatchObject({
      valid: false,
      errors: ["Choose an issue tracker and source-control provider before saving settings."]
    });
  });

  it("does not promote incomplete choices even when a legacy shared flag is true", () => {
    const settings = {
      ...createDefaultSettings(),
      providerSelectionConfigured: true,
      issueTrackerSelectionConfirmed: false,
      sourceControlSelectionConfirmed: true,
      activeSourceControl: "github" as const
    };

    expect(normalizeSettings(settings).providerSelectionConfigured).toBe(false);
    expect(validateSettings(settings)).toMatchObject({
      valid: false,
      errors: ["Choose an issue tracker and source-control provider before saving settings."]
    });
  });

  it("preserves legacy confirmed provider settings without adding fresh selection flags", () => {
    const { providerSelectionConfigured: _newFlag, ...legacy } = createDefaultSettings();

    expect(normalizeSettings(legacy)).toEqual({ ...legacy, providerSelectionConfigured: true });
    expect(normalizeSettings(createDefaultSettings())).toEqual(createDefaultSettings());
  });

  it("validates component dictionary maps and active provider credentials", () => {
    const mapErrors = validateComponentMap({
      entries: [
        { figmaComponentName: "Button", targetComponentName: "MudButton" },
        { figmaComponentName: "Button", targetComponentName: "RadzenButton" }
      ]
    });

    expect(mapErrors).toContain("Entry 2 duplicates a previous component mapping.");

    const settings = createDefaultSettings();
    expect(validateSettings(settings)).toMatchObject({
      valid: false,
      errors: expect.arrayContaining([
        "Choose an issue tracker and source-control provider before saving settings."
      ])
    });
  });

  it("validates Azure DevOps Server credentials separately from cloud ADO", () => {
    expect(
      validateSettings({
        ...createDefaultSettings(),
        activeProvider: "azure-devops-server" as any,
        activeIssueTracker: "azure-devops-server" as any,
        activeSourceControl: "none" as any,
        credentials: {
          azureDevOpsServer: {
            serverUrl: "",
            collection: "",
            project: "",
            pat: ""
          }
        }
      } as any)
    ).toMatchObject({
      valid: false,
      errors: expect.arrayContaining([
        "Azure DevOps Server URL is required.",
        "Azure DevOps Server collection is required.",
        "Azure DevOps Server project is required.",
        "Azure DevOps Server PAT is required."
      ])
    });
  });

  it("catalogs expanded issue tracker and source control provider choices", () => {
    expect(issueTrackerProviderKinds).toEqual(
      expect.arrayContaining([
        "github",
        "github-enterprise-server",
        "gitlab-self-managed",
        "monday-dev",
        "linear",
        "asana",
        "clickup",
        "notion",
        "shortcut",
        "height",
        "rally",
        "targetprocess-on-premise"
      ])
    );
    expect(sourceControlProviderKinds).toEqual(
      expect.arrayContaining([
        "none",
        "github",
        "github-enterprise-server",
        "gitlab-self-managed",
        "bitbucket-data-center"
      ])
    );
  });

  it("keeps setup guidance ready for every cataloged platform", () => {
    const catalogEntries = Object.entries(platformProviderCatalog) as [
      PlatformProviderKind,
      PlatformProviderMetadata
    ][];

    expect(Object.keys(platformSetupGuides).sort()).toEqual(
      Object.keys(platformProviderCatalog).sort()
    );
    const missingBaseUrlExamples: string[] = [];
    const missingManifestHints: string[] = [];

    catalogEntries.forEach(([provider, metadata]) => {
      const guide = platformSetupGuides[provider];
      expect(guide.repositoryPlaceholder.length).toBeGreaterThan(0);
      expect(guide.tokenLabel.length).toBeGreaterThan(0);

      if (
        metadata.deployment === "server" ||
        metadata.deployment === "self-managed" ||
        metadata.deployment === "data-center" ||
        metadata.deployment === "on-premise"
      ) {
        if (!guide.baseUrlPlaceholder) {
          missingBaseUrlExamples.push(metadata.label);
        }
        if (!guide.manifestDomain) {
          missingManifestHints.push(metadata.label);
        }
      }
    });

    expect(missingBaseUrlExamples).toEqual([]);
    expect(missingManifestHints).toEqual([]);
  });

  it("documents platform readiness for every cataloged provider except none", () => {
    const readiness = readFileSync("docs/platform-readiness.md", "utf8");

    Object.values(platformProviderCatalog)
      .filter((metadata) => metadata.kind !== "none")
      .forEach((metadata) => {
        expect(readiness, `${metadata.label} should appear in platform readiness docs`).toContain(
          metadata.label
        );
      });
  });

  it("makes provider support tiers and live evidence status visible in readiness docs", () => {
    const readiness = readFileSync("docs/platform-readiness.md", "utf8");

    [
      "Support Tier Legend",
      "cataloged",
      "fixture-backed",
      "public-canary-backed",
      "credentialed-sandbox-required",
      "customer-evidence-required",
      "docs-fixture-only",
      "Live Evidence Status",
      "Provider Tier Evidence",
      "Credentialed sandbox evidence is required before any enterprise provider tier is promoted"
    ].forEach((term) => {
      expect(readiness).toContain(term);
    });
  });

  it("records the enterprise pilot manifest strategy and backend boundary plan", () => {
    const readiness = readFileSync("docs/platform-readiness.md", "utf8");
    const backendPlan = readFileSync("docs/deep-native-with-backend.md", "utf8");
    const planChecklist = readFileSync("docs/plan-checklist.md", "utf8");

    expect(readiness).toContain("Enterprise pilot decision");
    expect(readiness).toContain("customer-specific manifests with explicit enterprise domains");
    expect(readiness).toContain("wildcard domains only for controlled internal pilots");
    expect(backendPlan).toContain("OAuth token custody");
    expect(backendPlan).toContain("Background sync");
    expect(backendPlan).toContain("Audit trail");
    expect(backendPlan).toContain("Webhook/service hooks");
    expect(planChecklist).toContain(
      "[x] Decide pilot manifest strategy: default to customer-specific manifests"
    );
    expect(planChecklist).toContain("[x] Add backend/OAuth/SSO/token-custody plan");
    expect(planChecklist).toContain("[x] Add tenant/audit/webhook/background-sync plan");
  });

  it("separates platform capabilities from currently implemented adapters", () => {
    expect(platformProviderCatalog.asana.platformCapabilities.canReadItems).toBe(true);
    expect(platformProviderCatalog.asana.implementedCapabilities.canReadItems).toBe(true);
    expect(platformProviderCatalog.asana.implementedCapabilities.canWriteComments).toBe(true);
    expect(platformProviderCatalog.asana.implementedCapabilities.canPushDesignSpec).toBe(true);
    expect(platformProviderCatalog.asana.implementedCapabilities.canPushHandoffStatus).toBe(true);
    expect(platformProviderCatalog.github.platformCapabilities.canReadPullRequests).toBe(true);
    expect(platformProviderCatalog.github.implementedCapabilities.canReadItems).toBe(true);
    expect(platformProviderCatalog.github.implementedCapabilities.canWriteComments).toBe(true);
    expect(platformProviderCatalog.github.implementedCapabilities.canPushDesignSpec).toBe(true);
    expect(platformProviderCatalog.github.implementedCapabilities.canPushHandoffStatus).toBe(true);
    expect(platformProviderCatalog.github.implementedCapabilities.canReadPullRequests).toBe(true);
    expect(platformProviderCatalog.github.implementedCapabilities.canReadCommits).toBe(true);
    expect(platformProviderCatalog.github.implementedCapabilities.canReadBranches).toBe(true);
    expect(platformProviderCatalog.github.implementedCapabilities.canLinkBranches).toBe(true);
    expect(platformProviderCatalog.gitlab.implementedCapabilities.canReadItems).toBe(true);
    expect(platformProviderCatalog.gitlab.implementedCapabilities.canWriteComments).toBe(true);
    expect(platformProviderCatalog.gitlab.implementedCapabilities.canPushDesignSpec).toBe(true);
    expect(platformProviderCatalog.gitlab.implementedCapabilities.canPushHandoffStatus).toBe(true);
    expect(platformProviderCatalog.gitlab.implementedCapabilities.canReadPullRequests).toBe(true);
    expect(platformProviderCatalog.gitlab.implementedCapabilities.canReadCommits).toBe(true);
    expect(platformProviderCatalog.gitlab.implementedCapabilities.canReadBranches).toBe(true);
    expect(platformProviderCatalog.gitlab.implementedCapabilities.canLinkBranches).toBe(true);
    expect(platformProviderCatalog["bitbucket-cloud"].implementedCapabilities.canReadItems).toBe(true);
    expect(platformProviderCatalog["bitbucket-cloud"].implementedCapabilities.canWriteComments).toBe(true);
    expect(platformProviderCatalog["bitbucket-cloud"].implementedCapabilities.canPushDesignSpec).toBe(true);
    expect(platformProviderCatalog["bitbucket-cloud"].implementedCapabilities.canPushHandoffStatus).toBe(true);
    expect(platformProviderCatalog["bitbucket-cloud"].implementedCapabilities.canReadPullRequests).toBe(true);
    expect(platformProviderCatalog["bitbucket-cloud"].implementedCapabilities.canReadCommits).toBe(true);
    expect(platformProviderCatalog["bitbucket-cloud"].implementedCapabilities.canReadBranches).toBe(true);
    expect(platformProviderCatalog["bitbucket-cloud"].implementedCapabilities.canLinkBranches).toBe(true);
    expect(platformProviderCatalog["bitbucket-data-center"].platformCapabilities.canReadItems).toBe(false);
    expect(platformProviderCatalog.linear.implementedCapabilities.canReadItems).toBe(true);
    expect(platformProviderCatalog.linear.implementedCapabilities.canWriteComments).toBe(true);
    expect(platformProviderCatalog.linear.implementedCapabilities.canPushDesignSpec).toBe(true);
    expect(platformProviderCatalog.linear.implementedCapabilities.canPushHandoffStatus).toBe(true);
    expect(platformProviderCatalog.monday.implementedCapabilities.canReadItems).toBe(true);
    expect(platformProviderCatalog.monday.implementedCapabilities.canWriteComments).toBe(true);
    expect(platformProviderCatalog.monday.implementedCapabilities.canPushDesignSpec).toBe(true);
    expect(platformProviderCatalog.monday.implementedCapabilities.canPushHandoffStatus).toBe(true);
    expect(platformProviderCatalog["monday-dev"].implementedCapabilities.canReadItems).toBe(true);
    expect(platformProviderCatalog["monday-dev"].implementedCapabilities.canPushDesignSpec).toBe(true);
    expect(platformProviderCatalog["monday-dev"].implementedCapabilities.canPushHandoffStatus).toBe(true);
    expect(platformProviderCatalog.trello.implementedCapabilities.canReadItems).toBe(true);
    expect(platformProviderCatalog.trello.implementedCapabilities.canPushDesignSpec).toBe(true);
    expect(platformProviderCatalog.trello.implementedCapabilities.canPushHandoffStatus).toBe(true);
    expect(platformProviderCatalog.clickup.implementedCapabilities.canReadItems).toBe(true);
    expect(platformProviderCatalog.clickup.implementedCapabilities.canPushDesignSpec).toBe(true);
    expect(platformProviderCatalog.clickup.implementedCapabilities.canPushHandoffStatus).toBe(true);
    (["wrike", "notion", "basecamp", "shortcut", "height", "airtable", "smartsheet", "coda"] as const).forEach(
      (provider) => {
        expect(platformProviderCatalog[provider].implementedCapabilities.canReadItems).toBe(true);
        expect(platformProviderCatalog[provider].implementedCapabilities.canWriteComments).toBe(true);
        expect(platformProviderCatalog[provider].implementedCapabilities.canPushDesignSpec).toBe(true);
      }
    );
    (["wrike", "notion", "basecamp", "shortcut", "height", "airtable", "smartsheet", "coda"] as const).forEach((provider) => {
      expect(platformProviderCatalog[provider].implementedCapabilities.canPushHandoffStatus).toBe(true);
    });
    (
      [
        "productboard",
        "aha-roadmaps",
        "servicenow-agile",
        "jira-align",
        "rally",
        "targetprocess-cloud",
        "targetprocess-on-premise",
        "microsoft-planner",
        "microsoft-project"
      ] as const
    ).forEach((provider) => {
      expect(platformProviderCatalog[provider].implementedCapabilities.canReadItems).toBe(true);
      expect(platformProviderCatalog[provider].implementedCapabilities.canWriteComments).toBe(false);
    });
    expect(platformProviderCatalog.zenhub.implementedCapabilities.canReadItems).toBe(true);
    expect(platformProviderCatalog.zenhub.implementedCapabilities.canWriteComments).toBe(false);
    expect(platformProviderCatalog["youtrack-cloud"].implementedCapabilities.canReadItems).toBe(true);
    expect(platformProviderCatalog["youtrack-cloud"].implementedCapabilities.canWriteComments).toBe(true);
    expect(platformProviderCatalog["youtrack-cloud"].implementedCapabilities.canPushDesignSpec).toBe(true);
    expect(platformProviderCatalog["youtrack-cloud"].implementedCapabilities.canPushHandoffStatus).toBe(true);
    expect(platformProviderCatalog["youtrack-server"].implementedCapabilities.canReadItems).toBe(true);
    expect(platformProviderCatalog["youtrack-server"].implementedCapabilities.canWriteComments).toBe(true);
    expect(platformProviderCatalog["youtrack-server"].implementedCapabilities.canPushDesignSpec).toBe(true);
    expect(platformProviderCatalog["youtrack-server"].implementedCapabilities.canPushHandoffStatus).toBe(true);
    expect(platformProviderCatalog["azure-devops"].implementedCapabilities.canReadItems).toBe(true);
    expect(platformProviderCatalog["azure-devops"].implementedCapabilities.canReadPullRequests).toBe(true);
    expect(platformProviderCatalog["jira-cloud"].implementedCapabilities.canReadItems).toBe(true);
    expect(platformProviderCatalog.notion.implementedCapabilities.canPublishDocs).toBe(true);
    expect(platformProviderCatalog.coda.implementedCapabilities.canPublishDocs).toBe(true);
    expect(platformProviderCatalog.confluence.platformCapabilities.canPublishDocs).toBe(true);
    expect(platformProviderCatalog.confluence.implementedCapabilities.canPublishDocs).toBe(true);
  });

  it("validates generic hybrid issue tracker and source control profiles", () => {
    const settings = {
      ...createDefaultSettings(),
      activeProvider: "asana" as const,
      activeIssueTracker: "asana" as const,
      activeSourceControl: "github" as const,
      credentials: {
        platformProfiles: {
          asana: { token: "asana-token", workspace: "Design" },
          github: { token: "github-token", repository: "figops/app" }
        }
      }
    };

    expect(validateSettings(settings)).toMatchObject({
      valid: true,
      warnings: expect.arrayContaining([
        "Asana will use GitHub for development metadata."
      ])
    });

    expect(
      validateSettings({
        ...createDefaultSettings(),
        activeProvider: "youtrack-server" as const,
        activeIssueTracker: "youtrack-server" as const,
        activeSourceControl: "none" as const,
        credentials: {
          platformProfiles: {
            "youtrack-server": { token: "youtrack-token" }
          }
        }
      })
    ).toMatchObject({
      valid: false,
      errors: expect.arrayContaining(["YouTrack Server base URL is required."])
    });
  });

  it("returns credential safety warnings for local token storage and least-privilege scopes", () => {
    const settings = {
      ...createDefaultSettings(),
      credentials: {
        azureDevOps: {
          organization: "org",
          project: "project",
          pat: "secret"
        }
      }
    };

    expect(validateSettings(settings)).toMatchObject({
      valid: true,
      warnings: expect.arrayContaining([
        "Credentials are stored in Figma clientStorage on this device; clear them on shared machines.",
        "Use an Azure DevOps PAT limited to Work Items read/write and Code read scopes; avoid full-access tokens."
      ])
    });
  });

  it("resolves OAuth bearer auth headers and rejects expired tokens", () => {
    const provider = new OAuthBearerAuthProvider(() => new Date("2026-01-01T00:00:00Z"));

    expect(
      provider.resolveHeaders({
        accessToken: "oauth-token",
        expiresAt: "2026-01-01T00:01:00Z"
      })
    ).toEqual({
      Authorization: "Bearer oauth-token"
    });

    expect(() =>
      provider.resolveHeaders({
        accessToken: "expired-token",
        expiresAt: "2025-12-31T23:59:59Z"
      })
    ).toThrow("OAuth token is expired.");
  });
});

const installFakeFigmaClientStorage = () => {
  const values = new Map<string, unknown>();
  const figma = {
    clientStorage: {
      deleteAsync: vi.fn(async (key: string) => {
        values.delete(key);
      }),
      getAsync: vi.fn(async (key: string) => values.get(key)),
      setAsync: vi.fn(async (key: string, value: unknown) => {
        values.set(key, value);
      })
    }
  };

  vi.stubGlobal("figma", figma);

  return { figma, values };
};
