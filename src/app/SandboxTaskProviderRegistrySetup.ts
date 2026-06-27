import type {
  SourceControlProviderKind,
  TrackerProviderKind
} from "@core/platform/TrackerProviderKind";
import {
  issueTrackerProviderKinds,
  sourceControlProviderKinds
} from "@core/platform/TrackerProviderKind";
import type { INativeFieldDiscovery } from "@modules/task-management/Domain/NativeFieldDiscovery";
import { InMemoryTaskWriter } from "@modules/task-management/Infrastructure/InMemoryTaskWriter";
import { MockSourceControlReader } from "@modules/task-management/Infrastructure/MockSourceControlReader";
import { MockTaskReader } from "@modules/task-management/Infrastructure/MockTaskReader";
import { StaticTaskProviderRegistry } from "@modules/task-management/Infrastructure/StaticTaskProviderRegistry";
import type { TaskProviderBundle } from "./composition/taskProviders/TaskProviderBundle";

const sandboxFieldDiscovery: INativeFieldDiscovery = {
  async discoverNativeFields(request) {
    return {
      fields: [],
      provider: request.connection.provider,
      suggestedMappings: {},
      workflowStates: []
    };
  }
};

export const createSandboxTaskProviderRegistry = (): StaticTaskProviderRegistry => {
  const mockReader = new MockTaskReader();
  const mockWriter = new InMemoryTaskWriter();
  const mockSourceControl = new MockSourceControlReader();

  const providers: Partial<
    Record<TrackerProviderKind | SourceControlProviderKind, TaskProviderBundle>
  > = {};

  issueTrackerProviderKinds.forEach((provider) => {
    providers[provider] = {
      fieldDiscovery: sandboxFieldDiscovery,
      reader: mockReader,
      sourceControl: mockSourceControl,
      writer: mockWriter
    };
  });

  sourceControlProviderKinds.forEach((provider) => {
    providers[provider] ??= {
      fieldDiscovery: sandboxFieldDiscovery,
      reader: mockReader,
      sourceControl: mockSourceControl,
      writer: mockWriter
    };
  });

  return new StaticTaskProviderRegistry(providers);
};
