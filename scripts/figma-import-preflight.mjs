import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createContext, runInContext } from "node:vm";
import esprima from "esprima";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const workspaceRoot = resolve(scriptDir, "..");

const options = parseArgs(process.argv.slice(2));
const result = await runFigmaImportPreflight({
  distDir: options.distDir ?? join(workspaceRoot, "dist"),
  profile: options.profile ?? "release"
});

if (result.ok) {
  console.log(`Figma import preflight passed for ${result.distDir}`);
  if (result.warnings.length > 0) {
    result.warnings.forEach((warning) => console.warn(`Warning: ${warning}`));
  }
} else {
  console.error(`Figma import preflight failed for ${result.distDir}`);
  result.errors.forEach((error) => console.error(`- ${error}`));
  process.exitCode = 1;
}

export async function runFigmaImportPreflight({ distDir, profile = "release" }) {
  const resolvedDistDir = resolve(distDir);
  const errors = [];
  const warnings = [];
  const preflightProfile = normalizePreflightProfile(profile, errors);
  const manifestPath = join(resolvedDistDir, "manifest.json");
  const manifest = readManifest(manifestPath, errors);

  if (!manifest) {
    return {
      distDir: resolvedDistDir,
      errors,
      ok: false,
      warnings
    };
  }

  requireString(manifest.name, "manifest.name", errors);
  requireString(manifest.id, "manifest.id", errors);
  requireExactString(manifest.api, "1.0.0", "manifest.api", errors);
  requireExactString(manifest.documentAccess, "dynamic-page", "manifest.documentAccess", errors);

  const mainPath = requireString(manifest.main, "manifest.main", errors);
  const uiPath = requireString(manifest.ui, "manifest.ui", errors);
  requireArrayContaining(manifest.editorType, ["figma", "dev"], "manifest.editorType", errors);
  requireArrayContaining(manifest.capabilities, ["codegen"], "manifest.capabilities", errors);

  if (mainPath) {
    const absoluteMainPath = join(resolvedDistDir, mainPath);
    requireFile(absoluteMainPath, "Missing manifest main asset", errors);
    if (existsSync(absoluteMainPath)) {
      const pluginSource = readFileSync(absoluteMainPath, "utf8");
      assertFigmaSandboxCompatiblePluginJs(pluginSource, errors);
      await assertFigmaMainSandboxBoot(pluginSource, errors);
    }
  }

  if (uiPath) {
    const absoluteUiPath = join(resolvedDistDir, uiPath);
    requireFile(absoluteUiPath, "Missing manifest UI asset", errors);
    if (existsSync(absoluteUiPath)) {
      assertSafeUiHtml(readFileSync(absoluteUiPath, "utf8"), errors);
    }
  }

  assertCodegenLanguages(manifest.codegenLanguages, errors);
  assertNetworkAccess(manifest.networkAccess, errors, warnings, preflightProfile);

  return {
    distDir: resolvedDistDir,
    errors,
    ok: errors.length === 0,
    warnings
  };
}

function parseArgs(args) {
  const options = {};

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--dist") {
      options.distDir = args[index + 1];
      index += 1;
    } else if (arg === "--profile") {
      options.profile = args[index + 1];
      index += 1;
    }
  }

  return options;
}

function normalizePreflightProfile(profile, errors) {
  if (profile === "release" || profile === "internal-wildcard-pilot") {
    return profile;
  }

  errors.push(
    `Unknown Figma import preflight profile ${JSON.stringify(profile)}. Use "release" or "internal-wildcard-pilot".`
  );
  return "release";
}

function readManifest(manifestPath, errors) {
  if (!existsSync(manifestPath)) {
    errors.push("Missing dist/manifest.json. Run pnpm build before pnpm figma:preflight.");
    return undefined;
  }

  try {
    return JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch (error) {
    errors.push(`dist/manifest.json must be valid JSON: ${errorMessage(error)}`);
    return undefined;
  }
}

function requireString(value, label, errors) {
  if (typeof value !== "string" || value.trim().length === 0) {
    errors.push(`${label} must be a non-empty string`);
    return undefined;
  }

  return value;
}

function requireExactString(value, expected, label, errors) {
  if (value !== expected) {
    errors.push(`${label} must be ${JSON.stringify(expected)}`);
  }
}

function requireArrayContaining(value, requiredValues, label, errors) {
  if (!Array.isArray(value)) {
    errors.push(`${label} must be an array`);
    return;
  }

  requiredValues.forEach((requiredValue) => {
    if (!value.includes(requiredValue)) {
      errors.push(`${label} must include ${JSON.stringify(requiredValue)}`);
    }
  });
}

function requireFile(path, message, errors) {
  if (!existsSync(path) || !statSync(path).isFile()) {
    errors.push(`${message}: ${path}`);
    return;
  }

  if (statSync(path).size === 0) {
    errors.push(`${message} is empty: ${path}`);
  }
}

function assertSafeUiHtml(html, errors) {
  if (/https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]):5173/i.test(html)) {
    errors.push("UI HTML must not reference Vite dev-server URLs");
  }

  if (/\/src\/app\/index\.(?:ts|tsx|js|jsx)/i.test(html)) {
    errors.push("UI HTML must reference built UI assets, not source entrypoints");
  }

  if (/<script\b[^>]*\bsrc\s*=/i.test(html)) {
    errors.push("UI HTML must inline built scripts for Figma showUI");
  }

  if (/<link\b(?=[^>]*\brel\s*=\s*["']stylesheet["'])[^>]*\bhref\s*=/i.test(html)) {
    errors.push("UI HTML must inline built stylesheets for Figma showUI");
  }

  if (!/<script\b(?![^>]*\bsrc\s*=)/i.test(html)) {
    errors.push("UI HTML must include an inline built script tag");
  }
}

function assertFigmaSandboxCompatiblePluginJs(source, errors) {
  try {
    esprima.parse(source, { comment: true, range: true });
  } catch (error) {
    const location =
      typeof error?.lineNumber === "number"
        ? ` on line ${error.lineNumber}${typeof error?.column === "number" ? `, column ${error.column}` : ""}`
        : "";
    const description = error?.description ?? errorMessage(error);
    errors.push(
      `Plugin sandbox bundle must parse with Figma Desktop's Esprima 4.0.1 syntax check; syntax error${location}: ${description}`
    );
  }
}

async function assertFigmaMainSandboxBoot(source, errors) {
  let showUiCalls = 0;
  const figma = {
    clientStorage: {
      deleteAsync: async () => undefined,
      getAsync: async () => undefined,
      setAsync: async () => undefined
    },
    codegen: {
      on: () => undefined
    },
    currentPage: {
      selection: []
    },
    on: () => undefined,
    parameters: {
      on: () => undefined
    },
    showUI: () => {
      showUiCalls += 1;
    },
    ui: {
      onmessage: undefined,
      postMessage: () => undefined,
      resize: () => undefined
    }
  };
  const context = createContext({
    __html__: "<main id=\"root\"></main>",
    clearTimeout,
    console: {
      error: () => undefined,
      log: () => undefined,
      warn: () => undefined
    },
    fetch: async () => ({
      json: async () => ({}),
      ok: true,
      text: async () => ""
    }),
    figma,
    Promise,
    setTimeout
  });

  try {
    runInContext(source, context, { filename: "dist/plugin.js" });
    await new Promise((resolve) => setTimeout(resolve, 50));
  } catch (error) {
    errors.push(`Plugin main bundle must boot in Figma's non-DOM main sandbox: ${errorMessage(error)}`);
    return;
  }

  if (showUiCalls === 0) {
    errors.push("Plugin main bundle must call figma.showUI in Figma's non-DOM main sandbox.");
  }
}

function assertCodegenLanguages(codegenLanguages, errors) {
  if (!Array.isArray(codegenLanguages) || codegenLanguages.length === 0) {
    errors.push("manifest.codegenLanguages must list at least one Dev Mode language");
    return;
  }

  codegenLanguages.forEach((language, index) => {
    if (typeof language?.label !== "string" || language.label.trim().length === 0) {
      errors.push(`manifest.codegenLanguages[${index}].label must be a non-empty string`);
    }
    if (typeof language?.value !== "string" || language.value.trim().length === 0) {
      errors.push(`manifest.codegenLanguages[${index}].value must be a non-empty string`);
    }
  });
}

function assertNetworkAccess(networkAccess, errors, warnings, profile) {
  const allowedDomains = networkAccess?.allowedDomains;
  if (!Array.isArray(allowedDomains) || allowedDomains.length === 0) {
    errors.push("manifest.networkAccess.allowedDomains must list provider and QA domains");
    return;
  }

  const reasoning = typeof networkAccess?.reasoning === "string" ? networkAccess.reasoning : "";
  const allowsWildcardPilot = profile === "internal-wildcard-pilot";
  if (allowedDomains.includes("*") && allowsWildcardPilot) {
    if (!/controlled internal wildcard pilot/i.test(reasoning)) {
      errors.push(
        "manifest.networkAccess.allowedDomains wildcard requires controlled internal pilot reasoning"
      );
    } else {
      warnings.push(
        "Internal wildcard pilot profile is active; do not use this manifest for external pilots or public release."
      );
    }
  }

  assertDomainList(allowedDomains, "manifest.networkAccess.allowedDomains", errors, {
    allowHttpLocalhost: false,
    allowLocalhost: false,
    allowWildcard: allowsWildcardPilot
  });

  const devAllowedDomains = networkAccess?.devAllowedDomains;
  if (devAllowedDomains !== undefined) {
    if (!Array.isArray(devAllowedDomains)) {
      errors.push("manifest.networkAccess.devAllowedDomains must be an array when provided");
    } else {
      assertDomainList(devAllowedDomains, "manifest.networkAccess.devAllowedDomains", errors, {
        allowHttpLocalhost: true,
        allowLocalhost: true,
        allowWildcard: false
      });
    }
  }

  if (reasoning.trim().length === 0) {
    warnings.push("manifest.networkAccess.reasoning is recommended for release network disclosure.");
  }
}

function assertDomainList(domains, label, errors, options) {
  if (domains.includes("*") && !options.allowWildcard) {
    errors.push(`${label} must not include "*"`);
  }

  domains.forEach((domain) => {
    if (typeof domain !== "string" || domain.trim().length === 0) {
      errors.push(`${label} entries must be non-empty strings`);
      return;
    }

    if (domain === "*") {
      return;
    }

    const isLocalhost = isLocalhostDomain(domain);
    if (isLocalhost && !options.allowLocalhost) {
      errors.push(`${label} must move local/development servers to devAllowedDomains: ${domain}`);
      return;
    }

    if (!isSecureReleaseDomain(domain)) {
      if (options.allowHttpLocalhost && isLocalhost) {
        return;
      }

      errors.push(`${label} must use https/wss except localhost development entries: ${domain}`);
    }
  });
}

function isSecureReleaseDomain(domain) {
  return domain.startsWith("https://") || domain.startsWith("wss://");
}

function isLocalhostDomain(domain) {
  return (
    domain.startsWith("http://localhost") ||
    domain.startsWith("https://localhost") ||
    domain.startsWith("ws://localhost") ||
    domain.startsWith("wss://localhost") ||
    domain.startsWith("http://127.0.0.1") ||
    domain.startsWith("https://127.0.0.1") ||
    domain.startsWith("ws://127.0.0.1") ||
    domain.startsWith("wss://127.0.0.1")
  );
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}
