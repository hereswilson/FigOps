
import { Schema } from "effect";

export const IdSchema = Schema.Union(Schema.Number, Schema.String);
export const NullableStringObjectSchema = <T extends Schema.Schema.Any>(schema: T) =>
  Schema.Union(schema, Schema.Null);

export const GitHubIssueResponseSchema = Schema.Struct({
  id: Schema.optional(IdSchema),
  number: Schema.optional(IdSchema),
  title: Schema.optional(Schema.String),
  state: Schema.optional(Schema.String),
  body: Schema.optional(Schema.String),
  html_url: Schema.optional(Schema.String),
  milestone: Schema.optional(
    NullableStringObjectSchema(
      Schema.Struct({
        title: Schema.optional(Schema.String)
      })
    )
  ),
  pull_request: Schema.optional(Schema.Unknown)
});
export const GitHubIssueListSchema = Schema.Array(GitHubIssueResponseSchema);

export const GitHubCommentResponseSchema = Schema.Struct({
  id: Schema.optional(IdSchema),
  body: Schema.optional(Schema.String),
  created_at: Schema.optional(Schema.String),
  user: Schema.optional(
    Schema.Struct({
      login: Schema.optional(Schema.String)
    })
  )
});
export const GitHubCommentListSchema = Schema.Array(GitHubCommentResponseSchema);

export const GitHubLabelResponseSchema = Schema.Struct({
  id: Schema.optional(IdSchema),
  name: Schema.optional(Schema.String),
  color: Schema.optional(Schema.String)
});
export const GitHubLabelListSchema = Schema.Array(GitHubLabelResponseSchema);

export const GitHubMilestoneResponseSchema = Schema.Struct({
  number: Schema.optional(IdSchema),
  state: Schema.optional(Schema.String),
  title: Schema.optional(Schema.String)
});
export const GitHubMilestoneListSchema = Schema.Array(GitHubMilestoneResponseSchema);

export const GitLabIssueResponseSchema = Schema.Struct({
  id: Schema.optional(IdSchema),
  iid: Schema.optional(IdSchema),
  title: Schema.optional(Schema.String),
  state: Schema.optional(Schema.String),
  description: Schema.optional(Schema.String),
  web_url: Schema.optional(Schema.String),
  iteration: Schema.optional(
    NullableStringObjectSchema(
      Schema.Struct({
        title: Schema.optional(Schema.String)
      })
    )
  ),
  milestone: Schema.optional(
    NullableStringObjectSchema(
      Schema.Struct({
        title: Schema.optional(Schema.String)
      })
    )
  )
});
export const GitLabIssueListSchema = Schema.Array(GitLabIssueResponseSchema);

export const GitLabNoteResponseSchema = Schema.Struct({
  id: Schema.optional(IdSchema),
  body: Schema.optional(Schema.String),
  created_at: Schema.optional(Schema.String),
  system: Schema.optional(Schema.Boolean),
  author: Schema.optional(
    Schema.Struct({
      name: Schema.optional(Schema.String),
      username: Schema.optional(Schema.String)
    })
  )
});
export const GitLabNoteListSchema = Schema.Array(GitLabNoteResponseSchema);

export const GitLabLabelResponseSchema = Schema.Struct({
  id: Schema.optional(IdSchema),
  name: Schema.optional(Schema.String),
  color: Schema.optional(Schema.String)
});
export const GitLabLabelListSchema = Schema.Array(GitLabLabelResponseSchema);

export const GitLabMilestoneResponseSchema = Schema.Struct({
  id: Schema.optional(IdSchema),
  state: Schema.optional(Schema.String),
  title: Schema.optional(Schema.String)
});
export const GitLabMilestoneListSchema = Schema.Array(GitLabMilestoneResponseSchema);

export const BitbucketContentSchema = Schema.Struct({
  raw: Schema.optional(Schema.String),
  html: Schema.optional(Schema.String)
});

export const BitbucketHtmlLinkSchema = Schema.Struct({
  href: Schema.optional(Schema.String)
});

export const BitbucketIssueResponseSchema = Schema.Struct({
  id: Schema.optional(IdSchema),
  title: Schema.optional(Schema.String),
  state: Schema.optional(Schema.String),
  content: Schema.optional(BitbucketContentSchema),
  links: Schema.optional(
    Schema.Struct({
      html: Schema.optional(BitbucketHtmlLinkSchema)
    })
  ),
  milestone: Schema.optional(
    Schema.Struct({
      name: Schema.optional(Schema.String)
    })
  )
});
export const BitbucketIssuePageSchema = Schema.Struct({
  next: Schema.optional(Schema.String),
  values: Schema.optional(Schema.Array(BitbucketIssueResponseSchema))
});

export const BitbucketCommentResponseSchema = Schema.Struct({
  id: Schema.optional(IdSchema),
  content: Schema.optional(BitbucketContentSchema),
  created_on: Schema.optional(Schema.String),
  user: Schema.optional(
    Schema.Struct({
      display_name: Schema.optional(Schema.String),
      nickname: Schema.optional(Schema.String)
    })
  )
});
export const BitbucketCommentPageSchema = Schema.Struct({
  next: Schema.optional(Schema.String),
  values: Schema.optional(Schema.Array(BitbucketCommentResponseSchema))
});

export const BitbucketNamedValueSchema = Schema.Struct({
  id: Schema.optional(IdSchema),
  name: Schema.optional(Schema.String)
});
export const BitbucketNamedValuePageSchema = Schema.Struct({
  next: Schema.optional(Schema.String),
  values: Schema.optional(Schema.Array(BitbucketNamedValueSchema))
});
