import type { Command } from "@core/messaging/contracts";

const AppRuntimeMessageTypes = {
  resizePluginUi: "app.resizePluginUi"
} as const;

export type PluginUiSizePreset = "compact" | "standard" | "wide";

export interface PluginUiSize {
  readonly height: number;
  readonly width: number;
}

export const pluginUiSizePresets: Record<PluginUiSizePreset, PluginUiSize> = {
  compact: { width: 380, height: 640 },
  standard: { width: 520, height: 720 },
  wide: { width: 720, height: 720 }
};

export class ResizePluginUiCommand implements Command<boolean> {
  readonly type = AppRuntimeMessageTypes.resizePluginUi;
  readonly __response?: boolean;

  constructor(
    readonly preset: PluginUiSizePreset,
    readonly size: PluginUiSize = pluginUiSizePresets[preset]
  ) {}
}

export interface PluginRelaunchRuntimeEvent {
  readonly command?: string;
  readonly kind: "figops-runtime-event";
  readonly parameters?: Record<string, string>;
  readonly type: "app.relaunch";
}

export const isPluginRelaunchRuntimeEvent = (
  value: unknown
): value is PluginRelaunchRuntimeEvent => {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const message = value as Partial<PluginRelaunchRuntimeEvent>;
  return message.kind === "figops-runtime-event" && message.type === "app.relaunch";
};

export const isResizePluginUiCommand = (
  value: unknown
): value is ResizePluginUiCommand => {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const message = value as Partial<ResizePluginUiCommand>;
  if (message.type !== AppRuntimeMessageTypes.resizePluginUi) {
    return false;
  }

  if (
    message.preset !== "compact" &&
    message.preset !== "standard" &&
    message.preset !== "wide"
  ) {
    return false;
  }

  const size = message.size;
  return (
    typeof size === "object" &&
    size !== null &&
    Number.isInteger(size.width) &&
    Number.isInteger(size.height) &&
    size.width >= 320 &&
    size.width <= 900 &&
    size.height >= 480 &&
    size.height <= 900
  );
};
