import type { Mediator } from "@core/messaging/Mediator";
import {
  GenerateSnippetHandler,
  GetSelectionSnapshotHandler,
  SetCodegenFrameworkHandler
} from "@modules/code-generation/Application/CodegenHandlers";
import { GetHandoffPreparationHandler } from "@modules/code-generation/Application/HandoffPreparationHandlers";
import {
  CodegenMessageTypes,
  GenerateSnippetQuery,
  GetHandoffPreparationQuery,
  GetSelectionSnapshotQuery,
  SetCodegenFrameworkCommand
} from "@modules/code-generation/PublicAPI";
import { FigmaCodegenSelectionProvider } from "@modules/code-generation/Infrastructure/FigmaCodegenSelectionProvider";
import { FigmaSelectionSnapshotAstAdapter } from "@modules/code-generation/Infrastructure/FigmaSelectionSnapshotAstAdapter";
import { InMemoryCodegenSelectionProvider } from "@modules/code-generation/Infrastructure/InMemoryCodegenSelectionProvider";
import { SettingsBackedComponentMapProvider } from "@modules/code-generation/Infrastructure/SettingsBackedComponentMapProvider";
import { DefaultCompilerFactory } from "@modules/code-generation/Infrastructure/DefaultCompilerFactory";
import type { MediatorRegistration } from "./MediatorRegistration";

export interface CodeGenerationCompositionOptions {
  readonly mediator: Mediator;
  readonly registration: MediatorRegistration;
  readonly runtime: "figma" | "memory";
}

export const registerCodeGenerationComposition = ({
  mediator,
  registration,
  runtime
}: CodeGenerationCompositionOptions): void => {
  const codegenSelectionProvider =
    runtime === "figma"
      ? new FigmaCodegenSelectionProvider()
      : new InMemoryCodegenSelectionProvider();
  const componentMapProvider = new SettingsBackedComponentMapProvider(mediator);
  const compilerFactory = new DefaultCompilerFactory();
  const astBuilder = new FigmaSelectionSnapshotAstAdapter();

  registration.registerRequest(CodegenMessageTypes.generateSnippet, (query: GenerateSnippetQuery) =>
    new GenerateSnippetHandler(
      mediator,
      codegenSelectionProvider,
      componentMapProvider,
      compilerFactory,
      astBuilder
    ).handle(query)
  );
  registration.registerRequest(CodegenMessageTypes.getHandoffPreparation, (query: GetHandoffPreparationQuery) =>
    new GetHandoffPreparationHandler(
      mediator,
      codegenSelectionProvider,
      componentMapProvider,
      compilerFactory,
      astBuilder
    ).handle(query)
  );
  registration.registerRequest(CodegenMessageTypes.getSelectionSnapshot, (query: GetSelectionSnapshotQuery) =>
    new GetSelectionSnapshotHandler(codegenSelectionProvider).handle(query)
  );
  registration.registerRequest(CodegenMessageTypes.setFramework, (command: SetCodegenFrameworkCommand) =>
    new SetCodegenFrameworkHandler(mediator).handle(command)
  );
};
