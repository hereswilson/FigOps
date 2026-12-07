import { describe, expect, it } from "vitest";
import type { SelectionSnapshot } from "@core/figma/SelectionSnapshot";
import type {
  TaskItemDto,
  TaskOutboxReadModelDto
} from "@modules/task-management/PublicAPI";
import { buildWorkflowHomeModel } from "@app/workflowHomeModel";

const emptyOutbox: TaskOutboxReadModelDto = {
  entries: [],
  hasQueuedWrites: false,
  openPluginToSyncMessage:
    "Open this Figma file and run the plugin to retry pending sync items."
};

const selectedFrame: SelectionSnapshot = {
  selectedNodeIds: ["frame-1"],
  nodes: [{ id: "frame-1", name: "Checkout Desktop", type: "FRAME" }]
};

const linkedTask: TaskItemDto = {
  provider: "azure-devops",
  id: "42",
  key: "UX-42",
  title: "Checkout form",
  state: "Ready for QA",
  comments: [],
  pullRequests: [],
  commits: [],
  branches: [],
  links: [],
  capabilities: {
    canReadComments: true,
    canWriteComments: true,
    canReadPullRequests: true,
    canReadCommits: true,
    canReadBranches: true,
    canPushDesignSpec: true,
    canPushHandoffStatus: true
  }
};

describe("workflow home model", () => {
  it("keeps no-selection home guidance action-oriented", () => {
    expect(
      buildWorkflowHomeModel({
        linkedTask: null,
        outbox: emptyOutbox,
        selection: { selectedNodeIds: [], nodes: [] }
      })
    ).toMatchObject({
      selectedNodeId: null,
      selectedNodeName: "No frame selected",
      selectionStatus: "No selection",
      selectionSummary: "Select a frame to start.",
      taskLinkDetail: "Link after selecting a frame.",
      taskLinkLabel: "No selected frame",
      syncLabel: "Clear",
      packagePreview: {
        statusLabel: "Needs selection",
        summary: "Select a frame to create the first reviewable handoff package.",
        title: "Handoff Package"
      },
      packageItems: expect.arrayContaining([
        expect.objectContaining({
          detail: "Select a frame.",
          label: "Selection snapshot",
          statusLabel: "Needs attention"
        }),
        expect.objectContaining({
          detail: "Link after selecting a frame.",
          label: "Linked task context",
          statusLabel: "Waiting"
        }),
        expect.objectContaining({
          detail: "Generate after the package is prepared.",
          label: "Code and tokens",
          statusLabel: "Waiting"
        }),
        expect.objectContaining({
          detail: "No queued updates.",
          label: "Pending Sync",
          statusLabel: "Clear"
        }),
        expect.objectContaining({
          detail: "Record after generation.",
          label: "Build evidence",
          statusLabel: "Waiting"
        })
      ]),
      readinessItems: expect.arrayContaining([
        expect.objectContaining({
          detail: "Select a frame to start the handoff package.",
          label: "Current selection",
          statusLabel: "Needs attention"
        }),
        expect.objectContaining({
          detail: "Provider access can be checked before linking work.",
          label: "Provider access",
          statusLabel: "Available"
        })
      ]),
      nextAction: {
        description: "Connect your work tracker before linking frames to tasks.",
        label: "Connect providers",
        opensSync: false,
        target: "settings"
      },
      activationPath: expect.arrayContaining([
        expect.objectContaining({
          id: "connect-provider",
          label: "Connect provider",
          evidenceRequired: expect.arrayContaining([
            "settings diagnostics tests",
            "manual pilot walkthrough",
            "credentialed provider sandbox when provider support is claimed"
          ]),
          releaseRule:
            "Pilot claims require actionable diagnostics for the configured provider and manifest-domain review for the target host.",
          status: "current",
          valueSignal:
            "The user can see whether provider access is usable, degraded, or blocked before investing in handoff work.",
          workflowId: "settings"
        }),
        expect.objectContaining({
          id: "link-real-work-item",
          label: "Link real work item",
          status: "later"
        })
      ])
    });
  });

  it("treats malformed selection payloads as no selection", () => {
    expect(
      buildWorkflowHomeModel({
        linkedTask: null,
        outbox: emptyOutbox,
        selection: { item: null } as unknown as SelectionSnapshot
      })
    ).toMatchObject({
      selectedNodeId: null,
      selectedNodeName: "No frame selected",
      taskLinkLabel: "No selected frame"
    });
  });

  it("turns a selected frame into link-task guidance", () => {
    expect(
      buildWorkflowHomeModel({
        linkedTask: null,
        outbox: emptyOutbox,
        selection: selectedFrame
      })
    ).toMatchObject({
      selectedNodeId: "frame-1",
      selectedNodeName: "Checkout Desktop",
      selectionStatus: "Frame selected",
      selectionSummary: "FRAME selected",
      packagePreview: {
        statusLabel: "Needs task link",
        summary: "Link the selected frame to make the package useful for developers and PMs."
      },
      packageItems: expect.arrayContaining([
        expect.objectContaining({
          detail: "Checkout Desktop is ready.",
          label: "Selection snapshot",
          statusLabel: "Ready"
        }),
        expect.objectContaining({
          detail: "No task linked.",
          label: "Linked task context",
          statusLabel: "Needs attention"
        })
      ]),
      readinessItems: expect.arrayContaining([
        expect.objectContaining({
          detail: "Checkout Desktop is selected.",
          label: "Current selection",
          statusLabel: "Ready"
        }),
        expect.objectContaining({
          detail: "Link the selected frame to a real work item.",
          label: "Task link",
          statusLabel: "Needs attention"
        })
      ]),
      taskLinkDetail: "No task linked.",
      taskLinkLabel: "Not linked",
      nextAction: {
        description: "Connect Checkout Desktop to the task it supports.",
        label: "Link selected frame",
        opensSync: false,
        target: "tasks"
      },
      activationPath: expect.arrayContaining([
        expect.objectContaining({
          id: "connect-provider",
          status: "available"
        }),
        expect.objectContaining({
          id: "link-real-work-item",
          evidenceRequired: expect.arrayContaining([
            "task linking tests",
            "manual Figma runtime evidence with a selected frame",
            "manual pilot walkthrough"
          ]),
          releaseRule:
            "Do not claim activation if the target Figma environment cannot link a real or sandboxed work item to the selected frame.",
          status: "current",
          valueSignal:
            "The selected Figma frame is tied to a real tracked requirement instead of an abstract local note.",
          workflowId: "tasks"
        })
      ])
    });
  });

  it("turns a linked task into prepare-handoff guidance", () => {
    expect(
      buildWorkflowHomeModel({
        linkedTask,
        outbox: emptyOutbox,
        selection: selectedFrame
      })
    ).toMatchObject({
      taskLinkDetail: "Checkout form - Ready for QA",
      taskLinkLabel: "UX-42",
      packagePreview: {
        statusLabel: "Ready to prepare",
        summary:
          "Prepare the selected frame into a reviewable package with task context, code, tokens, sync, and QA evidence."
      },
      packageItems: expect.arrayContaining([
        expect.objectContaining({
          detail: "UX-42 is linked.",
          label: "Linked task context",
          statusLabel: "Ready"
        }),
        expect.objectContaining({
          detail: "Prepare handoff to generate snippets and token specs.",
          label: "Code and tokens",
          statusLabel: "Available"
        })
      ]),
      readinessItems: expect.arrayContaining([
        expect.objectContaining({
          detail: "UX-42 is linked to Checkout form.",
          label: "Task link",
          statusLabel: "Ready"
        }),
        expect.objectContaining({
          detail: "Ready to generate from the current selection.",
          label: "Handoff Package",
          statusLabel: "Available"
        })
      ]),
      nextAction: {
        description: "Check the selected frame before generating handoff output.",
        label: "Prepare handoff",
        opensSync: false,
        target: "code"
      },
      activationPath: expect.arrayContaining([
        expect.objectContaining({
          id: "read-acceptance-criteria",
          status: "available"
        }),
        expect.objectContaining({
          id: "generate-first-handoff-package",
          evidenceRequired: expect.arrayContaining([
            "code generation tests",
            "manual Figma runtime evidence for selected-node codegen",
            "manual pilot walkthrough"
          ]),
          releaseRule:
            "Do not claim first-handoff activation until the package is generated from a real selected frame or explicitly scoped sandbox fixture.",
          status: "current",
          valueSignal:
            "The selected design produces a reviewable handoff artifact a designer, PM, or developer can inspect.",
          workflowId: "generate"
        })
      ])
    });
  });

  it("promotes pending sync work to the explicit next action", () => {
    expect(
      buildWorkflowHomeModel({
        linkedTask,
        outbox: {
          ...emptyOutbox,
          entries: [
            {
              id: "outbox-1",
              operationLabel: "Comment on UX-42",
              status: "failed",
              statusLabel: "failed",
              attemptLabel: "1 of 3 attempts",
              canRetry: true,
              canDiscard: true,
              redactedFieldLabels: [],
              safeDiagnostic: "{}"
            },
            {
              id: "outbox-2",
              operationLabel: "Push status to UX-42",
              status: "pending",
              statusLabel: "pending",
              attemptLabel: "0 of 3 attempts",
              canRetry: true,
              canDiscard: true,
              redactedFieldLabels: [],
              safeDiagnostic: "{}"
            }
          ],
          hasQueuedWrites: true
        },
        selection: selectedFrame
      })
    ).toMatchObject({
      queuedCount: 2,
      syncLabel: "2 pending",
      packagePreview: {
        statusLabel: "Needs sync review",
        summary: "Review pending updates before sending package changes to providers."
      },
      packageItems: expect.arrayContaining([
        expect.objectContaining({
          detail: "2 queued updates need review.",
          label: "Pending Sync",
          statusLabel: "Needs attention"
        })
      ]),
      readinessItems: expect.arrayContaining([
        expect.objectContaining({
          detail: "2 queued updates need retry or discard.",
          label: "Pending Sync",
          statusLabel: "Needs attention"
        })
      ]),
      nextAction: {
        description: "Review queued updates before sending anything.",
        label: "Sync pending work",
        opensSync: true,
        target: "sync"
      },
      activationPath: expect.arrayContaining([
        expect.objectContaining({
          id: "review-pending-sync",
          evidenceRequired: expect.arrayContaining([
            "outbox and pending-sync tests",
            "manual pilot walkthrough",
            "credentialed provider sandbox for provider write claims"
          ]),
          releaseRule:
            "Write-capable provider claims require retry/discard evidence and safe diagnostics before pilot promotion.",
          status: "current",
          valueSignal:
            "Failed or deferred writes are visible, recoverable, and safe instead of silently disappearing.",
          workflowId: "sync"
        })
      ])
    });
  });
});
