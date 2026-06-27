
import type {
  AirtableConnection,
  PlannerConnection,
  ProjectConnection,
  SmartsheetConnection
} from "./GridProviderTypes";
import {
  airtableApiBaseUrl,
  airtableLocation,
  plannerApiBaseUrl,
  projectApiBaseUrl,
  smartsheetApiBaseUrl
} from "./GridProviderConnections";
import { encodePathSegment } from "./GridProviderUtilities";

export const plannerTaskSelect = [
  "id",
  "title",
  "percentComplete",
  "bucketId",
  "planId",
  "createdDateTime",
  "dueDateTime",
  "completedDateTime",
  "conversationThreadId"
].join(",");

export const projectTaskSelect = [
  "msdyn_projecttaskid",
  "msdyn_subject",
  "msdyn_description",
  "msdyn_progress",
  "msdyn_sprintname",
  "_msdyn_project_value"
].join(",");

export const projectCoverageSelect = "msdyn_projecttaskid,msdyn_subject,msdyn_sprintname,_msdyn_project_value";
export const projectFieldDiscoverySelect =
  "LogicalName,SchemaName,DisplayName,AttributeType,IsCustomAttribute,IsValidForUpdate,RequiredLevel";
export const pageSize = 100;

export const plannerUrl = (
  connection: PlannerConnection,
  path: string,
  query: Record<string, string> = {}
): string => buildUrl(plannerApiBaseUrl(connection), path, query);

export const projectUrl = (
  connection: ProjectConnection,
  path: string,
  query: Record<string, string> = {}
): string => buildUrl(projectApiBaseUrl(connection), path, query);

export const airtableTableUrl = (
  connection: AirtableConnection,
  query: Record<string, string> = {}
): string => {
  const location = airtableLocation(connection);
  return buildUrl(airtableApiBaseUrl(connection), `${location.baseId}/${location.tableId}`, query);
};

export const airtableRecordUrl = (connection: AirtableConnection, recordId: string): string =>
  `${airtableTableUrl(connection)}/${encodePathSegment(recordId)}`;

export const airtableBaseSchemaUrl = (connection: AirtableConnection): string => {
  const location = airtableLocation(connection);
  return `${airtableApiBaseUrl(connection)}/meta/bases/${location.baseId}/tables`;
};

export const smartsheetUrl = (
  connection: SmartsheetConnection,
  path: string,
  query: Record<string, string> = {}
): string => buildUrl(smartsheetApiBaseUrl(connection), path.replace(/^\/?2\.0\/?/, ""), query);

export const buildUrl = (baseUrl: string, path: string, query: Record<string, string> = {}): string => {
  const params = new URLSearchParams(query);
  const queryString = params.toString();
  const normalizedPath = path.replace(/^\/+/, "");
  const separator = normalizedPath.includes("?") ? "&" : "?";
  return `${baseUrl}/${normalizedPath}${queryString ? `${separator}${queryString}` : ""}`;
};
