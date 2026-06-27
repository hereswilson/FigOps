import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const sourceRoot = join(process.cwd(), "src");
const modulesRoot = join(sourceRoot, "modules");

describe("Effect architecture standard", () => {
  it("documents Effect as an Application/Infrastructure runtime with friendly boundaries", () => {
    const standard = readFileSync(join(process.cwd(), "docs", "effect-architecture.md"), "utf8");
    const readme = readFileSync(join(process.cwd(), "README.md"), "utf8");

    expect(standard).toContain("Effect is not the domain model");
    expect(standard).toContain("| Application |");
    expect(standard).toContain("| Infrastructure |");
    expect(standard).toContain("Effect.runPromise");
    expect(standard).toContain("Do not convert simple deterministic functions");
    expect(readme).toContain("[effect-architecture.md](docs/effect-architecture.md)");
  });

  it("keeps Effect imports out of Domain, UI, and PublicAPI layers", () => {
    const forbiddenFiles = sourceFiles(modulesRoot)
      .filter((file) => isForbiddenEffectLayer(file))
      .filter((file) => readFileSync(file, "utf8").includes('from "effect"'))
      .map((file) => relative(process.cwd(), file));

    expect(forbiddenFiles).toEqual([]);
  });

  it("allows Effect in Application orchestration and Infrastructure services", () => {
    const applicationEffectFiles = sourceFiles(modulesRoot)
      .filter((file) => layerFor(file) === "Application")
      .filter((file) => readFileSync(file, "utf8").includes('from "effect"'))
      .map((file) => relative(process.cwd(), file).replaceAll("\\", "/"));
    const providerTransport = readFileSync(
      join(sourceRoot, "core", "http", "EffectProviderHttp.ts"),
      "utf8"
    );

    expect(applicationEffectFiles).toContain(
      "src/modules/settings-management/Application/SettingsHandlers.ts"
    );
    expect(providerTransport).toContain("Context.Tag(\"figops/EffectProviderHttp\")");
    expect(providerTransport).toContain("Layer.succeed");
  });
});

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    return statSync(path).isDirectory()
      ? sourceFiles(path)
      : /\.(ts|tsx)$/.test(path)
        ? [path]
        : [];
  });

const isForbiddenEffectLayer = (file: string): boolean => {
  const layer = layerFor(file);
  return layer === "Domain" || layer === "UI" || layer === "PublicAPI";
};

const layerFor = (file: string): string | undefined => {
  const parts = file.split(sep);
  const modulesIndex = parts.indexOf("modules");
  return modulesIndex >= 0 ? parts[modulesIndex + 2] : undefined;
};
