
import {
  type NativeFieldDescriptor,
  type NativeWorkflowState
} from "../Domain/NativeFieldDiscovery";
import {
  type TrackerComment,
  type TrackedItem
} from "../Domain/TrackedItem";
import {
  trustedProviderLinks,
  trustedProviderText,
  trustedShortProviderText
} from "./ProviderContentTrust";
import type {
  ClickUpCommentResponse,
  ClickUpCustomFieldResponse,
  ClickUpStatusResponse,
  ClickUpTaskResponse,
  MondayColumnMetadataResponse,
  MondayColumnValueResponse,
  MondayConnection,
  MondayGroupResponse,
  MondayItemResponse,
  MondayUpdateResponse,
  TrelloActionResponse,
  TrelloCardResponse,
  TrelloCustomFieldResponse,
  TrelloLabelResponse,
  TrelloListResponse
} from "./TaskToolsProviderTypes";
import {
  arrayOrEmpty,
  issueTrackerCapabilities,
  parseJsonObject,
  recordValue,
  stringValue,
  stripHtml,
  trustedOptionalProviderText,
  trustedOptionalShortText
} from "./TaskToolsProviderUtilities";

export const mondayLinkTrustPolicy = {
  allowedHosts: ["monday.com", "*.monday.com"],
  providerName: "monday"
} as const;

export const trelloLinkTrustPolicy = {
  allowedHosts: ["trello.com", "www.trello.com"],
  providerName: "Trello"
} as const;

export const clickUpLinkTrustPolicy = {
  allowedHosts: ["app.clickup.com", "sharing.clickup.com"],
  providerName: "ClickUp"
} as const;

export const mapMondayItem = (
  item: MondayItemResponse,
  fallbackId: string,
  connection: MondayConnection
): TrackedItem => {
  const id = String(item.id ?? fallbackId);
  const acceptance = mondayAcceptanceCriteria(item.column_values, connection);

  return {
    provider: connection.provider,
    id: trustedShortProviderText(id),
    key: trustedShortProviderText(id),
    title: trustedShortProviderText(item.name),
    state: mondayState(item),
    description: acceptance?.content,
    ...(acceptance ? { acceptanceCriteria: acceptance } : {}),
    ...(item.group?.title ? { sprint: trustedShortProviderText(item.group.title) } : {}),
    comments: arrayOrEmpty<MondayUpdateResponse>(item.updates).map(mapMondayUpdate),
    pullRequests: [],
    commits: [],
    branches: [],
    links: trustedProviderLinks([item.url], mondayLinkTrustPolicy),
    capabilities: issueTrackerCapabilities()
  };
};

export const mondayState = (item: MondayItemResponse): string => {
  const status = item.column_values?.find(
    (column) => column.id === "status" || column.type === "status"
  );
  return trustedShortProviderText(status?.text || item.state || "");
};

export const mondayAcceptanceCriteria = (
  columns: readonly MondayColumnValueResponse[] | undefined,
  connection: MondayConnection
): TrackedItem["acceptanceCriteria"] => {
  const acceptanceField = connection.fieldMappings?.acceptanceCriteria;
  const column = columns?.find((candidate) => {
    if (acceptanceField) {
      return candidate.id === acceptanceField;
    }

    return (
      candidate.id?.toLowerCase().includes("acceptance") ||
      candidate.id?.toLowerCase().includes("description") ||
      candidate.type === "long_text"
    );
  });
  if (!column?.text) {
    return undefined;
  }

  return {
    format: "plain",
    content: trustedProviderText(column.text)
  };
};

export const mapMondayUpdate = (update: MondayUpdateResponse): TrackerComment => ({
  id: trustedShortProviderText(String(update.id ?? "")),
  author: trustedOptionalShortText(update.creator?.name),
  body: trustedProviderText(update.text_body ?? stripHtml(update.body ?? "")),
  createdAt: trustedOptionalShortText(update.created_at)
});

export const mapMondayColumnMetadata = (
  column: MondayColumnMetadataResponse
): readonly NativeFieldDescriptor[] => {
  if (!column.id) {
    return [];
  }
  const allowedValues = mondayStatusLabels(column.settings_str);

  return [
    {
      ...(allowedValues.length ? { allowedValues } : {}),
      custom: true,
      id: trustedShortProviderText(column.id),
      name: trustedShortProviderText(column.title ?? column.id),
      type: trustedShortProviderText(column.type ?? "column")
    }
  ];
};

export const mapMondayColumnWorkflowStates = (
  column: MondayColumnMetadataResponse
): readonly NativeWorkflowState[] => {
  if (column.type !== "status") {
    return [];
  }

  return mondayStatusEntries(column.settings_str).map((entry) => ({
    category: "status",
    ...(entry.color ? { color: entry.color } : {}),
    id: trustedShortProviderText(`${column.id ?? "status"}:${entry.key}`),
    name: entry.name
  }));
};

export const mapMondayGroup = (group: MondayGroupResponse): readonly NativeWorkflowState[] =>
  group.title
    ? [
        {
          category: "group",
          ...(group.id ? { id: trustedShortProviderText(group.id) } : {}),
          name: trustedShortProviderText(group.title)
        }
      ]
    : [];

export const mondayStatusLabels = (settings: string | null | undefined): readonly string[] =>
  mondayStatusEntries(settings).map((entry) => entry.name);

export const mondayStatusEntries = (
  settings: string | null | undefined
): readonly { readonly color?: string; readonly key: string; readonly name: string }[] => {
  const parsed = parseJsonObject(settings);
  const labels = recordValue(parsed, "labels");
  if (!labels) {
    return [];
  }
  const colors = recordValue(parsed, "labels_colors");

  return Object.entries(labels).flatMap(([key, value]) => {
    if (typeof value !== "string" || value.length === 0) {
      return [];
    }
    const color = stringValue(recordValue(colors, key), "color");
    return [
      {
        ...(color ? { color: trustedShortProviderText(color) } : {}),
        key: trustedShortProviderText(key),
        name: trustedShortProviderText(value)
      }
    ];
  });
};

export const mapTrelloCard = (
  card: TrelloCardResponse,
  fallbackId: string,
  actions: readonly TrelloActionResponse[]
): TrackedItem => {
  const id = card.id ?? fallbackId;
  const sprint = trelloSprintName(card.labels);

  return {
    provider: "trello",
    id: trustedShortProviderText(id),
    key: trustedShortProviderText(card.shortLink ?? id),
    title: trustedShortProviderText(card.name),
    state: card.closed ? "Closed" : "Open",
    description: trustedOptionalProviderText(card.desc),
    ...(card.desc
      ? {
          acceptanceCriteria: {
            format: "plain" as const,
            content: trustedProviderText(card.desc)
          }
        }
      : {}),
    ...(sprint ? { sprint: trustedShortProviderText(sprint) } : {}),
    comments: mapTrelloActions(actions),
    pullRequests: [],
    commits: [],
    branches: [],
    links: trustedProviderLinks([card.url], trelloLinkTrustPolicy),
    capabilities: issueTrackerCapabilities()
  };
};

export const mapTrelloActions = (actions: readonly TrelloActionResponse[]): readonly TrackerComment[] => {
  const comments: TrackerComment[] = [];
  actions.forEach((action) => {
    if (action.type === "commentCard") {
      comments.push(mapTrelloAction(action));
    }
  });

  return comments;
};

export const mapTrelloAction = (action: TrelloActionResponse): TrackerComment => ({
  id: trustedShortProviderText(action.id),
  author: trustedOptionalShortText(action.memberCreator?.fullName ?? action.memberCreator?.username),
  body: trustedProviderText(action.data?.text),
  createdAt: trustedOptionalShortText(action.date)
});

export const trelloSprintName = (
  labels: readonly { readonly name?: string }[] | undefined
): string | undefined =>
  labels?.find((label) => label.name?.toLowerCase().includes("sprint"))?.name ??
  labels?.find((label) => label.name)?.name;

export const mapTrelloCustomField = (
  field: TrelloCustomFieldResponse
): readonly NativeFieldDescriptor[] => {
  if (!field.id) {
    return [];
  }
  const allowedValues = field.options?.flatMap((option) =>
    option.value?.text ? [trustedShortProviderText(option.value.text)] : []
  );

  return [
    {
      ...(allowedValues?.length ? { allowedValues } : {}),
      custom: true,
      id: trustedShortProviderText(field.id),
      name: trustedShortProviderText(field.name ?? field.id),
      type: trustedShortProviderText(field.type ?? "custom")
    }
  ];
};

export const trelloBuiltInFields = (
  labels: readonly TrelloLabelResponse[]
): readonly NativeFieldDescriptor[] => [
  { custom: false, id: "name", name: "Title", type: "string" },
  { custom: false, id: "desc", name: "Description / Acceptance Criteria", type: "plain" },
  {
    allowedValues: labels.flatMap((label) =>
      label.name ? [trustedShortProviderText(label.name)] : []
    ),
    custom: false,
    id: "idLabels",
    name: "Sprint labels",
    type: "label[]"
  },
  { custom: false, id: "idList", name: "List / Handoff Status", type: "list" }
];

export const mapTrelloListWorkflowState = (list: TrelloListResponse): readonly NativeWorkflowState[] =>
  list.name && !list.closed
    ? [
        {
          category: "list",
          ...(list.id ? { id: trustedShortProviderText(list.id) } : {}),
          name: trustedShortProviderText(list.name)
        }
      ]
    : [];

export const mapClickUpTask = (
  task: ClickUpTaskResponse,
  fallbackId: string,
  comments: readonly ClickUpCommentResponse[]
): TrackedItem => {
  const id = task.id ?? fallbackId;
  const description = task.markdown_description ?? task.text_content ?? task.description;

  return {
    provider: "clickup",
    id: trustedShortProviderText(id),
    key: trustedShortProviderText(task.custom_id ?? id),
    title: trustedShortProviderText(task.name),
    state: clickUpStatus(task.status),
    description: trustedOptionalProviderText(description),
    ...(description
      ? {
          acceptanceCriteria: {
            format: task.markdown_description ? ("markdown" as const) : ("plain" as const),
            content: trustedProviderText(description)
          }
        }
      : {}),
    ...(task.list?.name ? { sprint: trustedShortProviderText(task.list.name) } : {}),
    comments: comments.map(mapClickUpComment),
    pullRequests: [],
    commits: [],
    branches: [],
    links: trustedProviderLinks([task.url], clickUpLinkTrustPolicy),
    capabilities: issueTrackerCapabilities()
  };
};

export const mapClickUpComment = (comment: ClickUpCommentResponse): TrackerComment => ({
  id: trustedShortProviderText(comment.id),
  author: trustedOptionalShortText(comment.user?.username ?? comment.user?.email),
  body: trustedProviderText(
    comment.comment_text ??
    comment.comment?.flatMap((fragment) => (fragment.text ? [fragment.text] : [])).join("") ??
    ""
  ),
  createdAt: trustedOptionalShortText(comment.date)
});

export const mapClickUpCustomField = (
  field: ClickUpCustomFieldResponse
): readonly NativeFieldDescriptor[] => {
  if (!field.id) {
    return [];
  }
  const allowedValues = field.type_config?.options?.flatMap((option) =>
    option.name ? [trustedShortProviderText(option.name)] : []
  );

  return [
    {
      ...(allowedValues?.length ? { allowedValues } : {}),
      custom: true,
      id: trustedShortProviderText(field.id),
      name: trustedShortProviderText(field.name ?? field.id),
      type: trustedShortProviderText(field.type ?? "custom")
    }
  ];
};

export const clickUpBuiltInFields = (): readonly NativeFieldDescriptor[] => [
  { custom: false, id: "name", name: "Title", type: "string" },
  { custom: false, id: "markdown_description", name: "Description / Acceptance Criteria", type: "markdown" },
  { custom: false, id: "status", name: "Status", type: "status" },
  { custom: false, id: "list.id", name: "List / Sprint", type: "list" },
  { custom: false, id: "url", name: "Task URL", type: "url" }
];

export const mapClickUpWorkflowState = (status: ClickUpStatusResponse): readonly NativeWorkflowState[] =>
  status.status
    ? [
        {
          ...(status.type ? { category: trustedShortProviderText(status.type) } : {}),
          ...(status.color ? { color: trustedShortProviderText(status.color) } : {}),
          name: trustedShortProviderText(status.status)
        }
      ]
    : [];

export const clickUpStatus = (status: ClickUpTaskResponse["status"]): string =>
  trustedShortProviderText(typeof status === "string" ? status : status?.status ?? "");
