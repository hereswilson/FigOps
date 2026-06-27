
import type { TrackerConnection } from "../Domain/TrackerConnection";
import { trustedProviderBaseUrl } from "./ProviderContentTrust";
import type {
  AirtableConnection,
  PlannerConnection,
  ProjectConnection,
  SmartsheetConnection
} from "./GridProviderTypes";
import { configuredHost, encodePathSegment } from "./GridProviderUtilities";

export const assertPlanner = (connection: TrackerConnection): PlannerConnection => {
  if (connection.provider !== "microsoft-planner") {
    throw new Error("MicrosoftPlannerTrackerAdapter received a non-Planner connection.");
  }

  return connection as PlannerConnection;
};

export const assertProject = (connection: TrackerConnection): ProjectConnection => {
  if (connection.provider !== "microsoft-project") {
    throw new Error("MicrosoftProjectTrackerAdapter received a non-Project connection.");
  }

  return connection as ProjectConnection;
};

export const assertAirtable = (connection: TrackerConnection): AirtableConnection => {
  if (connection.provider !== "airtable") {
    throw new Error("AirtableTrackerAdapter received a non-Airtable connection.");
  }

  return connection as AirtableConnection;
};

export const assertSmartsheet = (connection: TrackerConnection): SmartsheetConnection => {
  if (connection.provider !== "smartsheet") {
    throw new Error("SmartsheetTrackerAdapter received a non-Smartsheet connection.");
  }

  return connection as SmartsheetConnection;
};

export const microsoftHeaders = (connection: PlannerConnection): Record<string, string> => ({
  Accept: "application/json",
  ...(connection.profile.token ? { Authorization: `Bearer ${connection.profile.token}` } : {})
});

export const dataverseHeaders = (connection: ProjectConnection): Record<string, string> => ({
  Accept: "application/json",
  "OData-MaxVersion": "4.0",
  "OData-Version": "4.0",
  ...(connection.profile.token ? { Authorization: `Bearer ${connection.profile.token}` } : {})
});

export const airtableHeaders = (connection: AirtableConnection): Record<string, string> => ({
  Accept: "application/json",
  ...(connection.profile.token ? { Authorization: `Bearer ${connection.profile.token}` } : {})
});

export const smartsheetHeaders = (connection: SmartsheetConnection): Record<string, string> => ({
  Accept: "application/json",
  ...(connection.profile.token ? { Authorization: `Bearer ${connection.profile.token}` } : {})
});

export const plannerApiBaseUrl = (connection: PlannerConnection): string => {
  const baseUrl = trustedProviderBaseUrl(connection.profile.baseUrl, {
    allowedHosts: ["graph.microsoft.com"],
    defaultBaseUrl: "https://graph.microsoft.com",
    providerName: "Microsoft Planner"
  });
  return baseUrl.endsWith("/v1.0") ? baseUrl : `${baseUrl}/v1.0`;
};

export const projectApiBaseUrl = (connection: ProjectConnection): string => {
  if (!connection.profile.baseUrl) {
    throw new Error("Microsoft Project Dataverse environment URL must be configured as base URL.");
  }

  const baseUrl = trustedProviderBaseUrl(connection.profile.baseUrl, {
    allowedHosts: [configuredHost(connection.profile.baseUrl)],
    defaultBaseUrl: connection.profile.baseUrl,
    providerName: "Microsoft Project"
  });
  const apiVersion = connection.profile.apiVersion ?? "v9.2";
  return baseUrl.includes("/api/data/") ? baseUrl : `${baseUrl}/api/data/${apiVersion}`;
};

export const airtableApiBaseUrl = (connection: AirtableConnection): string => {
  const baseUrl = trustedProviderBaseUrl(connection.profile.baseUrl, {
    allowedHosts: ["api.airtable.com"],
    defaultBaseUrl: "https://api.airtable.com/v0",
    providerName: "Airtable"
  });
  return baseUrl.endsWith("/v0") ? baseUrl : `${baseUrl}/v0`;
};

export const smartsheetApiBaseUrl = (connection: SmartsheetConnection): string => {
  const baseUrl = trustedProviderBaseUrl(connection.profile.baseUrl, {
    allowedHosts: ["api.smartsheet.com"],
    defaultBaseUrl: "https://api.smartsheet.com/2.0",
    providerName: "Smartsheet"
  });
  return baseUrl.endsWith("/2.0") ? baseUrl : `${baseUrl}/2.0`;
};

export const plannerPlanId = (connection: PlannerConnection): string => {
  const planId = connection.profile.repository ?? connection.profile.project;
  if (!planId) {
    throw new Error("Microsoft Planner plan ID must be configured as repository or project.");
  }

  return planId;
};

export const projectId = (connection: ProjectConnection): string => {
  const id = connection.profile.repository ?? connection.profile.project;
  if (!id) {
    throw new Error("Microsoft Project project ID must be configured as repository or project.");
  }

  return id;
};

export const airtableLocation = (
  connection: AirtableConnection
): { readonly baseId: string; readonly tableId: string } => {
  const parts = (connection.profile.repository ?? "").split("/").filter(Boolean);
  const baseId = connection.profile.workspace ?? parts[0];
  const tableId = connection.profile.project ?? parts[1];

  if (!baseId || !tableId) {
    throw new Error("Airtable base and table IDs must be configured as repository base/table.");
  }

  return {
    baseId: encodePathSegment(baseId),
    tableId: encodePathSegment(tableId)
  };
};

export const airtableRecordBrowserUrl = (connection: AirtableConnection, recordId: string): string => {
  const location = airtableLocation(connection);
  return `https://airtable.com/${location.baseId}/${location.tableId}/${recordId}`;
};

export const airtableSprintField = (connection: AirtableConnection): string =>
  connection.fieldMappings?.sprint ?? "Sprint";

export const smartsheetSheetId = (connection: SmartsheetConnection): string => {
  const sheetId = connection.profile.repository ?? connection.profile.project;
  if (!sheetId) {
    throw new Error("Smartsheet sheet ID must be configured as repository or project.");
  }

  return sheetId;
};

export const smartsheetColumnId = (
  connection: SmartsheetConnection,
  mappingKey: string
): string | undefined => connection.fieldMappings?.[mappingKey];

export const smartsheetSprintColumnId = (connection: SmartsheetConnection): string | undefined =>
  smartsheetColumnId(connection, "sprint");
