import * as v from "valibot";
import {
  createValibotRuntimeSchema,
  type RuntimeSchema,
  type ValidationResult
} from "./validation";

export type HandoffSyncOperation = "generate" | "sync";

export interface GeneratedArtifactRequest {
  readonly fileName: string;
  readonly contentType: GeneratedArtifactContentType;
  readonly text: string;
}

export type GeneratedArtifactContentType = "application/json" | "text/markdown" | "text/plain";

export interface HandoffSyncRequest {
  readonly sessionId: string;
  readonly operation: HandoffSyncOperation;
  readonly targetProvider?: string;
  readonly payloadSummary?: string;
  readonly generatedArtifact?: GeneratedArtifactRequest;
}

export interface HandoffSyncResponse {
  readonly status: "queued";
  readonly usageEventId: string;
  readonly assetKey?: string;
  readonly jobId?: string;
}

const sessionIdPattern = /^session_[A-Za-z0-9_-]{12,128}$/;
const providerPattern = /^[a-z0-9][a-z0-9-]{1,80}$/;
const fileNamePattern = /^[A-Za-z0-9._-]{1,160}$/;
const allowedContentTypes = ["application/json", "text/markdown", "text/plain"] as const;
const maxPayloadSummaryLength = 2_000;
const maxArtifactTextLength = 128 * 1024;

const generatedArtifactValibotSchema = v.object({
  fileName: v.pipe(
    v.string(),
    v.trim(),
    v.nonEmpty("Artifact file name is required."),
    v.regex(fileNamePattern, "Artifact file name is invalid.")
  ),
  contentType: v.picklist(allowedContentTypes, "Artifact content type is unsupported."),
  text: v.pipe(
    v.string(),
    v.nonEmpty("Artifact text is required."),
    v.maxLength(
      maxArtifactTextLength,
      `Artifact text must be ${maxArtifactTextLength} characters or fewer.`
    )
  )
});

const handoffSyncValibotSchema = v.object({
  sessionId: v.pipe(
    v.string(),
    v.trim(),
    v.nonEmpty("Session id is required."),
    v.regex(sessionIdPattern, "Session id format is invalid.")
  ),
  operation: v.picklist(["generate", "sync"], "Operation must be generate or sync."),
  targetProvider: v.optional(
    v.pipe(
      v.string(),
      v.trim(),
      v.regex(providerPattern, "Target provider id format is invalid.")
    )
  ),
  payloadSummary: v.optional(
    v.pipe(
      v.string(),
      v.trim(),
      v.maxLength(
        maxPayloadSummaryLength,
        `Payload summary must be ${maxPayloadSummaryLength} characters or fewer.`
      )
    )
  ),
  generatedArtifact: v.optional(generatedArtifactValibotSchema)
});

export const handoffSyncRequestSchema: RuntimeSchema<HandoffSyncRequest> =
  createValibotRuntimeSchema(handoffSyncValibotSchema);

export const parseHandoffSyncRequest = (
  input: unknown
): ValidationResult<HandoffSyncRequest> => handoffSyncRequestSchema.parse(input);
