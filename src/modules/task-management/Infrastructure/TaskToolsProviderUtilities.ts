
import {
  trustedProviderText,
  trustedShortProviderText
} from "./ProviderContentTrust";
import { isRecord } from "@core/validation/guards";
import {
  createDefaultCapabilities,
  type SprintCoverage,
  type TrackedItem
} from "../Domain/TrackedItem";
import { calculateSprintCoverage } from "./SprintCoverageCalculator";

export const issueTrackerCapabilities = () =>
  createDefaultCapabilities({
    canWriteComments: true,
    canPushDesignSpec: true,
    canPushHandoffStatus: true
  });

export const coverage = (
  provider: TrackedItem["provider"],
  sprintName: string,
  ids: readonly string[],
  linkedItemIds: readonly string[]
): SprintCoverage => calculateSprintCoverage(provider, sprintName, ids, linkedItemIds);

export const arrayOrEmpty = <TItem>(value: unknown): readonly TItem[] =>
  Array.isArray(value) ? (value as readonly TItem[]) : [];

export const parseJsonObject = (value: string | null | undefined): Record<string, unknown> | undefined => {
  if (!value) {
    return undefined;
  }

  try {
    const parsed = JSON.parse(value) as unknown;
    return isRecord(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
};

export const recordValue = (
  record: Record<string, unknown> | undefined,
  key: string
): Record<string, unknown> | undefined => {
  const value = record?.[key];
  return isRecord(value) ? value : undefined;
};

export const stringValue = (
  record: Record<string, unknown> | undefined,
  key: string
): string | undefined => {
  const value = record?.[key];
  return typeof value === "string" ? value : undefined;
};

export { isRecord };

export const stripHtml = (value: string): string => value.replace(/<[^>]*>/g, "");

export const encodePathSegment = (value: string): string => encodeURIComponent(value);

export const trustedOptionalShortText = (value: string | undefined): string | undefined =>
  value === undefined ? undefined : trustedShortProviderText(value);

export const trustedOptionalProviderText = (value: string | undefined): string | undefined =>
  value === undefined ? undefined : trustedProviderText(value);
