import { trustExternalUrl } from "@core/security/TrustedContent";

type StagingUrlResult =
  | {
      readonly ok: true;
      readonly value: string;
    }
  | {
      readonly ok: false;
      readonly errors: readonly string[];
    };

export const StagingUrl = {
  create(value: string): StagingUrlResult {
    const normalized = value.trim();
    const errors: string[] = [];

    if (!normalized) {
      errors.push("Staging URL is required.");
      return { ok: false, errors };
    }

    const trusted = trustExternalUrl(normalized, { allowLocalhostHttp: true });
    if (!trusted.ok) {
      errors.push(stagingUrlErrorMessage(trusted.reason));
    }

    return errors.length > 0 ? { ok: false, errors } : { ok: true, value: normalized };
  },
  assert(value: string): string {
    const result = this.create(value);
    if (result.ok) return result.value;
    throw new Error(result.errors.join(" "));
  }
} as const;

const stagingUrlErrorMessage = (reason: string): string => {
  if (reason === "invalid") {
    return "Staging URL must be a valid URL.";
  }

  if (reason === "non-https") {
    return "Staging URL must use HTTPS unless it is localhost development.";
  }

  if (reason === "private-address") {
    return "Staging URL must not target private network addresses except localhost development.";
  }

  return "Staging URL must use HTTP or HTTPS.";
};
