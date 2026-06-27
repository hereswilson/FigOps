import {
  platformProviderCatalog,
  type PlatformProviderKind
} from "./TrackerProviderKind";

export interface GenericPlatformProfile {
  readonly baseUrl?: string;
  readonly organization?: string;
  readonly workspace?: string;
  readonly project?: string;
  readonly repository?: string;
  readonly username?: string;
  readonly token?: string;
  readonly apiVersion?: string;
}

export type PlatformProfileResult =
  | {
      readonly ok: true;
      readonly value: GenericPlatformProfile;
    }
  | {
      readonly ok: false;
      readonly errors: readonly string[];
    };

export const createGenericProviderProfile = (
  provider: PlatformProviderKind,
  profile: GenericPlatformProfile | undefined
): PlatformProfileResult => {
  const metadata = platformProviderCatalog[provider];
  const errors: string[] = [];
  const normalized = normalizeGenericProfile(profile);

  if (!normalized.token) {
    errors.push(`${metadata.label} token or API key is required.`);
  }

  if (requiresBaseUrl(provider) && !normalized.baseUrl) {
    errors.push(`${metadata.label} base URL is required.`);
  }

  if (normalized.baseUrl && !isHttpUrl(normalized.baseUrl)) {
    errors.push(`${metadata.label} base URL must be an HTTP(S) URL.`);
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: normalized };
};

const normalizeGenericProfile = (profile: GenericPlatformProfile | undefined): GenericPlatformProfile => {
  const candidate = asRecord(profile);
  const baseUrl = normalizeBaseUrl(candidate.baseUrl);
  const workspace = normalizeOptional(candidate.workspace);
  const organization = workspace ?? normalizeOptional(candidate.organization);
  const project = normalizeOptional(candidate.project);
  const repository = normalizeOptional(candidate.repository);
  const username = normalizeOptional(candidate.username);
  const token = normalizeOptional(candidate.token);
  const apiVersion = normalizeOptional(candidate.apiVersion);

  return {
    ...(baseUrl ? { baseUrl } : {}),
    ...(organization ? { organization } : {}),
    ...(workspace ? { workspace } : {}),
    ...(project ? { project } : {}),
    ...(repository ? { repository } : {}),
    ...(username ? { username } : {}),
    ...(token ? { token } : {}),
    ...(apiVersion ? { apiVersion } : {})
  };
};

const normalizeOptional = (value: unknown): string | undefined => {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
};

const normalizeBaseUrl = (value: unknown): string | undefined =>
  normalizeOptional(value)?.replace(/\/+$/, "");

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};

const isHttpUrl = (value: string): boolean => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

const requiresBaseUrl = (provider: PlatformProviderKind): boolean => {
  const deployment = platformProviderCatalog[provider].deployment;
  return deployment === "server" || deployment === "self-managed" || deployment === "on-premise";
};
