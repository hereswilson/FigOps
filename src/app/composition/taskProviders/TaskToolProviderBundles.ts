import { AsanaTrackerAdapter } from "@modules/task-management/Infrastructure/AsanaTrackerAdapter";
import {
  BasecampTrackerAdapter,
  HeightTrackerAdapter,
  ShortcutTrackerAdapter,
  WrikeTrackerAdapter
} from "@modules/task-management/Infrastructure/LightweightProjectTrackerAdapters";
import { LinearTrackerAdapter } from "@modules/task-management/Infrastructure/LinearTrackerAdapter";
import {
  ClickUpTrackerAdapter,
  MondayTrackerAdapter,
  TrelloTrackerAdapter
} from "@modules/task-management/Infrastructure/TaskToolsTrackerAdapters";
import { YouTrackTrackerAdapter } from "@modules/task-management/Infrastructure/YouTrackTrackerAdapter";
import { ZenhubTrackerAdapter } from "@modules/task-management/Infrastructure/ZenhubTrackerAdapter";
import type { INativeFieldDiscovery } from "@modules/task-management/Domain/NativeFieldDiscovery";
import type {
  IHandoffStatusWriter,
  ITaskCommentWriter,
  ITaskTrackerReader
} from "@modules/task-management/Domain/TaskPorts";
import {
  cached,
  commentOnlyProvider,
  type TaskProviderBundle,
  type TaskProviderBundleContext,
  type TaskProviderBundleMap
} from "./TaskProviderBundle";

export const createTaskToolProviderBundles = (
  context: TaskProviderBundleContext
): TaskProviderBundleMap => {
  const liveLinear = new LinearTrackerAdapter();
  const liveAsana = new AsanaTrackerAdapter();
  const liveMonday = new MondayTrackerAdapter();
  const liveTrello = new TrelloTrackerAdapter();
  const liveClickUp = new ClickUpTrackerAdapter();
  const liveWrike = new WrikeTrackerAdapter();
  const liveBasecamp = new BasecampTrackerAdapter();
  const liveShortcut = new ShortcutTrackerAdapter();
  const liveHeight = new HeightTrackerAdapter();
  const liveZenhub = new ZenhubTrackerAdapter();
  const liveYouTrack = new YouTrackTrackerAdapter();
  const cachedZenhub = cached(liveZenhub, context);
  const taskTool = (adapter: TaskToolAdapter): TaskProviderBundle =>
    taskToolProvider(context, cached(adapter, context), adapter);
  const mondayProvider = taskTool(liveMonday);
  const youTrackProvider = taskTool(liveYouTrack);

  return {
    linear: taskTool(liveLinear),
    asana: taskTool(liveAsana),
    monday: mondayProvider,
    "monday-dev": mondayProvider,
    trello: taskTool(liveTrello),
    clickup: taskTool(liveClickUp),
    wrike: taskTool(liveWrike),
    basecamp: taskTool(liveBasecamp),
    shortcut: taskTool(liveShortcut),
    height: taskTool(liveHeight),
    zenhub: {
      fieldDiscovery: liveZenhub,
      reader: cachedZenhub,
      writer: context.unsupportedTaskTracker,
      sourceControl: context.unsupportedSourceControl
    },
    "youtrack-cloud": youTrackProvider,
    "youtrack-server": youTrackProvider
  };
};

type TaskToolAdapter = ITaskTrackerReader &
  ITaskCommentWriter &
  IHandoffStatusWriter &
  INativeFieldDiscovery;

const taskToolProvider = (
  context: TaskProviderBundleContext,
  reader: ITaskTrackerReader,
  writer: TaskToolAdapter
): TaskProviderBundle => ({
  ...commentOnlyProvider(context, reader, writer, context.unsupportedSourceControl, writer),
  fieldDiscovery: writer
});
