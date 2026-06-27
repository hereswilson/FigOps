import {
  sourceControlProviderLabels,
  trackerProviderLabels,
  type SourceControlProviderKind,
  type TrackerProviderKind
} from "@core/platform/TrackerProviderKind";
import type {
  ISourceControlReader,
  ITaskTrackerReader,
  ITaskTrackerWriter
} from "../Domain/TaskPorts";

export class UnsupportedTaskTrackerAdapter implements ITaskTrackerReader, ITaskTrackerWriter {
  async fetchTrackedItem(
    request: Parameters<ITaskTrackerReader["fetchTrackedItem"]>[0]
  ): Promise<never> {
    throw unsupportedTrackerError(request.connection.provider);
  }

  async getSprintCoverage(
    request: Parameters<ITaskTrackerReader["getSprintCoverage"]>[0]
  ): Promise<never> {
    throw unsupportedTrackerError(request.connection.provider);
  }

  async addComment(request: Parameters<ITaskTrackerWriter["addComment"]>[0]): Promise<never> {
    throw unsupportedTrackerError(request.connection.provider);
  }

  async pushHandoffStatus(
    request: Parameters<ITaskTrackerWriter["pushHandoffStatus"]>[0]
  ): Promise<never> {
    throw unsupportedTrackerError(request.connection.provider);
  }

  async pushDesignSpec(
    request: Parameters<ITaskTrackerWriter["pushDesignSpec"]>[0]
  ): Promise<never> {
    throw unsupportedTrackerError(request.connection.provider);
  }
}

export class UnsupportedSourceControlReader implements ISourceControlReader {
  async getDevelopmentFeed(
    request: Parameters<ISourceControlReader["getDevelopmentFeed"]>[0]
  ): Promise<never> {
    throw unsupportedSourceControlError(request.connection.provider);
  }

  async linkBranch(request: Parameters<ISourceControlReader["linkBranch"]>[0]): Promise<never> {
    throw unsupportedSourceControlError(request.connection.provider);
  }
}

const unsupportedTrackerError = (provider: TrackerProviderKind) =>
  new Error(`${trackerProviderLabels[provider]} live task adapter is not implemented yet.`);

const unsupportedSourceControlError = (provider: SourceControlProviderKind) =>
  new Error(
    `${sourceControlProviderLabels[provider]} live source-control adapter is not implemented yet.`
  );
