
import type { ExternalTrackerConnection } from "../Domain/TrackerConnection";

export interface WrikeEnvelope<TData> {
  readonly data: readonly TData[];
  readonly nextPageToken?: string;
}

export interface WrikeTaskResponse {
  readonly id: string;
  readonly title?: string;
  readonly status?: string;
  readonly description?: string;
  readonly permalink?: string;
  readonly customFields?: readonly WrikeCustomFieldResponse[];
}

export interface WrikeCustomFieldResponse {
  readonly id?: string;
  readonly value?: string | number | null;
}

export interface WrikeCustomFieldDefinitionResponse {
  readonly id?: string;
  readonly title?: string;
  readonly type?: string;
  readonly settings?: {
    readonly values?: readonly string[];
  };
}

export interface BasecampTodoResponse {
  readonly id: number;
  readonly status?: string;
  readonly title?: string;
  readonly app_url?: string;
  readonly comments_count?: number;
  readonly comments_url?: string;
  readonly parent?: {
    readonly title?: string;
  };
  readonly description?: string;
  readonly completed?: boolean;
  readonly content?: string;
}

export interface BasecampCommentResponse {
  readonly id: number;
  readonly content?: string;
  readonly created_at?: string;
  readonly creator?: {
    readonly name?: string;
  };
}

export interface ShortcutStoryResponse {
  readonly id: number;
  readonly name?: string;
  readonly description?: string | null;
  readonly app_url?: string;
  readonly archived?: boolean;
  readonly completed?: boolean;
  readonly workflow_state?: {
    readonly name?: string;
  };
  readonly labels?: readonly {
    readonly name?: string;
  }[];
}

export interface ShortcutCommentResponse {
  readonly id: number;
  readonly text?: string;
  readonly created_at?: string;
  readonly author_id?: string;
}

export interface ShortcutWorkflowResponse {
  readonly id?: number;
  readonly name?: string;
  readonly states?: readonly ShortcutWorkflowStateResponse[];
}

export interface ShortcutWorkflowStateResponse {
  readonly color?: string;
  readonly id?: number;
  readonly name?: string;
  readonly type?: string;
}

export interface ShortcutLabelResponse {
  readonly id?: number;
  readonly name?: string;
}

export interface HeightTaskResponse {
  readonly id: string;
  readonly index?: number;
  readonly name?: string;
  readonly description?: string | null;
  readonly status?: string;
  readonly completed?: boolean;
  readonly url?: string;
  readonly lists?: readonly {
    readonly id?: string;
    readonly name?: string;
  }[];
}

export interface HeightActivityResponse {
  readonly id: string;
  readonly type?: string;
  readonly message?: string;
  readonly createdAt?: string;
  readonly createdUserId?: string;
}

export interface HeightListEnvelope<TData> {
  readonly list: readonly TData[];
}

export type WrikeConnection = ExternalTrackerConnection & { readonly provider: "wrike" };
export type BasecampConnection = ExternalTrackerConnection & { readonly provider: "basecamp" };
export type ShortcutConnection = ExternalTrackerConnection & { readonly provider: "shortcut" };
export type HeightConnection = ExternalTrackerConnection & { readonly provider: "height" };
