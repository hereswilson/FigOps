import type { Mediator } from "@core/messaging/Mediator";
import { GetComponentWorkbenchHandler } from "@modules/implementation-intake/Application/ComponentWorkbenchHandlers";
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
import { RazorImplementationParser } from "@modules/implementation-intake/Infrastructure/RazorImplementationParser";
import { StorybookCsfImplementationParser } from "@modules/implementation-intake/Infrastructure/StorybookCsfImplementationParser";
import type { MediatorRegistration } from "./MediatorRegistration";

export interface ImplementationIntakeCompositionOptions {
  readonly mediator: Mediator;
  readonly registration: MediatorRegistration;
}

export const registerImplementationIntakeComposition = ({
  mediator,
  registration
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
  const implementationApprovalIntents = new InMemoryImplementationApprovalIntentRepository();

  registration.registerRequest(ImplementationIntakeMessageTypes.compareImplementation, (query: CompareImplementationQuery) =>
    new CompareImplementationHandler(implementationParser, (result) =>
      mediator.publish(new ImplementationComparedEvent(result))
    ).handle(query)
  );
  registration.registerRequest(ImplementationIntakeMessageTypes.getComponentWorkbench, (query: GetComponentWorkbenchQuery) =>
    new GetComponentWorkbenchHandler(implementationParser, mediator).handle(query)
  );
  registration.registerRequest(ImplementationIntakeMessageTypes.approveDesignUpdate, (command: ApproveDesignUpdateCommand) =>
    new ApproveDesignUpdateHandler(implementationApprovalIntents).handle(command)
  );
};
