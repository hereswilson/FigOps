import type { BillingPlanName } from "./billing";
import * as v from "valibot";
import {
  createValibotRuntimeSchema,
  type RuntimeSchema,
  type ValidationResult
} from "./validation";

export interface PluginSessionRequest {
  readonly figmaUserId: string;
  readonly figmaFileKey: string;
  readonly pluginVersion?: string;
}

export interface PluginSessionResponse {
  readonly sessionId: string;
  readonly figmaUserId: string;
  readonly figmaFileKey: string;
  readonly licensePlan: BillingPlanName;
  readonly expiresAt: string;
}

const figmaIdentifierPattern = /^[A-Za-z0-9_-]{3,160}$/;
const figmaFileKeyPattern = /^[A-Za-z0-9_-]{12,128}$/;
const pluginVersionPattern = /^[0-9A-Za-z._+-]{1,32}$/;

const pluginSessionValibotSchema = v.object({
  figmaUserId: v.pipe(
    v.string(),
    v.trim(),
    v.nonEmpty("Figma user id is required."),
    v.regex(figmaIdentifierPattern, "Figma user id format is invalid.")
  ),
  figmaFileKey: v.pipe(
    v.string(),
    v.trim(),
    v.nonEmpty("Figma file key is required."),
    v.regex(figmaFileKeyPattern, "Figma file key format is invalid.")
  ),
  pluginVersion: v.optional(
    v.pipe(
      v.string(),
      v.trim(),
      v.regex(pluginVersionPattern, "Plugin version format is invalid.")
    )
  )
});

export const pluginSessionRequestSchema: RuntimeSchema<PluginSessionRequest> =
  createValibotRuntimeSchema(pluginSessionValibotSchema);

export const parsePluginSessionRequest = (
  input: unknown
): ValidationResult<PluginSessionRequest> => pluginSessionRequestSchema.parse(input);
