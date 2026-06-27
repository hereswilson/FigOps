import { EffectGraphQlClient, EffectJsonHttpClient, defaultProviderRequestOptions } from "@core/http/EffectProviderHttp";
import { defaultFetch, type FetchLike } from "@core/http/FetchLike";
import { ProviderHttpError } from "@core/http/ProviderHttp";
import {
  dynamicAllowedHosts,
  trustedProviderBaseUrl
} from "@core/platform/ProviderEndpointTrust";
import {
  platformProviderCatalog,
  type PlatformCapabilityFlags,
  type PlatformProviderKind
} from "@core/platform/TrackerProviderKind";
import type {
  ConnectionPermissionProbe,
  ConnectionPermissionProbeRequest,
  ConnectionPermissionProbeResult,
  RuntimePermissionProbe
} from "../Domain/ConnectionDiagnostics";
import { providerDiagnosticProfiles } from "../Domain/ConnectionDiagnostics";
import type { AppSettings, GenericPlatformProfile } from "../Domain/Settings";

export class ProviderConnectionPermissionProbe implements ConnectionPermissionProbe {
  constructor(private readonly fetcher: FetchLike = defaultFetch) {}

  async probe(request: ConnectionPermissionProbeRequest): Promise<ConnectionPermissionProbeResult> {
    try {
      switch (request.provider) {
        case "azure-devops":
        case "azure-devops-server":
          return await this.probeAzureDevOps(request);
        case "github":
        case "github-enterprise-cloud":
        case "github-enterprise-server":
          return await this.probeGitHub(request);
        case "jira-cloud":
        case "jira-data-center":
          return await this.probeJira(request);
        case "linear":
          return await this.probeLinear(request);
        default:
          return providerSpecificProbeGuidance(request.provider);
      }
    } catch (error) {
      return probeFailure(request.provider, error);
    }
  }

  private async probeGitHub(
    request: ConnectionPermissionProbeRequest
  ): Promise<ConnectionPermissionProbeResult> {
    const profile = genericProfile(request.settings, request.provider);
    const repository = githubRepositoryParts(profile);
    const baseUrl = githubApiBaseUrl(request.provider, profile);
    const response = await new EffectJsonHttpClient(this.fetcher, "GitHub").getJson<GitHubRepo>(
      `${baseUrl}/repos/${encodeURIComponent(repository.owner)}/${encodeURIComponent(repository.repo)}`,
      {
        headers: {
          Accept: "application/vnd.github+json",
          ...(profile.token ? { Authorization: `Bearer ${profile.token}` } : {}),
          "X-GitHub-Api-Version": profile.apiVersion ?? "2022-11-28"
        },
        ...defaultProviderRequestOptions
      }
    );
    const permissions = response.permissions ?? {};
    const canRead = Boolean(
      permissions.pull || permissions.push || permissions.triage || permissions.maintain || permissions.admin
    );
    const canWrite = Boolean(
      permissions.push || permissions.triage || permissions.maintain || permissions.admin
    );

    return {
      permissions: {
        canReadItems: canRead,
        canWriteComments: canWrite,
        canReadPullRequests: canRead,
        canReadCommits: canRead,
        canReadBranches: canRead,
        canLinkBranches: canRead
      }
    };
  }

  private async probeJira(
    request: ConnectionPermissionProbeRequest
  ): Promise<ConnectionPermissionProbeResult> {
    const isCloud = request.provider === "jira-cloud";
    const jira = isCloud
      ? jiraCloudProfile(request.settings)
      : jiraDataCenterProfile(request.settings);
    const response = await new EffectJsonHttpClient(
      this.fetcher,
      isCloud ? "Jira Cloud" : "Jira Data Center"
    ).getJson<JiraMyPermissionsResponse>(
      `${trimSlash(jira.baseUrl)}/rest/api/${isCloud ? "3" : "2"}/mypermissions?permissions=BROWSE_PROJECTS,ADD_COMMENTS,EDIT_ISSUES`,
      {
        headers: jira.headers,
        ...defaultProviderRequestOptions
      }
    );
    const canEdit = permissionGranted(response, "EDIT_ISSUES") || permissionGranted(response, "EDIT_ISSUE");

    return {
      permissions: {
        canReadItems: permissionGranted(response, "BROWSE_PROJECTS"),
        canWriteComments: permissionGranted(response, "ADD_COMMENTS"),
        canPushDesignSpec: canEdit,
        canPushHandoffStatus: canEdit
      }
    };
  }

  private async probeAzureDevOps(
    request: ConnectionPermissionProbeRequest
  ): Promise<ConnectionPermissionProbeResult> {
    const ado = azureProfile(
      request.settings,
      request.provider === "azure-devops-server" ? "azure-devops-server" : "azure-devops"
    );
    const http = new EffectJsonHttpClient(this.fetcher, "Azure DevOps");
    await http.getJson<unknown>(
      `${ado.collectionUrl}/_apis/projects/${encodeURIComponent(
        ado.project
      )}?api-version=${ado.apiVersion}`,
      {
        headers: ado.headers,
        ...defaultProviderRequestOptions
      }
    );

    const repositoryConfigured = Boolean(ado.repositoryId);
    if (ado.repositoryId) {
      await http.getJson<unknown>(
        `${ado.projectUrl}/_apis/git/repositories/${encodeURIComponent(
          ado.repositoryId
        )}?api-version=${ado.apiVersion}`,
        {
          headers: ado.headers,
          ...defaultProviderRequestOptions
        }
      );
    }

    return {
      permissions: {
        canReadItems: true,
        canReadPullRequests: true,
        canReadCommits: repositoryConfigured,
        canReadBranches: repositoryConfigured,
        canLinkBranches: repositoryConfigured
      }
    };
  }

  private async probeLinear(
    request: ConnectionPermissionProbeRequest
  ): Promise<ConnectionPermissionProbeResult> {
    const profile = genericProfile(request.settings, "linear");
    const endpoint = linearGraphQlUrl(profile);
    const response = await new EffectGraphQlClient(this.fetcher, {
      endpoint,
      provider: "Linear",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(profile.token ? { Authorization: `Bearer ${profile.token}` } : {})
      }
    }).send<LinearViewerData>(
      `
        query FigOpsLinearViewerProbe {
          viewer {
            id
          }
        }
      `,
      {},
      {
        ...defaultProviderRequestOptions
      }
    );

    return {
      permissions: {
        canReadItems: Boolean(response.viewer?.id)
      }
    };
  }
}

interface GitHubRepo {
  readonly permissions?: {
    readonly admin?: boolean;
    readonly maintain?: boolean;
    readonly pull?: boolean;
    readonly push?: boolean;
    readonly triage?: boolean;
  };
}

interface JiraMyPermissionsResponse {
  readonly permissions?: Record<string, { readonly havePermission?: boolean }>;
}

interface LinearViewerData {
  readonly viewer?: {
    readonly id?: string;
  };
}

const genericProfile = (
  settings: AppSettings,
  provider: PlatformProviderKind
): GenericPlatformProfile => settings.credentials.platformProfiles?.[provider] ?? {};

const githubRepositoryParts = (
  profile: GenericPlatformProfile
): { readonly owner: string; readonly repo: string } => {
  const [owner, repo] = profile.repository?.split("/") ?? [];
  if (!owner || !repo) {
    throw new Error("GitHub repository must be configured as owner/repo.");
  }

  return { owner, repo };
};

const githubApiBaseUrl = (
  provider: PlatformProviderKind,
  profile: GenericPlatformProfile
): string =>
  trustedProviderBaseUrl(profile.baseUrl, {
    allowedHosts:
      provider === "github-enterprise-server"
        ? dynamicAllowedHosts(profile.baseUrl)
        : ["api.github.com"],
    defaultBaseUrl: "https://api.github.com",
    providerName: "GitHub"
  });

const jiraCloudProfile = (
  settings: AppSettings
): { readonly baseUrl: string; readonly headers: Record<string, string> } => {
  const credentials = settings.credentials.jiraCloud;
  const rawBaseUrl = credentials?.siteUrl ?? "";
  return {
    baseUrl: trustedProviderBaseUrl(rawBaseUrl, {
      allowedHosts: dynamicAllowedHosts(rawBaseUrl),
      defaultBaseUrl: rawBaseUrl,
      providerName: "Jira Cloud"
    }),
    headers: {
      Accept: "application/json",
      Authorization: `Basic ${btoa(`${credentials?.email ?? ""}:${credentials?.apiToken ?? ""}`)}`
    }
  };
};

const jiraDataCenterProfile = (
  settings: AppSettings
): { readonly baseUrl: string; readonly headers: Record<string, string> } => {
  const credentials = settings.credentials.jiraDataCenter;
  const rawBaseUrl = credentials?.baseUrl ?? "";
  return {
    baseUrl: trustedProviderBaseUrl(rawBaseUrl, {
      allowedHosts: dynamicAllowedHosts(rawBaseUrl),
      defaultBaseUrl: rawBaseUrl,
      providerName: "Jira Data Center"
    }),
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${credentials?.token ?? ""}`
    }
  };
};

const azureProfile = (
  settings: AppSettings,
  provider: "azure-devops" | "azure-devops-server"
): {
  readonly apiVersion: string;
  readonly collectionUrl: string;
  readonly headers: Record<string, string>;
  readonly project: string;
  readonly projectUrl: string;
  readonly repositoryId?: string;
} => {
  if (provider === "azure-devops") {
    const credentials = settings.credentials.azureDevOps;
    const organization = credentials?.organization ?? "";
    const project = credentials?.project ?? "";
    const collectionUrl = `https://dev.azure.com/${encodeURIComponent(organization)}`;
    return {
      apiVersion: "7.1",
      collectionUrl,
      headers: azureHeaders(credentials?.pat),
      project,
      projectUrl: `${collectionUrl}/${encodeURIComponent(project)}`,
      repositoryId: credentials?.repositoryId
    };
  }

  const credentials = settings.credentials.azureDevOpsServer;
  const serverUrl = trustedProviderBaseUrl(credentials?.serverUrl, {
    allowedHosts: dynamicAllowedHosts(credentials?.serverUrl),
    defaultBaseUrl: credentials?.serverUrl ?? "",
    providerName: "Azure DevOps Server"
  });
  const collectionUrl = `${serverUrl}/${encodeURIComponent(
    credentials?.collection ?? ""
  )}`;
  const project = credentials?.project ?? "";
  const apiVersion = credentials?.apiVersion ?? "7.1";

  return {
    apiVersion,
    collectionUrl,
    headers: azureHeaders(credentials?.pat),
    project,
    projectUrl: `${collectionUrl}/${encodeURIComponent(project)}`,
    repositoryId: credentials?.repositoryId
  };
};

const azureHeaders = (pat: string | undefined): Record<string, string> => ({
  Accept: "application/json",
  Authorization: `Basic ${btoa(`:${pat ?? ""}`)}`
});

const permissionGranted = (
  response: JiraMyPermissionsResponse,
  permission: string
): boolean => response.permissions?.[permission]?.havePermission === true;

const linearGraphQlUrl = (profile: GenericPlatformProfile): string => {
  const baseUrl = trustedProviderBaseUrl(profile.baseUrl, {
    allowedHosts: ["api.linear.app"],
    defaultBaseUrl: "https://api.linear.app/graphql",
    providerName: "Linear"
  });
  return baseUrl.endsWith("/graphql") ? baseUrl : `${baseUrl}/graphql`;
};

const probeFailure = (
  provider: PlatformProviderKind,
  error: unknown
): ConnectionPermissionProbeResult => {
  if (error instanceof ProviderHttpError && error.kind === "auth") {
    return {
      permissions: deniedImplementedCapabilities(provider),
      checks: [
        {
          code: "settings.diagnostics.provider_auth_failed",
          label: "Provider authentication",
          message: `${platformProviderCatalog[provider].label} rejected the configured token or the token lacks required scopes.`,
          severity: "error",
          fix: "Create a new least-privilege token with the read scopes first, then add write scopes only for enabled write actions."
        }
      ]
    };
  }

  return {
    permissions: {},
    checks: [
      {
        code: "settings.diagnostics.provider_probe_failed",
        label: "Provider probe",
        message: `${platformProviderCatalog[provider].label} could not complete a live permission probe.`,
        severity: "error",
        fix: "Check the provider base URL, token scopes, Figma manifest domain, VPN/proxy access, and provider availability."
      }
    ]
  };
};

const deniedImplementedCapabilities = (provider: PlatformProviderKind): RuntimePermissionProbe =>
  Object.entries(platformProviderCatalog[provider].implementedCapabilities).reduce<
    Partial<Record<keyof PlatformCapabilityFlags, boolean>>
  >((denied, [capability, implemented]) => {
    if (implemented) {
      denied[capability as keyof PlatformCapabilityFlags] = false;
    }

    return denied;
  }, {});

const trimSlash = (value: string): string => value.replace(/\/+$/, "");

const providerSpecificProbeGuidance = (
  provider: PlatformProviderKind
): ConnectionPermissionProbeResult => {
  const profile = providerDiagnosticProfiles[provider];
  if (profile.probeMode === "not-applicable") {
    return { permissions: {} };
  }

  if (profile.probeMode === "backend-assisted") {
    return {
      checks: [
        {
          code: "settings.diagnostics.backend_assisted_scope_probe_required",
          label: "Backend-assisted scope probe",
          message: `${platformProviderCatalog[provider].label} needs backend-assisted diagnostics for deep token-scope auditing, tenant policy, or admin-consented provider checks.`,
          severity: "warning",
          fix: "Use the plugin's local setup checks now; add a backend diagnostic broker before relying on org-wide scope auditing or safe write probes."
        }
      ],
      permissions: {}
    };
  }

  return {
    checks: [
      {
        code: "settings.diagnostics.provider_specific_probe_pending",
        label: "Provider-specific probe",
        message: `${platformProviderCatalog[provider].label} has provider-specific setup guidance, but deep live permission parsing is not implemented for this provider yet.`,
        severity: "info",
        fix: profile.requiredScopes.length
          ? `Confirm token scopes manually: ${profile.requiredScopes.join(", ")}.`
          : undefined
      }
    ],
    permissions: {}
  };
};
