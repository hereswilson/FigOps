import type { FetchLike, FetchResponseLike } from "../http/FetchLike";
import { redactSensitiveText } from "../errors/AppError";
import { isJsonContentType, trustedRedirectTarget } from "../security/TrustedContent";
import {
  providerApiSampleProfiles,
  type ProviderApiSampleProfile,
  type ProviderPublicCanaryCoverage
} from "./ProviderApiSamples";
import type { PlatformProviderKind } from "./TrackerProviderKind";

type ProviderDriftCheckKind = "docs-link" | "public-read-canary";
type ProviderDriftStatus = "ok" | "warning" | "error" | "skipped";
type ProviderDriftSeverity = "info" | "warning" | "error";
type PublicReadExpectedShape = "array" | "object" | "any-json";

interface ProviderDriftFinding {
  readonly code: string;
  readonly kind: ProviderDriftCheckKind;
  readonly message: string;
  readonly provider: PlatformProviderKind;
  readonly sampleOperation?: string;
  readonly severity: ProviderDriftSeverity;
  readonly status: ProviderDriftStatus;
  readonly target: string;
}

interface ProviderDriftSummary {
  readonly errors: number;
  readonly ok: number;
  readonly skipped: number;
  readonly total: number;
  readonly warnings: number;
}

export interface ProviderDriftReport {
  readonly generatedAt: string;
  readonly findings: readonly ProviderDriftFinding[];
  readonly summary: ProviderDriftSummary;
}

export interface ProviderDriftCheckOptions {
  readonly now?: () => string;
  readonly profiles?: Partial<Record<PlatformProviderKind, ProviderApiSampleProfile>>;
}

export interface PublicReadProviderCanary {
  readonly coverage: Exclude<ProviderPublicCanaryCoverage, "none">;
  readonly expectedShape: PublicReadExpectedShape;
  readonly provider: PlatformProviderKind;
  readonly sampleOperation: string;
  readonly url: string;
}

export interface PublicReadProviderDriftOptions {
  readonly canaries: readonly PublicReadProviderCanary[];
  readonly now?: () => string;
  readonly profiles?: Partial<Record<PlatformProviderKind, ProviderApiSampleProfile>>;
}

const defaultNow = (): string => new Date().toISOString();

export const checkProviderDocsDrift = async (
  fetcher: FetchLike,
  options: ProviderDriftCheckOptions = {}
): Promise<ProviderDriftReport> => {
  const profiles = options.profiles ?? providerApiSampleProfiles;
  const checks = Object.values(profiles).flatMap((profile) =>
    profile
      ? profile.officialDocs.map((doc) =>
          checkDocsLink(fetcher, {
            label: doc.label,
            provider: profile.provider,
            url: doc.url
          })
        )
      : []
  );
  const findings = await Promise.all(checks);

  return driftReport(findings, options.now);
};

export const checkPublicReadProviderDrift = async (
  fetcher: FetchLike,
  options: PublicReadProviderDriftOptions
): Promise<ProviderDriftReport> => {
  const profiles = options.profiles ?? providerApiSampleProfiles;
  const findings = await Promise.all(
    options.canaries.map((canary) => checkPublicReadCanary(fetcher, canary, profiles))
  );

  return driftReport(findings, options.now);
};

export const providerDriftReportSummary = (report: ProviderDriftReport): string =>
  `Provider drift check: ${report.summary.ok} ok, ${report.summary.warnings} warning, ${report.summary.errors} error, ${report.summary.skipped} skipped across ${report.summary.total} checks.`;

const checkDocsLink = async (
  fetcher: FetchLike,
  request: {
    readonly label: string;
    readonly provider: PlatformProviderKind;
    readonly url: string;
  }
): Promise<ProviderDriftFinding> => {
  try {
    const response = await fetcher(request.url, { method: "HEAD" });
    if (response.ok) {
      return finding({
        code: "provider.docs.ok",
        kind: "docs-link",
        message: `${request.label} docs are reachable.`,
        provider: request.provider,
        severity: "info",
        status: "ok",
        target: request.url
      });
    }

    if (isRedirect(response.status)) {
      const location = responseHeader(response, "location");
      const redirect = location ? trustedRedirectTarget(request.url, location) : null;
      if (redirect && !redirect.ok) {
        return finding({
          code: "provider.docs.redirect_untrusted",
          kind: "docs-link",
          message: `${request.label} docs redirected to an untrusted target: ${redirect.message}`,
          provider: request.provider,
          severity: "warning",
          status: "warning",
          target: request.url
        });
      }

      return finding({
        code: "provider.docs.redirected",
        kind: "docs-link",
        message: redirect
          ? `${request.label} docs moved to ${redirect.url}: ${response.status} ${response.statusText}. Update the stored docs URL if this redirect is permanent.`
          : `${request.label} docs moved: ${response.status} ${response.statusText}. Update the stored docs URL if this redirect is permanent.`,
        provider: request.provider,
        severity: "warning",
        status: "warning",
        target: request.url
      });
    }

    return finding({
      code: "provider.docs.unavailable",
      kind: "docs-link",
      message: `${request.label} docs are unavailable: ${response.status} ${response.statusText}.`,
      provider: request.provider,
      severity: "error",
      status: "error",
      target: request.url
    });
  } catch (error) {
    return finding({
      code: "provider.docs.network_error",
      kind: "docs-link",
      message: `Could not reach ${request.label} docs: ${errorMessage(error)}.`,
      provider: request.provider,
      severity: "error",
      status: "error",
      target: request.url
    });
  }
};

const checkPublicReadCanary = async (
  fetcher: FetchLike,
  canary: PublicReadProviderCanary,
  profiles: Partial<Record<PlatformProviderKind, ProviderApiSampleProfile>>
): Promise<ProviderDriftFinding> => {
  const profile = profiles[canary.provider] ?? providerApiSampleProfiles[canary.provider];
  if (profile.publicCanaryCoverage === "none") {
    return finding({
      code: "provider.live.no_public_canary",
      kind: "public-read-canary",
      message: `${profile.provider} has no public canary coverage, so this live check is skipped until a sandbox or customer-owned demo is configured.`,
      provider: canary.provider,
      sampleOperation: canary.sampleOperation,
      severity: "info",
      status: "skipped",
      target: canary.url
    });
  }

  try {
    const response = await fetcher(canary.url, { method: "GET" });
    if (isRedirect(response.status)) {
      return liveRedirectFinding(canary, response);
    }

    if (!response.ok) {
      return liveHttpFinding(canary, response);
    }

    const contentType = responseHeader(response, "content-type");
    if (!isJsonContentType(contentType)) {
      return finding({
        code: "provider.live.content_type_mismatch",
        kind: "public-read-canary",
        message: `${canary.sampleOperation} returned ${contentType ?? "an unknown content type"} instead of JSON.`,
        provider: canary.provider,
        sampleOperation: canary.sampleOperation,
        severity: "error",
        status: "error",
        target: canary.url
      });
    }

    const payload = await response.json();
    if (!matchesExpectedShape(payload, canary.expectedShape)) {
      return finding({
        code: "provider.live.malformed_payload",
        kind: "public-read-canary",
        message: `${canary.sampleOperation} returned JSON, but its shape no longer matches the expected ${canary.expectedShape} payload.`,
        provider: canary.provider,
        sampleOperation: canary.sampleOperation,
        severity: "error",
        status: "error",
        target: canary.url
      });
    }

    return finding({
      code: "provider.live.ok",
      kind: "public-read-canary",
      message: `${canary.sampleOperation} public read canary passed.`,
      provider: canary.provider,
      sampleOperation: canary.sampleOperation,
      severity: "info",
      status: "ok",
      target: canary.url
    });
  } catch (error) {
    return finding({
      code: "provider.live.network_error",
      kind: "public-read-canary",
      message: `${canary.sampleOperation} public read canary failed before a response was received: ${errorMessage(error)}.`,
      provider: canary.provider,
      sampleOperation: canary.sampleOperation,
      severity: "error",
      status: "error",
      target: canary.url
    });
  }
};

const liveRedirectFinding = (
  canary: PublicReadProviderCanary,
  response: FetchResponseLike
): ProviderDriftFinding => {
  const redirect = trustedRedirectTarget(canary.url, responseHeader(response, "location"));
  if (!redirect.ok) {
    return finding({
      code: "provider.live.redirect_untrusted",
      kind: "public-read-canary",
      message: `${canary.sampleOperation} redirected to an untrusted target: ${redirect.message}`,
      provider: canary.provider,
      sampleOperation: canary.sampleOperation,
      severity: "warning",
      status: "warning",
      target: canary.url
    });
  }

  return finding({
    code: "provider.live.redirected",
    kind: "public-read-canary",
    message: `${canary.sampleOperation} redirected to ${redirect.url}. Update the canary URL if this redirect is permanent.`,
    provider: canary.provider,
    sampleOperation: canary.sampleOperation,
    severity: "warning",
    status: "warning",
    target: canary.url
  });
};

const liveHttpFinding = (
  canary: PublicReadProviderCanary,
  response: FetchResponseLike
): ProviderDriftFinding => {
  if (response.status === 401 || response.status === 403) {
    return finding({
      code: "provider.live.auth_failure",
      kind: "public-read-canary",
      message: `${canary.sampleOperation} public read canary unexpectedly requires authentication: ${response.status} ${response.statusText}.`,
      provider: canary.provider,
      sampleOperation: canary.sampleOperation,
      severity: "error",
      status: "error",
      target: canary.url
    });
  }

  if (response.status === 429) {
    return finding({
      code: "provider.live.rate_limited",
      kind: "public-read-canary",
      message: `${canary.sampleOperation} public read canary was rate limited.`,
      provider: canary.provider,
      sampleOperation: canary.sampleOperation,
      severity: "warning",
      status: "warning",
      target: canary.url
    });
  }

  if (response.status >= 500) {
    return finding({
      code: "provider.live.server_error",
      kind: "public-read-canary",
      message: `${canary.sampleOperation} provider returned a server error: ${response.status} ${response.statusText}.`,
      provider: canary.provider,
      sampleOperation: canary.sampleOperation,
      severity: "error",
      status: "error",
      target: canary.url
    });
  }

  return finding({
    code: "provider.live.http_error",
    kind: "public-read-canary",
    message: `${canary.sampleOperation} provider returned HTTP ${response.status} ${response.statusText}.`,
    provider: canary.provider,
    sampleOperation: canary.sampleOperation,
    severity: "error",
    status: "error",
    target: canary.url
  });
};

const driftReport = (
  findings: readonly ProviderDriftFinding[],
  now: (() => string) | undefined
): ProviderDriftReport => ({
  findings,
  generatedAt: (now ?? defaultNow)(),
  summary: summarize(findings)
});

const summarize = (findings: readonly ProviderDriftFinding[]): ProviderDriftSummary => ({
  errors: findings.filter((finding) => finding.status === "error").length,
  ok: findings.filter((finding) => finding.status === "ok").length,
  skipped: findings.filter((finding) => finding.status === "skipped").length,
  total: findings.length,
  warnings: findings.filter((finding) => finding.status === "warning").length
});

const finding = (finding: ProviderDriftFinding): ProviderDriftFinding => ({
  ...finding,
  message: redactSensitiveText(finding.message),
  target: redactSensitiveText(finding.target)
});

const matchesExpectedShape = (payload: unknown, expectedShape: PublicReadExpectedShape): boolean => {
  if (expectedShape === "any-json") {
    return payload !== undefined;
  }

  return expectedShape === "array"
    ? Array.isArray(payload)
    : typeof payload === "object" && payload !== null && !Array.isArray(payload);
};

const isRedirect = (status: number): boolean =>
  status === 301 || status === 302 || status === 307 || status === 308;

const responseHeader = (response: FetchResponseLike, name: string): string | null =>
  response.headers?.get(name) ?? null;

const errorMessage = (error: unknown): string =>
  redactSensitiveText(error instanceof Error ? error.message : String(error));
