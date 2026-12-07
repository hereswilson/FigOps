import {
  ArrowRight,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  Home,
  PackageCheck,
  RefreshCw
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { emptySelectionSnapshot } from "@core/figma/SelectionSnapshot";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import type { WorkflowId } from "./WorkflowNavigation";
import { useOutboxReadModel } from "./useOutboxReadModel";
import {
  buildWorkflowHomeModel,
  selectedNodeIdFrom,
  type WorkflowHomeActionTarget,
  type WorkflowHomeReadinessStatus,
  type WorkflowHomeStatusItem
} from "./workflowHomeModel";
import {
  workflowLinkedTaskQueryOptions,
  workflowSelectionQueryOptions
} from "./workflowQueryOptions";

export const HandoffHomePanel = ({
  bridge,
  onActivateWorkflow,
  onOpenSync
}: {
  readonly bridge: PluginBridgeClient;
  readonly onActivateWorkflow?: (workflowId: WorkflowId) => void;
  readonly onOpenSync?: () => void;
}) => {
  const outbox = useOutboxReadModel(bridge);
  const selectionQuery = useQuery(workflowSelectionQueryOptions(bridge));
  const selection = selectionQuery.data ?? emptySelectionSnapshot();
  const selectedNodeId = selectedNodeIdFrom(selection);
  const linkedTaskQuery = useQuery(workflowLinkedTaskQueryOptions(bridge, selectedNodeId));
  const model = buildWorkflowHomeModel({
    linkedTask: linkedTaskQuery.data ?? null,
    outbox,
    selection
  });
  const queuedCount = model.queuedCount;
  const runNextAction = () => {
    if (model.nextAction.opensSync) {
      onOpenSync?.();
      return;
    }

    if (isWorkflowTarget(model.nextAction.target)) {
      onActivateWorkflow?.(model.nextAction.target);
    }
  };

  return (
    <section aria-labelledby="handoff-home-heading" className="panel handoff-home-panel">
      <div className="panel-header">
        <div>
          <h2 id="handoff-home-heading">Start handoff</h2>
        </div>
        <span className="home-sync-summary">
          {queuedCount === 1 ? "1 pending sync item" : `${queuedCount} pending sync items`}
        </span>
      </div>
      <section aria-label="Current selection" className="home-selection-summary">
        <Home size={18} />
        <div>
          <div className="status-row">
            <h3>{model.selectedNodeName}</h3>
            <span className="status-badge">{model.selectionStatus}</span>
          </div>
          <p>{model.selectionSummary}</p>
        </div>
      </section>
      <section aria-label="Home next action" className="home-next-action">
        {model.nextAction.opensSync ? <RefreshCw size={18} /> : <ArrowRight size={18} />}
        <div>
          <strong>Next step</strong>
          <p>{model.nextAction.description}</p>
        </div>
        <button className="button-primary" onClick={runNextAction} type="button">
          {model.nextAction.opensSync ? <RefreshCw size={16} /> : <ArrowRight size={16} />}
          {model.nextAction.label}
        </button>
      </section>
      <ul aria-label="Handoff readiness" className="home-readiness-list">
        {model.readinessItems.map((item) => (
          <WorkflowHomeReadinessItem item={item} key={item.id} />
        ))}
      </ul>
      <section aria-label="Handoff package readiness" className="home-package-preview">
        <div className="home-package-header">
          <PackageCheck size={18} />
          <div>
            <div className="status-row">
              <h3>{model.packagePreview.title}</h3>
              <span className="status-badge">{model.packagePreview.statusLabel}</span>
            </div>
            <p>{model.packagePreview.summary}</p>
          </div>
        </div>
        <ul aria-label="Package contents" className="package-preview-list">
          {model.packageItems.map((item) => (
            <WorkflowHomeReadinessItem item={item} key={item.id} />
          ))}
        </ul>
      </section>
      <details className="progressive-details" data-testid="handoff-home-status-details">
        <summary>Status snapshot</summary>
        <div className="workflow-home-grid">
          <WorkflowHomeMetric label="Connection" value="Ready to check" />
          <WorkflowHomeMetric
            detail={model.taskLinkDetail}
            label="Task link"
            value={model.taskLinkLabel}
          />
          <WorkflowHomeMetric label="Sync" value={model.syncLabel} />
        </div>
      </details>
      <details className="progressive-details" data-testid="handoff-home-progressive-details">
        <summary>Handoff path</summary>
        <section className="activation-path">
          <ol aria-label="Workflow path">
            {model.activationPath.map((step) => (
              <li data-status={step.status} key={step.id}>
                <span>{step.label}</span>
                <span className="status-badge">{step.statusLabel}</span>
              </li>
            ))}
          </ol>
        </section>
      </details>
    </section>
  );
};

const WorkflowHomeMetric = ({
  detail,
  label,
  value
}: {
  readonly detail?: string;
  readonly label: string;
  readonly value: string;
}) => (
  <div className="workflow-metric">
    <span className="muted">{label}</span>
    <strong>{value}</strong>
    {detail ? <span className="muted">{detail}</span> : null}
  </div>
);

const WorkflowHomeReadinessItem = ({ item }: { readonly item: WorkflowHomeStatusItem }) => (
  <li data-status={item.status}>
    <WorkflowHomeStatusIcon status={item.status} />
    <div>
      <span>{item.label}</span>
      <p>{item.detail}</p>
    </div>
    <span className="status-badge">{item.statusLabel}</span>
  </li>
);

const WorkflowHomeStatusIcon = ({
  status
}: {
  readonly status: WorkflowHomeReadinessStatus;
}) => {
  if (status === "needs-attention") {
    return <CircleAlert aria-hidden="true" size={16} />;
  }

  if (status === "waiting") {
    return <CircleDashed aria-hidden="true" size={16} />;
  }

  return <CircleCheck aria-hidden="true" size={16} />;
};

const isWorkflowTarget = (
  target: WorkflowHomeActionTarget
): target is Exclude<WorkflowHomeActionTarget, "sync"> =>
  target !== "sync";
