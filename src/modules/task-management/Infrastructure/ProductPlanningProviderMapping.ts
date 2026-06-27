
import {
  type NativeFieldDescriptor,
  type NativeFieldDiscovery,
  type NativeWorkflowState,
  suggestNativeFieldMappings
} from "../Domain/NativeFieldDiscovery";
import {
  createDefaultCapabilities,
  type AcceptanceCriteria,
  type SprintCoverage,
  type TrackedItem
} from "../Domain/TrackedItem";
import {
  trustedProviderLinks,
  trustedProviderText,
  trustedShortProviderText
} from "./ProviderContentTrust";
import { calculateSprintCoverage } from "./SprintCoverageCalculator";
import type {
  ProductboardConnection,
  TargetprocessConnection
} from "./ProductPlanningProviderTypes";
import type {
  AhaCustomFieldDefinition,
  AhaFeature,
  AhaWorkflowFeature,
  JiraAlignStory,
  ProductboardCustomFieldDefinition,
  ProductboardCustomFieldDefinitionList,
  ProductboardEntity,
  RallyAllowedValue,
  RallyAttributeDefinition,
  RallyStory,
  RallyTypeDefinition,
  ServiceNowChoice,
  ServiceNowDictionaryField,
  ServiceNowStory,
  TargetprocessStory
} from "./ProductPlanningProviderSchemas";

export const mapProductboardEntity = (
  connection: ProductboardConnection,
  entity: ProductboardEntity
): TrackedItem => {
  const fields = asRecord(entity.fields);
  const description = fieldText(fields.description) ?? fieldText(fields.body);
  const status = fieldText(fields.status);

  return {
    provider: connection.provider,
    id: trustedShortProviderText(entity.id),
    key: trustedShortProviderText(entity.id),
    title: trustedShortProviderText(fieldText(fields.name)),
    state: trustedShortProviderText(status),
    description: trustedOptionalProviderText(description),
    ...(description ? { acceptanceCriteria: plainAcceptance(description) } : {}),
    ...(status ? { sprint: trustedShortProviderText(status) } : {}),
    comments: [],
    pullRequests: [],
    commits: [],
    branches: [],
    links: trustedProviderLinks([entity.links?.self], {
      allowedHosts: ["app.productboard.com"],
      providerName: "Productboard"
    }),
    capabilities: readerOnlyCapabilities()
  };
};

export const mapAhaFeature = (feature: AhaFeature, fallbackId: string): TrackedItem => {
  const id = feature.id ?? fallbackId;
  const description = ahaDescription(feature.description);

  return {
    provider: "aha-roadmaps",
    id: trustedShortProviderText(id),
    key: trustedShortProviderText(feature.reference_num ?? id),
    title: trustedShortProviderText(feature.name),
    state: trustedShortProviderText(feature.workflow_status?.name),
    description: trustedOptionalProviderText(description),
    ...(description ? { acceptanceCriteria: htmlAcceptance(description) } : {}),
    ...(feature.release?.name ? { sprint: trustedShortProviderText(feature.release.name) } : {}),
    comments: [],
    pullRequests: [],
    commits: [],
    branches: [],
    links: trustedProviderLinks([feature.url], {
      allowedHosts: ["*.aha.io"],
      providerName: "Aha! Roadmaps"
    }),
    capabilities: readerOnlyCapabilities()
  };
};

export const mapServiceNowStory = (story: ServiceNowStory, fallbackId: string): TrackedItem => {
  const id = story.sys_id ?? fallbackId;
  const description = story.description ?? undefined;

  return {
    provider: "servicenow-agile",
    id: trustedShortProviderText(id),
    key: trustedShortProviderText(story.number ?? id),
    title: trustedShortProviderText(story.short_description),
    state: trustedShortProviderText(fieldText(story.state)),
    description: trustedOptionalProviderText(description),
    ...(description ? { acceptanceCriteria: plainAcceptance(description) } : {}),
    ...(fieldText(story.sprint) ? { sprint: trustedShortProviderText(fieldText(story.sprint)) } : {}),
    comments: story.comments
      ? [{
          id: trustedShortProviderText(`${id}:comments`),
          body: trustedProviderText(story.comments),
          createdAt: trustedOptionalShortText(story.sys_updated_on)
        }]
      : [],
    pullRequests: [],
    commits: [],
    branches: [],
    links: [],
    capabilities: readerOnlyCapabilities()
  };
};

export const mapJiraAlignStory = (story: JiraAlignStory): TrackedItem => {
  const id = asId(story.id);
  const description = story.description ?? undefined;

  return {
    provider: "jira-align",
    id: trustedShortProviderText(id),
    key: trustedShortProviderText(id),
    title: trustedShortProviderText(story.title),
    state: trustedShortProviderText(fieldText(story.state)),
    description: trustedOptionalProviderText(description),
    ...(description ? { acceptanceCriteria: plainAcceptance(description) } : {}),
    ...(fieldText(story.sprint) ? { sprint: trustedShortProviderText(fieldText(story.sprint)) } : {}),
    comments: [],
    pullRequests: [],
    commits: [],
    branches: [],
    links: [],
    capabilities: readerOnlyCapabilities()
  };
};

export const mapRallyStory = (story: RallyStory, fallbackId: string): TrackedItem => {
  const id = asId(story.ObjectID) || fallbackId;
  const description = story.Description ?? undefined;

  return {
    provider: "rally",
    id: trustedShortProviderText(id),
    key: trustedShortProviderText(story.FormattedID ?? id),
    title: trustedShortProviderText(story.Name),
    state: trustedShortProviderText(story.ScheduleState),
    description: trustedOptionalProviderText(description),
    ...(description ? { acceptanceCriteria: htmlAcceptance(description) } : {}),
    ...(story.Iteration?._refObjectName
      ? { sprint: trustedShortProviderText(story.Iteration._refObjectName) }
      : {}),
    comments: [],
    pullRequests: [],
    commits: [],
    branches: [],
    links: [],
    capabilities: readerOnlyCapabilities()
  };
};

export const mapTargetprocessStory = (
  connection: TargetprocessConnection,
  story: TargetprocessStory
): TrackedItem => {
  const id = asId(story.Id);
  const description = story.Description ?? undefined;

  return {
    provider: connection.provider,
    id: trustedShortProviderText(id),
    key: trustedShortProviderText(id),
    title: trustedShortProviderText(story.Name),
    state: trustedShortProviderText(story.EntityState?.Name),
    description: trustedOptionalProviderText(description),
    ...(description ? { acceptanceCriteria: plainAcceptance(description) } : {}),
    ...(story.Iteration?.Name ? { sprint: trustedShortProviderText(story.Iteration.Name) } : {}),
    comments: [],
    pullRequests: [],
    commits: [],
    branches: [],
    links: [],
    capabilities: readerOnlyCapabilities()
  };
};

export const nativeFieldDiscovery = (
  provider: NativeFieldDiscovery["provider"],
  fields: readonly NativeFieldDescriptor[],
  workflowStates: readonly NativeWorkflowState[]
): NativeFieldDiscovery => ({
  fields,
  provider,
  suggestedMappings: suggestNativeFieldMappings(fields),
  workflowStates
});

export const mapProductboardNativeFields = (
  response: ProductboardCustomFieldDefinitionList
): readonly NativeFieldDescriptor[] => {
  const definitions = [
    ...arrayOrEmpty<ProductboardCustomFieldDefinition>(response.data),
    ...arrayOrEmpty<ProductboardCustomFieldDefinition>(response.custom_field_definitions)
  ];

  return definitions.map((definition) => ({
    ...(optionLabels(definition.options ?? []).length
      ? { allowedValues: optionLabels(definition.options ?? []) }
      : {}),
    custom: true,
    id: definition.id,
    name: definition.name,
    type: definition.type ?? definition.fieldType ?? "unknown"
  }));
};

export const ahaFeatureField = (definition: AhaCustomFieldDefinition): boolean =>
  !definition.custom_fieldable_type ||
  definition.custom_fieldable_type.toLowerCase() === "feature";

export const mapAhaNativeField = (
  definition: AhaCustomFieldDefinition
): NativeFieldDescriptor => ({
  custom: true,
  id: definition.key ?? String(definition.id),
  name: definition.name,
  type: definition.type ?? "unknown"
});

export const ahaFieldCanHaveOptions = (definition: AhaCustomFieldDefinition): boolean => {
  const type = (definition.type ?? "").toLowerCase();
  return ["choice", "option", "select", "tag"].some((candidate) => type.includes(candidate));
};

export const mapAhaWorkflowStates = (
  response: AhaWorkflowFeature
): readonly NativeWorkflowState[] => {
  const status = response.feature?.workflow_status;
  const statusRecord = asRecord(status);
  const name = fieldText(statusRecord.name) ?? fieldText(status);
  if (!name) {
    return [];
  }

  return [
    {
      ...(fieldText(statusRecord.category) ? { category: fieldText(statusRecord.category) } : {}),
      ...(fieldText(statusRecord.color) ? { color: fieldText(statusRecord.color) } : {}),
      ...(fieldText(statusRecord.id) ? { id: fieldText(statusRecord.id) } : {}),
      name
    }
  ];
};

export const mapServiceNowNativeFields = (
  fields: readonly ServiceNowDictionaryField[]
): readonly NativeFieldDescriptor[] =>
  fields.flatMap((field) => {
    if (!field.element) {
      return [];
    }

    return [
      {
        custom: field.element.startsWith("u_"),
        id: field.element,
        name: field.column_label ?? field.element,
        readOnly: asBoolean(field.read_only),
        required: asBoolean(field.mandatory),
        type: field.internal_type ?? "unknown"
      }
    ];
  });

export const mapServiceNowWorkflowStates = (
  choices: readonly ServiceNowChoice[]
): readonly NativeWorkflowState[] =>
  choices.flatMap((choice) => {
    const name = choice.label ?? asId(choice.value);
    if (!name) {
      return [];
    }

    return [{ ...(choice.value === undefined ? {} : { id: String(choice.value) }), name }];
  });

export const mapJiraAlignNativeFields = (
  fields: Record<string, unknown>
): readonly NativeFieldDescriptor[] =>
  Object.entries(fields).map(([key, value]) => {
    const field = asRecord(value);
    const schema = asRecord(field.schema);
    const allowedValues = optionLabels(arrayOrEmpty(field.allowedValues));

    return {
      ...(allowedValues.length ? { allowedValues } : {}),
      custom: key.startsWith("customfield_") || schema.customId !== undefined,
      id: fieldText(field.key) ?? key,
      name: fieldText(field.name) ?? key,
      required: asBoolean(field.required),
      type: fieldText(schema.type) ?? "unknown"
    };
  });

export const mapJiraAlignWorkflowStates = (
  fields: Record<string, unknown>
): readonly NativeWorkflowState[] => {
  const stateField =
    fields.state ??
    Object.values(fields).find((value) => {
      const field = asRecord(value);
      const name = `${fieldText(field.key) ?? ""} ${fieldText(field.name) ?? ""}`.toLowerCase();
      return name.includes("state") || name.includes("workflow status");
    });
  return optionRecords(arrayOrEmpty(asRecord(stateField).allowedValues)).flatMap((value) => {
    const name = fieldText(value.value) ?? fieldText(value.name) ?? fieldText(value.label);
    if (!name) {
      return [];
    }

    return [{ ...(fieldText(value.id) ? { id: fieldText(value.id) } : {}), name }];
  });
};

export const rallyTypeDefinitionId = (definition: RallyTypeDefinition | undefined): string => {
  if (definition?.ObjectID !== undefined) {
    return String(definition.ObjectID);
  }
  const ref = definition?._ref;
  const refId = ref?.split("/").filter(Boolean).at(-1);
  if (!refId) {
    throw new Error("Rally HierarchicalRequirement type definition was not found.");
  }

  return refId;
};

export const rallyScheduleStateAttribute = (attribute: RallyAttributeDefinition): boolean => {
  const name = `${attribute.ElementName ?? ""} ${attribute.Name ?? ""}`.toLowerCase();
  return name.includes("schedulestate") || name.includes("schedule state");
};

export const mapRallyNativeFields = (
  attributes: readonly RallyAttributeDefinition[]
): readonly NativeFieldDescriptor[] =>
  attributes.flatMap((attribute) => {
    const id = attribute.ElementName ?? attribute.Name ?? asId(attribute.ObjectID);
    if (!id) {
      return [];
    }

    return [
      {
        custom: attribute.Custom === true || id.startsWith("c_"),
        id,
        name: attribute.Name ?? attribute.ElementName ?? id,
        readOnly: attribute.ReadOnly === true,
        required: attribute.Required === true,
        type: attribute.Type ?? attribute.AttributeType ?? "unknown"
      }
    ];
  });

export const mapRallyWorkflowStates = (
  values: readonly RallyAllowedValue[]
): readonly NativeWorkflowState[] =>
  values.flatMap((value) => {
    const name = value.StringValue ?? value.Value ?? value.Name;
    return name ? [{ name }] : [];
  });

export const mapTargetprocessNativeFields = (metadata: unknown): readonly NativeFieldDescriptor[] => {
  const metadataRecord = asRecord(metadata);
  const entities = arrayOrEmpty<Record<string, unknown>>(
    metadataRecord.Entities ?? metadataRecord.entities
  );
  const userStory = entities.find((entity) =>
    targetprocessEntityTypeMatches(fieldText(entity.Name) ?? fieldText(entity.name))
  );
  const properties = arrayOrEmpty<Record<string, unknown>>(
    asRecord(userStory).Properties ?? asRecord(userStory).properties
  );
  const customFields = arrayOrEmpty<Record<string, unknown>>(
    metadataRecord.CustomFields ?? metadataRecord.customFields
  );

  return [
    ...properties.flatMap(mapTargetprocessPropertyField),
    ...customFields.flatMap((field) =>
      targetprocessCustomFieldForUserStory(field) ? mapTargetprocessCustomField(field) : []
    )
  ];
};

export const mapTargetprocessPropertyField = (
  field: Record<string, unknown>
): readonly NativeFieldDescriptor[] => {
  const name = fieldText(field.Name) ?? fieldText(field.name);
  if (!name) {
    return [];
  }

  return [
    {
      custom: false,
      id: name,
      name,
      required: asBoolean(field.Required ?? field.required),
      type: fieldText(field.Type) ?? fieldText(field.type) ?? "unknown"
    }
  ];
};

export const mapTargetprocessCustomField = (
  field: Record<string, unknown>
): readonly NativeFieldDescriptor[] => {
  const name = fieldText(field.Name) ?? fieldText(field.name);
  if (!name) {
    return [];
  }
  const allowedValues = optionLabels(
    arrayOrEmpty(field.Options ?? field.options ?? field.Values ?? field.values)
  );

  return [
    {
      ...(allowedValues.length ? { allowedValues } : {}),
      custom: true,
      id: targetprocessCustomFieldId(name),
      name,
      required: asBoolean(field.Required ?? field.required ?? field.IsRequired ?? field.isRequired),
      type:
        fieldText(field.FieldType) ??
        fieldText(field.fieldType) ??
        fieldText(field.Type) ??
        fieldText(field.type) ??
        "unknown"
    }
  ];
};

export const targetprocessCustomFieldForUserStory = (field: Record<string, unknown>): boolean =>
  targetprocessEntityTypeMatches(
    fieldText(field.EntityType) ??
      fieldText(field.entityType) ??
      fieldText(field.EntityKind) ??
      fieldText(field.entityKind)
  );

export const targetprocessEntityTypeMatches = (entityType: string | undefined): boolean =>
  normalizeIdentifier(entityType ?? "") === "userstory";

export const targetprocessCustomFieldId = (name: string): string => name.replace(/\s+/g, "");

export const mapTargetprocessWorkflowStates = (
  states: readonly Record<string, unknown>[]
): readonly NativeWorkflowState[] =>
  states.flatMap((state) => {
    const name = fieldText(state.Name) ?? fieldText(state.name);
    if (!name) {
      return [];
    }

    return [
      {
        ...(fieldText(state.Id) ?? fieldText(state.id)
          ? { id: fieldText(state.Id) ?? fieldText(state.id) }
          : {}),
        name
      }
    ];
  });

export const coverage = (
  provider: TrackedItem["provider"],
  sprintName: string,
  ids: readonly string[],
  linkedItemIds: readonly string[]
): SprintCoverage => calculateSprintCoverage(provider, sprintName, ids, linkedItemIds);

export const readerOnlyCapabilities = () =>
  createDefaultCapabilities({
    canWriteComments: false,
    canPushDesignSpec: false,
    canPushHandoffStatus: false
  });

export const plainAcceptance = (content: string): AcceptanceCriteria => ({
  format: "plain",
  content: trustedProviderText(content)
});

export const htmlAcceptance = (content: string): AcceptanceCriteria => ({
  format: "html",
  content: trustedProviderText(content)
});

export const ahaDescription = (description: unknown): string | undefined => {
  if (typeof description === "string") {
    return emptyToUndefined(description);
  }
  const record = asRecord(description);
  return fieldText(record.body) ?? fieldText(record.html_body) ?? fieldText(record.value);
};

export const fieldText = (value: unknown): string | undefined => {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === "string") {
    return emptyToUndefined(value);
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return emptyToUndefined(value.flatMap((entry) => fieldText(entry) ?? []).join(", "));
  }
  const record = asRecord(value);
  return (
    fieldText(record.name) ??
    fieldText(record.title) ??
    fieldText(record.display_value) ??
    fieldText(record.value)
  );
};

export const optionLabels = (values: readonly unknown[]): readonly string[] => {
  const labels = optionRecords(values).flatMap((value) => {
    const label =
      fieldText(value.name) ??
      fieldText(value.value) ??
      fieldText(value.label) ??
      fieldText(value.StringValue) ??
      fieldText(value.Value) ??
      fieldText(value.Name);
    return label ? [label] : [];
  });

  return [...new Set(labels)];
};

export const optionRecords = (values: readonly unknown[]): readonly Record<string, unknown>[] =>
  values.flatMap((value) => {
    const record = asRecord(value);
    return Object.keys(record).length > 0 ? [record] : [];
  });

export const asBoolean = (value: unknown): boolean => {
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value === "number") {
    return value !== 0;
  }
  if (typeof value === "string") {
    return ["true", "1", "yes"].includes(value.toLowerCase());
  }

  return false;
};

export const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

export const arrayOrEmpty = <TItem>(value: unknown): readonly TItem[] =>
  Array.isArray(value) ? (value as readonly TItem[]) : [];

export const asId = (value: string | number | undefined): string =>
  value === undefined ? "" : String(value);

export const emptyToUndefined = (value: string): string | undefined => {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
};

export const normalizeIdentifier = (value: string): string => value.replace(/\s+/g, "").toLowerCase();



export const trustedOptionalShortText = (value: string | undefined): string | undefined =>
  value === undefined ? undefined : trustedShortProviderText(value);

export const trustedOptionalProviderText = (value: string | undefined): string | undefined =>
  value === undefined ? undefined : trustedProviderText(value);
