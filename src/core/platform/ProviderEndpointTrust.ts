import { trustExternalUrl } from "@core/security/TrustedContent";

export interface ProviderBaseUrlTrustPolicy {
  readonly allowedHosts: readonly string[];
  readonly defaultBaseUrl: string;
  readonly providerName: string;
}

const defaultProviderUrlMaxLength = 2_048;

export const trustedProviderBaseUrl = (
  value: string | null | undefined,
  policy: ProviderBaseUrlTrustPolicy
): string => {
  const candidate = value ?? policy.defaultBaseUrl;
  const trusted = trustExternalUrl(candidate, {
    allowedHosts: policy.allowedHosts
  });

  if (!trusted.ok || trusted.url.length > defaultProviderUrlMaxLength) {
    throw new Error(`${policy.providerName} base URL is not trusted.`);
  }

  return trimSlash(trusted.url);
};

export const dynamicAllowedHosts = (value: string | null | undefined): readonly string[] => {
  if (!value) {
    return [];
  }

  try {
    return [new URL(value).hostname];
  } catch {
    return [];
  }
};

const trimSlash = (value: string): string => value.replace(/\/+$/, "");
