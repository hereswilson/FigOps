import { describe, expect, it, vi } from "vitest";
import { SettingsUpdatedEvent, createDefaultSettings } from "@modules/settings-management";
import {
  TaskBranchLinkedEvent,
  TaskAuditTimelineUpdatedEvent,
  TaskCanvasStatusSyncedEvent,
  TaskCommentAddedEvent,
  TaskDesignSpecPushedEvent,
  TaskHandoffStatusPushedEvent,
  TaskOutboxUpdatedEvent
} from "@modules/task-management";
import {
  invalidateFigOpsQueriesForEvent,
  queryKeysForFigOpsEvent
} from "@core/ui/queryInvalidation";

describe("CQRS event query invalidation", () => {
  it("maps command outcome events to query keys instead of scattering cache rules", () => {
    expect(queryKeysForFigOpsEvent(new SettingsUpdatedEvent(createDefaultSettings()))).toEqual([
      ["settings", "active"],
      ["settings", "panel"]
    ]);

    expect(queryKeysForFigOpsEvent(new TaskCommentAddedEvent("42", "azure-devops"))).toEqual([
      ["task", "trackedItem", "42"],
      ["task", "panel", "42"]
    ]);

    expect(queryKeysForFigOpsEvent(new TaskBranchLinkedEvent("42", "feature/checkout"))).toEqual([
      ["task", "developmentFeed", "42"],
      ["task", "panel", "42"]
    ]);

    expect(queryKeysForFigOpsEvent(new TaskDesignSpecPushedEvent("42", "azure-devops"))).toEqual([
      ["task", "trackedItem", "42"],
      ["task", "panel", "42"]
    ]);

    expect(queryKeysForFigOpsEvent(new TaskOutboxUpdatedEvent())).toEqual([
      ["task", "outbox"]
    ]);

    expect(queryKeysForFigOpsEvent(new TaskAuditTimelineUpdatedEvent("file-A"))).toEqual([
      ["task", "auditTimeline", "file-A"]
    ]);
  });

  it.each([
    [new TaskCanvasStatusSyncedEvent("42", "azure-devops")],
    [new TaskCommentAddedEvent("42", "azure-devops")],
    [new TaskDesignSpecPushedEvent("42", "azure-devops")],
    [new TaskHandoffStatusPushedEvent("42", "azure-devops", "ready")]
  ])("invalidates tracked item read models for %s", (event) => {
    expect(queryKeysForFigOpsEvent(event)).toEqual([
      ["task", "trackedItem", "42"],
      ["task", "panel", "42"]
    ]);
  });

  it("keeps branch-linked invalidation on the development feed read model", () => {
    expect(queryKeysForFigOpsEvent(new TaskBranchLinkedEvent("42", "feature/checkout"))).toEqual([
      ["task", "developmentFeed", "42"],
      ["task", "panel", "42"]
    ]);
  });

  it("ignores events that do not affect cached UI read models", () => {
    expect(queryKeysForFigOpsEvent({ type: "settings.loaded" })).toEqual([]);
  });

  it("invalidates every query key for an event through TanStack Query's narrow API", () => {
    const queryClient = {
      invalidateQueries: vi.fn()
    };

    invalidateFigOpsQueriesForEvent(
      queryClient as any,
      new TaskCommentAddedEvent("42", "azure-devops")
    );

    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({
      queryKey: ["task", "trackedItem", "42"]
    });
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({
      queryKey: ["task", "panel", "42"]
    });
  });
});
