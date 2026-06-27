import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, normalize, relative, resolve, sep } from "node:path";

const projectRoot = process.cwd();
const modulesRoot = join(projectRoot, "src", "modules");
const internalLayers = new Set(["Domain", "Application", "Infrastructure", "UI"]);
const sourceFiles = collectFiles(modulesRoot).filter((file) => /\.(ts|tsx)$/.test(file));
const violations = [];

for (const file of sourceFiles) {
  const currentModule = relative(modulesRoot, file).split(/[\\/]/)[0];
  const source = readFileSync(file, "utf8");
  const imports = [...source.matchAll(/(?:import|export)\s+(?:[^'"]+\s+from\s+)?["']([^"']+)["']/g)];

  for (const match of imports) {
    const specifier = match[1];
    const target = resolveModuleSpecifier(file, specifier);
    if (!target) {
      continue;
    }

    const parts = relative(modulesRoot, target).split(/[\\/]/);
    const targetModule = parts[0];
    const targetLayer = parts[1];
    if (targetModule !== currentModule && targetLayer !== "PublicAPI") {
      violations.push(
        `${relative(projectRoot, file)} imports ${specifier}; cross-slice imports must use PublicAPI.`
      );
    }
    if (targetModule !== currentModule && internalLayers.has(targetLayer)) {
      violations.push(
        `${relative(projectRoot, file)} imports ${specifier}; ${targetLayer} is internal to ${targetModule}.`
      );
    }
  }
}

if (violations.length > 0) {
  console.error(violations.join("\n"));
  process.exit(1);
}

function collectFiles(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    return statSync(path).isDirectory() ? collectFiles(path) : [path];
  });
}

function resolveModuleSpecifier(file, specifier) {
  if (specifier.startsWith("@modules/")) {
    const [, moduleName, ...rest] = specifier.split("/");
    return join(modulesRoot, moduleName, ...rest);
  }

  if (!specifier.startsWith(".")) {
    return null;
  }

  const resolved = normalize(resolve(dirname(file), specifier));
  return resolved.startsWith(`${normalize(modulesRoot)}${sep}`) ? resolved : null;
}
