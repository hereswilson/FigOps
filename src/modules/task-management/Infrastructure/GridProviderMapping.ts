
import { Schema } from "effect";
import type { ReadonlyApiDto } from "@core/types/ReadonlyApiDto";
import type { SmartsheetColumnDto } from "@generated/openapi/smartsheet-sheets";
import {
  type NativeFieldDescriptor,
  type NativeWorkflowState
} from "../Domain/NativeFieldDiscovery";
import {
  createDefaultCapabilities,
  type SprintCoverage,
  type TrackerComment,
  type TrackedItem
} from "../Domain/TrackedItem";
import type { ExternalTrackerConnection } from "../Domain/TrackerConnection";
import {
  trustedProviderLinks,
  trustedProviderText,
  trustedShortProviderText
} from "./ProviderContentTrust";
import {
  airtableLocation,
  airtableRecordBrowserUrl,
  smartsheetColumnId,
  smartsheetSprintColumnId
} from "./GridProviderConnections";
import {
  emptyToUndefined,
  trustedOptionalProviderText,
  trustedOptionalShortText
} from "./GridProviderUtilities";
import { calculateSprintCoverage } from "./SprintCoverageCalculator";
import {
  AirtableChoiceSchema,
  AirtableFieldSchema,
  AirtableTableSchema,
  DataverseAttributeResponseSchema,
  DataverseDisplayNameSchema,
  DataverseOptionSchema
} from "./GridProviderSchemas";
import type {
  AirtableCommentResponse,
  AirtableConnection,
  AirtableRecordResponse,
  PlannerBucketResponse,
  PlannerTaskDetailsResponse,
  PlannerTaskResponse,
  ProjectTaskResponse,
  SmartsheetCellResponse,
  SmartsheetCommentResponse,
  SmartsheetConnection,
  SmartsheetDiscussionResponse,
  SmartsheetRowResponse
} from "./GridProviderTypes";

export type DataverseAttribute = Schema.Schema.Type<typeof DataverseAttributeResponseSchema>;
export type DataverseOption = Schema.Schema.Type<typeof DataverseOptionSchema>;
export type AirtableTable = Schema.Schema.Type<typeof AirtableTableSchema>;
export type AirtableField = Schema.Schema.Type<typeof AirtableFieldSchema>;
export type AirtableChoice = Schema.Schema.Type<typeof AirtableChoiceSchema>;
export type SmartsheetColumn = ReadonlyApiDto<SmartsheetColumnDto>;

export const plannerNativeFields = (
  buckets: readonly PlannerBucketResponse[]
): readonly NativeFieldDescriptor[] => [
  { custom: false, id: "title", name: "Title", type: "string" },
  { custom: false, id: "description", name: "Description", type: "plainText" },
  {
    allowedValues: buckets.flatMap((bucket) => (bucket.name ? [bucket.name] : [])),
    custom: false,
    id: "bucketId",
    name: "Bucket",
    type: "plannerBucket"
  },
  {
    allowedValues: ["Not Started", "In Progress", "Completed"],
    custom: false,
    id: "percentComplete",
    name: "Percent Complete",
    type: "number"
  },
  { custom: false, id: "dueDateTime", name: "Due Date", type: "dateTime" },
  { custom: false, id: "references", name: "References", type: "linkCollection" }
];

export const mapDataverseNativeFields = (
  attributes: readonly DataverseAttribute[]
): readonly NativeFieldDescriptor[] =>
  attributes.flatMap((attribute) => {
    const id = attribute.LogicalName ?? attribute.SchemaName;
    if (!id) {
      return [];
    }

    const allowedValues = dataverseOptionLabels(attribute);
    return [
      {
        ...(allowedValues.length > 0 ? { allowedValues } : {}),
        custom: attribute.IsCustomAttribute === true,
        id,
        name: dataverseLabel(attribute.DisplayName) ?? attribute.SchemaName ?? id,
        ...(attribute.IsValidForUpdate === undefined
          ? {}
          : { readOnly: attribute.IsValidForUpdate !== true }),
        required: attribute.RequiredLevel?.Value === "ApplicationRequired",
        type: attribute.AttributeType ?? "unknown"
      }
    ];
  });

export const mapDataverseWorkflowStates = (
  attributes: readonly DataverseAttribute[]
): readonly NativeWorkflowState[] =>
  attributes.flatMap((attribute) => {
    if (!isDataverseWorkflowAttribute(attribute)) {
      return [];
    }

    return (attribute.OptionSet?.Options ?? []).flatMap((option) => {
      const name = dataverseOptionLabel(option);
      if (!name) {
        return [];
      }

      return [
        {
          category: attribute.AttributeType ?? dataverseLabel(attribute.DisplayName),
          ...(option.Color ? { color: option.Color } : {}),
          ...(option.Value === undefined ? {} : { id: String(option.Value) }),
          name
        }
      ];
    });
  });

export const isDataverseWorkflowAttribute = (attribute: DataverseAttribute): boolean => {
  const logicalName = attribute.LogicalName?.toLowerCase();
  return (
    attribute.AttributeType === "Status" ||
    attribute.AttributeType === "State" ||
    logicalName === "statuscode" ||
    logicalName === "statecode"
  );
};

export const selectAirtableTable = (
  connection: AirtableConnection,
  tables: readonly AirtableTable[]
): AirtableTable => {
  const location = airtableLocation(connection);
  const tableId = decodeURIComponent(location.tableId);
  const table = tables.find((candidate) => candidate.id === tableId || candidate.name === tableId);
  if (!table) {
    throw new Error("Airtable table schema was not found for the configured table.");
  }

  return table;
};

export const mapAirtableNativeFields = (
  fields: readonly AirtableField[]
): readonly NativeFieldDescriptor[] =>
  fields.map((field) => {
    const allowedValues = airtableChoiceLabels(field);
    return {
      ...(allowedValues.length > 0 ? { allowedValues } : {}),
      custom: true,
      id: field.id,
      name: field.name,
      ...(isReadOnlyAirtableField(field) ? { readOnly: true } : {}),
      type: field.type
    };
  });

export const mapChoiceWorkflowStates = (
  fields: readonly AirtableField[]
): readonly NativeWorkflowState[] =>
  fields.flatMap((field) => {
    if (!isStatusLike(field.name)) {
      return [];
    }

    return (field.options?.choices ?? []).map((choice) => ({
        category: field.name,
        ...(choice.color ? { color: choice.color } : {}),
        ...(choice.id ? { id: choice.id } : {}),
        name: choice.name
      }));
  });

export const mapSmartsheetNativeFields = (
  columns: readonly SmartsheetColumn[]
): readonly NativeFieldDescriptor[] =>
  columns.map((column) => ({
    ...(column.options && column.options.length > 0 ? { allowedValues: column.options } : {}),
    custom: true,
    id: String(column.id),
    name: column.title,
    ...(column.lockedForUser || column.locked || column.systemColumnType ? { readOnly: true } : {}),
    type: column.type
  }));

export const mapSmartsheetWorkflowStates = (
  columns: readonly SmartsheetColumn[]
): readonly NativeWorkflowState[] =>
  columns.flatMap((column) => {
    if (!isStatusLike(column.title)) {
      return [];
    }

    return (column.options ?? []).map((option) => ({
        category: column.title,
        name: option
      }));
  });

export const mapPlannerTask = (
  task: PlannerTaskResponse,
  details: PlannerTaskDetailsResponse
): TrackedItem => {
  const description = details.description ?? undefined;

  return {
    provider: "microsoft-planner",
    id: trustedShortProviderText(task.id),
    key: trustedShortProviderText(task.id),
    title: trustedShortProviderText(task.title),
    state: plannerState(task.percentComplete),
    description: trustedOptionalProviderText(description),
    ...(description
      ? { acceptanceCriteria: { format: "plain" as const, content: trustedProviderText(description) } }
      : {}),
    ...(task.bucketId ? { sprint: trustedShortProviderText(task.bucketId) } : {}),
    comments: [],
    pullRequests: [],
    commits: [],
    branches: [],
    links: trustedProviderLinks(plannerReferenceLinks(details.references), {
      allowedHosts: ["figma.com", "www.figma.com"],
      providerName: "Microsoft Planner"
    }),
    capabilities: readOnlyCapabilities()
  };
};

export const mapProjectTask = (task: ProjectTaskResponse): TrackedItem => {
  const description = task.msdyn_description ?? undefined;

  return {
    provider: "microsoft-project",
    id: trustedShortProviderText(task.msdyn_projecttaskid),
    key: trustedShortProviderText(task.msdyn_projecttaskid),
    title: trustedShortProviderText(task.msdyn_subject),
    state: plannerState(task.msdyn_progress ?? 0),
    description: trustedOptionalProviderText(description),
    ...(description
      ? { acceptanceCriteria: { format: "plain" as const, content: trustedProviderText(description) } }
      : {}),
    ...(task.msdyn_sprintname ? { sprint: trustedShortProviderText(task.msdyn_sprintname) } : {}),
    comments: [],
    pullRequests: [],
    commits: [],
    branches: [],
    links: [],
    capabilities: readOnlyCapabilities()
  };
};

export const mapAirtableRecord = (
  connection: AirtableConnection,
  record: AirtableRecordResponse,
  comments: readonly TrackerComment[]
): TrackedItem => {
  const fields = record.fields ?? {};
  const description = mappedFieldText(connection, fields, "description", ["Description", "Notes"]);
  const acceptance =
    mappedFieldText(connection, fields, "acceptanceCriteria", ["Acceptance Criteria"]) ?? description;
  const sprint = mappedFieldText(connection, fields, "sprint", ["Sprint"]);

  return {
    provider: "airtable",
    id: trustedShortProviderText(record.id),
    key: trustedShortProviderText(record.id),
    title: trustedShortProviderText(
      mappedFieldText(connection, fields, "title", ["Title", "Name", "Summary"]) ?? record.id
    ),
    state: trustedShortProviderText(mappedFieldText(connection, fields, "state", ["Status", "State"])),
    description: trustedOptionalProviderText(description),
    ...(acceptance
      ? { acceptanceCriteria: { format: "plain" as const, content: trustedProviderText(acceptance) } }
      : {}),
    ...(sprint ? { sprint: trustedShortProviderText(sprint) } : {}),
    comments,
    pullRequests: [],
    commits: [],
    branches: [],
    links: trustedProviderLinks([airtableRecordBrowserUrl(connection, record.id)], {
      allowedHosts: ["airtable.com"],
      providerName: "Airtable"
    }),
    capabilities: commentCapabilities()
  };
};

export const mapSmartsheetRow = (
  connection: SmartsheetConnection,
  row: SmartsheetRowResponse,
  discussions: readonly SmartsheetDiscussionResponse[]
): TrackedItem => {
  const title = smartsheetCellText(row.cells, smartsheetColumnId(connection, "title")) ?? String(row.id);
  const description = smartsheetCellText(row.cells, smartsheetColumnId(connection, "description"));
  const acceptance =
    smartsheetCellText(row.cells, smartsheetColumnId(connection, "acceptanceCriteria")) ?? description;

  return {
    provider: "smartsheet",
    id: trustedShortProviderText(String(row.id)),
    key: trustedShortProviderText(String(row.rowNumber ?? row.id)),
    title: trustedShortProviderText(title),
    state: trustedShortProviderText(smartsheetCellText(row.cells, smartsheetColumnId(connection, "state"))),
    description: trustedOptionalProviderText(description),
    ...(acceptance
      ? { acceptanceCriteria: { format: "plain" as const, content: trustedProviderText(acceptance) } }
      : {}),
    ...(smartsheetCellText(row.cells, smartsheetSprintColumnId(connection)) ? {
      sprint: trustedShortProviderText(smartsheetCellText(row.cells, smartsheetSprintColumnId(connection)))
    } : {}),
    comments: discussions.flatMap((discussion) => (discussion.comments ?? []).map(mapSmartsheetComment)),
    pullRequests: [],
    commits: [],
    branches: [],
    links: trustedProviderLinks([row.permalink], {
      allowedHosts: ["app.smartsheet.com"],
      providerName: "Smartsheet"
    }),
    capabilities: commentCapabilities()
  };
};

export const mapAirtableComment = (comment: AirtableCommentResponse): TrackerComment => ({
  id: trustedShortProviderText(comment.id),
  author: trustedOptionalShortText(comment.author?.name ?? comment.author?.email),
  body: trustedProviderText(comment.text),
  createdAt: trustedOptionalShortText(comment.createdTime)
});

export const mapSmartsheetComment = (comment: SmartsheetCommentResponse): TrackerComment => ({
  id: trustedShortProviderText(String(comment.id ?? "")),
  author: trustedOptionalShortText(comment.createdBy?.name ?? comment.createdBy?.email),
  body: trustedProviderText(comment.text),
  createdAt: trustedOptionalShortText(comment.createdAt)
});

export const dataverseLabel = (
  label: Schema.Schema.Type<typeof DataverseDisplayNameSchema> | undefined
): string | undefined => label?.UserLocalizedLabel?.Label;

export const dataverseOptionLabels = (attribute: DataverseAttribute): readonly string[] =>
  (attribute.OptionSet?.Options ?? []).flatMap((option) => {
    const label = dataverseOptionLabel(option);
    return label ? [label] : [];
  });

export const dataverseOptionLabel = (option: DataverseOption): string | undefined =>
  dataverseLabel(option.Label) ?? (option.Value === undefined ? undefined : String(option.Value));

export const airtableChoiceLabels = (field: AirtableField): readonly string[] =>
  (field.options?.choices ?? []).map((choice: AirtableChoice) => choice.name);

export const isReadOnlyAirtableField = (field: AirtableField): boolean =>
  ["formula", "rollup", "lookup", "count", "createdTime", "lastModifiedTime"].includes(field.type);

export const isStatusLike = (value: string | undefined): boolean => {
  const lower = value?.toLowerCase() ?? "";
  return lower.includes("status") || lower.includes("state") || lower.includes("handoff");
};

export const plannerState = (percentComplete: number | null | undefined): string => {
  if ((percentComplete ?? 0) >= 100) {
    return "Completed";
  }
  if ((percentComplete ?? 0) > 0) {
    return "In Progress";
  }

  return "Not Started";
};

export const plannerReferenceLinks = (references: Record<string, unknown> | undefined): readonly string[] =>
  Object.keys(references ?? {}).flatMap((reference) => {
    try {
      return [decodeURIComponent(reference)];
    } catch {
      return [reference];
    }
  });

export const mappedFieldText = (
  connection: ExternalTrackerConnection,
  fields: Record<string, unknown>,
  mappingKey: string,
  fallbacks: readonly string[]
): string | undefined => {
  const candidates = [connection.fieldMappings?.[mappingKey], ...fallbacks].filter(
    (candidate): candidate is string => Boolean(candidate)
  );

  for (const candidate of candidates) {
    const value = fieldValueText(fields[candidate]);
    if (value) {
      return value;
    }
  }

  return undefined;
};

export const fieldValueText = (value: unknown): string | undefined => {
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return emptyToUndefined(String(value));
  }
  if (Array.isArray(value)) {
    return emptyToUndefined(value.flatMap((entry) => fieldValueText(entry) ?? []).join(", "));
  }
  if (!value || typeof value !== "object") {
    return undefined;
  }

  const record = value as Record<string, unknown>;
  return (
    fieldValueText(record.name) ??
    fieldValueText(record.text) ??
    fieldValueText(record.title) ??
    fieldValueText(record.displayValue)
  );
};

export const smartsheetCellText = (
  cells: readonly SmartsheetCellResponse[] | undefined,
  columnId: string | undefined
): string | undefined => {
  if (!columnId) {
    return undefined;
  }

  const cell = cells?.find((candidate) => String(candidate.columnId) === columnId);
  return fieldValueText(cell?.displayValue ?? cell?.value);
};

export const readOnlyCapabilities = () =>
  createDefaultCapabilities({
    canReadComments: false,
    canWriteComments: false,
    canPushDesignSpec: false,
    canPushHandoffStatus: false
  });

export const commentCapabilities = () =>
  createDefaultCapabilities({
    canWriteComments: true,
    canPushDesignSpec: true,
    canPushHandoffStatus: true
  });

export const coverage = (
  provider: TrackedItem["provider"],
  sprintName: string,
  ids: readonly string[],
  linkedItemIds: readonly string[]
): SprintCoverage => calculateSprintCoverage(provider, sprintName, ids, linkedItemIds);
