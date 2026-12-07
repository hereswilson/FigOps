import type { Mediator } from "@core/messaging/Mediator";
import {
  GenerateSnippetHandler,
  GetSelectionSnapshotHandler,
  SetCodegenFrameworkHandler
} from "@modules/code-generation/Application/CodegenHandlers";
import { GetHandoffPreparationHandler } from "@modules/code-generation/Application/HandoffPreparationHandlers";
import { BuildDesignAstUseCase } from "@modules/code-generation/Application/BuildDesignAstUseCase";
import {
  CodegenMessageTypes,
  GenerateSnippetQuery,
  GetHandoffPreparationQuery,
  GetSelectionSnapshotQuery,
  GetDesignAstQuery,
  SaveLocalPreviewHandoffPackageCommand,
  SetCodegenFrameworkCommand
} from "@modules/code-generation/PublicAPI";
import { FigmaCodegenSelectionProvider } from "@modules/code-generation/Infrastructure/FigmaCodegenSelectionProvider";
import { FigmaSelectionSnapshotAstAdapter } from "@modules/code-generation/Infrastructure/FigmaSelectionSnapshotAstAdapter";
import { InMemoryCodegenSelectionProvider } from "@modules/code-generation/Infrastructure/InMemoryCodegenSelectionProvider";
import { SettingsBackedComponentMapProvider } from "@modules/code-generation/Infrastructure/SettingsBackedComponentMapProvider";
import { DefaultCompilerFactory } from "@modules/code-generation/Infrastructure/DefaultCompilerFactory";
import type { IStorageProvider } from "@core/storage/IStorageProvider";
import { InMemoryStorageProvider } from "@core/storage/InMemoryStorageProvider";
import { createLocalPreviewBackendClient } from "@app/backend/LocalPreviewBackendClient";
import type { MediatorRegistration } from "./MediatorRegistration";

export interface CodeGenerationCompositionOptions {
  readonly mediator: Mediator;
  readonly registration: MediatorRegistration;
  readonly runtime: "figma" | "memory";
  readonly storage?: IStorageProvider;
}

export const registerCodeGenerationComposition = ({
  mediator,
  registration,
  runtime,
  storage
}: CodeGenerationCompositionOptions): void => {
  const codegenSelectionProvider =
    runtime === "figma"
      ? new FigmaCodegenSelectionProvider()
      : new InMemoryCodegenSelectionProvider();
  const componentMapProvider = new SettingsBackedComponentMapProvider(mediator);
  const compilerFactory = new DefaultCompilerFactory();
  const astBuilder = new FigmaSelectionSnapshotAstAdapter();
  const previewStorage = storage ?? new InMemoryStorageProvider();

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
  registration.registerRequest(CodegenMessageTypes.getDesignAst, (_query: GetDesignAstQuery) =>
    new BuildDesignAstUseCase(codegenSelectionProvider, componentMapProvider, astBuilder).execute()
  );
  registration.registerRequest(
    CodegenMessageTypes.saveLocalPreviewHandoffPackage,
    async (command: SaveLocalPreviewHandoffPackageCommand) => {
      const client = createLocalPreviewBackendClient({ storage: previewStorage });
      const session = await client.createPluginSession(localPreviewSessionRequest(runtime));
      const saved = await client.queueHandoffSync({
        generatedArtifact: {
          contentType: "text/markdown",
          fileName: command.fileName,
          text: command.artifactText
        },
        operation: "generate",
        payloadSummary: command.payloadSummary,
        sessionId: session.sessionId,
        ...(command.targetProvider ? { targetProvider: command.targetProvider } : {})
      });
      const status = saved.jobId ? await client.getBackendJobStatus(saved.jobId) : null;

      return {
        ...(saved.assetKey ? { assetKey: saved.assetKey } : {}),
        detail: status?.message ?? "Local preview backend stored this handoff on this device only.",
        ...(saved.jobId ? { jobId: saved.jobId } : {}),
        statusLabel: "Saved locally" as const,
        usageEventId: saved.usageEventId
      };
    }
  );
  registration.registerRequest(CodegenMessageTypes.setFramework, (command: SetCodegenFrameworkCommand) =>
    new SetCodegenFrameworkHandler(mediator).handle(command)
  );
};

const localPreviewSessionRequest = (runtime: "figma" | "memory") => {
  const figmaRuntime =
    runtime === "figma"
      ? (globalThis as { readonly figma?: PluginAPI }).figma
      : undefined;
  const currentUser = figmaRuntime as
    | (PluginAPI & {
        readonly currentUser?: { readonly id?: string } | null;
        readonly fileKey?: string;
      })
    | undefined;

  return {
    figmaFileKey: safePreviewIdentifier(currentUser?.fileKey, "file_local_preview_0000"),
    figmaUserId: safePreviewIdentifier(currentUser?.currentUser?.id, "user_local_preview"),
    pluginVersion: "local-preview"
  };
};

const safePreviewIdentifier = (value: string | undefined, fallback: string): string => {
  const normalized = value?.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 160);
  return normalized && normalized.length >= 12 ? normalized : fallback;
};
