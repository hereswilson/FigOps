import type { Mediator } from "@core/messaging/Mediator";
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
    await this.repository.logMismatch(event.mismatch);
    await this.mediator.publish(new VisualMismatchLoggedEvent(event.mismatch));
  }
}
