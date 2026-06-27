import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const workspaceRoot = process.cwd();
const appCompositionRoot = join(workspaceRoot, "src", "app", "composition");
const pluginBridgeValidationEntrypoint = join(
  workspaceRoot,
  "src",
  "app",
  "FigOpsPluginBridgeValidation.ts"
);
const workflowShellEntrypoint = join(workspaceRoot, "src", "app", "WorkflowShell.tsx");
const maxCompositionBodyLines = 80;
const maxPluginBridgeEntrypointLines = 220;
const maxWorkflowShellEntrypointLines = 350;

describe("Uncle Bob clean-code guardrails", () => {
  it("keeps exported app composition functions small enough to reveal one reason to change", () => {
    const oversizedFunctions = listFiles(appCompositionRoot)
      .filter((path) => /\.ts$/.test(path))
      .flatMap((path) =>
        exportedArrowFunctions(path)
          .filter((fn) => fn.bodyLineCount > maxCompositionBodyLines)
          .map(
            (fn) =>
              `${relative(workspaceRoot, path)} ${fn.name} has ${fn.bodyLineCount} body lines`
          )
      );

    expect(oversizedFunctions).toEqual([]);
  });

  it("keeps plugin bridge validation as a boundary orchestrator, not every message-family validator", () => {
    const source = readFileSync(pluginBridgeValidationEntrypoint, "utf8");
    const nonBlankLines = source.split(/\r?\n/).filter((line) => line.trim().length > 0);

    expect(nonBlankLines.length).toBeLessThanOrEqual(maxPluginBridgeEntrypointLines);
    expect(source).not.toMatch(/from "@modules\/[^"]+\/PublicAPI"/);
  });

  it("keeps the workflow shell focused on workflow orchestration instead of every panel detail", () => {
    const source = readFileSync(workflowShellEntrypoint, "utf8");
    const nonBlankLines = source.split(/\r?\n/).filter((line) => line.trim().length > 0);

    expect(nonBlankLines.length).toBeLessThanOrEqual(maxWorkflowShellEntrypointLines);
  });
});

const exportedArrowFunctions = (
  path: string
): readonly { readonly name: string; readonly bodyLineCount: number }[] => {
  const source = readFileSync(path, "utf8");
  const sourceFile = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
  const functions: { name: string; bodyLineCount: number }[] = [];

  sourceFile.statements.forEach((statement) => {
    if (!ts.isVariableStatement(statement) || !isExported(statement)) {
      return;
    }

    statement.declarationList.declarations.forEach((declaration) => {
      if (
        ts.isIdentifier(declaration.name) &&
        declaration.initializer &&
        ts.isArrowFunction(declaration.initializer) &&
        ts.isBlock(declaration.initializer.body)
      ) {
        functions.push({
          name: declaration.name.text,
          bodyLineCount: countBodyLines(sourceFile, declaration.initializer.body)
        });
      }
    });
  });

  return functions;
};

const isExported = (statement: ts.VariableStatement): boolean =>
  statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword) ?? false;

const countBodyLines = (sourceFile: ts.SourceFile, body: ts.Block): number => {
  const start = sourceFile.getLineAndCharacterOfPosition(body.getStart(sourceFile)).line;
  const end = sourceFile.getLineAndCharacterOfPosition(body.getEnd()).line;
  return sourceFile
    .getFullText()
    .split(/\r?\n/)
    .slice(start, end + 1)
    .filter((line) => line.trim().length > 0).length;
};

const listFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
  });
