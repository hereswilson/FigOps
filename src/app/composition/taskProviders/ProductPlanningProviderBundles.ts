import {
  AhaRoadmapsTrackerAdapter,
  JiraAlignTrackerAdapter,
  ProductboardTrackerAdapter,
  RallyTrackerAdapter,
  ServiceNowAgileTrackerAdapter,
  TargetprocessTrackerAdapter
} from "@modules/task-management/Infrastructure/ProductPlanningTrackerAdapters";
import {
  cached,
  readerOnlyProvider,
  type TaskProviderBundleContext,
  type TaskProviderBundleMap
} from "./TaskProviderBundle";

export const createProductPlanningProviderBundles = (
  context: TaskProviderBundleContext
): TaskProviderBundleMap => {
  const liveProductboard = new ProductboardTrackerAdapter();
  const liveAha = new AhaRoadmapsTrackerAdapter();
  const liveServiceNow = new ServiceNowAgileTrackerAdapter();
  const liveJiraAlign = new JiraAlignTrackerAdapter();
  const liveRally = new RallyTrackerAdapter();
  const liveTargetprocess = new TargetprocessTrackerAdapter();

  return {
    productboard: {
      ...readerOnlyProvider(context, cached(liveProductboard, context)),
      fieldDiscovery: liveProductboard
    },
    "aha-roadmaps": {
      ...readerOnlyProvider(context, cached(liveAha, context)),
      fieldDiscovery: liveAha
    },
    "servicenow-agile": {
      ...readerOnlyProvider(context, cached(liveServiceNow, context)),
      fieldDiscovery: liveServiceNow
    },
    "jira-align": {
      ...readerOnlyProvider(context, cached(liveJiraAlign, context)),
      fieldDiscovery: liveJiraAlign
    },
    rally: {
      ...readerOnlyProvider(context, cached(liveRally, context)),
      fieldDiscovery: liveRally
    },
    "targetprocess-cloud": {
      ...readerOnlyProvider(context, cached(liveTargetprocess, context)),
      fieldDiscovery: liveTargetprocess
    },
    "targetprocess-on-premise": {
      ...readerOnlyProvider(context, cached(liveTargetprocess, context)),
      fieldDiscovery: liveTargetprocess
    }
  };
};
