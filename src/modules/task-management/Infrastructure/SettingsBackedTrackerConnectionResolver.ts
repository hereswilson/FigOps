import type { Mediator } from "@core/messaging/Mediator";
import type {
  SourceControlProviderKind,
  TrackerProviderKind
} from "@core/platform/TrackerProviderKind";
import { createGenericProviderProfile } from "@core/platform/ProviderProfile";
import {
  GetActiveSettingsQuery,
  type AppSettings
} from "@modules/settings-management/PublicAPI";
import type {
  SourceControlConnection,
  TrackerConnection,
  TrackerConnectionResolver
} from "../Domain/TrackerConnection";

export class SettingsBackedTrackerConnectionResolver implements TrackerConnectionResolver {
  constructor(private readonly mediator: Mediator) {}

  async resolve(provider?: TrackerProviderKind): Promise<TrackerConnection> {
    const settings = await this.mediator.send(new GetActiveSettingsQuery());
    if (!provider && settings.issueTrackerSelectionConfirmed === false) {
      throw new Error("Choose an issue tracker in Settings before connecting.");
    }
    const activeProvider = provider ?? settings.activeIssueTracker ?? settings.activeProvider;

    if (activeProvider === "azure-devops") {
      const profile = settings.credentials.azureDevOps;
      if (!profile) throw new Error("Azure DevOps credentials are not configured.");

      return {
        provider: "azure-devops",
        organization: profile.organization,
        project: profile.project,
        pat: profile.pat,
        repositoryId: profile.repositoryId,
        team: profile.team,
        fieldMappings: mapFields(settings, activeProvider)
      };
    }

    if (activeProvider === "azure-devops-server") {
      const profile = settings.credentials.azureDevOpsServer;
      if (!profile) throw new Error("Azure DevOps Server credentials are not configured.");

      return {
        provider: "azure-devops-server",
        serverUrl: profile.serverUrl,
        collection: profile.collection,
        project: profile.project,
        pat: profile.pat,
        repositoryId: profile.repositoryId,
        team: profile.team,
        apiVersion: profile.apiVersion,
        fieldMappings: mapFields(settings, activeProvider)
      };
    }

    if (activeProvider === "jira-cloud") {
      const profile = settings.credentials.jiraCloud;
      if (!profile) throw new Error("Jira Cloud credentials are not configured.");

      return {
        provider: "jira-cloud",
        siteUrl: profile.siteUrl,
        email: profile.email,
        apiToken: profile.apiToken,
        fieldMappings: mapFields(settings, activeProvider)
      };
    }

    if (activeProvider === "jira-data-center") {
      const profile = settings.credentials.jiraDataCenter;
      if (!profile) throw new Error("Jira Data Center credentials are not configured.");

      return {
        provider: "jira-data-center",
        baseUrl: profile.baseUrl,
        token: profile.token,
        fieldMappings: mapFields(settings, activeProvider)
      };
    }

    const profile = settings.credentials.platformProfiles?.[activeProvider];
    if (!profile) throw new Error(`${activeProvider} credentials are not configured.`);
    const profileResult = createGenericProviderProfile(activeProvider, profile);
    if (!profileResult.ok) throw new Error(profileResult.errors.join(" "));

    return {
      provider: activeProvider,
      profile: profileResult.value,
      fieldMappings: mapFields(settings, activeProvider)
    };
  }

  async resolveSourceControl(
    provider?: SourceControlProviderKind
  ): Promise<SourceControlConnection> {
    const settings = await this.mediator.send(new GetActiveSettingsQuery());
    if (!provider && settings.sourceControlSelectionConfirmed === false) return { provider: "none" };
    const activeProvider = provider ?? settings.activeSourceControl ?? "none";

    if (activeProvider === "none") {
      return { provider: "none" };
    }

    if (activeProvider === "azure-devops") {
      const profile = settings.credentials.azureDevOps;
      if (!profile) throw new Error("Azure DevOps credentials are not configured.");

      return {
        provider: "azure-devops",
        organization: profile.organization,
        project: profile.project,
        pat: profile.pat,
        repositoryId: profile.repositoryId,
        team: profile.team,
        fieldMappings: mapFields(settings, activeProvider)
      };
    }

    if (activeProvider === "azure-devops-server") {
      const profile = settings.credentials.azureDevOpsServer;
      if (!profile) throw new Error("Azure DevOps Server credentials are not configured.");

      return {
        provider: "azure-devops-server",
        serverUrl: profile.serverUrl,
        collection: profile.collection,
        project: profile.project,
        pat: profile.pat,
        repositoryId: profile.repositoryId,
        team: profile.team,
        apiVersion: profile.apiVersion,
        fieldMappings: mapFields(settings, activeProvider)
      };
    }

    const profile = settings.credentials.platformProfiles?.[activeProvider];
    if (!profile) throw new Error(`${activeProvider} source control credentials are not configured.`);
    const profileResult = createGenericProviderProfile(activeProvider, profile);
    if (!profileResult.ok) throw new Error(profileResult.errors.join(" "));

    return {
      provider: activeProvider,
      profile: profileResult.value
    };
  }
}

const mapFields = (
  settings: AppSettings,
  provider: TrackerProviderKind
): Record<string, string> => {
  const mapping = settings.fieldMappings.find((field) => field.provider === provider);
  return {
    acceptanceCriteria: mapping?.acceptanceCriteriaField ?? "",
    handoffStatus: mapping?.handoffStatusField ?? "",
    designSpec: mapping?.designSpecField ?? ""
  };
};
