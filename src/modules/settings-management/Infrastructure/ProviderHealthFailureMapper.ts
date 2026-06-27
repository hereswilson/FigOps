import type { ProviderCapabilityName } from "../Domain/DegradedCapability";
import type {
  ProviderHealthFailure,
  ProviderHealthFailureKind,
  ProviderHealthFailureSource
} from "../Domain/ProviderHealth";

export interface ProviderHealthFailureSignal {
  readonly affectedCapabilities?: readonly ProviderCapabilityName[];
  readonly code?: string;
  readonly httpStatus?: number;
  readonly kind?: ProviderHealthFailureKind;
  readonly message?: string;
  readonly retryAfterSeconds?: number;
  readonly source?: ProviderHealthFailureSource;
}

export const mapProviderHealthFailure = (
  signal: ProviderHealthFailureSignal
): ProviderHealthFailure => {
  const kind = signal.kind ?? classifyProviderHealthFailure(signal);

  return {
    ...(signal.affectedCapabilities
      ? { affectedCapabilities: signal.affectedCapabilities }
      : {}),
    kind,
    ...(signal.message ? { message: signal.message } : {}),
    ...(signal.retryAfterSeconds === undefined
      ? {}
      : { retryAfterSeconds: signal.retryAfterSeconds }),
    source: signal.source ?? defaultSourceFor(kind)
  };
};

const classifyProviderHealthFailure = (
  signal: ProviderHealthFailureSignal
): ProviderHealthFailureKind => {
  if (signal.kind) {
    return signal.kind;
  }

  if (signal.httpStatus === 401 || signal.httpStatus === 403) {
    return "auth-scope";
  }

  if (signal.httpStatus === 429) {
    return "rate-limit";
  }

  if (signal.httpStatus !== undefined && signal.httpStatus >= 500) {
    return "provider-outage";
  }

  const code = normalizeCode(signal.code);

  if (code.includes("manifest") && code.includes("domain")) {
    return "manifest-domain";
  }

  if (includesAny(code, ["auth", "permission", "scope", "token"])) {
    return "auth-scope";
  }

  if (includesAny(code, ["rate", "throttle", "quota"])) {
    return "rate-limit";
  }

  if (includesAny(code, ["schema", "content", "drift", "shape"])) {
    return "content-schema-drift";
  }

  if (includesAny(code, ["outage", "incident", "service-unavailable", "provider-down"])) {
    return "provider-outage";
  }

  return "network";
};

const defaultSourceFor = (kind: ProviderHealthFailureKind): ProviderHealthFailureSource => {
  if (kind === "manifest-domain") {
    return "local-setup";
  }

  return "provider-api";
};

const normalizeCode = (code: string | undefined): string =>
  (code ?? "").trim().toLowerCase().replace(/[_.\s]+/g, "-");

const includesAny = (value: string, needles: readonly string[]): boolean =>
  needles.some((needle) => value.includes(needle));
