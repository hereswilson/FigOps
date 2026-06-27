import { queryOptions } from "@tanstack/react-query";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { figOpsQueryKeys } from "@core/ui/queryKeys";
import type {
  AppSettings,
  ConnectionDiagnosticTarget
} from "../PublicAPI/contracts";
import {
  GetSettingsPanelReadModelQuery,
  RunConnectionDiagnosticsQuery
} from "../PublicAPI/messages";
import {
  buildSettingsPanelReadModelForUi,
  createDefaultSettingsPanelReadModel
} from "./SettingsPanelModel";

export const settingsPanelQueryOptions = (bridge: PluginBridgeClient) =>
  queryOptions({
    queryKey: figOpsQueryKeys.settings.panel,
    queryFn: async () => {
      const readModel = await bridge.send(new GetSettingsPanelReadModelQuery());
      return buildSettingsPanelReadModelForUi(readModel.settings);
    },
    placeholderData: createDefaultSettingsPanelReadModel
  });

export const settingsConnectionDiagnosticsQueryOptions = (
  bridge: PluginBridgeClient,
  settings: AppSettings,
  target: ConnectionDiagnosticTarget
) =>
  queryOptions({
    enabled: false,
    queryKey: figOpsQueryKeys.settings.diagnostics(target),
    queryFn: () => bridge.send(new RunConnectionDiagnosticsQuery(settings, target))
  });
