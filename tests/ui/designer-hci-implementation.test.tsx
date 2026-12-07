import { readFileSync } from "node:fs";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { createFigOpsQueryClient } from "@app/queryClient";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { CodeGenerationPanel } from "@modules/code-generation";
import { createDefaultSettings, SettingsPanel } from "@modules/settings-management";
import { TaskPanel } from "@modules/task-management";
import { VisualQaPanel } from "@modules/visual-qa";

const renderSettings = (bridge: PluginBridgeClient) =>
  render(
    <QueryClientProvider client={createFigOpsQueryClient()}>
      <SettingsPanel bridge={bridge} />
    </QueryClientProvider>
  );

const renderPanel = (ui: ReactNode) =>
  render(<QueryClientProvider client={createFigOpsQueryClient()}>{ui}</QueryClientProvider>);

describe("designer HCI implementation", () => {
  it("keeps compact Figma panels responsive without horizontal-only layouts", () => {
    const css = readFileSync("src/app/styles.css", "utf8");

    expect(css).toContain("@media (max-width: 520px)");
    expect(css).toContain("overflow-wrap: anywhere");
    expect(css).toContain("min-width: 0");
    [
      ".topbar",
      ".panel-header",
      ".status-row",
      ".workflow-stepper",
      ".module-stack",
      ".workflow-home-grid",
      ".field-grid",
      ".setup-steps",
      ".toolbar.split"
    ].forEach((selector) => {
      expect(css, `${selector} should have compact-panel handling`).toContain(selector);
    });
    expect(css).toMatch(/@media \(max-width: 520px\)[\s\S]*grid-template-columns: 1fr/);
    expect(css).toMatch(/\.status-row[\s\S]*overflow-wrap:\s*anywhere/);
    expect(css).toMatch(
      /\.status-badge\s*{[\s\S]*max-width:\s*100%;[\s\S]*overflow-wrap:\s*anywhere/
    );
  });

  it("respects reduced-motion preferences for dense plugin-panel interactions", () => {
    const css = readFileSync("src/app/styles.css", "utf8");

    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toMatch(/transition-duration:\s*0\.01ms/);
    expect(css).toMatch(/animation-duration:\s*0\.01ms/);
    expect(css).toMatch(/scroll-behavior:\s*auto/);
  });

  it("keeps focused controls visible without a sticky duplicate workflow footer", () => {
    const css = readFileSync("src/app/styles.css", "utf8");

    expect(css).toMatch(/\.app-shell\s*{[\s\S]*scroll-padding-bottom:\s*24px/);
    expect(css).toMatch(
      /button:focus-visible,[\s\S]*input:focus-visible,[\s\S]*select:focus-visible,[\s\S]*textarea:focus-visible,[\s\S]*summary:focus-visible[\s\S]*scroll-margin-bottom:\s*24px/
    );
    expect(css).not.toContain(".workflow-footer");
  });

  it("exposes handoff readiness as a semantic progress value with named gaps", async () => {
    renderPanel(<CodeGenerationPanel bridge={createHandoffPreparationBridge()} />);

    fireEvent.click(screen.getByRole("button", { name: "Analyze selection" }));

    const handoff = await screen.findByRole("region", { name: "Handoff preparation" });
    const readiness = within(handoff).getByRole("progressbar", {
      name: "Handoff readiness"
    });
    expect(readiness).toHaveAttribute("aria-valuemin", "0");
    expect(readiness).toHaveAttribute("aria-valuemax", "100");
    expect(readiness).toHaveAttribute("aria-valuenow", "82");
    expect(readiness).toHaveAttribute("aria-valuetext", "82% ready");
    expect(within(handoff).queryByRole("list", { name: "Readiness gaps" }))
      .not.toBeInTheDocument();

    const tokenDetails = within(handoff).getByTestId("handoff-token-details");
    fireEvent.click(within(tokenDetails).getByText("Token details"));

    expect(within(tokenDetails).getByRole("list", { name: "Readiness gaps" }))
      .toHaveTextContent("No tablet breakpoint frame is linked.");
  });

  it("exposes sprint coverage as a semantic progress value with linked/unlinked context", async () => {
    renderPanel(<TaskPanel bridge={createSprintCoverageBridge()} />);

    fireEvent.change(screen.getByLabelText("Sprint"), { target: { value: "Sprint 12" } });
    fireEvent.click(screen.getByRole("button", { name: "Coverage" }));

    const coverage = await screen.findByRole("progressbar", {
      name: "Sprint coverage Sprint 12"
    });
    expect(coverage).toHaveAttribute("aria-valuemin", "0");
    expect(coverage).toHaveAttribute("aria-valuemax", "100");
    expect(coverage).toHaveAttribute("aria-valuenow", "50");
    expect(coverage).toHaveAttribute("aria-valuetext", "2 linked, 2 unlinked");
  });

  it("announces visual baseline decisions as live QA status", async () => {
    renderPanel(<VisualQaPanel bridge={createVisualBaselineBridge()} />);

    fireEvent.click(screen.getByRole("button", { name: "Accept Baseline" }));

    const approvals = await screen.findByRole("region", { name: "Visual baseline approvals" });
    const latest = within(approvals).getByRole("status", {
      name: "Latest baseline decision"
    });
    expect(latest).toHaveTextContent("1 accepted");
    expect(latest).toHaveTextContent("Latest accepted");
  });

  it("presents connection diagnostics as recoverable, named, structured feedback", async () => {
    const bridge = createDiagnosticsBridge();

    renderSettings(bridge);
    await screen.findByLabelText("Issue Tracker");
    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));
    fireEvent.click(await screen.findByRole("button", { name: "Run diagnostics" }));

    const diagnostics = await screen.findByRole("region", { name: "Connection diagnostics" });
    expect(within(diagnostics).getByRole("alert")).toHaveTextContent("Needs attention");
    expect(within(diagnostics).getByRole("list", { name: "Setup issues" })).toHaveTextContent(
      "Next step:"
    );
    expect(within(diagnostics).getByRole("table", { name: "Capability matrix" }))
      .toBeInTheDocument();
    expect(within(diagnostics).getByRole("row", { name: /Read items available/ }))
      .toBeInTheDocument();
    expect(within(diagnostics).getByRole("row", { name: /Read items available Credentialed sandbox required/ }))
      .toBeInTheDocument();
    expect(within(diagnostics).getByRole("row", { name: /Link branches permission denied/ }))
      .toBeInTheDocument();
  });

  it("keeps advanced provider diagnostics disclosed on demand", async () => {
    const bridge = createDiagnosticsBridge({
      providerDiagnostics: {
        provider: "github-enterprise-server",
        probeMode: "plugin-deep",
        pluginChecks: ["Read repository permissions using the GitHub repository endpoint."],
        requiredScopes: ["repo read", "pull requests read"],
        backendAssistedChecks: ["Safe write probes and org policy checks need backend support."]
      }
    });

    renderSettings(bridge);
    await screen.findByLabelText("Issue Tracker");
    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));
    fireEvent.click(await screen.findByRole("button", { name: "Run diagnostics" }));

    const diagnostics = await screen.findByRole("region", { name: "Connection diagnostics" });
    const details = within(diagnostics).getByTestId("provider-diagnostic-details");
    expect(details).not.toHaveAttribute("open");
    expect(within(details).getByText("Provider diagnostic details")).toBeInTheDocument();
    expect(within(details).queryByText("repo read")).not.toBeInTheDocument();

    fireEvent.click(within(details).getByText("Provider diagnostic details"));

    expect(details).toHaveAttribute("open");
    expect(within(details).getByText("repo read")).toBeInTheDocument();
  });

  it("shows successful diagnostics as a clear status with no setup issues", async () => {
    const bridge = createDiagnosticsBridge({
      ready: true,
      checks: [],
      capabilities: [
        {
          capability: "canReadItems",
          implemented: true,
          permitted: true,
          status: "available"
        }
      ]
    });

    renderSettings(bridge);
    await screen.findByLabelText("Issue Tracker");
    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));
    fireEvent.click(await screen.findByRole("button", { name: "Run diagnostics" }));

    const diagnostics = await screen.findByRole("region", { name: "Connection diagnostics" });
    expect(within(diagnostics).getByRole("status")).toHaveTextContent("Ready");
    expect(within(diagnostics).queryByRole("alert")).not.toBeInTheDocument();
    expect(within(diagnostics).getByText("No setup issues detected.")).toBeInTheDocument();
    expect(within(diagnostics).getByText("available")).toHaveClass("status-badge");
  });
});

type DiagnosticsOverrides = Partial<{
  readonly capabilities: readonly Record<string, unknown>[];
  readonly checks: readonly Record<string, unknown>[];
  readonly providerDiagnostics: Record<string, unknown>;
  readonly ready: boolean;
}>;

const createDiagnosticsBridge = (overrides: DiagnosticsOverrides = {}): PluginBridgeClient => ({
  publish: vi.fn(),
  send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
    if (message.type === "settings.getSettingsPanelReadModel") {
      const settings = {
        ...createDefaultSettings(),
        providerSelectionConfigured: true,
        activeIssueTracker: "github-enterprise-server" as const,
        activeSourceControl: "none" as const,
        credentials: {
          platformProfiles: {
            "github-enterprise-server": {
              baseUrl: "https://github.company.test/api/v3",
              repository: "figops/app"
            }
          }
        }
      };
      return {
        componentMapJson: JSON.stringify(settings.componentMap.entries, null, 2),
        credentialSections: [
          {
            kind: "generic-platform",
            provider: "github-enterprise-server",
            role: "issueTracker"
          }
        ],
        settings
      } as TResponse;
    }

    if (message.type === "settings.runConnectionDiagnostics") {
      return {
        provider: "github-enterprise-server",
        providerLabel: "GitHub Enterprise Server",
        ready: overrides.ready ?? false,
        checks: overrides.checks ?? [
          {
            code: "settings.diagnostics.manifest_domain_missing",
            fix: "Add https://github.company.test to networkAccess.allowedDomains before importing the plugin manifest.",
            label: "Manifest domain",
            message: "GitHub Enterprise Server is configured for https://github.company.test.",
            severity: "error"
          }
        ],
        providerDiagnostics: overrides.providerDiagnostics,
        capabilities: overrides.capabilities ?? [
          {
            capability: "canReadItems",
            implemented: true,
            permitted: true,
            supportEvidence: {
              channel: "native-adapter",
              label: "Credentialed sandbox required",
              liveEvidenceMode: "credentialed-sandbox",
              nativePromotion: "native",
              notes: [],
              releaseEvidenceStatus: "credentialed-sandbox-required"
            },
            status: "available"
          },
          {
            capability: "canLinkBranches",
            implemented: true,
            permitted: false,
            status: "permission-denied"
          }
        ]
      } as TResponse;
    }

    return {} as TResponse;
  }) as unknown as PluginBridgeClient["send"]
});

const createHandoffPreparationBridge = (): PluginBridgeClient => ({
  publish: vi.fn(),
  send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
    if (message.type === "codegen.getHandoffPreparation") {
      return {
        tokenInspection: {
          selectedNodeIds: ["button"],
          summary: {
            totalReferences: 1,
            missingTokenWarnings: 0,
            implementationMismatches: 0
          },
          references: [
            {
              nodeId: "button",
              nodeName: "Primary Button",
              property: "fills",
              tokenName: "color.action.primary",
              fallbackValue: "#0033ff",
              depth: 0,
              implementationStatus: "match"
            }
          ]
        },
        readiness: {
          score: 82,
          coverage: {
            breakpoints: ["desktop"],
            mappedComponents: 1,
            totalComponents: 2,
            taggedInteractiveNodes: 1,
            tokenizedNodes: 1,
            totalTokenWarnings: 0
          },
          gaps: [{ kind: "breakpoint", message: "No tablet breakpoint frame is linked." }]
        },
        componentContracts: [
          {
            figmaComponentName: "Primary Button",
            targetComponentName: "Button",
            imports: [],
            props: {},
            variants: [],
            snippets: [{ language: "tsx", code: "<Button>Pay now</Button>" }],
            sourceEvidence: []
          }
        ],
        generationProfile: {
          id: "mui-profile",
          framework: "mui",
          importStyle: "named",
          accessibility: ["Generated snippets preserve labels."],
          tokenNaming: "dot"
        },
        snippet: {
          framework: "mui",
          code: "<Button>Pay now</Button>",
          fileExtension: ".tsx",
          imports: []
        },
        publishReview: {
          summary: "Ready to publish checkout handoff.",
          diff: [],
          rawPayload: {},
          providerTarget: { provider: "github", destination: "figops/app" },
          commitNote: "figops(snippet): review checkout-handoff",
          outboxDraft: {
            operation: "publish-snippet-review",
            payload: {}
          }
        },
        artifactBundle: {
          id: "checkout",
          files: [
            { kind: "snippet", path: "snippets/mui.tsx", content: "<Button>Pay now</Button>" }
          ]
        },
        deliveryProfile: {
          id: "tokens-to-repo",
          tokenFile: "tokens/selection.tokens.json",
          styleDictionary: {
            transforms: ["attribute/cti"],
            platforms: ["css"]
          }
        },
        tokenSetSummary: {
          handoffScope: "Current selection",
          sets: [{ name: "color", tokenCount: 1, nodeCount: 1 }]
        },
        themeModeCoverage: {
          requiredModes: ["light", "dark"],
          coveredModes: ["light"],
          missing: [{ tokenName: "color.action.primary", modes: ["dark"] }],
          complete: false
        }
      } as TResponse;
    }

    return {} as TResponse;
  }) as unknown as PluginBridgeClient["send"]
});

const createSprintCoverageBridge = (): PluginBridgeClient => ({
  publish: vi.fn(),
  send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
    if (message.type === "task.getSprintCoverage") {
      return {
        provider: "azure-devops",
        sprintName: "Sprint 12",
        totalItems: 4,
        linkedItems: 2,
        unlinkedItems: 2,
        coveragePercent: 50
      } as TResponse;
    }

    if (message.type === "task.getOutboxReadModel") {
      return {
        entries: [],
        hasQueuedWrites: false,
        openPluginToSyncMessage:
          "Open this Figma file and run the plugin to retry pending sync items."
      } as TResponse;
    }

    if (message.type === "task.getLocalAuditTimeline") {
      return {
        fileKey: "current-file",
        entries: [],
        hasEntries: false
      } as TResponse;
    }

    return {
      item: null,
      developmentFeed: null,
      acceptanceCriteria: { label: "Acceptance Criteria", isEmpty: true },
      developmentStatus: { pullRequestBadges: [], commitMessages: [], branchNames: [] },
      freshnessBadges: []
    } as TResponse;
  }) as unknown as PluginBridgeClient["send"]
});

const createVisualBaselineBridge = (): PluginBridgeClient => ({
  publish: vi.fn(),
  send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
    if (message.type === "visualQa.captureOverlay") {
      return {
        imageDataUrl: "",
        opacity: 0.5,
        position: { x: 0, y: 0 }
      } as TResponse;
    }

    if (message.type === "visualQa.approveBaseline") {
      return {
        id: "baseline-1",
        status: message.status,
        viewport: { name: "desktop", width: 1440, height: 900 }
      } as TResponse;
    }

    if (message.type === "visualQa.getBaselineSummary") {
      return {
        accepted: 1,
        rejected: 0,
        latestStatus: "accepted",
        viewportLabels: ["desktop 1440x900"]
      } as TResponse;
    }

    return {} as TResponse;
  }) as unknown as PluginBridgeClient["send"]
});
