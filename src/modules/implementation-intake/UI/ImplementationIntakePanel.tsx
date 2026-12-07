import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Code2, Save } from "lucide-react";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import type { DesignAst } from "@core/design/DesignAst";
import { safeExternalHref } from "@core/security/TrustedContent";
import { figOpsQueryKeys } from "@core/ui/queryKeys";
import { VirtualList, type VirtualListItemProps } from "@core/ui/VirtualList";
import type {
  ComponentMapSuggestion,
  ComponentWorkbenchReadModel,
  DesignerApprovalAction,
  ImplementationDifference,
  ImplementationParserRequest
} from "../PublicAPI/contracts";
import {
  ApproveDesignUpdateCommand,
  SaveDesignComparisonBaselineCommand
} from "../PublicAPI/messages";
import {
  groupImplementationDifferences,
  type DifferenceGroup,
  severityLabel
} from "./implementationDifferenceGroups";
import {
  implementationComparisonQueryOptions,
  implementationWorkbenchQueryOptions,
  implementationSourceFingerprint
} from "./implementationIntakeQueryOptions";

interface ImplementationIntakePanelProps {
  readonly bridge: PluginBridgeClient;
  readonly designAst?: DesignAst;
}

export const ImplementationIntakePanel = ({
  bridge,
  designAst
}: ImplementationIntakePanelProps) => {
  const queryClient = useQueryClient();
  const [source, setSource] = useState("");
  const [sourceKind, setSourceKind] = useState<ImplementationParserRequest["sourceKind"]>("jsx");
  const [sourceComparisonOpen, setSourceComparisonOpen] = useState(false);
  const [workbench, setWorkbench] = useState<{
    readonly key: string;
    readonly value: ComponentWorkbenchReadModel;
  } | null>(null);
  const [message, setMessage] = useState("");
  const comparisonQuery = useQuery(
    implementationComparisonQueryOptions(bridge, designAst, source, sourceKind, "ui-source")
  );
  const workbenchQueryOptions = implementationWorkbenchQueryOptions(
    bridge,
    designAst,
    source,
    sourceKind,
    "ui-source"
  );
  const result = comparisonQuery.data ?? null;
  const workbenchKey = JSON.stringify(workbenchQueryOptions.queryKey);
  const activeWorkbench = workbench?.key === workbenchKey ? workbench.value : null;
  const approveMutation = useMutation({
    mutationFn: (request: {
      readonly action: "accept-implementation" | "keep-design";
      readonly differenceId: string;
    }) => bridge.send(new ApproveDesignUpdateCommand(request.differenceId, request.action)),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: figOpsQueryKeys.implementationIntake.comparison(
          sourceKind,
          implementationSourceFingerprint(source)
        )
      });
      setMessage("Decision saved.");
    }
  });
  const workbenchMutation = useMutation({
    mutationFn: () => queryClient.fetchQuery(workbenchQueryOptions),
    onSuccess: (readModel) => {
      setWorkbench({ key: workbenchKey, value: readModel });
      queryClient.setQueryData(workbenchQueryOptions.queryKey, readModel);
      void queryClient.invalidateQueries({
        queryKey: workbenchQueryOptions.queryKey
      });
      setMessage("Component map suggestions built.");
    }
  });
  const baselineMutation = useMutation({
    mutationFn: () => bridge.send(new SaveDesignComparisonBaselineCommand()),
    onSuccess: async () => {
      await workbenchMutation.mutateAsync();
      setMessage("Comparison baseline saved.");
    }
  });
  const differenceGroups = useMemo(
    () => (result ? groupImplementationDifferences(result.differences) : []),
    [result]
  );

  const compare = async () => {
    setMessage("");
    await comparisonQuery.refetch();
  };

  const buildWorkbench = async () => {
    await workbenchMutation.mutateAsync();
  };

  const approve = async (
    differenceId: string,
    action: "accept-implementation" | "keep-design"
  ) => {
    await approveMutation.mutateAsync({ action, differenceId });
  };

  return (
    <section className="panel" aria-labelledby="implementation-intake-heading">
      <div className="panel-header">
        <h2 id="implementation-intake-heading">Component map</h2>
      </div>
      <button
        className="button-primary"
        disabled={workbenchMutation.isPending}
        onClick={buildWorkbench}
        type="button"
      >
        <Code2 size={16} />
        Build Component Map
      </button>
      <details
        className="progressive-details"
        data-testid="implementation-source-comparison-details"
        open={sourceComparisonOpen}
      >
        <summary
          onClick={(event) => {
            event.preventDefault();
            setSourceComparisonOpen((isOpen) => !isOpen);
          }}
        >
          Compare build source
        </summary>
        {sourceComparisonOpen ? (
          <div className="stack implementation-source-comparison">
            <label htmlFor="implementation-source-kind">
              Code source type
            </label>
            <select
              id="implementation-source-kind"
              onChange={(event) => {
                setSourceKind(event.target.value as ImplementationParserRequest["sourceKind"]);
                setWorkbench(null);
              }}
              value={sourceKind}
            >
              <option value="jsx">JSX</option>
              <option value="storybook">Storybook CSF</option>
              <option value="razor">Razor</option>
              <option value="dom">DOM Snapshot</option>
              <option value="react">React</option>
              <option value="vue">Vue</option>
              <option value="svelte">Svelte</option>
              <option value="angular">Angular</option>
            </select>
            <label htmlFor="implementation-source">
              Build source
            </label>
            <textarea
              id="implementation-source"
              onChange={(event) => {
                setSource(event.target.value);
                setWorkbench(null);
              }}
              rows={8}
              value={source}
            />
            <button
              className="button-secondary"
              disabled={comparisonQuery.isFetching}
              onClick={compare}
              type="button"
            >
              Compare
            </button>
          </div>
        ) : null}
      </details>
      {message ? <p role="status">{message}</p> : null}
      {activeWorkbench ? <ComponentWorkbenchView readModel={activeWorkbench} /> : null}
      {activeWorkbench ? (
        <button className="button-secondary" type="button" disabled={baselineMutation.isPending} onClick={() => baselineMutation.mutate()}>
          <Save size={16} /> Save comparison baseline
        </button>
      ) : null}
      {result ? (
        <div className="stack" aria-live="polite">
          <h3>Design differences</h3>
          {result.differences.length === 0 ? <p>No differences found.</p> : null}
          <VirtualList
            estimateSize={() => 180}
            fallbackItemLimit={16}
            getKey={(group) => group.id}
            itemComponent={DifferenceGroupListItem}
            itemContext={{
              approve,
              isApprovePending: approveMutation.isPending
            }}
            items={differenceGroups}
          />
        </div>
      ) : null}
    </section>
  );
};

interface DifferenceGroupListItemContext {
  readonly approve: (
    differenceId: string,
    action: DesignerApprovalAction
  ) => Promise<void>;
  readonly isApprovePending: boolean;
}

const DifferenceGroupListItem = ({
  context,
  item
}: VirtualListItemProps<DifferenceGroup, DifferenceGroupListItemContext>) => (
  <fieldset
    aria-label={`${item.componentName} ${item.severity}`}
    className="difference-group"
  >
    <div className="status-row">
      <h4>{item.componentName}</h4>
      <span className="status-badge">{severityLabel(item.severity)}</span>
    </div>
    <VirtualList
      estimateSize={() => 80}
      getKey={(difference) => difference.id}
      itemComponent={DifferenceListItem}
      itemContext={context}
      items={item.differences}
    />
  </fieldset>
);

const DifferenceListItem = ({
  context,
  item
}: VirtualListItemProps<ImplementationDifference, DifferenceGroupListItemContext>) => (
  <>
    <span>{item.message}</span>
    <div className="toolbar">
      <button
        disabled={context.isApprovePending}
        onClick={() => void context.approve(item.id, "accept-implementation")}
        type="button"
      >
        Accept Implementation
      </button>
      <button
        className="button-secondary"
        disabled={context.isApprovePending}
        onClick={() => void context.approve(item.id, "keep-design")}
        type="button"
      >
        Keep Design
      </button>
    </div>
  </>
);

const ComponentWorkbenchView = ({
  readModel
}: {
  readonly readModel: ComponentWorkbenchReadModel;
}) => (
  <section aria-label="Component map suggestions" className="stack">
    <h3>Component map suggestions</h3>
    <ComponentSuggestionsTable suggestions={readModel.workbench.suggestions} />
    <ComponentPlaygroundView readModel={readModel} />
    <MultiScreenHandoffView readModel={readModel} />
    <StorybookPreviewView readModel={readModel} />
    {readModel.versionComparison ? (
      <DesignChangeComparisonView comparison={readModel.versionComparison} />
    ) : null}
  </section>
);

const ComponentSuggestionsTable = ({
  suggestions
}: {
  readonly suggestions: readonly ComponentMapSuggestion[];
}) => {
  if (suggestions.length === 0) {
    return <p className="muted">No component map suggestions yet.</p>;
  }

  return (
    <table>
      <caption>Suggested component mappings</caption>
      <thead>
        <tr>
          <th scope="col">Mapping</th>
          <th scope="col">Confidence</th>
          <th scope="col">Reason</th>
        </tr>
      </thead>
      <tbody>
        {suggestions.map((suggestion) => (
          <tr
            key={`${suggestion.figmaComponentName}:${suggestion.suggestedTargetComponentName}`}
          >
            <th scope="row">
              {suggestion.figmaComponentName} -&gt;{" "}
              {suggestion.suggestedTargetComponentName}
            </th>
            <td>{Math.round(suggestion.confidence * 100)}% confidence</td>
            <td>{suggestion.reason}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};

const ComponentPlaygroundView = ({
  readModel
}: {
  readonly readModel: ComponentWorkbenchReadModel;
}) => (
  <section aria-label="Component playground" className="stack">
    <h4>Playground</h4>
    <VirtualList
      estimateSize={() => 56}
      getKey={(row) => `${row.figmaComponentName}:${row.targetComponentName}`}
      itemComponent={ComponentPlaygroundListItem}
      items={readModel.playground}
    />
  </section>
);

const ComponentPlaygroundListItem = ({
  item
}: VirtualListItemProps<ComponentWorkbenchReadModel["playground"][number], undefined>) => (
  <>
    {item.targetComponentName}
    {item.storybookLinks.map((link) => (
      <span key={link.storyId}> {link.storyId}</span>
    ))}
  </>
);

const MultiScreenHandoffView = ({
  readModel
}: {
  readonly readModel: ComponentWorkbenchReadModel;
}) => (
  <section aria-label="Multi-screen handoff" className="stack">
    <div className="status-row">
      <h4>Multi-screen handoff</h4>
      <span className="status-badge">{readModel.responsivePackage.packageName}</span>
    </div>
    <VirtualList
      estimateSize={() => 36}
      getKey={(frame) => `${frame.breakpoint}:${frame.nodeId}`}
      itemComponent={MultiScreenFrameListItem}
      items={readModel.responsivePackage.frames}
    />
    <p>
      {readModel.responsivePackage.packageName}
      {readModel.responsivePackage.missingBreakpoints.length > 0
        ? ` Missing ${readModel.responsivePackage.missingBreakpoints.join(", ")}`
        : " All breakpoints linked"}
    </p>
  </section>
);

const MultiScreenFrameListItem = ({
  item
}: VirtualListItemProps<
  ComponentWorkbenchReadModel["responsivePackage"]["frames"][number],
  undefined
>) => (
  <>
    {item.frameName} <span className="status-badge">{item.breakpoint}</span>
  </>
);

const StorybookPreviewView = ({
  readModel
}: {
  readonly readModel: ComponentWorkbenchReadModel;
}) => {
  const links = useMemo(() => storybookPreviewLinks(readModel), [readModel]);

  if (links.length === 0) {
    return null;
  }

  return (
    <section aria-label="Storybook implementation preview" className="stack">
      <h4>Storybook implementation preview</h4>
      <VirtualList
        estimateSize={() => 240}
        getKey={({ link, row }) => `${row.targetComponentName}:${link.storyId}`}
        itemComponent={StorybookPreviewListItem}
        items={links}
      />
    </section>
  );
};

type StorybookPreviewListItemModel = ReturnType<typeof storybookPreviewLinks>[number];

const storybookPreviewLinks = (
  readModel: ComponentWorkbenchReadModel
) =>
  readModel.playground.flatMap((row) =>
    row.storybookLinks.map((link) => ({
      link,
      row,
      safeUrl: safeExternalHref(link.storyUrl, { allowLocalhostHttp: true })
    }))
  );

const StorybookPreviewListItem = ({
  item
}: VirtualListItemProps<StorybookPreviewListItemModel, undefined>) => (
  <div className="stack">
    <div className="status-row">
      <strong>{item.row.targetComponentName}</strong>
      {item.safeUrl ? (
        <a href={item.safeUrl} rel="noreferrer" target="_blank">
          Open {item.link.storyId}
        </a>
      ) : (
        <span className="status-badge">Preview URL blocked</span>
      )}
    </div>
    {item.safeUrl ? (
      <iframe
        className="storybook-preview-frame"
        sandbox="allow-forms allow-modals allow-popups allow-scripts"
        src={item.safeUrl}
        title={`Storybook preview ${item.row.targetComponentName}`}
      />
    ) : null}
  </div>
);

const DesignChangeComparisonView = ({
  comparison
}: {
  readonly comparison: NonNullable<ComponentWorkbenchReadModel["versionComparison"]>;
}) => {
  const changes = useMemo(() => designChangeListItems(comparison), [comparison]);

  return (
    <section aria-label="Design change comparison" className="stack">
      <div className="status-row">
        <h4>Design change comparison</h4>
        <span className="status-badge">
          {!comparison.handoffId ? "No baseline" : comparison.changed ? "Changed" : "No changes"}
        </span>
      </div>
      <p>{comparison.summary}</p>
      <VirtualList
        estimateSize={() => 44}
        getKey={(change) => `${change.kind}:${change.path}`}
        itemComponent={DesignChangeListItem}
        items={changes}
      />
    </section>
  );
};

type DesignChangeListItemModel = ReturnType<typeof designChangeListItems>[number];

const designChangeListItems = (
  comparison: NonNullable<ComponentWorkbenchReadModel["versionComparison"]>
) =>
  comparison.groups.flatMap((group) =>
    group.changes.map((change) => ({ ...change, kind: group.kind }))
  );

const DesignChangeListItem = ({
  item
}: VirtualListItemProps<DesignChangeListItemModel, undefined>) => (
  <>
    <strong>{item.path}</strong>{" "}
    <span>
      {formatChangeValue(item.before)} -&gt; {formatChangeValue(item.after)}
    </span>
  </>
);

const formatChangeValue = (value: string | number | boolean | undefined): string =>
  value === undefined ? "none" : String(value);
