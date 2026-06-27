export interface Project {
  readonly id: string;
  readonly name: string;
  readonly figmaFileKey: string;
  readonly createdAt: Date;
}

export interface CreateProjectInput {
  readonly id: string;
  readonly name: string;
  readonly figmaFileKey: string;
  readonly createdAt: Date;
}

export interface ProjectRepository {
  readonly create: (input: CreateProjectInput) => Promise<Project>;
}

export class ProjectStorageNotConfiguredError extends Error {
  constructor() {
    super("Project storage is not configured for this API environment.");
    this.name = "ProjectStorageNotConfiguredError";
  }
}
