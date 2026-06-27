import * as v from "valibot";
import {
  createValibotRuntimeSchema,
  type RuntimeSchema,
  type ValidationResult
} from "./validation";

export interface UsageEventRequest {
  readonly sessionId: string;
  readonly eventName: string;
}

export interface UsageEventResponse {
  readonly id: string;
  readonly sessionId: string;
  readonly eventName: string;
  readonly occurredAt: string;
}

const sessionIdPattern = /^session_[A-Za-z0-9_-]{12,128}$/;
const eventNamePattern = /^[a-z][a-z0-9.-]{1,80}$/;

const usageEventValibotSchema = v.object({
  sessionId: v.pipe(
    v.string(),
    v.trim(),
    v.nonEmpty("Session id is required."),
    v.regex(sessionIdPattern, "Session id format is invalid.")
  ),
  eventName: v.pipe(
    v.string(),
    v.trim(),
    v.nonEmpty("Usage event name is required."),
    v.regex(eventNamePattern, "Usage event name format is invalid.")
  )
});

export const usageEventRequestSchema: RuntimeSchema<UsageEventRequest> =
  createValibotRuntimeSchema(usageEventValibotSchema);

export const parseUsageEventRequest = (
  input: unknown
): ValidationResult<UsageEventRequest> => usageEventRequestSchema.parse(input);
