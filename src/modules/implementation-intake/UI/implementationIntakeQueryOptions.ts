import { queryOptions } from "@tanstack/react-query";
import type { DesignAst } from "@core/design/DesignAst";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { figOpsQueryKeys } from "@core/ui/queryKeys";
import type { ImplementationParserRequest } from "../PublicAPI/contracts";
import { CompareImplementationQuery, GetComponentWorkbenchQuery } from "../PublicAPI/messages";

export const implementationSourceFingerprint = (source: string): string => {
  let hash = 2_166_136_261;

  for (let index = 0; index < source.length; index += 1) {
    hash ^= source.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619);
  }

  return `${source.length}:${(hash >>> 0).toString(36)}`;
};

export const implementationComparisonQueryOptions = (
  bridge: PluginBridgeClient,
  designAst: DesignAst,
  source: string,
  sourceKind: ImplementationParserRequest["sourceKind"],
  sourceId: string
) =>
  queryOptions({
    enabled: false,
    queryKey: figOpsQueryKeys.implementationIntake.comparison(
      sourceKind,
      implementationSourceFingerprint(source)
    ),
    queryFn: () =>
      bridge.send(new CompareImplementationQuery(designAst, source, sourceKind, sourceId))
  });

export const implementationWorkbenchQueryOptions = (
  bridge: PluginBridgeClient,
  designAst: DesignAst,
  source: string,
  sourceKind: ImplementationParserRequest["sourceKind"],
  sourceId: string
) =>
  queryOptions({
    enabled: false,
    queryKey: figOpsQueryKeys.implementationIntake.workbench(
      sourceKind,
      implementationSourceFingerprint(source)
    ),
    queryFn: () =>
      bridge.send(new GetComponentWorkbenchQuery(designAst, source, sourceKind, sourceId))
  });
