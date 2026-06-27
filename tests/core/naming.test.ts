import { describe, expect, it } from "vitest";
import {
  normalizeMetadataValue,
  toCamelCase,
  toKebabCase
} from "@core/text/Naming";

describe("shared naming helpers", () => {
  it("normalizes Figma, DOM, and component names without slice-owned duplicates", () => {
    expect(toCamelCase("Primary Button")).toBe("primaryButton");
    expect(toCamelCase("data-state-selected")).toBe("dataStateSelected");
    expect(toCamelCase("AlreadyCamel")).toBe("alreadyCamel");
    expect(toCamelCase("")).toBe("");

    expect(normalizeMetadataValue("SPACE_BETWEEN")).toBe("space-between");
    expect(normalizeMetadataValue("TOP_BOTTOM")).toBe("top-bottom");

    expect(toKebabCase("BaseButton")).toBe("base-button");
    expect(toKebabCase("layout_gap")).toBe("layout-gap");
  });
});
