import { describe, expect, it, vi } from "vitest";
import {
  AppError,
  deserializeAppError,
  isAppError,
  redactSensitiveText,
  serializeAppError,
  toAppError
} from "@core/errors/AppError";

describe("AppError", () => {
  it("normalizes unknown failures into a redacted structured app error", () => {
    vi.spyOn(Date, "now").mockReturnValue(42);
    vi.spyOn(Math, "random").mockReturnValue(0.25);

    const error = toAppError(
      new Error(
        "Authorization: Bearer secret-token access_token=abc123 https://example.test/path?token=pat123"
      ),
      {
        operation: "settings.save",
        provider: "Azure DevOps",
        slice: "settings-management"
      }
    );

    expect(isAppError(error)).toBe(true);
    expect(error).toMatchObject({
      code: "core.unexpected_error",
      message:
        "Authorization: Bearer [redacted] access_token=[redacted] https://example.test/path?token=[redacted]",
      operation: "settings.save",
      provider: "Azure DevOps",
      severity: "error",
      slice: "settings-management"
    });
    expect(error.correlationId).toMatch(/^error_[0-9a-z]+$/);
    expect(error.message).not.toContain("secret-token");
    expect(error.message).not.toContain("abc123");
    expect(error.message).not.toContain("pat123");

    vi.restoreAllMocks();
  });

  it("serializes only the safe envelope and deserializes back to an AppError", () => {
    const appError = new AppError({
      cause: new Error("stack with token=secret"),
      code: "task-management.item_not_found",
      correlationId: "corr-1",
      message: "Item token=secret was not found.",
      operation: "task.fetch",
      provider: "Jira",
      severity: "warning",
      slice: "task-management"
    });

    const serialized = serializeAppError(appError);

    expect(serialized).toEqual({
      code: "task-management.item_not_found",
      correlationId: "corr-1",
      message: "Item token=[redacted] was not found.",
      operation: "task.fetch",
      provider: "Jira",
      severity: "warning",
      slice: "task-management"
    });
    expect(serialized).not.toHaveProperty("cause");
    expect(serialized).not.toHaveProperty("stack");

    expect(deserializeAppError(serialized)).toMatchObject({
      code: "task-management.item_not_found",
      message: "Item token=[redacted] was not found.",
      correlationId: "corr-1"
    });
  });

  it("redacts common token, credential, and secret URL shapes", () => {
    expect(
      redactSensitiveText(
        'apiToken: "aaa" password=bbb client_secret=ccc https://u:pass@example.test?sig=ddd&safe=ok'
      )
    ).toBe(
      'apiToken: "[redacted]" password=[redacted] client_secret=[redacted] https://u:[redacted]@example.test?sig=[redacted]&safe=ok'
    );
  });
});
