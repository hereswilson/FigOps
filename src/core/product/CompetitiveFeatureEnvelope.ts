export type CompetitiveProduct =
  | "anima"
  | "applitools"
  | "builder-visual-copilot"
  | "figma-dev-mode"
  | "figops"
  | "framer"
  | "knapsack"
  | "locofy"
  | "percy"
  | "plasmic"
  | "quest"
  | "specify"
  | "storybook-chromatic"
  | "story-to-design"
  | "supernova"
  | "teleporthq"
  | "tokens-studio"
  | "uxpin-merge"
  | "webflow"
  | "zeplin"
  | "zeroheight";

type FeatureEnvelopeArea =
  | "code-generation"
  | "design-tokens"
  | "documentation"
  | "handoff-operations"
  | "implementation-intake"
  | "provider-platform"
  | "responsive-design"
  | "visual-qa";

type FeatureEnvelopeStage =
  | "backend-free-next"
  | "backend-roadmap"
  | "implemented"
  | "out-of-scope";

type FeatureEnvelopeCoverage = "full" | "missing" | "partial" | "strategic";

export const featureEnvelopeAvailabilityCategories = [
  "planned-plugin-local",
  "domain-implemented",
  "plugin-productized",
  "backend-or-companion",
  "out-of-scope"
] as const;

export type FeatureEnvelopeAvailability = (typeof featureEnvelopeAvailabilityCategories)[number];

export interface CompetitiveFeatureCapability {
  readonly id: string;
  readonly label: string;
  readonly area: FeatureEnvelopeArea;
  readonly sourceProducts: readonly CompetitiveProduct[];
  readonly figOpsStage: FeatureEnvelopeStage;
  readonly figOpsCoverage: FeatureEnvelopeCoverage;
  readonly requiresBackend: boolean;
  readonly requiresCompanionApp: boolean;
  readonly figOpsPosition: string;
  readonly figOpsEvidence: readonly string[];
  readonly nextBackendFreeStep?: string;
  readonly roadmapNote?: string;
  readonly sourceEvidence: readonly string[];
}

export interface CompetitiveFeatureCapabilityWithAvailability
  extends CompetitiveFeatureCapability {
  readonly figOpsAvailability: FeatureEnvelopeAvailability;
}

export const featureEnvelopeCapabilities = [
  {
    id: "design-token-extraction",
    label: "Design token and bound-variable extraction",
    area: "design-tokens",
    sourceProducts: ["tokens-studio"],
    figOpsStage: "implemented",
    figOpsCoverage: "partial",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps extracts Figma bound variables and paint values for design specs, AST warnings, implementation comparison, and token JSON generation.",
    figOpsEvidence: [
      "src/core/figma/DesignTokens.ts",
      "src/modules/code-generation/Domain/DesignAst.ts",
      "src/modules/task-management/Application/TaskHandlers.ts"
    ],
    nextBackendFreeStep:
      "Add a token inspector panel that makes extracted tokens searchable and reviewable before publishing.",
    sourceEvidence: ["https://docs.tokens.studio/"]
  },
  {
    id: "style-dictionary-token-output",
    label: "Style Dictionary token output",
    area: "design-tokens",
    sourceProducts: ["tokens-studio"],
    figOpsStage: "implemented",
    figOpsCoverage: "partial",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps can generate Style Dictionary-compatible token JSON from the current selection or DesignAst, but it does not yet manage a full transform/build pipeline.",
    figOpsEvidence: ["src/modules/code-generation/Infrastructure/ExpandedTargetCompilers.ts"],
    nextBackendFreeStep:
      "Add transform-profile metadata for web, native, and design-system package outputs without running builds inside the plugin.",
    sourceEvidence: ["https://docs.tokens.studio/transform-tokens/style-dictionary"]
  },
  {
    id: "token-set-management",
    label: "Token set organization",
    area: "design-tokens",
    sourceProducts: ["tokens-studio"],
    figOpsStage: "backend-free-next",
    figOpsCoverage: "missing",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps should not become a full token authoring clone, but it can group extracted tokens into named handoff sets and generated artifact bundles.",
    figOpsEvidence: ["src/modules/code-generation/Domain/DesignAst.ts"],
    nextBackendFreeStep:
      "Add local token-set summaries derived from selected frames, component names, token prefixes, and active handoff scope.",
    sourceEvidence: ["https://docs.tokens.studio/manage-tokens/token-sets"]
  },
  {
    id: "theme-matrix",
    label: "Theme and mode matrix",
    area: "design-tokens",
    sourceProducts: ["tokens-studio"],
    figOpsStage: "backend-free-next",
    figOpsCoverage: "missing",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps can envelope this as theme coverage and implementation-readiness reporting, not full theme editing.",
    figOpsEvidence: ["src/modules/code-generation/Domain/DesignAst.ts"],
    nextBackendFreeStep:
      "Represent theme/mode coverage in the DesignAst read model and flag missing light/dark/brand mode coverage during handoff.",
    sourceEvidence: ["https://docs.tokens.studio/manage-themes/themes-overview"]
  },
  {
    id: "token-inspector",
    label: "Deep token inspector",
    area: "design-tokens",
    sourceProducts: ["tokens-studio"],
    figOpsStage: "backend-free-next",
    figOpsCoverage: "partial",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps already captures token references and token mismatches; the missing part is a first-class UI for selected-node token inspection, deep child traversal, and copyable diagnostics.",
    figOpsEvidence: [
      "src/modules/code-generation/Domain/DesignAst.ts",
      "src/modules/implementation-intake/Domain/ImplementationAst.ts"
    ],
    nextBackendFreeStep:
      "Add an Inspect Tokens query/read model and a UI panel for direct selection, deep inspect, and token mismatch annotations.",
    sourceEvidence: ["https://docs.tokens.studio/debug/inspect-tokens"]
  },
  {
    id: "token-remapping",
    label: "Token remapping and rename support",
    area: "design-tokens",
    sourceProducts: ["tokens-studio"],
    figOpsStage: "backend-free-next",
    figOpsCoverage: "missing",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps can offer reviewed remap intents and handoff notes, while avoiding unreviewed destructive canvas rewrites.",
    figOpsEvidence: ["src/modules/implementation-intake/Domain/ImplementationAst.ts"],
    nextBackendFreeStep:
      "Model token remap proposals as designer-approved intents before any Figma variable/style update is attempted.",
    sourceEvidence: ["https://docs.tokens.studio/debug/remap-tokens"]
  },
  {
    id: "living-token-documentation",
    label: "Living token documentation",
    area: "documentation",
    sourceProducts: ["tokens-studio"],
    figOpsStage: "backend-free-next",
    figOpsCoverage: "partial",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps has documentation provider adapters and design-token extraction, but it still needs a product workflow that generates living token/spec documentation.",
    figOpsEvidence: [
      "src/modules/documentation-management/Infrastructure/DocumentationAdapters.ts",
      "src/modules/task-management/Application/TaskHandlers.ts"
    ],
    nextBackendFreeStep:
      "Create a handoff documentation generator that can publish token/spec pages through the documentation registry when the plugin is open.",
    sourceEvidence: ["https://docs.tokens.studio/figma/generate-documentation"]
  },
  {
    id: "token-sync-review",
    label: "Push, pull, diff, and raw JSON review before sync",
    area: "handoff-operations",
    sourceProducts: ["tokens-studio"],
    figOpsStage: "backend-free-next",
    figOpsCoverage: "partial",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps already has local outbox and generated payloads; it should envelope Tokens Studio's review modal pattern for comments, specs, status, docs, and token artifacts.",
    figOpsEvidence: [
      "src/modules/task-management/Application/OutboxHandlers.ts",
      "src/modules/code-generation/Infrastructure/ExpandedTargetCompilers.ts"
    ],
    nextBackendFreeStep:
      "Add a publish-review model with summary, diff, raw payload, commit-style note, provider target, and explicit queue/retry behavior.",
    sourceEvidence: ["https://docs.tokens.studio/token-storage-and-sync/sync-push-pull-changes"]
  },
  {
    id: "remote-token-storage",
    label: "Managed remote token storage",
    area: "provider-platform",
    sourceProducts: ["tokens-studio"],
    figOpsStage: "backend-roadmap",
    figOpsCoverage: "missing",
    requiresBackend: true,
    requiresCompanionApp: false,
    figOpsPosition:
      "Manual provider-backed token publishing can start without a backend, but shared tenant token custody, scheduled sync, and managed remote state belong on the backend roadmap.",
    figOpsEvidence: [
      "docs/deep-native-without-backend.md",
      "docs/deep-native-with-backend.md"
    ],
    roadmapNote:
      "Add backend-managed token storage, OAuth custody, scheduled sync, tenant audit, and provider webhook handling after the plugin-local review workflow exists.",
    sourceEvidence: ["https://docs.tokens.studio/token-storage/remote/"]
  },
  {
    id: "branch-and-pr-token-workflow",
    label: "Branch and pull-request token workflow",
    area: "handoff-operations",
    sourceProducts: ["tokens-studio"],
    figOpsStage: "backend-free-next",
    figOpsCoverage: "partial",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps already reads source-control branches and PRs; it should extend the handoff review workflow so generated token/spec artifacts can be associated with branches and PRs.",
    figOpsEvidence: [
      "src/modules/task-management/Application/TaskHandlers.ts",
      "src/modules/task-management/Domain/DevelopmentFeed.ts"
    ],
    nextBackendFreeStep:
      "Add branch/PR target selection to the publish-review flow and produce provider-specific create-PR/open-PR actions where direct APIs are safe.",
    sourceEvidence: [
      "https://docs.tokens.studio/token-storage/remote/",
      "https://docs.tokens.studio/token-storage-and-sync/sync-push-pull-changes"
    ]
  },
  {
    id: "style-dictionary-transform-pipeline",
    label: "Style Dictionary transform pipeline guidance",
    area: "design-tokens",
    sourceProducts: ["tokens-studio"],
    figOpsStage: "backend-free-next",
    figOpsCoverage: "partial",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps should generate transform-ready artifacts and instructions, but actual package builds should stay in CI, a companion tool, or the consuming repository.",
    figOpsEvidence: ["src/modules/code-generation/Infrastructure/ExpandedTargetCompilers.ts"],
    nextBackendFreeStep:
      "Emit a transform manifest beside `.tokens.json` output with suggested Style Dictionary and platform targets.",
    sourceEvidence: ["https://docs.tokens.studio/transform-tokens/style-dictionary"]
  },
  {
    id: "selection-code-snippets",
    label: "Selection-based code snippets",
    area: "code-generation",
    sourceProducts: ["anima"],
    figOpsStage: "implemented",
    figOpsCoverage: "full",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps already generates code from the current Figma selection through UI and Dev Mode codegen paths.",
    figOpsEvidence: [
      "src/modules/code-generation/UI/CodeGenerationPanel.tsx",
      "src/app/plugin.ts"
    ],
    sourceEvidence: ["https://docs.animaapp.com/docs/1"]
  },
  {
    id: "framework-and-style-targets",
    label: "Framework and styling targets",
    area: "code-generation",
    sourceProducts: ["anima", "locofy"],
    figOpsStage: "implemented",
    figOpsCoverage: "partial",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps supports many framework targets, including React, Vue, Angular, Razor, native targets, HTML/CSS, Tailwind HTML, Storybook, and token JSON. It lacks some Anima-style styling modes such as CSS Modules, Sass, Styled Components, and email-compatible HTML.",
    figOpsEvidence: [
      "src/modules/code-generation/Infrastructure/DefaultCompilerFactory.ts",
      "tests/code-generation/code-generation.test.ts"
    ],
    nextBackendFreeStep:
      "Add target option metadata and targeted compilers for CSS Modules, Sass/SCSS, Styled Components, and email-safe HTML where they fit FigOps' snippet model.",
    sourceEvidence: ["https://docs.animaapp.com/docs/1"]
  },
  {
    id: "ui-library-code-targets",
    label: "UI library code targets",
    area: "code-generation",
    sourceProducts: ["anima"],
    figOpsStage: "backend-free-next",
    figOpsCoverage: "partial",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps already has MudBlazor and Radzen; adding MUI, Ant Design, shadcn/Radix, and Chakra targets would fit the compiler factory without a backend.",
    figOpsEvidence: ["src/modules/code-generation/Infrastructure/DefaultCompilerFactory.ts"],
    nextBackendFreeStep:
      "Add UI-library compiler targets behind the existing compiler factory, starting with MUI, Ant Design, and shadcn/Radix because Anima highlights those families.",
    sourceEvidence: [
      "https://docs.animaapp.com/docs/1",
      "https://docs.animaapp.com/docs/shadcn-figma"
    ]
  },
  {
    id: "responsive-readiness",
    label: "Responsive readiness and auto-layout analysis",
    area: "responsive-design",
    sourceProducts: ["anima", "locofy"],
    figOpsStage: "implemented",
    figOpsCoverage: "partial",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps captures auto-layout, constraints, resizing, spacing, and layout warnings in DesignAst. It should turn those into a visible readiness score.",
    figOpsEvidence: [
      "src/modules/code-generation/Domain/DesignAst.ts",
      "tests/code-generation/design-ast.test.ts"
    ],
    nextBackendFreeStep:
      "Add a readiness read model that scores auto-layout coverage, ambiguous layout, resizing coverage, token coverage, and component mapping.",
    sourceEvidence: [
      "https://docs.animaapp.com/docs/2-responsiveness-auto-layout",
      "https://docs.animaapp.com/docs/1-responsive-pages"
    ]
  },
  {
    id: "breakpoint-frame-mapping",
    label: "Breakpoint frame mapping",
    area: "responsive-design",
    sourceProducts: ["anima"],
    figOpsStage: "backend-free-next",
    figOpsCoverage: "missing",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps should envelope Anima's breakpoint idea as handoff coverage across mobile, tablet, desktop, and wide frames, not necessarily as full responsive website generation.",
    figOpsEvidence: ["src/modules/code-generation/Domain/DesignAst.ts"],
    nextBackendFreeStep:
      "Add frame grouping for responsive variants and compare coverage across mapped breakpoints.",
    sourceEvidence: [
      "https://docs.animaapp.com/docs/1-responsive-pages",
      "https://docs.animaapp.com/docs/6-breakpoints"
    ]
  },
  {
    id: "multi-screen-import-envelope",
    label: "Multi-screen import and flow envelope",
    area: "responsive-design",
    sourceProducts: ["anima"],
    figOpsStage: "backend-free-next",
    figOpsCoverage: "missing",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "Inside a Figma plugin, FigOps can inspect selected/current-file screens and create a handoff package, but it should not fetch arbitrary account files without a backend/OAuth plan.",
    figOpsEvidence: ["src/core/figma/createSelectionSnapshot.ts"],
    nextBackendFreeStep:
      "Let users select multiple frames and classify them as screens, components, or breakpoint variants for one handoff package.",
    sourceEvidence: ["https://docs.animaapp.com/docs/import-from-figma"]
  },
  {
    id: "component-map-and-matching",
    label: "Component map and matching",
    area: "implementation-intake",
    sourceProducts: ["anima", "builder-visual-copilot"],
    figOpsStage: "backend-free-next",
    figOpsCoverage: "partial",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps has explicit component maps and implementation comparison. The missing product layer is assisted matching, confidence, overrides, and visible maintenance workflows.",
    figOpsEvidence: [
      "src/core/codegen/ComponentMap.ts",
      "src/modules/code-generation/Infrastructure/SettingsBackedComponentMapProvider.ts",
      "src/modules/implementation-intake/Domain/ImplementationAst.ts"
    ],
    nextBackendFreeStep:
      "Add a component-map workbench with suggested mappings from Figma names, generated snippets, Storybook fixtures, and implementation parser results.",
    sourceEvidence: ["https://docs.animaapp.com/docs/component-matching-copy"]
  },
  {
    id: "implementation-comparison",
    label: "Implementation comparison",
    area: "implementation-intake",
    sourceProducts: ["anima"],
    figOpsStage: "implemented",
    figOpsCoverage: "strategic",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "This is a FigOps differentiator that goes beyond simple code export: implementation comes back through parsers and is compared against the design model before designer-approved actions are recorded.",
    figOpsEvidence: [
      "src/modules/implementation-intake/Domain/ImplementationAst.ts",
      "src/modules/implementation-intake/UI/ImplementationIntakePanel.tsx"
    ],
    sourceEvidence: [
      "https://docs.animaapp.com/docs/component-matching-copy",
      "https://docs.animaapp.com/docs/code-injection-copy"
    ]
  },
  {
    id: "code-package-export",
    label: "Generated code package export",
    area: "code-generation",
    sourceProducts: ["anima", "locofy"],
    figOpsStage: "backend-free-next",
    figOpsCoverage: "partial",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps generates individual snippets with metadata. It does not yet bundle generated files, assets, README notes, component-map schema, tokens, and handoff metadata as one package.",
    figOpsEvidence: ["src/modules/code-generation/Domain/CodegenTypes.ts"],
    nextBackendFreeStep:
      "Create an artifact bundle model for generated snippets, token JSON, component-map schema, and handoff metadata that can be copied or published through source-control adapters.",
    sourceEvidence: [
      "https://docs.animaapp.com/docs/1",
      "https://docs.animaapp.com/docs/anima-api"
    ]
  },
  {
    id: "repo-code-injection",
    label: "Repository code injection",
    area: "code-generation",
    sourceProducts: ["anima", "builder-visual-copilot"],
    figOpsStage: "backend-roadmap",
    figOpsCoverage: "missing",
    requiresBackend: true,
    requiresCompanionApp: true,
    figOpsPosition:
      "A Figma plugin should not pretend it can safely edit a local repo. FigOps can later support source-provider PR creation, a backend service, or a VS Code companion for reviewed code injection.",
    figOpsEvidence: [
      "docs/deep-native-without-backend.md",
      "docs/deep-native-with-backend.md"
    ],
    roadmapNote:
      "Add this only after artifact bundles, branch/PR targeting, permission probes, and a backend or companion execution surface are designed.",
    sourceEvidence: ["https://docs.animaapp.com/docs/code-injection-copy"]
  },
  {
    id: "hosted-preview-and-playground",
    label: "Hosted preview and playground",
    area: "code-generation",
    sourceProducts: ["anima"],
    figOpsStage: "backend-roadmap",
    figOpsCoverage: "missing",
    requiresBackend: true,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps has Visual QA against staging URLs, but not a hosted generated-app playground. Hosting generated previews is a backend/SaaS responsibility.",
    figOpsEvidence: ["src/modules/visual-qa/UI/VisualQaPanel.tsx"],
    roadmapNote:
      "Add hosted previews only with tenant isolation, artifact storage, expiration, audit, and safe asset handling.",
    sourceEvidence: [
      "https://support.animaapp.com/en/articles/4468630-what-can-i-do-with-anima",
      "https://docs.animaapp.com/docs/anima-api"
    ]
  },
  {
    id: "ai-assisted-code-personalization",
    label: "AI-assisted code personalization",
    area: "code-generation",
    sourceProducts: ["anima", "builder-visual-copilot"],
    figOpsStage: "backend-roadmap",
    figOpsCoverage: "missing",
    requiresBackend: true,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps should keep AI-generated code reasoning out of the plugin bundle until prompt-injection, data custody, tool authorization, and audit controls are designed.",
    figOpsEvidence: ["docs/security-owasp-coverage.md"],
    roadmapNote:
      "Treat AI personalization as a backend/agent workstream with OWASP LLM threat modeling, tenant policy, and provider-scoped permissions.",
    sourceEvidence: [
      "https://docs.animaapp.com/docs/1",
      "https://docs.animaapp.com/docs/anima-api"
    ]
  },
  {
    id: "code-connect-component-contracts",
    label: "Code-connected component contracts",
    area: "implementation-intake",
    sourceProducts: ["figma-dev-mode"],
    figOpsStage: "backend-free-next",
    figOpsCoverage: "partial",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps can envelope Code Connect-style mappings as component contracts that explain which implementation component, props, variants, and snippets belong to a selected design component.",
    figOpsEvidence: [
      "src/core/codegen/ComponentMap.ts",
      "src/modules/code-generation/Domain/DesignAst.ts"
    ],
    nextBackendFreeStep:
      "Add a Code Connect-like contract read model and generator that stores reviewed component mappings with prop, variant, and code-snippet metadata.",
    sourceEvidence: ["https://developers.figma.com/docs/code-connect"]
  },
  {
    id: "code-connect-cli-publishing",
    label: "Code Connect CLI publishing",
    area: "provider-platform",
    sourceProducts: ["figma-dev-mode"],
    figOpsStage: "backend-roadmap",
    figOpsCoverage: "missing",
    requiresBackend: false,
    requiresCompanionApp: true,
    figOpsPosition:
      "FigOps can generate reviewed contracts plugin-local, but publishing or validating them through a repository CLI belongs in CI or a companion app.",
    figOpsEvidence: ["docs/deep-native-without-backend.md"],
    roadmapNote:
      "Add a companion or CI workflow that can run repository-local Code Connect validation and publish reviewed mappings back to Figma.",
    sourceEvidence: ["https://developers.figma.com/docs/code-connect/quickstart-guide"]
  },
  {
    id: "component-playground-variants",
    label: "Component playground variants and props",
    area: "implementation-intake",
    sourceProducts: ["figma-dev-mode", "uxpin-merge"],
    figOpsStage: "backend-free-next",
    figOpsCoverage: "missing",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps can show component variants, props, states, mappings, and generated snippet examples without claiming to render the production component tree in Figma.",
    figOpsEvidence: [
      "src/modules/code-generation/Domain/DesignAst.ts",
      "src/modules/implementation-intake/Domain/ImplementationAst.ts"
    ],
    nextBackendFreeStep:
      "Add a component detail panel that compares Figma variants and implementation props, with copyable examples for each mapped state.",
    sourceEvidence: [
      "https://developers.figma.com/docs/code-connect",
      "https://www.uxpin.com/docs/merge/what-is-uxpin-merge/"
    ]
  },
  {
    id: "handoff-lifecycle-status",
    label: "Handoff status",
    area: "handoff-operations",
    sourceProducts: ["figma-dev-mode", "zeroheight", "knapsack", "zeplin"],
    figOpsStage: "backend-free-next",
    figOpsCoverage: "partial",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps already pushes handoff status and records history; it should promote that into a first-class lifecycle such as draft, ready, changed, implemented, blocked, and needs review.",
    figOpsEvidence: [
      "src/modules/task-management/Domain/HandoffHistory.ts",
      "src/modules/task-management/Application/TaskHandlers.ts"
    ],
    nextBackendFreeStep:
      "Add explicit handoff lifecycle states to local history, provider comments, docs payloads, and on-canvas status summaries.",
    sourceEvidence: [
      "https://help.zeroheight.com/hc/en-us/articles/35887043779995-Tracking-component-status",
      "https://www.knapsack.cloud/feature-listing/component-and-pattern-management",
      "https://support.zeplin.io/en/articles/6579140-what-is-zeplin"
    ]
  },
  {
    id: "design-change-version-compare",
    label: "Design change version comparison",
    area: "handoff-operations",
    sourceProducts: ["figma-dev-mode", "zeplin"],
    figOpsStage: "backend-free-next",
    figOpsCoverage: "partial",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps has Figma version snapshots and implementation comparison; the missing product layer is comparing the selected design against the last reviewed handoff version.",
    figOpsEvidence: [
      "src/core/figma/createSelectionSnapshot.ts",
      "src/modules/task-management/Domain/HandoffHistory.ts"
    ],
    nextBackendFreeStep:
      "Add a compare-against-last-handoff action that summarizes design, token, layout, and component-map changes before publishing.",
    sourceEvidence: [
      "https://www.figma.com/dev-mode/",
      "https://zeplin.io/features/version-control"
    ]
  },
  {
    id: "team-code-instructions",
    label: "Team code generation instructions",
    area: "code-generation",
    sourceProducts: ["builder-visual-copilot"],
    figOpsStage: "backend-free-next",
    figOpsCoverage: "missing",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps should let teams encode preferred framework, component library, import style, accessibility constraints, and token naming rules into deterministic generation settings.",
    figOpsEvidence: [
      "src/modules/settings-management/Application/SettingsReadModel.ts",
      "src/modules/code-generation/Infrastructure/DefaultCompilerFactory.ts"
    ],
    nextBackendFreeStep:
      "Add settings-backed generation profiles that feed compiler metadata and artifact bundle notes without invoking an AI service.",
    sourceEvidence: ["https://www.builder.io/ai"]
  },
  {
    id: "layer-tagging-interaction-readiness",
    label: "Layer tagging and interaction readiness",
    area: "responsive-design",
    sourceProducts: ["locofy"],
    figOpsStage: "backend-free-next",
    figOpsCoverage: "missing",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps can use local tags to classify buttons, inputs, forms, screens, links, and flows so readiness scoring catches interaction gaps before implementation.",
    figOpsEvidence: ["src/modules/code-generation/Domain/DesignAst.ts"],
    nextBackendFreeStep:
      "Add reviewed interaction/readiness tags to the design model and surface missing roles, actions, states, and navigation targets.",
    sourceEvidence: ["https://www.locofy.ai/docs/classic/tagging/basics/"]
  },
  {
    id: "developer-workflow-extensions",
    label: "Developer workflow extensions",
    area: "provider-platform",
    sourceProducts: ["locofy"],
    figOpsStage: "backend-roadmap",
    figOpsCoverage: "missing",
    requiresBackend: false,
    requiresCompanionApp: true,
    figOpsPosition:
      "FigOps can prepare artifacts and provider links in the plugin, but editor extensions, local filesystem writes, and repository-local commands need a companion execution surface.",
    figOpsEvidence: ["docs/deep-native-without-backend.md"],
    roadmapNote:
      "Add a VS Code or CLI companion only after artifact bundles, permissions, and source-control targeting are explicit.",
    sourceEvidence: ["https://www.locofy.ai/docs/"]
  },
  {
    id: "storybook-live-implementation-preview",
    label: "Storybook live implementation preview",
    area: "implementation-intake",
    sourceProducts: ["storybook-chromatic", "uxpin-merge"],
    figOpsStage: "backend-free-next",
    figOpsCoverage: "partial",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps already inspects staging URLs through Visual QA; it can add Storybook story links and embeddable previews as implementation evidence when the provider permits framing.",
    figOpsEvidence: [
      "src/modules/visual-qa/UI/VisualQaPanel.tsx",
      "src/modules/implementation-intake/Infrastructure/StorybookCsfImplementationParser.ts"
    ],
    nextBackendFreeStep:
      "Let users attach Storybook story URLs to component-map entries and open them beside design specs, with CSP-aware fallback copy.",
    sourceEvidence: [
      "https://storybook.js.org/docs/sharing/design-integrations/",
      "https://www.uxpin.com/docs/merge/what-is-uxpin-merge/"
    ]
  },
  {
    id: "storybook-figma-variant-linking",
    label: "Storybook and Figma variant linking",
    area: "implementation-intake",
    sourceProducts: ["storybook-chromatic", "story-to-design"],
    figOpsStage: "backend-free-next",
    figOpsCoverage: "missing",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps can map Figma component variants to Storybook stories and args, then use those mappings during implementation comparison and handoff review.",
    figOpsEvidence: [
      "src/modules/implementation-intake/Infrastructure/StorybookCsfImplementationParser.ts",
      "src/core/codegen/ComponentMap.ts"
    ],
    nextBackendFreeStep:
      "Add Storybook story/args fields to component-map entries and validate that selected variants have matching implementation fixtures.",
    sourceEvidence: [
      "https://storybook.js.org/docs/sharing/design-integrations/",
      "https://www.chromatic.com/features/figma-plugin"
    ]
  },
  {
    id: "visual-qa-baseline-approval",
    label: "Visual QA baseline approval",
    area: "visual-qa",
    sourceProducts: ["storybook-chromatic", "applitools", "percy"],
    figOpsStage: "backend-free-next",
    figOpsCoverage: "partial",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps has visual diffing and mismatch logging; the useful borrow is local baseline review with accepted, rejected, ignored-region, viewport, and theme context.",
    figOpsEvidence: [
      "src/modules/visual-qa/Domain/VisualDiff.ts",
      "src/modules/visual-qa/UI/VisualQaPanel.tsx"
    ],
    nextBackendFreeStep:
      "Add explicit local visual-baseline approval records tied to handoff history, viewport, theme, ignored regions, and QA comments.",
    sourceEvidence: [
      "https://www.chromatic.com/storybook",
      "https://help.applitools.com/hc/en-us/articles/360007188571-Applitools-Basic-Glossary",
      "https://percy.io/visual-testing"
    ]
  },
  {
    id: "ci-visual-regression",
    label: "CI visual regression runs",
    area: "visual-qa",
    sourceProducts: ["storybook-chromatic", "applitools", "percy"],
    figOpsStage: "backend-roadmap",
    figOpsCoverage: "missing",
    requiresBackend: true,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps should consume CI visual-test results later, but browser matrices, branch baselines, hosted snapshots, and notifications are backend or CI responsibilities.",
    figOpsEvidence: ["docs/deep-native-with-backend.md"],
    roadmapNote:
      "Add provider/CI webhooks and baseline result ingestion only after backend event handling and tenant audit exist.",
    sourceEvidence: [
      "https://www.chromatic.com/docs/storybook",
      "https://applitools.com/platform/devops/",
      "https://percy.io/visual-testing"
    ]
  },
  {
    id: "token-delivery-pipeline-profiles",
    label: "Token delivery pipeline profiles",
    area: "design-tokens",
    sourceProducts: ["supernova", "specify"],
    figOpsStage: "backend-free-next",
    figOpsCoverage: "partial",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps should describe how generated tokens and assets are intended to flow into repositories, docs, and provider targets without running autonomous delivery pipelines in the plugin.",
    figOpsEvidence: ["src/modules/code-generation/Infrastructure/ExpandedTargetCompilers.ts"],
    nextBackendFreeStep:
      "Emit delivery-profile metadata with token JSON, Style Dictionary transform hints, source-control targets, docs targets, and review notes.",
    sourceEvidence: [
      "https://developers.supernova.io/latest/using-exporters/using-delivery-pipelines-BlKUaNI9",
      "https://docs.specifyapp.com/v1/getting-started/what-is-specify"
    ]
  },
  {
    id: "managed-token-delivery-pipelines",
    label: "Managed token delivery pipelines",
    area: "provider-platform",
    sourceProducts: ["supernova", "specify"],
    figOpsStage: "backend-roadmap",
    figOpsCoverage: "missing",
    requiresBackend: true,
    requiresCompanionApp: false,
    figOpsPosition:
      "Automated token delivery, scheduled sync, GitHub pull requests, OAuth custody, and shared design-data state require backend infrastructure.",
    figOpsEvidence: ["docs/deep-native-with-backend.md"],
    roadmapNote:
      "Model this as a backend design-data delivery service after plugin-local publish review and delivery-profile artifacts are proven.",
    sourceEvidence: [
      "https://developers.supernova.io/latest/using-exporters/using-delivery-pipelines-BlKUaNI9",
      "https://docs.specifyapp.com/v1/getting-started/what-is-specify"
    ]
  },
  {
    id: "design-system-doc-status-and-releases",
    label: "Design system doc status and releases",
    area: "documentation",
    sourceProducts: ["supernova", "zeroheight", "knapsack", "zeplin"],
    figOpsStage: "backend-free-next",
    figOpsCoverage: "partial",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps has documentation adapters and handoff history; it should publish design-system status, release notes, changed pages/components, and implementation-readiness metadata when the plugin is open.",
    figOpsEvidence: [
      "src/modules/documentation-management/Infrastructure/DocumentationAdapters.ts",
      "src/modules/task-management/Domain/HandoffHistory.ts"
    ],
    nextBackendFreeStep:
      "Extend documentation payloads with component status, release note summaries, changed design links, token coverage, and implementation links.",
    sourceEvidence: [
      "https://help.zeroheight.com/hc/en-us/articles/35886883399451",
      "https://www.knapsack.cloud/feature-listing/component-and-pattern-management",
      "https://support.zeplin.io/en/articles/6579140-what-is-zeplin"
    ]
  },
  {
    id: "production-component-source-of-truth",
    label: "Production component source of truth",
    area: "implementation-intake",
    sourceProducts: ["uxpin-merge", "story-to-design"],
    figOpsStage: "backend-roadmap",
    figOpsCoverage: "missing",
    requiresBackend: true,
    requiresCompanionApp: true,
    figOpsPosition:
      "Designing directly with production code components is powerful, but it requires repository builds, component catalogs, versioning, and executable previews outside the plugin runtime.",
    figOpsEvidence: ["docs/deep-native-with-backend.md"],
    roadmapNote:
      "Treat this as a backend/companion component-catalog workstream, not a Figma plugin-only feature.",
    sourceEvidence: [
      "https://www.uxpin.com/docs/merge/what-is-uxpin-merge/",
      "https://storybook.js.org/docs/sharing/design-integrations/"
    ]
  },
  {
    id: "code-to-figma-component-sync",
    label: "Code-to-Figma component sync",
    area: "implementation-intake",
    sourceProducts: ["story-to-design", "uxpin-merge"],
    figOpsStage: "backend-roadmap",
    figOpsCoverage: "missing",
    requiresBackend: true,
    requiresCompanionApp: true,
    figOpsPosition:
      "Pulling production component states back into the design file requires source parsing, running stories/components, canvas mutation policy, and shared version tracking.",
    figOpsEvidence: ["docs/deep-native-with-backend.md"],
    roadmapNote:
      "Add code-to-design sync only after component contracts, Storybook variant links, and designer-approved canvas mutation policies are mature.",
    sourceEvidence: [
      "https://storybook.js.org/docs/sharing/design-integrations/",
      "https://www.uxpin.com/docs/merge/what-is-uxpin-merge/"
    ]
  },
  {
    id: "full-site-builder-export",
    label: "Full site or app builder export",
    area: "code-generation",
    sourceProducts: ["teleporthq", "quest", "plasmic", "framer", "webflow"],
    figOpsStage: "out-of-scope",
    figOpsCoverage: "missing",
    requiresBackend: true,
    requiresCompanionApp: true,
    figOpsPosition:
      "FigOps should not become a hosted site builder or no-code app builder. Its durable value is reviewed handoff, provider context, implementation comparison, and bounded artifact generation.",
    figOpsEvidence: [
      "docs/deep-native-without-backend.md",
      "docs/competitive-feature-envelope.md"
    ],
    roadmapNote:
      "Keep full site/app building out of scope unless FigOps intentionally changes from handoff operating layer to site-builder product.",
    sourceEvidence: [
      "https://help.teleporthq.io/en/article/how-to-import-your-designs-from-figma-using-our-plugin-zwoku4/",
      "https://docs.quest.ai/",
      "https://docs.plasmic.app/learn/importing-from-figma/",
      "https://www.framer.com/",
      "https://webflow.com/"
    ]
  },
  {
    id: "hybrid-provider-handoff",
    label: "Hybrid provider handoff",
    area: "handoff-operations",
    sourceProducts: ["figops"],
    figOpsStage: "implemented",
    figOpsCoverage: "strategic",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps can combine a task tracker and a separate source-control provider so task data and PR/branch status appear together.",
    figOpsEvidence: [
      "src/modules/settings-management/Application/SettingsReadModel.ts",
      "src/modules/task-management/Application/TaskHandlers.ts"
    ],
    sourceEvidence: ["docs/plan-checklist.md"]
  },
  {
    id: "provider-health-and-outbox",
    label: "Provider health and local write recovery",
    area: "provider-platform",
    sourceProducts: ["figops"],
    figOpsStage: "implemented",
    figOpsCoverage: "strategic",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps has provider diagnostics, degraded capability models, stale reads, and a local outbox for failed writes while staying honest about plugin runtime limits.",
    figOpsEvidence: [
      "src/modules/settings-management/Application/ProviderHealthReadModel.ts",
      "src/modules/task-management/Application/OutboxHandlers.ts",
      "src/app/localSyncReadModel.ts"
    ],
    sourceEvidence: ["docs/deep-native-without-backend.md"]
  },
  {
    id: "visual-qa-feedback-loop",
    label: "Visual QA feedback loop",
    area: "visual-qa",
    sourceProducts: ["figops"],
    figOpsStage: "implemented",
    figOpsCoverage: "strategic",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps ties visual QA findings back into task handoff instead of treating code generation as the end of the workflow.",
    figOpsEvidence: [
      "src/modules/visual-qa/Domain/VisualDiff.ts",
      "src/modules/visual-qa/UI/VisualQaPanel.tsx"
    ],
    sourceEvidence: ["docs/plan-checklist.md"]
  },
  {
    id: "local-audit-and-handoff-history",
    label: "Local audit and document handoff history",
    area: "handoff-operations",
    sourceProducts: ["figops"],
    figOpsStage: "implemented",
    figOpsCoverage: "strategic",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps records bounded, redacted local audit and document-scoped handoff history without pretending it is centralized enterprise audit.",
    figOpsEvidence: [
      "src/modules/task-management/Domain/LocalAuditTimeline.ts",
      "src/modules/task-management/Domain/HandoffHistory.ts"
    ],
    sourceEvidence: ["docs/deep-native-without-backend.md"]
  },
  {
    id: "provider-catalog-and-drift-checks",
    label: "Provider catalog and drift checks",
    area: "provider-platform",
    sourceProducts: ["figops"],
    figOpsStage: "implemented",
    figOpsCoverage: "strategic",
    requiresBackend: false,
    requiresCompanionApp: false,
    figOpsPosition:
      "FigOps tracks provider capabilities, setup guidance, implemented depth, docs samples, and provider drift. This is a core differentiator from pure codegen/token tools.",
    figOpsEvidence: [
      "src/core/platform/TrackerProviderKind.ts",
      "src/core/platform/ProviderApiSamples.ts",
      "src/core/platform/ProviderDriftChecks.ts"
    ],
    sourceEvidence: ["docs/platform-readiness.md"]
  }
] as const satisfies readonly CompetitiveFeatureCapability[];

type CompetitiveFeatureCapabilityId = (typeof featureEnvelopeCapabilities)[number]["id"];

const featureEnvelopeAvailabilityById = {
  "design-token-extraction": "plugin-productized",
  "style-dictionary-token-output": "plugin-productized",
  "token-set-management": "plugin-productized",
  "theme-matrix": "plugin-productized",
  "token-inspector": "plugin-productized",
  "token-remapping": "plugin-productized",
  "living-token-documentation": "plugin-productized",
  "token-sync-review": "plugin-productized",
  "remote-token-storage": "backend-or-companion",
  "branch-and-pr-token-workflow": "plugin-productized",
  "style-dictionary-transform-pipeline": "plugin-productized",
  "selection-code-snippets": "plugin-productized",
  "framework-and-style-targets": "plugin-productized",
  "ui-library-code-targets": "plugin-productized",
  "responsive-readiness": "plugin-productized",
  "breakpoint-frame-mapping": "plugin-productized",
  "multi-screen-import-envelope": "plugin-productized",
  "component-map-and-matching": "plugin-productized",
  "implementation-comparison": "plugin-productized",
  "code-package-export": "plugin-productized",
  "repo-code-injection": "backend-or-companion",
  "hosted-preview-and-playground": "backend-or-companion",
  "ai-assisted-code-personalization": "backend-or-companion",
  "code-connect-component-contracts": "plugin-productized",
  "code-connect-cli-publishing": "backend-or-companion",
  "component-playground-variants": "plugin-productized",
  "handoff-lifecycle-status": "plugin-productized",
  "design-change-version-compare": "plugin-productized",
  "team-code-instructions": "plugin-productized",
  "layer-tagging-interaction-readiness": "plugin-productized",
  "developer-workflow-extensions": "backend-or-companion",
  "storybook-live-implementation-preview": "plugin-productized",
  "storybook-figma-variant-linking": "plugin-productized",
  "visual-qa-baseline-approval": "plugin-productized",
  "ci-visual-regression": "backend-or-companion",
  "token-delivery-pipeline-profiles": "plugin-productized",
  "managed-token-delivery-pipelines": "backend-or-companion",
  "design-system-doc-status-and-releases": "plugin-productized",
  "production-component-source-of-truth": "backend-or-companion",
  "code-to-figma-component-sync": "backend-or-companion",
  "full-site-builder-export": "out-of-scope",
  "hybrid-provider-handoff": "plugin-productized",
  "provider-health-and-outbox": "plugin-productized",
  "visual-qa-feedback-loop": "plugin-productized",
  "local-audit-and-handoff-history": "plugin-productized",
  "provider-catalog-and-drift-checks": "plugin-productized"
} as const satisfies Record<CompetitiveFeatureCapabilityId, FeatureEnvelopeAvailability>;

const featureEnvelopeCapabilitiesWithAvailability =
  (): readonly CompetitiveFeatureCapabilityWithAvailability[] =>
    featureEnvelopeCapabilities.map(withAvailability);

export const featureEnvelopeAvailabilityGroups =
  (): Record<FeatureEnvelopeAvailability, readonly CompetitiveFeatureCapabilityWithAvailability[]> => {
    const groups: Record<
      FeatureEnvelopeAvailability,
      CompetitiveFeatureCapabilityWithAvailability[]
    > = {
      "planned-plugin-local": [],
      "domain-implemented": [],
      "plugin-productized": [],
      "backend-or-companion": [],
      "out-of-scope": []
    };

    for (const capability of featureEnvelopeCapabilitiesWithAvailability()) {
      groups[capability.figOpsAvailability].push(capability);
    }

    return groups;
  };

export const pluginProductizedCapabilities =
  (): readonly CompetitiveFeatureCapabilityWithAvailability[] =>
    capabilitiesByAvailability("plugin-productized");

export const domainImplementedCapabilities =
  (): readonly CompetitiveFeatureCapabilityWithAvailability[] =>
    capabilitiesByAvailability("domain-implemented");

export const competitorFeatureCoverage = (
  product: Exclude<CompetitiveProduct, "figops">
): readonly CompetitiveFeatureCapability[] =>
  featureEnvelopeCapabilities.filter((capability) => hasSourceProduct(capability, product));

export const backendFreeEnvelopeCandidates = (): readonly CompetitiveFeatureCapability[] =>
  featureEnvelopeCapabilities.filter(
    (capability) =>
      capability.figOpsStage === "backend-free-next" &&
      !capability.requiresBackend &&
      !capability.requiresCompanionApp
  );

export const backendRoadmapCapabilities = (): readonly CompetitiveFeatureCapability[] =>
  featureEnvelopeCapabilities.filter((capability) => capability.figOpsStage === "backend-roadmap");

export const figOpsNativeDifferentiators = (): readonly CompetitiveFeatureCapability[] =>
  featureEnvelopeCapabilities.filter(
    (capability) =>
      hasSourceProduct(capability, "figops") && capability.figOpsStage === "implemented"
  );

const hasSourceProduct = (
  capability: CompetitiveFeatureCapability,
  product: CompetitiveProduct
): boolean => capability.sourceProducts.includes(product);

const withAvailability = (
  capability: (typeof featureEnvelopeCapabilities)[number]
): CompetitiveFeatureCapabilityWithAvailability => ({
  ...capability,
  figOpsAvailability: featureEnvelopeAvailabilityById[capability.id]
});

const capabilitiesByAvailability = (
  availability: FeatureEnvelopeAvailability
): readonly CompetitiveFeatureCapabilityWithAvailability[] =>
  featureEnvelopeCapabilitiesWithAvailability().filter(
    (capability) => capability.figOpsAvailability === availability
  );
