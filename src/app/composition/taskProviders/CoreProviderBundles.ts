import { AzureDevOpsTrackerAdapter } from "@modules/task-management/Infrastructure/AzureDevOpsTrackerAdapter";
import {
  JiraCloudTrackerAdapter,
  JiraDataCenterTrackerAdapter
} from "@modules/task-management/Infrastructure/JiraTrackerAdapters";
import { MockSourceControlReader } from "@modules/task-management/Infrastructure/MockSourceControlReader";
import {
  cached,
  cachedSourceControl,
  type TaskProviderBundleContext,
  type TaskProviderBundleMap
} from "./TaskProviderBundle";

export const createCoreProviderBundles = (
  context: TaskProviderBundleContext
): TaskProviderBundleMap => {
  const liveAdo = new AzureDevOpsTrackerAdapter();
  const liveJiraCloud = new JiraCloudTrackerAdapter();
  const liveJiraDataCenter = new JiraDataCenterTrackerAdapter();
  const cachedAdo = cached(liveAdo, context);
  const cachedAdoSourceControl = cachedSourceControl(liveAdo, context);
  const cachedJiraCloud = cached(liveJiraCloud, context);
  const cachedJiraDataCenter = cached(liveJiraDataCenter, context);
  const mockSourceControl = new MockSourceControlReader();

  return {
    "azure-devops": {
      fieldDiscovery: liveAdo,
      reader: cachedAdo,
      writer: context.liveWrites ? liveAdo : context.mockWriter,
      sourceControl: cachedAdoSourceControl
    },
    "azure-devops-server": {
      fieldDiscovery: liveAdo,
      reader: cachedAdo,
      writer: context.liveWrites ? liveAdo : context.mockWriter,
      sourceControl: cachedAdoSourceControl
    },
    "jira-cloud": {
      fieldDiscovery: liveJiraCloud,
      reader: cachedJiraCloud,
      writer: context.liveWrites ? liveJiraCloud : context.mockWriter,
      sourceControl: mockSourceControl
    },
    "jira-data-center": {
      fieldDiscovery: liveJiraDataCenter,
      reader: cachedJiraDataCenter,
      writer: context.liveWrites ? liveJiraDataCenter : context.mockWriter,
      sourceControl: mockSourceControl
    }
  };
};
