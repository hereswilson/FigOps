import type { IStorageProvider } from "@core/storage/IStorageProvider";
import { createStorageBackedDesignComparisonHistory, type PluginDataDocument } from "@modules/implementation-intake/Infrastructure/StorageBackedDesignComparisonHistory";
import { buildHandoffBaseline, compareDesignToHandoffBaseline } from "@modules/task-management/Domain/HandoffLifecycle";

export const createDesignComparisonHistory = (options: {
  readonly storage: IStorageProvider;
  readonly document?: PluginDataDocument;
}) => createStorageBackedDesignComparisonHistory({
  ...options,
  compiler: {
    build: (designAst, createdAt) => buildHandoffBaseline({ designAst, componentMap: { entries: [] }, createdAt, handoffId: createdAt }),
    compare: compareDesignToHandoffBaseline
  }
});
