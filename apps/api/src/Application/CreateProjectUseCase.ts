import type { CreateProjectRequest, ProjectResponse } from "@figops/contracts";
import type { ProjectRepository } from "../Domain/Project";

export interface CreateProjectUseCaseDependencies {
  readonly projectRepository: ProjectRepository;
  readonly createId: () => string;
  readonly now: () => Date;
}

export class CreateProjectUseCase {
  constructor(private readonly dependencies: CreateProjectUseCaseDependencies) {}

  async execute(request: CreateProjectRequest): Promise<ProjectResponse> {
    const project = await this.dependencies.projectRepository.create({
      id: this.dependencies.createId(),
      name: request.name,
      figmaFileKey: request.figmaFileKey,
      createdAt: this.dependencies.now()
    });

    return {
      id: project.id,
      name: project.name,
      figmaFileKey: project.figmaFileKey,
      createdAt: project.createdAt.toISOString()
    };
  }
}
