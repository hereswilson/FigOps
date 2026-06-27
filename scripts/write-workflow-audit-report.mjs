import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const reportPath = resolve("docs/workflows/workflow-audit-report.md");

const loadWorkflowModules = async () => {
  const server = await createServer({
    appType: "custom",
    configFile: false,
    optimizeDeps: { noDiscovery: true },
    root: process.cwd(),
    server: { middlewareMode: true },
    resolve: {
      alias: {
        "@app": resolve("src/app"),
        "@core": resolve("src/core"),
        "@modules": resolve("src/modules")
      }
    }
  });

  try {
    const [{ workflowMap }, { scoreWorkflowMapWithRubric }, { renderWorkflowAuditReport }] =
      await Promise.all([
        server.ssrLoadModule("/src/app/workflows/WorkflowMap.ts"),
        server.ssrLoadModule("/src/app/workflows/WorkflowAuditRubric.ts"),
        server.ssrLoadModule("/src/app/workflows/WorkflowAuditReport.ts")
      ]);

    return { renderWorkflowAuditReport, scoreWorkflowMapWithRubric, workflowMap };
  } finally {
    await server.close();
  }
};

export const buildWorkflowAuditReport = async () => {
  const { renderWorkflowAuditReport, scoreWorkflowMapWithRubric, workflowMap } =
    await loadWorkflowModules();

  return renderWorkflowAuditReport(workflowMap, scoreWorkflowMapWithRubric(workflowMap));
};

const main = async () => {
  const shouldWrite = process.argv.includes("--write");
  const report = await buildWorkflowAuditReport();

  if (shouldWrite) {
    await writeFile(reportPath, report, "utf8");
    console.log(`Wrote ${reportPath}`);
    return;
  }

  process.stdout.write(report);
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
