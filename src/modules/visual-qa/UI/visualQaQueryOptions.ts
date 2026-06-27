import { queryOptions } from "@tanstack/react-query";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { figOpsQueryKeys } from "@core/ui/queryKeys";
import type { OverlayState } from "../PublicAPI/contracts";
import { CaptureOverlaySnapshotQuery } from "../PublicAPI/messages";

const defaultOverlayState: OverlayState = {
  opacity: 0.5,
  position: { x: 0, y: 0 }
};

export const captureOverlayQueryOptions = (bridge: PluginBridgeClient) =>
  queryOptions({
    enabled: false,
    initialData: defaultOverlayState,
    queryKey: figOpsQueryKeys.visualQa.overlay,
    queryFn: () => bridge.send(new CaptureOverlaySnapshotQuery())
  });
