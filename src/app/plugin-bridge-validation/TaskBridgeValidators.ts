import {
  issueTrackerProviderKinds,
  sourceControlProviderKinds
} from "@core/platform/TrackerProviderKind";
import { invalidBridgePayload } from "@core/plugin-bridge/BridgeMessageValidation";
import { TaskMessageTypes } from "@modules/task-management/PublicAPI";
import {
  asRecord,
  maxLongText,
  maxMediumText,
  maxShortText,
  noPayload,
  ok,
  validateFields,
  validateEnum,
  validateInOrder,
  validateOptionalEnum,
  validateOptionalStringField,
  validateStringField,
  type MessageRecord,
  type MessageShapeValidatorMap
} from "./BridgeValidationShared";

const trackerProviders = new Set<string>(issueTrackerProviderKinds);
const sourceControlProviders = new Set<string>(sourceControlProviderKinds);
const auditEventKinds = new Set(["link", "comment", "spec", "status", "qa", "retry", "discard"]);

export const taskRequestValidators: MessageShapeValidatorMap = {
  [TaskMessageTypes.fetchTrackedItem]: (message) =>
    validateFields(message, ["itemId", "provider", "type"], () =>
      validateInOrder([
        () => validateStringField(message, "itemId"),
        () => validateOptionalTrackerProvider(message)
      ])
    ),
  [TaskMessageTypes.getTaskPanelReadModel]: (message) =>
    validateFields(message, ["itemId", "provider", "sourceControlProvider", "type"], () =>
      validateInOrder([
        () => validateStringField(message, "itemId"),
        () => validateOptionalTrackerProvider(message),
        () => validateOptionalSourceControlProvider(message, "sourceControlProvider")
      ])
    ),
  [TaskMessageTypes.getLinkedTask]: (message) =>
    validateFields(message, ["provider", "selectedNodeId", "type"], () =>
      validateInOrder([
        () => validateStringField(message, "selectedNodeId"),
        () => validateOptionalTrackerProvider(message)
      ])
    ),
  [TaskMessageTypes.linkSelectionToTask]: (message) =>
    validateFields(message, ["itemId", "provider", "type"], () =>
      validateInOrder([
        () => validateStringField(message, "itemId"),
        () => validateOptionalTrackerProvider(message)
      ])
    ),
  [TaskMessageTypes.getSprintCoverage]: (message) =>
    validateFields(message, ["provider", "sprintName", "type"], () =>
      validateInOrder([
        () => validateStringField(message, "sprintName"),
        () => validateOptionalTrackerProvider(message)
      ])
    ),
  [TaskMessageTypes.addComment]: (message) =>
    validateFields(message, ["itemId", "markdownMessage", "provider", "type"], () =>
      validateInOrder([
        () => validateStringField(message, "itemId"),
        () => validateStringField(message, "markdownMessage", { maxLength: maxMediumText }),
        () => validateOptionalTrackerProvider(message)
      ])
    ),
  [TaskMessageTypes.pushHandoffStatus]: (message) =>
    validateFields(message, ["itemId", "provider", "status", "type"], () =>
      validateInOrder([
        () => validateStringField(message, "itemId"),
        () => validateStringField(message, "status", { maxLength: maxShortText }),
        () => validateOptionalTrackerProvider(message)
      ])
    ),
  [TaskMessageTypes.pushDesignSpec]: (message) =>
    validateFields(message, ["designTokens", "itemId", "markdownSpec", "provider", "type"], () =>
      validateInOrder([
        () => validateStringField(message, "itemId"),
        () => message.markdownSpec === "" ? ok : validateStringField(message, "markdownSpec", { maxLength: maxLongText }),
        () => validateDesignTokens(message.designTokens),
        () => validateOptionalTrackerProvider(message)
      ])
    ),
  [TaskMessageTypes.syncCanvasStatus]: (message) =>
    validateFields(message, ["itemId", "provider", "type"], () =>
      validateInOrder([
        () => validateStringField(message, "itemId"),
        () => validateOptionalTrackerProvider(message)
      ])
    ),
  [TaskMessageTypes.getDevelopmentFeed]: (message) =>
    validateFields(message, ["itemId", "provider", "type"], () =>
      validateInOrder([
        () => validateStringField(message, "itemId"),
        () => validateOptionalSourceControlProvider(message)
      ])
    ),
  [TaskMessageTypes.discoverNativeFields]: (message) =>
    validateFields(message, ["options", "provider", "type"], () =>
      validateInOrder([
        () => validateOptionalTrackerProvider(message),
        () => validateNativeFieldOptions(message.options)
      ])
    ),
  [TaskMessageTypes.linkBranch]: (message) =>
    validateFields(message, ["branchName", "itemId", "provider", "type"], () =>
      validateInOrder([
        () => validateStringField(message, "itemId"),
        () => validateStringField(message, "branchName", { maxLength: maxShortText }),
        () => validateOptionalSourceControlProvider(message)
      ])
    ),
  [TaskMessageTypes.getOutboxReadModel]: noPayload,
  [TaskMessageTypes.getLocalAuditTimeline]: (message) =>
    validateFields(message, ["fileKey", "filters", "type"], () =>
      validateInOrder([
        () => validateOptionalStringField(message, "fileKey"),
        () => validateAuditTimelineFilters(message.filters)
      ])
    ),
  [TaskMessageTypes.recordLocalAuditEvent]: (message) =>
    validateFields(message, ["event", "type"], () => validateAuditEventPayload(message.event)),
  [TaskMessageTypes.replayQueuedWrite]: (message) =>
    validateFields(message, ["entryId", "type"], () => validateStringField(message, "entryId")),
  [TaskMessageTypes.discardQueuedWrite]: (message) =>
    validateFields(message, ["entryId", "reason", "type"], () =>
      validateInOrder([
        () => validateStringField(message, "entryId"),
        () => validateOptionalStringField(message, "reason", { maxLength: maxShortText })
      ])
    )
};

const validateOptionalTrackerProvider = (message: MessageRecord) =>
  validateOptionalEnum(message, "provider", trackerProviders);

const validateOptionalSourceControlProvider = (
  message: MessageRecord,
  fieldName = "provider"
) => validateOptionalEnum(message, fieldName, sourceControlProviders);

const validateNativeFieldOptions = (value: unknown) => {
  if (value === undefined) return ok;
  const options = asRecord(value);
  if (!options) return invalidBridgePayload("options must be an object.");
  return validateFields(options, ["issueTypeId", "projectKey", "sampleItemId", "workItemType"], () =>
    validateInOrder([
      () => validateOptionalStringField(options, "issueTypeId"),
      () => validateOptionalStringField(options, "projectKey"),
      () => validateOptionalStringField(options, "sampleItemId"),
      () => validateOptionalStringField(options, "workItemType")
    ])
  );
};

const validateAuditTimelineFilters = (value: unknown) => {
  if (value === undefined) return ok;
  const filters = asRecord(value);
  if (!filters) return invalidBridgePayload("filters must be an object.");
  return validateFields(filters, ["correlationId", "itemId", "kind", "nodeId"], () =>
    validateInOrder([
      () => validateOptionalEnum(filters, "kind", auditEventKinds),
      () => validateOptionalStringField(filters, "itemId"),
      () => validateOptionalStringField(filters, "nodeId"),
      () => validateOptionalStringField(filters, "correlationId")
    ])
  );
};

const validateAuditEventPayload = (value: unknown) => {
  const event = asRecord(value);
  if (!event) return invalidBridgePayload("event must be an object.");

  return validateFields(
    event,
    ["correlationId", "fileKey", "itemId", "kind", "metadata", "nodeId", "occurredAt", "summary"],
    () =>
      validateInOrder([
        () => validateEnum(event, "kind", auditEventKinds),
        () => validateOptionalStringField(event, "fileKey"),
        () => validateOptionalStringField(event, "itemId"),
        () => validateOptionalStringField(event, "nodeId"),
        () => validateStringField(event, "correlationId"),
        () => validateOptionalStringField(event, "occurredAt"),
        () => validateStringField(event, "summary", { maxLength: maxMediumText }),
        () => validateAuditMetadata(event.metadata)
      ])
  );
};

const validateAuditMetadata = (value: unknown) => {
  if (value === undefined) return ok;
  const metadata = asRecord(value);
  if (!metadata) return invalidBridgePayload("metadata must be an object.");
  return Object.keys(metadata).length <= 64
    ? ok
    : invalidBridgePayload("metadata exceeds the 64 key audit bridge limit.");
};

const validateDesignTokens = (value: unknown) => {
  const tokens = asRecord(value);
  if (!tokens) return invalidBridgePayload("designTokens must be an object.");
  const entries = Object.entries(tokens);
  if (entries.length > 1_000) {
    return invalidBridgePayload("designTokens exceeds the 1000 token bridge limit.");
  }

  return entries.every(
    ([key, tokenValue]) =>
      key.length <= maxShortText &&
      typeof tokenValue === "string" &&
      tokenValue.length <= maxShortText
  )
    ? ok
    : invalidBridgePayload("designTokens must be a string record with bounded keys and values.");
};
