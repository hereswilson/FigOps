
import type { ReadonlyApiDto } from "@core/types/ReadonlyApiDto";
import type {
  ClickUpCommentDto,
  ClickUpCustomFieldDto,
  ClickUpCustomFieldsDto,
  ClickUpListDto,
  ClickUpTaskDto,
  ClickUpTasksDto,
  ClickUpWorkflowStatusDto
} from "@generated/openapi/clickup-tasks";
import type { ExternalTrackerConnection } from "../Domain/TrackerConnection";

export interface MondaySprintCoverageData {
  readonly boards?: readonly {
    readonly items_page?: MondayItemsPageResponse;
  }[];
}

export interface MondayNextItemsPageData {
  readonly next_items_page?: MondayItemsPageResponse;
}

export interface MondayCreateUpdateData {
  readonly create_update?: {
    readonly id?: string;
  };
}

export interface MondayNativeFieldsData {
  readonly boards?: readonly MondayBoardMetadataResponse[];
}

export interface MondayBoardMetadataResponse {
  readonly columns?: readonly MondayColumnMetadataResponse[];
  readonly groups?: readonly MondayGroupResponse[];
}

export interface MondayColumnMetadataResponse {
  readonly id?: string;
  readonly settings_str?: string | null;
  readonly title?: string;
  readonly type?: string;
}

export interface MondayGroupResponse {
  readonly id?: string;
  readonly title?: string;
}

export interface MondayItemsPageResponse {
  readonly cursor?: string | null;
  readonly items?: readonly MondayItemResponse[];
}

export interface MondayItemResponse {
  readonly id?: string | number;
  readonly name?: string;
  readonly state?: string;
  readonly url?: string;
  readonly group?: {
    readonly title?: string;
  } | null;
  readonly column_values?: readonly MondayColumnValueResponse[];
  readonly updates?: readonly MondayUpdateResponse[];
}

export interface MondayColumnValueResponse {
  readonly id?: string;
  readonly text?: string;
  readonly value?: string;
  readonly type?: string;
}

export interface MondayUpdateResponse {
  readonly id?: string | number;
  readonly body?: string;
  readonly text_body?: string;
  readonly created_at?: string;
  readonly creator?: {
    readonly name?: string;
  } | null;
}

export interface TrelloCardResponse {
  readonly id?: string;
  readonly shortLink?: string;
  readonly name?: string;
  readonly desc?: string;
  readonly closed?: boolean;
  readonly url?: string;
  readonly labels?: readonly {
    readonly name?: string;
  }[];
}

export interface TrelloActionResponse {
  readonly id?: string;
  readonly type?: string;
  readonly date?: string;
  readonly data?: {
    readonly text?: string;
  };
  readonly memberCreator?: {
    readonly fullName?: string;
    readonly username?: string;
  };
}

export interface TrelloCustomFieldResponse {
  readonly id?: string;
  readonly name?: string;
  readonly options?: readonly TrelloCustomFieldOptionResponse[];
  readonly type?: string;
}

export interface TrelloCustomFieldOptionResponse {
  readonly id?: string;
  readonly value?: {
    readonly text?: string;
  };
}

export interface TrelloLabelResponse {
  readonly color?: string | null;
  readonly id?: string;
  readonly name?: string;
}

export interface TrelloListResponse {
  readonly closed?: boolean;
  readonly id?: string;
  readonly name?: string;
}

export type ClickUpTaskResponse = ReadonlyApiDto<ClickUpTaskDto>;
export type ClickUpTasksResponse = ReadonlyApiDto<ClickUpTasksDto>;
export type ClickUpCommentResponse = ReadonlyApiDto<ClickUpCommentDto>;
export type ClickUpCustomFieldsResponse = ReadonlyApiDto<ClickUpCustomFieldsDto>;
export type ClickUpCustomFieldResponse = ReadonlyApiDto<ClickUpCustomFieldDto>;
export type ClickUpListResponse = ReadonlyApiDto<ClickUpListDto>;
export type ClickUpStatusResponse = ReadonlyApiDto<ClickUpWorkflowStatusDto>;

export type MondayConnection = ExternalTrackerConnection & {
  readonly provider: "monday" | "monday-dev";
};

export type TrelloConnection = ExternalTrackerConnection & {
  readonly provider: "trello";
};

export type ClickUpConnection = ExternalTrackerConnection & {
  readonly provider: "clickup";
};
