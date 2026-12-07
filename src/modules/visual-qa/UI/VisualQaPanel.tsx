import { Camera, RefreshCw, Send } from "lucide-react";
import { useDebouncedValue, useThrottledCallback } from "@tanstack/react-pacer";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useReducer, useRef } from "react";
import { isAppError } from "@core/errors/AppError";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { figOpsQueryKeys } from "@core/ui/queryKeys";
import type { OverlayState, VisualBaselineApprovalSummary } from "../PublicAPI/contracts";
import {
  type OverlayDragState,
  nudgeOverlayPosition,
  overlayPositionFromDrag,
  startOverlayDrag
} from "./overlayInteraction";
import {
  LoadQaTargetCommand,
  LogVisualMismatchEvent,
  ApproveVisualBaselineCommand,
  GetVisualBaselineSummaryQuery,
  SetOverlayOpacityCommand,
  SetOverlayPositionCommand
} from "../PublicAPI/messages";
import { captureOverlayQueryOptions } from "./visualQaQueryOptions";

interface VisualQaPanelProps {
  readonly bridge: PluginBridgeClient;
}

interface VisualQaPanelState {
  readonly approvedPreviewUrl: string;
  readonly baselineComment: string;
  readonly message: string;
  readonly messageTone: "error" | "status";
  readonly url: string;
}

type VisualQaPanelAction = {
  readonly type: "patch";
  readonly patch: Partial<VisualQaPanelState>;
};

const initialVisualQaPanelState: VisualQaPanelState = {
  approvedPreviewUrl: "http://localhost:5000",
  baselineComment: "",
  message: "",
  messageTone: "status",
  url: "http://localhost:5000"
};

const visualQaPanelReducer = (
  state: VisualQaPanelState,
  action: VisualQaPanelAction
): VisualQaPanelState => {
  switch (action.type) {
    case "patch":
      return { ...state, ...action.patch };
  }
};

export const VisualQaPanel = ({ bridge }: VisualQaPanelProps) => {
  const queryClient = useQueryClient();
  const [state, dispatch] = useReducer(visualQaPanelReducer, initialVisualQaPanelState);
  const { approvedPreviewUrl, baselineComment, message, messageTone, url } =
    state;
  const patchState = (patch: Partial<VisualQaPanelState>) => dispatch({ type: "patch", patch });
  const [debouncedPreviewUrl] = useDebouncedValue(approvedPreviewUrl, { wait: 150 });
  const dragStart = useRef<OverlayDragState | null>(null);
  const overlayQuery = useQuery(captureOverlayQueryOptions(bridge));
  const overlay = overlayQuery.data;
  const baselineSummaryQuery = useQuery({
    queryKey: figOpsQueryKeys.visualQa.baselineSummary,
    queryFn: () => bridge.send(new GetVisualBaselineSummaryQuery())
  });
  const baselineSummary = baselineSummaryQuery.data;

  const setOverlayCache = (nextOverlay: OverlayState) => {
    queryClient.setQueryData(figOpsQueryKeys.visualQa.overlay, nextOverlay);
  };

  const loadTargetMutation = useMutation({
    mutationFn: (targetUrl: string) => bridge.send(new LoadQaTargetCommand(targetUrl)),
    onError: () => {
      patchState({
        message:
          "Staging preview could not load. Check CSP frame-ancestors allows Figma embedding.",
        messageTone: "error"
      });
    },
    onSuccess: (target) => {
      patchState({
        approvedPreviewUrl: target.url,
        message: "Staging URL loaded.",
        messageTone: "status"
      });
      void queryClient.invalidateQueries({ queryKey: figOpsQueryKeys.visualQa.overlay });
    }
  });

  const setOpacityMutation = useMutation({
    mutationFn: (opacity: number) => bridge.send(new SetOverlayOpacityCommand(opacity)),
    onSuccess: (nextOverlay) => {
      setOverlayCache(nextOverlay);
      void queryClient.invalidateQueries({ queryKey: figOpsQueryKeys.visualQa.overlay });
    }
  });

  const setPositionMutation = useMutation({
    mutationFn: (position: OverlayState["position"]) =>
      bridge.send(new SetOverlayPositionCommand(position)),
    onSuccess: (nextOverlay) => {
      setOverlayCache(nextOverlay);
      void queryClient.invalidateQueries({ queryKey: figOpsQueryKeys.visualQa.overlay });
    }
  });

  const logMismatchMutation = useMutation({
    mutationFn: () =>
      bridge.publish(
        new LogVisualMismatchEvent({
          message: "Visual mismatch logged from FigOps.",
          targetUrl: approvedPreviewUrl,
          overlayState: overlay
        })
      ),
    onError: (error) => {
      patchState({
        message: isAppError(error) && error.code.startsWith("visualQa.")
          ? error.message : "Visual mismatch could not be recorded.",
        messageTone: "error"
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: figOpsQueryKeys.task.outbox });
      void queryClient.invalidateQueries({
        queryKey: figOpsQueryKeys.task.auditTimeline("current-file")
      });
      patchState({ message: "Visual mismatch comment sent.", messageTone: "status" });
    }
  });
  const approveBaselineMutation = useMutation({
    mutationFn: async (status: "accepted" | "rejected") => {
      const comment = baselineComment.trim();
      await bridge.send(
        new ApproveVisualBaselineCommand(status, approvedPreviewUrl, {
          width: window.innerWidth || 1440,
          height: window.innerHeight || 900,
          name: viewportName(window.innerWidth || 1440)
        }, "current", comment || undefined)
      );
      return bridge.send(new GetVisualBaselineSummaryQuery());
    },
    onError: () => {
      patchState({
        message: "Visual baseline decision could not be saved.",
        messageTone: "error"
      });
    },
    onSuccess: (summary) => {
      queryClient.setQueryData(figOpsQueryKeys.visualQa.baselineSummary, summary);
      void queryClient.invalidateQueries({
        queryKey: figOpsQueryKeys.visualQa.baselineSummary
      });
      patchState({
        message: "Visual baseline decision saved.",
        messageTone: "status"
      });
    }
  });

  const load = () => {
    loadTargetMutation.mutate(url);
  };

  const capture = async () => {
    const result = await overlayQuery.refetch();
    if (result.data) {
      setOverlayCache(result.data);
    }
  };

  const updateOpacity = async (opacity: number) => {
    await setOpacityMutation.mutateAsync(opacity);
  };

  const updatePosition = async (position: OverlayState["position"]) => {
    await setPositionMutation.mutateAsync(position);
  };

  const throttledOpacityUpdate = useThrottledCallback(
    (opacity: number) => {
      void updateOpacity(opacity);
    },
    { leading: true, trailing: true, wait: 75 }
  );

  const throttledPositionUpdate = useThrottledCallback(
    (position: OverlayState["position"]) => {
      void updatePosition(position);
    },
    { leading: true, trailing: true, wait: 50 }
  );

  const beginDrag = (event: React.PointerEvent<HTMLElement> | React.MouseEvent<HTMLElement>) => {
    dragStart.current = startOverlayDrag(overlay.position, pointerFromEvent(event));
  };

  const dragOverlay = async (event: React.PointerEvent<HTMLElement> | React.MouseEvent<HTMLElement>) => {
    if (!dragStart.current) {
      return;
    }

    const position = overlayPositionFromDrag(dragStart.current, pointerFromEvent(event));
    setOverlayCache({ ...overlay, position });
    throttledPositionUpdate(position);
  };

  const endDrag = () => {
    dragStart.current = null;
  };

  const nudgeOverlay = async (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const position = nudgeOverlayPosition(overlay.position, event.key, event.shiftKey);
    if (!position) {
      return;
    }

    event.preventDefault();
    setOverlayCache({ ...overlay, position });
    await updatePosition(position);
  };

  const logMismatch = async () => {
    logMismatchMutation.mutate();
  };

  const approveBaseline = async (status: "accepted" | "rejected") => {
    await approveBaselineMutation.mutateAsync(status);
  };

  return (
    <section aria-label="Visual QA workspace" className="panel">
      <div className="panel-header">
        <h2>Verify build</h2>
      </div>

      <div className="field-grid">
        <label>
          Staging URL
          <input
            disabled={loadTargetMutation.isPending}
            value={url}
            onChange={(event) => patchState({ url: event.target.value })}
          />
        </label>
        <button
          className="button-primary"
          type="button"
          onClick={load}
          disabled={loadTargetMutation.isPending}
        >
          <RefreshCw size={16} />
          Load preview
        </button>
      </div>

      <div className="toolbar">
        <button
          className="button-secondary"
          type="button"
          onClick={capture}
          disabled={overlayQuery.isFetching}
        >
          <Camera size={16} />
          Capture ghost overlay
        </button>
        <button
          className="button-secondary"
          type="button"
          onClick={logMismatch}
          disabled={loadTargetMutation.isPending || logMismatchMutation.isPending}
        >
          <Send size={16} />
          Log mismatch
        </button>
        <button
          className="button-secondary"
          type="button"
          onClick={() => approveBaseline("accepted")}
          disabled={loadTargetMutation.isPending || approveBaselineMutation.isPending}
        >
          <Send size={16} />
          Accept Baseline
        </button>
        <button
          className="button-secondary"
          type="button"
          onClick={() => approveBaseline("rejected")}
          disabled={
            loadTargetMutation.isPending ||
            approveBaselineMutation.isPending ||
            baselineComment.trim().length === 0
          }
        >
          <Send size={16} />
          Reject Baseline
        </button>
      </div>

      <label>
        Baseline note
        <textarea
          disabled={approveBaselineMutation.isPending}
          maxLength={500}
          rows={3}
          value={baselineComment}
          onChange={(event) => patchState({ baselineComment: event.target.value })}
        />
      </label>

      <label>
        Ghost Opacity
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={overlay.opacity}
          disabled={setOpacityMutation.isPending}
          onChange={(event) => {
            const opacity = Number(event.target.value);
            setOverlayCache({ ...overlay, opacity });
            throttledOpacityUpdate(opacity);
          }}
        />
      </label>

      <div className="qa-stage">
        <iframe
          sandbox="allow-forms allow-modals allow-popups allow-scripts"
          title="Staging preview"
          src={debouncedPreviewUrl}
          onError={() =>
            patchState({
              message:
                "Staging preview could not load. Check CSP frame-ancestors allows Figma embedding.",
              messageTone: "error"
            })
          }
        />
        {overlay.imageDataUrl && (
          <button
            aria-label="Move Figma ghost overlay"
            className="ghost-overlay-button"
            onPointerDown={beginDrag}
            onPointerMove={dragOverlay}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onMouseDown={beginDrag}
            onMouseMove={dragOverlay}
            onMouseUp={endDrag}
            onKeyDown={nudgeOverlay}
            style={{
              opacity: overlay.opacity,
              transform: `translate(${overlay.position.x}px, ${overlay.position.y}px)`
            }}
            type="button"
          >
            <img src={overlay.imageDataUrl} alt="Figma ghost overlay" />
          </button>
        )}
      </div>

      {baselineSummary && (baselineSummary.accepted > 0 || baselineSummary.rejected > 0)
        ? <VisualBaselineSummaryView summary={baselineSummary} /> : null}
      <p
        aria-label="Visual QA feedback"
        aria-live={messageTone === "error" ? "assertive" : "polite"}
        className={`notice ${messageTone === "error" ? "notice-error" : "notice-status"}`}
        role={messageTone === "error" ? "alert" : "status"}
      >
        {message}
      </p>
    </section>
  );
};

const pointerFromEvent = (
  event: React.PointerEvent<HTMLElement> | React.MouseEvent<HTMLElement>
) => ({
  x: event.clientX,
  y: event.clientY
});

const viewportName = (width: number): string => {
  if (width < 600) return "mobile";
  if (width < 1024) return "tablet";
  return "desktop";
};

const VisualBaselineSummaryView = ({
  summary
}: {
  readonly summary: VisualBaselineApprovalSummary;
}) => (
  <section aria-label="Visual baseline approvals" className="stack">
    <h3>Visual baseline approvals</h3>
    <output aria-label="Latest baseline decision" className="status-row">
      <span className="status-badge">{summary.accepted} accepted</span>
      <span className="status-badge">{summary.rejected} rejected</span>
      {summary.latestStatus ? (
        <span className="status-badge">Latest {summary.latestStatus}</span>
      ) : null}
    </output>
    <ul className="dense-list">
      {summary.viewportLabels.map((label) => (
        <li key={label}>{label}</li>
      ))}
    </ul>
  </section>
);
