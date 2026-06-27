import {
  issueTrackerProviderKinds,
  sourceControlProviderKinds
} from "@core/platform/TrackerProviderKind";
import { MockSourceControlReader } from "@modules/task-management/Infrastructure/MockSourceControlReader";
import type {
  TaskProviderBundleContext,
  TaskProviderBundleMap
} from "./TaskProviderBundle";

export const createUnsupportedProviderBundles = (
  context: TaskProviderBundleContext
): TaskProviderBundleMap => {
  const unsupportedBundle = {
    reader: context.unsupportedTaskTracker,
    writer: context.unsupportedTaskTracker,
    sourceControl: context.unsupportedSourceControl
  };
  const unsupportedProviderBundles = Object.fromEntries(
    [...issueTrackerProviderKinds, ...sourceControlProviderKinds].map((provider) => [
      provider,
      unsupportedBundle
    ])
  ) as TaskProviderBundleMap;

  return {
    ...unsupportedProviderBundles,
    none: {
      reader: context.unsupportedTaskTracker,
      writer: context.unsupportedTaskTracker,
      sourceControl: new MockSourceControlReader()
    }
  };
};
