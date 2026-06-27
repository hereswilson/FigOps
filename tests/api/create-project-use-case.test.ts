import { describe, expect, it, vi } from "vitest";
import { CreateProjectUseCase } from "@figops/api/Application/CreateProjectUseCase";
import type { ProjectRepository } from "@figops/api/Domain/Project";

describe("CreateProjectUseCase", () => {
  it("keeps project creation orchestration behind a repository port", async () => {
    const repository: ProjectRepository = {
      create: vi.fn(async (input) => ({
        id: input.id,
        name: input.name,
        figmaFileKey: input.figmaFileKey,
        createdAt: input.createdAt
      }))
    };
    const useCase = new CreateProjectUseCase({
      projectRepository: repository,
      createId: () => "project_01hzzzzzzzzzzzzzzzzzzzzzzz",
      now: () => new Date("2026-06-05T12:00:00.000Z")
    });

    await expect(
      useCase.execute({
        name: "Checkout redesign",
        figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv"
      })
    ).resolves.toEqual({
      id: "project_01hzzzzzzzzzzzzzzzzzzzzzzz",
      name: "Checkout redesign",
      figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
      createdAt: "2026-06-05T12:00:00.000Z"
    });
    expect(repository.create).toHaveBeenCalledWith({
      id: "project_01hzzzzzzzzzzzzzzzzzzzzzzz",
      name: "Checkout redesign",
      figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
      createdAt: new Date("2026-06-05T12:00:00.000Z")
    });
  });
});
