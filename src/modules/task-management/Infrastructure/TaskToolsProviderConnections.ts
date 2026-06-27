
import type { TrackerConnection } from "../Domain/TrackerConnection";
import { trustedProviderBaseUrl } from "./ProviderContentTrust";
import type {
  ClickUpConnection,
  MondayConnection,
  TrelloConnection
} from "./TaskToolsProviderTypes";

export const assertMonday = (connection: TrackerConnection): MondayConnection => {
  if (connection.provider !== "monday" && connection.provider !== "monday-dev") {
    throw new Error("MondayTrackerAdapter received a non-monday connection.");
  }

  return connection as MondayConnection;
};

export const assertTrello = (connection: TrackerConnection): TrelloConnection => {
  if (connection.provider !== "trello") {
    throw new Error("TrelloTrackerAdapter received a non-Trello connection.");
  }

  return connection as TrelloConnection;
};

export const assertClickUp = (connection: TrackerConnection): ClickUpConnection => {
  if (connection.provider !== "clickup") {
    throw new Error("ClickUpTrackerAdapter received a non-ClickUp connection.");
  }

  return connection as ClickUpConnection;
};

export const mondayHeaders = (connection: MondayConnection): Record<string, string> => ({
  Accept: "application/json",
  "Content-Type": "application/json",
  ...(connection.profile.token ? { Authorization: connection.profile.token } : {}),
  ...(connection.profile.apiVersion ? { "API-Version": connection.profile.apiVersion } : {})
});

export const mondayApiBaseUrl = (connection: MondayConnection): string => {
  const baseUrl = trustedProviderBaseUrl(connection.profile.baseUrl, {
    allowedHosts: ["api.monday.com"],
    defaultBaseUrl: "https://api.monday.com/v2",
    providerName: "monday"
  });
  return baseUrl.endsWith("/v2") ? baseUrl : `${baseUrl}/v2`;
};

export const mondayBoardId = (connection: MondayConnection): string => {
  const boardId = connection.profile.project ?? connection.profile.repository;
  if (!boardId) {
    throw new Error("monday board ID must be configured as project or repository.");
  }

  return boardId;
};

export const trelloUrl = (
  connection: TrelloConnection,
  path: string,
  query: Record<string, string> = {}
): string => {
  const params = new URLSearchParams(query);
  params.set("key", trelloApiKey(connection));
  params.set("token", trelloToken(connection));

  return `${trelloApiBaseUrl(connection)}/${path}?${params.toString()}`;
};

export const trelloApiBaseUrl = (connection: TrelloConnection): string => {
  const baseUrl = trustedProviderBaseUrl(connection.profile.baseUrl, {
    allowedHosts: ["api.trello.com"],
    defaultBaseUrl: "https://api.trello.com",
    providerName: "Trello"
  });
  return baseUrl.endsWith("/1") ? baseUrl : `${baseUrl}/1`;
};

export const trelloApiKey = (connection: TrelloConnection): string => {
  const apiKey = connection.profile.username;
  if (!apiKey) {
    throw new Error("Trello API key must be configured in the username/API key field.");
  }

  return apiKey;
};

export const trelloToken = (connection: TrelloConnection): string => {
  if (!connection.profile.token) {
    throw new Error("Trello API token must be configured.");
  }

  return connection.profile.token;
};

export const trelloListId = (connection: TrelloConnection): string => {
  const listId = connection.profile.project ?? connection.profile.repository;
  if (!listId) {
    throw new Error("Trello list ID must be configured as project or repository.");
  }

  return listId;
};

export const trelloBoardId = (connection: TrelloConnection): string => {
  const boardId = connection.profile.workspace ?? connection.profile.organization;
  if (!boardId) {
    throw new Error("Trello board ID must be configured as workspace or organization.");
  }

  return boardId;
};

export const clickUpHeaders = (connection: ClickUpConnection): Record<string, string> => ({
  Accept: "application/json",
  ...(connection.profile.token ? { Authorization: connection.profile.token } : {})
});

export const clickUpUrl = (
  connection: ClickUpConnection,
  path: string,
  query: Record<string, string> = {}
): string => {
  const params = new URLSearchParams(query);
  const queryString = params.toString();
  const normalizedPath = path.replace(/^\/+/, "");
  const separator = normalizedPath.includes("?") ? "&" : "?";
  return `${clickUpApiBaseUrl(connection)}/${normalizedPath}${
    queryString ? `${separator}${queryString}` : ""
  }`;
};

export const clickUpApiBaseUrl = (connection: ClickUpConnection): string => {
  const baseUrl = trustedProviderBaseUrl(connection.profile.baseUrl, {
    allowedHosts: ["api.clickup.com"],
    defaultBaseUrl: "https://api.clickup.com/api/v2",
    providerName: "ClickUp"
  });
  return baseUrl.endsWith("/api/v2") ? baseUrl : `${baseUrl}/api/v2`;
};

export const clickUpListId = (connection: ClickUpConnection): string => {
  const listId = connection.profile.project ?? connection.profile.repository;
  if (!listId) {
    throw new Error("ClickUp List ID must be configured as project or repository.");
  }

  return listId;
};
