import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const workspaceRoot = process.cwd();
const modulesRoot = join(workspaceRoot, "src", "modules");
const readWorkspaceFile = (path: string): string =>
  readFileSync(join(workspaceRoot, ...path.split("/")), "utf8");

describe("PublicAPI contract boundaries", () => {
  it("keeps task-management message contracts on stable PublicAPI DTOs", () => {
    const messages = readWorkspaceFile("src/modules/task-management/PublicAPI/messages.ts");
    const publicApi = readWorkspaceFile("src/modules/task-management/PublicAPI/index.ts");

    expect(messages).toContain('from "./contracts"');
    expect(messages).not.toContain('from "../Application/');
    expect(messages).not.toContain('from "../Domain/');
    expect(publicApi).toContain('export * from "./contracts"');
    expect(publicApi).not.toContain('export * from "../Domain/TrackedItem"');
  });

  it("keeps every slice PublicAPI independent from Domain and Application internals", () => {
    const violations = listFiles(modulesRoot)
      .filter((path) => path.includes(`${separator()}PublicAPI${separator()}`))
      .filter((path) => /\.(ts|tsx)$/.test(path))
      .flatMap((path) => {
        const source = readFileSync(path, "utf8");
        return [
          ...source.matchAll(
            /(?:import|export)\s+(?:type\s+)?(?:[^'"]+\s+from\s+)?["'](?:\.\.\/|@modules\/[^"']+\/)(?:Domain|Application)\//g
          )
        ]
          .map((match) => `${path.replace(`${workspaceRoot}${separator()}`, "")}: ${match[0]}`);
      });

    expect(violations).toEqual([]);
  });

  it("keeps Domain models independent from slice PublicAPI contracts", () => {
    const violations = listFiles(modulesRoot)
      .filter((path) => path.includes(`${separator()}Domain${separator()}`))
      .filter((path) => /\.(ts|tsx)$/.test(path))
      .flatMap((path) => {
        const source = readFileSync(path, "utf8");
        return [...source.matchAll(/(?:import|export)\s+(?:type\s+)?[^'"]+["']@modules\/[^"']+\/PublicAPI["']/g)]
          .map((match) => `${path.replace(`${workspaceRoot}${separator()}`, "")}: ${match[0]}`);
      });

    expect(violations).toEqual([]);
  });

  it("keeps PublicAPI contracts free of cross-slice PublicAPI imports", () => {
    const violations = listFiles(modulesRoot)
      .filter((path) => path.includes(`${separator()}PublicAPI${separator()}`))
      .filter((path) => /\.(ts|tsx)$/.test(path))
      .flatMap((path) => {
        const source = readFileSync(path, "utf8");
        return [...source.matchAll(/(?:import|export)\s+(?:type\s+)?[^'"]+["']@modules\/[^"']+\/PublicAPI["']/g)]
          .map((match) => `${path.replace(`${workspaceRoot}${separator()}`, "")}: ${match[0]}`);
      });

    expect(violations).toEqual([]);
  });

  it("keeps PublicAPI barrels scoped to local contracts and messages", () => {
    const violations = listFiles(modulesRoot)
      .filter((path) => path.endsWith(`${separator()}PublicAPI${separator()}index.ts`))
      .flatMap((path) => {
        const source = readFileSync(path, "utf8");
        return source
          .split(/\r?\n/)
          .filter((line) => line.trim().startsWith("export"))
          .filter((line) => !/from\s+["']\.\/(?:contracts|messages)["']/.test(line))
          .map((line) => `${path.replace(`${workspaceRoot}${separator()}`, "")}: ${line}`);
      });

    expect(violations).toEqual([]);
  });

  it("keeps queued-write action responses payload-free", () => {
    const messages = readWorkspaceFile("src/modules/task-management/PublicAPI/messages.ts");
    const contracts = readWorkspaceFile("src/modules/task-management/PublicAPI/contracts.ts");
    const queuedWriteReadModel = contracts.match(
      /export interface TaskQueuedWriteReadModelDto \{[\s\S]*?\n\}/
    )?.[0] ?? "";

    expect(messages).not.toContain("TaskOutboxEntryDto");
    expect(contracts).not.toContain("TaskOutboxEntryDto");
    expect(contracts).not.toContain("TaskOutboxPayloadDto");
    expect(messages).toContain(
      "export class ReplayQueuedWriteCommand implements Command<TaskQueuedWriteReadModelDto>"
    );
    expect(messages).toContain(
      "export class DiscardQueuedWriteCommand implements Command<TaskQueuedWriteReadModelDto>"
    );
    expect(queuedWriteReadModel).not.toContain("payload");
  });

  it("keeps task PublicAPI DTO names explicit instead of domain-style aliases", () => {
    const contracts = readWorkspaceFile("src/modules/task-management/PublicAPI/contracts.ts");
    const forbiddenAliases = [
      "AcceptanceCriteria",
      "DevelopmentFeed",
      "FreshnessBadgeReadModel",
      "LocalAuditTimelineEntryReadModel",
      "LocalAuditTimelineReadModel",
      "QueuedWriteReadModel",
      "SprintCoverage",
      "TaskOutboxReadModel",
      "TrackedItem"
    ];

    expect(
      forbiddenAliases.filter((alias) => contracts.includes(`export type ${alias} =`))
    ).toEqual([]);
  });
});

const separator = () => (process.platform === "win32" ? "\\" : "/");

const listFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
  });
