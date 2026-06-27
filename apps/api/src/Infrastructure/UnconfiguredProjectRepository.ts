import {
  ProjectStorageNotConfiguredError,
  type CreateProjectInput,
  type Project,
  type ProjectRepository
} from "../Domain/Project";

export class UnconfiguredProjectRepository implements ProjectRepository {
  async create(_input: CreateProjectInput): Promise<Project> {
    throw new ProjectStorageNotConfiguredError();
  }
}
