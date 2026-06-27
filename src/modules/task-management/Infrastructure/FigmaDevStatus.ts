import { trackerProviderLabels } from "@core/platform/TrackerProviderKind";
import type { TrackedItem } from "../Domain/TrackedItem";

export interface FigmaDevStatusValue {
  readonly type: "READY_FOR_DEV" | "COMPLETED";
  readonly description?: string;
}

export const buildFigmaDevStatus = (item: TrackedItem): FigmaDevStatusValue | null => {
  const statusText = `${item.handoffStatus ?? ""} ${item.state}`.trim();
  const descriptionValue = item.handoffStatus || item.state || item.title;

  if (isCompleted(item)) {
    return {
      type: "COMPLETED",
      description: `${trackerProviderLabels[item.provider]} ${item.key}: ${descriptionValue}`
    };
  }

  if (/ready|handoff|active|in progress/i.test(statusText)) {
    return {
      type: "READY_FOR_DEV",
      description: `${trackerProviderLabels[item.provider]} ${item.key}: ${descriptionValue}`
    };
  }

  return null;
};

const isCompleted = (item: TrackedItem): boolean => {
  return (
    item.pullRequests.some((pullRequest) => pullRequest.status === "merged") ||
    /done|closed|resolved|completed/i.test(`${item.handoffStatus ?? ""} ${item.state}`)
  );
};
