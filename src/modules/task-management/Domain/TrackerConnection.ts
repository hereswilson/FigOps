import type {
  SourceControlProviderKind,
  TrackerProviderKind
} from "@core/platform/TrackerProviderKind";

export interface GenericPlatformConnectionProfile {
  readonly baseUrl?: string;
  readonly organization?: string;
  readonly workspace?: string;
  readonly project?: string;
  readonly repository?: string;
  readonly username?: string;
  readonly token?: string;
  readonly apiVersion?: string;
}

export interface AzureDevOpsConnection {
  readonly provider: "azure-devops";
  readonly organization: string;
  readonly project: string;
  readonly pat: string;
  readonly repositoryId?: string;
  readonly team?: string;
  readonly fieldMappings?: Record<string, string>;
}

export interface AzureDevOpsServerConnection {
  readonly provider: "azure-devops-server";
  readonly serverUrl: string;
  readonly collection: string;
  readonly project: string;
  readonly pat: string;
  readonly repositoryId?: string;
  readonly team?: string;
  readonly apiVersion?: string;
  readonly fieldMappings?: Record<string, string>;
}

export interface JiraCloudConnection {
  readonly provider: "jira-cloud";
  readonly siteUrl: string;
  readonly email: string;
  readonly apiToken: string;
  readonly fieldMappings?: Record<string, string>;
}

export interface JiraDataCenterConnection {
  readonly provider: "jira-data-center";
  readonly baseUrl: string;
  readonly token: string;
  readonly fieldMappings?: Record<string, string>;
}

export interface ExternalTrackerConnection {
  readonly provider: Exclude<
    TrackerProviderKind,
    "azure-devops" | "azure-devops-server" | "jira-cloud" | "jira-data-center"
  >;
  readonly profile: GenericPlatformConnectionProfile;
  readonly fieldMappings?: Record<string, string>;
}

export interface ExternalSourceControlConnection {
  readonly provider: Exclude<
    SourceControlProviderKind,
    "none" | "azure-devops" | "azure-devops-server"
  >;
  readonly profile: GenericPlatformConnectionProfile;
}

export interface NoSourceControlConnection {
  readonly provider: "none";
}

export type TrackerConnection =
  | AzureDevOpsConnection
  | AzureDevOpsServerConnection
  | JiraCloudConnection
  | JiraDataCenterConnection
  | ExternalTrackerConnection;

export type SourceControlConnection =
  | AzureDevOpsConnection
  | AzureDevOpsServerConnection
  | ExternalSourceControlConnection
  | NoSourceControlConnection;

export type PlatformConnection = TrackerConnection | SourceControlConnection;

export interface TrackerConnectionResolver {
  resolve(provider?: TrackerProviderKind): Promise<TrackerConnection>;
  resolveSourceControl(provider?: SourceControlProviderKind): Promise<SourceControlConnection>;
}
