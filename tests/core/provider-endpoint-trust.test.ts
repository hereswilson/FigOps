import {
  dynamicAllowedHosts,
  trustedProviderBaseUrl
} from "@core/platform/ProviderEndpointTrust";
import { describe, expect, it } from "vitest";

describe("provider endpoint trust", () => {
  it("normalizes trusted provider base URLs without trailing slashes", () => {
    expect(
      trustedProviderBaseUrl("https://github.company.test/api/v3/", {
        allowedHosts: ["github.company.test"],
        defaultBaseUrl: "https://api.github.com",
        providerName: "GitHub"
      })
    ).toBe("https://github.company.test/api/v3");
  });

  it("rejects credentialed, private, non-HTTPS, and unexpected provider hosts", () => {
    const policy = {
      allowedHosts: ["api.github.com"],
      defaultBaseUrl: "https://api.github.com",
      providerName: "GitHub"
    };

    expect(() => trustedProviderBaseUrl("https://token@api.github.com", policy)).toThrow(
      "GitHub base URL is not trusted."
    );
    expect(() => trustedProviderBaseUrl("http://api.github.com", policy)).toThrow(
      "GitHub base URL is not trusted."
    );
    expect(() => trustedProviderBaseUrl("https://192.168.1.20/api/v3", policy)).toThrow(
      "GitHub base URL is not trusted."
    );
    expect(() => trustedProviderBaseUrl("https://api.github.example.test", policy)).toThrow(
      "GitHub base URL is not trusted."
    );
  });

  it("derives dynamic host allowlists from configured enterprise URLs", () => {
    expect(dynamicAllowedHosts("https://github.company.test/api/v3")).toEqual([
      "github.company.test"
    ]);
    expect(dynamicAllowedHosts("not-a-url")).toEqual([]);
  });
});
