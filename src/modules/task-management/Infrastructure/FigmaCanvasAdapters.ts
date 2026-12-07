import { createSelectionSnapshotFromNodesAsync } from "@core/figma/createSelectionSnapshot";
import type { SelectionSnapshot } from "@core/figma/SelectionSnapshot";
import {
  isNonEmptyString,
  isRecord,
  isStringArray
} from "@core/validation/guards";
import type { CanvasLinkRepository, SelectionSnapshotProvider } from "../Domain/TaskPorts";
import type { TrackedItem } from "../Domain/TrackedItem";
import { buildFigmaDevStatus, type FigmaDevStatusValue } from "./FigmaDevStatus";
import { buildTrackedItemDevResourceLinks } from "./TaskDevResources";

const LINK_KEY = "figops.linkedTask";
const MAX_LINKED_TASK_PLUGIN_DATA_LENGTH = 32_768;

export class FigmaSelectionSnapshotProvider implements SelectionSnapshotProvider {
  async getCurrentSelection(): Promise<SelectionSnapshot> {
    const selection = figma.currentPage.selection;

    return createSelectionSnapshotFromNodesAsync(selection);
  }
}

export class FigmaCanvasLinkRepository implements CanvasLinkRepository {
  async linkSelection(request: Parameters<CanvasLinkRepository["linkSelection"]>[0]): Promise<void> {
    const nodes = await nodesFromSnapshot(request.snapshot);
    await Promise.all(nodes.map(async (node) => {
      node.setPluginData(LINK_KEY, JSON.stringify(toStoredTask(request.item)));
      node.setRelaunchData({ syncFigOps: "Sync FigOps status" });
      setVisibleDevStatus(node, request.item);
      await addDevResources(node, buildTrackedItemDevResourceLinks(request.item, node.id));
    }));
  }

  async getLinkedTask(
    request: Parameters<CanvasLinkRepository["getLinkedTask"]>[0]
  ): Promise<TrackedItem | null> {
    const node = await getNodeById(request.selectedNodeId);
    if (!node || !("getPluginData" in node)) {
      return null;
    }

    const raw = node.getPluginData(LINK_KEY);
    if (!raw) return null;
    if (raw.length > MAX_LINKED_TASK_PLUGIN_DATA_LENGTH) return null;

    const item = parseStoredTask(raw);
    if (!item) {
      return null;
    }

    if (request.provider && item.provider !== request.provider) {
      return null;
    }

    return item;
  }

  async syncStatus(request: Parameters<CanvasLinkRepository["syncStatus"]>[0]): Promise<void> {
    await this.linkSelection(request);
  }
}

const nodesFromSnapshot = async (snapshot: SelectionSnapshot): Promise<readonly SceneNode[]> => {
  if (snapshot.selectedNodeIds.length === 0) {
    return figma.currentPage.selection;
  }

  const nodes: SceneNode[] = [];
  for (const nodeId of snapshot.selectedNodeIds) {
    const node = await getNodeById(nodeId);
    if (isWritableSceneNode(node)) {
      nodes.push(node);
    }
  }

  return nodes;
};

const getNodeById = async (nodeId: string): Promise<BaseNode | null> => {
  const figmaWithAsyncLookup = figma as PluginAPI & {
    readonly getNodeByIdAsync?: (id: string) => Promise<BaseNode | null>;
  };

  if (typeof figmaWithAsyncLookup.getNodeByIdAsync === "function") {
    return figmaWithAsyncLookup.getNodeByIdAsync(nodeId);
  }

  return figma.getNodeById(nodeId);
};

const toStoredTask = (item: TrackedItem): TrackedItem => ({
  ...item,
  comments: item.comments.slice(0, 5),
  commits: item.commits.slice(0, 10),
  pullRequests: item.pullRequests.slice(0, 10)
});

const parseStoredTask = (raw: string): TrackedItem | null => {
  try {
    const value = JSON.parse(raw) as unknown;
    return isTrackedItem(value) ? value : null;
  } catch {
    return null;
  }
};

const isTrackedItem = (value: unknown): value is TrackedItem => {
  if (!isRecord(value)) {
    return false;
  }

  const candidate = value as Partial<TrackedItem>;
  return (
    isNonEmptyString(candidate.provider) &&
    isNonEmptyString(candidate.id) &&
    isNonEmptyString(candidate.key) &&
    isNonEmptyString(candidate.title) &&
    isNonEmptyString(candidate.state) &&
    Array.isArray(candidate.comments) &&
    Array.isArray(candidate.pullRequests) &&
    Array.isArray(candidate.commits) &&
    Array.isArray(candidate.branches) &&
    isStringArray(candidate.links) &&
    isCapabilities(candidate.capabilities)
  );
};

const isCapabilities = (value: unknown): value is TrackedItem["capabilities"] => {
  if (!isRecord(value)) {
    return false;
  }

  const candidate = value as Partial<TrackedItem["capabilities"]>;
  return (
    typeof candidate.canReadComments === "boolean" &&
    typeof candidate.canWriteComments === "boolean" &&
    typeof candidate.canReadPullRequests === "boolean" &&
    typeof candidate.canReadCommits === "boolean" &&
    typeof candidate.canReadBranches === "boolean" &&
    typeof candidate.canPushDesignSpec === "boolean" &&
    typeof candidate.canPushHandoffStatus === "boolean"
  );
};

const isWritableSceneNode = (node: BaseNode | null): node is SceneNode =>
  Boolean(
    node &&
    "setPluginData" in node &&
    "setRelaunchData" in node &&
    "getDevResourcesAsync" in node &&
    "addDevResourceAsync" in node
  );

const addDevResources = async (
  node: SceneNode,
  links: readonly ReturnType<typeof buildTrackedItemDevResourceLinks>[number][]
): Promise<void> => {
  const existing = new Set((await node.getDevResourcesAsync()).map((resource) => resource.url));
  const pendingLinks = links.filter((link) => {
    if (existing.has(link.url)) {
      return false;
    }

    existing.add(link.url);
    return true;
  });

  await Promise.all(pendingLinks.map((link) => node.addDevResourceAsync(link.url, link.name)));
};

const setVisibleDevStatus = (node: SceneNode, item: TrackedItem): void => {
  if ("devStatus" in node) {
    (node as SceneNode & { devStatus: FigmaDevStatusValue | null }).devStatus =
      buildFigmaDevStatus(item);
  }
};
