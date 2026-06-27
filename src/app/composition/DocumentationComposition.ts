import {
  PublishDesignSystemReleaseDocumentationHandler,
  PublishDocumentationHandler,
  PublishLivingTokenDocumentationHandler
} from "@modules/documentation-management/Application/DocumentationHandlers";
import type { DocumentationProviderRegistry } from "@modules/documentation-management/Domain/DocumentationPorts";
import {
  DocumentationMessageTypes,
  PublishDesignSystemReleaseDocumentationCommand,
  PublishDocumentationCommand,
  PublishLivingTokenDocumentationCommand
} from "@modules/documentation-management/PublicAPI";
import type { MediatorRegistration } from "./MediatorRegistration";

export interface DocumentationCompositionOptions {
  readonly providerRegistry: DocumentationProviderRegistry;
  readonly registration: MediatorRegistration;
}

export const registerDocumentationComposition = ({
  providerRegistry,
  registration
}: DocumentationCompositionOptions): void => {
  const publishDocumentation = new PublishDocumentationHandler(providerRegistry);
  const publishLivingTokenDocumentation = new PublishLivingTokenDocumentationHandler(
    providerRegistry
  );
  const publishDesignSystemReleaseDocumentation =
    new PublishDesignSystemReleaseDocumentationHandler(providerRegistry);

  registration.registerRequest(
    DocumentationMessageTypes.publishDocumentation,
    (command: PublishDocumentationCommand) => publishDocumentation.handle(command)
  );
  registration.registerRequest(
    DocumentationMessageTypes.publishLivingTokenDocumentation,
    (command: PublishLivingTokenDocumentationCommand) =>
      publishLivingTokenDocumentation.handle(command)
  );
  registration.registerRequest(
    DocumentationMessageTypes.publishDesignSystemReleaseDocumentation,
    (command: PublishDesignSystemReleaseDocumentationCommand) =>
      publishDesignSystemReleaseDocumentation.handle(command)
  );
};
