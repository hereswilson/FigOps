import { describe, expect, it } from "vitest";
import { InMemoryVisualQaRepository, LoadQaTargetHandler, StagingUrl } from "@modules/visual-qa";

describe("visual-qa domain value objects", () => {
  it("normalizes staging URLs and rejects unsupported schemes", () => {
    expect(StagingUrl.create(" https://staging.example.test/checkout/ ")).toEqual({
      ok: true,
      value: "https://staging.example.test/checkout/"
    });
    expect(StagingUrl.create("ftp://staging.example.test")).toEqual({
      ok: false,
      errors: ["Staging URL must use HTTP or HTTPS."]
    });
    expect(StagingUrl.create("javascript:alert(1)")).toEqual({
      ok: false,
      errors: ["Staging URL must use HTTP or HTTPS."]
    });
  });

  it("prevents invalid QA targets from reaching repositories", async () => {
    await expect(
      new LoadQaTargetHandler(new InMemoryVisualQaRepository()).handle({
        type: "visualQa.loadTarget",
        url: "javascript:alert(1)"
      })
    ).rejects.toThrow("Staging URL must use HTTP or HTTPS.");
  });
});
