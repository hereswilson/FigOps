
import type { ExternalTrackerConnection } from "../Domain/TrackerConnection";

export type ProductboardConnection = ExternalTrackerConnection & { readonly provider: "productboard" };
export type AhaConnection = ExternalTrackerConnection & { readonly provider: "aha-roadmaps" };
export type ServiceNowConnection = ExternalTrackerConnection & { readonly provider: "servicenow-agile" };
export type JiraAlignConnection = ExternalTrackerConnection & { readonly provider: "jira-align" };
export type RallyConnection = ExternalTrackerConnection & { readonly provider: "rally" };
export type TargetprocessConnection = ExternalTrackerConnection & {
  readonly provider: "targetprocess-cloud" | "targetprocess-on-premise";
};

export const pageSize = 100;
export const rallyPageSize = 200;
