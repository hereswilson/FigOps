import type { Mediator } from "@core/messaging/Mediator";
import type { IStorageProvider } from "@core/storage/IStorageProvider";
import { InMemoryStorageProvider } from "@core/storage/InMemoryStorageProvider";
import { GetComponentWorkbenchHandler } from "@modules/implementation-intake/Application/ComponentWorkbenchHandlers";
import { SaveDesignComparisonBaselineHandler } from "@modules/implementation-intake/Application/SaveDesignComparisonBaselineHandler";
import {
  ApproveDesignUpdateHandler,
  CompareImplementationHandler
} from "@modules/implementation-intake/Application/ImplementationIntakeHandlers";
import {
  ApproveDesignUpdateCommand,
  CompareImplementationQuery,
  GetComponentWorkbenchQuery,
  ImplementationComparedEvent,
  ImplementationIntakeMessageTypes
} from "@modules/implementation-intake/PublicAPI";
import {
  AngularFrameworkImplementationParser,
  ReactFrameworkImplementationParser,
  SvelteFrameworkImplementationParser,
  VueFrameworkImplementationParser
} from "@modules/implementation-intake/Infrastructure/FrameworkImplementationParsers";
import { ComponentTagImplementationParser } from "@modules/implementation-intake/Infrastructure/ComponentTagImplementationParser";
import { DomSnapshotImplementationParser } from "@modules/implementation-intake/Infrastructure/DomSnapshotImplementationParser";
import { ImplementationParserRegistry } from "@modules/implementation-intake/Infrastructure/ImplementationParserRegistry";
import { InMemoryImplementationApprovalIntentRepository } from "@modules/implementation-intake/Infrastructure/InMemoryImplementationApprovalIntentRepository";
import { StorageBackedImplementationApprovalIntentRepository } from "@modules/implementation-intake/Infrastructure/StorageBackedImplementationApprovalIntentRepository";
import { RazorImplementationParser } from "@modules/implementation-intake/Infrastructure/RazorImplementationParser";
import { StorybookCsfImplementationParser } from "@modules/implementation-intake/Infrastructure/StorybookCsfImplementationParser";
import type { MediatorRegistration } from "./MediatorRegistration";
import { createDesignComparisonHistory } from "./DesignComparisonHistory";

export interface ImplementationIntakeCompositionOptions {
  readonly mediator: Mediator;
  readonly registration: MediatorRegistration;
  readonly runtime?: "figma" | "memory";
  readonly storage?: IStorageProvider;
}

export const registerImplementationIntakeComposition = ({
  mediator,
  registration,
  runtime = "memory",
  storage
}: ImplementationIntakeCompositionOptions): void => {
  const genericImplementationParser = new ComponentTagImplementationParser();
  const implementationParser = new ImplementationParserRegistry(
    {
      angular: new AngularFrameworkImplementationParser(),
      dom: new DomSnapshotImplementationParser(),
      jsx: genericImplementationParser,
      razor: new RazorImplementationParser(),
      react: new ReactFrameworkImplementationParser(),
      storybook: new StorybookCsfImplementationParser(),
      svelte: new SvelteFrameworkImplementationParser(),
      vue: new VueFrameworkImplementationParser()
    },
    genericImplementationParser
  );
  const implementationApprovalIntents = storage
    ? new StorageBackedImplementationApprovalIntentRepository(storage)
    : new InMemoryImplementationApprovalIntentRepository();
  const designHistory = createDesignComparisonHistory({
    storage: storage ?? new InMemoryStorageProvider(),
    ...(runtime === "figma" ? { document: figma.root } : {})
  });

  registration.registerRequest(ImplementationIntakeMessageTypes.compareImplementation, (query: CompareImplementationQuery) =>
    new CompareImplementationHandler(implementationParser, (result) =>
      mediator.publish(new ImplementationComparedEvent(result))
    ).handle(query)
  );
  registration.registerRequest(ImplementationIntakeMessageTypes.getComponentWorkbench, (query: GetComponentWorkbenchQuery) =>
    new GetComponentWorkbenchHandler(implementationParser, mediator, designHistory).handle(query)
  );
  registration.registerRequest(ImplementationIntakeMessageTypes.approveDesignUpdate, (command: ApproveDesignUpdateCommand) =>
    new ApproveDesignUpdateHandler(implementationApprovalIntents).handle(command)
  );
  registration.registerRequest(ImplementationIntakeMessageTypes.saveDesignComparisonBaseline, () =>
    new SaveDesignComparisonBaselineHandler(mediator, designHistory).handle()
  );
};
