#!/usr/bin/env node
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const releaseCommands = [
  {
    script: "typecheck",
    command: "pnpm typecheck",
    notes: "Required before release."
  },
  {
    script: "lint",
    command: "pnpm lint",
    notes: "Required before release."
  },
  {
    script: "test:governance",
    command: "pnpm test:governance",
    notes: "Required before release."
  },
  {
    script: "test:backend",
    command: "pnpm test:backend",
    notes: "Required before backend-enabled release claims."
  },
  {
    script: "test",
    command: "pnpm test",
    notes: "Required before release."
  },
  {
    script: "test:runtime",
    command: "pnpm test:runtime",
    notes: "Required before release."
  },
  {
    script: "test:e2e",
    command: "pnpm test:e2e",
    notes: "Required browser workflow smoke before release."
  },
  {
    script: "dependency:check",
    command: "pnpm dependency:check",
    notes: "Required dependency pinning and update-review audit before release."
  },
  {
    script: "security:osv",
    command: "pnpm security:osv",
    notes: "Required dependency advisory scan before public release.",
    blockedExitCodes: [2]
  },
  {
    script: "build",
    command: "pnpm build",
    notes: "Required before packaged Figma import."
  },
  {
    script: "figma:preflight",
    command: "pnpm figma:preflight",
    notes: "Required before manual import."
  },
  {
    script: "test:provider-live:public",
    command: "pnpm test:provider-live:public",
    notes: "Read-only public provider canary; credentialed sandbox checks remain deferred until configured."
  },
  {
    script: "test:provider-live:sandbox",
    command: "node scripts/run-provider-live-tests.mjs sandbox --json",
    notes: "Credentialed sandbox provider canary; blocked until sandbox config is supplied.",
    blockedExitCodes: [2]
  }
];

const releaseArtifactPaths = ["dist/manifest.json", "dist/plugin.js", "dist/ui.html"];

const releaseArtifactSizeBudgets = {
  "dist/manifest.json": 16_384,
  "dist/plugin.js": 850_000,
  "dist/ui.html": 650_000
};

const releasePackageInputPaths = [
  "manifest.json",
  "package.json",
  "pnpm-lock.yaml",
  "tsconfig.json",
  "vite.plugin.config.ts",
  "vite.ui.config.ts",
  "src",
  "packages"
];

const releaseArtifactInputPaths = {
  "dist/manifest.json": ["manifest.json"],
  "dist/plugin.js": releasePackageInputPaths,
  "dist/ui.html": releasePackageInputPaths
};

export const buildReleaseEvidence = ({
  generatedAt = new Date().toISOString(),
  mode = "planned",
  commandResults = [],
  manualEvidence = [],
  artifactRoot = process.cwd(),
  sourceRoot = artifactRoot,
  evidenceRoot
} = {}) => ({
  generatedAt,
  mode,
  commands: mergeCommandResults(commandResults),
  artifactProvenance: collectArtifactProvenance({ artifactRoot, sourceRoot }),
  manualItems: [
    "Manual Figma Desktop import checklist",
    "Provider sandbox/customer-owned demo review when live-provider claims are made"
  ],
  manualEvidence: mergeManualEvidence(manualEvidence, { evidenceRoot }),
  deferredItems: [
    "Credentialed live provider checks",
    "Backend HA/SLA evidence",
    "Socket quota-consuming scan"
  ]
});

export const evaluateReleaseEvidenceClaim = (
  evidence,
  { claim, evidenceRoot = process.cwd(), sourceRoot } = {}
) => {
  const profile = releaseClaimProfiles[claim];
  if (!profile) {
    throw new Error(`Unknown release claim: ${claim}`);
  }

  const commands = Array.isArray(evidence?.commands) ? evidence.commands : [];
  const artifactProvenance = Array.isArray(evidence?.artifactProvenance)
    ? evidence.artifactProvenance
    : [];
  const manualEvidence = Array.isArray(evidence?.manualEvidence) ? evidence.manualEvidence : [];
  const newestInput = sourceRoot
    ? newestReleasePackageInput(sourceRoot, claim === "backend-enabled-enterprise-release"
        ? [...releasePackageInputPaths, "apps/api"]
        : releasePackageInputPaths)
    : undefined;
  const newestArtifact = newestReleaseArtifact(artifactProvenance);

  const blockers = [
    ...duplicateRowBlockers(commands, "script", "Duplicate release command result"),
    ...duplicateRowBlockers(artifactProvenance, "path", "Duplicate artifact provenance path"),
    ...duplicateRowBlockers(manualEvidence, "id", "Duplicate manual evidence id"),
    ...unknownRowBlockers(
      commands,
      "script",
      new Set(releaseCommands.map((command) => command.script)),
      "Unknown release command result"
    ),
    ...unknownRowBlockers(
      artifactProvenance,
      "path",
      new Set(releaseArtifactPaths),
      "Unknown artifact provenance path"
    ),
    ...unknownRowBlockers(manualEvidence, "id", manualEvidenceIds(), "Unknown manual evidence id"),
    ...unsupportedStatusBlockers(commands, "script", supportedStatusStrings, "Unsupported release command status", {
      allowNumericStatus: true
    }),
    ...unsupportedStatusBlockers(
      artifactProvenance,
      "path",
      supportedArtifactStatusStrings,
      "Unsupported artifact provenance status"
    ),
    ...unsupportedStatusBlockers(manualEvidence, "id", supportedStatusStrings, "Unsupported manual evidence status"),
    ...passedCommandEvidenceBlockers(commands, { newestInput }),
    ...passedManualEvidenceBlockers(manualEvidence, { newestInput }),
    ...requiredCommandBlockers(commands, profile.requiredCommands),
    ...requiredArtifactBlockers(artifactProvenance),
    ...artifactDependentCommandEvidenceBlockers(commands, {
      newestArtifact,
      requiredCommands: profile.requiredCommands
    }),
    ...requiredManualEvidenceBlockers(manualEvidence, profile.requiredManualEvidence, {
      evidenceRoot
    }),
    ...manualArtifactEvidenceBlockers(manualEvidence, profile.requiredManualEvidence, {
      newestArtifact
    })
  ];

  return {
    claim,
    ready: blockers.length === 0,
    status: blockers.length === 0 ? "claim-ready" : "claim-blocked",
    blockers,
    allowedWording: profile.allowedWording
  };
};

export const collectCommandResults = ({
  commands = releaseCommands,
  commandRunner = defaultCommandRunner,
  now = () => new Date()
} = {}) =>
  commands.map((command) => {
    const startedAt = now().toISOString();

    try {
      const result = commandRunner(command);
      const completedAt = now().toISOString();
      const structuredStatus = parseStructuredCommandStatus(result.stdout);
      const status = structuredStatus?.status ?? result.status ?? result.exitCode ?? 0;

      return {
        script: command.script,
        command: command.command,
        status: normalizeStatus(status, command),
        timestamp: result.timestamp ?? completedAt,
        startedAt: result.startedAt ?? startedAt,
        completedAt: result.completedAt ?? completedAt,
        exitCode: result.exitCode ?? 0,
        notes:
          redactReleaseEvidenceText(
            result.notes ??
              structuredStatus?.notes ??
              (normalizeStatus(status, command) === "pass"
                ? "Command completed successfully."
                : `Command reported ${normalizeStatus(status, command)}.`)
          )
      };
    } catch (error) {
      const completedAt = now().toISOString();
      const exitCode =
        typeof error === "object" && error !== null && typeof error.status === "number"
          ? error.status
          : 1;

      return {
        script: command.script,
        command: command.command,
        status: command.blockedExitCodes?.includes(exitCode) ? "blocked" : "fail",
        timestamp: completedAt,
        startedAt,
        completedAt,
        exitCode,
        notes: redactReleaseEvidenceText(error instanceof Error ? error.message : "Command failed.")
      };
    }
  });

export const selectReleaseCommands = (commands, scripts) => {
  if (typeof scripts !== "string" || scripts.trim().length === 0) {
    return commands;
  }

  const commandsByScript = new Map(commands.map((command) => [command.script, command]));
  const selectedScripts = scripts
    .split(",")
    .map((script) => script.trim())
    .filter(Boolean);

  return selectedScripts.map((script) => {
    const command = commandsByScript.get(script);
    if (!command) {
      throw new Error(`Unknown release evidence command selector: ${script}`);
    }

    return command;
  });
};

export const renderReleaseEvidenceMarkdown = (evidence) =>
  [
    "# Generated Release Evidence",
    "",
    `Generated at: ${releaseEvidenceText(evidence.generatedAt)}`,
    `Mode: ${releaseEvidenceText(evidence.mode)}`,
    "",
    "## Commands",
    "",
    "| script | command | status | timestamp | notes |",
    "| --- | --- | --- | --- | --- |",
    ...evidence.commands.map(
      (command) =>
        `| ${releaseEvidenceCell(command.script)} | \`${releaseEvidenceCell(command.command)}\` | ${releaseEvidenceCell(command.status)} | ${releaseEvidenceCell(command.timestamp)} | ${releaseEvidenceCell(command.notes)} |`
    ),
    "",
    "## Artifact Provenance",
    "",
    "| artifact | status | sha256 | size bytes | timestamp | freshness | newest input | newest input timestamp |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ...evidence.artifactProvenance.map(
      (artifact) =>
        `| ${releaseEvidenceCell(artifact.path)} | ${releaseEvidenceCell(artifact.status)} | ${releaseEvidenceCell(artifact.sha256 ?? "pending")} | ${releaseEvidenceCell(artifact.sizeBytes ?? "pending")} | ${releaseEvidenceCell(artifact.timestamp ?? "pending")} | ${releaseEvidenceCell(artifact.freshnessStatus ?? "unknown")} | ${releaseEvidenceCell(artifact.newestInputPath ?? "pending")} | ${releaseEvidenceCell(artifact.newestInputTimestamp ?? "pending")} |`
    ),
    "",
    "## Manual Items",
    "",
    ...evidence.manualItems.map((item) => `- ${releaseEvidenceText(item)}`),
    "",
    "## Manual Evidence Status",
    "",
    "| id | status | timestamp | evidence | notes |",
    "| --- | --- | --- | --- | --- |",
    ...evidence.manualEvidence.map(
      (item) =>
        `| ${releaseEvidenceCell(item.id)} | ${releaseEvidenceCell(item.status)} | ${releaseEvidenceCell(item.timestamp ?? "pending")} | ${releaseEvidenceCell(item.evidence ?? "pending")} | ${releaseEvidenceCell(item.notes ?? "pending")} |`
    ),
    "",
    "## Deferred Items",
    "",
    ...evidence.deferredItems.map((item) => `- ${releaseEvidenceText(item)}`),
    ""
  ].join("\n");

export const readRecordedCommandResults = (resultsPath) => {
  const parsed = JSON.parse(readFileSync(resultsPath, "utf8"));

  if (Array.isArray(parsed)) {
    return parsed;
  }

  if (Array.isArray(parsed.commands)) {
    return parsed.commands;
  }

  throw new Error("Release evidence result file must be an array or an object with a commands array.");
};

export const collectArtifactProvenance = ({
  artifactRoot = process.cwd(),
  sourceRoot = artifactRoot
} = {}) => {
  return releaseArtifactPaths.map((relativePath) => {
    const newestInput = newestReleasePackageInput(
      sourceRoot,
      releaseArtifactInputPaths[relativePath] ?? releasePackageInputPaths
    );
    const absolutePath = join(artifactRoot, ...relativePath.split("/"));

    if (!existsSync(absolutePath)) {
      return {
        path: relativePath,
        status: "missing",
        sha256: undefined,
        sizeBytes: undefined,
        timestamp: undefined,
        freshnessStatus: "unknown",
        newestInputPath: newestInput?.path,
        newestInputTimestamp: newestInput?.timestamp
      };
    }

    const bytes = readFileSync(absolutePath);
    const stats = statSync(absolutePath);

    return {
      path: relativePath,
      status: "present",
      sha256: createHash("sha256").update(bytes).digest("hex"),
      sizeBytes: stats.size,
      timestamp: stats.mtime.toISOString(),
      ...artifactFreshness(stats.mtime, newestInput)
    };
  });
};

const newestReleasePackageInput = (sourceRoot, inputPaths = releasePackageInputPaths) => {
  const candidates = inputPaths.flatMap((relativePath) =>
    packageInputFiles(join(sourceRoot, ...relativePath.split("/")), sourceRoot)
  );

  return candidates.reduce((newest, candidate) => {
    if (!newest || candidate.mtime.getTime() > newest.mtime.getTime()) {
      return candidate;
    }

    return newest;
  }, undefined);
};

const packageInputFiles = (absolutePath, sourceRoot) => {
  if (!existsSync(absolutePath)) {
    return [];
  }

  const stats = statSync(absolutePath);
  if (stats.isFile()) {
    return [
      {
        mtime: stats.mtime,
        path: normalizeReleasePath(relative(sourceRoot, absolutePath)),
        timestamp: stats.mtime.toISOString()
      }
    ];
  }

  if (!stats.isDirectory()) {
    return [];
  }

  return readdirSync(absolutePath, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === "node_modules" || entry.name === ".git" || entry.name === "dist") {
      return [];
    }

    return packageInputFiles(join(absolutePath, entry.name), sourceRoot);
  });
};

const artifactFreshness = (artifactMtime, newestInput) => {
  if (!newestInput) {
    return {
      freshnessStatus: "unknown",
      newestInputPath: undefined,
      newestInputTimestamp: undefined
    };
  }

  return {
    freshnessStatus: artifactMtime.getTime() >= newestInput.mtime.getTime() ? "fresh" : "stale",
    newestInputPath: newestInput.path,
    newestInputTimestamp: newestInput.timestamp
  };
};

const normalizeReleasePath = (path) => path.split("\\").join("/");

const mergeCommandResults = (commandResults) => {
  assertUniqueRows(commandResults, "script", "Duplicate release command result");
  assertKnownRows(
    commandResults,
    "script",
    new Set(releaseCommands.map((command) => command.script)),
    "Unknown release command result"
  );
  assertSupportedStatuses(commandResults, "script", "Unsupported release command status", {
    allowNumericStatus: true
  });
  assertPassedCommandEvidenceIntegrity(commandResults);
  const resultsByScript = new Map(commandResults.map((result) => [result.script, result]));

  return releaseCommands.map((command) => {
    const result = resultsByScript.get(command.script);

    if (!result) {
      return {
        script: command.script,
        command: command.command,
        status: "planned",
        timestamp: "pending",
        notes: redactReleaseEvidenceText(command.notes)
      };
    }

    return {
      script: command.script,
      command: redactReleaseEvidenceText(result.command ?? command.command),
      ...(result.profile !== undefined ? { profile: redactReleaseEvidenceText(result.profile) } : {}),
      status: normalizeStatus(result.status ?? result.exitCode, command),
      timestamp: result.timestamp ?? result.completedAt ?? "pending",
      notes: redactReleaseEvidenceText(result.notes ?? command.notes),
      ...(result.startedAt ? { startedAt: result.startedAt } : {}),
      ...(result.completedAt ? { completedAt: result.completedAt } : {}),
      ...(typeof result.exitCode === "number" ? { exitCode: result.exitCode } : {})
    };
  });
};

const assertPassedCommandEvidenceIntegrity = (commandResults) => {
  const blockers = commandResults.flatMap((result) =>
    normalizeStatus(result.status ?? result.exitCode, commandByScript(result.script)) === "pass"
      ? requiredCommandTimestampBlockers(result.script, result.timestamp ?? result.completedAt)
      : []
  );

  if (blockers.length > 0) {
    throw new Error(`Invalid command evidence: ${blockers.join("; ")}`);
  }
};

const commandByScript = (script) =>
  releaseCommands.find((command) => command.script === script) ?? {};

const manualEvidenceDefaults = [
  {
    id: "desktop-import",
    label: "Figma Desktop import",
    notes: "Required for local Desktop demo claims."
  },
  {
    id: "selected-node-codegen",
    label: "Selected-node codegen",
    notes: "Required for local Desktop demo claims."
  },
  {
    id: "clientstorage-reopen",
    label: "Saved settings reopen",
    notes: "Required for local Desktop demo claims."
  },
  {
    id: "web-published-import",
    label: "Figma Web/published import",
    notes: "Required for public release claims."
  },
  {
    id: "dev-mode-codegen",
    label: "Real Dev Mode codegen",
    notes: "Required for public release claims."
  },
  {
    id: "plugin-data-relaunch",
    label: "Plugin data and relaunch",
    notes: "Required for public release claims."
  },
  {
    id: "workflow-chrome-desktop-zero-state",
    label: "Workflow chrome zero-state in Figma Desktop",
    notes:
      "Required for local Desktop demo claims; the broader Desktop/Web workflow chrome row can also satisfy this requirement."
  },
  {
    id: "workflow-chrome-zero-state",
    label: "Workflow chrome zero-state in Figma",
    notes: "Required for internal pilot and public release claims."
  },
  {
    id: "provider-sandbox-review",
    label: "Credentialed provider sandbox review",
    notes: "Required for enterprise provider claims."
  },
  {
    id: "known-limitations-review",
    label: "Known limitations review",
    notes: "Required before pilot, public release, provider, or backend claims."
  },
  {
    id: "provider-scope-review",
    label: "Provider scope and exclusions review",
    notes: "Required before pilot, public release, or provider claims."
  },
  {
    id: "designer-walkthrough-review",
    label: "Designer workflow walkthrough review",
    notes: "Required before internal pilot or public release claims."
  },
  {
    id: "setup-diagnostics-review",
    label: "Setup diagnostics review",
    notes: "Required before internal pilot claims."
  },
  {
    id: "support-safe-troubleshooting-review",
    label: "Support-safe troubleshooting review",
    notes: "Required before internal pilot claims."
  },
  {
    id: "manifest-domain-review",
    label: "Manifest domain review",
    notes: "Required before enterprise/self-managed provider claims."
  },
  {
    id: "deployed-backend-smoke",
    label: "Deployed backend smoke",
    notes: "Required for backend-enabled release claims."
  },
  {
    id: "backend-tenant-security-review",
    label: "Backend tenant security review",
    notes: "Required for backend-enabled release claims."
  },
  {
    id: "backend-ha-sla-review",
    label: "Backend HA/SLA review",
    notes: "Required for backend-enabled release claims."
  }
];

export const buildManualEvidenceTemplate = () => ({
  manualEvidence: manualEvidenceDefaults.map((item) => ({
    id: item.id,
    label: item.label,
    status: "pending",
    timestamp: "YYYY-MM-DDTHH:mm:ss.sssZ",
    evidence: "docs/or/reports/path.md",
    notes: manualEvidenceTemplateNotes(item),
    requiredFields: manualEvidenceTemplateRequiredFields(item)
  }))
});

const baseManualEvidenceRequiredFields = [
  "tester",
  "date",
  "environment",
  "artifact reference",
  "scope",
  "deferrals"
];

const requiredManualNoteTerms = {
  "provider-sandbox-review": [
    "provider",
    "host type",
    "capability checked",
    "read/write scope",
    "permission result",
    "manifest domain status",
    "unsupported operations"
  ],
  "known-limitations-review": [
    "release notes",
    "pilot instructions",
    "support guidance",
    "claim wording",
    "current limitations",
    "runtime evidence",
    "provider scope",
    "backend boundary status",
    "security notes",
    "deferred testing docs"
  ],
  "provider-scope-review": [
    "cataloged providers",
    "release-supported providers",
    "excluded providers",
    "live evidence mode",
    "allowed wording"
  ],
  "designer-walkthrough-review": [
    "activation milestone",
    "observed activation path status",
    "value signal understood",
    "expected action",
    "actual action",
    "task completion",
    "critical confusion",
    "where am I",
    "how did I get here",
    "what do I click next",
    "what does this do"
  ],
  "setup-diagnostics-review": [
    "wrong token scope",
    "missing manifest domain",
    "bad base URL",
    "invalid project/repository fields",
    "blocked API access",
    "permission mismatch",
    "safe next-action copy"
  ],
  "support-safe-troubleshooting-review": [
    "troubleshooting output",
    "copied diagnostics",
    "UI notices",
    "logs",
    "support instructions",
    "redacted",
    "actionable"
  ],
  "manifest-domain-review": [
    "Figma manifest strategy",
    "enterprise",
    "self-managed",
    "provider host",
    "customer-specific manifests",
    "internal wildcard"
  ],
  "deployed-backend-smoke": [
    "deployed Worker/API endpoint",
    "configured bindings",
    "CORS",
    "health route",
    "version/build identity",
    "basic failure envelope"
  ],
  "backend-tenant-security-review": [
    "tenant isolation",
    "auth/session handling",
    "secret custody",
    "OAuth/webhook boundaries",
    "rate limiting",
    "audit records",
    "redaction",
    "data retention"
  ],
  "backend-ha-sla-review": [
    "deployment topology",
    "incident response",
    "monitoring/alerting",
    "backup/restore",
    "load evidence",
    "operational ownership"
  ]
};

const manualEvidenceTemplateRequiredFields = (item) =>
  requiredManualNoteTerms[item.id]
    ? [...baseManualEvidenceRequiredFields, ...requiredManualNoteTerms[item.id]]
    : baseManualEvidenceRequiredFields;

const manualEvidenceTemplateNotes = (item) => {
  const safety =
    "No secrets, tokens, credentialed URLs, raw provider payloads, stack traces, or customer data.";

  if (item.id !== "designer-walkthrough-review") {
    return `${item.notes} ${safety}`;
  }

  return `${item.notes} Record activation milestone coverage for Connect provider, Link real work item, Read acceptance criteria, Generate first handoff package, Review pending sync, and Verify build or record QA decision. Include observed activation path status, value signal understood, expected action, actual action, task completion, critical confusion, where am I, how did I get here, what do I click next, what does this do, and release evidence status. ${safety}`;
};

const mergeManualEvidence = (manualEvidence, { evidenceRoot } = {}) => {
  assertUniqueRows(manualEvidence, "id", "Duplicate manual evidence id");
  assertKnownRows(
    manualEvidence,
    "id",
    manualEvidenceIds(),
    "Unknown manual evidence id"
  );
  assertSupportedStatuses(manualEvidence, "id", "Unsupported manual evidence status");
  assertPassedManualEvidenceIntegrity(manualEvidence, { evidenceRoot });
  const evidenceById = new Map(manualEvidence.map((item) => [item.id, item]));

  return manualEvidenceDefaults.map((defaultItem) => {
    const item = evidenceById.get(defaultItem.id);

    if (!item) {
      return {
        ...defaultItem,
        status: "planned",
        timestamp: "pending",
        evidence: "pending"
      };
    }

    return {
      ...defaultItem,
      ...item,
      status: normalizeStatus(item.status),
      timestamp: item.timestamp ?? "pending",
      evidence: redactReleaseEvidenceText(item.evidence ?? "pending"),
      notes: redactReleaseEvidenceText(item.notes ?? defaultItem.notes)
    };
  });
};

const assertPassedManualEvidenceIntegrity = (manualEvidence, { evidenceRoot } = {}) => {
  const blockers = manualEvidence.flatMap((item) => {
    if (normalizeStatus(item.status) !== "pass") {
      return [];
    }

    return [
      ...requiredManualFieldBlockers(item.id, item.evidence, "evidence artifact"),
      ...requiredManualFieldBlockers(item.id, item.timestamp, "timestamp"),
      ...requiredManualFieldBlockers(item.id, item.notes, "review notes"),
      ...requiredManualNoteTermBlockers(item.id, item.notes),
      ...invalidManualTimestampBlockers(item.id, item.timestamp),
      ...(evidenceRoot
        ? missingLocalManualEvidenceArtifactBlockers(item.id, item.evidence, evidenceRoot)
        : []),
      ...untrustedManualEvidenceUrlBlockers(item.id, item.evidence)
    ];
  });

  if (blockers.length > 0) {
    throw new Error(`Invalid manual evidence: ${blockers.join("; ")}`);
  }
};

const assertKnownRows = (rows, key, allowedValues, messagePrefix) => {
  rows.forEach((row) => {
    const value = row?.[key];
    if (typeof value !== "string" || value.trim().length === 0) {
      return;
    }

    if (!allowedValues.has(value)) {
      throw new Error(`${messagePrefix} ${value}.`);
    }
  });
};

const assertSupportedStatuses = (
  rows,
  key,
  messagePrefix,
  { allowNumericStatus = false } = {}
) => {
  rows.forEach((row) => {
    if (row?.status === undefined || row?.status === null) {
      return;
    }

    if (typeof row.status === "number") {
      if (allowNumericStatus) {
        return;
      }

      throw new Error(`${messagePrefix} ${row.status} for ${row?.[key] ?? "unknown"}.`);
    }

    if (!supportedStatusStrings.has(row.status)) {
      throw new Error(`${messagePrefix} ${row.status} for ${row?.[key] ?? "unknown"}.`);
    }
  });
};

const assertUniqueRows = (rows, key, messagePrefix) => {
  const seen = new Set();

  rows.forEach((row) => {
    const value = row?.[key];
    if (typeof value !== "string" || value.trim().length === 0) {
      return;
    }

    if (seen.has(value)) {
      throw new Error(`${messagePrefix} ${value}.`);
    }

    seen.add(value);
  });
};

const duplicateRowBlockers = (rows = [], key, messagePrefix) => {
  const seen = new Set();

  return rows.flatMap((row) => {
    const value = row?.[key];
    if (typeof value !== "string" || value.trim().length === 0) {
      return [];
    }

    if (seen.has(value)) {
      return [`${messagePrefix} ${value}.`];
    }

    seen.add(value);
    return [];
  });
};

const unknownRowBlockers = (rows = [], key, allowedValues, messagePrefix) =>
  rows.flatMap((row) => {
    const value = row?.[key];
    if (typeof value !== "string" || value.trim().length === 0) {
      return [];
    }

    return allowedValues.has(value) ? [] : [`${messagePrefix} ${value}.`];
  });

const unsupportedStatusBlockers = (
  rows = [],
  key,
  supportedStatuses,
  messagePrefix,
  { allowNumericStatus = false } = {}
) =>
  rows.flatMap((row) => {
    if (row?.status === undefined || row?.status === null) {
      return [];
    }

    if (typeof row.status === "number") {
      return allowNumericStatus
        ? []
        : [`${messagePrefix} ${row.status} for ${row?.[key] ?? "unknown"}.`];
    }

    return supportedStatuses.has(row.status)
      ? []
      : [`${messagePrefix} ${row.status} for ${row?.[key] ?? "unknown"}.`];
  });

const passedCommandEvidenceBlockers = (commands = [], { newestInput } = {}) =>
  commands.flatMap((command) =>
    normalizeStatus(command.status ?? command.exitCode, commandByScript(command.script)) === "pass"
      ? [
          ...commandScopeBlockers(command),
          ...requiredCommandTimestampBlockers(command.script, command.timestamp ?? command.completedAt),
          ...commandFreshnessBlockers(command.script, command.timestamp ?? command.completedAt, newestInput)
        ]
      : []
  );

const commandScopeBlockers = (command) => {
  const wrongCommand = command.command !== undefined && command.command !== commandByScript(command.script).command;
  const wrongProfile = command.script === "figma:preflight" &&
    command.profile !== undefined && command.profile !== "release";

  return wrongCommand || wrongProfile
    ? [`Command ${command.script} did not use the release command/profile.`]
    : [];
};

const packageArtifactDependentCommands = new Set(["build", "figma:preflight"]);

const artifactDependentCommandEvidenceBlockers = (
  commands = [],
  { newestArtifact, requiredCommands = [] } = {}
) => {
  if (!newestArtifact) {
    return [];
  }

  const commandsByScript = new Map(commands.map((command) => [command.script, command]));

  return requiredCommands
    .filter((script) => packageArtifactDependentCommands.has(script))
    .flatMap((script) => {
      const command = commandsByScript.get(script);
      const timestamp = command?.completedAt ?? command?.timestamp;
      const status = normalizeStatus(command?.status ?? command?.exitCode, commandByScript(script));

      if (status !== "pass" || !isValidIsoUtcTimestamp(timestamp)) {
        return [];
      }

      return new Date(timestamp).getTime() >= newestArtifact.mtime.getTime()
        ? []
        : [
            `Command ${script} is stale; newest release artifact ${newestArtifact.path} is newer than command evidence.`
          ];
    });
};

const commandFreshnessBlockers = (script, timestamp, newestInput) => {
  if (!newestInput || !isValidIsoUtcTimestamp(timestamp)) {
    return [];
  }

  return new Date(timestamp).getTime() >= newestInput.mtime.getTime()
    ? []
    : [
        `Command ${script} is stale; newest package input ${newestInput.path} is newer than command evidence.`
      ];
};

const passedManualEvidenceBlockers = (manualEvidence = [], { newestInput } = {}) =>
  manualEvidence.flatMap((item) => {
    if (normalizeStatus(item.status) !== "pass") {
      return [];
    }

    return [
      ...requiredManualFieldBlockers(item.id, item.evidence, "evidence artifact"),
      ...requiredManualFieldBlockers(item.id, item.timestamp, "timestamp"),
      ...requiredManualFieldBlockers(item.id, item.notes, "review notes"),
      ...requiredManualNoteTermBlockers(item.id, item.notes),
      ...invalidManualTimestampBlockers(item.id, item.timestamp),
      ...manualEvidenceFreshnessBlockers(item.id, item.timestamp, newestInput),
      ...untrustedManualEvidenceUrlBlockers(item.id, item.evidence)
    ];
  });

const manualArtifactEvidenceBlockers = (
  manualEvidence = [],
  requiredManualEvidence = [],
  { newestArtifact } = {}
) => {
  if (!newestArtifact) {
    return [];
  }

  const manualEvidenceById = new Map(manualEvidence.map((item) => [item.id, item]));

  return requiredManualEvidence.flatMap((id) => {
    const item = resolveManualEvidenceItem(manualEvidenceById, id);

    if (normalizeStatus(item?.status) !== "pass" || !isValidIsoUtcTimestamp(item?.timestamp)) {
      return [];
    }

    return new Date(item.timestamp).getTime() >= newestArtifact.mtime.getTime()
      ? []
      : [
          `Manual evidence ${id} is stale; newest release artifact ${newestArtifact.path} is newer than manual evidence.`
        ];
  });
};

const manualEvidenceFreshnessBlockers = (id, timestamp, newestInput) => {
  if (!newestInput || !isValidIsoUtcTimestamp(timestamp)) {
    return [];
  }

  return new Date(timestamp).getTime() >= newestInput.mtime.getTime()
    ? []
    : [
        `Manual evidence ${id} is stale; newest package input ${newestInput.path} is newer than manual evidence.`
      ];
};

const manualEvidenceIds = () => new Set(manualEvidenceDefaults.map((item) => item.id));

const manualEvidenceAlternatives = {
  "workflow-chrome-desktop-zero-state": [
    "workflow-chrome-desktop-zero-state",
    "workflow-chrome-zero-state"
  ]
};

const supportedStatusStrings = new Set([
  "pass",
  "passed",
  "success",
  "planned",
  "pending",
  "blocked",
  "deferred",
  "skipped",
  "fail",
  "failed",
  "failure"
]);

const supportedArtifactStatusStrings = new Set(["present", "missing"]);

const releaseClaimProfiles = {
  "local-development-demo": {
    requiredCommands: ["build", "figma:preflight", "test:runtime"],
    requiredManualEvidence: [
      "desktop-import",
      "selected-node-codegen",
      "clientstorage-reopen",
      "workflow-chrome-desktop-zero-state"
    ],
    allowedWording:
      "Local Figma Desktop development demo has scoped evidence after current workflow chrome evidence is recorded."
  },
  "internal-design-system-pilot": {
    requiredCommands: [
      "build",
      "figma:preflight",
      "test:runtime",
      "test:e2e",
      "test:governance",
      "test:provider-live:public"
    ],
    requiredManualEvidence: [
      "desktop-import",
      "selected-node-codegen",
      "clientstorage-reopen",
      "web-published-import",
      "dev-mode-codegen",
      "plugin-data-relaunch",
      "workflow-chrome-zero-state",
      "known-limitations-review",
      "provider-scope-review",
      "designer-walkthrough-review",
      "setup-diagnostics-review",
      "support-safe-troubleshooting-review"
    ],
    allowedWording: "Pilot candidate only after the target runtime and provider scope are explicitly evidenced."
  },
  "public-figma-community-release": {
    requiredCommands: [
      "typecheck",
      "lint",
      "test:governance",
      "test",
      "test:runtime",
      "test:e2e",
      "dependency:check",
      "security:osv",
      "build",
      "figma:preflight"
    ],
    requiredManualEvidence: [
      "web-published-import",
      "dev-mode-codegen",
      "plugin-data-relaunch",
      "workflow-chrome-zero-state",
      "known-limitations-review",
      "provider-scope-review",
      "designer-walkthrough-review"
    ],
    allowedWording: "Public Figma Community release has complete scoped runtime evidence."
  },
  "enterprise-provider-pilot": {
    requiredCommands: ["test:provider-live:sandbox"],
    requiredManualEvidence: [
      "desktop-import",
      "selected-node-codegen",
      "clientstorage-reopen",
      "provider-sandbox-review",
      "known-limitations-review",
      "provider-scope-review",
      "manifest-domain-review"
    ],
    allowedWording: "Enterprise provider pilot has credentialed scoped evidence."
  },
  "backend-enabled-enterprise-release": {
    requiredCommands: ["test:backend"],
    requiredManualEvidence: [
      "deployed-backend-smoke",
      "backend-tenant-security-review",
      "backend-ha-sla-review",
      "known-limitations-review"
    ],
    allowedWording: "Backend-enabled enterprise release has deployed backend evidence."
  }
};

const requiredCommandBlockers = (commands = [], requiredCommands = []) => {
  const commandsByScript = new Map(commands.map((command) => [command.script, command]));

  return requiredCommands.flatMap((script) => {
    const command = commandsByScript.get(script);
    if (!command) {
      return [`Command ${script} is not recorded.`];
    }

    const status = normalizeStatus(command.status ?? command.exitCode, commandByScript(script));

    return status === "pass"
      ? requiredCommandTimestampBlockers(script, command.timestamp)
      : [`Command ${script} is ${status}.`];
  });
};

const requiredCommandTimestampBlockers = (script, value) => {
  if (typeof value !== "string" || value.trim().length === 0 || value.trim() === "pending") {
    return [`Command ${script} has no timestamp.`];
  }

  if (!isValidIsoUtcTimestamp(value)) {
    return [`Command ${script} has invalid timestamp ${value}.`];
  }

  return [];
};

const requiredArtifactBlockers = (artifactProvenance = []) => {
  const artifactsByPath = new Map(
    artifactProvenance
      .filter((artifact) => typeof artifact?.path === "string")
      .map((artifact) => [artifact.path, artifact])
  );

  return releaseArtifactPaths.flatMap((path) => {
    const artifact = artifactsByPath.get(path);

    if (!artifact) {
      return [`Artifact ${path} is missing.`];
    }

    return artifact.status === "present"
      ? artifactProvenanceFieldBlockers(path, artifact)
      : [`Artifact ${path} is ${artifact.status}.`];
  });
};

const artifactProvenanceFieldBlockers = (path, artifact) => [
  ...artifactSha256Blockers(path, artifact.sha256),
  ...artifactSizeBlockers(path, artifact.sizeBytes),
  ...artifactSizeBudgetBlockers(path, artifact.sizeBytes),
  ...artifactTimestampBlockers(path, artifact.timestamp),
  ...artifactFreshnessBlockers(path, artifact)
];

const artifactSha256Blockers = (path, value) => {
  if (typeof value !== "string" || value.trim().length === 0 || value.trim() === "pending") {
    return [`Artifact ${path} has no sha256.`];
  }

  return /^[a-f0-9]{64}$/i.test(value.trim())
    ? []
    : [`Artifact ${path} has invalid sha256.`];
};

const artifactSizeBlockers = (path, value) => {
  if (value === undefined || value === null || value === "pending") {
    return [`Artifact ${path} has no size bytes.`];
  }

  return Number.isInteger(value) && value > 0
    ? []
    : [`Artifact ${path} has invalid size bytes.`];
};

const artifactSizeBudgetBlockers = (path, value) => {
  const budget = releaseArtifactSizeBudgets[path];
  if (!budget || !Number.isInteger(value)) {
    return [];
  }

  return value <= budget
    ? []
    : [`Artifact ${path} exceeds size budget ${budget} bytes with ${value} bytes.`];
};

const artifactTimestampBlockers = (path, value) => {
  if (typeof value !== "string" || value.trim().length === 0 || value.trim() === "pending") {
    return [`Artifact ${path} has no timestamp.`];
  }

  return isValidIsoUtcTimestamp(value)
    ? []
    : [`Artifact ${path} has invalid timestamp ${value}.`];
};

const artifactFreshnessBlockers = (path, artifact) =>
  artifact.freshnessStatus === "stale"
    ? [
        `Artifact ${path} is stale; newest package input ${artifact.newestInputPath ?? "unknown"} is newer than the artifact.`
      ]
    : [];

const newestReleaseArtifact = (artifactProvenance = []) =>
  artifactProvenance
    .filter(
      (artifact) =>
        artifact?.status === "present" &&
        typeof artifact.path === "string" &&
        isValidIsoUtcTimestamp(artifact.timestamp)
    )
    .map((artifact) => ({
      mtime: new Date(artifact.timestamp),
      path: artifact.path,
      timestamp: artifact.timestamp
    }))
    .reduce(
      (newest, artifact) =>
        !newest || artifact.mtime.getTime() > newest.mtime.getTime() ? artifact : newest,
      undefined
    );

const requiredManualEvidenceBlockers = (
  manualEvidence = [],
  requiredManualEvidence = [],
  { evidenceRoot = process.cwd() } = {}
) => {
  const manualEvidenceById = new Map(manualEvidence.map((item) => [item.id, item]));

  return requiredManualEvidence.flatMap((id) => {
    const item = resolveManualEvidenceItem(manualEvidenceById, id);

    const status = normalizeStatus(item?.status);

    if (status !== "pass") {
      return [`Manual evidence ${id} is not passed.`];
    }

    return [
      ...requiredManualFieldBlockers(id, item.evidence, "evidence artifact"),
      ...requiredManualFieldBlockers(id, item.timestamp, "timestamp"),
      ...requiredManualFieldBlockers(id, item.notes, "review notes"),
      ...requiredManualNoteTermBlockers(id, item.notes),
      ...invalidManualTimestampBlockers(id, item.timestamp),
      ...missingLocalManualEvidenceArtifactBlockers(id, item.evidence, evidenceRoot),
      ...untrustedManualEvidenceUrlBlockers(id, item.evidence)
    ];
  });
};

const resolveManualEvidenceItem = (manualEvidenceById, id) => {
  const candidateIds = manualEvidenceAlternatives[id] ?? [id];

  return (
    candidateIds
      .map((candidateId) => manualEvidenceById.get(candidateId))
      .find((item) => normalizeStatus(item?.status) === "pass") ??
    manualEvidenceById.get(id)
  );
};

const requiredManualFieldBlockers = (id, value, field) => {
  if (typeof value === "string" && value.trim().length > 0 && value.trim() !== "pending") {
    return [];
  }

  return [`Manual evidence ${id} has no ${field}.`];
};

const requiredManualNoteTermBlockers = (id, value) => {
  const requiredTerms = requiredManualNoteTerms[id] ?? [];
  if (requiredTerms.length === 0) {
    return [];
  }

  const notes = typeof value === "string" ? value.toLowerCase() : "";

  return requiredTerms
    .filter((term) => !notes.includes(term.toLowerCase()))
    .map((term) => `Manual evidence ${id} review notes missing ${term}.`);
};

const invalidManualTimestampBlockers = (id, value) => {
  if (!isValidIsoUtcTimestamp(value)) {
    return [`Manual evidence ${id} has invalid timestamp ${value}.`];
  }

  return [];
};

const isValidIsoUtcTimestamp = (value) => {
  if (typeof value !== "string") {
    return false;
  }

  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(trimmed)) {
    return false;
  }

  const parsed = new Date(trimmed);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString() === trimmed;
};

const missingLocalManualEvidenceArtifactBlockers = (id, evidence, evidenceRoot) =>
  localEvidenceArtifactPaths(evidence).flatMap((artifactPath) => {
    const resolvedRoot = resolve(evidenceRoot);
    const absolutePath = resolve(resolvedRoot, ...artifactPath.split("/"));

    if (!pathStaysWithinRoot(absolutePath, resolvedRoot)) {
      return [
        `Manual evidence ${id} references local artifact outside evidence root ${artifactPath}.`
      ];
    }

    if (!existsSync(absolutePath)) {
      return [`Manual evidence ${id} references missing local artifact ${artifactPath}.`];
    }

    return statSync(absolutePath).isFile()
      ? []
      : [
          `Manual evidence ${id} references local artifact that is not a file ${artifactPath}.`
        ];
  });

const pathStaysWithinRoot = (absolutePath, rootPath) => {
  const relativePath = relative(rootPath, absolutePath);
  return relativePath === "" || (!relativePath.startsWith("..") && !isAbsolute(relativePath));
};

const localEvidenceArtifactPaths = (evidence) => {
  if (typeof evidence !== "string" || !evidence.trim() || evidence.trim() === "pending") {
    return [];
  }

  const localOnlyEvidence = evidence.replace(urlLikePattern, "");
  const matches = localOnlyEvidence.match(
    /\b(?:docs|reports|tests|scripts|src|apps|packages|dist)\/[^\s;,|)]+/g
  );
  if (!matches) {
    return [];
  }

  return [...new Set(matches.map(normalizeLocalEvidenceArtifactPath).filter(Boolean))];
};

const normalizeLocalEvidenceArtifactPath = (artifactPath) =>
  artifactPath
    .replace(/\\/g, "/")
    .replace(/[.!?:\]]+$/g, "")
    .split("#")[0]
    .split("?")[0];

const untrustedManualEvidenceUrlBlockers = (id, evidence) =>
  externalEvidenceArtifactUrls(evidence).flatMap((url) =>
    isTrustedManualEvidenceUrl(url)
      ? []
      : [`Manual evidence ${id} references untrusted artifact URL ${url}.`]
  );

const externalEvidenceArtifactUrls = (evidence) => {
  if (typeof evidence !== "string" || !evidence.trim() || evidence.trim() === "pending") {
    return [];
  }

  const matches = evidence.match(urlLikePattern);
  if (!matches) {
    return [];
  }

  return [...new Set(matches.map(normalizeExternalEvidenceArtifactUrl).filter(Boolean))];
};

const urlLikePattern =
  /\b(?:https?|ftp|file|data|javascript|blob):[^\s;,|)]+/gi;

const normalizeExternalEvidenceArtifactUrl = (url) =>
  url.replace(/[.!?:\]]+$/g, "").split("#")[0];

const isTrustedManualEvidenceUrl = (url) => {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }

  return (
    parsed.protocol === "https:" &&
    !parsed.username &&
    !parsed.password &&
    !isPrivateEvidenceHost(parsed.hostname)
  );
};

const isPrivateEvidenceHost = (host) => {
  const normalized = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    normalized === "localhost" ||
    normalized.endsWith(".localhost") ||
    normalized === "::1" ||
    normalized === "0.0.0.0"
  ) {
    return true;
  }

  const octets = normalized.split(".").map((part) => Number(part));
  if (
    octets.length !== 4 ||
    octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)
  ) {
    return false;
  }

  const [first, second] = octets;
  return (
    first === 10 ||
    first === 127 ||
    (first === 169 && second === 254) ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168)
  );
};

const normalizeStatus = (status, command = {}) => {
  if (
    typeof status === "number" &&
    Array.isArray(command.blockedExitCodes) &&
    command.blockedExitCodes.includes(status)
  ) {
    return "blocked";
  }

  if (status === 0 || status === "pass" || status === "passed" || status === "success") {
    return "pass";
  }

  if (status === "planned" || status === "pending") {
    return "planned";
  }

  if (status === "blocked" || status === "deferred" || status === "skipped") {
    return "blocked";
  }

  if (status === "fail" || status === "failed" || status === "failure") {
    return "fail";
  }

  return "fail";
};

const releaseEvidenceCell = (value) => escapeMarkdownCell(releaseEvidenceText(value));

const releaseEvidenceText = (value) =>
  normalizeReleaseEvidenceText(redactReleaseEvidenceText(value));

const escapeMarkdownCell = (value) => String(value).replaceAll("|", "\\|");

const normalizeReleaseEvidenceText = (value) =>
  Array.from(String(value), (character) => {
    const codePoint = character.codePointAt(0);
    return codePoint === undefined || codePoint <= 31 || codePoint === 127 ? " " : character;
  })
    .join("")
    .replace(/\s{2,}/g, " ")
    .trim();

const redactReleaseEvidenceText = (value) =>
  String(value)
    .replace(
      /(Authorization\s*:\s*)(Bearer|Basic|token)\s+[A-Za-z0-9._~+/=-]+/gi,
      `$1$2 [redacted]`
    )
    .replace(/(https?:\/\/)([^/:@\s]+):([^/@\s]+)@/gi, `$1$2:[redacted]@`)
    .replace(
      /\b(?:github_pat_[A-Za-z0-9_]+|gh[pousr]_[A-Za-z0-9_]+|glpat-[A-Za-z0-9_-]+|bbt_[A-Za-z0-9_-]+)\b/g,
      "[redacted]"
    )
    .replace(
      /([?&](?:api[_-]?key|apikey|apiToken|access[_-]?token|refresh[_-]?token|token|pat|password|client[_-]?secret|signature|sig|code)=)[^&#\s]+/gi,
      `$1[redacted]`
    )
    .replace(
      /((?:["']?\b(?:api[_-]?key|apikey|apiToken|access[_-]?token|refresh[_-]?token|token|pat|password|client[_-]?secret|signature|sig|code)\b["']?\s*[:=]\s*["']?))([^"',\s&}]+)(["']?)/gi,
      `$1[redacted]$3`
    );

const defaultCommandRunner = (command) => {
  const stdout = execSync(command.command, { encoding: "utf8", stdio: "pipe" });
  return { exitCode: 0, stdout };
};

const parseStructuredCommandStatus = (stdout) => {
  if (typeof stdout !== "string" || stdout.trim().length === 0) {
    return undefined;
  }

  try {
    const parsed = JSON.parse(stdout);
    const status = parsed.status ?? parsed.releaseEvidenceStatus;
    if (typeof status !== "string") {
      return undefined;
    }

    return {
      status,
      notes: `Command reported ${status}.`
    };
  } catch {
    return undefined;
  }
};

const parseCliOptions = (args) => {
  const getValue = (flag) => {
    const index = args.indexOf(flag);
    return index === -1 ? undefined : args[index + 1];
  };

  return {
    json: args.includes("--json"),
    dry: args.includes("--dry"),
    execute: args.includes("--execute"),
    requireArtifacts: args.includes("--require-artifacts"),
    manualTemplate: args.includes("--manual-template"),
    write: args.includes("--write"),
    assertClaim: getValue("--assert-claim"),
    outputPath: getValue("--output") ?? "reports/release-evidence.md",
    recordResultsPath: getValue("--record-results"),
    manualResultsPath: getValue("--manual-results"),
    scripts: getValue("--scripts"),
    artifactRoot: getValue("--artifact-root") ?? process.cwd(),
    sourceRoot: getValue("--source-root") ?? getValue("--artifact-root") ?? process.cwd(),
    evidenceRoot: getValue("--evidence-root") ?? process.cwd()
  };
};

const runCli = (args) => {
  const options = parseCliOptions(args);

  if (options.manualTemplate) {
    const template = buildManualEvidenceTemplate();
    const output = options.json
      ? `${JSON.stringify(template, null, 2)}\n`
      : `${JSON.stringify(template, null, 2)}\n`;

    if (options.write && !options.dry) {
      mkdirSync(dirname(options.outputPath), { recursive: true });
      writeFileSync(options.outputPath, output);
    }

    process.stdout.write(output);
    return;
  }

  const executionCommands = selectReleaseCommands(releaseCommands, options.scripts);
  const commandResults = options.execute
    ? collectCommandResults({ commands: executionCommands })
    : options.recordResultsPath
      ? readRecordedCommandResults(resolve(options.recordResultsPath))
      : [];
  const manualEvidence = options.manualResultsPath
    ? readRecordedManualEvidence(resolve(options.manualResultsPath))
    : [];
  const evidence = buildReleaseEvidence({
    mode: options.execute ? "executed" : options.recordResultsPath ? "recorded" : "planned",
    commandResults,
    manualEvidence,
    artifactRoot: resolve(options.artifactRoot),
    sourceRoot: resolve(options.sourceRoot),
    evidenceRoot: resolve(options.evidenceRoot)
  });

  if (options.requireArtifacts) {
    assertRequiredArtifactsPresent(evidence.artifactProvenance);
  }

  const claimEvaluation = options.assertClaim
    ? evaluateReleaseEvidenceClaim(evidence, {
        claim: options.assertClaim,
        evidenceRoot: resolve(options.evidenceRoot),
        sourceRoot: resolve(options.sourceRoot)
      })
    : undefined;

  if (claimEvaluation && !claimEvaluation.ready) {
    throw new Error(
      `Release claim ${options.assertClaim} is not ready: ${claimEvaluation.blockers.join("; ")}`
    );
  }

  if (options.json) {
    process.stdout.write(
      `${JSON.stringify(
        claimEvaluation ? { ...evidence, claimEvaluation } : evidence,
        null,
        2
      )}\n`
    );
    return;
  }

  const markdown = renderReleaseEvidenceMarkdown(evidence);

  if (options.write && !options.dry) {
    mkdirSync(dirname(options.outputPath), { recursive: true });
    writeFileSync(options.outputPath, markdown);
  }

  process.stdout.write(markdown);
};

export const readRecordedManualEvidence = (resultsPath) => {
  const content = readFileSync(resultsPath, "utf8");
  const trimmed = content.trimStart();

  if (trimmed.startsWith("#")) {
    return readManualEvidenceFromRuntimeLedger(content);
  }

  const parsed = JSON.parse(content);

  if (Array.isArray(parsed)) {
    return parsed;
  }

  if (Array.isArray(parsed.manualEvidence)) {
    return parsed.manualEvidence;
  }

  throw new Error("Manual evidence file must be an array or an object with a manualEvidence array.");
};

const readManualEvidenceFromRuntimeLedger = (markdown) => {
  const tableRows = markdown
    .split(/\r?\n/)
    .filter((line) => line.startsWith("| "))
    .filter((line) => !/^\|\s*-/.test(line));
  const header = splitMarkdownTableRow(tableRows[0] ?? "");
  if (
    header[0] !== "Row ID" ||
    header[2] !== "Status" ||
    header[3] !== "Evidence path/command or manual artifact" ||
    header[5] !== "Manual required fields"
  ) {
    throw new Error("Manual runtime evidence markdown must contain the Figma runtime release evidence table.");
  }

  const knownManualIds = manualEvidenceIds();

  return tableRows
    .slice(1)
    .map((line) => {
      const cells = splitMarkdownTableRow(line);
      const manualFields = cells[5] ?? "";

      return {
        id: cells[0],
        label: cells[1],
        status: cells[2],
        evidence: cells[3],
        timestamp: dateFromManualFields(manualFields) ?? "pending",
        notes: cells[6] ?? ""
      };
    })
    .filter((item) => knownManualIds.has(item.id));
};

const splitMarkdownTableRow = (line) =>
  line
    .slice(1, -1)
    .split("|")
    .map((cell) => cell.trim());

const dateFromManualFields = (manualFields) => {
  const match = /Date:\s*([^;]+)/i.exec(manualFields);
  return normalizeManualLedgerDate(match?.[1]?.trim());
};

const normalizeManualLedgerDate = (value) => {
  if (!value) {
    return undefined;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return `${value}T00:00:00.000Z`;
  }

  return value;
};

const assertRequiredArtifactsPresent = (artifactProvenance) => {
  const missingArtifacts = artifactProvenance
    .filter((artifact) => artifact.status !== "present")
    .map((artifact) => artifact.path);

  if (missingArtifacts.length > 0) {
    throw new Error(`Missing required release artifacts: ${missingArtifacts.join(", ")}`);
  }

  const staleArtifacts = artifactProvenance
    .filter((artifact) => artifact.freshnessStatus === "stale")
    .map((artifact) => `${artifact.path} newer input: ${artifact.newestInputPath ?? "unknown"}`);

  if (staleArtifacts.length > 0) {
    throw new Error(`Stale release artifacts: ${staleArtifacts.join(", ")}`);
  }

  const sizeBudgetBlockers = artifactProvenance.flatMap((artifact) =>
    artifact.status === "present"
      ? artifactSizeBudgetBlockers(artifact.path, artifact.sizeBytes)
      : []
  );

  if (sizeBudgetBlockers.length > 0) {
    throw new Error(`Oversized release artifacts: ${sizeBudgetBlockers.join("; ")}`);
  }
};

const isMainModule =
  process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);

if (isMainModule) {
  runCli(process.argv.slice(2));
}
