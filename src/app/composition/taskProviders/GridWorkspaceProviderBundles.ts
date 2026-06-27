import {
  AirtableTrackerAdapter,
  MicrosoftPlannerTrackerAdapter,
  MicrosoftProjectTrackerAdapter,
  SmartsheetTrackerAdapter
} from "@modules/task-management/Infrastructure/GridTrackerAdapters";
import {
  CodaTrackerAdapter,
  NotionTrackerAdapter
} from "@modules/task-management/Infrastructure/WorkspaceDocsTrackerAdapters";
import {
  cached,
  commentOnlyProvider,
  readerOnlyProvider,
  type TaskProviderBundleContext,
  type TaskProviderBundleMap
} from "./TaskProviderBundle";

export const createGridWorkspaceProviderBundles = (
  context: TaskProviderBundleContext
): TaskProviderBundleMap => {
  const livePlanner = new MicrosoftPlannerTrackerAdapter();
  const liveProject = new MicrosoftProjectTrackerAdapter();
  const liveAirtable = new AirtableTrackerAdapter();
  const liveSmartsheet = new SmartsheetTrackerAdapter();
  const liveNotion = new NotionTrackerAdapter();
  const liveCoda = new CodaTrackerAdapter();

  return {
    "microsoft-planner": {
      ...readerOnlyProvider(context, cached(livePlanner, context)),
      fieldDiscovery: livePlanner
    },
    "microsoft-project": {
      ...readerOnlyProvider(context, cached(liveProject, context)),
      fieldDiscovery: liveProject
    },
    airtable: {
      ...commentOnlyProvider(
        context,
        cached(liveAirtable, context),
        liveAirtable,
        context.unsupportedSourceControl,
        liveAirtable
      ),
      fieldDiscovery: liveAirtable
    },
    smartsheet: {
      ...commentOnlyProvider(
        context,
        cached(liveSmartsheet, context),
        liveSmartsheet,
        context.unsupportedSourceControl,
        liveSmartsheet
      ),
      fieldDiscovery: liveSmartsheet
    },
    notion: {
      ...commentOnlyProvider(
        context,
        cached(liveNotion, context),
        liveNotion,
        context.unsupportedSourceControl,
        liveNotion
      ),
      fieldDiscovery: liveNotion
    },
    coda: {
      ...commentOnlyProvider(
        context,
        cached(liveCoda, context),
        liveCoda,
        context.unsupportedSourceControl,
        liveCoda
      ),
      fieldDiscovery: liveCoda
    }
  };
};
