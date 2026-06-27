type LocalSyncBadgeTone = "status" | "warning";
type QueuedWriteKind = "comment" | "design-spec" | "handoff-status";

interface QueuedWriteSignal {
  readonly kind: QueuedWriteKind;
  readonly label: string;
}

interface StaleProviderDataSignal {
  readonly ageMs: number;
  readonly label: string;
  readonly providerLabel: string;
}

interface DegradedProviderSignal {
  readonly capability: string;
  readonly detail: string;
  readonly providerLabel: string;
}

export interface LocalSyncReadModelInput {
  readonly degradedProviders?: readonly DegradedProviderSignal[];
  readonly maxNotices?: number;
  readonly queuedWrites?: readonly QueuedWriteSignal[];
  readonly staleData?: readonly StaleProviderDataSignal[];
}

interface LocalSyncBadge {
  readonly label: string;
  readonly tone: LocalSyncBadgeTone;
}

export interface LocalSyncReadModel {
  readonly badges: readonly LocalSyncBadge[];
  readonly hasLocalSyncWork: boolean;
  readonly notices: readonly string[];
  readonly summary: string;
}

const defaultMaxNotices = 5;
const maxNoticeLabelLength = 96;
const maxNoticeDetailLength = 140;

export const buildLocalSyncReadModel = (
  input: LocalSyncReadModelInput
): LocalSyncReadModel => {
  const queuedWrites = input.queuedWrites ?? [];
  const staleData = input.staleData ?? [];
  const degradedProviders = input.degradedProviders ?? [];
  const allNotices = [
    ...queuedWriteNotices(queuedWrites),
    ...staleData.map(staleDataNotice),
    ...degradedProviders.map(degradedProviderNotice)
  ];
  const maxNotices = input.maxNotices ?? defaultMaxNotices;
  const notices = cappedNotices(allNotices, maxNotices);
  const badges = [
    ...(queuedWrites.length > 0
      ? [{ label: plural(queuedWrites.length, "pending sync item"), tone: "warning" as const }]
      : []),
    ...(staleData.length > 0
      ? [{ label: plural(staleData.length, "stale item"), tone: "status" as const }]
      : []),
    ...(degradedProviders.length > 0
      ? [
          {
            label: plural(degradedProviders.length, "degraded provider"),
            tone: "warning" as const
          }
        ]
      : [])
  ];
  const hasLocalSyncWork = badges.length > 0;

  return {
    badges,
    hasLocalSyncWork,
    notices,
    summary: hasLocalSyncWork
      ? summaryFor({ degradedProviders, queuedWrites, staleData })
      : "Local provider data is current."
  };
};

const queuedWriteNotices = (queuedWrites: readonly QueuedWriteSignal[]): readonly string[] =>
  queuedWrites.length > 0
    ? [`Open FigOps to replay ${plural(queuedWrites.length, "pending sync item")}.`]
    : [];

const staleDataNotice = (signal: StaleProviderDataSignal): string =>
  `${noticeLabel(signal.label)} is showing last-known ${noticeLabel(
    signal.providerLabel
  )} data from ${formatAge(signal.ageMs)} ago.`;

const degradedProviderNotice = (signal: DegradedProviderSignal): string =>
  `${noticeLabel(signal.providerLabel)} ${noticeLabel(
    signal.capability
  )} is degraded: ${noticeDetail(signal.detail)}`;

const cappedNotices = (notices: readonly string[], maxNotices: number): readonly string[] => {
  if (notices.length <= maxNotices) {
    return notices;
  }

  if (maxNotices <= 1) {
    return [`${notices.length} local sync notices are hidden.`];
  }

  return [
    ...notices.slice(0, maxNotices - 1),
    `${notices.length - (maxNotices - 1)} more local sync notices are hidden.`
  ];
};

const summaryFor = (input: {
  readonly degradedProviders: readonly DegradedProviderSignal[];
  readonly queuedWrites: readonly QueuedWriteSignal[];
  readonly staleData: readonly StaleProviderDataSignal[];
}): string => {
  const actions = [
    ...(input.queuedWrites.length > 0 ? ["sync pending local work"] : []),
    ...(input.staleData.length > 0 ? ["refresh stale provider data"] : []),
    ...(input.degradedProviders.length > 0 ? ["review degraded providers"] : [])
  ];

  return `Open FigOps to ${joinHumanList(actions)}.`;
};

const joinHumanList = (values: readonly string[]): string => {
  if (values.length <= 1) {
    return values[0] ?? "";
  }

  if (values.length === 2) {
    return `${values[0]} and ${values[1]}`;
  }

  return `${values.slice(0, -1).join(", ")}, and ${values.at(-1)}`;
};

const plural = (count: number, singular: string): string =>
  `${count} ${singular}${count === 1 ? "" : "s"}`;

const noticeLabel = (value: string): string => truncateAtWordBoundary(value, maxNoticeLabelLength);

const noticeDetail = (value: string): string =>
  truncateAtWordBoundary(value, maxNoticeDetailLength);

const truncateAtWordBoundary = (value: string, maxLength: number): string => {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) {
    return normalized;
  }

  const sliced = normalized.slice(0, maxLength - 3).trimEnd();
  const wordBoundary = sliced.lastIndexOf(" ");
  const minimumUsefulBoundary = Math.floor(maxLength * 0.6);
  const prefix =
    wordBoundary > minimumUsefulBoundary ? sliced.slice(0, wordBoundary) : sliced;

  return `${prefix}...`;
};

const formatAge = (ageMs: number): string => {
  const safeAgeMs = Math.max(0, ageMs);
  const minutes = Math.floor(safeAgeMs / 60_000);
  if (minutes < 1) {
    return "less than 1m";
  }

  if (minutes < 60) {
    return `${minutes}m`;
  }

  const hours = Math.floor(minutes / 60);
  return `${hours}h`;
};
