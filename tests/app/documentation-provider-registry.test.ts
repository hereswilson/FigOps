import { describe, expect, it } from "vitest";
import { documentationProviderKinds } from "@core/platform/TrackerProviderKind";
import { createDocumentationProviderRegistry } from "@app/DocumentationProviderRegistrySetup";

describe("documentation provider registry", () => {
  it("registers every implemented documentation publisher", () => {
    const registry = createDocumentationProviderRegistry();

    for (const provider of documentationProviderKinds) {
      expect(() => registry.publisherFor(provider)).not.toThrow();
    }
  });
});
