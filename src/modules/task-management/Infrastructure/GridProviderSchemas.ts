
import { Schema } from "effect";

export const UnknownRecordSchema = Schema.Record({ key: Schema.String, value: Schema.Unknown });
export const NullableStringSchema = Schema.Union(Schema.String, Schema.Null);
export const NullableNumberSchema = Schema.Union(Schema.Number, Schema.Null);
export const IdSchema = Schema.Union(Schema.Number, Schema.String);

export const PlannerTaskResponseSchema = Schema.Struct({
  id: Schema.String,
  title: Schema.optional(NullableStringSchema),
  percentComplete: Schema.optional(Schema.Number),
  bucketId: Schema.optional(Schema.String),
  planId: Schema.optional(Schema.String),
  createdDateTime: Schema.optional(NullableStringSchema),
  dueDateTime: Schema.optional(NullableStringSchema),
  completedDateTime: Schema.optional(NullableStringSchema),
  conversationThreadId: Schema.optional(NullableStringSchema)
});

export const PlannerTaskDetailsResponseSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  description: Schema.optional(NullableStringSchema),
  references: Schema.optional(UnknownRecordSchema)
});

export const PlannerBucketResponseSchema = Schema.Struct({
  id: Schema.String,
  name: Schema.optional(NullableStringSchema)
});

export const PlannerBucketListSchema = Schema.Struct({
  value: Schema.Array(PlannerBucketResponseSchema),
  "@odata.nextLink": Schema.optional(Schema.String)
});

export const PlannerTaskListSchema = Schema.Struct({
  value: Schema.Array(PlannerTaskResponseSchema),
  "@odata.nextLink": Schema.optional(Schema.String)
});

export const ProjectTaskResponseSchema = Schema.Struct({
  msdyn_projecttaskid: Schema.String,
  msdyn_subject: Schema.optional(NullableStringSchema),
  msdyn_description: Schema.optional(NullableStringSchema),
  msdyn_progress: Schema.optional(NullableNumberSchema),
  msdyn_sprintname: Schema.optional(NullableStringSchema),
  _msdyn_project_value: Schema.optional(NullableStringSchema)
});

export const ProjectTaskListSchema = Schema.Struct({
  value: Schema.Array(ProjectTaskResponseSchema),
  "@odata.nextLink": Schema.optional(Schema.String)
});

export const DataverseLocalizedLabelSchema = Schema.Struct({
  Label: Schema.optional(Schema.String)
});

export const DataverseDisplayNameSchema = Schema.Struct({
  UserLocalizedLabel: Schema.optional(DataverseLocalizedLabelSchema)
});

export const DataverseOptionSchema = Schema.Struct({
  Value: Schema.optional(IdSchema),
  Label: Schema.optional(DataverseDisplayNameSchema),
  Color: Schema.optional(Schema.String)
});

export const DataverseAttributeResponseSchema = Schema.Struct({
  LogicalName: Schema.optional(Schema.String),
  SchemaName: Schema.optional(Schema.String),
  DisplayName: Schema.optional(DataverseDisplayNameSchema),
  AttributeType: Schema.optional(Schema.String),
  IsCustomAttribute: Schema.optional(Schema.Boolean),
  IsValidForUpdate: Schema.optional(Schema.Boolean),
  RequiredLevel: Schema.optional(
    Schema.Struct({
      Value: Schema.optional(Schema.String)
    })
  ),
  OptionSet: Schema.optional(
    Schema.Struct({
      Options: Schema.optional(Schema.Array(DataverseOptionSchema))
    })
  )
});

export const DataverseAttributeListSchema = Schema.Struct({
  value: Schema.Array(DataverseAttributeResponseSchema),
  "@odata.nextLink": Schema.optional(Schema.String)
});

export const AirtableRecordResponseSchema = Schema.Struct({
  id: Schema.String,
  createdTime: Schema.optional(Schema.String),
  fields: Schema.optional(UnknownRecordSchema)
});

export const AirtableRecordListSchema = Schema.Struct({
  records: Schema.optional(Schema.Array(AirtableRecordResponseSchema)),
  offset: Schema.optional(Schema.String)
});

export const AirtableCommentResponseSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  text: Schema.optional(Schema.String),
  createdTime: Schema.optional(Schema.String),
  author: Schema.optional(
    Schema.Struct({
      name: Schema.optional(Schema.String),
      email: Schema.optional(Schema.String)
    })
  )
});

export const AirtableCommentsResponseSchema = Schema.Struct({
  comments: Schema.optional(Schema.Array(AirtableCommentResponseSchema))
});

export const AirtableChoiceSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  name: Schema.String,
  color: Schema.optional(Schema.String)
});

export const AirtableFieldSchema = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  type: Schema.String,
  options: Schema.optional(
    Schema.Struct({
      choices: Schema.optional(Schema.Array(AirtableChoiceSchema))
    })
  )
});

export const AirtableTableSchema = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  primaryFieldId: Schema.optional(Schema.String),
  fields: Schema.Array(AirtableFieldSchema)
});

export const AirtableBaseSchemaResponseSchema = Schema.Struct({
  tables: Schema.Array(AirtableTableSchema)
});

export const SmartsheetCellResponseSchema = Schema.Struct({
  columnId: IdSchema,
  displayValue: Schema.optional(Schema.String),
  value: Schema.optional(Schema.Unknown)
});

export const SmartsheetRowResponseSchema = Schema.Struct({
  id: Schema.Number,
  rowNumber: Schema.optional(Schema.Number),
  permalink: Schema.optional(Schema.String),
  cells: Schema.optional(Schema.Array(SmartsheetCellResponseSchema))
});

export const SmartsheetSheetResponseSchema = Schema.Struct({
  rows: Schema.optional(Schema.Array(SmartsheetRowResponseSchema)),
  pageNumber: Schema.optional(Schema.Number),
  totalPages: Schema.optional(Schema.Number)
});

export const SmartsheetCommentResponseSchema = Schema.Struct({
  id: Schema.optional(Schema.Number),
  text: Schema.optional(Schema.String),
  createdAt: Schema.optional(Schema.String),
  createdBy: Schema.optional(
    Schema.Struct({
      name: Schema.optional(Schema.String),
      email: Schema.optional(Schema.String)
    })
  )
});

export const SmartsheetDiscussionResponseSchema = Schema.Struct({
  id: Schema.optional(Schema.Number),
  comments: Schema.optional(Schema.Array(SmartsheetCommentResponseSchema))
});

export const SmartsheetDiscussionListResponseSchema = Schema.Struct({
  data: Schema.optional(Schema.Array(SmartsheetDiscussionResponseSchema)),
  pageNumber: Schema.optional(Schema.Number),
  totalPages: Schema.optional(Schema.Number)
});

export const SmartsheetColumnSchema = Schema.Struct({
  id: IdSchema,
  title: Schema.String,
  type: Schema.String,
  options: Schema.optional(Schema.Array(Schema.String)),
  locked: Schema.optional(Schema.Boolean),
  lockedForUser: Schema.optional(Schema.Boolean),
  systemColumnType: Schema.optional(Schema.String)
});

export const SmartsheetColumnListSchema = Schema.Struct({
  data: Schema.optional(Schema.Array(SmartsheetColumnSchema)),
  pageNumber: Schema.optional(Schema.Number),
  totalPages: Schema.optional(Schema.Number)
});
