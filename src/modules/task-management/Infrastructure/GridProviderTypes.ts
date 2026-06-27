
import type { ReadonlyApiDto } from "@core/types/ReadonlyApiDto";
import type {
  PlannerBucketDto,
  PlannerTaskDetailsDto,
  PlannerTaskDto
} from "@generated/openapi/microsoft-planner";
import type {
  SmartsheetCellDto,
  SmartsheetCommentDto,
  SmartsheetDiscussionDto,
  SmartsheetRowDto
} from "@generated/openapi/smartsheet-sheets";
import type { ExternalTrackerConnection } from "../Domain/TrackerConnection";

export type PlannerConnection = ExternalTrackerConnection & { readonly provider: "microsoft-planner" };
export type ProjectConnection = ExternalTrackerConnection & { readonly provider: "microsoft-project" };
export type AirtableConnection = ExternalTrackerConnection & { readonly provider: "airtable" };
export type SmartsheetConnection = ExternalTrackerConnection & { readonly provider: "smartsheet" };

export type PlannerTaskResponse = ReadonlyApiDto<PlannerTaskDto>;
export type PlannerTaskDetailsResponse = ReadonlyApiDto<PlannerTaskDetailsDto>;
export type PlannerBucketResponse = ReadonlyApiDto<PlannerBucketDto>;

export interface GraphCollection<TItem> {
  readonly value: readonly TItem[];
  readonly "@odata.nextLink"?: string;
}

export interface ProjectTaskResponse {
  readonly msdyn_projecttaskid: string;
  readonly msdyn_subject?: string | null;
  readonly msdyn_description?: string | null;
  readonly msdyn_progress?: number | null;
  readonly msdyn_sprintname?: string | null;
  readonly _msdyn_project_value?: string | null;
}

export interface DataverseCollection<TItem> {
  readonly value: readonly TItem[];
  readonly "@odata.nextLink"?: string;
}

export interface AirtableRecordResponse {
  readonly id: string;
  readonly createdTime?: string;
  readonly fields?: Record<string, unknown>;
}

export interface AirtableCommentResponse {
  readonly id?: string;
  readonly text?: string;
  readonly createdTime?: string;
  readonly author?: {
    readonly name?: string;
    readonly email?: string;
  };
}

export type SmartsheetCellResponse = ReadonlyApiDto<SmartsheetCellDto>;
export type SmartsheetRowResponse = ReadonlyApiDto<SmartsheetRowDto>;
export type SmartsheetCommentResponse = ReadonlyApiDto<SmartsheetCommentDto>;
export type SmartsheetDiscussionResponse = ReadonlyApiDto<SmartsheetDiscussionDto>;
