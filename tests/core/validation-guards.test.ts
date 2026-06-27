import {
  isNonEmptyString,
  isRecord,
  isStringArray
} from "@core/validation/guards";
import { describe, expect, it } from "vitest";

describe("core validation guards", () => {
  it("accepts plain object records and rejects arrays, null, and primitives", () => {
    expect(isRecord({ provider: "ado" })).toBe(true);
    expect(isRecord(Object.create(null))).toBe(true);

    expect(isRecord(null)).toBe(false);
    expect(isRecord(["ado"])).toBe(false);
    expect(isRecord("ado")).toBe(false);
    expect(isRecord(42)).toBe(false);
  });

  it("accepts strings with visible content after trimming", () => {
    expect(isNonEmptyString(" ADO-123 ")).toBe(true);

    expect(isNonEmptyString("")).toBe(false);
    expect(isNonEmptyString("   ")).toBe(false);
    expect(isNonEmptyString(123)).toBe(false);
  });

  it("accepts arrays that contain only strings", () => {
    expect(isStringArray(["main", "release"])).toBe(true);
    expect(isStringArray([])).toBe(true);

    expect(isStringArray(["main", 1])).toBe(false);
    expect(isStringArray("main")).toBe(false);
    expect(isStringArray({ value: "main" })).toBe(false);
  });
});
