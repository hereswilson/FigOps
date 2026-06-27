import { ensureFigmaMainRuntimeGlobals } from "./figmaMainRuntimeGlobals";

ensureFigmaMainRuntimeGlobals();

export const figOpsPluginBoot = import("./pluginRuntime").then(({ bootFigOpsPlugin }) => bootFigOpsPlugin());
