import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { ImplementationIntakePanel } from "@modules/implementation-intake/UI/ImplementationIntakePanel";

describe("explicit comparison baseline", () => {
  it("saves only on the designer's explicit action, not when building or reading a comparison", async () => {
    const send = vi.fn(async (message: { type: string }) => {
      if (message.type === "codegen.getDesignAst") return { sourceNodeIds: ["frame"], roots: [], warnings: [] };
      return { workbench: { suggestions: [], diagnostics: [] }, playground: [], responsivePackage: { packageName: "Frame", frames: [], missingBreakpoints: [] }, versionComparison: {
        handoffId: "", changed: false, groups: [], summary: "No saved comparison baseline for this selection."
      } };
    });
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 }, mutations: { retry: false } } })}>
      <ImplementationIntakePanel bridge={{ send } as unknown as PluginBridgeClient} />
    </QueryClientProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Build Component Map" }));
    const save = await screen.findByRole("button", { name: "Save comparison baseline" });
    expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ type: "implementationIntake.saveDesignComparisonBaseline" }));
    fireEvent.click(save);
    await waitFor(() => expect(send).toHaveBeenCalledWith(expect.objectContaining({ type: "implementationIntake.saveDesignComparisonBaseline" })));
    await waitFor(() => expect(send.mock.calls.filter(([message]) => message.type === "implementationIntake.getComponentWorkbench")).toHaveLength(2));
  });
});
