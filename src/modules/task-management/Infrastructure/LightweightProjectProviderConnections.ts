
import type { TrackerConnection } from "../Domain/TrackerConnection";
import { trustedProviderBaseUrl } from "./ProviderContentTrust";
import type {
  BasecampConnection,
  HeightConnection,
  ShortcutConnection,
  WrikeConnection
} from "./LightweightProjectProviderTypes";

export const assertWrike = (connection: TrackerConnection): WrikeConnection => {
  if (connection.provider !== "wrike") {
    throw new Error("WrikeTrackerAdapter received a non-Wrike connection.");
  }

  return connection as WrikeConnection;
};

export const assertBasecamp = (connection: TrackerConnection): BasecampConnection => {
  if (connection.provider !== "basecamp") {
    throw new Error("BasecampTrackerAdapter received a non-Basecamp connection.");
  }

  return connection as BasecampConnection;
};

export const assertShortcut = (connection: TrackerConnection): ShortcutConnection => {
  if (connection.provider !== "shortcut") {
    throw new Error("ShortcutTrackerAdapter received a non-Shortcut connection.");
  }

  return connection as ShortcutConnection;
};

export const assertHeight = (connection: TrackerConnection): HeightConnection => {
  if (connection.provider !== "height") {
    throw new Error("HeightTrackerAdapter received a non-Height connection.");
  }

  return connection as HeightConnection;
};

export const wrikeHeaders = (connection: WrikeConnection): Record<string, string> => ({
  Accept: "application/json",
  ...(connection.profile.token ? { Authorization: `Bearer ${connection.profile.token}` } : {})
});

export const wrikeUrl = (
  connection: WrikeConnection,
  path: string,
  query: Record<string, string | undefined>
): string => urlWithQuery(`${wrikeApiBaseUrl(connection)}/${path}`, query);

export const wrikeApiBaseUrl = (connection: WrikeConnection): string => {
  const baseUrl = trustedProviderBaseUrl(connection.profile.baseUrl, {
    allowedHosts: ["www.wrike.com"],
    defaultBaseUrl: "https://www.wrike.com/api/v4",
    providerName: "Wrike"
  });
  return baseUrl.endsWith("/api/v4") ? baseUrl : `${baseUrl}/api/v4`;
};

export const wrikeFolderId = (connection: WrikeConnection): string => {
  const folderId = connection.profile.project ?? connection.profile.repository;
  if (!folderId) {
    throw new Error("Wrike folder/project ID must be configured as project or repository.");
  }

  return folderId;
};

export const basecampHeaders = (connection: BasecampConnection): Record<string, string> => ({
  Accept: "application/json",
  "User-Agent": connection.profile.username ?? "FigOps (figops@example.invalid)",
  ...(connection.profile.token ? { Authorization: `Bearer ${connection.profile.token}` } : {})
});

export const basecampUrl = (
  connection: BasecampConnection,
  path: string,
  query: Record<string, string> = {}
): string => urlWithQuery(`${basecampApiBaseUrl(connection)}/${basecampAccountId(connection)}/${path}`, query);

export const basecampApiBaseUrl = (connection: BasecampConnection): string =>
  trustedProviderBaseUrl(connection.profile.baseUrl, {
    allowedHosts: ["3.basecampapi.com"],
    defaultBaseUrl: "https://3.basecampapi.com",
    providerName: "Basecamp"
  });

export const basecampAccountId = (connection: BasecampConnection): string => {
  const accountId = connection.profile.workspace ?? connection.profile.organization;
  if (!accountId) {
    throw new Error("Basecamp account ID must be configured as workspace or organization.");
  }

  return accountId;
};

export const basecampTodoListId = (connection: BasecampConnection): string => {
  const todoListId = connection.profile.project ?? connection.profile.repository;
  if (!todoListId) {
    throw new Error("Basecamp to-do list ID must be configured as project or repository.");
  }

  return todoListId;
};

export const shortcutHeaders = (connection: ShortcutConnection): Record<string, string> => ({
  Accept: "application/json",
  "Content-Type": "application/json",
  ...(connection.profile.token ? { "Shortcut-Token": connection.profile.token } : {})
});

export const shortcutUrl = (
  connection: ShortcutConnection,
  path: string,
  query: Record<string, string> = {}
): string => urlWithQuery(`${shortcutApiBaseUrl(connection)}/${path}`, query);

export const shortcutApiBaseUrl = (connection: ShortcutConnection): string => {
  const baseUrl = trustedProviderBaseUrl(connection.profile.baseUrl, {
    allowedHosts: ["api.app.shortcut.com"],
    defaultBaseUrl: "https://api.app.shortcut.com/api/v3",
    providerName: "Shortcut"
  });
  return baseUrl.endsWith("/api/v3") ? baseUrl : `${baseUrl}/api/v3`;
};

export const shortcutProjectId = (connection: ShortcutConnection): number | undefined => {
  const projectId = connection.profile.project;
  if (!projectId) {
    return undefined;
  }

  return Number(projectId);
};

export const heightHeaders = (connection: HeightConnection): Record<string, string> => ({
  Accept: "application/json",
  "Content-Type": "application/json",
  ...(connection.profile.token ? { Authorization: `api-key ${connection.profile.token}` } : {})
});

export const heightUrl = (
  connection: HeightConnection,
  path: string,
  query: Record<string, string> = {}
): string => urlWithQuery(`${heightApiBaseUrl(connection)}/${path}`, query);

export const heightApiBaseUrl = (connection: HeightConnection): string =>
  trustedProviderBaseUrl(connection.profile.baseUrl, {
    allowedHosts: ["api.height.app"],
    defaultBaseUrl: "https://api.height.app",
    providerName: "Height"
  });

export const heightListId = (connection: HeightConnection): string => {
  const listId = connection.profile.project ?? connection.profile.repository;
  if (!listId) {
    throw new Error("Height list ID must be configured as project or repository.");
  }

  return listId;
};

const urlWithQuery = (baseUrl: string, query: Record<string, string | undefined>): string => {
  const search = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined) {
      search.set(key, value);
    }
  });
  const queryString = search.toString();
  return queryString ? `${baseUrl}?${queryString}` : baseUrl;
};
