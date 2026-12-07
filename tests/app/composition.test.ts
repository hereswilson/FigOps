import { describe, expect, it, vi } from "vitest";
import { registerCodeGenerationComposition } from "@app/composition/CodeGenerationComposition";
import { registerDocumentationComposition } from "@app/composition/DocumentationComposition";
import { registerImplementationIntakeComposition } from "@app/composition/ImplementationIntakeComposition";
import {
  createMediatorRegistration,
  type MediatorRegistration
} from "@app/composition/MediatorRegistration";
import { registerSettingsComposition } from "@app/composition/SettingsComposition";
import { registerTaskComposition } from "@app/composition/TaskComposition";
import { registerVisualQaComposition } from "@app/composition/VisualQaComposition";
import { createTaskProviderRegistry } from "@app/TaskProviderRegistrySetup";
import { Mediator } from "@core/messaging/Mediator";
import {
  issueTrackerProviderKinds,
  sourceControlProviderKinds
} from "@core/platform/TrackerProviderKind";
import { InMemoryStorageProvider } from "@core/storage/InMemoryStorageProvider";
import {
  CodegenMessageTypes,
  SaveLocalPreviewHandoffPackageCommand
} from "@modules/code-generation/PublicAPI";
import { DocumentationMessageTypes } from "@modules/documentation-management/PublicAPI";
import { ImplementationIntakeMessageTypes } from "@modules/implementation-intake/PublicAPI";
import {
  SaveSettingsCommand,
  SettingsMessageTypes
} from "@modules/settings-management/PublicAPI";
import { createDefaultSettings } from "@modules/settings-management";
import { TaskMessageTypes } from "@modules/task-management/PublicAPI";
import { VisualQaMessageTypes } from "@modules/visual-qa/PublicAPI";
import {
  AddCommentCommand,
  GetLocalAuditTimelineQuery,
  RecordLocalAuditEventCommand
} from "@modules/task-management/PublicAPI/messages";

describe("app composition", () => {
  it("keeps settings registration focused on settings messages", () => {
    const registration = createRecordingRegistration();

    registerSettingsComposition({
      mediator: new Mediator(),
      registration,
      storage: new InMemoryStorageProvider()
    });

    expect(registration.requests).toEqual([
      SettingsMessageTypes.getActiveSettings,
      SettingsMessageTypes.getSettingsPanelReadModel,
      SettingsMessageTypes.saveSettings,
      SettingsMessageTypes.clearCredentials,
      SettingsMessageTypes.validateCredentials,
      SettingsMessageTypes.runConnectionDiagnostics
    ]);
    expect(registration.events).toEqual([]);
  });

  it("keeps task registration focused on task messages and exposes mismatch-comment service", () => {
    const registration = createRecordingRegistration();
    const services = registerTaskComposition({
      mediator: new Mediator(),
      publishEvent: vi.fn(),
      registration,
      runtime: "memory",
      storage: new InMemoryStorageProvider()
    });

    expect(registration.requests).toEqual([
      TaskMessageTypes.fetchTrackedItem,
      TaskMessageTypes.getTaskPanelReadModel,
      TaskMessageTypes.getOutboxReadModel,
      TaskMessageTypes.getLocalAuditTimeline,
      TaskMessageTypes.recordLocalAuditEvent,
      TaskMessageTypes.replayQueuedWrite,
      TaskMessageTypes.discardQueuedWrite,
      TaskMessageTypes.linkSelectionToTask,
      TaskMessageTypes.getLinkedTask,
      TaskMessageTypes.getSprintCoverage,
      TaskMessageTypes.addComment,
      TaskMessageTypes.pushHandoffStatus,
      TaskMessageTypes.pushDesignSpec,
      TaskMessageTypes.syncCanvasStatus,
      TaskMessageTypes.getDevelopmentFeed,
      TaskMessageTypes.discoverNativeFields,
      TaskMessageTypes.linkBranch
    ]);
    expect(registration.events).toEqual([]);
    expect(services.addMismatchComment).toEqual(expect.any(Function));
  });

  it("records local audit events through task composition and task actions", async () => {
    const mediator = new Mediator();
    const registration = createMediatorRegistration(mediator);
    const publishEvent = vi.fn((event) => mediator.publish(event));
    const storage = new InMemoryStorageProvider();

    registerSettingsComposition({
      mediator,
      registration,
      storage
    });
    registerTaskComposition({
      mediator,
      publishEvent,
      registration,
      runtime: "memory",
      storage
    });

    await mediator.send(
      new RecordLocalAuditEventCommand({
        kind: "link",
        correlationId: "manual-corr",
        summary: "Manual audit marker"
      })
    );
    await mediator.send(
      new SaveSettingsCommand({
        ...createDefaultSettings(),
        activeSourceControl: "none",
        credentials: {
          azureDevOps: {
            organization: "figops",
            project: "web",
            pat: "test-pat"
          }
        }
      })
    );
    await mediator.send(new AddCommentCommand("UX-42", "Looks good from design."));

    const model = await mediator.send(new GetLocalAuditTimelineQuery());

    expect(model.entries.map((entry) => entry.kind)).toEqual(["comment", "link"]);
    expect(model.entries[0]).toEqual(
      expect.objectContaining({
        itemId: "UX-42",
        correlationId: expect.stringMatching(/^taskaction_[0-9a-z]+$/),
        summary: "Comment recorded."
      })
    );
    expect(publishEvent).toHaveBeenCalledWith(expect.objectContaining({ type: "task.auditTimelineUpdated" }));
  });

  it("keeps code-generation and implementation-intake registrations slice-local", () => {
    const codegenRegistration = createRecordingRegistration();
    const intakeRegistration = createRecordingRegistration();
    const mediator = new Mediator();

    registerCodeGenerationComposition({
      mediator,
      registration: codegenRegistration,
      runtime: "memory"
    });
    registerImplementationIntakeComposition({
      mediator,
      registration: intakeRegistration
    });

    expect(codegenRegistration.requests).toEqual([
      CodegenMessageTypes.generateSnippet,
      CodegenMessageTypes.getHandoffPreparation,
      CodegenMessageTypes.getSelectionSnapshot,
      CodegenMessageTypes.getDesignAst,
      CodegenMessageTypes.saveLocalPreviewHandoffPackage,
      CodegenMessageTypes.setFramework
    ]);
    expect(codegenRegistration.events).toEqual([]);
    expect(intakeRegistration.requests).toEqual([
      ImplementationIntakeMessageTypes.compareImplementation,
      ImplementationIntakeMessageTypes.getComponentWorkbench,
      ImplementationIntakeMessageTypes.approveDesignUpdate,
      ImplementationIntakeMessageTypes.saveDesignComparisonBaseline
    ]);
    expect(intakeRegistration.events).toEqual([]);
  });

  it("routes local preview handoff saves through code-generation composition without backend deployment", async () => {
    const mediator = new Mediator();

    registerCodeGenerationComposition({
      mediator,
      registration: createMediatorRegistration(mediator),
      runtime: "memory",
      storage: new InMemoryStorageProvider()
    });

    await expect(
      mediator.send(
        new SaveLocalPreviewHandoffPackageCommand(
          "# Preview\nAuthorization: Bearer secret-token",
          "token=summary-secret",
          "handoff-preview.md",
          "github"
        )
      )
    ).resolves.toMatchObject({
      detail: "Local preview backend stored this handoff on this device only.",
      statusLabel: "Saved locally",
      usageEventId: expect.stringMatching(/^usage_/)
    });
  });

  it("keeps documentation registration focused on documentation messages", () => {
    const registration = createRecordingRegistration();
    const publisher = {
      publish: vi.fn()
    };

    registerDocumentationComposition({
      providerRegistry: {
        publisherFor: vi.fn(() => publisher)
      },
      registration
    });

    expect(registration.requests).toEqual([
      DocumentationMessageTypes.publishDocumentation,
      DocumentationMessageTypes.publishLivingTokenDocumentation,
      DocumentationMessageTypes.publishDesignSystemReleaseDocumentation
    ]);
    expect(registration.events).toEqual([]);
  });

  it("keeps visual QA registration focused and delegates mismatch comments outward", () => {
    const registration = createRecordingRegistration();

    registerVisualQaComposition({
      mediator: new Mediator(),
      onMismatchCommentRequested: vi.fn(),
      registration,
      runtime: "memory"
    });

    expect(registration.requests).toEqual([
      VisualQaMessageTypes.loadTarget,
      VisualQaMessageTypes.captureOverlay,
      VisualQaMessageTypes.setOverlayOpacity,
      VisualQaMessageTypes.setOverlayPosition,
      VisualQaMessageTypes.compareSnapshots,
      VisualQaMessageTypes.approveBaseline,
      VisualQaMessageTypes.getBaselineSummary
    ]);
    expect(registration.events).toEqual([
      VisualQaMessageTypes.logMismatch,
      VisualQaMessageTypes.mismatchLogged
    ]);
  });

  it("registers every cataloged provider in the task provider registry", () => {
    const registry = createTaskProviderRegistry({
      storage: new InMemoryStorageProvider()
    });

    for (const provider of issueTrackerProviderKinds) {
      expect(() => registry.readerFor(provider)).not.toThrow();
      expect(() => registry.writerFor(provider)).not.toThrow();
    }

    for (const provider of sourceControlProviderKinds) {
      expect(() => registry.sourceControlFor(provider)).not.toThrow();
    }
  });

  it("wires comment-capable live providers to comment-backed design spec publishing", async () => {
    const registry = createTaskProviderRegistry({
      liveWrites: true,
      storage: new InMemoryStorageProvider()
    });

    expect(() => registry.designSpecWriterFor("asana")).not.toThrow();
    expect(() => registry.designSpecWriterFor("github")).not.toThrow();
    expect(() => registry.designSpecWriterFor("youtrack-cloud")).not.toThrow();
    expect(() => registry.designSpecWriterFor("wrike")).not.toThrow();
  });

  it("wires live native field discovery adapters behind cached tracker readers", () => {
    const registry = createTaskProviderRegistry({
      storage: new InMemoryStorageProvider()
    });

    for (const provider of [
      "azure-devops",
      "azure-devops-server",
      "jira-cloud",
      "jira-data-center",
      "github",
      "github-enterprise-cloud",
      "github-enterprise-server",
      "gitlab",
      "gitlab-self-managed",
      "bitbucket-cloud",
      "linear",
      "asana",
      "monday",
      "monday-dev",
      "trello",
      "clickup",
      "wrike",
      "basecamp",
      "shortcut",
      "height",
      "youtrack-cloud",
      "youtrack-server",
      "zenhub",
      "productboard",
      "aha-roadmaps",
      "servicenow-agile",
      "jira-align",
      "rally",
      "targetprocess-cloud",
      "targetprocess-on-premise",
      "microsoft-planner",
      "microsoft-project",
      "airtable",
      "smartsheet",
      "notion",
      "coda"
    ] as const) {
      expect(registry.fieldDiscoveryFor(provider)).toEqual(
        expect.objectContaining({
          discoverNativeFields: expect.any(Function)
        })
      );
    }
  });
});

const createRecordingRegistration = (): MediatorRegistration & {
  readonly events: string[];
  readonly requests: string[];
} => {
  const requests: string[] = [];
  const events: string[] = [];

  return {
    events,
    requests,
    registerEvent: (type) => {
      events.push(type);
    },
    registerRequest: (type) => {
      requests.push(type);
    }
  };
};
