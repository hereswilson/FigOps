import type { CreateProjectInput, Project, ProjectRepository } from "../Domain/Project";

export class InMemoryProjectRepository implements ProjectRepository {
  readonly projects: Project[] = [];

  async create(input: CreateProjectInput): Promise<Project> {
    const project = {
      id: input.id,
      name: input.name,
      figmaFileKey: input.figmaFileKey,
      createdAt: input.createdAt
    };

    this.projects.push(project);
    return project;
  }
}
