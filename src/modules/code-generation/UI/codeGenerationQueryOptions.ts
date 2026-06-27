import { queryOptions } from "@tanstack/react-query";
import type { CodegenFramework } from "@core/codegen/ComponentMap";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { figOpsQueryKeys } from "@core/ui/queryKeys";
import { GetActiveSettingsQuery } from "@modules/settings-management/PublicAPI";
import { GetHandoffPreparationQuery } from "../PublicAPI/messages";

export const codegenActiveSettingsQueryOptions = (bridge: PluginBridgeClient) =>
  queryOptions({
    queryKey: figOpsQueryKeys.settings.active,
    queryFn: () => bridge.send(new GetActiveSettingsQuery())
  });

export const handoffPreparationQueryOptions = (
  bridge: PluginBridgeClient,
  framework: CodegenFramework
) =>
  queryOptions({
    enabled: false,
    queryKey: figOpsQueryKeys.codegen.handoffPreparation(framework),
    queryFn: () => bridge.send(new GetHandoffPreparationQuery(framework))
  });
