import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { platformSetupGuides } from "@core/platform/PlatformSetupGuide";

describe("Figma runtime readiness", () => {
  it("keeps the plugin manifest aligned with Figma runtime requirements", () => {
    const manifest = JSON.parse(readFileSync("manifest.json", "utf8")) as {
      readonly main: string;
      readonly ui: string;
      readonly editorType: readonly string[];
      readonly capabilities: readonly string[];
      readonly documentAccess: string;
      readonly networkAccess: {
        readonly allowedDomains: readonly string[];
        readonly devAllowedDomains: readonly string[];
        readonly reasoning: string;
      };
      readonly codegenLanguages: readonly { readonly label: string; readonly value: string }[];
    };

    expect(manifest.main).toBe("plugin.js");
    expect(manifest.ui).toBe("ui.html");
    expect(manifest.editorType).toEqual(expect.arrayContaining(["figma", "dev"]));
    expect(manifest.capabilities).toContain("codegen");
    expect(manifest.documentAccess).toBe("dynamic-page");
    expect(manifest.networkAccess.reasoning).toMatch(/enterprise systems/i);
    expect(manifest.networkAccess.allowedDomains).toEqual(
      expect.arrayContaining([
        "https://dev.azure.com",
        "https://*.atlassian.net",
        "https://api.github.com",
        "https://gitlab.com",
        "https://api.bitbucket.org",
        "https://api.linear.app",
        "https://app.asana.com",
        "https://api.monday.com",
        "https://api.trello.com",
        "https://api.clickup.com",
        "https://api.notion.com",
        "https://www.wrike.com",
        "https://3.basecampapi.com",
        "https://api.zenhub.com",
        "https://api.app.shortcut.com",
        "https://api.height.app",
        "https://*.youtrack.cloud",
        "https://api.productboard.com",
        "https://*.aha.io",
        "https://*.service-now.com",
        "https://*.jiraalign.com",
        "https://rally1.rallydev.com",
        "https://*.tpondemand.com",
        "https://graph.microsoft.com",
        "https://api.airtable.com",
        "https://api.smartsheet.com",
        "https://coda.io",
        "https://api.figops.dev"
      ])
    );
    expect(
      manifest.networkAccess.allowedDomains.every((domain) =>
        /^(https|wss):\/\//.test(domain)
      )
    ).toBe(true);
    expect(manifest.networkAccess.allowedDomains.filter((domain) => domain.startsWith("wss://"))).toEqual([
      "wss://api.figops.dev"
    ]);
    expect(manifest.networkAccess.devAllowedDomains).toEqual(
      expect.arrayContaining([
        "http://localhost:3000",
        "http://localhost:8787",
        "ws://localhost:8787",
        "http://localhost:5000",
        "https://localhost:5001"
      ])
    );
    expect(manifest.codegenLanguages.map((language) => language.label)).toEqual(
      expect.arrayContaining(["Razor", "TSX"])
    );
  });

  it("allows every cataloged cloud provider domain from setup guidance", () => {
    const manifest = JSON.parse(readFileSync("manifest.json", "utf8")) as {
      readonly networkAccess: {
        readonly allowedDomains: readonly string[];
      };
    };
    const cloudDomains = Object.values(platformSetupGuides)
      .map((guide) => guide.manifestDomain)
      .filter((domain): domain is string => Boolean(domain && !domain.includes("company.test")));
    const requiredCloudDomains = [...new Set(cloudDomains)].sort();

    expect(manifest.networkAccess.allowedDomains).toEqual(
      expect.arrayContaining(requiredCloudDomains)
    );
  });

  it("documents manual Figma import checks that unit tests cannot cover", () => {
    const checklist = readFileSync("docs/manual-figma-runtime-verification.md", "utf8");

    expect(checklist).toContain("# Manual Figma Runtime Verification Checklist");
    expect(checklist).toContain("## Automated Preflight");
    expect(checklist).toContain("## Import and Boot");
    expect(checklist).toContain("## Canvas and Dev Mode");
    expect(checklist).toContain("## External Integrations");
    expect(checklist).toContain("- [ ] Run `pnpm figma:preflight`");
    expect(checklist).toContain("- [ ] Import `dist/manifest.json`");
    expect(checklist).toContain("- [ ] Record the Figma Desktop version");
    expect(checklist).toContain("- [ ] Confirm Dev Mode codegen renders Razor and TSX snippets");
  });
});
