
import type { ExternalTrackerConnection, TrackerConnection } from "../Domain/TrackerConnection";
import {
  trustedProviderBaseUrl,
  trustedProviderLinks
} from "./ProviderContentTrust";
import type {
  AhaConnection,
  JiraAlignConnection,
  ProductboardConnection,
  RallyConnection,
  ServiceNowConnection,
  TargetprocessConnection
} from "./ProductPlanningProviderTypes";

export const assertProductboard = (connection: TrackerConnection): ProductboardConnection => {
  if (connection.provider !== "productboard") {
    throw new Error("ProductboardTrackerAdapter received a non-Productboard connection.");
  }
  return connection as ProductboardConnection;
};

export const assertAha = (connection: TrackerConnection): AhaConnection => {
  if (connection.provider !== "aha-roadmaps") {
    throw new Error("AhaRoadmapsTrackerAdapter received a non-Aha connection.");
  }
  return connection as AhaConnection;
};

export const assertServiceNow = (connection: TrackerConnection): ServiceNowConnection => {
  if (connection.provider !== "servicenow-agile") {
    throw new Error("ServiceNowAgileTrackerAdapter received a non-ServiceNow connection.");
  }
  return connection as ServiceNowConnection;
};

export const assertJiraAlign = (connection: TrackerConnection): JiraAlignConnection => {
  if (connection.provider !== "jira-align") {
    throw new Error("JiraAlignTrackerAdapter received a non-Jira Align connection.");
  }
  return connection as JiraAlignConnection;
};

export const assertRally = (connection: TrackerConnection): RallyConnection => {
  if (connection.provider !== "rally") {
    throw new Error("RallyTrackerAdapter received a non-Rally connection.");
  }
  return connection as RallyConnection;
};

export const assertTargetprocess = (connection: TrackerConnection): TargetprocessConnection => {
  if (
    connection.provider !== "targetprocess-cloud" &&
    connection.provider !== "targetprocess-on-premise"
  ) {
    throw new Error("TargetprocessTrackerAdapter received a non-Targetprocess connection.");
  }
  return connection as TargetprocessConnection;
};

export const productboardBaseUrl = (connection: ProductboardConnection): string =>
  trustedProviderBaseUrl(connection.profile.baseUrl, {
    allowedHosts: ["api.productboard.com"],
    defaultBaseUrl: "https://api.productboard.com",
    providerName: "Productboard"
  });

export const ahaApiBaseUrl = (connection: AhaConnection): string => {
  const baseUrl =
    connection.profile.baseUrl ??
    (connection.profile.workspace ? `https://${connection.profile.workspace}.aha.io` : undefined);
  if (!baseUrl) {
    throw new Error("Aha! Roadmaps base URL or workspace must be configured.");
  }

  const trustedBaseUrl = trustedProviderBaseUrl(baseUrl, {
    allowedHosts: ["*.aha.io"],
    defaultBaseUrl: baseUrl,
    providerName: "Aha! Roadmaps"
  });

  return `${trustedBaseUrl}/api/v1`;
};

export const serviceNowApiBaseUrl = (connection: ServiceNowConnection): string => {
  const baseUrl =
    connection.profile.baseUrl ??
    (connection.profile.workspace
      ? `https://${connection.profile.workspace}.service-now.com`
      : undefined);
  if (!baseUrl) {
    throw new Error("ServiceNow base URL or instance name must be configured.");
  }

  const trustedBaseUrl = trustedProviderBaseUrl(baseUrl, {
    allowedHosts: ["*.service-now.com"],
    defaultBaseUrl: baseUrl,
    providerName: "ServiceNow Agile"
  });

  return `${trustedBaseUrl}/api/now/table`;
};

export const serviceNowStoryTable = (connection: ServiceNowConnection): string =>
  connection.profile.repository ?? "rm_story";

export const jiraAlignApiBaseUrl = (connection: JiraAlignConnection): string => {
  const baseUrl =
    connection.profile.baseUrl ??
    (connection.profile.workspace
      ? `https://${connection.profile.workspace}.agilecraft.com`
      : undefined);
  if (!baseUrl) {
    throw new Error("Jira Align base URL or workspace must be configured.");
  }

  const trustedBaseUrl = trustedProviderBaseUrl(baseUrl, {
    allowedHosts: ["*.agilecraft.com"],
    defaultBaseUrl: baseUrl,
    providerName: "Jira Align"
  });

  return `${trustedBaseUrl}/rest/align/api/2`;
};

export const rallyApiBaseUrl = (connection: RallyConnection): string =>
  `${trustedProviderBaseUrl(connection.profile.baseUrl, {
    allowedHosts: [configuredHost(connection.profile.baseUrl ?? "https://rally1.rallydev.com")],
    defaultBaseUrl: "https://rally1.rallydev.com",
    providerName: "Rally"
  })}/slm/webservice/v2.0`;

export const targetprocessApiBaseUrl = (connection: TargetprocessConnection): string => {
  const baseUrl =
    connection.profile.baseUrl ??
    (connection.profile.workspace
      ? `https://${connection.profile.workspace}.tpondemand.com`
      : undefined);
  if (!baseUrl) {
    throw new Error("Targetprocess base URL or account name must be configured.");
  }

  const trustedBaseUrl = trustedProviderBaseUrl(baseUrl, {
    allowedHosts:
      connection.provider === "targetprocess-cloud" ? ["*.tpondemand.com"] : [configuredHost(baseUrl)],
    defaultBaseUrl: baseUrl,
    providerName: "Targetprocess"
  });

  return `${trustedBaseUrl}/api/v1`;
};

export const bearerHeaders = (connection: ExternalTrackerConnection): Record<string, string> => ({
  Accept: "application/json",
  ...(connection.profile.token ? { Authorization: `Bearer ${connection.profile.token}` } : {})
});

export const jiraAlignHeaders = (connection: JiraAlignConnection): Record<string, string> => ({
  Accept: "application/json",
  ...(connection.profile.token ? { Authorization: `bearer ${connection.profile.token}` } : {})
});

export const trustedRallyLink = (connection: RallyConnection, value: string): string => {
  const links = trustedProviderLinks([value], {
    allowedHosts: [configuredHost(rallyApiBaseUrl(connection))],
    providerName: "Rally"
  });
  if (!links[0]) {
    throw new Error("Rally provider link is not trusted.");
  }

  return links[0];
};

export const configuredHost = (value: string): string => {
  try {
    return new URL(value).hostname;
  } catch {
    return "";
  }
};
