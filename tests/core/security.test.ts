import { describe, expect, it } from "vitest";
import {
  safeExternalHref,
  trustExternalUrl,
  truncateProviderText,
  trustedRedirectTarget
} from "@core/security/TrustedContent";

describe("core security trust policy", () => {
  it("rejects script, local file, remote plain-http, and credentialed external URLs", () => {
    const hostileUrls = [
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "file:///C:/Users/Wilson/token.txt",
      "blob:https://example.test/id",
      "http://evil.example.test/path",
      "https://token:secret@example.test/path"
    ];

    hostileUrls.forEach((url) => {
      expect(trustExternalUrl(url).ok).toBe(false);
      expect(safeExternalHref(url)).toBeNull();
    });
  });

  it("allows HTTPS, anchors, mailto links, and explicit localhost development URLs", () => {
    expect(safeExternalHref("https://example.test/spec")).toBe("https://example.test/spec");
    expect(safeExternalHref("#acceptance-criteria", { allowAnchor: true })).toBe(
      "#acceptance-criteria"
    );
    expect(safeExternalHref("mailto:pm@example.test", { allowMailto: true })).toBe(
      "mailto:pm@example.test"
    );
    expect(safeExternalHref("http://localhost:5173/status", { allowLocalhostHttp: true })).toBe(
      "http://localhost:5173/status"
    );
    expect(safeExternalHref("http://127.0.0.1:5173/status", { allowLocalhostHttp: true })).toBe(
      "http://127.0.0.1:5173/status"
    );
  });

  it("can enforce exact and wildcard host allowlists for provider-owned URLs", () => {
    expect(
      safeExternalHref("https://api.github.com/repos/figops/app", {
        allowedHosts: ["api.github.com", "*.ghe.company.test"]
      })
    ).toBe("https://api.github.com/repos/figops/app");
    expect(
      safeExternalHref("https://tenant.ghe.company.test/api/v3/repos/figops/app", {
        allowedHosts: ["api.github.com", "*.ghe.company.test"]
      })
    ).toBe("https://tenant.ghe.company.test/api/v3/repos/figops/app");
    expect(
      trustExternalUrl("https://evil.example.test/repos/figops/app", {
        allowedHosts: ["api.github.com", "*.ghe.company.test"]
      })
    ).toMatchObject({ ok: false, reason: "untrusted-host" });
  });

  it("detects suspicious redirects before diagnostics follow or bless them", () => {
    expect(
      trustedRedirectTarget("https://docs.github.com/rest", "/rest/issues", {
        allowedHosts: ["docs.github.com"]
      })
    ).toMatchObject({
      ok: true,
      url: "https://docs.github.com/rest/issues"
    });
    expect(
      trustedRedirectTarget("https://docs.github.com/rest", "https://evil.example.test/phish", {
        allowedHosts: ["docs.github.com"]
      })
    ).toMatchObject({ ok: false, reason: "untrusted-host" });
    expect(
      trustedRedirectTarget("https://docs.github.com/rest", "javascript:alert(1)", {
        allowedHosts: ["docs.github.com"]
      })
    ).toMatchObject({ ok: false, reason: "unsupported-protocol" });
  });

  it("caps oversized provider text while preserving a visible truncation signal", () => {
    const capped = truncateProviderText("A".repeat(64), { maxLength: 20 });

    expect(capped.length).toBeLessThanOrEqual(20);
    expect(capped).toContain("[truncated]");
  });
});
