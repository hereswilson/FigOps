import { describe, expect, it, vi } from "vitest";
import { Mediator } from "@core/messaging/Mediator";
import { handlePluginBridgeMessage } from "@core/plugin-bridge/handlePluginBridgeMessage";
import type { PluginBridgeRequestEnvelope } from "@core/plugin-bridge/PluginBridge";
import { createFigOpsPluginBridgeValidator } from "@app/FigOpsPluginBridgeValidation";
import { UiPreferencesMessageTypes } from "@app/UiPreferences";
import { CodegenMessageTypes } from "@modules/code-generation/PublicAPI";
import { ImplementationIntakeMessageTypes } from "@modules/implementation-intake/PublicAPI";
import { SettingsMessageTypes } from "@modules/settings-management/PublicAPI";
import { TaskMessageTypes } from "@modules/task-management/PublicAPI";
import { VisualQaMessageTypes } from "@modules/visual-qa/PublicAPI";
import { ok, validateInOrder } from "@app/plugin-bridge-validation/BridgeValidationShared";

describe("FigOps plugin bridge validation", () => {
  it("uses a lazy Chain of Responsibility for ordered bridge validation rules", () => {
    const secondRule = vi.fn(() => ok);
    const result = validateInOrder([
      () => ({
        code: "core.plugin_bridge.invalid_payload",
        message: "First validation rule failed.",
        ok: false
      }),
      secondRule
    ]);

    expect(result).toMatchObject({
      message: "First validation rule failed.",
      ok: false
    });
    expect(secondRule).not.toHaveBeenCalled();
  });

  it("allows known UI request shapes and rejects forged field types before handlers run", async () => {
    const mediator = new Mediator();
    const handler = vi.fn(async () => true);
    const posted: unknown[] = [];
    mediator.registerRequest(TaskMessageTypes.addComment, handler);

    await handlePluginBridgeMessage(
      mediator,
      requestEnvelope("valid-1", "send", {
        itemId: "42",
        markdownMessage: "Looks ready.",
        type: TaskMessageTypes.addComment
      }),
      (message) => posted.push(message),
      { validateMessage: createFigOpsPluginBridgeValidator() }
    );

    await handlePluginBridgeMessage(
      mediator,
      requestEnvelope("blocked-1", "send", {
        itemId: 42,
        markdownMessage: "Looks ready.",
        type: TaskMessageTypes.addComment
      }),
      (message) => posted.push(message),
      { validateMessage: createFigOpsPluginBridgeValidator() }
    );

    expect(handler).toHaveBeenCalledTimes(1);
    expect(posted).toEqual([
      {
        id: "valid-1",
        kind: "figops-response",
        ok: true,
        value: true
      },
      {
        id: "blocked-1",
        kind: "figops-response",
        ok: false,
        error: expect.objectContaining({
          code: "core.plugin_bridge.invalid_payload",
          message: expect.stringContaining("itemId"),
          operation: TaskMessageTypes.addComment
        })
      }
    ]);
  });

  it("rejects internal events and event/request dispatch mismatches from the UI", () => {
    const validate = createFigOpsPluginBridgeValidator();

    expect(
      validate(
        requestEnvelope("internal-event", "publish", {
          settings: {},
          type: SettingsMessageTypes.updated
        })
      )
    ).toMatchObject({
      code: "core.plugin_bridge.unknown_message_type",
      ok: false
    });

    expect(
      validate(
        requestEnvelope("event-as-request", "send", {
          mismatch: { message: "Padding is off." },
          type: VisualQaMessageTypes.logMismatch
        })
      )
    ).toMatchObject({
      code: "core.plugin_bridge.invalid_dispatch",
      ok: false
    });
  });

  it("rejects prototype-pollution keys and unsafe provider URLs in forged UI messages", () => {
    const validate = createFigOpsPluginBridgeValidator();
    const polluted = Object.create(null) as Record<string, unknown>;
    polluted.type = TaskMessageTypes.pushDesignSpec;
    polluted.itemId = "42";
    polluted.markdownSpec = "Spec body";
    Object.defineProperty(polluted, "__proto__", {
      enumerable: true,
      value: { polluted: true }
    });

    expect(validate(requestEnvelope("polluted", "send", polluted))).toMatchObject({
      code: "core.plugin_bridge.invalid_payload",
      message: expect.stringContaining("__proto__"),
      ok: false
    });

    expect(
      validate(
        requestEnvelope("unsafe-url", "publish", {
          mismatch: {
            message: "Mismatch",
            targetUrl: "javascript:alert(1)"
          },
          type: VisualQaMessageTypes.logMismatch
        })
      )
    ).toMatchObject({
      code: "core.plugin_bridge.invalid_payload",
      message: expect.stringContaining("targetUrl"),
      ok: false
    });
  });

  it("caps large implementation-intake source payloads at the bridge boundary", () => {
    const validate = createFigOpsPluginBridgeValidator();

    expect(
      validate(
        requestEnvelope("oversized-source", "send", {
          designAst: { roots: [], sourceNodeIds: [], warnings: [] },
          source: "x".repeat(260_000),
          sourceKind: "jsx",
          sourceId: "source-1",
          type: ImplementationIntakeMessageTypes.compareImplementation
        })
      )
    ).toMatchObject({
      code: "core.plugin_bridge.invalid_payload",
      message: expect.stringContaining("source"),
      ok: false
    });
  });

  it("allows productized competitive-envelope request shapes used by plugin panels", () => {
    const validate = createFigOpsPluginBridgeValidator();

    [
      requestEnvelope("handoff-prep", "send", {
        framework: "mui",
        snapshot: {
          selectedNodeIds: ["1:2"],
          nodes: [{ id: "1:2", name: "Primary Button", type: "INSTANCE" }]
        },
        type: CodegenMessageTypes.getHandoffPreparation
      }),
      requestEnvelope("component-workbench", "send", {
        designAst: { roots: [], sourceNodeIds: [], warnings: [] },
        generatedExamples: { Button: "<Button />" },
        source: '<Button storyId="button--primary" />',
        sourceKind: "jsx",
        sourceId: "source-1",
        type: ImplementationIntakeMessageTypes.getComponentWorkbench
      }),
      requestEnvelope("approve-baseline", "send", {
        status: "accepted",
        targetUrl: "https://staging.example.test",
        viewport: { name: "desktop", width: 1440, height: 900 },
        type: VisualQaMessageTypes.approveBaseline
      }),
      requestEnvelope("baseline-summary", "send", {
        type: VisualQaMessageTypes.getBaselineSummary
      })
    ].forEach((envelope) => {
      expect(validate(envelope)).toEqual({ ok: true });
    });
  });

  it("allows documentation provider settings and rejects invalid documentation targets", () => {
    const validate = createFigOpsPluginBridgeValidator();

    expect(
      validate(
        requestEnvelope("save-documentation-provider", "send", {
          settings: {
            activeDocumentationProvider: "notion",
            componentMap: { entries: [] },
            fieldMappings: [],
            qa: { allowedOrigins: [] }
          },
          type: SettingsMessageTypes.saveSettings
        })
      )
    ).toEqual({ ok: true });

    expect(
      validate(
        requestEnvelope("invalid-documentation-provider", "send", {
          settings: {
            activeDocumentationProvider: "github",
            componentMap: { entries: [] },
            fieldMappings: [],
            qa: { allowedOrigins: [] }
          },
          type: SettingsMessageTypes.saveSettings
        })
      )
    ).toMatchObject({
      code: "core.plugin_bridge.invalid_payload",
      message: expect.stringContaining("activeDocumentationProvider"),
      ok: false
    });
  });

  it("rejects forged productized competitive-envelope payloads", () => {
    const validate = createFigOpsPluginBridgeValidator();

    expect(
      validate(
        requestEnvelope("bad-framework", "send", {
          framework: "repoShell",
          type: CodegenMessageTypes.getHandoffPreparation
        })
      )
    ).toMatchObject({
      code: "core.plugin_bridge.invalid_payload",
      message: expect.stringContaining("framework"),
      ok: false
    });

    expect(
      validate(
        requestEnvelope("oversized-example", "send", {
          designAst: { roots: [], sourceNodeIds: [], warnings: [] },
          generatedExamples: { Button: "x".repeat(25_000) },
          source: "<Button />",
          sourceKind: "jsx",
          sourceId: "source-1",
          type: ImplementationIntakeMessageTypes.getComponentWorkbench
        })
      )
    ).toMatchObject({
      code: "core.plugin_bridge.invalid_payload",
      message: expect.stringContaining("generatedExamples"),
      ok: false
    });

    expect(
      validate(
        requestEnvelope("unsafe-baseline-url", "send", {
          status: "accepted",
          targetUrl: "javascript:alert(1)",
          viewport: { name: "desktop", width: 1440, height: 900 },
          type: VisualQaMessageTypes.approveBaseline
        })
      )
    ).toMatchObject({
      code: "core.plugin_bridge.invalid_payload",
      message: expect.stringContaining("targetUrl"),
      ok: false
    });

    [
      {
        id: "pixel-extra-channel",
        data: [0, 0, 0, 255, 1],
        expected: "bounded RGBA pixel data"
      },
      {
        id: "pixel-out-of-range",
        data: [0, 0, 0, 256],
        expected: "finite integer byte"
      },
      {
        id: "pixel-non-number",
        data: [0, 0, 0, "255"],
        expected: "finite integer byte"
      }
    ].forEach((caseData) => {
      expect(
        validate(
          requestEnvelope(caseData.id, "send", {
            allowedDifferencePercent: 1,
            baseline: { width: 1, height: 1, data: caseData.data },
            candidate: { width: 1, height: 1, data: [0, 0, 0, 255] },
            type: VisualQaMessageTypes.compareSnapshots
          })
        )
      ).toMatchObject({
        code: "core.plugin_bridge.invalid_payload",
        message: expect.stringContaining(caseData.expected),
        ok: false
      });
    });
  });

  it("allows local resilience and audit request shapes used by the task UI", () => {
    const validate = createFigOpsPluginBridgeValidator();

    [
      requestEnvelope("outbox", "send", {
        type: TaskMessageTypes.getOutboxReadModel
      }),
      requestEnvelope("audit-read", "send", {
        fileKey: "current-file",
        filters: {
          itemId: "UX-42",
          kind: "comment"
        },
        type: TaskMessageTypes.getLocalAuditTimeline
      }),
      requestEnvelope("audit-write", "send", {
        event: {
          correlationId: "corr-1",
          fileKey: "current-file",
          itemId: "UX-42",
          kind: "comment",
          metadata: {
            provider: "azure-devops"
          },
          summary: "Comment recorded."
        },
        type: TaskMessageTypes.recordLocalAuditEvent
      }),
      requestEnvelope("replay", "send", {
        entryId: "outbox-1",
        type: TaskMessageTypes.replayQueuedWrite
      }),
      requestEnvelope("discard", "send", {
        entryId: "outbox-1",
        reason: "User discarded duplicate write.",
        type: TaskMessageTypes.discardQueuedWrite
      })
    ].forEach((envelope) => {
      expect(validate(envelope)).toEqual({ ok: true });
    });
  });

  it("allows bounded UI preference updates and rejects forged chrome values", () => {
    const validate = createFigOpsPluginBridgeValidator();

    expect(
      validate(
        requestEnvelope("ui-preferences-read", "send", {
          type: UiPreferencesMessageTypes.getUiPreferences
        })
      )
    ).toEqual({ ok: true });

    expect(
      validate(
        requestEnvelope("ui-preferences-update", "send", {
          preferences: {
            lastWorkflow: "code",
            sizePreset: "wide"
          },
          type: UiPreferencesMessageTypes.updateUiPreferences
        })
      )
    ).toEqual({ ok: true });

    expect(
      validate(
        requestEnvelope("ui-preferences-bad-preset", "send", {
          preferences: {
            sizePreset: "fullscreen"
          },
          type: UiPreferencesMessageTypes.updateUiPreferences
        })
      )
    ).toMatchObject({
      code: "core.plugin_bridge.invalid_payload",
      message: expect.stringContaining("sizePreset"),
      ok: false
    });

    expect(
      validate(
        requestEnvelope("ui-preferences-extra-field", "send", {
          preferences: {
            lastWorkflow: "code",
            theme: "neon"
          },
          type: UiPreferencesMessageTypes.updateUiPreferences
        })
      )
    ).toMatchObject({
      code: "core.plugin_bridge.invalid_payload",
      message: expect.stringContaining("theme"),
      ok: false
    });
  });

  it("rejects forged local audit payloads before they can write to clientStorage", () => {
    const validate = createFigOpsPluginBridgeValidator();

    expect(
      validate(
        requestEnvelope("audit-unsafe-kind", "send", {
          event: {
            correlationId: "corr-1",
            fileKey: "current-file",
            kind: "delete-everything",
            summary: "Nope."
          },
          type: TaskMessageTypes.recordLocalAuditEvent
        })
      )
    ).toMatchObject({
      code: "core.plugin_bridge.invalid_payload",
      message: expect.stringContaining("kind"),
      ok: false
    });

    expect(
      validate(
        requestEnvelope("audit-oversized-metadata", "send", {
          event: {
            correlationId: "corr-1",
            fileKey: "current-file",
            kind: "comment",
            metadata: Object.fromEntries(
              Array.from({ length: 300 }, (_, index) => [`key-${index}`, "value"])
            ),
            summary: "Nope."
          },
          type: TaskMessageTypes.recordLocalAuditEvent
        })
      )
    ).toMatchObject({
      code: "core.plugin_bridge.invalid_payload",
      message: expect.stringContaining("metadata"),
      ok: false
    });
  });
});

const requestEnvelope = (
  id: string,
  dispatch: PluginBridgeRequestEnvelope["dispatch"],
  message: unknown
): PluginBridgeRequestEnvelope => ({
  dispatch,
  id,
  kind: "figops-request",
  message: message as PluginBridgeRequestEnvelope["message"]
});
