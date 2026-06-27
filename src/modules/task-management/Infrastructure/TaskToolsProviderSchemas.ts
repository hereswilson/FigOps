
import { Schema } from "effect";

export const IdSchema = Schema.Union(Schema.String, Schema.Number);
export const NullableStringSchema = Schema.Union(Schema.String, Schema.Null);

export const MondayColumnValueResponseSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  text: Schema.optional(Schema.String),
  value: Schema.optional(Schema.String),
  type: Schema.optional(Schema.String)
});

export const MondayUpdateResponseSchema = Schema.Struct({
  id: Schema.optional(IdSchema),
  body: Schema.optional(Schema.String),
  text_body: Schema.optional(Schema.String),
  created_at: Schema.optional(Schema.String),
  creator: Schema.optional(
    Schema.Union(
      Schema.Struct({
        name: Schema.optional(Schema.String)
      }),
      Schema.Null
    )
  )
});

export const MondayItemResponseSchema = Schema.Struct({
  id: Schema.optional(IdSchema),
  name: Schema.optional(Schema.String),
  state: Schema.optional(Schema.String),
  url: Schema.optional(Schema.String),
  group: Schema.optional(
    Schema.Union(
      Schema.Struct({
        title: Schema.optional(Schema.String)
      }),
      Schema.Null
    )
  ),
  column_values: Schema.optional(Schema.Array(MondayColumnValueResponseSchema)),
  updates: Schema.optional(Schema.Array(MondayUpdateResponseSchema))
});

export const MondayItemsPageResponseSchema = Schema.Struct({
  cursor: Schema.optional(NullableStringSchema),
  items: Schema.optional(Schema.Array(MondayItemResponseSchema))
});

export const MondayItemDataSchema = Schema.Struct({
  items: Schema.optional(Schema.Array(MondayItemResponseSchema))
});

export const MondaySprintCoverageDataSchema = Schema.Struct({
  boards: Schema.optional(
    Schema.Array(
      Schema.Struct({
        items_page: Schema.optional(MondayItemsPageResponseSchema)
      })
    )
  )
});

export const MondayNextItemsPageDataSchema = Schema.Struct({
  next_items_page: Schema.optional(MondayItemsPageResponseSchema)
});

export const MondayCreateUpdateDataSchema = Schema.Struct({
  create_update: Schema.optional(
    Schema.Struct({
      id: Schema.optional(Schema.String)
    })
  )
});

export const MondayColumnMetadataSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  settings_str: Schema.optional(NullableStringSchema),
  title: Schema.optional(Schema.String),
  type: Schema.optional(Schema.String)
});

export const MondayGroupSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  title: Schema.optional(Schema.String)
});

export const MondayNativeFieldsDataSchema = Schema.Struct({
  boards: Schema.optional(
    Schema.Array(
      Schema.Struct({
        columns: Schema.optional(Schema.Array(MondayColumnMetadataSchema)),
        groups: Schema.optional(Schema.Array(MondayGroupSchema))
      })
    )
  )
});

export const TrelloCardResponseSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  shortLink: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String),
  desc: Schema.optional(Schema.String),
  closed: Schema.optional(Schema.Boolean),
  url: Schema.optional(Schema.String),
  labels: Schema.optional(
    Schema.Array(
      Schema.Struct({
        name: Schema.optional(Schema.String)
      })
    )
  )
});
export const TrelloCardListSchema = Schema.Array(TrelloCardResponseSchema);

export const TrelloActionResponseSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  type: Schema.optional(Schema.String),
  date: Schema.optional(Schema.String),
  data: Schema.optional(
    Schema.Struct({
      text: Schema.optional(Schema.String)
    })
  ),
  memberCreator: Schema.optional(
    Schema.Struct({
      fullName: Schema.optional(Schema.String),
      username: Schema.optional(Schema.String)
    })
  )
});
export const TrelloActionListSchema = Schema.Array(TrelloActionResponseSchema);

export const TrelloCustomFieldOptionSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  value: Schema.optional(
    Schema.Struct({
      text: Schema.optional(Schema.String)
    })
  )
});

export const TrelloCustomFieldSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String),
  options: Schema.optional(Schema.Array(TrelloCustomFieldOptionSchema)),
  type: Schema.optional(Schema.String)
});
export const TrelloCustomFieldListSchema = Schema.Array(TrelloCustomFieldSchema);

export const TrelloLabelSchema = Schema.Struct({
  color: Schema.optional(Schema.Union(Schema.String, Schema.Null)),
  id: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String)
});
export const TrelloLabelListSchema = Schema.Array(TrelloLabelSchema);

export const TrelloListSchema = Schema.Struct({
  closed: Schema.optional(Schema.Boolean),
  id: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String)
});
export const TrelloListListSchema = Schema.Array(TrelloListSchema);

export const ClickUpStatusSchema = Schema.Union(
  Schema.String,
  Schema.Struct({
    status: Schema.optional(Schema.String)
  })
);

export const ClickUpTaskResponseSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  custom_id: Schema.optional(NullableStringSchema),
  name: Schema.optional(Schema.String),
  markdown_description: Schema.optional(Schema.String),
  text_content: Schema.optional(Schema.String),
  description: Schema.optional(Schema.String),
  url: Schema.optional(Schema.String),
  archived: Schema.optional(Schema.Boolean),
  status: Schema.optional(ClickUpStatusSchema),
  list: Schema.optional(
    Schema.Struct({
      id: Schema.optional(Schema.String),
      name: Schema.optional(Schema.String)
    })
  )
});

export const ClickUpCommentResponseSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  comment_text: Schema.optional(Schema.String),
  comment: Schema.optional(
    Schema.Array(
      Schema.Struct({
        text: Schema.optional(Schema.String)
      })
    )
  ),
  date: Schema.optional(Schema.String),
  user: Schema.optional(
    Schema.Struct({
      username: Schema.optional(Schema.String),
      email: Schema.optional(Schema.String)
    })
  )
});

export const ClickUpCommentsResponseSchema = Schema.Struct({
  comments: Schema.optional(Schema.Array(ClickUpCommentResponseSchema))
});

export const ClickUpTasksResponseSchema = Schema.Struct({
  tasks: Schema.optional(Schema.Array(ClickUpTaskResponseSchema))
});

export const ClickUpCustomFieldSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String),
  type: Schema.optional(Schema.String),
  type_config: Schema.optional(
    Schema.Struct({
      options: Schema.optional(
        Schema.Array(
          Schema.Struct({
            name: Schema.optional(Schema.String)
          })
        )
      )
    })
  )
});

export const ClickUpCustomFieldsResponseSchema = Schema.Struct({
  fields: Schema.optional(Schema.Array(ClickUpCustomFieldSchema))
});

export const ClickUpStatusResponseSchema = Schema.Struct({
  color: Schema.optional(Schema.String),
  status: Schema.optional(Schema.String),
  type: Schema.optional(Schema.String)
});

export const ClickUpListResponseSchema = Schema.Struct({
  id: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String),
  statuses: Schema.optional(Schema.Array(ClickUpStatusResponseSchema))
});
