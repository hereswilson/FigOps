export interface ReleaseEvidenceCommand {
  readonly script: string;
  readonly command: string;
}

export interface ReleaseEvidenceCommandResult {
  readonly script: string;
  readonly command?: string;
  readonly status?: string | number;
  readonly timestamp?: string;
  readonly startedAt?: string;
  readonly completedAt?: string;
  readonly exitCode?: number;
  readonly notes?: string;
}

export interface ReleaseArtifactProvenance {
  readonly path: string;
  readonly status: "present" | "missing";
  readonly sha256?: string;
  readonly sizeBytes?: number;
  readonly timestamp?: string;
}

export interface ReleaseManualEvidence {
  readonly id: string;
  readonly label?: string;
  readonly status: string;
  readonly timestamp?: string;
  readonly evidence?: string;
  readonly notes?: string;
}

export interface ReleaseManualEvidenceTemplateItem {
  readonly id: string;
  readonly label: string;
  readonly status: "pending";
  readonly timestamp: "YYYY-MM-DDTHH:mm:ss.sssZ";
  readonly evidence: "docs/or/reports/path.md";
  readonly notes: string;
  readonly requiredFields: readonly string[];
}

export type ReleaseClaim =
  | "local-development-demo"
  | "internal-design-system-pilot"
  | "public-figma-community-release"
  | "enterprise-provider-pilot"
  | "backend-enabled-enterprise-release";

export interface ReleaseClaimEvaluation {
  readonly allowedWording: string;
  readonly blockers: readonly string[];
  readonly claim: ReleaseClaim;
  readonly ready: boolean;
  readonly status: "claim-ready" | "claim-blocked";
}

export declare const buildReleaseEvidence: (options?: {
  readonly generatedAt?: string;
  readonly mode?: string;
  readonly commandResults?: readonly ReleaseEvidenceCommandResult[];
  readonly manualEvidence?: readonly ReleaseManualEvidence[];
  readonly artifactRoot?: string;
}) => {
  readonly generatedAt: string;
  readonly mode: string;
  readonly commands: readonly ReleaseEvidenceCommandResult[];
  readonly artifactProvenance: readonly ReleaseArtifactProvenance[];
  readonly manualItems: readonly string[];
  readonly manualEvidence: readonly ReleaseManualEvidence[];
  readonly deferredItems: readonly string[];
};

export declare const buildManualEvidenceTemplate: () => {
  readonly manualEvidence: readonly ReleaseManualEvidenceTemplateItem[];
};

export declare const evaluateReleaseEvidenceClaim: (
  evidence: {
    readonly commands?: readonly ReleaseEvidenceCommandResult[];
    readonly artifactProvenance?: readonly ReleaseArtifactProvenance[];
    readonly manualEvidence?: readonly ReleaseManualEvidence[];
  },
  options: { readonly claim: ReleaseClaim; readonly evidenceRoot?: string }
) => ReleaseClaimEvaluation;

export declare const collectCommandResults: (options?: {
  readonly commands?: readonly ReleaseEvidenceCommand[];
  readonly commandRunner?: (command: ReleaseEvidenceCommand) => {
    readonly exitCode?: number;
    readonly notes?: string;
    readonly status?: string | number;
    readonly timestamp?: string;
    readonly startedAt?: string;
    readonly completedAt?: string;
  };
  readonly now?: () => Date;
}) => readonly {
  readonly command: string;
  readonly completedAt: string;
  readonly exitCode: number;
  readonly notes: string;
  readonly script: string;
  readonly startedAt: string;
  readonly status: string;
  readonly timestamp: string;
}[];

export declare const selectReleaseCommands: (
  commands: readonly ReleaseEvidenceCommand[],
  scripts?: string
) => readonly ReleaseEvidenceCommand[];

export declare const renderReleaseEvidenceMarkdown: (evidence: {
  readonly generatedAt: string;
  readonly mode: string;
  readonly commands: readonly ReleaseEvidenceCommandResult[];
  readonly artifactProvenance: readonly ReleaseArtifactProvenance[];
  readonly manualItems: readonly string[];
  readonly manualEvidence: readonly ReleaseManualEvidence[];
  readonly deferredItems: readonly string[];
}) => string;

export declare const readRecordedCommandResults: (
  resultsPath: string
) => readonly ReleaseEvidenceCommandResult[];

export declare const readRecordedManualEvidence: (
  resultsPath: string
) => readonly ReleaseManualEvidence[];

export declare const collectArtifactProvenance: (options?: {
  readonly artifactRoot?: string;
}) => readonly ReleaseArtifactProvenance[];
