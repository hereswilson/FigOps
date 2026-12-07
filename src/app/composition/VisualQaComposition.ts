import type { Mediator } from "@core/messaging/Mediator";
import { AppError } from "@core/errors/AppError";
import type { IStorageProvider } from "@core/storage/IStorageProvider";
import {
  CaptureOverlaySnapshotHandler,
  CompareVisualSnapshotsHandler,
  LoadQaTargetHandler,
  LogVisualMismatchHandler,
  SetOverlayOpacityHandler,
  SetOverlayPositionHandler
} from "@modules/visual-qa/Application/VisualQaHandlers";
import {
  ApproveVisualBaselineHandler,
  GetVisualBaselineSummaryHandler,
  InMemoryVisualBaselineApprovalRepository
} from "@modules/visual-qa/Application/VisualBaselineHandlers";
import {
  ApproveVisualBaselineCommand,
  CaptureOverlaySnapshotQuery,
  CompareVisualSnapshotsQuery,
  GetVisualBaselineSummaryQuery,
  LoadQaTargetCommand,
  LogVisualMismatchEvent,
  SetOverlayOpacityCommand,
  SetOverlayPositionCommand,
  VisualMismatchLoggedEvent,
  VisualQaMessageTypes
} from "@modules/visual-qa/PublicAPI";
import { FigmaVisualQaRepository } from "@modules/visual-qa/Infrastructure/FigmaVisualQaRepository";
import { InMemoryVisualQaRepository } from "@modules/visual-qa/Infrastructure/InMemoryVisualQaRepository";
import { StorageBackedVisualBaselineApprovalRepository } from "@modules/visual-qa/Infrastructure/StorageBackedVisualBaselineApprovalRepository";
import type { MediatorRegistration } from "./MediatorRegistration";

export interface VisualQaCompositionOptions {
  readonly mediator: Mediator;
  readonly onMismatchCommentRequested?: (itemId: string, message: string) => Promise<boolean>;
  readonly registration: MediatorRegistration;
  readonly runtime: "figma" | "memory";
  readonly storage?: IStorageProvider;
}

export const registerVisualQaComposition = ({
  mediator,
  onMismatchCommentRequested,
  registration,
  runtime,
  storage
}: VisualQaCompositionOptions): void => {
  const visualQaRepository =
    runtime === "figma" ? new FigmaVisualQaRepository() : new InMemoryVisualQaRepository();
  const baselineApprovals = storage
    ? new StorageBackedVisualBaselineApprovalRepository(storage)
    : new InMemoryVisualBaselineApprovalRepository();

  registration.registerRequest(VisualQaMessageTypes.loadTarget, (command: LoadQaTargetCommand) =>
    new LoadQaTargetHandler(visualQaRepository).handle(command)
  );
  registration.registerRequest(VisualQaMessageTypes.captureOverlay, (query: CaptureOverlaySnapshotQuery) =>
    new CaptureOverlaySnapshotHandler(visualQaRepository).handle(query)
  );
  registration.registerRequest(VisualQaMessageTypes.setOverlayOpacity, (command: SetOverlayOpacityCommand) =>
    new SetOverlayOpacityHandler(visualQaRepository).handle(command)
  );
  registration.registerRequest(VisualQaMessageTypes.setOverlayPosition, (command: SetOverlayPositionCommand) =>
    new SetOverlayPositionHandler(visualQaRepository).handle(command)
  );
  registration.registerRequest(VisualQaMessageTypes.compareSnapshots, (query: CompareVisualSnapshotsQuery) =>
    new CompareVisualSnapshotsHandler().handle(query)
  );
  registration.registerRequest(VisualQaMessageTypes.approveBaseline, (command: ApproveVisualBaselineCommand) =>
    new ApproveVisualBaselineHandler(baselineApprovals).handle(command)
  );
  registration.registerRequest(VisualQaMessageTypes.getBaselineSummary, (query: GetVisualBaselineSummaryQuery) =>
    new GetVisualBaselineSummaryHandler(baselineApprovals).handle(query)
  );
  registration.registerEvent(VisualQaMessageTypes.logMismatch, (event: LogVisualMismatchEvent) =>
    new LogVisualMismatchHandler(visualQaRepository, mediator).handle(event)
  );
  registration.registerEvent(
    VisualQaMessageTypes.mismatchLogged,
    async (event: VisualMismatchLoggedEvent) => {
      if (!event.mismatch.itemId || !onMismatchCommentRequested) {
        throw new AppError({
          code: "visualQa.comment_unavailable", message: "Visual mismatch comments are unavailable.",
          severity: "warning", slice: "visual-qa", operation: VisualQaMessageTypes.logMismatch
        });
      }

      if (!await onMismatchCommentRequested(event.mismatch.itemId, event.mismatch.message)) {
        throw new AppError({
          code: "visualQa.comment_not_sent", message: "Visual mismatch comment was not sent. Check Pending Sync.",
          severity: "warning", slice: "visual-qa", operation: VisualQaMessageTypes.logMismatch
        });
      }
    }
  );
};
