import {
  serializeAppError,
  toAppError,
  type AppErrorSlice,
  type SerializedAppError
} from "@core/errors/AppError";

export const FIGOPS_APP_ERROR_EVENT = "figops:app-error";

export interface AppErrorEventDetail {
  readonly error: SerializedAppError;
}

export const publishAppError = (
  error: unknown,
  context: {
    readonly operation: string;
    readonly slice?: AppErrorSlice;
  }
): void => {
  if (typeof window === "undefined") {
    return;
  }

  window.dispatchEvent(
    new CustomEvent<AppErrorEventDetail>(FIGOPS_APP_ERROR_EVENT, {
      detail: {
        error: serializeAppError(
          toAppError(error, {
            operation: context.operation,
            slice: context.slice ?? "app"
          })
        )
      }
    })
  );
};

export const operationFromQueryKey = (
  prefix: "query" | "mutation",
  queryKey: readonly unknown[] | undefined
): string => {
  const firstKey = queryKey?.[0];
  return `${prefix}.${safeOperationKey(firstKey)}`;
};

const maxOperationKeyLength = 64;

const safeOperationKey = (value: unknown): string => {
  if (typeof value !== "string" || value.length === 0) {
    return "unknown";
  }

  const safeKey = value
    .replace(/https?:\/\/\S+/gi, "url")
    .replace(/\b(?:token|pat|password|secret|apiKey|api_token)=\S+/gi, "$1=[redacted]")
    .replace(/[^a-zA-Z0-9:_-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  return safeKey.length > 0
    ? safeKey.slice(0, maxOperationKeyLength)
    : "unknown";
};
