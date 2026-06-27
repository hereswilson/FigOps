import { describe, expect, it } from "vitest";
import { normalizeOutboxReadModel } from "@app/useOutboxReadModel";

describe("outbox read model normalization", () => {
  it("uses a safe default when the bridge read model is missing", () => {
    expect(normalizeOutboxReadModel(undefined)).toEqual({
      entries: [],
      hasQueuedWrites: false,
      openPluginToSyncMessage:
        "Open this Figma file and run the plugin to retry pending sync items."
    });
  });

  it("bounds bridge-provided sync messages before compact UI rendering", () => {
    const model = normalizeOutboxReadModel({
      entries: [],
      hasQueuedWrites: true,
      openPluginToSyncMessage: `${"Open plugin diagnostic with token=secret ".repeat(
        12
      )}final detail`
    });

    expect(model.openPluginToSyncMessage.length).toBeLessThanOrEqual(180);
    expect(model.openPluginToSyncMessage).toContain("...");
    expect(model.openPluginToSyncMessage).not.toContain("secret");
    expect(model.openPluginToSyncMessage).not.toContain("token=");
    expect(model.openPluginToSyncMessage).not.toContain("final detail");
  });
});
