import { QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { CodeGenerationPanel } from "@modules/code-generation/UI/CodeGenerationPanel";
import { DocumentationPanel } from "@modules/documentation-management/UI/DocumentationPanel";
import { ImplementationIntakePanel } from "@modules/implementation-intake/UI/ImplementationIntakePanel";
import { SettingsPanel } from "@modules/settings-management/UI/SettingsPanel";
import { TaskPanel } from "@modules/task-management/UI/TaskPanel";
import { VisualQaPanel } from "@modules/visual-qa/UI/VisualQaPanel";
import {
  createBrowserPluginBridge,
  type PluginBridgeClient
} from "@core/plugin-bridge/PluginBridge";
import { AppAsyncActivityIndicator } from "./AppAsyncActivityIndicator";
import { AppErrorBoundary, AppErrorLiveRegion } from "./AppErrorBoundary";
import { HandoffHomePanel } from "./WorkflowHomePanel";
import {
  RuntimeContextNotice,
  ResizePresetControls,
  SyncCenterToggle
} from "./WorkflowShellControls";
import { SyncCenterDrawer } from "./SyncCenterDrawer";
import { WorkflowStepper } from "./WorkflowStepper";
import {
  workflowPanelLabels,
  type WorkflowId
} from "./WorkflowNavigation";
import {
  isPluginRelaunchRuntimeEvent,
  type PluginUiSizePreset,
  type PluginRelaunchRuntimeEvent
} from "./PluginUiRuntimeMessages";
import {
  GetUiPreferencesQuery,
  UpdateUiPreferencesCommand,
  normalizeUiPreferences,
  type UiPreferencesPatch
} from "./UiPreferences";
import { createFigOpsQueryClient } from "./queryClient";

interface AppProps {
  readonly bridge?: PluginBridgeClient;
}

interface WorkflowShellProps {
  readonly bridge: PluginBridgeClient;
}

interface ActiveWorkflowPanelProps {
  readonly activeWorkflow: WorkflowId;
  readonly bridge: PluginBridgeClient;
  readonly lastTaskItemId: string | null;
  readonly runtimeEvent: PluginRelaunchRuntimeEvent | null;
  readonly onActivateWorkflow: (workflowId: WorkflowId) => void;
  readonly onActiveTaskItemChange: (itemId: string) => void;
  readonly onOpenSync: () => void;
}

const ActiveWorkflowPanel = ({
  activeWorkflow,
  bridge,
  lastTaskItemId,
  runtimeEvent,
  onActiveTaskItemChange,
  onActivateWorkflow,
  onOpenSync
}: ActiveWorkflowPanelProps) => {
  if (activeWorkflow === "home") {
    return (
      <HandoffHomePanel
        bridge={bridge}
        onActivateWorkflow={onActivateWorkflow}
        onOpenSync={onOpenSync}
      />
    );
  }

  if (activeWorkflow === "tasks" || activeWorkflow === "status") {
    return (
      <TaskPanel
        bridge={bridge}
        initialItemId={runtimeEvent?.parameters?.["work-item"] ?? lastTaskItemId ?? undefined}
        onActiveItemIdChange={onActiveTaskItemChange}
      />
    );
  }

  if (activeWorkflow === "code" || activeWorkflow === "generate") {
    return (
      <CodeGenerationPanel
        bridge={bridge}
        primaryAction={activeWorkflow === "code" ? "analyze" : "generate"}
      />
    );
  }

  if (activeWorkflow === "map") {
    return <ImplementationIntakePanel bridge={bridge} />;
  }

  if (activeWorkflow === "sync") {
    return (
      <>
        <SyncCenterDrawer bridge={bridge} />
        <DocumentationPanel bridge={bridge} />
      </>
    );
  }

  if (activeWorkflow === "qa") {
    return <VisualQaPanel bridge={bridge} />;
  }

  return <SettingsPanel bridge={bridge} />;
};

export const App = ({ bridge: providedBridge }: AppProps) => {
  const bridge = useMemo(() => providedBridge ?? createBrowserPluginBridge(), [providedBridge]);
  const queryClient = useMemo(() => createFigOpsQueryClient(), []);

  return (
    <QueryClientProvider client={queryClient}>
      <WorkflowShell bridge={bridge} />
    </QueryClientProvider>
  );
};

const WorkflowShell = ({ bridge }: WorkflowShellProps) => {
  const [activeWorkflow, setActiveWorkflow] = useState<WorkflowId>("home");
  const [sizePreset, setSizePreset] = useState<PluginUiSizePreset>("standard");
  const [syncCenterOpen, setSyncCenterOpen] = useState(false);
  const [lastTaskItemId, setLastTaskItemId] = useState<string | null>(null);
  const [runtimeEvent, setRuntimeEvent] = useState<PluginRelaunchRuntimeEvent | null>(null);
  const runtimeEventReceived = useRef(false);
  const sizePreferenceTouched = useRef(false);
  const workflowPreferenceTouched = useRef(false);
  const activePanelLabel = workflowPanelLabels[activeWorkflow];

  useEffect(() => {
    let cancelled = false;

    void bridge
      .send(new GetUiPreferencesQuery())
      .then((restoredPreferences) => {
        if (cancelled) {
          return;
        }

        const preferences = normalizeUiPreferences(restoredPreferences);
        if (!sizePreferenceTouched.current && preferences.sizePreset !== "standard") {
          setSizePreset(preferences.sizePreset);
        }
        if (
          !runtimeEventReceived.current &&
          !workflowPreferenceTouched.current &&
          preferences.lastWorkflow !== "home"
        ) {
          setActiveWorkflow(preferences.lastWorkflow);
        }
      })
      .catch(() => {
        // Preference restore is best-effort; defaults keep the plugin usable.
      });

    return () => {
      cancelled = true;
    };
  }, [bridge]);

  useEffect(() => {
    const handleRuntimeEvent = (event: MessageEvent) => {
      const message = event.data?.pluginMessage;
      if (isPluginRelaunchRuntimeEvent(message)) {
        runtimeEventReceived.current = true;
        setRuntimeEvent(message);
        if (message.command === "syncFigOps") {
          if (message.parameters?.["work-item"]) {
            setLastTaskItemId(message.parameters["work-item"]);
            setActiveWorkflow("tasks");
          } else {
            setActiveWorkflow("home");
            setSyncCenterOpen(true);
          }
        }
      }
    };

    window.addEventListener("message", handleRuntimeEvent);
    return () => window.removeEventListener("message", handleRuntimeEvent);
  }, []);

  const persistUiPreferences = (preferences: UiPreferencesPatch) => {
    void bridge.send(new UpdateUiPreferencesCommand(preferences)).catch(() => {
      // Preference writes should not block the active workflow.
    });
  };

  const activateWorkflowPanel = (workflowId: WorkflowId) => {
    workflowPreferenceTouched.current = true;
    setActiveWorkflow(workflowId);
    persistUiPreferences({ lastWorkflow: workflowId });
  };

  const updateSizePreset = (nextSizePreset: PluginUiSizePreset) => {
    sizePreferenceTouched.current = true;
    setSizePreset(nextSizePreset);
    persistUiPreferences({ sizePreset: nextSizePreset });
  };

  return (
    <AppErrorBoundary>
      <main className="app-shell">
        <header className="topbar">
          <div>
            <h1>FigOps</h1>
          </div>
          <div className="topbar-actions">
            <ResizePresetControls
              bridge={bridge}
              onSizePresetChange={updateSizePreset}
              sizePreset={sizePreset}
            />
            <SyncCenterToggle
              bridge={bridge}
              isOpen={syncCenterOpen}
              onToggle={() => setSyncCenterOpen((current) => !current)}
            />
          </div>
        </header>
        <AppErrorLiveRegion />
        <AppAsyncActivityIndicator />
        {runtimeEvent ? <RuntimeContextNotice event={runtimeEvent} /> : null}
        <WorkflowStepper
          activeWorkflow={activeWorkflow}
          onActivate={(workflowId) => {
            activateWorkflowPanel(workflowId);
          }}
        />
        {syncCenterOpen ? <SyncCenterDrawer bridge={bridge} /> : null}
        <section
          aria-label={`${activePanelLabel} workflow panel`}
          className="module-stack"
          id={`${activeWorkflow}-workflow-panel`}
        >
          <ActiveWorkflowPanel
            activeWorkflow={activeWorkflow}
            bridge={bridge}
            lastTaskItemId={lastTaskItemId}
            runtimeEvent={runtimeEvent}
            onActiveTaskItemChange={setLastTaskItemId}
            onActivateWorkflow={activateWorkflowPanel}
            onOpenSync={() => setSyncCenterOpen(true)}
          />
        </section>
      </main>
    </AppErrorBoundary>
  );
};
