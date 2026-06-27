
import { Schema } from "effect";

export const NullableStringSchema = Schema.Union(Schema.String, Schema.Null);
export const StringNumberOrNullSchema = Schema.Union(Schema.String, Schema.Number, Schema.Null);

export const WrikeCustomFieldSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  value: Schema.optional(StringNumberOrNullSchema)
});

export const WrikeCustomFieldDefinitionSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  title: Schema.optional(Schema.String),
  type: Schema.optional(Schema.String),
  settings: Schema.optional(
    Schema.Struct({
      values: Schema.optional(Schema.Array(Schema.String))
    })
  )
});

export const WrikeCustomFieldDefinitionEnvelopeSchema = Schema.Struct({
  data: Schema.Array(WrikeCustomFieldDefinitionSchema)
});

export const WrikeTaskSchema = Schema.Struct({
  id: Schema.String,
  title: Schema.optional(Schema.String),
  status: Schema.optional(Schema.String),
  description: Schema.optional(Schema.String),
  permalink: Schema.optional(Schema.String),
  customFields: Schema.optional(Schema.Array(WrikeCustomFieldSchema))
});

export const WrikeTaskEnvelopeSchema = Schema.Struct({
  data: Schema.Array(WrikeTaskSchema),
  nextPageToken: Schema.optional(Schema.String)
});

export const BasecampPersonSchema = Schema.Struct({
  name: Schema.optional(Schema.String)
});

export const BasecampTodoSchema = Schema.Struct({
  id: Schema.Number,
  status: Schema.optional(Schema.String),
  title: Schema.optional(Schema.String),
  app_url: Schema.optional(Schema.String),
  comments_count: Schema.optional(Schema.Number),
  comments_url: Schema.optional(Schema.String),
  parent: Schema.optional(
    Schema.Struct({
      title: Schema.optional(Schema.String)
    })
  ),
  description: Schema.optional(Schema.String),
  completed: Schema.optional(Schema.Boolean),
  content: Schema.optional(Schema.String)
});

export const BasecampTodoListSchema = Schema.Array(BasecampTodoSchema);

export const BasecampCommentSchema = Schema.Struct({
  id: Schema.Number,
  content: Schema.optional(Schema.String),
  created_at: Schema.optional(Schema.String),
  creator: Schema.optional(BasecampPersonSchema)
});

export const BasecampCommentListSchema = Schema.Array(BasecampCommentSchema);

export const ShortcutStorySchema = Schema.Struct({
  id: Schema.Number,
  name: Schema.optional(Schema.String),
  description: Schema.optional(NullableStringSchema),
  app_url: Schema.optional(Schema.String),
  archived: Schema.optional(Schema.Boolean),
  completed: Schema.optional(Schema.Boolean),
  workflow_state: Schema.optional(
    Schema.Struct({
      name: Schema.optional(Schema.String)
    })
  ),
  labels: Schema.optional(
    Schema.Array(
      Schema.Struct({
        name: Schema.optional(Schema.String)
      })
    )
  )
});

export const ShortcutStoryListSchema = Schema.Array(ShortcutStorySchema);

export const ShortcutCommentSchema = Schema.Struct({
  id: Schema.Number,
  text: Schema.optional(Schema.String),
  created_at: Schema.optional(Schema.String),
  author_id: Schema.optional(Schema.String)
});

export const ShortcutCommentListSchema = Schema.Array(ShortcutCommentSchema);

export const ShortcutWorkflowStateSchema = Schema.Struct({
  color: Schema.optional(Schema.String),
  id: Schema.optional(Schema.Number),
  name: Schema.optional(Schema.String),
  type: Schema.optional(Schema.String)
});

export const ShortcutWorkflowSchema = Schema.Struct({
  id: Schema.optional(Schema.Number),
  name: Schema.optional(Schema.String),
  states: Schema.optional(Schema.Array(ShortcutWorkflowStateSchema))
});

export const ShortcutWorkflowListSchema = Schema.Array(ShortcutWorkflowSchema);

export const ShortcutLabelSchema = Schema.Struct({
  id: Schema.optional(Schema.Number),
  name: Schema.optional(Schema.String)
});

export const ShortcutLabelListSchema = Schema.Array(ShortcutLabelSchema);

export const HeightTaskSchema = Schema.Struct({
  id: Schema.String,
  index: Schema.optional(Schema.Number),
  name: Schema.optional(Schema.String),
  description: Schema.optional(NullableStringSchema),
  status: Schema.optional(Schema.String),
  completed: Schema.optional(Schema.Boolean),
  url: Schema.optional(Schema.String),
  lists: Schema.optional(
    Schema.Array(
      Schema.Struct({
        id: Schema.optional(Schema.String),
        name: Schema.optional(Schema.String)
      })
    )
  )
});

export const HeightTaskListEnvelopeSchema = Schema.Struct({
  list: Schema.Array(HeightTaskSchema)
});

export const HeightActivitySchema = Schema.Struct({
  id: Schema.String,
  type: Schema.optional(Schema.String),
  message: Schema.optional(Schema.String),
  createdAt: Schema.optional(Schema.String),
  createdUserId: Schema.optional(Schema.String)
});

export const HeightActivityListEnvelopeSchema = Schema.Struct({
  list: Schema.Array(HeightActivitySchema)
});
