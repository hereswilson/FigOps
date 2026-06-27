import { useIsFetching, useIsMutating, useMutationState } from "@tanstack/react-query";

export const AppAsyncActivityIndicator = () => {
  const pendingReads = useIsFetching();
  const pendingWrites = useIsMutating();
  const pendingWriteLabels = useMutationState<string | undefined>({
    filters: { status: "pending" },
    select: (mutation) => {
      const meta = mutation.options.meta as
        | { readonly activityLabel?: unknown }
        | undefined;
      return typeof meta?.activityLabel === "string" ? meta.activityLabel : undefined;
    }
  });
  const pendingWriteLabel = pendingWriteLabels.find(Boolean);

  if (pendingReads + pendingWrites === 0) {
    return null;
  }

  return (
    <p
      aria-label="Background activity"
      aria-live="polite"
      className="async-activity"
      role="status"
    >
      {pendingWrites > 0
        ? pendingWriteLabel ?? "Saving changes..."
        : "Syncing latest data..."}
    </p>
  );
};
