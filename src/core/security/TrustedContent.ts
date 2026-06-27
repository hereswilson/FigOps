type UrlTrustFailureReason =
  | "missing"
  | "invalid"
  | "unsupported-protocol"
  | "non-https"
  | "credentialed"
  | "private-address"
  | "untrusted-host";

export interface TrustedExternalUrlOptions {
  readonly allowedHosts?: readonly string[];
  readonly allowAnchor?: boolean;
  readonly allowHttp?: boolean;
  readonly allowLocalhostHttp?: boolean;
  readonly allowMailto?: boolean;
}

export type TrustedExternalUrlResult =
  | {
      readonly ok: true;
      readonly url: string;
    }
  | {
      readonly ok: false;
      readonly reason: UrlTrustFailureReason;
      readonly message: string;
    };

export interface ProviderTextLimitOptions {
  readonly maxLength?: number;
  readonly suffix?: string;
}

const defaultProviderTextMaxLength = 20_000;
const defaultProviderTextSuffix = " [truncated]";

export const trustExternalUrl = (
  value: string | null | undefined,
  options: TrustedExternalUrlOptions = {}
): TrustedExternalUrlResult => {
  const candidate = value?.trim();
  if (!candidate) {
    return failure("missing", "URL is missing.");
  }

  if (candidate.startsWith("#")) {
    return options.allowAnchor
      ? { ok: true, url: candidate }
      : failure("unsupported-protocol", "Anchor links are not allowed in this context.");
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return failure("invalid", "URL is not absolute or cannot be parsed.");
  }

  if (parsed.username || parsed.password) {
    return failure("credentialed", "URLs with embedded credentials are not trusted.");
  }

  if (
    isPrivateNetworkHost(parsed.hostname) &&
    !(options.allowLocalhostHttp && isLocalhost(parsed.hostname))
  ) {
    return failure("private-address", "Private network URLs are not trusted in this context.");
  }

  if (parsed.protocol === "mailto:") {
    return options.allowMailto
      ? { ok: true, url: candidate }
      : failure("unsupported-protocol", "mailto links are not allowed in this context.");
  }

  if (parsed.protocol === "http:") {
    const localhostAllowed = options.allowLocalhostHttp && isLocalhost(parsed.hostname);
    if (!options.allowHttp && !localhostAllowed) {
      return failure("non-https", "Remote provider links must use HTTPS.");
    }
  } else if (parsed.protocol !== "https:") {
    return failure("unsupported-protocol", `${parsed.protocol} URLs are not trusted.`);
  }

  if (options.allowedHosts?.length && !hostMatches(parsed.hostname, options.allowedHosts)) {
    return failure("untrusted-host", `${parsed.hostname} is not an expected provider host.`);
  }

  return { ok: true, url: candidate };
};

export const safeExternalHref = (
  value: string | null | undefined,
  options: TrustedExternalUrlOptions = {}
): string | null => {
  const trusted = trustExternalUrl(value, options);
  return trusted.ok ? trusted.url : null;
};

export const trustedRedirectTarget = (
  sourceUrl: string,
  location: string | null | undefined,
  options: TrustedExternalUrlOptions = {}
): TrustedExternalUrlResult => {
  const target = location?.trim();
  if (!target) {
    return failure("missing", "Redirect response did not include a Location header.");
  }

  try {
    const source = new URL(sourceUrl);
    const resolved = new URL(target, source);
    return trustExternalUrl(resolved.toString(), {
      ...options,
      allowedHosts: options.allowedHosts ?? [source.hostname]
    });
  } catch {
    return failure("invalid", "Redirect target cannot be parsed.");
  }
};

export const truncateProviderText = (
  value: string,
  options: ProviderTextLimitOptions = {}
): string => {
  const maxLength = options.maxLength ?? defaultProviderTextMaxLength;
  const suffix = options.suffix ?? defaultProviderTextSuffix;

  if (value.length <= maxLength) {
    return value;
  }

  if (maxLength <= 0) {
    return "";
  }

  if (maxLength <= suffix.length) {
    return suffix.slice(0, maxLength);
  }

  return `${value.slice(0, maxLength - suffix.length)}${suffix}`;
};

export const isJsonContentType = (contentType: string | null | undefined): boolean => {
  if (!contentType) {
    return true;
  }

  const mediaType = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  return mediaType === "application/json" || mediaType.endsWith("+json");
};

const failure = (
  reason: UrlTrustFailureReason,
  message: string
): Extract<TrustedExternalUrlResult, { ok: false }> => ({
  ok: false,
  reason,
  message
});

const hostMatches = (host: string, allowedHosts: readonly string[]): boolean => {
  const normalizedHost = host.toLowerCase();
  return allowedHosts.some((allowedHost) => {
    const normalizedAllowedHost = allowedHost.toLowerCase();
    if (normalizedAllowedHost.startsWith("*.")) {
      const suffix = normalizedAllowedHost.slice(1);
      return normalizedHost.endsWith(suffix) && normalizedHost.length > suffix.length;
    }

    return normalizedHost === normalizedAllowedHost;
  });
};

const isLocalhost = (host: string): boolean => {
  const normalized = normalizeHost(host);
  return (
    normalized === "localhost" ||
    normalized.endsWith(".localhost") ||
    normalized === "127.0.0.1" ||
    normalized === "::1"
  );
};

const isPrivateNetworkHost = (host: string): boolean => {
  const normalized = normalizeHost(host);
  if (isLocalhost(normalized)) {
    return true;
  }

  if (normalized === "0.0.0.0") {
    return true;
  }

  if (normalized.startsWith("fc") || normalized.startsWith("fd") || normalized.startsWith("fe80")) {
    return true;
  }

  const mappedIpv4Address = ipv4AddressFromMappedIpv6(normalized);
  if (mappedIpv4Address) {
    return isPrivateIpv4Address(mappedIpv4Address);
  }

  return isPrivateIpv4Address(normalized);
};

const isPrivateIpv4Address = (host: string): boolean => {
  const octets = ipv4Octets(host);
  if (!octets) {
    return false;
  }

  const [first, second, third, fourth] = octets;
  return (
    (first === 0 && second === 0 && third === 0 && fourth === 0) ||
    first === 10 ||
    first === 127 ||
    (first === 100 && second >= 64 && second <= 127) ||
    (first === 169 && second === 254) ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168)
  );
};

const ipv4Octets = (host: string): readonly [number, number, number, number] | null => {
  const octets = host.split(".").map((part) => Number(part));
  if (
    octets.length !== 4 ||
    octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)
  ) {
    return null;
  }

  return octets as [number, number, number, number];
};

const ipv4AddressFromMappedIpv6 = (host: string): string | null => {
  const match = host.match(/^(?:::ffff:|0:0:0:0:0:ffff:)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
  if (!match) {
    return null;
  }

  const high = parseIpv6Hextet(match[1]);
  const low = parseIpv6Hextet(match[2]);
  if (high === null || low === null) {
    return null;
  }

  return [high >> 8, high & 0xff, low >> 8, low & 0xff].join(".");
};

const parseIpv6Hextet = (value: string | undefined): number | null => {
  if (!value || !/^[0-9a-f]{1,4}$/i.test(value)) {
    return null;
  }

  const parsed = Number.parseInt(value, 16);
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= 0xffff ? parsed : null;
};

const normalizeHost = (host: string): string => host.toLowerCase().replace(/^\[|\]$/g, "");
