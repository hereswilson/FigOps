import { Clipboard, RefreshCw, Trash2 } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { DiscardQueuedWriteCommand, ReplayQueuedWriteCommand } from "@modules/task-management/PublicAPI";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { figOpsQueryKeys } from "@core/ui/queryKeys";
import { useOutboxReadModel } from "./useOutboxReadModel";

export const SyncCenterDrawer = ({ bridge }: { readonly bridge: PluginBridgeClient }) => {
  const queryClient = useQueryClient();
  const outbox = useOutboxReadModel(bridge);
  const [feedback, setFeedback] = useState("");
  const [pendingEntryIds, setPendingEntryIds] = useState<ReadonlySet<string>>(() => new Set());
  const markPendingEntry = (entryId: string): boolean => {
    if (pendingEntryIds.has(entryId)) {
      return false;
    }

    setPendingEntryIds((current) => new Set(current).add(entryId));
    return true;
  };
  const unmarkPendingEntry = (entryId: string | undefined) => {
    if (!entryId) {
      return;
    }

    setPendingEntryIds((current) => {
      const next = new Set(current);
      next.delete(entryId);
      return next;
    });
  };
  const replayMutation = useMutation({
    mutationFn: (entryId: string) => bridge.send(new ReplayQueuedWriteCommand(entryId)),
    onSuccess: () => {
      setFeedback("Pending Sync item retried.");
      void queryClient.invalidateQueries({ queryKey: figOpsQueryKeys.task.outbox });
    },
    onError: () => {
      setFeedback("Pending Sync item retry failed.");
    },
    onSettled: (_entry, _error, entryId) => {
      unmarkPendingEntry(entryId);
    }
  });
  const discardMutation = useMutation({
    mutationFn: (entryId: string) => bridge.send(new DiscardQueuedWriteCommand(entryId)),
    onSuccess: () => {
      setFeedback("Pending Sync item discarded.");
      void queryClient.invalidateQueries({ queryKey: figOpsQueryKeys.task.outbox });
    },
    onError: () => {
      setFeedback("Pending Sync item discard failed.");
    },
    onSettled: (_entry, _error, entryId) => {
      unmarkPendingEntry(entryId);
    }
  });
  const retryEntry = (entryId: string) => {
    if (markPendingEntry(entryId)) {
      replayMutation.mutate(entryId);
    }
  };
  const discardEntry = (entryId: string) => {
    if (markPendingEntry(entryId)) {
      discardMutation.mutate(entryId);
    }
  };
  const copySafeDiagnostics = (safeDiagnostic: string) => {
    if (!navigator.clipboard?.writeText) {
      setFeedback("Clipboard unavailable.");
      return;
    }

    void navigator.clipboard
      .writeText(safeDiagnostic)
      .then(() => setFeedback("Safe diagnostics copied."))
      .catch(() => setFeedback("Safe diagnostics copy failed."));
  };

  return (
    <section aria-label="Pending sync" className="sync-drawer">
      <div className="panel-header">
        <div>
          <h2>Pending Sync</h2>
          <p className="notice">{outbox.openPluginToSyncMessage}</p>
        </div>
        <span className="status-badge">
          {outbox.entries.length === 1
            ? "1 item needs attention"
            : `${outbox.entries.length} items need attention`}
        </span>
      </div>
      {outbox.entries.length === 0 ? (
        <p className="muted">No local work is waiting to sync.</p>
      ) : (
        <ul className="dense-list">
          {outbox.entries.map((entry) => (
            <li className="sync-entry" key={entry.id}>
              <div className="status-row">
                <strong>{entry.operationLabel}</strong>
                <span className={`status-badge status-badge-${entry.status}`}>
                  {entry.statusLabel}
                </span>
                <span className="status-badge">{entry.attemptLabel}</span>
              </div>
              {entry.lastError ? <p className="notice notice-error">{entry.lastError}</p> : null}
              <div className="toolbar">
                <button
                  aria-label={`Copy safe diagnostics ${entry.id}`}
                  className="button-secondary"
                  onClick={() => copySafeDiagnostics(entry.safeDiagnostic)}
                  title="Copy safe diagnostics"
                  type="button"
                >
                  <Clipboard size={16} />
                  Copy
                </button>
                <button
                  aria-label={`Retry pending sync ${entry.id}`}
                  className="button-primary"
                  disabled={!entry.canRetry || pendingEntryIds.has(entry.id)}
                  onClick={() => retryEntry(entry.id)}
                  type="button"
                >
                  <RefreshCw size={16} />
                  Retry
                </button>
                <button
                  aria-label={`Discard pending sync ${entry.id}`}
                  className="button-secondary"
                  disabled={!entry.canDiscard || pendingEntryIds.has(entry.id)}
                  onClick={() => discardEntry(entry.id)}
                  type="button"
                >
                  <Trash2 size={16} />
                  Discard
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p
        aria-label="Sync center feedback"
        aria-live="polite"
        className="notice"
        role="status"
      >
        {feedback}
      </p>
    </section>
  );
};
