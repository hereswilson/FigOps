import { describe, expect, it } from "vitest";
import { AddCommentHandler, LinkBranchHandler } from "@modules/task-management";
import {
  BranchName,
  TrackedItemId,
  InMemoryTaskWriter,
  MockSourceControlReader,
  StaticTaskProviderRegistry
} from "@modules/task-management";
import { createTaskReaderFixture } from "./taskFixtures";

const adoConnection = {
  provider: "azure-devops" as const,
  organization: "org",
  project: "project",
  pat: "pat"
};

const resolver = {
  resolve: async () => adoConnection,
  resolveSourceControl: async () => adoConnection
};

describe("task-management domain value objects", () => {
  it("normalizes tracked item IDs and branch names at the domain boundary", () => {
    expect(TrackedItemId.create(" US-123 ")).toEqual({ ok: true, value: "US-123" });
    expect(TrackedItemId.create("")).toEqual({
      ok: false,
      errors: ["Tracked item ID is required."]
    });
    expect(BranchName.create(" feature/checkout-form ")).toEqual({
      ok: true,
      value: "feature/checkout-form"
    });
    expect(BranchName.create("feature with spaces")).toEqual({
      ok: false,
      errors: ["Branch name cannot contain whitespace."]
    });
    expect(BranchName.create("feature..checkout")).toEqual({
      ok: false,
      errors: ["Branch name cannot contain '..'."]
    });
  });

  it("rejects invalid command identifiers before adapters are called", async () => {
    const reader = createTaskReaderFixture();
    const writer = new InMemoryTaskWriter();
    const sourceControl = new MockSourceControlReader();
    const registry = new StaticTaskProviderRegistry({
      "azure-devops": { reader, writer, sourceControl }
    });

    await expect(
      new AddCommentHandler(resolver, registry).handle({
        type: "task.addComment",
        itemId: " ",
        markdownMessage: "Looks good."
      })
    ).rejects.toThrow("Tracked item ID is required.");

    await expect(
      new LinkBranchHandler(resolver, registry).handle({
        type: "task.linkBranch",
        itemId: "42",
        branchName: "bad branch"
      })
    ).rejects.toThrow("Branch name cannot contain whitespace.");
  });
});
