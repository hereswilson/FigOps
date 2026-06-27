import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createFigOpsQueryClient } from "@app/queryClient";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { createDefaultSettings, SettingsPanel } from "@modules/settings-management";

const renderSettingsPanel = (bridge: PluginBridgeClient) =>
  render(
    <QueryClientProvider client={createFigOpsQueryClient()}>
      <SettingsPanel bridge={bridge} />
    </QueryClientProvider>
  );

const createSettingsBridge = (): PluginBridgeClient => ({
  send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
    if (message.type === "settings.getSettingsPanelReadModel") {
      const settings = createDefaultSettings();
      return {
        settings,
        componentMapJson: JSON.stringify(settings.componentMap.entries, null, 2),
        credentialSections: [
          { kind: "azure-devops", provider: "azure-devops", role: "issueTracker" },
          { kind: "generic-platform", provider: "confluence", role: "documentation" }
        ]
      } as TResponse;
    }

    if (message.type === "settings.runConnectionDiagnostics") {
      return {
        provider: message.settings.activeIssueTracker,
        providerLabel: "Azure DevOps Cloud",
        providerDiagnostics: {
          provider: message.settings.activeIssueTracker,
          probeMode: "plugin-basic",
          pluginChecks: ["Validate organization, project, repository, and PAT format."],
          requiredScopes: ["Work items read", "Code read"],
          backendAssistedChecks: ["Safe write probes need backend support."]
        },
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
      } as TResponse;
    }

    if (message.type === "settings.validateCredentials") {
      return { valid: true, errors: [], warnings: [] } as TResponse;
    }

    if (message.type === "settings.saveSettings") {
      return message.settings as TResponse;
    }

    return {} as TResponse;
  }) as unknown as PluginBridgeClient["send"],
  publish: vi.fn()
});

const visiblePrimaryButtons = () =>
  screen
    .getAllByRole("button")
    .filter((button) => !button.classList.contains("button-secondary"));

describe("settings progressive disclosure", () => {
  it("starts with only the active provider-selection step content prominent", async () => {
    renderSettingsPanel(createSettingsBridge());

    const activeStep = await screen.findByRole("region", {
      name: "Choose providers setup"
    });

    expect(within(activeStep).getByLabelText("Issue Tracker")).toBeVisible();
    expect(screen.getByRole("listitem", { name: "1 Choose providers needs attention" }))
      .toHaveAttribute("aria-current", "step");
    expect(screen.queryByRole("region", { name: "Azure DevOps credentials" }))
      .not.toBeInTheDocument();
    expect(screen.queryByLabelText("Diagnostic Target")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Component Dictionary Map")).not.toBeInTheDocument();
  });

  it("starts fresh provider dropdowns empty until the user chooses providers", async () => {
    renderSettingsPanel(createSettingsBridge());

    const activeStep = await screen.findByRole("region", {
      name: "Choose providers setup"
    });

    expect(within(activeStep).getByLabelText("Issue Tracker")).toHaveValue("");
    expect(within(activeStep).getByLabelText("Source Control")).toHaveValue("");
  });

  it("shows one primary setup action for the current step", async () => {
    renderSettingsPanel(createSettingsBridge());

    await screen.findByRole("region", { name: "Choose providers setup" });

    const primaryActions = visiblePrimaryButtons();
    expect(primaryActions).toHaveLength(1);
    expect(primaryActions[0]).toHaveAccessibleName("Next setup step");
  });

  it("keeps Save and Run diagnostics inside the guided setup wizard instead of duplicating header actions", async () => {
    renderSettingsPanel(createSettingsBridge());

    await screen.findByRole("region", { name: "Choose providers setup" });

    const settingsHeader = screen.getByRole("heading", { name: "Connect providers" })
      .closest(".panel-header");
    expect(settingsHeader).not.toBeNull();
    expect(within(settingsHeader as HTMLElement).queryByRole("button", { name: "Save" }))
      .not.toBeInTheDocument();
    expect(
      within(settingsHeader as HTMLElement).queryByRole("button", {
        name: "Run diagnostics"
      })
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));

    const wizard = screen.getByRole("region", { name: "Setup wizard" });
    expect(within(wizard).getByRole("button", { name: "Run diagnostics" }))
      .toBeInTheDocument();
  });

  it("keeps component-map and provider diagnostic details collapsed until requested", async () => {
    renderSettingsPanel(createSettingsBridge());

    await screen.findByRole("region", { name: "Choose providers setup" });

    const advancedDetails = screen.getByTestId("settings-advanced-details");
    expect(advancedDetails).not.toHaveAttribute("open");
    expect(screen.queryByLabelText("Component Dictionary Map")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));
    fireEvent.click(screen.getByRole("button", { name: "Run diagnostics" }));

    const diagnostics = await screen.findByRole("region", { name: "Connection diagnostics" });
    const providerDetails = within(diagnostics).getByTestId("provider-diagnostic-details");
    expect(providerDetails).not.toHaveAttribute("open");
    expect(within(providerDetails).queryByText("Work items read")).not.toBeInTheDocument();

    fireEvent.click(within(providerDetails).getByText("Provider diagnostic details"));

    expect(within(providerDetails).getByText("Work items read")).toBeInTheDocument();
  });

  it("keeps concrete examples near credential fields when credentials become active", async () => {
    renderSettingsPanel(createSettingsBridge());

    await screen.findByLabelText("Issue Tracker");
    fireEvent.change(screen.getByLabelText("Issue Tracker"), {
      target: { value: "azure-devops" }
    });

    const credentialsStep = await screen.findByRole("region", {
      name: "Add credentials setup"
    });
    const azureCredentials = within(credentialsStep).getByRole("region", {
      name: "Azure DevOps credentials"
    });
    const confluenceCredentials = within(credentialsStep).getByRole("region", {
      name: "Confluence credentials"
    });

    expect(azureCredentials).toHaveTextContent(
      "Example: organization fabrikam, project Design Systems, repository figops-web."
    );
    expect(confluenceCredentials).toHaveTextContent(
      "Example: base URL not required, repository"
    );
  });

  it("runs diagnostics from the credential step and moves the result into the diagnostics step", async () => {
    const bridge = createSettingsBridge();
    const send = vi.mocked(bridge.send);

    renderSettingsPanel(bridge);

    await screen.findByLabelText("Issue Tracker");
    fireEvent.click(await screen.findByRole("button", { name: "Next setup step" }));
    fireEvent.click(screen.getByRole("button", { name: "Run diagnostics" }));

    await waitFor(() =>
      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({ type: "settings.runConnectionDiagnostics" })
      )
    );
    expect(await screen.findByRole("region", { name: "Run diagnostics setup" }))
      .toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Connection diagnostics" }))
      .toHaveTextContent("Ready");
  });
});
