import { Code2, Copy } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  codegenFrameworkOptions,
  defaultCodegenFramework,
  type CodegenFramework
} from "@core/codegen/ComponentMap";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { DeferredDetails } from "@core/ui/DeferredDetails";
import { figOpsQueryKeys } from "@core/ui/queryKeys";
import { VirtualList, type VirtualListItemProps } from "@core/ui/VirtualList";
import type {
  ArtifactBundleFile,
  ComponentContract,
  DesignReadinessScore,
  HandoffPreparationReadModel,
  PublishReview,
  ThemeModeCoverage,
  TokenInspectionReference,
  TokenRemapIntent,
  TokenSetSummary
} from "../PublicAPI/contracts";
import type { GeneratedSnippet } from "../PublicAPI/contracts";
import {
  GenerateSnippetQuery,
  GetHandoffPreparationQuery,
  SaveLocalPreviewHandoffPackageCommand,
  SetCodegenFrameworkCommand
} from "../PublicAPI/messages";
import {
  codegenActiveSettingsQueryOptions,
  handoffPreparationQueryOptions
} from "./codeGenerationQueryOptions";

interface CodeGenerationPanelProps {
  readonly bridge: PluginBridgeClient;
  readonly primaryAction?: "analyze" | "generate";
}

export const CodeGenerationPanel = ({
  bridge,
  primaryAction = "generate"
}: CodeGenerationPanelProps) => {
  const queryClient = useQueryClient();
  const [frameworkOverride, setFrameworkOverride] = useState<CodegenFramework | null>(null);
  const [snippet, setSnippet] = useState<{
    readonly framework: CodegenFramework;
    readonly value: GeneratedSnippet;
  } | null>(null);
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"error" | "status">("status");
  const settingsQuery = useQuery(codegenActiveSettingsQueryOptions(bridge));
  const framework =
    frameworkOverride ?? settingsQuery.data?.defaultFramework ?? defaultCodegenFramework;
  const handoffOptions = handoffPreparationQueryOptions(bridge, framework);
  const handoffPreparationQuery = useQuery(handoffOptions);
  const activeHandoffPreparation = handoffPreparationQuery.data ?? null;
  const activeSnippet =
    snippet?.framework === framework ? snippet.value : activeHandoffPreparation?.snippet ?? null;

  const saveLocalPreviewMutation = useMutation({
    meta: { activityLabel: "Saving local preview..." },
    mutationKey: ["codegen", "localPreview", framework],
    mutationFn: (readModel: HandoffPreparationReadModel) =>
      bridge.send(
        new SaveLocalPreviewHandoffPackageCommand(
          localPreviewPackageMarkdown(readModel),
          localPreviewPayloadSummary(readModel),
          "handoff-preview.md",
          readModel.publishReview.providerTarget?.provider
        )
      ),
    onSuccess: () => {
      setMessage("Local preview saved on this device.");
      setMessageTone("status");
    },
    onError: () => {
      setMessage("Local preview could not be saved. Copy the package instead.");
      setMessageTone("error");
    }
  });

  const storeHandoffPreparation = (
    readModel: HandoffPreparationReadModel,
    nextSnippet: GeneratedSnippet = readModel.snippet
  ) => {
    setSnippet({ framework, value: nextSnippet });
    queryClient.setQueryData(handoffOptions.queryKey, readModel);
    void queryClient.invalidateQueries({
      queryKey: handoffOptions.queryKey
    });
    saveLocalPreviewMutation.mutate(readModel);
  };

  const generateMutation = useMutation({
    meta: { activityLabel: "Generating snippet..." },
    mutationKey: ["codegen", "generate", framework],
    mutationFn: async () => {
      await bridge.send(new SetCodegenFrameworkCommand(framework));
      const generated = await bridge.send(new GenerateSnippetQuery(framework));
      const readModel = await bridge
        .send(new GetHandoffPreparationQuery(framework))
        .catch(() => null);
      return { generated, readModel };
    },
    onSuccess: ({ generated, readModel }) => {
      if (readModel) {
        storeHandoffPreparation(readModel, generated);
        setMessage("Snippet generated.");
      } else {
        setSnippet({ framework, value: generated });
        setMessage("Snippet generated. Local preview could not be prepared.");
      }
      setMessageTone("status");
      void queryClient.invalidateQueries({ queryKey: figOpsQueryKeys.settings.active });
    },
    onError: () => {
      setMessage("Snippet could not be generated. Check the selected frame and framework settings.");
      setMessageTone("error");
    }
  });
  const analyzeMutation = useMutation({
    meta: { activityLabel: "Analyzing selection..." },
    mutationKey: ["codegen", "analyze", framework],
    mutationFn: () => bridge.send(new GetHandoffPreparationQuery(framework)),
    onSuccess: (readModel) => {
      storeHandoffPreparation(readModel);
      setMessage("Selection analyzed.");
      setMessageTone("status");
    },
    onError: () => {
      setMessage("Selection could not be analyzed. Check the selected frame and component map.");
      setMessageTone("error");
    }
  });
  const isCodegenBusy =
    generateMutation.isPending || analyzeMutation.isPending || saveLocalPreviewMutation.isPending;

  const generate = () => {
    if (isCodegenBusy) return;
    generateMutation.mutate();
  };

  const analyze = () => {
    if (isCodegenBusy) return;
    analyzeMutation.mutate();
  };

  const copy = () => {
    if (!activeSnippet) return;
    void copyText(activeSnippet.code, "Snippet copied.");
  };

  return (
    <section className="panel">
      <div className="panel-header">
        <h2>Handoff package</h2>
        <div className="toolbar">
          <button
            className={primaryAction === "generate" ? "button-primary" : "button-secondary"}
            type="button"
            onClick={generate}
            disabled={isCodegenBusy}
          >
            <Code2 size={16} />
            Generate
          </button>
          <button
            className={primaryAction === "analyze" ? "button-primary" : "button-secondary"}
            type="button"
            onClick={analyze}
            disabled={isCodegenBusy}
          >
            <Code2 size={16} />
            Analyze selection
          </button>
          <button className="button-secondary" type="button" onClick={copy} disabled={!activeSnippet}>
            <Copy size={16} />
            Copy
          </button>
        </div>
      </div>

      <label>
        Framework
        <select
          disabled={isCodegenBusy}
          value={framework}
          onChange={(event) => {
            setFrameworkOverride(event.target.value as CodegenFramework);
            setSnippet(null);
            setMessage("");
            setMessageTone("status");
          }}
        >
          {codegenFrameworkOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>

      <pre className="code-preview">{activeSnippet?.code ?? "Select a Figma node and generate a snippet."}</pre>
      {activeHandoffPreparation ? (
        <HandoffPreparationView
          onCopyDocumentation={(text, copiedMessage) => copyText(text, copiedMessage)}
          onCopySnippet={copy}
          readModel={activeHandoffPreparation}
        />
      ) : null}
      <p
        aria-label="Code generation feedback"
        aria-live={messageTone === "error" ? "assertive" : "polite"}
        className={`notice ${messageTone === "error" ? "notice-error" : "notice-status"}`}
        role={messageTone === "error" ? "alert" : "status"}
      >
        {message}
      </p>
    </section>
  );

  async function copyText(text: string, copiedMessage: string) {
    if (!navigator.clipboard?.writeText) {
      setMessage("Clipboard unavailable.");
      setMessageTone("status");
      return;
    }

    try {
      await navigator.clipboard.writeText(text);
      setMessage(copiedMessage);
      setMessageTone("status");
    } catch {
      setMessage("Clipboard write failed.");
      setMessageTone("status");
    }
  }
};

const HandoffPreparationView = ({
  onCopyDocumentation,
  onCopySnippet,
  readModel
}: {
  readonly onCopyDocumentation: (text: string, copiedMessage: string) => void;
  readonly onCopySnippet: () => void;
  readonly readModel: HandoffPreparationReadModel;
}) => (
  <section aria-label="Handoff preparation" className="stack">
    <h3>Handoff preparation</h3>
    <HandoffSummary
      onCopySnippet={onCopySnippet}
      readModel={readModel}
    />
    <DeferredDetails
      className="progressive-details"
      data-testid="handoff-token-details"
      summary="Token details"
    >
      <TokenDetails readModel={readModel} />
    </DeferredDetails>
    <DeferredDetails
      className="progressive-details"
      data-testid="handoff-component-contracts"
      summary="Component contracts"
    >
      <ComponentContractsTable contracts={readModel.componentContracts} />
    </DeferredDetails>
    <DeferredDetails
      className="progressive-details"
      data-testid="handoff-documentation"
      summary="Documentation"
    >
      <DocumentationDetails
        onCopyDocumentation={onCopyDocumentation}
        readModel={readModel}
      />
    </DeferredDetails>
    <DeferredDetails
      className="progressive-details"
      data-testid="handoff-package-details"
      summary="Handoff Package"
    >
      <PublishReviewView review={readModel.publishReview} />
      <h4>Package files</h4>
      <ArtifactFileList files={readModel.artifactBundle.files} />
    </DeferredDetails>
    <DeferredDetails
      className="progressive-details"
      data-testid="handoff-advanced-details"
      summary="Advanced delivery details"
    >
      <h4>Generation profile</h4>
      <p>
        {readModel.generationProfile.framework} uses {readModel.generationProfile.importStyle}{" "}
        imports and {readModel.generationProfile.tokenNaming} token names.
      </p>
      <ul className="dense-list">
        {readModel.generationProfile.accessibility.map((rule) => (
          <li key={rule}>{rule}</li>
        ))}
      </ul>
      <h4>Publish review note</h4>
      <p>{readModel.publishReview.commitNote}</p>
      <h4>Delivery profile</h4>
      <p>Delivery token file: {readModel.deliveryProfile.tokenFile}</p>
      <p>
        Style Dictionary transforms {readModel.deliveryProfile.styleDictionary.transforms.join(", ")}{" "}
        for {readModel.deliveryProfile.styleDictionary.platforms.join(", ")}.
      </p>
    </DeferredDetails>
  </section>
);

const HandoffSummary = ({
  onCopySnippet,
  readModel
}: {
  readonly onCopySnippet: () => void;
  readonly readModel: HandoffPreparationReadModel;
}) => {
  const target = readModel.publishReview.providerTarget;
  const targetLabel = target ? `${target.provider} -> ${target.destination}` : "Target pending";

  return (
    <section aria-label="Handoff summary" className="stack">
      <div className="status-row">
        <h4>Handoff summary</h4>
        <span className="status-badge">{readModel.readiness.score}% ready</span>
      </div>
      <p>{readModel.publishReview.summary}</p>
      <div className="status-row">
        <span>{formatCount(readModel.readiness.gaps.length, "readiness gap")}</span>
        <span>
          {formatCount(readModel.tokenInspection.summary.totalReferences, "token reference")}
        </span>
        <span>
          {formatCount(
            readModel.tokenInspection.summary.implementationMismatches,
            "mismatch",
            "mismatches"
          )}
        </span>
        <span>{formatCount(readModel.artifactBundle.files.length, "package file")}</span>
      </div>
      <progress
        aria-label="Handoff readiness"
        aria-valuemax={100}
        aria-valuemin={0}
        aria-valuenow={readModel.readiness.score}
        aria-valuetext={`${readModel.readiness.score}% ready`}
        className="meter"
        max={100}
        value={readModel.readiness.score}
      />
      <div className="status-row">
        <strong>Component map</strong>
        <span>
          {readModel.readiness.coverage.mappedComponents}/
          {readModel.readiness.coverage.totalComponents} mapped
        </span>
        <span>
          {formatCount(readModel.readiness.coverage.breakpoints.length, "breakpoint")}
        </span>
      </div>
      <div className="status-row">
        <strong>Publish target</strong>
        <span>{targetLabel}</span>
      </div>
      <div aria-label="Handoff actions" className="toolbar">
        <button className="button-secondary" onClick={onCopySnippet} type="button">
          <Copy size={16} />
          Copy snippet
        </button>
      </div>
      <p className="muted">Local preview autosaves on this device. Team history needs backend deployment.</p>
    </section>
  );
};

const TokenDetails = ({
  readModel
}: {
  readonly readModel: HandoffPreparationReadModel;
}) => (
  <>
    <div className="status-row">
      <strong>Token Inspector</strong>
      <span>
        {formatCount(readModel.tokenInspection.summary.totalReferences, "reference")}
      </span>
      <span>
        {formatCount(
          readModel.tokenInspection.summary.implementationMismatches,
          "mismatch",
          "mismatches"
        )}
      </span>
    </div>
    <TokenReferenceList references={readModel.tokenInspection.references} />
    <div className="status-row">
      <strong>Readiness {readModel.readiness.score}</strong>
      <span>{formatCount(readModel.readiness.gaps.length, "gap")}</span>
      <span>
        {readModel.readiness.coverage.mappedComponents}/
        {readModel.readiness.coverage.totalComponents} mapped
      </span>
      <span>
        {formatCount(readModel.readiness.coverage.breakpoints.length, "breakpoint")}
      </span>
    </div>
    <ReadinessGapList readiness={readModel.readiness} />
    <h4>Token set summary</h4>
    <TokenSetSummaryView summary={readModel.tokenSetSummary} />
    <h4>Theme coverage</h4>
    <ThemeModeCoverageView coverage={readModel.themeModeCoverage} />
    {readModel.tokenRemapIntents?.length ? (
      <TokenRemapReview intents={readModel.tokenRemapIntents} />
    ) : null}
  </>
);

const DocumentationDetails = ({
  onCopyDocumentation,
  readModel
}: {
  readonly onCopyDocumentation: (text: string, copiedMessage: string) => void;
  readonly readModel: HandoffPreparationReadModel;
}) => {
  const hasDocumentation =
    Boolean(readModel.livingTokenDocumentation) ||
    Boolean(readModel.designSystemReleaseDocumentation);

  if (!hasDocumentation) {
    return <p className="muted">No handoff documentation available.</p>;
  }

  return (
    <>
      {readModel.livingTokenDocumentation ? (
        <DocumentationPreview
          buttonLabel="Copy living token docs"
          copiedMessage="Living token docs copied."
          label="Living token documentation"
          onCopyDocumentation={onCopyDocumentation}
          preview={readModel.livingTokenDocumentation}
        />
      ) : null}
      {readModel.designSystemReleaseDocumentation ? (
        <DocumentationPreview
          buttonLabel="Copy release docs"
          copiedMessage="Design system release docs copied."
          label="Design system release docs"
          onCopyDocumentation={onCopyDocumentation}
          preview={readModel.designSystemReleaseDocumentation}
        />
      ) : null}
    </>
  );
};

const localPreviewPackageMarkdown = (readModel: HandoffPreparationReadModel): string => {
  const target = readModel.publishReview.providerTarget;
  const targetLabel = target ? `${target.provider} -> ${target.destination}` : "Target pending";
  const files = readModel.artifactBundle.files.map((file) => `- ${file.path}`).join("\n");
  const gaps = readModel.readiness.gaps.map((gap) => `- ${gap.message}`).join("\n") || "- None";

  return [
    "# FigOps handoff preview",
    "",
    readModel.publishReview.summary,
    "",
    `Readiness: ${readModel.readiness.score}%`,
    `Publish target: ${targetLabel}`,
    `Component map: ${readModel.readiness.coverage.mappedComponents}/${readModel.readiness.coverage.totalComponents} mapped`,
    `Package files: ${readModel.artifactBundle.files.length}`,
    "",
    "## Readiness gaps",
    gaps,
    "",
    "## Snippet",
    "```",
    readModel.snippet.code,
    "```",
    "",
    "## Files",
    files
  ].join("\n");
};

const localPreviewPayloadSummary = (readModel: HandoffPreparationReadModel): string =>
  `Handoff package ${readModel.readiness.score}% ready with ${formatCount(
    readModel.artifactBundle.files.length,
    "package file"
  )}.`;

const formatCount = (count: number, label: string, plural = `${label}s`): string =>
  `${count} ${count === 1 ? label : plural}`;

const TokenReferenceList = ({
  references
}: {
  readonly references: readonly TokenInspectionReference[];
}) => (
  <VirtualList
    estimateSize={() => 36}
    getKey={(reference) =>
      `${reference.nodeId}:${reference.property}:${reference.tokenName}`
    }
    itemComponent={TokenReferenceListItem}
    items={references}
  />
);

const TokenReferenceListItem = ({
  item
}: VirtualListItemProps<TokenInspectionReference, undefined>) => (
  <span className="token-reference">
    <TokenSwatch tokenName={item.tokenName} value={item.fallbackValue} />
    <span>
      {item.nodeName} {item.property} {item.tokenName}
    </span>
  </span>
);

const ReadinessGapList = ({
  readiness
}: {
  readonly readiness: DesignReadinessScore;
}) => (
  <VirtualList
    ariaLabel="Readiness gaps"
    estimateSize={() => 32}
    getKey={(gap) => `${gap.kind}:${gap.nodeId ?? gap.message}`}
    itemComponent={ReadinessGapListItem}
    items={readiness.gaps}
  />
);

const ReadinessGapListItem = ({
  item
}: VirtualListItemProps<DesignReadinessScore["gaps"][number], undefined>) => (
  <>{item.message}</>
);

const TokenSetSummaryView = ({
  summary
}: {
  readonly summary: TokenSetSummary;
}) => (
  <>
    <p>{summary.handoffScope}</p>
    <VirtualList
      estimateSize={() => 32}
      getKey={(set) => set.name}
      itemComponent={TokenSetListItem}
      items={summary.sets}
    />
  </>
);

const TokenSetListItem = ({
  item
}: VirtualListItemProps<TokenSetSummary["sets"][number], undefined>) => (
  <>{item.name}: {item.tokenCount} tokens across {item.nodeCount} nodes</>
);

const ThemeModeCoverageView = ({
  coverage
}: {
  readonly coverage: ThemeModeCoverage;
}) => (
  <>
    <p>
      Required {coverage.requiredModes.join(", ")}; covered{" "}
      {coverage.coveredModes.join(", ") || "none"}.
    </p>
    {coverage.missing.length > 0 ? (
      <VirtualList
        estimateSize={() => 32}
        getKey={(missing) => missing.tokenName}
        itemComponent={ThemeMissingListItem}
        items={coverage.missing}
      />
    ) : null}
  </>
);

const ThemeMissingListItem = ({
  item
}: VirtualListItemProps<ThemeModeCoverage["missing"][number], undefined>) => (
  <>{item.tokenName} missing {item.modes.join(", ")}</>
);

const TokenRemapReview = ({
  intents
}: {
  readonly intents: readonly TokenRemapIntent[];
}) => (
  <section aria-label="Token remap review" className="stack">
    <div className="status-row">
      <h4>Token remap review</h4>
      <span className="status-badge">{intents.length} intents</span>
    </div>
    <p className="notice">Canvas rewrite disabled until designer review.</p>
    <VirtualList
      estimateSize={() => 72}
      getKey={(intent) => intent.id}
      itemComponent={TokenRemapIntentListItem}
      items={intents}
    />
  </section>
);

const TokenRemapIntentListItem = ({
  item
}: VirtualListItemProps<TokenRemapIntent, undefined>) => (
  <>
    <div className="status-row">
      <span>
        {item.fromToken} -&gt; {item.toToken}
      </span>
      <span className="status-badge">
        {item.approved ? "Approved" : "Needs review"}
      </span>
    </div>
    <p className="muted">{item.reason}</p>
  </>
);

const PublishReviewView = ({
  review
}: {
  readonly review: PublishReview;
}) => {
  const target = review.providerTarget;
  const targetLabel = target ? `${target.provider} -> ${target.destination}` : "Target pending";
  const reviewScope = [target?.branch, target?.pullRequestId ? `PR ${target.pullRequestId}` : null]
    .filter(Boolean)
    .join(" ");

  return (
    <section aria-label="Publish review" className="stack">
      <div className="status-row">
        <h4>Publish Review</h4>
        <span className="status-badge">{targetLabel}</span>
      </div>
      <p>{review.summary}</p>
      {reviewScope ? <p className="muted">{reviewScope}</p> : null}
      {review.outboxDraft ? (
        <p className="muted">Pending Sync draft {review.outboxDraft.operation}</p>
      ) : null}
    </section>
  );
};

const ComponentContractsTable = ({
  contracts
}: {
  readonly contracts: readonly ComponentContract[];
}) => {
  if (contracts.length === 0) {
    return (
      <>
        <h4>Component Contracts</h4>
        <p className="muted">No component contracts found.</p>
      </>
    );
  }

  return (
    <table>
      <caption>Component Contracts</caption>
      <thead>
        <tr>
          <th scope="col">Mapping</th>
          <th scope="col">Framework</th>
          <th scope="col">Props</th>
        </tr>
      </thead>
      <tbody>
        {contracts.map((contract) => (
          <tr
            key={`${contract.framework}:${contract.figmaComponentName}:${contract.targetComponentName}`}
          >
            <th scope="row">
              {contract.figmaComponentName} -&gt; {contract.targetComponentName}
            </th>
            <td>{contract.framework ?? "default"}</td>
            <td>{Object.keys(contract.props ?? {}).length}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};

const ArtifactFileList = ({
  files
}: {
  readonly files: readonly ArtifactBundleFile[];
}) => (
  <VirtualList
    estimateSize={() => 32}
    getKey={(file) => `${file.kind}:${file.path}`}
    itemComponent={ArtifactFileListItem}
    items={files}
  />
);

const ArtifactFileListItem = ({
  item
}: VirtualListItemProps<ArtifactBundleFile, undefined>) => <>{item.path}</>;

const DocumentationPreview = ({
  buttonLabel,
  copiedMessage,
  label,
  onCopyDocumentation,
  preview
}: {
  readonly buttonLabel: string;
  readonly copiedMessage: string;
  readonly label: string;
  readonly onCopyDocumentation: (text: string, copiedMessage: string) => void;
  readonly preview: NonNullable<HandoffPreparationReadModel["livingTokenDocumentation"]>;
}) => (
  <section aria-label={label} className="stack">
    <div className="status-row">
      <h4>{label}</h4>
      <button
        className="button-secondary"
        onClick={() => onCopyDocumentation(preview.markdown, copiedMessage)}
        type="button"
      >
        <Copy size={16} />
        {buttonLabel}
      </button>
    </div>
    <strong>{preview.title}</strong>
    <pre className="code-preview docs-preview">{preview.markdown}</pre>
  </section>
);

const TokenSwatch = ({
  tokenName,
  value
}: {
  readonly tokenName: string;
  readonly value?: string;
}) => {
  if (!value || !isDisplayableColor(value)) {
    return <span aria-hidden="true" className="token-swatch token-swatch-empty" />;
  }

  return (
    <span
      aria-label={`Token swatch ${tokenName} ${value}`}
      className="token-swatch"
      title={`Token swatch ${tokenName} ${value}`}
      style={{ backgroundColor: value }}
    />
  );
};

const isDisplayableColor = (value: string): boolean =>
  /^(#[\da-f]{3,8}|rgb\(|rgba\(|hsl\(|hsla\()/i.test(value.trim());
