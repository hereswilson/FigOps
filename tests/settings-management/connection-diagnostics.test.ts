import { describe, expect, it } from "vitest";
import {
  platformProviderCatalog,
  type PlatformProviderKind
} from "@core/platform/TrackerProviderKind";
import {
  createDefaultSettings,
  RunConnectionDiagnosticsHandler,
  RunConnectionDiagnosticsQuery
} from "@modules/settings-management";
import {
  buildConnectionDiagnostics,
  providerDiagnosticProfiles,
  type ManifestNetworkAccess
} from "@modules/settings-management/Domain/ConnectionDiagnostics";

describe("connection diagnostics", () => {
  it("flags missing tokens and missing manifest domains before a provider probe runs", () => {
    const settings = {
      ...createDefaultSettings(),
      activeIssueTracker: "github-enterprise-server" as const,
      activeSourceControl: "github-enterprise-server" as const,
      credentials: {
        platformProfiles: {
          "github-enterprise-server": {
            baseUrl: "https://github.company.test/api/v3",
            repository: "figops/app"
          }
        }
      }
    };
    const manifest: ManifestNetworkAccess = {
      allowedDomains: ["https://api.github.com"]
    };

    const diagnostics = buildConnectionDiagnostics({
      manifest,
      settings,
      target: "issueTracker"
    });

    expect(diagnostics.provider).toBe("github-enterprise-server");
    expect(diagnostics.ready).toBe(false);
    expect(diagnostics.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "settings.diagnostics.token_missing",
          severity: "error"
        }),
        expect.objectContaining({
          code: "settings.diagnostics.manifest_domain_missing",
          fix: expect.stringContaining("https://github.company.test")
        })
      ])
    );
  });

  it("reports implemented capability and token permission status separately", () => {
    const settings = {
      ...createDefaultSettings(),
      activeIssueTracker: "wrike" as const,
      credentials: {
        platformProfiles: {
          wrike: {
            repository: "folder-1",
            token: "wrike-token"
          }
        }
      }
    };

    const diagnostics = buildConnectionDiagnostics({
      manifest: { allowedDomains: ["https://www.wrike.com"] },
      permissionProbe: {
        canReadItems: true,
        canWriteComments: false
      },
      settings,
      target: "issueTracker"
    });

    expect(diagnostics.capabilities).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          capability: "canReadItems",
          implemented: true,
          permitted: true,
          status: "available"
        }),
        expect.objectContaining({
          capability: "canWriteComments",
          implemented: true,
          permitted: false,
          status: "permission-denied"
        }),
        expect.objectContaining({
          capability: "canPushDesignSpec",
          implemented: true,
          permitted: "unknown",
          status: "unknown",
          supportEvidence: expect.objectContaining({
            label: "Credentialed sandbox required",
            releaseEvidenceStatus: "credentialed-sandbox-required"
          })
        })
      ])
    );
  });

  it("marks supported capabilities as permission denied when the runtime probe forbids them", () => {
    const settings = {
      ...createDefaultSettings(),
      activeIssueTracker: "notion" as const,
      credentials: {
        platformProfiles: {
          notion: {
            repository: "data-source-1",
            token: "notion-token"
          }
        }
      }
    };

    const diagnostics = buildConnectionDiagnostics({
      manifest: { allowedDomains: ["https://api.notion.com"] },
      permissionProbe: {
        canReadItems: true,
        canWriteComments: false
      },
      settings,
      target: "issueTracker"
    });

    expect(platformProviderCatalog.notion.implementedCapabilities.canWriteComments).toBe(true);
    expect(diagnostics.capabilities).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          capability: "canWriteComments",
          implemented: true,
          permitted: false,
          status: "permission-denied"
        })
      ])
    );
    expect(diagnostics.ready).toBe(false);
  });

  it("runs through the settings diagnostics query handler", async () => {
    const settings = {
      ...createDefaultSettings(),
      activeIssueTracker: "jira-data-center" as const,
      credentials: {
        jiraDataCenter: {
          baseUrl: "not-a-url",
          token: "jira-token"
        }
      }
    };
    const handler = new RunConnectionDiagnosticsHandler({
      allowedDomains: ["https://jira.company.test"]
    });

    await expect(
      handler.handle(new RunConnectionDiagnosticsQuery(settings, "issueTracker"))
    ).resolves.toEqual(
      expect.objectContaining({
        provider: "jira-data-center",
        ready: false,
        checks: expect.arrayContaining([
          expect.objectContaining({
            code: "settings.diagnostics.base_url_invalid"
          })
        ])
      })
    );
  });

  it("runs live provider probes while keeping the Promise handler boundary", async () => {
    const settings = {
      ...createDefaultSettings(),
      activeIssueTracker: "linear" as const,
      credentials: {
        platformProfiles: {
          linear: {
            repository: "ENG",
            token: "linear-token"
          }
        }
      }
    };
    const handler = new RunConnectionDiagnosticsHandler(
      { allowedDomains: ["https://api.linear.app"] },
      {
        probe: async () => ({
          permissions: {
            canReadItems: true
          }
        })
      }
    );
    const query = new RunConnectionDiagnosticsQuery(settings, "issueTracker");

    await expect(handler.handle(query)).resolves.toEqual(
      expect.objectContaining({
        provider: "linear",
        capabilities: expect.arrayContaining([
          expect.objectContaining({
            capability: "canReadItems",
            status: "available"
          })
        ])
      })
    );
  });

  it("uses a runtime permission probe to report token-scope gaps", async () => {
    const settings = {
      ...createDefaultSettings(),
      activeIssueTracker: "notion" as const,
      credentials: {
        platformProfiles: {
          notion: {
            repository: "data-source-1",
            token: "notion-token"
          }
        }
      }
    };
    const handler = new RunConnectionDiagnosticsHandler(
      { allowedDomains: ["https://api.notion.com"] },
      {
        probe: async () => ({
          permissions: {
            canReadItems: true,
            canWriteComments: false
          }
        })
      }
    );

    await expect(
      handler.handle(new RunConnectionDiagnosticsQuery(settings, "issueTracker"))
    ).resolves.toEqual(
      expect.objectContaining({
        provider: "notion",
        capabilities: expect.arrayContaining([
          expect.objectContaining({
            capability: "canReadItems",
            status: "available"
          }),
          expect.objectContaining({
            capability: "canWriteComments",
            status: "permission-denied"
          })
        ])
      })
    );
  });

  it("does not run provider probes while blocking local setup errors remain", async () => {
    let probeCalls = 0;
    const settings = {
      ...createDefaultSettings(),
      activeIssueTracker: "github-enterprise-server" as const,
      credentials: {
        platformProfiles: {
          "github-enterprise-server": {
            baseUrl: "https://github.company.test/api/v3",
            repository: "figops/app"
          }
        }
      }
    };
    const handler = new RunConnectionDiagnosticsHandler(
      { allowedDomains: ["https://github.company.test"] },
      {
        probe: async () => {
          probeCalls += 1;
          return { permissions: { canReadItems: true } };
        }
      }
    );

    const diagnostics = await handler.handle(
      new RunConnectionDiagnosticsQuery(settings, "issueTracker")
    );

    expect(probeCalls).toBe(0);
    expect(diagnostics.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "settings.diagnostics.token_missing"
        })
      ])
    );
  });

  it("includes runtime probe diagnostic checks in the final result", async () => {
    const settings = {
      ...createDefaultSettings(),
      activeIssueTracker: "linear" as const,
      credentials: {
        platformProfiles: {
          linear: {
            repository: "ENG",
            token: "linear-token"
          }
        }
      }
    };
    const handler = new RunConnectionDiagnosticsHandler(
      { allowedDomains: ["https://api.linear.app"] },
      {
        probe: async () => ({
          permissions: {},
          checks: [
            {
              code: "settings.diagnostics.provider_probe_failed",
              label: "Provider probe",
              message: "Linear could not complete a live permission probe.",
              severity: "error"
            }
          ]
        })
      }
    );

    await expect(
      handler.handle(new RunConnectionDiagnosticsQuery(settings, "issueTracker"))
    ).resolves.toEqual(
      expect.objectContaining({
        ready: false,
        checks: expect.arrayContaining([
          expect.objectContaining({
            code: "settings.diagnostics.provider_probe_failed"
          })
        ])
      })
    );
  });

  it("flags GitHub repository identifiers that are not owner/repo", () => {
    const settings = {
      ...createDefaultSettings(),
      activeSourceControl: "github" as const,
      credentials: {
        platformProfiles: {
          github: {
            repository: "figops",
            token: "github-token"
          }
        }
      }
    };

    const diagnostics = buildConnectionDiagnostics({
      manifest: { allowedDomains: ["https://api.github.com"] },
      settings,
      target: "sourceControl"
    });

    expect(diagnostics.ready).toBe(false);
    expect(diagnostics.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "settings.diagnostics.repository_format_invalid",
          label: "Repository format",
          severity: "error",
          message: expect.stringContaining("owner/repo")
        })
      ])
    );
  });

  it("keeps provider-specific diagnostic guidance for every cataloged platform", () => {
    const providerKinds = Object.keys(platformProviderCatalog).sort();
    const profileKinds = Object.keys(providerDiagnosticProfiles).sort();

    expect(profileKinds).toEqual(providerKinds);
    expect(providerDiagnosticProfiles.none.probeMode).toBe("not-applicable");

    for (const provider of providerKinds.filter(
      (provider) => provider !== "none"
    ) as PlatformProviderKind[]) {
      const profile = providerDiagnosticProfiles[provider];

      expect(profile.requiredScopes.length).toBeGreaterThan(0);
      expect(profile.pluginChecks.length).toBeGreaterThan(0);
      expect(profile.backendAssistedChecks.length).toBeGreaterThan(0);
    }
  });

  it("includes provider-specific deep-scope diagnostics in the result", () => {
    const settings = {
      ...createDefaultSettings(),
      activeIssueTracker: "asana" as const,
      credentials: {
        platformProfiles: {
          asana: {
            repository: "project-gid",
            token: "asana-token"
          }
        }
      }
    };

    const diagnostics = buildConnectionDiagnostics({
      manifest: { allowedDomains: ["https://app.asana.com"] },
      settings,
      target: "issueTracker"
    });

    expect(diagnostics.providerDiagnostics).toEqual(
      expect.objectContaining({
        provider: "asana",
        probeMode: "plugin-basic",
        requiredScopes: expect.arrayContaining([expect.stringMatching(/task/i)]),
        backendAssistedChecks: expect.arrayContaining([expect.stringMatching(/safe write/i)])
      })
    );
  });

  it("reports when deep provider diagnostics require backend assistance", async () => {
    const settings = {
      ...createDefaultSettings(),
      activeIssueTracker: "microsoft-planner" as const,
      credentials: {
        platformProfiles: {
          "microsoft-planner": {
            repository: "plan-id",
            token: "graph-token"
          }
        }
      }
    };
    const handler = new RunConnectionDiagnosticsHandler(
      { allowedDomains: ["https://graph.microsoft.com"] },
      {
        probe: async () => ({
          checks: [
            {
              code: "settings.diagnostics.backend_assisted_scope_probe_required",
              label: "Backend-assisted scope probe",
              message:
                "Microsoft Planner needs backend-assisted diagnostics for tenant policy and admin-consented Graph scopes.",
              severity: "warning"
            }
          ],
          permissions: {}
        })
      }
    );

    await expect(
      handler.handle(new RunConnectionDiagnosticsQuery(settings, "issueTracker"))
    ).resolves.toEqual(
      expect.objectContaining({
        checks: expect.arrayContaining([
          expect.objectContaining({
            code: "settings.diagnostics.backend_assisted_scope_probe_required",
            severity: "warning"
          })
        ]),
        ready: true
      })
    );
  });
});
