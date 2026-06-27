
import { Schema } from "effect";

export const NullableStringSchema = Schema.Union(Schema.String, Schema.Null);
export const UnknownRecordSchema = Schema.Record({ key: Schema.String, value: Schema.Unknown });

export const ProductboardEntitySchema = Schema.Struct({
  id: Schema.String,
  type: Schema.optional(Schema.String),
  fields: Schema.optional(Schema.Unknown),
  links: Schema.optional(
    Schema.Struct({
      self: Schema.optional(Schema.String)
    })
  )
});
export type ProductboardEntity = Schema.Schema.Type<typeof ProductboardEntitySchema>;

export const ProductboardEntityListSchema = Schema.Struct({
  data: Schema.optional(Schema.Array(ProductboardEntitySchema)),
  links: Schema.optional(
    Schema.Struct({
      next: Schema.optional(NullableStringSchema)
    })
  )
});
export type ProductboardEntityList = Schema.Schema.Type<typeof ProductboardEntityListSchema>;

export const AhaFeatureSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  reference_num: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String),
  description: Schema.optional(Schema.Unknown),
  workflow_status: Schema.optional(
    Schema.Struct({
      name: Schema.optional(Schema.String)
    })
  ),
  release: Schema.optional(
    Schema.Struct({
      name: Schema.optional(Schema.String)
    })
  ),
  url: Schema.optional(Schema.String)
});
export type AhaFeature = Schema.Schema.Type<typeof AhaFeatureSchema>;

export const AhaFeatureEnvelopeSchema = Schema.Struct({
  feature: Schema.optional(Schema.Union(AhaFeatureSchema, Schema.Null))
});
export type AhaFeatureEnvelope = Schema.Schema.Type<typeof AhaFeatureEnvelopeSchema>;

export const AhaFeatureListSchema = Schema.Struct({
  features: Schema.optional(Schema.Array(AhaFeatureSchema)),
  pagination: Schema.optional(
    Schema.Union(
      Schema.Array(
        Schema.Struct({
          current_page: Schema.optional(Schema.Number),
          total_pages: Schema.optional(Schema.Number)
        })
      ),
      Schema.Struct({
        current_page: Schema.optional(Schema.Number),
        total_pages: Schema.optional(Schema.Number)
      })
    )
  )
});
export type AhaFeatureList = Schema.Schema.Type<typeof AhaFeatureListSchema>;

export const ServiceNowStorySchema = Schema.Struct({
  sys_id: Schema.optional(Schema.String),
  number: Schema.optional(Schema.String),
  short_description: Schema.optional(Schema.String),
  description: Schema.optional(NullableStringSchema),
  state: Schema.optional(Schema.Unknown),
  sprint: Schema.optional(Schema.Unknown),
  comments: Schema.optional(NullableStringSchema),
  sys_updated_on: Schema.optional(Schema.String)
});
export type ServiceNowStory = Schema.Schema.Type<typeof ServiceNowStorySchema>;

export const ServiceNowStoryEnvelopeSchema = Schema.Struct({
  result: Schema.optional(Schema.Union(ServiceNowStorySchema, Schema.Null))
});
export type ServiceNowStoryEnvelope = Schema.Schema.Type<typeof ServiceNowStoryEnvelopeSchema>;

export const ServiceNowStoryListSchema = Schema.Struct({
  result: Schema.optional(Schema.Array(ServiceNowStorySchema))
});
export type ServiceNowStoryList = Schema.Schema.Type<typeof ServiceNowStoryListSchema>;

export const JiraAlignStorySchema = Schema.Struct({
  id: Schema.optional(Schema.Number),
  title: Schema.optional(Schema.String),
  description: Schema.optional(NullableStringSchema),
  state: Schema.optional(Schema.Unknown),
  sprint: Schema.optional(Schema.Unknown),
  releaseVehicleIds: Schema.optional(Schema.Array(Schema.Number))
});
export type JiraAlignStory = Schema.Schema.Type<typeof JiraAlignStorySchema>;

export const JiraAlignStoryListSchema = Schema.Array(JiraAlignStorySchema);

export const RallyStorySchema = Schema.Struct({
  ObjectID: Schema.optional(Schema.Number),
  FormattedID: Schema.optional(Schema.String),
  Name: Schema.optional(Schema.String),
  Description: Schema.optional(NullableStringSchema),
  ScheduleState: Schema.optional(Schema.String),
  Iteration: Schema.optional(
    Schema.Union(
      Schema.Struct({
        _refObjectName: Schema.optional(Schema.String)
      }),
      Schema.Null
    )
  )
});
export type RallyStory = Schema.Schema.Type<typeof RallyStorySchema>;

export const RallyStoryEnvelopeSchema = Schema.Struct({
  HierarchicalRequirement: Schema.optional(RallyStorySchema),
  Errors: Schema.optional(Schema.Array(Schema.String)),
  Warnings: Schema.optional(Schema.Array(Schema.String))
});
export type RallyStoryEnvelope = Schema.Schema.Type<typeof RallyStoryEnvelopeSchema>;

export const RallyQueryResultSchema = Schema.Struct({
  QueryResult: Schema.optional(
    Schema.Struct({
      Results: Schema.optional(Schema.Array(RallyStorySchema)),
      TotalResultCount: Schema.optional(Schema.Number)
    })
  )
});
export type RallyQueryResult = Schema.Schema.Type<typeof RallyQueryResultSchema>;

export const TargetprocessStorySchema = Schema.Struct({
  Id: Schema.optional(Schema.Number),
  Name: Schema.optional(Schema.String),
  Description: Schema.optional(NullableStringSchema),
  EntityState: Schema.optional(
    Schema.Struct({
      Name: Schema.optional(Schema.String)
    })
  ),
  Iteration: Schema.optional(
    Schema.Union(
      Schema.Struct({
        Name: Schema.optional(Schema.String)
      }),
      Schema.Null
    )
  )
});
export type TargetprocessStory = Schema.Schema.Type<typeof TargetprocessStorySchema>;

export const TargetprocessStoryListSchema = Schema.Struct({
  Items: Schema.optional(Schema.Array(TargetprocessStorySchema)),
  Next: Schema.optional(Schema.Union(Schema.String, Schema.Null))
});
export type TargetprocessStoryList = Schema.Schema.Type<typeof TargetprocessStoryListSchema>;

export const ProductboardCustomFieldDefinitionSchema = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  type: Schema.optional(Schema.String),
  fieldType: Schema.optional(Schema.String),
  options: Schema.optional(Schema.Array(Schema.Unknown))
});
export type ProductboardCustomFieldDefinition = Schema.Schema.Type<
  typeof ProductboardCustomFieldDefinitionSchema
>;

export const ProductboardCustomFieldDefinitionListSchema = Schema.Struct({
  data: Schema.optional(Schema.Array(ProductboardCustomFieldDefinitionSchema)),
  custom_field_definitions: Schema.optional(Schema.Array(ProductboardCustomFieldDefinitionSchema))
});
export type ProductboardCustomFieldDefinitionList = Schema.Schema.Type<
  typeof ProductboardCustomFieldDefinitionListSchema
>;

export const AhaCustomFieldDefinitionSchema = Schema.Struct({
  id: Schema.Union(Schema.String, Schema.Number),
  key: Schema.optional(Schema.String),
  name: Schema.String,
  type: Schema.optional(Schema.String),
  custom_fieldable_type: Schema.optional(Schema.String)
});
export type AhaCustomFieldDefinition = Schema.Schema.Type<typeof AhaCustomFieldDefinitionSchema>;

export const AhaCustomFieldDefinitionListSchema = Schema.Struct({
  custom_field_definitions: Schema.optional(Schema.Array(AhaCustomFieldDefinitionSchema))
});
export type AhaCustomFieldDefinitionList = Schema.Schema.Type<typeof AhaCustomFieldDefinitionListSchema>;

export const AhaCustomFieldOptionsSchema = Schema.Struct({
  custom_field_options: Schema.optional(Schema.Array(Schema.Unknown)),
  options: Schema.optional(Schema.Array(Schema.Unknown))
});
export type AhaCustomFieldOptions = Schema.Schema.Type<typeof AhaCustomFieldOptionsSchema>;

export const AhaWorkflowFeatureSchema = Schema.Struct({
  feature: Schema.optional(
    Schema.Struct({
      workflow_status: Schema.optional(Schema.Unknown)
    })
  )
});
export type AhaWorkflowFeature = Schema.Schema.Type<typeof AhaWorkflowFeatureSchema>;

export const ServiceNowDictionaryFieldSchema = Schema.Struct({
  element: Schema.optional(Schema.String),
  column_label: Schema.optional(Schema.String),
  internal_type: Schema.optional(Schema.String),
  mandatory: Schema.optional(Schema.Unknown),
  read_only: Schema.optional(Schema.Unknown)
});
export type ServiceNowDictionaryField = Schema.Schema.Type<typeof ServiceNowDictionaryFieldSchema>;

export const ServiceNowDictionaryResponseSchema = Schema.Struct({
  result: Schema.optional(Schema.Array(ServiceNowDictionaryFieldSchema))
});
export type ServiceNowDictionaryResponse = Schema.Schema.Type<typeof ServiceNowDictionaryResponseSchema>;

export const ServiceNowChoiceSchema = Schema.Struct({
  value: Schema.optional(Schema.Union(Schema.String, Schema.Number)),
  label: Schema.optional(Schema.String)
});
export type ServiceNowChoice = Schema.Schema.Type<typeof ServiceNowChoiceSchema>;

export const ServiceNowChoiceResponseSchema = Schema.Struct({
  result: Schema.optional(Schema.Array(ServiceNowChoiceSchema))
});
export type ServiceNowChoiceResponse = Schema.Schema.Type<typeof ServiceNowChoiceResponseSchema>;

export const JiraAlignEditMetaResponseSchema = Schema.Struct({
  fields: Schema.optional(UnknownRecordSchema)
});
export type JiraAlignEditMetaResponse = Schema.Schema.Type<typeof JiraAlignEditMetaResponseSchema>;

export const RallyTypeDefinitionSchema = Schema.Struct({
  ObjectID: Schema.optional(Schema.Number),
  _ref: Schema.optional(Schema.String)
});
export type RallyTypeDefinition = Schema.Schema.Type<typeof RallyTypeDefinitionSchema>;

export const RallyTypeDefinitionResponseSchema = Schema.Struct({
  QueryResult: Schema.optional(
    Schema.Struct({
      Results: Schema.optional(Schema.Array(RallyTypeDefinitionSchema))
    })
  )
});
export type RallyTypeDefinitionResponse = Schema.Schema.Type<typeof RallyTypeDefinitionResponseSchema>;

export const RallyAttributeDefinitionSchema = Schema.Struct({
  ObjectID: Schema.optional(Schema.Number),
  ElementName: Schema.optional(Schema.String),
  Name: Schema.optional(Schema.String),
  Type: Schema.optional(Schema.String),
  AttributeType: Schema.optional(Schema.String),
  Custom: Schema.optional(Schema.Boolean),
  ReadOnly: Schema.optional(Schema.Boolean),
  Required: Schema.optional(Schema.Boolean),
  AllowedValues: Schema.optional(Schema.Unknown)
});
export type RallyAttributeDefinition = Schema.Schema.Type<typeof RallyAttributeDefinitionSchema>;

export const RallyAttributeDefinitionResponseSchema = Schema.Struct({
  QueryResult: Schema.optional(
    Schema.Struct({
      Results: Schema.optional(Schema.Array(RallyAttributeDefinitionSchema))
    })
  )
});
export type RallyAttributeDefinitionResponse = Schema.Schema.Type<
  typeof RallyAttributeDefinitionResponseSchema
>;

export const RallyAllowedValueSchema = Schema.Struct({
  StringValue: Schema.optional(Schema.String),
  Value: Schema.optional(Schema.String),
  Name: Schema.optional(Schema.String)
});
export type RallyAllowedValue = Schema.Schema.Type<typeof RallyAllowedValueSchema>;

export const RallyAllowedValuesResponseSchema = Schema.Struct({
  QueryResult: Schema.optional(
    Schema.Struct({
      Results: Schema.optional(Schema.Array(RallyAllowedValueSchema))
    })
  )
});

export const TargetprocessEntityStatesResponseSchema = Schema.Struct({
  Items: Schema.optional(Schema.Array(UnknownRecordSchema))
});
export type TargetprocessEntityStatesResponse = Schema.Schema.Type<
  typeof TargetprocessEntityStatesResponseSchema
>;
