import { afterEach, describe, expect, it, vi } from "vitest";
import { registerImplementationIntakeComposition } from "@app/composition/ImplementationIntakeComposition";
import { createMediatorRegistration } from "@app/composition/MediatorRegistration";
import type { DesignAst } from "@core/design/DesignAst";
import { Mediator } from "@core/messaging/Mediator";
import { InMemoryStorageProvider } from "@core/storage/InMemoryStorageProvider";
import { CodegenMessageTypes } from "@modules/code-generation/PublicAPI";
import { SettingsMessageTypes } from "@modules/settings-management/PublicAPI";
import { GetComponentWorkbenchQuery, SaveDesignComparisonBaselineCommand } from "@modules/implementation-intake/PublicAPI";

afterEach(() => vi.unstubAllGlobals());

const design = (gap: number): DesignAst => ({
  sourceNodeIds: ["frame"], warnings: [], roots: [{
    id: "frame", name: "Frame", sourceType: "FRAME", kind: "layout", children: [], tokens: [],
    layout: { direction: "row", gap, padding: { top: 0, bottom: 0, left: 0, right: 0 } }
  }]
});

describe.each(["memory", "figma"] as const)("implementation composition %s history", (runtime) => {
  it("shares saved baseline history with the workbench and reopens it", async () => {
    const storage = new InMemoryStorageProvider();
    let raw = "";
    vi.stubGlobal("figma", { root: {
      getPluginData: () => raw,
      setPluginData: (_key: string, value: string) => { raw = value; }
    } });
    const compose = () => {
      const mediator = new Mediator();
      mediator.registerRequest(CodegenMessageTypes.getDesignAst, async () => design(8));
      mediator.registerRequest(SettingsMessageTypes.getActiveSettings, async () => ({ componentMap: { entries: [] } }));
      registerImplementationIntakeComposition({ mediator, registration: createMediatorRegistration(mediator), runtime, storage });
      return mediator;
    };
    await compose().send(new SaveDesignComparisonBaselineCommand());
    const reopened = compose();
    const result = await reopened.send(new GetComponentWorkbenchQuery(design(16), "<Frame />"));
    expect(result.versionComparison).toMatchObject({
      changed: true,
      groups: [{ kind: "layout", changes: [{ path: "Frame.layout.gap", before: 8, after: 16 }] }]
    });
    const unchanged = await reopened.send(new GetComponentWorkbenchQuery(design(8), "<Frame />"));
    expect(unchanged.versionComparison).toMatchObject({ changed: false, groups: [] });
  });
});
