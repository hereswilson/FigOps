import { describe, expect, it } from "vitest";
import { createFigOpsPluginBridgeValidator } from "@app/FigOpsPluginBridgeValidation";
import { setupMediator } from "@app/MediatorSetup";
import { handlePluginBridgeMessage } from "@core/plugin-bridge/handlePluginBridgeMessage";
import type {
  PluginBridgeRequestEnvelope,
  PluginBridgeResponseEnvelope
} from "@core/plugin-bridge/PluginBridge";
import { CodegenMessageTypes } from "@modules/code-generation/PublicAPI";
import type { GeneratedSnippet } from "@modules/code-generation/PublicAPI";
import { createDefaultSettings } from "@modules/settings-management";
import { SettingsMessageTypes, type AppSettings } from "@modules/settings-management/PublicAPI";

describe("plugin bridge to mediator integration", () => {
  it("validates bridge payloads, persists settings, and routes codegen through composed handlers", async () => {
    const mediator = setupMediator({ runtime: "memory" });
    const settings: AppSettings = {
      ...createDefaultSettings(),
      defaultFramework: "reactJsx"
    };

    const saved = await dispatchBridgeMessage<AppSettings>(mediator, {
      settings,
      type: SettingsMessageTypes.saveSettings
    });

    expect(saved).toEqual(expect.objectContaining({ ok: true, value: settings }));

    const activeSettings = await dispatchBridgeMessage<AppSettings>(mediator, {
      type: SettingsMessageTypes.getActiveSettings
    });

    expect(activeSettings.value).toMatchObject({ defaultFramework: "reactJsx" });

    const snippet = await dispatchBridgeMessage<GeneratedSnippet>(mediator, {
      snapshot: {
        selectedNodeIds: ["1:1"],
        nodes: [{ id: "1:1", name: "Submit", text: "Submit", type: "TEXT" }]
      },
      type: CodegenMessageTypes.generateSnippet
    });

    expect(snippet.ok).toBe(true);
    expect(snippet.value).toMatchObject({
      framework: "reactJsx",
      language: "TYPESCRIPT"
    });
  });
});

const dispatchBridgeMessage = async <TResponse>(
  mediator: ReturnType<typeof setupMediator>,
  message: Record<string, unknown>
): Promise<PluginBridgeResponseEnvelope<TResponse>> => {
  const responses: PluginBridgeResponseEnvelope<TResponse>[] = [];

  await handlePluginBridgeMessage(
    mediator,
    {
      dispatch: "send",
      id: `integration-${responses.length + 1}`,
      kind: "figops-request",
      message: message as unknown as PluginBridgeRequestEnvelope<TResponse>["message"]
    },
    (response) => responses.push(response as PluginBridgeResponseEnvelope<TResponse>),
    { validateMessage: createFigOpsPluginBridgeValidator() }
  );

  expect(responses).toHaveLength(1);
  return responses[0];
};
