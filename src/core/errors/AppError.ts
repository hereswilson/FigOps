import { createTraceId } from "@core/ids/TraceIds";

export type AppErrorSeverity = "info" | "warning" | "error" | "fatal";

export type AppErrorSlice =
  | "app"
  | "core"
  | "settings-management"
  | "task-management"
  | "code-generation"
  | "visual-qa"
  | "implementation-intake";

export interface AppErrorContext {
  readonly code?: string;
  readonly severity?: AppErrorSeverity;
  readonly slice?: AppErrorSlice;
  readonly operation?: string;
  readonly provider?: string;
  readonly correlationId?: string;
}

export interface SerializedAppError {
  readonly code: string;
  readonly message: string;
  readonly severity: AppErrorSeverity;
  readonly slice: AppErrorSlice;
  readonly operation: string;
  readonly provider?: string;
  readonly correlationId: string;
}

export interface AppErrorOptions extends AppErrorContext {
  readonly code: string;
  readonly message: string;
  readonly severity: AppErrorSeverity;
  readonly slice: AppErrorSlice;
  readonly operation: string;
  readonly cause?: unknown;
}

const REDACTED = "[redacted]";
const DEFAULT_CODE = "core.unexpected_error";
const DEFAULT_OPERATION = "unknown";

export class AppError extends Error {
  readonly code: string;
  readonly severity: AppErrorSeverity;
  readonly slice: AppErrorSlice;
  readonly operation: string;
  readonly provider?: string;
  readonly correlationId: string;
  readonly cause?: unknown;

  constructor(options: AppErrorOptions) {
    super(redactSensitiveText(options.message));
    this.name = "AppError";
    this.code = options.code;
    this.severity = options.severity;
    this.slice = options.slice;
    this.operation = options.operation;
    this.provider = options.provider;
    this.correlationId = options.correlationId ?? createCorrelationId();
    this.cause = options.cause;
  }
}

export const isAppError = (value: unknown): value is AppError => value instanceof AppError;

export const toAppError = (error: unknown, context: AppErrorContext = {}): AppError => {
  if (isAppError(error)) {
    return error;
  }

  const provider = context.provider ?? getStringProperty(error, "provider");
  const knownCode = getKnownErrorCode(error);
  const message = error instanceof Error ? error.message : stringifyUnknownError(error);

  return new AppError({
    cause: error,
    code: context.code ?? knownCode ?? DEFAULT_CODE,
    correlationId: context.correlationId,
    message,
    operation: context.operation ?? DEFAULT_OPERATION,
    provider,
    severity: context.severity ?? getSeverityForError(error),
    slice: context.slice ?? "core"
  });
};

export const serializeAppError = (error: AppError): SerializedAppError => ({
  code: error.code,
  correlationId: error.correlationId,
  message: redactSensitiveText(error.message),
  operation: error.operation,
  ...(error.provider ? { provider: redactSensitiveText(error.provider) } : {}),
  severity: error.severity,
  slice: error.slice
});

export const deserializeAppError = (error: unknown): AppError => {
  if (isSerializedAppError(error)) {
    return new AppError({
      code: error.code,
      correlationId: error.correlationId,
      message: error.message,
      operation: error.operation,
      provider: error.provider,
      severity: error.severity,
      slice: error.slice
    });
  }

  return toAppError(error, {
    code: "core.plugin_bridge.invalid_error_envelope",
    operation: "pluginBridge.deserialize",
    slice: "core"
  });
};

export const redactSensitiveText = (value: string): string => {
  return value
    .replace(
      /(Authorization\s*:\s*)(Bearer|Basic|token)\s+[A-Za-z0-9._~+/=-]+/gi,
      `$1$2 ${REDACTED}`
    )
    .replace(/\b(Bearer)\s+[A-Za-z0-9._~+/=-]+/gi, `$1 ${REDACTED}`)
    .replace(/(https?:\/\/)([^/:@\s]+):([^/@\s]+)@/gi, `$1$2:${REDACTED}@`)
    .replace(
      /\b(?:github_pat_[A-Za-z0-9_]+|gh[pousr]_[A-Za-z0-9_]+|glpat-[A-Za-z0-9_-]+|bbt_[A-Za-z0-9_-]+)\b/g,
      REDACTED
    )
    .replace(
      /([?&](?:api[_-]?key|apikey|apiToken|access[_-]?token|refresh[_-]?token|token|pat|password|client[_-]?secret|signature|sig|code)=)[^&#\s]+/gi,
      `$1${REDACTED}`
    )
    .replace(
      /((?:["']?\b(?:api[_-]?key|apikey|apiToken|access[_-]?token|refresh[_-]?token|token|pat|password|client[_-]?secret|signature|sig|code)\b["']?\s*[:=]\s*["']?))([^"',\s&}]+)(["']?)/gi,
      `$1${REDACTED}$3`
    );
};

const createCorrelationId = (): string => createTraceId("error");

const getKnownErrorCode = (error: unknown): string | undefined => {
  const name = getStringProperty(error, "name");
  const kind = getStringProperty(error, "kind");

  if (name === "ProviderHttpError" && kind) {
    return `infrastructure.provider.${kind}`;
  }

  return undefined;
};

const getSeverityForError = (error: unknown): AppErrorSeverity => {
  const kind = getStringProperty(error, "kind");
  if (kind === "not-found" || kind === "rate-limit") {
    return "warning";
  }

  return "error";
};

const getStringProperty = (value: unknown, property: string): string | undefined => {
  if (typeof value !== "object" || value === null || !(property in value)) {
    return undefined;
  }

  const maybeValue = (value as Record<string, unknown>)[property];
  return typeof maybeValue === "string" ? maybeValue : undefined;
};

const stringifyUnknownError = (error: unknown): string => {
  if (typeof error === "string") {
    return error;
  }

  if (typeof error === "number" || typeof error === "boolean" || error === null) {
    return String(error);
  }

  return "Unexpected application error.";
};

const isSerializedAppError = (value: unknown): value is SerializedAppError => {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const error = value as Partial<SerializedAppError>;
  return (
    typeof error.code === "string" &&
    typeof error.message === "string" &&
    isAppErrorSeverity(error.severity) &&
    isAppErrorSlice(error.slice) &&
    typeof error.operation === "string" &&
    typeof error.correlationId === "string" &&
    (error.provider === undefined || typeof error.provider === "string")
  );
};

const isAppErrorSeverity = (value: unknown): value is AppErrorSeverity =>
  value === "info" || value === "warning" || value === "error" || value === "fatal";

const isAppErrorSlice = (value: unknown): value is AppErrorSlice =>
  value === "app" ||
  value === "core" ||
  value === "settings-management" ||
  value === "task-management" ||
  value === "code-generation" ||
  value === "visual-qa" ||
  value === "implementation-intake";
