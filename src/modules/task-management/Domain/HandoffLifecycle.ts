import type { ComponentMap } from "@core/codegen/ComponentMap";
import type { DesignAst } from "@core/design/DesignAst";

export type HandoffLifecycleState =
  | "blocked"
  | "changed"
  | "draft"
  | "implemented"
  | "needs-review"
  | "ready";

export interface HandoffLifecycleEventDraft {
  readonly state: HandoffLifecycleState;
  readonly nodeId: string;
  readonly itemId?: string;
  readonly occurredAt: string;
  readonly summary: string;
}

export interface HandoffLifecycleEvent extends HandoffLifecycleEventDraft {
  readonly providerStatusLabel: string;
  readonly canvasStatus: {
    readonly badge: string;
    readonly relaunchAction: "Open FigOps to sync";
  };
}

export interface HandoffBaselineRequest {
  readonly designAst: DesignAst;
  readonly componentMap: ComponentMap;
  readonly handoffId: string;
  readonly createdAt: string;
}

export interface HandoffBaseline {
  readonly handoffId: string;
  readonly createdAt: string;
  readonly tokens: Readonly<Record<string, string>>;
  readonly layouts: Readonly<Record<string, HandoffLayoutSignature>>;
  readonly componentMap: Readonly<Record<string, string>>;
}

export interface HandoffLayoutSignature {
  readonly direction?: string;
  readonly gap?: number;
}

export interface HandoffBaselineComparison {
  readonly handoffId: string;
  readonly changed: boolean;
  readonly summary: string;
  readonly groups: readonly HandoffBaselineChangeGroup[];
}

export interface HandoffBaselineChangeGroup {
  readonly kind: "component-map" | "layout" | "token";
  readonly changes: readonly HandoffBaselineChange[];
}

export interface HandoffBaselineChange {
  readonly path: string;
  readonly before?: string | number | boolean;
  readonly after?: string | number | boolean;
}

export const createHandoffLifecycleEvent = (
  draft: HandoffLifecycleEventDraft
): HandoffLifecycleEvent => ({
  ...draft,
  providerStatusLabel: labelForState(draft.state),
  canvasStatus: {
    badge: draft.state.toUpperCase(),
    relaunchAction: "Open FigOps to sync"
  }
});

export const summarizeHandoffLifecycle = (
  events: readonly HandoffLifecycleEvent[]
): HandoffLifecycleEvent => {
  const latest = latestByTimestamp(events, (event) => event.occurredAt);
  if (!latest) {
    throw new Error("At least one handoff lifecycle event is required.");
  }

  return latest;
};

export const buildHandoffBaseline = (request: HandoffBaselineRequest): HandoffBaseline => ({
  handoffId: request.handoffId,
  createdAt: request.createdAt,
  ...baselineSignatures(request.designAst, request.componentMap)
});

export const compareDesignToHandoffBaseline = (
  designAst: DesignAst,
  baseline: HandoffBaseline
): HandoffBaselineComparison => {
  const current = baselineSignatures(designAst, { entries: [] });
  const groups = [
    changeGroup("token", compareRecord("tokens", baseline.tokens, current.tokens)),
    changeGroup("layout", compareLayoutRecords(baseline.layouts, current.layouts)),
    changeGroup(
      "component-map",
      compareRecord("componentMap", baseline.componentMap, current.componentMap)
    )
  ].filter((group): group is HandoffBaselineChangeGroup => group.changes.length > 0);

  return {
    handoffId: baseline.handoffId,
    changed: groups.length > 0,
    summary: `${groups.length} changes since the last reviewed handoff.`,
    groups
  };
};

const labelForState = (state: HandoffLifecycleState): string => {
  switch (state) {
    case "blocked":
      return "Blocked";
    case "changed":
      return "Changed since handoff";
    case "draft":
      return "Draft";
    case "implemented":
      return "Implemented";
    case "needs-review":
      return "Needs review";
    case "ready":
      return "Ready for implementation";
  }
};

const baselineSignatures = (
  designAst: DesignAst,
  componentMap: ComponentMap
): Pick<HandoffBaseline, "componentMap" | "layouts" | "tokens"> => {
  const targetComponentNamesByFigmaName = new Map(
    componentMap.entries.map((entry) => [entry.figmaComponentName, entry.targetComponentName])
  );
  const tokens: Record<string, string> = {};
  const layouts: Record<string, HandoffLayoutSignature> = {};
  const componentMapSignatures: Record<string, string> = {};
  const stack = [...designAst.roots].reverse();

  while (stack.length > 0) {
    const node = stack.pop();
    if (node === undefined) {
      continue;
    }

    for (const token of node.tokens) {
      tokens[`${node.name}.tokens.${token.property}`] = token.name;
    }

    if ((node.kind === "layout" || node.kind === "component") && node.layout) {
      layouts[node.name] = {
        direction: node.layout.direction,
        ...(node.layout.gap === undefined ? {} : { gap: node.layout.gap })
      };
    }

    if (node.kind === "component") {
      const mappedTargetComponentName = targetComponentNamesByFigmaName.get(
        node.component.figmaComponentName
      );
      componentMapSignatures[`${node.component.figmaComponentName}.targetComponentName`] =
        node.component.targetComponentName ??
        mappedTargetComponentName ??
        node.component.figmaComponentName;
    }

    const children = node.children;
    for (let index = children.length - 1; index >= 0; index -= 1) {
      stack.push(children[index]);
    }
  }

  return {
    componentMap: componentMapSignatures,
    layouts,
    tokens
  };
};

const compareRecord = (
  groupName: "componentMap" | "tokens",
  before: Readonly<Record<string, string>>,
  after: Readonly<Record<string, string>>
): readonly HandoffBaselineChange[] =>
  Array.from(new Set([...Object.keys(before), ...Object.keys(after)]))
    .sort()
    .flatMap((path) =>
      before[path] === after[path]
        ? []
        : [
            {
              path: pathForGroup(groupName, path),
              before: before[path],
              after: after[path]
            }
          ]
    );

const compareLayoutRecords = (
  before: Readonly<Record<string, HandoffLayoutSignature>>,
  after: Readonly<Record<string, HandoffLayoutSignature>>
): readonly HandoffBaselineChange[] =>
  Array.from(new Set([...Object.keys(before), ...Object.keys(after)]))
    .sort()
    .flatMap((name) => [
      ...layoutFieldChange(name, "direction", before[name]?.direction, after[name]?.direction),
      ...layoutFieldChange(name, "gap", before[name]?.gap, after[name]?.gap)
    ]);

const layoutFieldChange = (
  name: string,
  field: keyof HandoffLayoutSignature,
  before: string | number | undefined,
  after: string | number | undefined
): readonly HandoffBaselineChange[] =>
  before === after
    ? []
    : [
        {
          path: `${name}.layout.${field}`,
          before,
          after
        }
      ];

const changeGroup = (
  kind: HandoffBaselineChangeGroup["kind"],
  changes: readonly HandoffBaselineChange[]
): HandoffBaselineChangeGroup => ({
  kind,
  changes
});

const pathForGroup = (groupName: "componentMap" | "tokens", path: string): string =>
  groupName === "componentMap" ? path : path;

const latestByTimestamp = <T>(
  values: readonly T[],
  timestamp: (value: T) => string
): T | undefined =>
  values.reduce<T | undefined>(
    (latest, value) =>
      !latest || timestamp(latest).localeCompare(timestamp(value)) < 0 ? value : latest,
    undefined
  );
