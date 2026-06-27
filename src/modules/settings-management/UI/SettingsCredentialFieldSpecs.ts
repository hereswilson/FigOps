import type {
  AzureDevOpsField,
  AzureDevOpsServerField,
  GenericPlatformProfileField,
  JiraCloudField,
  JiraDataCenterField
} from "./SettingsPanelModel";

export type CredentialInputType = "password" | "text";

export interface CredentialFieldSpec<TKey extends string> {
  readonly inputType: CredentialInputType;
  readonly key: TKey;
  readonly label: string;
  readonly placeholder?: string;
}

export const azureDevOpsCredentialFieldSpecs: readonly CredentialFieldSpec<AzureDevOpsField>[] = [
  { key: "organization", label: "ADO Organization", inputType: "text" },
  { key: "project", label: "ADO Project", inputType: "text" },
  { key: "pat", label: "ADO PAT", inputType: "password" },
  { key: "repositoryId", label: "Repository ID", inputType: "text" }
];

export const azureDevOpsServerCredentialFieldSpecs: readonly CredentialFieldSpec<AzureDevOpsServerField>[] = [
  { key: "serverUrl", label: "ADO Server URL", inputType: "text" },
  { key: "collection", label: "ADO Collection", inputType: "text" },
  { key: "project", label: "ADO Server Project", inputType: "text" },
  { key: "pat", label: "ADO Server PAT", inputType: "password" },
  { key: "repositoryId", label: "ADO Server Repository ID", inputType: "text" },
  { key: "apiVersion", label: "ADO API Version", inputType: "text" }
];

export const jiraCloudCredentialFieldSpecs: readonly CredentialFieldSpec<JiraCloudField>[] = [
  { key: "siteUrl", label: "Jira Cloud Site URL", inputType: "text" },
  { key: "email", label: "Jira Cloud Email", inputType: "text" },
  { key: "apiToken", label: "Jira Cloud API Token", inputType: "password" }
];

export const jiraDataCenterCredentialFieldSpecs: readonly CredentialFieldSpec<JiraDataCenterField>[] = [
  { key: "baseUrl", label: "Jira Data Center Base URL", inputType: "text" },
  { key: "token", label: "Jira Data Center Token", inputType: "password" }
];

export const genericPlatformCredentialFieldSpecs = ({
  baseUrlPlaceholder,
  providerLabel,
  repositoryPlaceholder,
  requiresBaseUrl
}: {
  readonly baseUrlPlaceholder?: string;
  readonly providerLabel: string;
  readonly repositoryPlaceholder?: string;
  readonly requiresBaseUrl: boolean;
}): readonly CredentialFieldSpec<GenericPlatformProfileField>[] => [
  ...(requiresBaseUrl
    ? [{
        key: "baseUrl" as const,
        label: `${providerLabel} Base URL`,
        inputType: "text" as const,
        placeholder: baseUrlPlaceholder
      }]
    : []),
  { key: "workspace", label: "Workspace / Organization", inputType: "text" },
  { key: "project", label: "Project / Space", inputType: "text" },
  {
    key: "repository",
    label: "Repository / Board",
    inputType: "text",
    placeholder: repositoryPlaceholder
  },
  { key: "username", label: "Username / Email", inputType: "text" },
  { key: "token", label: "Token / API Key", inputType: "password" },
  { key: "apiVersion", label: "API Version", inputType: "text" }
];
