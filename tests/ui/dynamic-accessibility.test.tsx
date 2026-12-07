import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { SyncCenterDrawer } from "@app/SyncCenterDrawer";
import { createFigOpsQueryClient } from "@app/queryClient";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { CodeGenerationPanel } from "@modules/code-generation";
import { createDefaultSettings, SettingsPanel } from "@modules/settings-management";
import { VisualQaPanel } from "@modules/visual-qa";

const renderWithQueryClient = (ui: ReactNode) =>
  render(
    <QueryClientProvider client={createFigOpsQueryClient()}>{ui}</QueryClientProvider>
  );

const checkA11y = async (container: HTMLElement) =>
  expect((await axe(container)).violations).toHaveLength(0);

const checkA11yWithoutIframes = async (container: HTMLElement) => {
  const clone = container.cloneNode(true) as HTMLElement;
  clone.querySelectorAll("iframe").forEach((frame) => frame.remove());
  return checkA11y(clone);
};

describe("dynamic UI accessibility", () => {
  it("has no automated accessibility violations after high-risk workflow states render", async () => {
    {
      const view = renderWithQueryClient(
        <SettingsPanel bridge={createDynamicAccessibilityBridge()} />
      );
      await screen.findByLabelText("Issue Tracker");
      fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));
      fireEvent.click(screen.getByRole("button", { name: "Run diagnostics" }));
      expect(await screen.findByRole("region", { name: "Connection diagnostics" }))
        .toBeInTheDocument();
      await checkA11y(view.container);
      view.unmount();
    }

    {
      const view = renderWithQueryClient(
        <SyncCenterDrawer bridge={createDynamicAccessibilityBridge()} />
      );
      expect(await screen.findByRole("region", { name: "Pending sync" }))
        .toBeInTheDocument();
      expect(
        await screen.findByRole("button", { name: "Retry pending sync outbox-1" })
      ).toBeInTheDocument();
      await checkA11y(view.container);
      view.unmount();
    }

    {
      const view = renderWithQueryClient(
        <CodeGenerationPanel bridge={createDynamicAccessibilityBridge()} />
      );
      expect(await screen.findByLabelText("Framework")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Generate" }));
      expect(
        await screen.findByRole("alert", { name: "Code generation feedback" })
      ).toHaveTextContent("Snippet could not be generated.");
      await checkA11y(view.container);
      view.unmount();
    }

    {
      const view = renderWithQueryClient(
        <VisualQaPanel bridge={createDynamicAccessibilityBridge()} />
      );
      fireEvent.click(screen.getByRole("button", { name: "Capture ghost overlay" }));
      expect(await screen.findByRole("button", { name: "Move Figma ghost overlay" }))
        .toBeInTheDocument();
      expect(screen.getByTitle("Staging preview")).toBeInTheDocument();
      await checkA11yWithoutIframes(view.container);
      view.unmount();
    }
  });
});

const createDynamicAccessibilityBridge = (): PluginBridgeClient => ({
  publish: vi.fn(async () => undefined),
  send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
    if (message.type === "settings.getSettingsPanelReadModel") {
      const settings = { ...createDefaultSettings(), providerSelectionConfigured: true };
      return {
        componentMapJson: JSON.stringify(settings.componentMap.entries, null, 2),
        credentialSections: [
          { kind: "azure-devops", provider: "azure-devops", role: "issueTracker" }
        ],
        settings
      } as TResponse;
    }

    if (message.type === "settings.runConnectionDiagnostics") {
      return {
        provider: "azure-devops",
        providerLabel: "Azure DevOps Cloud",
        ready: false,
        checks: [
          {
            code: "token.scope.missing",
            label: "Token scope",
            severity: "error",
            message: "Token is missing pull request scope.",
            fix: "Add source-control read scope and run diagnostics again."
          }
        ],
        capabilities: [
          {
            capability: "canReadItems",
            implemented: true,
            permitted: true,
            status: "available",
            supportEvidence: { label: "Fixture covered" }
          },
          {
            capability: "canReadPullRequests",
            implemented: true,
            permitted: false,
            status: "permission-denied",
            supportEvidence: { label: "Credentialed sandbox required" }
          }
        ],
        providerDiagnostics: {
          provider: "azure-devops",
          probeMode: "plugin-deep",
          pluginChecks: ["Read project metadata using a non-mutating request."],
          requiredScopes: ["work item read", "pull request read"],
          backendAssistedChecks: ["Safe write probes need backend support."]
        }
      } as TResponse;
    }

    if (message.type === "task.getOutboxReadModel") {
      return {
        entries: [
          {
            id: "outbox-1",
            operationLabel: "Comment on UX-42",
            status: "failed",
            statusLabel: "failed",
            attemptLabel: "1 of 3 attempts",
            canRetry: true,
            canDiscard: true,
            lastError: "Provider unavailable. Credentials redacted.",
            redactedFieldLabels: ["token"],
            safeDiagnostic: "{\"id\":\"outbox-1\",\"token\":\"[redacted]\"}"
          }
        ],
        hasQueuedWrites: true,
        openPluginToSyncMessage:
          "Open this Figma file and run the plugin to retry pending sync items."
      } as TResponse;
    }

    if (message.type === "settings.getActiveSettings") {
      return { ...createDefaultSettings(), defaultFramework: "plainRazor" } as TResponse;
    }

    if (message.type === "codegen.setFramework") {
      return true as TResponse;
    }

    if (message.type === "codegen.generateSnippet") {
      throw new Error("provider token should stay redacted");
    }

    if (message.type === "visualQa.captureOverlay") {
      return {
        imageDataUrl:
          "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='80'%3E%3Crect width='120' height='80' fill='%232563eb'/%3E%3C/svg%3E",
        opacity: 0.5,
        position: { x: 0, y: 0 }
      } as TResponse;
    }

    if (message.type === "visualQa.loadTarget") {
      return { loadedAt: "2026-06-09T00:00:00.000Z", url: message.url } as TResponse;
    }

    if (message.type === "visualQa.getBaselineSummary") {
      return {
        accepted: 0,
        latestStatus: null,
        rejected: 0,
        viewportLabels: []
      } as TResponse;
    }

    return {} as TResponse;
  }) as unknown as PluginBridgeClient["send"]
});
