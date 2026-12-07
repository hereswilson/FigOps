import { describe, expect, it } from "vitest";
import { registerVisualQaComposition } from "@app/composition/VisualQaComposition";
import { registerImplementationIntakeComposition } from "@app/composition/ImplementationIntakeComposition";
import { createMediatorRegistration } from "@app/composition/MediatorRegistration";
import { Mediator } from "@core/messaging/Mediator";
import { InMemoryStorageProvider } from "@core/storage/InMemoryStorageProvider";
import { ApproveVisualBaselineCommand, GetVisualBaselineSummaryQuery } from "@modules/visual-qa/PublicAPI";
import { ApproveDesignUpdateCommand } from "@modules/implementation-intake/PublicAPI";

const compose = (storage: InMemoryStorageProvider) => {
  const mediator = new Mediator();
  const options = { mediator, registration: createMediatorRegistration(mediator), storage, runtime: "memory" as const };
  registerVisualQaComposition(options);
  registerImplementationIntakeComposition(options);
  return mediator;
};

describe("local approval composition persistence", () => {
  it("reopens baseline decisions and preserves concurrent composition instances", async () => {
    const storage = new InMemoryStorageProvider();
    const first = compose(storage);
    const second = compose(storage);
    await Promise.all([
      first.send(new ApproveVisualBaselineCommand("accepted", "https://staging.example.test", { width: 1440, height: 900, name: "desktop" })),
      second.send(new ApproveVisualBaselineCommand("rejected", "https://staging.example.test", { width: 390, height: 844, name: "mobile" }, "light", "Button wraps."))
    ]);

    await expect(compose(storage).send(new GetVisualBaselineSummaryQuery())).resolves.toMatchObject({
      accepted: 1, rejected: 1, viewportLabels: ["desktop 1440x900", "mobile 390x844"]
    });
  });

  it("reopens implementation approval intents without losing concurrent writes", async () => {
    const storage = new InMemoryStorageProvider();
    await Promise.all([
      compose(storage).send(new ApproveDesignUpdateCommand("difference-1", "accept-implementation", "Approved.")),
      compose(storage).send(new ApproveDesignUpdateCommand("difference-2", "keep-design", "Keep spacing."))
    ]);
    await compose(storage).send(new ApproveDesignUpdateCommand("difference-3", "keep-design"));

    expect(await storage.get("figops.implementation-intake.approvals.v1")).toEqual({
      version: 1,
      intents: [
        { differenceId: "difference-1", action: "accept-implementation", note: "Approved." },
        { differenceId: "difference-2", action: "keep-design", note: "Keep spacing." },
        { differenceId: "difference-3", action: "keep-design" }
      ]
    });
  });

  it("bounds and redacts approval history without storing extra payload fields", async () => {
    const storage = new InMemoryStorageProvider();
    const mediator = compose(storage);
    for (let index = 0; index < 105; index += 1) {
      await mediator.send(new ApproveVisualBaselineCommand("accepted", "https://staging.example.test?token=fixture-secret", { width: 1440, height: 900, name: "desktop" }, "light", "Authorization: Bearer fixture-secret"));
      await mediator.send(new ApproveDesignUpdateCommand(`difference-${index}`, "keep-design", `token=fixture-secret ${"x".repeat(2_100)}`));
    }
    const reopened = compose(storage);
    await expect(reopened.send(new GetVisualBaselineSummaryQuery())).resolves.toMatchObject({ accepted: 100 });
    const stored = await storage.get<{ intents: { note?: string }[] }>("figops.implementation-intake.approvals.v1");
    expect(stored?.intents).toHaveLength(100);
    expect(stored?.intents[0].note?.length).toBeLessThanOrEqual(2_000);
    expect(JSON.stringify(await storage.get("figops.visual-qa.baselines.v1"))).not.toContain("fixture-secret");
    expect(JSON.stringify(stored)).not.toContain("fixture-secret");
  });
});
