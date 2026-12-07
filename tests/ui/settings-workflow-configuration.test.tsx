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

const deferred = <T,>() => {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

const createSettingsBridge = (): PluginBridgeClient => ({
  send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
    if (message.type === "settings.getSettingsPanelReadModel") {
      const settings = { ...createDefaultSettings(), providerSelectionConfigured: true };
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
        provider: message.settings.activeDocumentationProvider,
        providerLabel: "Notion",
        providerDiagnostics: {
          provider: message.settings.activeDocumentationProvider,
          probeMode: "plugin-basic",
          pluginChecks: ["Validate documentation provider reachability."],
          requiredScopes: ["Notion documentation page read"],
          backendAssistedChecks: []
        },
        ready: true,
        checks: [],
        capabilities: [
          {
            capability: "canPublishDocs",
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

    if (message.type === "settings.clearCredentials") {
      return { ...createDefaultSettings(), credentials: {} } as TResponse;
    }

    return {} as TResponse;
  }) as unknown as PluginBridgeClient["send"],
  publish: vi.fn()
});

const advanceToAddCredentials = async () => {
  await screen.findByLabelText("Issue Tracker");
  fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));
};

const advanceToSaveSettings = async () => {
  await advanceToAddCredentials();
  fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));
  fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));
};

describe("settings workflow configuration", () => {
  it("keeps setup actions disabled until saved settings finish loading", async () => {
    const loading = deferred<{
      settings: ReturnType<typeof createDefaultSettings>;
      componentMapJson: string;
      credentialSections: readonly { readonly kind: string; readonly provider: string; readonly role: string }[];
    }>();
    const send = vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
      if (message.type === "settings.getSettingsPanelReadModel") {
        return loading.promise as Promise<TResponse>;
      }

      return {} as TResponse;
    });
    const bridge: PluginBridgeClient = {
      send: send as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };

    renderSettingsPanel(bridge);

    expect(await screen.findByRole("status", { name: "Settings loading" }))
      .toHaveTextContent("Loading saved settings.");
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Run diagnostics" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Clear stored credentials" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next setup step" })).toBeDisabled();
    expect(screen.queryByLabelText("Issue Tracker")).not.toBeInTheDocument();

    const settings = createDefaultSettings();
    loading.resolve({
      settings,
      componentMapJson: JSON.stringify(settings.componentMap.entries, null, 2),
      credentialSections: [
        { kind: "azure-devops", provider: "azure-devops", role: "issueTracker" }
      ]
    });

    expect(await screen.findByLabelText("Issue Tracker")).toBeEnabled();
    expect(screen.getByRole("button", { name: "Clear stored credentials" })).toBeEnabled();
  });

  it("normalizes older settings payloads before rendering provider controls", async () => {
    const bridge: PluginBridgeClient = {
      send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
        if (message.type === "settings.getSettingsPanelReadModel") {
          const {
            activeDocumentationProvider: _legacyMissing,
            providerSelectionConfigured: _newProviderSelectionFlag,
            ...legacySettings
          } = {
            ...createDefaultSettings(),
            activeProvider: "jira-cloud" as const,
            activeIssueTracker: "jira-cloud" as const,
            activeSourceControl: "none" as const
          };
          return {
            settings: legacySettings,
            componentMapJson: "[]",
            credentialSections: [
              { kind: "azure-devops", provider: "azure-devops", role: "issueTracker" }
            ]
          } as TResponse;
        }

        return {} as TResponse;
      }) as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };

    renderSettingsPanel(bridge);

    await waitFor(() => expect(screen.getByLabelText("Issue Tracker")).toHaveValue("jira-cloud"));
    expect(screen.getByLabelText("Documentation Provider")).toHaveValue("confluence");
    expect(screen.queryByRole("region", { name: "Confluence credentials" }))
      .not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));

    expect(await screen.findByRole("region", { name: "Confluence credentials" }))
      .toBeInTheDocument();
  });

  it("lets users choose the documentation provider and runs diagnostics against that selection", async () => {
    const bridge = createSettingsBridge();
    const send = vi.mocked(bridge.send);

    renderSettingsPanel(bridge);

    const documentationProvider = await screen.findByLabelText("Documentation Provider");
    expect(within(documentationProvider).getByRole("option", { name: "Confluence" }))
      .toBeInTheDocument();
    expect(within(documentationProvider).getByRole("option", { name: "Notion" }))
      .toBeInTheDocument();
    expect(within(documentationProvider).getByRole("option", { name: "Coda" }))
      .toBeInTheDocument();

    fireEvent.change(documentationProvider, { target: { value: "notion" } });
    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));

    const notionCredentials = screen.getByRole("region", { name: "Notion credentials" });
    expect(within(notionCredentials).getByLabelText("Token / API Key")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Diagnostic Target"), {
      target: { value: "documentation" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Run diagnostics" }));

    await waitFor(() =>
      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "settings.runConnectionDiagnostics",
          target: "documentation",
          settings: expect.objectContaining({
            activeDocumentationProvider: "notion"
          })
        })
      )
    );
  });

  it("requires confirmation before clearing credentials and supports cancel", async () => {
    const bridge = createSettingsBridge();
    const send = vi.mocked(bridge.send);
    const clearCalls = () =>
      send.mock.calls.filter(([message]) => message.type === "settings.clearCredentials");

    renderSettingsPanel(bridge);

    await screen.findByLabelText("Issue Tracker");
    fireEvent.click(screen.getByRole("button", { name: "Clear stored credentials" }));

    expect(clearCalls()).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Confirm clear stored credentials" }))
      .toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(clearCalls()).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Clear stored credentials" }))
      .toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Clear stored credentials" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm clear stored credentials" }));

    await waitFor(() => expect(clearCalls()).toHaveLength(1));
  });

  it("blocks peer settings actions while credentials are being cleared", async () => {
    const clearCredentials = deferred<ReturnType<typeof createDefaultSettings>>();
    const send = vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
      if (message.type === "settings.getSettingsPanelReadModel") {
        const settings = { ...createDefaultSettings(), providerSelectionConfigured: true };
        return {
          settings,
          componentMapJson: JSON.stringify(settings.componentMap.entries, null, 2),
          credentialSections: [
            { kind: "azure-devops", provider: "azure-devops", role: "issueTracker" }
          ]
        } as TResponse;
      }

      if (message.type === "settings.clearCredentials") {
        return clearCredentials.promise as Promise<TResponse>;
      }

      if (message.type === "settings.validateCredentials") {
        return { valid: true, errors: [], warnings: [] } as TResponse;
      }

      if (message.type === "settings.runConnectionDiagnostics") {
        return {
          provider: "azure-devops",
          providerLabel: "Azure DevOps",
          ready: true,
          checks: [],
          capabilities: []
        } as TResponse;
      }

      return {} as TResponse;
    });
    const bridge: PluginBridgeClient = {
      send: send as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };

    renderSettingsPanel(bridge);

    await screen.findByLabelText("Issue Tracker");
    fireEvent.click(screen.getByRole("button", { name: "Clear stored credentials" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm clear stored credentials" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Confirm clear stored credentials" }))
        .toBeDisabled()
    );
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Run diagnostics" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next setup step" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));

    expect(send.mock.calls.filter(([message]) => message.type === "settings.clearCredentials"))
      .toHaveLength(1);
    expect(send.mock.calls.filter(([message]) => message.type === "settings.validateCredentials"))
      .toHaveLength(0);
    expect(send.mock.calls.filter(([message]) => message.type === "settings.runConnectionDiagnostics"))
      .toHaveLength(0);

    clearCredentials.resolve(createDefaultSettings());

    expect(await screen.findByText("Credentials cleared.")).toBeInTheDocument();
  });

  it("keeps save disabled with pending copy while settings validation is in flight", async () => {
    const validation = deferred<{ valid: boolean; errors: string[]; warnings: string[] }>();
    const send = vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
      if (message.type === "settings.getSettingsPanelReadModel") {
        const settings = { ...createDefaultSettings(), providerSelectionConfigured: true };
        return {
          settings,
          componentMapJson: JSON.stringify(settings.componentMap.entries, null, 2),
          credentialSections: [
            { kind: "azure-devops", provider: "azure-devops", role: "issueTracker" }
          ]
        } as TResponse;
      }

      if (message.type === "settings.validateCredentials") {
        return validation.promise as Promise<TResponse>;
      }

      if (message.type === "settings.saveSettings") {
        return message.settings as TResponse;
      }

      return {} as TResponse;
    });
    const bridge: PluginBridgeClient = {
      send: send as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };

    renderSettingsPanel(bridge);

    await advanceToSaveSettings();
    const saveButton = screen.getByRole("button", { name: "Save" });
    fireEvent.click(saveButton);
    fireEvent.click(saveButton);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Saving" })).toBeDisabled()
    );
    expect(
      send.mock.calls.filter(([message]) => message.type === "settings.validateCredentials")
    ).toHaveLength(1);

    validation.resolve({ valid: true, errors: [], warnings: [] });

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Save" })).toBeEnabled()
    );
  });

  it("keeps diagnostics disabled with pending copy while a run is in flight", async () => {
    const diagnostics = deferred<any>();
    const send = vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
      if (message.type === "settings.getSettingsPanelReadModel") {
        const settings = { ...createDefaultSettings(), providerSelectionConfigured: true };
        return {
          settings,
          componentMapJson: JSON.stringify(settings.componentMap.entries, null, 2),
          credentialSections: [
            { kind: "azure-devops", provider: "azure-devops", role: "issueTracker" }
          ]
        } as TResponse;
      }

      if (message.type === "settings.runConnectionDiagnostics") {
        return diagnostics.promise as Promise<TResponse>;
      }

      return {} as TResponse;
    });
    const bridge: PluginBridgeClient = {
      send: send as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };

    renderSettingsPanel(bridge);

    await advanceToAddCredentials();
    const diagnosticsButton = screen.getByRole("button", { name: "Run diagnostics" });
    fireEvent.click(diagnosticsButton);
    fireEvent.click(diagnosticsButton);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Running diagnostics" })).toBeDisabled()
    );
    expect(
      send.mock.calls.filter(([message]) => message.type === "settings.runConnectionDiagnostics")
    ).toHaveLength(1);

    diagnostics.resolve({
      provider: "azure-devops",
      providerLabel: "Azure DevOps",
      ready: true,
      checks: [],
      capabilities: []
    });

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Run diagnostics" })).toBeEnabled()
    );
  });

  it("freezes setup navigation and active controls while diagnostics are running", async () => {
    const diagnostics = deferred<any>();
    const send = vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
      if (message.type === "settings.getSettingsPanelReadModel") {
        const settings = { ...createDefaultSettings(), providerSelectionConfigured: true };
        return {
          settings,
          componentMapJson: JSON.stringify(settings.componentMap.entries, null, 2),
          credentialSections: [
            { kind: "azure-devops", provider: "azure-devops", role: "issueTracker" }
          ]
        } as TResponse;
      }

      if (message.type === "settings.runConnectionDiagnostics") {
        return diagnostics.promise as Promise<TResponse>;
      }

      return {} as TResponse;
    });
    const bridge: PluginBridgeClient = {
      send: send as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };

    renderSettingsPanel(bridge);

    await screen.findByLabelText("Issue Tracker");
    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));
    fireEvent.click(screen.getByRole("button", { name: "Run diagnostics" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Running diagnostics" }))
        .toBeDisabled()
    );
    expect(screen.getByRole("button", { name: "Previous setup step" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next setup step" })).toBeDisabled();
    expect(screen.getByLabelText("Diagnostic Target")).toBeDisabled();

    diagnostics.resolve({
      provider: "azure-devops",
      providerLabel: "Azure DevOps",
      ready: true,
      checks: [],
      capabilities: []
    });

    await screen.findByRole("region", { name: "Connection diagnostics" });
  });

  it("offers every supported codegen target as a settings default", async () => {
    const bridge = createSettingsBridge();
    const send = vi.mocked(bridge.send);
    const expectedFrameworks = [
      "MudBlazor",
      "Radzen",
      "Plain Razor",
      "React JSX",
      "MUI",
      "Ant Design",
      "shadcn/Radix",
      "Vue SFC",
      "Angular",
      "Web Components / Lit",
      "Svelte",
      "React Native",
      "Flutter",
      ".NET MAUI",
      "Ionic",
      "Solid JSX",
      "Qwik",
      "Astro",
      "Tailwind HTML",
      "HTML/CSS",
      "Storybook",
      "CSS Modules",
      "Sass/SCSS",
      "Styled Components",
      "Email HTML",
      "Style Dictionary",
      "Component Map Schema"
    ];

    renderSettingsPanel(bridge);

    const frameworkSelect = await screen.findByLabelText("Default Codegen Framework");
    expectedFrameworks.forEach((framework) => {
      expect(within(frameworkSelect).getByRole("option", { name: framework }))
        .toBeInTheDocument();
    });

    fireEvent.change(frameworkSelect, { target: { value: "emailHtml" } });
    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));
    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));
    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "settings.saveSettings",
          settings: expect.objectContaining({
            defaultFramework: "emailHtml"
          })
        })
      )
    );
  });
});
