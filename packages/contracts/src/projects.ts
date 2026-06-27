import * as v from "valibot";
import {
  createValibotRuntimeSchema,
  type RuntimeSchema,
  type ValidationResult
} from "./validation";

export interface CreateProjectRequest {
  readonly name: string;
  readonly figmaFileKey: string;
}

export interface ProjectResponse {
  readonly id: string;
  readonly name: string;
  readonly figmaFileKey: string;
  readonly createdAt: string;
}

const maxProjectNameLength = 120;
const figmaFileKeyPattern = /^[A-Za-z0-9_-]{12,128}$/;

const createProjectValibotSchema = v.object({
  name: v.pipe(
    v.string(),
    v.trim(),
    v.nonEmpty("Project name is required."),
    v.maxLength(maxProjectNameLength, `Project name must be ${maxProjectNameLength} characters or fewer.`)
  ),
  figmaFileKey: v.pipe(
    v.string(),
    v.trim(),
    v.nonEmpty("Figma file key is required."),
    v.regex(
      figmaFileKeyPattern,
      "Figma file key must contain only letters, numbers, underscores, or dashes."
    )
  )
});

export const createProjectRequestSchema: RuntimeSchema<CreateProjectRequest> =
  createValibotRuntimeSchema(createProjectValibotSchema);

export const parseCreateProjectRequest = (
  input: unknown
): ValidationResult<CreateProjectRequest> => createProjectRequestSchema.parse(input);
