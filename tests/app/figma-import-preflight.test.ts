import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("Figma import preflight", () => {
  it("passes a packaged plugin manifest when all import assets are present", () => {
    const workspace = mkdtempSync(join(tmpdir(), "figops-preflight-"));
    const dist = join(workspace, "dist");
    mkdirSync(dist, { recursive: true });

    try {
      writeFixtureManifest(dist, validManifest());
      writeFileSync(join(dist, "plugin.js"), "figma.showUI(__html__);", "utf8");
      writeFileSync(
        join(dist, "ui.html"),
        "<!doctype html><html><head><style>body{margin:0}</style></head><body><main id=\"root\"></main><script type=\"module\">console.log('FigOps UI');</script></body></html>",
        "utf8"
      );

      const result = runPreflight(dist);

      expect(result.status).toBe(0);
      expect(result.stdout).toContain("Figma import preflight passed");
    } finally {
      rmSync(workspace, { force: true, recursive: true });
    }
  });

  it("fails before Figma import when built assets or manifest security gates are unsafe", () => {
    const workspace = mkdtempSync(join(tmpdir(), "figops-preflight-"));
    const dist = join(workspace, "dist");
    mkdirSync(dist, { recursive: true });

    try {
      writeFixtureManifest(dist, {
        ...validManifest(),
        networkAccess: {
          allowedDomains: ["*"],
          reasoning: "This intentionally unsafe fixture should fail."
        }
      });
      writeFileSync(
        join(dist, "ui.html"),
        '<!doctype html><script type="module" src="http://localhost:5173/src/app/index.tsx"></script>',
        "utf8"
      );

      const result = runPreflight(dist);
      const output = `${result.stdout}\n${result.stderr}`;

      expect(result.status).toBe(1);
      expect(output).toContain("Missing manifest main asset");
      expect(output).toContain("UI HTML must not reference Vite dev-server URLs");
      expect(output).toContain("UI HTML must inline built scripts for Figma showUI");
      expect(output).toContain('manifest.networkAccess.allowedDomains must not include "*"');
    } finally {
      rmSync(workspace, { force: true, recursive: true });
    }
  });

  it("allows wildcard network domains only under an explicit controlled internal pilot profile", () => {
    const workspace = mkdtempSync(join(tmpdir(), "figops-preflight-"));
    const dist = join(workspace, "dist");
    mkdirSync(dist, { recursive: true });

    try {
      writeFixtureManifest(dist, {
        ...validManifest(),
        networkAccess: {
          allowedDomains: ["*"],
          devAllowedDomains: [],
          reasoning:
            "Controlled internal wildcard pilot for validating customer-specific manifest strategy before external release."
        }
      });
      writeFileSync(join(dist, "plugin.js"), "figma.showUI(__html__);", "utf8");
      writeFileSync(
        join(dist, "ui.html"),
        "<!doctype html><html><body><main id=\"root\"></main><script type=\"module\">console.log('FigOps UI');</script></body></html>",
        "utf8"
      );

      const defaultResult = runPreflight(dist);
      const pilotResult = runPreflight(dist, ["--profile", "internal-wildcard-pilot"]);
      const defaultOutput = `${defaultResult.stdout}\n${defaultResult.stderr}`;
      const pilotOutput = `${pilotResult.stdout}\n${pilotResult.stderr}`;

      expect(defaultResult.status).toBe(1);
      expect(defaultOutput).toContain('manifest.networkAccess.allowedDomains must not include "*"');
      expect(pilotResult.status).toBe(0);
      expect(pilotOutput).toContain("Warning: Internal wildcard pilot profile");
      expect(pilotOutput).toContain("Figma import preflight passed");
    } finally {
      rmSync(workspace, { force: true, recursive: true });
    }
  });

  it("rejects wildcard pilot manifests without controlled internal pilot reasoning", () => {
    const workspace = mkdtempSync(join(tmpdir(), "figops-preflight-"));
    const dist = join(workspace, "dist");
    mkdirSync(dist, { recursive: true });

    try {
      writeFixtureManifest(dist, {
        ...validManifest(),
        networkAccess: {
          allowedDomains: ["*"],
          devAllowedDomains: [],
          reasoning: "Need broad provider access."
        }
      });
      writeFileSync(join(dist, "plugin.js"), "figma.showUI(__html__);", "utf8");
      writeFileSync(
        join(dist, "ui.html"),
        "<!doctype html><html><body><main id=\"root\"></main><script type=\"module\">console.log('FigOps UI');</script></body></html>",
        "utf8"
      );

      const result = runPreflight(dist, ["--profile", "internal-wildcard-pilot"]);
      const output = `${result.stdout}\n${result.stderr}`;

      expect(result.status).toBe(1);
      expect(output).toContain(
        "manifest.networkAccess.allowedDomains wildcard requires controlled internal pilot reasoning"
      );
    } finally {
      rmSync(workspace, { force: true, recursive: true });
    }
  });

  it("fails before Figma import when localhost domains remain in release allowedDomains", () => {
    const workspace = mkdtempSync(join(tmpdir(), "figops-preflight-"));
    const dist = join(workspace, "dist");
    mkdirSync(dist, { recursive: true });

    try {
      writeFixtureManifest(dist, {
        ...validManifest(),
        networkAccess: {
          allowedDomains: ["https://dev.azure.com", "http://localhost:3000"],
          devAllowedDomains: [],
          reasoning: "This intentionally unsafe fixture should fail."
        }
      });
      writeFileSync(join(dist, "plugin.js"), "figma.showUI(__html__);", "utf8");
      writeFileSync(
        join(dist, "ui.html"),
        "<!doctype html><html><body><main id=\"root\"></main><script type=\"module\">console.log('FigOps UI');</script></body></html>",
        "utf8"
      );

      const result = runPreflight(dist);
      const output = `${result.stdout}\n${result.stderr}`;

      expect(result.status).toBe(1);
      expect(output).toContain(
        "manifest.networkAccess.allowedDomains must move local/development servers to devAllowedDomains"
      );
    } finally {
      rmSync(workspace, { force: true, recursive: true });
    }
  });

  it("allows exact websocket release domains and localhost websocket development domains", () => {
    const workspace = mkdtempSync(join(tmpdir(), "figops-preflight-"));
    const dist = join(workspace, "dist");
    mkdirSync(dist, { recursive: true });

    try {
      writeFixtureManifest(dist, {
        ...validManifest(),
        networkAccess: {
          allowedDomains: ["https://api.figops.dev", "wss://api.figops.dev"],
          devAllowedDomains: ["http://localhost:8787", "ws://localhost:8787"],
          reasoning: "FigOps connects to the optional backend API and realtime session endpoint."
        }
      });
      writeFileSync(join(dist, "plugin.js"), "figma.showUI(__html__);", "utf8");
      writeFileSync(
        join(dist, "ui.html"),
        "<!doctype html><html><body><main id=\"root\"></main><script type=\"module\">console.log('FigOps UI');</script></body></html>",
        "utf8"
      );

      const result = runPreflight(dist);

      expect(result.status).toBe(0);
      expect(result.stdout).toContain("Figma import preflight passed");
    } finally {
      rmSync(workspace, { force: true, recursive: true });
    }
  });

  it("fails before Figma import when insecure websocket domains are release-facing", () => {
    const workspace = mkdtempSync(join(tmpdir(), "figops-preflight-"));
    const dist = join(workspace, "dist");
    mkdirSync(dist, { recursive: true });

    try {
      writeFixtureManifest(dist, {
        ...validManifest(),
        networkAccess: {
          allowedDomains: ["ws://api.figops.dev"],
          devAllowedDomains: [],
          reasoning: "This intentionally unsafe fixture should fail."
        }
      });
      writeFileSync(join(dist, "plugin.js"), "figma.showUI(__html__);", "utf8");
      writeFileSync(
        join(dist, "ui.html"),
        "<!doctype html><html><body><main id=\"root\"></main><script type=\"module\">console.log('FigOps UI');</script></body></html>",
        "utf8"
      );

      const result = runPreflight(dist);
      const output = `${result.stdout}\n${result.stderr}`;

      expect(result.status).toBe(1);
      expect(output).toContain("manifest.networkAccess.allowedDomains must use https/wss except localhost development entries");
    } finally {
      rmSync(workspace, { force: true, recursive: true });
    }
  });

  it("fails before Figma import when packaged UI still references external build assets", () => {
    const workspace = mkdtempSync(join(tmpdir(), "figops-preflight-"));
    const dist = join(workspace, "dist");
    mkdirSync(dist, { recursive: true });

    try {
      writeFixtureManifest(dist, validManifest());
      writeFileSync(join(dist, "plugin.js"), "figma.showUI(__html__);", "utf8");
      writeFileSync(
        join(dist, "ui.html"),
        '<!doctype html><html><head><link rel="stylesheet" href="./assets/ui.css"></head><body><main id="root"></main><script type="module" src="./ui.js"></script></body></html>',
        "utf8"
      );

      const result = runPreflight(dist);
      const output = `${result.stdout}\n${result.stderr}`;

      expect(result.status).toBe(1);
      expect(output).toContain("UI HTML must inline built scripts for Figma showUI");
      expect(output).toContain("UI HTML must inline built stylesheets for Figma showUI");
      expect(output).toContain("UI HTML must include an inline built script tag");
    } finally {
      rmSync(workspace, { force: true, recursive: true });
    }
  });

  it("fails before Figma import when the plugin sandbox bundle fails Figma's parser check", () => {
    const workspace = mkdtempSync(join(tmpdir(), "figops-preflight-"));
    const dist = join(workspace, "dist");
    mkdirSync(dist, { recursive: true });

    try {
      writeFixtureManifest(dist, validManifest());
      writeFileSync(
        join(dist, "plugin.js"),
        "const name = figma.currentPage?.name ?? 'Page'; const node = { ...snapshotResizing(figma.currentPage) }; const count = 1n;",
        "utf8"
      );
      writeFileSync(
        join(dist, "ui.html"),
        "<!doctype html><html><body><main id=\"root\"></main><script type=\"module\">console.log('FigOps UI');</script></body></html>",
        "utf8"
      );

      const result = runPreflight(dist);
      const output = `${result.stdout}\n${result.stderr}`;

      expect(result.status).toBe(1);
      expect(output).toContain("Figma Desktop's Esprima 4.0.1 syntax check");
      expect(output).toContain("Unexpected token");
    } finally {
      rmSync(workspace, { force: true, recursive: true });
    }
  });

  it("catches Figma parser failures that regex syntax guards can miss", () => {
    const workspace = mkdtempSync(join(tmpdir(), "figops-preflight-"));
    const dist = join(workspace, "dist");
    mkdirSync(dist, { recursive: true });

    try {
      writeFixtureManifest(dist, validManifest());
      writeFileSync(
        join(dist, "plugin.js"),
        "try { figma.showUI(__html__); } catch { figma.closePlugin(); }",
        "utf8"
      );
      writeFileSync(
        join(dist, "ui.html"),
        "<!doctype html><html><body><main id=\"root\"></main><script type=\"module\">console.log('FigOps UI');</script></body></html>",
        "utf8"
      );

      const result = runPreflight(dist);
      const output = `${result.stdout}\n${result.stderr}`;

      expect(result.status).toBe(1);
      expect(output).toContain("Figma Desktop's Esprima 4.0.1 syntax check");
      expect(output).toContain("Unexpected token");
    } finally {
      rmSync(workspace, { force: true, recursive: true });
    }
  });

  it("allows minified conditional decimal expressions that Figma Desktop accepts", () => {
    const workspace = mkdtempSync(join(tmpdir(), "figops-preflight-"));
    const dist = join(workspace, "dist");
    mkdirSync(dist, { recursive: true });

    try {
      writeFixtureManifest(dist, validManifest());
      writeFileSync(
        join(dist, "plugin.js"),
        "const closest=true; const confidence=closest?.74:0; figma.showUI(__html__);",
        "utf8"
      );
      writeFileSync(
        join(dist, "ui.html"),
        "<!doctype html><html><body><main id=\"root\"></main><script type=\"module\">console.log('FigOps UI');</script></body></html>",
        "utf8"
      );

      const result = runPreflight(dist);

      expect(result.status).toBe(0);
      expect(result.stdout).toContain("Figma import preflight passed");
    } finally {
      rmSync(workspace, { force: true, recursive: true });
    }
  });
});

const runPreflight = (dist: string, args: readonly string[] = []) =>
  spawnSync(
    process.execPath,
    [join(process.cwd(), "scripts", "figma-import-preflight.mjs"), "--dist", dist, ...args],
    {
      encoding: "utf8"
    }
  );

const writeFixtureManifest = (dist: string, manifest: unknown): void => {
  writeFileSync(join(dist, "manifest.json"), JSON.stringify(manifest, null, 2), "utf8");
};

const validManifest = () => ({
  api: "1.0.0",
  capabilities: ["codegen"],
  codegenLanguages: [{ label: "Razor", value: "PLAINTEXT" }],
  documentAccess: "dynamic-page",
  editorType: ["figma", "dev"],
  id: "figops-test",
  main: "plugin.js",
  name: "FigOps",
  networkAccess: {
    allowedDomains: ["https://dev.azure.com"],
    devAllowedDomains: ["http://localhost:3000"],
    reasoning: "FigOps reads tracked work and local staging QA pages from configured systems."
  },
  parameterOnly: false,
  parameters: [
    {
      allowFreeform: true,
      key: "work-item",
      name: "Work item",
      optional: true
    }
  ],
  relaunchButtons: [{ command: "syncFigOps", name: "Sync FigOps" }],
  ui: "ui.html"
});
