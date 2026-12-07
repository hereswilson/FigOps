import { Mediator } from "@core/messaging/Mediator";
import type { IStorageProvider } from "@core/storage/IStorageProvider";
import { InMemoryStorageProvider } from "@core/storage/InMemoryStorageProvider";
import { createInMemoryDocumentationProviderRegistry } from "@modules/documentation-management/Infrastructure/StaticDocumentationProviderRegistry";
import { FigmaClientStorageProvider } from "@modules/settings-management/Infrastructure/FigmaClientStorageProvider";
import { registerCodeGenerationComposition } from "./composition/CodeGenerationComposition";
import { registerDocumentationComposition } from "./composition/DocumentationComposition";
import { registerImplementationIntakeComposition } from "./composition/ImplementationIntakeComposition";
import {
  createAppEventPublisher,
  createMediatorRegistration
} from "./composition/MediatorRegistration";
import { registerSettingsComposition } from "./composition/SettingsComposition";
import {
  registerTaskComposition,
  type TaskProviderRegistryFactory
} from "./composition/TaskComposition";
import { registerUiPreferencesComposition } from "./composition/UiPreferencesComposition";
import { registerVisualQaComposition } from "./composition/VisualQaComposition";
import { createDocumentationProviderRegistry } from "./DocumentationProviderRegistrySetup";

interface SetupOptions {
  readonly runtime: "figma" | "memory";
  readonly liveWrites?: boolean;
  readonly providerRegistryFactory?: TaskProviderRegistryFactory;
  readonly storage?: IStorageProvider;
}

export const setupMediator = (options: SetupOptions): Mediator => {
  const mediator = new Mediator();
  const registration = createMediatorRegistration(mediator);
  const publishEvent = createAppEventPublisher(mediator);
  const storage =
    options.storage ??
    (options.runtime === "figma" ? new FigmaClientStorageProvider() : new InMemoryStorageProvider());

  registerUiPreferencesComposition({
    registration,
    storage
  });

  registerSettingsComposition({
    mediator,
    registration,
    storage
  });

  const taskServices = registerTaskComposition({
    liveWrites: options.liveWrites,
    mediator,
    publishEvent,
    providerRegistryFactory: options.providerRegistryFactory,
    registration,
    runtime: options.runtime,
    storage
  });

  registerCodeGenerationComposition({
    mediator,
    registration,
    runtime: options.runtime,
    storage
  });

  registerDocumentationComposition({
    providerRegistry:
      options.runtime === "figma"
        ? createDocumentationProviderRegistry()
        : createInMemoryDocumentationProviderRegistry(),
    registration
  });

  registerImplementationIntakeComposition({
    mediator,
    registration,
    runtime: options.runtime,
    storage
  });

  registerVisualQaComposition({
    mediator,
    onMismatchCommentRequested: taskServices.addMismatchComment,
    registration,
    runtime: options.runtime,
    storage
  });

  return mediator;
};
