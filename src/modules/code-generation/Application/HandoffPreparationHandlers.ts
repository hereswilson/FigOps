import type { Mediator } from "@core/messaging/Mediator";
import { defaultCodegenFramework } from "@core/codegen/ComponentMap";
import { GetActiveSettingsQuery } from "@modules/settings-management/PublicAPI";
import type { GetHandoffPreparationQuery } from "../PublicAPI/messages";
import type {
  CodegenSelectionProvider,
  CompilerFactory,
  ComponentMapProvider,
  DesignAstBuilder
} from "../Domain/CodegenTypes";
import {
  buildArtifactBundle,
  buildComponentContracts,
  buildGenerationProfile,
  buildPublishReview,
  buildThemeModeCoverage,
  buildTokenDeliveryProfile,
  buildTokenRemapIntent,
  buildTokenSetSummary,
  inspectDesignTokens,
  scoreDesignReadiness,
  type HandoffDocumentationPreview,
  type HandoffPreparationReadModel
} from "../Domain/CompetitiveHandoffFeatures";

export class GetHandoffPreparationHandler {
  constructor(
    private readonly mediator: Mediator,
    private readonly selectionProvider: CodegenSelectionProvider,
    private readonly componentMapProvider: ComponentMapProvider,
    private readonly compilerFactory: CompilerFactory,
    private readonly designAstBuilder: DesignAstBuilder
  ) {}

  async handle(query: GetHandoffPreparationQuery): Promise<HandoffPreparationReadModel> {
    const settingsPromise = query.framework
      ? Promise.resolve(undefined)
      : this.mediator.send(new GetActiveSettingsQuery());
    const snapshotPromise = query.snapshot
      ? Promise.resolve(query.snapshot)
      : this.selectionProvider.getCurrentSelection();
    const [settings, snapshot, componentMap] = await Promise.all([
      settingsPromise,
      snapshotPromise,
      this.componentMapProvider.getComponentMap()
    ]);
    const framework = query.framework ?? settings?.defaultFramework ?? defaultCodegenFramework;
    const designAst = this.designAstBuilder.build(snapshot, componentMap);
    const compiler = this.compilerFactory.getCompiler(framework);
    const snippet = compiler.compile({ framework, snapshot, componentMap, designAst });
    const tokenInspection = inspectDesignTokens(designAst);
    const readiness = scoreDesignReadiness(designAst);
    const componentContracts = buildComponentContracts({
      designAst,
      componentMap,
      sourceEvidence: []
    });
    const generationProfile = buildGenerationProfile({
      id: `${framework}-profile`,
      framework,
      accessibility: ["Generated snippets preserve labels and states captured from Figma."],
      tokenNaming: "dot"
    });
    const artifactBundle = buildArtifactBundle({
      id: "selection-handoff",
      snippets: [snippet],
      designAst,
      componentMap,
      handoff: { itemId: "current-selection", status: "draft" },
      sourceControlTarget: {
        provider: "source-control",
        repository: "configured-repository",
        branch: "review-in-plugin"
      }
    });
    const publishReview = buildPublishReview({
      artifactName: "selection-handoff",
      artifactKind: "snippet",
      providerTarget: {
        provider: "source-control",
        destination: "configured-repository",
        branch: "review-in-plugin"
      },
      after: snippet.code,
      rawPayload: { code: snippet.code, framework: snippet.framework },
      note: `figops(snippet): review ${snippet.framework} handoff`
    });
    const tokenRemapIntents = tokenInspection.references.slice(0, 4).map((reference) =>
      buildTokenRemapIntent({
        id: `remap-${reference.nodeId}-${reference.property}`,
        nodeId: reference.nodeId,
        property: reference.property,
        fromToken: reference.tokenName,
        toToken: suggestedSemanticToken(reference.tokenName),
        reason: "Review semantic token naming before publishing implementation handoff.",
        approved: false
      })
    );
    const livingTokenDocumentation = buildLivingTokenDocumentationPreview({
      title: "Current selection token handoff",
      tokenInspection,
      qaFindings: ["Visual QA findings can be appended from the QA panel."],
      taskLinks: ["current-selection"],
      providerDiagnostics: ["Provider diagnostics are available from Settings."]
    });
    const designSystemReleaseDocumentation = buildDesignSystemReleaseDocumentationPreview({
      title: "Current selection design system release",
      componentContracts,
      readinessScore: readiness.score
    });

    return {
      tokenInspection,
      readiness,
      componentContracts,
      generationProfile,
      snippet,
      publishReview,
      artifactBundle,
      deliveryProfile: buildTokenDeliveryProfile({
        id: "tokens-to-docs-and-repo",
        tokenFile: "tokens/selection.tokens.json",
        styleDictionary: {
          transforms: ["attribute/cti", "name/cti/kebab"],
          platforms: ["css", "ts"]
        },
        docsTarget: { provider: "documentation", pageId: "configured-page" },
        sourceControlTarget: {
          provider: "source-control",
          repository: "configured-repository",
          branch: "review-in-plugin"
        }
      }),
      tokenSetSummary: buildTokenSetSummary(designAst, { handoffScope: "Current selection" }),
      themeModeCoverage: buildThemeModeCoverage({
        requiredModes: ["light", "dark"],
        tokenModes: Object.fromEntries(
          tokenInspection.references.map((reference) => [reference.tokenName, ["light"]])
        )
      }),
      tokenRemapIntents,
      livingTokenDocumentation,
      designSystemReleaseDocumentation
    };
  }
}

const suggestedSemanticToken = (tokenName: string): string =>
  tokenName.startsWith("semantic.") ? tokenName : `semantic.${tokenName}`;

const buildLivingTokenDocumentationPreview = ({
  providerDiagnostics,
  qaFindings,
  taskLinks,
  title,
  tokenInspection
}: {
  readonly providerDiagnostics: readonly string[];
  readonly qaFindings: readonly string[];
  readonly taskLinks: readonly string[];
  readonly title: string;
  readonly tokenInspection: HandoffPreparationReadModel["tokenInspection"];
}): HandoffDocumentationPreview => ({
  title,
  markdown: [
    `# ${title}`,
    markdownListSection("Linked Work", taskLinks),
    markdownListSection(
      "Tokens",
      tokenInspection.references.map(
        (reference) =>
          `${reference.nodeName} \`${reference.property}\` -> \`${reference.tokenName}\`${reference.fallbackValue ? ` (${reference.fallbackValue})` : ""}`
      )
    ),
    markdownListSection("Provider Diagnostics", providerDiagnostics),
    markdownListSection("Visual QA", qaFindings)
  ].join("\n\n")
});

const buildDesignSystemReleaseDocumentationPreview = ({
  componentContracts,
  readinessScore,
  title
}: {
  readonly componentContracts: HandoffPreparationReadModel["componentContracts"];
  readonly readinessScore: number;
  readonly title: string;
}): HandoffDocumentationPreview => ({
  title,
  markdown: [
    `# ${title}`,
    `Handoff readiness is ${readinessScore}%.`,
    "## Component Status",
    [
      "| Component | Status | Token Coverage | Implementation Links |",
      "| --- | --- | ---: | --- |",
      ...componentContracts.map(
        (contract) =>
          `| ${contract.figmaComponentName} | Ready for review | ${readinessScore}% | ${contract.targetComponentName} |`
      )
    ].join("\n")
  ].join("\n\n")
});

const markdownListSection = (title: string, items: readonly string[]): string =>
  `## ${title}\n\n${items.map((item) => `- ${item}`).join("\n") || "- None"}`;
