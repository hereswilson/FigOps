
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
import {
  trustedProviderLinks,
  trustedProviderText,
  trustedShortProviderText
} from "./ProviderContentTrust";
import {
  calculateIdentifierGroupSprintCoverage,
  calculateSprintCoverage
} from "./SprintCoverageCalculator";
import type {
  BasecampCommentResponse,
  BasecampTodoResponse,
  HeightActivityResponse,
  HeightTaskResponse,
  ShortcutCommentResponse,
  ShortcutLabelResponse,
  ShortcutStoryResponse,
  ShortcutWorkflowResponse,
  WrikeConnection,
  WrikeCustomFieldDefinitionResponse,
  WrikeCustomFieldResponse,
  WrikeTaskResponse
} from "./LightweightProjectProviderTypes";

export const mapWrikeTask = (task: WrikeTaskResponse, connection: WrikeConnection): TrackedItem => {
  const acceptance = wrikeAcceptanceCriteria(task, connection);
  const sprint = wrikeCustomFieldValue(task.customFields, connection.fieldMappings?.sprint);

  return {
    provider: "wrike",
    id: trustedShortProviderText(task.id),
    key: trustedShortProviderText(task.id),
    title: trustedShortProviderText(task.title),
    state: trustedShortProviderText(task.status),
    description: trustedOptionalProviderText(task.description),
    ...(acceptance ? { acceptanceCriteria: acceptance } : {}),
    ...(sprint ? { sprint: trustedShortProviderText(sprint) } : {}),
    comments: [],
    pullRequests: [],
    commits: [],
    branches: [],
    links: trustedProviderLinks([task.permalink], {
      allowedHosts: ["www.wrike.com"],
      providerName: "Wrike"
    }),
    capabilities: writableIssueTrackerCapabilities()
  };
};

export const wrikeAcceptanceCriteria = (
  task: WrikeTaskResponse,
  connection: WrikeConnection
): TrackedItem["acceptanceCriteria"] => {
  const mapped = wrikeCustomFieldValue(task.customFields, connection.fieldMappings?.acceptanceCriteria);
  if (mapped) {
    return { format: "plain", content: trustedProviderText(mapped) };
  }
  if (task.description) {
    return { format: "html", content: trustedProviderText(task.description) };
  }

  return undefined;
};

export const wrikeCustomFieldValue = (
  fields: readonly WrikeCustomFieldResponse[] | undefined,
  fieldId: string | undefined
): string | undefined => {
  if (!fieldId) {
    return undefined;
  }
  const value = fields?.find((field) => field.id === fieldId)?.value;
  return value === undefined || value === null ? undefined : String(value);
};

export const mapWrikeCustomFieldDefinition = (
  field: WrikeCustomFieldDefinitionResponse
): readonly NativeFieldDescriptor[] => {
  if (!field.id) {
    return [];
  }

  const allowedValues = field.settings?.values?.filter((value) => value.length > 0) ?? [];
  return [
    {
      ...(allowedValues.length > 0 ? { allowedValues } : {}),
      custom: true,
      id: field.id,
      name: field.title ?? field.id,
      type: field.type ?? "custom"
    }
  ];
};

export const wrikeBuiltInFields = (): readonly NativeFieldDescriptor[] => [
  { custom: false, id: "title", name: "Title", type: "string" },
  { custom: false, id: "description", name: "Description / Acceptance Criteria", type: "html" },
  { custom: false, id: "status", name: "Status", type: "enum" },
  { custom: false, id: "permalink", name: "Task URL", type: "url" }
];

export const wrikeBuiltInWorkflowStates = (): readonly NativeWorkflowState[] => [
  { category: "built-in", name: "Active" },
  { category: "built-in", name: "Completed" },
  { category: "built-in", name: "Deferred" },
  { category: "built-in", name: "Cancelled" }
];

export const mapBasecampTodo = (
  todo: BasecampTodoResponse,
  comments: readonly BasecampCommentResponse[]
): TrackedItem => {
  const description = todo.description;

  return {
    provider: "basecamp",
    id: trustedShortProviderText(String(todo.id)),
    key: trustedShortProviderText(String(todo.id)),
    title: trustedShortProviderText(todo.title ?? todo.content),
    state: trustedShortProviderText(todo.status ?? (todo.completed ? "completed" : "active")),
    description: trustedOptionalProviderText(description),
    ...(description
      ? { acceptanceCriteria: { format: "html" as const, content: trustedProviderText(description) } }
      : {}),
    ...(todo.parent?.title ? { sprint: trustedShortProviderText(todo.parent.title) } : {}),
    comments: comments.map(mapBasecampComment),
    pullRequests: [],
    commits: [],
    branches: [],
    links: trustedProviderLinks([todo.app_url], {
      allowedHosts: ["3.basecamp.com"],
      providerName: "Basecamp"
    }),
    capabilities: writableIssueTrackerCapabilities()
  };
};

export const mapBasecampComment = (comment: BasecampCommentResponse): TrackerComment => ({
  id: trustedShortProviderText(String(comment.id)),
  author: trustedOptionalShortText(comment.creator?.name),
  body: trustedProviderText(comment.content),
  createdAt: trustedOptionalShortText(comment.created_at)
});

export const basecampNativeFields = (): readonly NativeFieldDescriptor[] => [
  { custom: false, id: "title", name: "Title", type: "string" },
  { custom: false, id: "description", name: "Description / Acceptance Criteria", type: "html" },
  { custom: false, id: "completed", name: "Completed", type: "boolean" },
  { custom: false, id: "parent.title", name: "To-do list / Sprint", type: "string" }
];

export const mapShortcutStory = (
  story: ShortcutStoryResponse,
  comments: readonly ShortcutCommentResponse[]
): TrackedItem => {
  const id = String(story.id);
  const sprint = firstNamedLabel(story.labels);

  return {
    provider: "shortcut",
    id: trustedShortProviderText(id),
    key: trustedShortProviderText(id),
    title: trustedShortProviderText(story.name),
    state: trustedShortProviderText(shortcutState(story)),
    description: trustedOptionalProviderText(story.description ?? undefined),
    ...(story.description
      ? { acceptanceCriteria: { format: "markdown" as const, content: trustedProviderText(story.description) } }
      : {}),
    ...(sprint ? { sprint: trustedShortProviderText(sprint) } : {}),
    comments: comments.map(mapShortcutComment),
    pullRequests: [],
    commits: [],
    branches: [],
    links: trustedProviderLinks([story.app_url], {
      allowedHosts: ["app.shortcut.com"],
      providerName: "Shortcut"
    }),
    capabilities: writableIssueTrackerCapabilities()
  };
};

export const mapShortcutComment = (comment: ShortcutCommentResponse): TrackerComment => ({
  id: trustedShortProviderText(String(comment.id)),
  author: trustedOptionalShortText(comment.author_id),
  body: trustedProviderText(comment.text),
  createdAt: trustedOptionalShortText(comment.created_at)
});

export const shortcutState = (story: ShortcutStoryResponse): string => {
  if (story.archived) {
    return "Archived";
  }
  if (story.completed) {
    return "Completed";
  }

  return story.workflow_state?.name ?? "Open";
};

export const firstNamedLabel = (
  labels: readonly { readonly name?: string }[] | undefined
): string | undefined => labels?.find((label) => label.name)?.name;

export const shortcutNativeFields = (
  labels: readonly ShortcutLabelResponse[]
): readonly NativeFieldDescriptor[] => [
  { custom: false, id: "name", name: "Title", type: "string" },
  { custom: false, id: "description", name: "Description / Acceptance Criteria", type: "markdown" },
  { custom: false, id: "workflow_state_id", name: "Handoff Status", type: "workflowState" },
  { custom: false, id: "iteration_id", name: "Iteration / Sprint", type: "iteration" },
  {
    allowedValues: labels.flatMap((label) => (label.name ? [label.name] : [])),
    custom: false,
    id: "label_ids",
    name: "Labels",
    type: "label[]"
  },
  { custom: false, id: "story_type", name: "Story Type", type: "enum" }
];

export const mapShortcutWorkflowStates = (
  workflow: ShortcutWorkflowResponse
): readonly NativeWorkflowState[] =>
  (workflow.states ?? []).flatMap((state) =>
    state.name
      ? [
          {
            ...(state.type ? { category: state.type } : {}),
            ...(state.color ? { color: state.color } : {}),
            ...(state.id === undefined ? {} : { id: String(state.id) }),
            name: state.name
          }
        ]
      : []
  );

export const mapHeightTask = (
  task: HeightTaskResponse,
  fallbackId: string,
  activities: readonly HeightActivityResponse[]
): TrackedItem => {
  const key = task.index === undefined ? fallbackId : `T-${task.index}`;
  const sprint = task.lists?.find((list) => list.name)?.name;

  return {
    provider: "height",
    id: trustedShortProviderText(task.id),
    key: trustedShortProviderText(key),
    title: trustedShortProviderText(task.name),
    state: trustedShortProviderText(task.status ?? (task.completed ? "completed" : "open")),
    description: trustedOptionalProviderText(task.description ?? undefined),
    ...(task.description
      ? { acceptanceCriteria: { format: "plain" as const, content: trustedProviderText(task.description) } }
      : {}),
    ...(sprint ? { sprint: trustedShortProviderText(sprint) } : {}),
    comments: activities.flatMap((activity) =>
      activity.type === "comment" ? [mapHeightActivity(activity)] : []
    ),
    pullRequests: [],
    commits: [],
    branches: [],
    links: trustedProviderLinks([task.url], {
      allowedHosts: ["height.app"],
      providerName: "Height"
    }),
    capabilities: writableIssueTrackerCapabilities()
  };
};

export const mapHeightActivity = (activity: HeightActivityResponse): TrackerComment => ({
  id: trustedShortProviderText(activity.id),
  author: trustedOptionalShortText(activity.createdUserId),
  body: trustedProviderText(activity.message),
  createdAt: trustedOptionalShortText(activity.createdAt)
});

export const heightNativeFields = (): readonly NativeFieldDescriptor[] => [
  { custom: false, id: "name", name: "Name", type: "string" },
  { custom: false, id: "description", name: "Description / Acceptance Criteria", type: "plain" },
  { custom: false, id: "status", name: "Handoff Status", type: "string" },
  { custom: false, id: "lists", name: "Lists / Sprint", type: "list[]" },
  { custom: false, id: "url", name: "Task URL", type: "url" }
];

export const heightTaskIdentifiers = (task: HeightTaskResponse): readonly string[] => [
  task.id,
  ...(task.index === undefined ? [] : [`T-${task.index}`])
];

export const writableIssueTrackerCapabilities = () =>
  createDefaultCapabilities({
    canWriteComments: true,
    canPushDesignSpec: true,
    canPushHandoffStatus: true
  });

export const readOnlyIssueTrackerCapabilities = () =>
  createDefaultCapabilities({
    canReadComments: false,
    canWriteComments: false,
    canPushDesignSpec: false,
    canPushHandoffStatus: false
  });

export const coverage = (
  provider: TrackedItem["provider"],
  sprintName: string,
  ids: readonly string[],
  linkedItemIds: readonly string[]
): SprintCoverage =>
  calculateSprintCoverage(provider, sprintName, ids, linkedItemIds, { deduplicateItemIds: true });

export const coverageByIdentifierGroup = (
  provider: TrackedItem["provider"],
  sprintName: string,
  itemIdentifiers: readonly (readonly string[])[],
  linkedItemIds: readonly string[]
): SprintCoverage =>
  calculateIdentifierGroupSprintCoverage(provider, sprintName, itemIdentifiers, linkedItemIds);

export const urlWithQuery = (baseUrl: string, query: Record<string, string | undefined>): string => {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined) {
      params.set(key, value);
    }
  });
  const queryString = params.toString();
  return queryString ? `${baseUrl}?${queryString}` : baseUrl;
};

export const trustedOptionalShortText = (value: string | undefined): string | undefined =>
  value === undefined ? undefined : trustedShortProviderText(value);

export const trustedOptionalProviderText = (value: string | undefined): string | undefined =>
  value === undefined ? undefined : trustedProviderText(value);
