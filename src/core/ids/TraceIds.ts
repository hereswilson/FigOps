import { typeid } from "typeid-js";

export type TraceIdPrefix =
  | "bridge"
  | "correlation"
  | "error"
  | "outbox"
  | "taskaction";

let fallbackSequence = 0;

export const createTraceId = (prefix: TraceIdPrefix): string => {
  try {
    return typeid(prefix).toString();
  } catch (error) {
    if (isMissingWebCrypto(error)) {
      return createFallbackTraceId(prefix);
    }

    throw error;
  }
};

const createFallbackTraceId = (prefix: TraceIdPrefix): string => {
  fallbackSequence = (fallbackSequence + 1) % Number.MAX_SAFE_INTEGER;

  const timestamp = Date.now().toString(36);
  const sequence = fallbackSequence.toString(36);
  const random = Math.random().toString(36).slice(2, 10);

  return `${prefix}_${timestamp}${sequence}${random}`;
};

const isMissingWebCrypto = (error: unknown): boolean =>
  error instanceof Error &&
  /crypto\.getRandomValues\(\) not supported/i.test(error.message);
