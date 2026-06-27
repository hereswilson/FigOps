
import {
  trustedProviderLinks,
  trustedProviderText,
  trustedShortProviderText
} from "./ProviderContentTrust";

export const escapeAirtableFormulaString = (value: string): string => value.replace(/'/g, "\\'");

export const emptyToUndefined = (value: string): string | undefined => {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
};

export const encodePathSegment = (value: string): string => encodeURIComponent(value);

export const trustedNextLink = (
  value: string | undefined,
  options: { readonly allowedHosts: readonly string[]; readonly providerName: string }
): string | undefined => trustedProviderLinks([value], options)[0];

export const trustedOptionalShortText = (value: string | undefined): string | undefined =>
  value === undefined ? undefined : trustedShortProviderText(value);

export const trustedOptionalProviderText = (value: string | undefined): string | undefined =>
  value === undefined ? undefined : trustedProviderText(value);

export const configuredHost = (value: string): string => {
  try {
    return new URL(value).hostname;
  } catch {
    return "";
  }
};
