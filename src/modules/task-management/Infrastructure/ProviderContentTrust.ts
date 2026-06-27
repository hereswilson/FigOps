import { trustExternalUrl, truncateProviderText } from "@core/security/TrustedContent";
export {
  trustedProviderBaseUrl,
  type ProviderBaseUrlTrustPolicy
} from "@core/platform/ProviderEndpointTrust";

export interface ProviderLinkTrustPolicy {
  readonly allowedHosts: readonly string[];
  readonly providerName: string;
  readonly maxLength?: number;
}

export interface ProviderTextTrustOptions {
  readonly maxLength?: number;
}

const shortProviderTextMaxLength = 512;
const defaultProviderUrlMaxLength = 2_048;

export const trustedProviderLinks = (
  values: readonly (string | null | undefined)[],
  policy: ProviderLinkTrustPolicy
): readonly string[] => {
  const seen = new Set<string>();
  const links: string[] = [];

  values.forEach((value) => {
    const trusted = trustProviderUrl(value, {
      allowedHosts: policy.allowedHosts,
      maxLength: policy.maxLength ?? defaultProviderUrlMaxLength
    });

    if (!trusted || seen.has(trusted)) {
      return;
    }

    seen.add(trusted);
    links.push(trusted);
  });

  return links;
};

export const trustedProviderText = (
  value: string | null | undefined,
  options: ProviderTextTrustOptions = {}
): string => truncateProviderText(value ?? "", options);

export const trustedShortProviderText = (value: string | null | undefined): string =>
  trustedProviderText(value, { maxLength: shortProviderTextMaxLength });

const trustProviderUrl = (
  value: string | null | undefined,
  options: {
    readonly allowedHosts: readonly string[];
    readonly maxLength: number;
  }
): string | null => {
  const candidate = value?.trim();
  if (!candidate || candidate.length > options.maxLength || options.allowedHosts.length === 0) {
    return null;
  }

  const trusted = trustExternalUrl(candidate, { allowedHosts: options.allowedHosts });
  return trusted.ok ? trusted.url : null;
};
