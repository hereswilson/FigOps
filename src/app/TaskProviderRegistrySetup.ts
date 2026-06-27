import { StorageBackedCacheProvider } from "@core/cache/StorageBackedCacheProvider";
import type { IStorageProvider } from "@core/storage/IStorageProvider";
import { NamespacedStorageProvider } from "@core/storage/NamespacedStorageProvider";
import { InMemoryTaskWriter } from "@modules/task-management/Infrastructure/InMemoryTaskWriter";
import { StaticTaskProviderRegistry } from "@modules/task-management/Infrastructure/StaticTaskProviderRegistry";
import { StorageBackedLastKnownTaskDataCache } from "@modules/task-management/Infrastructure/StorageBackedLastKnownTaskDataCache";
import {
  UnsupportedSourceControlReader,
  UnsupportedTaskTrackerAdapter
} from "@modules/task-management/Infrastructure/UnsupportedPlatformAdapters";
import { createCoreProviderBundles } from "./composition/taskProviders/CoreProviderBundles";
import { createGridWorkspaceProviderBundles } from "./composition/taskProviders/GridWorkspaceProviderBundles";
import { createProductPlanningProviderBundles } from "./composition/taskProviders/ProductPlanningProviderBundles";
import { createSourceHostedProviderBundles } from "./composition/taskProviders/SourceHostedProviderBundles";
import { createTaskToolProviderBundles } from "./composition/taskProviders/TaskToolProviderBundles";
import type { TaskProviderBundleContext } from "./composition/taskProviders/TaskProviderBundle";
import { createUnsupportedProviderBundles } from "./composition/taskProviders/UnsupportedProviderBundles";

interface TaskProviderRegistrySetupOptions {
  readonly storage: IStorageProvider;
  readonly liveWrites?: boolean;
}

export const createTaskProviderRegistry = ({
  liveWrites = false,
  storage
}: TaskProviderRegistrySetupOptions): StaticTaskProviderRegistry => {
  const context = createTaskProviderBundleContext({ liveWrites, storage });

  return new StaticTaskProviderRegistry({
    ...createUnsupportedProviderBundles(context),
    ...createCoreProviderBundles(context),
    ...createSourceHostedProviderBundles(context),
    ...createTaskToolProviderBundles(context),
    ...createProductPlanningProviderBundles(context),
    ...createGridWorkspaceProviderBundles(context)
  });
};

const createTaskProviderBundleContext = ({
  liveWrites,
  storage
}: Required<TaskProviderRegistrySetupOptions>): TaskProviderBundleContext => ({
  cache: new StorageBackedCacheProvider(new NamespacedStorageProvider(storage, "figops.cache")),
  lastKnownTaskData: new StorageBackedLastKnownTaskDataCache(storage),
  liveWrites,
  mockWriter: new InMemoryTaskWriter(),
  unsupportedSourceControl: new UnsupportedSourceControlReader(),
  unsupportedTaskTracker: new UnsupportedTaskTrackerAdapter()
});
