import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(path, "utf8");

describe("TanStack UI surface usage", () => {
  it("keeps the requested TanStack packages installed as exact runtime dependencies", () => {
    const packageJson = JSON.parse(read("package.json")) as {
      readonly dependencies: Record<string, string>;
    };

    expect(packageJson.dependencies).toMatchObject({
      "@tanstack/react-form": expect.stringMatching(/^\d+\.\d+\.\d+$/),
      "@tanstack/react-pacer": expect.stringMatching(/^\d+\.\d+\.\d+$/),
      "@tanstack/react-query": expect.stringMatching(/^\d+\.\d+\.\d+$/),
      "@tanstack/react-virtual": expect.stringMatching(/^\d+\.\d+\.\d+$/)
    });
  });

  it("maps each TanStack addition to a concrete plugin UI responsibility", () => {
    expect(read("src/modules/settings-management/UI/SettingsPanelDiagnosticsSections.tsx"))
      .toContain("@tanstack/react-form");
    expect(read("src/modules/settings-management/UI/SettingsPanelDiagnosticsSections.tsx"))
      .toContain("@tanstack/react-pacer");
    expect(read("src/core/ui/VirtualList.tsx"))
      .toContain("@tanstack/react-virtual");
    expect(read("src/modules/task-management/UI/TaskPanelView.tsx"))
      .toContain("VirtualList");
    expect(read("src/modules/visual-qa/UI/VisualQaPanel.tsx"))
      .toContain("@tanstack/react-query");
    expect(read("src/modules/implementation-intake/UI/ImplementationIntakePanel.tsx"))
      .toContain("@tanstack/react-query");
  });

  it("uses TanStack Query option factories instead of inline query contracts for feature reads", () => {
    expect(read("src/modules/code-generation/UI/CodeGenerationPanel.tsx"))
      .toContain("codegenActiveSettingsQueryOptions");
    expect(read("src/modules/code-generation/UI/CodeGenerationPanel.tsx"))
      .toContain("handoffPreparationQueryOptions");
    expect(read("src/modules/implementation-intake/UI/ImplementationIntakePanel.tsx"))
      .toContain("implementationWorkbenchQueryOptions");
    expect(read("src/app/useOutboxReadModel.ts"))
      .toContain("workflowOutboxQueryOptions");
    expect(read("src/app/SyncCenterDrawer.tsx"))
      .toContain("useOutboxReadModel");
    expect(read("src/app/WorkflowHomePanel.tsx"))
      .toContain("useOutboxReadModel");
  });

  it("centralizes virtualized dense-list rendering in the shared UI kernel", () => {
    expect(read("src/core/ui/VirtualList.tsx"))
      .toContain("@tanstack/react-virtual");
    expect(read("src/modules/task-management/UI/TaskPanelView.tsx"))
      .toContain("VirtualList");
    expect(read("src/modules/code-generation/UI/CodeGenerationPanel.tsx"))
      .toContain("VirtualList");
    expect(read("src/modules/implementation-intake/UI/ImplementationIntakePanel.tsx"))
      .toContain("VirtualList");
  });

  it("uses TanStack Pacer for high-frequency Visual QA interactions", () => {
    const visualQaSource = read("src/modules/visual-qa/UI/VisualQaPanel.tsx");

    expect(visualQaSource).toContain("@tanstack/react-pacer");
    expect(visualQaSource).toContain("useThrottledCallback");
    expect(visualQaSource).toContain("useDebouncedValue");
  });

  it("keeps static read-only matrices as plain semantic tables to avoid unnecessary table-generic type cost", () => {
    const staticTableFiles = [
      "src/modules/code-generation/UI/CodeGenerationPanel.tsx",
      "src/modules/implementation-intake/UI/ImplementationIntakePanel.tsx",
      "src/modules/settings-management/UI/SettingsPanelDiagnosticsSections.tsx"
    ];

    for (const file of staticTableFiles) {
      const source = read(file);

      expect(source).not.toContain("@tanstack/react-table");
      expect(source).not.toContain("useReactTable");
      expect(source).not.toContain("createColumnHelper");
      expect(source).toContain("<table>");
    }
  });
});
