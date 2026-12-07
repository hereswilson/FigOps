import type { Mediator } from "@core/messaging/Mediator";
import { AppError } from "@core/errors/AppError";
import { GetSelectionSnapshotQuery } from "@modules/code-generation/PublicAPI";
import { GetLinkedTaskQuery } from "@modules/task-management/PublicAPI";
import type {
  CaptureOverlaySnapshotQuery,
  CompareVisualSnapshotsQuery,
  LoadQaTargetCommand,
  LogVisualMismatchEvent,
  SetOverlayOpacityCommand,
  SetOverlayPositionCommand
} from "../PublicAPI/messages";
import { VisualMismatchLoggedEvent } from "../PublicAPI/messages";
import { StagingUrl } from "../Domain/StagingUrl";
import { comparePixelBuffers } from "../Domain/VisualDiff";
import type { VisualQaRepository } from "../Domain/VisualQaTypes";

export class LoadQaTargetHandler {
  constructor(private readonly repository: VisualQaRepository) {}

  async handle(command: LoadQaTargetCommand) {
    return this.repository.loadTarget(StagingUrl.assert(command.url));
  }
}

export class CaptureOverlaySnapshotHandler {
  constructor(private readonly repository: VisualQaRepository) {}

  async handle(_query: CaptureOverlaySnapshotQuery) {
    return this.repository.captureOverlay();
  }
}

export class SetOverlayOpacityHandler {
  constructor(private readonly repository: VisualQaRepository) {}

  async handle(command: SetOverlayOpacityCommand) {
    return this.repository.setOverlayOpacity(command.opacity);
  }
}

export class SetOverlayPositionHandler {
  constructor(private readonly repository: VisualQaRepository) {}

  async handle(command: SetOverlayPositionCommand) {
    return this.repository.setOverlayPosition(command.position);
  }
}

export class CompareVisualSnapshotsHandler {
  async handle(query: CompareVisualSnapshotsQuery) {
    return comparePixelBuffers(query.baseline, query.candidate, {
      pixelThreshold: query.pixelThreshold,
      allowedDifferencePercent: query.allowedDifferencePercent
    });
  }
}

export class LogVisualMismatchHandler {
  constructor(
    private readonly repository: VisualQaRepository,
    private readonly mediator: Mediator
  ) {}

  async handle(event: LogVisualMismatchEvent): Promise<void> {
    let itemId = event.mismatch.itemId;
    if (!itemId) {
      const selection = await this.mediator.send(new GetSelectionSnapshotQuery());
      const linkedTask = selection.selectedNodeIds.length === 1
        ? await this.mediator.send(new GetLinkedTaskQuery(selection.selectedNodeIds[0]))
        : null;
      itemId = linkedTask?.id;
    }
    if (!itemId) {
      throw new AppError({
        code: "visualQa.selection_not_linked",
        message: "Select a linked frame before logging a mismatch.",
        operation: event.type, severity: "warning", slice: "visual-qa"
      });
    }
    const mismatch = { ...event.mismatch, itemId };
    await this.repository.logMismatch(mismatch);
    await this.mediator.publish(new VisualMismatchLoggedEvent(mismatch));
  }
}
