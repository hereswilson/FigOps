import { Maximize2, Minimize2, PanelRightOpen } from "lucide-react";
import { useState } from "react";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import {
  pluginUiSizePresets,
  ResizePluginUiCommand,
  type PluginRelaunchRuntimeEvent,
  type PluginUiSizePreset
} from "./PluginUiRuntimeMessages";
import { useOutboxReadModel } from "./useOutboxReadModel";

type PluginPanelMode = "expanded" | "minimized";

export const ResizePresetControls = ({
  bridge,
  onSizePresetChange,
  sizePreset
}: {
  readonly bridge: PluginBridgeClient;
  readonly onSizePresetChange: (preset: PluginUiSizePreset) => void;
  readonly sizePreset: PluginUiSizePreset;
}) => {
  const [pendingPreset, setPendingPreset] = useState<PluginUiSizePreset | null>(null);
  const [resizeFeedback, setResizeFeedback] = useState("");
  const panelMode: PluginPanelMode = sizePreset === "compact" ? "minimized" : "expanded";
  const isMinimized = panelMode === "minimized";
  const targetPreset: PluginUiSizePreset = isMinimized ? "standard" : "compact";
  const label = isMinimized ? "Expand panel" : "Minimize panel";
  const icon = isMinimized ? <Maximize2 size={14} /> : <Minimize2 size={14} />;

  const resizePanel = async () => {
    setPendingPreset(targetPreset);
    try {
      await bridge.send(new ResizePluginUiCommand(targetPreset, pluginUiSizePresets[targetPreset]));
      setResizeFeedback("");
      onSizePresetChange(targetPreset);
    } catch {
      setResizeFeedback("Panel size could not be changed.");
      // Keep the current control state if Figma rejects a resize request.
    } finally {
      setPendingPreset(null);
    }
  };

  return (
    <>
      <button
        aria-label={label}
        className="icon-button button-secondary"
        disabled={pendingPreset === targetPreset}
        onClick={() => {
          void resizePanel();
        }}
        title={label}
        type="button"
      >
        {icon}
      </button>
      {resizeFeedback ? (
        <p
          aria-label="Panel size feedback"
          className="notice notice-error"
          role="alert"
        >
          {resizeFeedback}
        </p>
      ) : null}
    </>
  );
};

export const SyncCenterToggle = ({
  bridge,
  isOpen,
  onToggle
}: {
  readonly bridge: PluginBridgeClient;
  readonly isOpen: boolean;
  readonly onToggle: () => void;
}) => {
  const outbox = useOutboxReadModel(bridge);
  const count = outbox.entries.length;

  if (count === 0 && !isOpen) {
    return null;
  }

  return (
    <button
      aria-expanded={isOpen}
      className="button-secondary"
      onClick={onToggle}
      title="Open pending sync"
      type="button"
    >
      <PanelRightOpen size={16} />
      Pending Sync {count}
    </button>
  );
};

export const RuntimeContextNotice = ({
  event
}: {
  readonly event: PluginRelaunchRuntimeEvent;
}) => {
  const workItem = event.parameters?.["work-item"];
  const commandLabel = event.command === "syncFigOps" ? "Sync FigOps" : "FigOps";

  return (
    <p aria-label="Runtime context" className="async-activity" role="status">
      Opened from {commandLabel}
      {workItem ? ` for ${workItem}` : ""}.
    </p>
  );
};
