import {
  defaultProviderRequestOptions,
  type EffectJsonRequestOptions
} from "@core/http/EffectProviderHttp";
import { describe, expect, it } from "vitest";

describe("provider request policy", () => {
  it("centralizes plugin-safe retry and timeout defaults for provider adapters", () => {
    expect(defaultProviderRequestOptions).toEqual({
      retryTransientFailures: 1,
      timeoutMs: 10_000
    });
  });

  it("can be composed with provider-specific request options without losing overrides", () => {
    const options: EffectJsonRequestOptions = {
      ...defaultProviderRequestOptions,
      body: [{ op: "add", path: "/fields/System.Tags", value: "figops" }],
      headers: {
        "Content-Type": "application/json-patch+json"
      },
      method: "PATCH",
      timeoutMs: 2_000
    };

    expect(options).toMatchObject({
      retryTransientFailures: 1,
      timeoutMs: 2_000,
      method: "PATCH",
      headers: {
        "Content-Type": "application/json-patch+json"
      }
    });
  });
});
