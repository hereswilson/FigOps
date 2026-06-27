import { createNodeSnapshot } from "@core/figma/createSelectionSnapshot";
import { handlePluginBridgeMessage, isPluginBridgeRequest } from "@core/plugin-bridge/handlePluginBridgeMessage";
import { FigmaClientStorageProvider } from "@modules/settings-management/Infrastructure/FigmaClientStorageProvider";
import { GenerateSnippetQuery, type GeneratedSnippet } from "@modules/code-generation/PublicAPI";
import { createFigOpsPluginBridgeValidator } from "./FigOpsPluginBridgeValidation";
import { setupMediator } from "./MediatorSetup";
import { createTaskProviderRegistry } from "./TaskProviderRegistrySetup";
import {
  isResizePluginUiCommand,
  pluginUiSizePresets,
  type PluginRelaunchRuntimeEvent
} from "./PluginUiRuntimeMessages";
import {
  ClientStorageUiPreferencesRepository,
  createDefaultUiPreferences
} from "./UiPreferences";

declare const __html__: string;

export const bootFigOpsPlugin = async (): Promise<void> => {
  const storage = new FigmaClientStorageProvider();
  const uiPreferencesRepository = new ClientStorageUiPreferencesRepository(storage);
  const initialUiPreferences = await uiPreferencesRepository
    .load()
    .catch(() => createDefaultUiPreferences());
  const mediator = setupMediator({
    runtime: "figma",
    liveWrites: true,
    providerRegistryFactory: createTaskProviderRegistry,
    storage
  });
  const validateBridgeMessage = createFigOpsPluginBridgeValidator();
  const initialSize = pluginUiSizePresets[initialUiPreferences.sizePreset];

  figma.showUI(__html__, {
    width: initialSize.width,
    height: initialSize.height,
    themeColors: true
  });

  figma.parameters.on("input", ({ query, result }) => {
    const normalizedQuery = query.trim();
    result.setSuggestions(
      normalizedQuery
        ? [{ name: `Open ${normalizedQuery}`, data: normalizedQuery }]
        : [{ name: "Open current selection", data: "current-selection" }]
    );
  });

  figma.on("run", ({ command, parameters }) => {
    figma.ui.postMessage({
      command,
      kind: "figops-runtime-event",
      parameters,
      type: "app.relaunch"
    } satisfies PluginRelaunchRuntimeEvent);
  });

  figma.ui.onmessage = (message) => {
    if (!isPluginBridgeRequest(message)) {
      return;
    }

    if (isResizePluginUiCommand(message.message)) {
      figma.ui.resize(message.message.size.width, message.message.size.height);
      figma.ui.postMessage({
        id: message.id,
        kind: "figops-response",
        ok: true,
        value: true
      });
      return;
    }

    void handlePluginBridgeMessage(
      mediator,
      message,
      (response) => figma.ui.postMessage(response),
      { validateMessage: validateBridgeMessage }
    );
  };

  figma.codegen.on("generate", async ({ node, language }) => {
    const framework =
      language === "TYPESCRIPT" ? "reactJsx" : language.toLowerCase() === "vue" ? "vue" : undefined;
    const generated = await mediator.send(
      new GenerateSnippetQuery(framework, {
        selectedNodeIds: [node.id],
        nodes: [createNodeSnapshot(node)]
      })
    );

    return [
      {
        title: generated.title,
        code: generated.code,
        language: figmaCodegenLanguage(generated.language)
      }
    ];
  });
};

const figmaCodegenLanguage = (language: GeneratedSnippet["language"]): CodegenResult["language"] => {
  if (language === "CSS" || language === "DART" || language === "RAZOR" || language === "SCSS" || language === "XML") {
    return "PLAINTEXT";
  }

  return language;
};
