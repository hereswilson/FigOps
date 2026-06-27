import { redactSensitiveText } from "@core/errors/AppError";
import type { FetchLike, FetchResponseLike } from "@core/http/FetchLike";
import {
  isJsonContentType,
  trustedRedirectTarget,
  trustExternalUrl
} from "@core/security/TrustedContent";
import { isRecord } from "@core/validation/guards";
import type { PublicReadProviderCanary } from "./ProviderDriftChecks";
import type { PlatformProviderKind } from "./TrackerProviderKind";
import { platformProviderCatalog } from "./TrackerProviderKind";

export type ProviderLiveLane = "public-read" | "sandbox";
type ProviderLiveExpectedShape = "array" | "object" | "any-json";
type ProviderLiveStatus = "ok" | "warning" | "error" | "skipped" | "blocked";

interface ProviderSandboxReadProbe {
  readonly expectedShape: ProviderLiveExpectedShape;
  readonly headers?: Readonly<Record<string, string>>;
  readonly provider: PlatformProviderKind;
  readonly sampleOperation: string;
  readonly url: string;
}

interface ProviderSandboxWriteProbe {
  readonly cleanupPolicy: string;
  readonly method: "POST" | "PUT" | "PATCH" | "DELETE";
  readonly provider: PlatformProviderKind;
  readonly sampleOperation: string;
  readonly url: string;
}

interface ProviderSandboxConfig {
  readonly readProbes: readonly ProviderSandboxReadProbe[];
  readonly writeProbes?: readonly ProviderSandboxWriteProbe[];
}

interface ProviderSandboxParseIssue {
  readonly code: string;
  readonly message: string;
}

export type ProviderSandboxParseResult =
  | {
      readonly ok: true;
      readonly value: ProviderSandboxConfig;
    }
  | {
      readonly ok: false;
      readonly issues: readonly ProviderSandboxParseIssue[];
    };

interface ProviderLiveFinding {
  readonly code: string;
  readonly kind: "sandbox-config" | "sandbox-read-canary";
  readonly message: string;
  readonly provider: PlatformProviderKind;
  readonly sampleOperation: string;
  readonly severity: "info" | "warning" | "error";
  readonly status: ProviderLiveStatus;
  readonly target: string;
}

export interface ProviderLiveReport {
  readonly findings: readonly ProviderLiveFinding[];
  readonly generatedAt: string;
  readonly summary: {
    readonly blocked: number;
    readonly errors: number;
    readonly ok: number;
    readonly skipped: number;
    readonly total: number;
    readonly warnings: number;
  };
}

interface ParseOptions {
  readonly allowLocalhostHttp?: boolean;
  readonly allowWrites?: boolean;
}

interface SandboxRunOptions {
  readonly config: ProviderSandboxConfig;
  readonly now?: () => string;
}

const liveFlagName = "FIGOPS_RUN_PROVIDER_LIVE_TESTS";
const writeProbeDisabledIssue = {
  code: "provider.live.write_probe_disabled",
  message: "Sandbox write probes require explicit allowWrites and cleanup policy."
} as const;

export const isProviderLiveLaneEnabled = (
  env: Readonly<Record<string, string | undefined>>,
  lane: ProviderLiveLane
): boolean => {
  const value = env[liveFlagName]?.trim();
  return value === lane || value === "all";
};

export const buildPublicReadProviderCanaries = (): readonly PublicReadProviderCanary[] =>
  [
    {
      coverage: "full-read",
      expectedShape: "array",
      provider: "github",
      sampleOperation: "List public GitHub issues",
      url: "https://api.github.com/repos/octocat/Hello-World/issues?per_page=1"
    },
    {
      coverage: "full-read",
      expectedShape: "array",
      provider: "github",
      sampleOperation: "List public GitHub pull requests",
      url: "https://api.github.com/repos/octocat/Hello-World/pulls?per_page=1"
    },
    {
      coverage: "full-read",
      expectedShape: "array",
      provider: "gitlab",
      sampleOperation: "List public GitLab issues",
      url: "https://gitlab.com/api/v4/projects/gitlab-org%2Fgitlab/issues?per_page=1"
    },
    {
      coverage: "full-read",
      expectedShape: "array",
      provider: "gitlab",
      sampleOperation: "List public GitLab merge requests",
      url: "https://gitlab.com/api/v4/projects/gitlab-org%2Fgitlab/merge_requests?per_page=1"
    },
    {
      coverage: "source-control-read",
      expectedShape: "object",
      provider: "bitbucket-cloud",
      sampleOperation: "Get public Bitbucket repository metadata",
      url: "https://api.bitbucket.org/2.0/repositories/atlassian/pipelines-examples-go"
    },
    {
      coverage: "source-control-read",
      expectedShape: "object",
      provider: "bitbucket-cloud",
      sampleOperation: "List public Bitbucket pull requests",
      url: "https://api.bitbucket.org/2.0/repositories/atlassian/pipelines-examples-go/pullrequests?pagelen=1"
    },
    {
      coverage: "issue-read-demo",
      expectedShape: "object",
      provider: "jira-cloud",
      sampleOperation: "Get public Atlassian Jira issue",
      url: "https://jira.atlassian.com/rest/api/2/issue/JRASERVER-1"
    },
    {
      coverage: "issue-read-demo",
      expectedShape: "object",
      provider: "jira-cloud",
      sampleOperation: "Search public Atlassian Jira issues",
      url: "https://jira.atlassian.com/rest/api/2/search?jql=project=JRASERVER&maxResults=1"
    },
    {
      coverage: "issue-read-demo",
      expectedShape: "array",
      provider: "youtrack-cloud",
      sampleOperation: "List public JetBrains YouTrack issues",
      url: "https://youtrack.jetbrains.com/api/issues?fields=idReadable,summary&$top=1"
    },
    {
      coverage: "documentation-read",
      expectedShape: "object",
      provider: "confluence",
      sampleOperation: "List public Atlassian Confluence content",
      url: "https://confluence.atlassian.com/rest/api/content?limit=1"
    },
    {
      coverage: "metadata-only",
      expectedShape: "object",
      provider: "trello",
      sampleOperation: "Get public Trello member metadata",
      url: "https://api.trello.com/1/members/trello"
    }
  ] as const;

export const buildSandboxConfigBlockedReport = (
  options: { readonly now?: () => string } = {}
): ProviderLiveReport => {
  const findings: readonly ProviderLiveFinding[] = [
    {
      code: "provider.live.sandbox_config_missing",
      kind: "sandbox-config",
      message:
        "Credentialed sandbox provider live tests are blocked until FIGOPS_PROVIDER_SANDBOX_CONFIG or FIGOPS_PROVIDER_SANDBOX_CONFIG_PATH is configured.",
      provider: "none",
      sampleOperation: "Load credentialed sandbox config",
      severity: "info",
      status: "blocked",
      target: "FIGOPS_PROVIDER_SANDBOX_CONFIG"
    }
  ];

  return {
    findings,
    generatedAt: (options.now ?? (() => new Date().toISOString()))(),
    summary: summarize(findings)
  };
};

export const parseProviderSandboxConfig = (
  rawConfig: string,
  options: ParseOptions = {}
): ProviderSandboxParseResult => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawConfig);
  } catch {
    return parseFailure("provider.live.invalid_sandbox_config", "Sandbox config must be valid JSON.");
  }

  if (!isRecord(parsed)) {
    return parseFailure(
      "provider.live.invalid_sandbox_config",
      "Sandbox config must be a JSON object."
    );
  }

  const issues: ProviderSandboxParseIssue[] = [];
  const readProbes = parseReadProbes(parsed.readProbes, options, issues);
  const writeProbes = parseWriteProbes(parsed.writeProbes, options, issues);

  if (issues.length > 0) {
    return { issues, ok: false };
  }

  return {
    ok: true,
    value: {
      readProbes,
      ...(writeProbes.length > 0 ? { writeProbes } : {})
    }
  };
};

export const runSandboxReadSmokeTests = async (
  fetcher: FetchLike,
  options: SandboxRunOptions
): Promise<ProviderLiveReport> => {
  const findings = await Promise.all(
    options.config.readProbes.map((probe) => runSandboxReadProbe(fetcher, probe))
  );
  return {
    findings,
    generatedAt: (options.now ?? (() => new Date().toISOString()))(),
    summary: summarize(findings)
  };
};

const parseReadProbes = (
  value: unknown,
  options: ParseOptions,
  issues: ProviderSandboxParseIssue[]
): readonly ProviderSandboxReadProbe[] => {
  if (!Array.isArray(value) || value.length === 0) {
    issues.push({
      code: "provider.live.missing_read_probes",
      message: "Sandbox config requires at least one read probe."
    });
    return [];
  }

  return value.flatMap((candidate) => {
    const probe = asReadProbe(candidate, options);
    if (!probe.ok) {
      issues.push(probe.issue);
      return [];
    }
    return [probe.value];
  });
};

const parseWriteProbes = (
  value: unknown,
  options: ParseOptions,
  issues: ProviderSandboxParseIssue[]
): readonly ProviderSandboxWriteProbe[] => {
  if (value === undefined) {
    return [];
  }

  if (!Array.isArray(value)) {
    issues.push({
      code: "provider.live.invalid_write_probes",
      message: "writeProbes must be an array when provided."
    });
    return [];
  }

  if (value.length > 0 && !options.allowWrites) {
    issues.push(writeProbeDisabledIssue);
    return [];
  }

  return value.flatMap((candidate) => {
    const probe = asWriteProbe(candidate, options);
    if (!probe.ok) {
      issues.push(probe.issue);
      return [];
    }
    return [probe.value];
  });
};

const asReadProbe = (
  value: unknown,
  options: ParseOptions
):
  | { readonly ok: true; readonly value: ProviderSandboxReadProbe }
  | { readonly ok: false; readonly issue: ProviderSandboxParseIssue } => {
  if (!isRecord(value)) {
    return invalidProbe("provider.live.invalid_read_probe", "Each read probe must be an object.");
  }

  const base = parseProbeBase(value, options);
  if (!base.ok) {
    return base;
  }

  const expectedShape = value.expectedShape;
  if (!isExpectedShape(expectedShape)) {
    return invalidProbe(
      "provider.live.invalid_expected_shape",
      "readProbes[].expectedShape must be array, object, or any-json."
    );
  }

  const headers = value.headers;
  if (headers !== undefined && !isStringRecord(headers)) {
    return invalidProbe(
      "provider.live.invalid_headers",
      "readProbes[].headers must be a string record when provided."
    );
  }

  return {
    ok: true,
    value: {
      expectedShape,
      ...(headers ? { headers } : {}),
      ...base.value
    }
  };
};

const asWriteProbe = (
  value: unknown,
  options: ParseOptions
):
  | { readonly ok: true; readonly value: ProviderSandboxWriteProbe }
  | { readonly ok: false; readonly issue: ProviderSandboxParseIssue } => {
  if (!isRecord(value)) {
    return invalidProbe("provider.live.invalid_write_probe", "Each write probe must be an object.");
  }

  const base = parseProbeBase(value, options);
  if (!base.ok) {
    return base;
  }

  const method = value.method;
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(String(method))) {
    return invalidProbe(
      "provider.live.invalid_write_method",
      "writeProbes[].method must be POST, PUT, PATCH, or DELETE."
    );
  }

  const cleanupPolicy = value.cleanupPolicy;
  if (typeof cleanupPolicy !== "string" || cleanupPolicy.trim().length === 0) {
    return invalidProbe(
      "provider.live.write_probe_cleanup_required",
      "writeProbes[].cleanupPolicy must describe the disposable target cleanup."
    );
  }

  return {
    ok: true,
    value: {
      cleanupPolicy: cleanupPolicy.trim(),
      method: method as ProviderSandboxWriteProbe["method"],
      ...base.value
    }
  };
};

const parseProbeBase = (
  value: Record<string, unknown>,
  options: ParseOptions
):
  | {
      readonly ok: true;
      readonly value: Pick<ProviderSandboxReadProbe, "provider" | "sampleOperation" | "url">;
    }
  | { readonly ok: false; readonly issue: ProviderSandboxParseIssue } => {
  if (!isProvider(value.provider)) {
    return invalidProbe(
      "provider.live.invalid_provider",
      "Probe provider must be a cataloged provider."
    );
  }

  if (typeof value.sampleOperation !== "string" || value.sampleOperation.trim().length === 0) {
    return invalidProbe(
      "provider.live.invalid_sample_operation",
      "Probe sampleOperation must be a non-empty string."
    );
  }

  if (typeof value.url !== "string") {
    return invalidProbe("provider.live.invalid_url", "Probe url must be a string.");
  }

  const trusted = trustExternalUrl(value.url, {
    allowLocalhostHttp: options.allowLocalhostHttp
  });
  if (!trusted.ok) {
    return invalidProbe("provider.live.untrusted_url", trusted.message);
  }

  return {
    ok: true,
    value: {
      provider: value.provider,
      sampleOperation: value.sampleOperation.trim(),
      url: trusted.url
    }
  };
};

const runSandboxReadProbe = async (
  fetcher: FetchLike,
  probe: ProviderSandboxReadProbe
): Promise<ProviderLiveFinding> => {
  try {
    const response = await fetcher(probe.url, {
      headers: probe.headers,
      method: "GET"
    });

    if (isRedirect(response.status)) {
      return redirectFinding(probe, response);
    }

    if (!response.ok) {
      return httpFinding(probe, response);
    }

    const contentType = response.headers?.get("content-type");
    if (!isJsonContentType(contentType)) {
      return finding({
        code: "provider.live.sandbox_content_type_mismatch",
        message: `${probe.sampleOperation} returned ${contentType ?? "an unknown content type"} instead of JSON.`,
        probe,
        severity: "error",
        status: "error"
      });
    }

    const payload = await response.json();
    if (!matchesExpectedShape(payload, probe.expectedShape)) {
      return finding({
        code: "provider.live.sandbox_malformed_payload",
        message: `${probe.sampleOperation} returned JSON, but its shape no longer matches the expected ${probe.expectedShape} payload.`,
        probe,
        severity: "error",
        status: "error"
      });
    }

    return finding({
      code: "provider.live.sandbox_ok",
      message: `${probe.sampleOperation} sandbox read canary passed.`,
      probe,
      severity: "info",
      status: "ok"
    });
  } catch (error) {
    return finding({
      code: "provider.live.sandbox_network_error",
      message: `${probe.sampleOperation} sandbox read canary failed before a response was received: ${errorMessage(error)}.`,
      probe,
      severity: "error",
      status: "error"
    });
  }
};

const redirectFinding = (
  probe: ProviderSandboxReadProbe,
  response: FetchResponseLike
): ProviderLiveFinding => {
  const redirect = trustedRedirectTarget(probe.url, response.headers?.get("location"));
  if (!redirect.ok) {
    return finding({
      code: "provider.live.sandbox_redirect_untrusted",
      message: `${probe.sampleOperation} redirected to an untrusted target: ${redirect.message}`,
      probe,
      severity: "warning",
      status: "warning"
    });
  }

  return finding({
    code: "provider.live.sandbox_redirected",
    message: `${probe.sampleOperation} redirected to ${redirect.url}. Update the sandbox URL if this redirect is permanent.`,
    probe,
    severity: "warning",
    status: "warning"
  });
};

const httpFinding = (
  probe: ProviderSandboxReadProbe,
  response: FetchResponseLike
): ProviderLiveFinding => {
  if (response.status === 401 || response.status === 403) {
    return finding({
      code: "provider.live.sandbox_auth_failure",
      message: `${probe.sampleOperation} rejected the configured credentials: ${response.status} ${response.statusText}.`,
      probe,
      severity: "error",
      status: "error"
    });
  }

  if (response.status === 429) {
    return finding({
      code: "provider.live.sandbox_rate_limited",
      message: `${probe.sampleOperation} sandbox canary was rate limited.`,
      probe,
      severity: "warning",
      status: "warning"
    });
  }

  return finding({
    code:
      response.status >= 500
        ? "provider.live.sandbox_server_error"
        : "provider.live.sandbox_http_error",
    message: `${probe.sampleOperation} returned HTTP ${response.status} ${response.statusText}.`,
    probe,
    severity: response.status >= 500 ? "error" : "error",
    status: "error"
  });
};

const finding = ({
  code,
  message,
  probe,
  severity,
  status
}: {
  readonly code: string;
  readonly message: string;
  readonly probe: ProviderSandboxReadProbe;
  readonly severity: ProviderLiveFinding["severity"];
  readonly status: ProviderLiveStatus;
}): ProviderLiveFinding => ({
  code,
  kind: "sandbox-read-canary",
  message: redactSensitiveText(message),
  provider: probe.provider,
  sampleOperation: probe.sampleOperation,
  severity,
  status,
  target: redactSensitiveText(probe.url)
});

const summarize = (findings: readonly ProviderLiveFinding[]): ProviderLiveReport["summary"] => ({
  blocked: findings.filter((finding) => finding.status === "blocked").length,
  errors: findings.filter((finding) => finding.status === "error").length,
  ok: findings.filter((finding) => finding.status === "ok").length,
  skipped: findings.filter((finding) => finding.status === "skipped").length,
  total: findings.length,
  warnings: findings.filter((finding) => finding.status === "warning").length
});

const matchesExpectedShape = (
  payload: unknown,
  expectedShape: ProviderLiveExpectedShape
): boolean => {
  if (expectedShape === "any-json") {
    return payload !== undefined;
  }

  return expectedShape === "array"
    ? Array.isArray(payload)
    : typeof payload === "object" && payload !== null && !Array.isArray(payload);
};

const isRedirect = (status: number): boolean =>
  status === 301 || status === 302 || status === 307 || status === 308;

const parseFailure = (
  code: string,
  message: string
): Extract<ProviderSandboxParseResult, { ok: false }> => ({
  issues: [{ code, message }],
  ok: false
});

const invalidProbe = (
  code: string,
  message: string
): { readonly ok: false; readonly issue: ProviderSandboxParseIssue } => ({
  issue: { code, message },
  ok: false
});

const errorMessage = (error: unknown): string =>
  redactSensitiveText(error instanceof Error ? error.message : String(error));

const isStringRecord = (value: unknown): value is Record<string, string> =>
  isRecord(value) && Object.values(value).every((entry) => typeof entry === "string");

const isExpectedShape = (value: unknown): value is ProviderLiveExpectedShape =>
  value === "array" || value === "object" || value === "any-json";

const isProvider = (value: unknown): value is PlatformProviderKind =>
  typeof value === "string" && value in platformProviderCatalog;
