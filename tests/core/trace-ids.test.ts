import { afterEach, describe, expect, it, vi } from "vitest";
import { createTraceId } from "@core/ids/TraceIds";

afterEach(() => {
  vi.doUnmock("typeid-js");
  vi.resetModules();
  vi.restoreAllMocks();
});

describe("trace IDs", () => {
  it("creates prefixed TypeIDs for cross-boundary diagnostics", () => {
    expect(createTraceId("error")).toMatch(/^error_[0-9a-z]+$/);
    expect(createTraceId("bridge")).toMatch(/^bridge_[0-9a-z]+$/);
    expect(createTraceId("outbox")).toMatch(/^outbox_[0-9a-z]+$/);
    expect(createTraceId("correlation")).toMatch(/^correlation_[0-9a-z]+$/);
    expect(createTraceId("taskaction")).toMatch(/^taskaction_[0-9a-z]+$/);
  });

  it("falls back to a trace-only ID when Figma lacks web crypto", async () => {
    vi.resetModules();
    vi.doMock("typeid-js", () => ({
      typeid: () => {
        throw new Error(
          "crypto.getRandomValues() not supported. See https://github.com/uuidjs/uuid#getrandomvalues-not-supported",
        );
      },
    }));
    vi.spyOn(Date, "now").mockReturnValue(42);
    vi.spyOn(Math, "random").mockReturnValue(0.25);

    const { createTraceId: createFallbackTraceId } = await import("@core/ids/TraceIds");

    expect(createFallbackTraceId("bridge")).toMatch(/^bridge_161[0-9a-z]+$/);
  });
});
