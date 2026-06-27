import type { ImplementationDifference } from "../PublicAPI/contracts";

export interface DifferenceGroup {
  readonly id: string;
  readonly componentName: string;
  readonly severity: ImplementationDifference["severity"];
  readonly differences: readonly ImplementationDifference[];
}

export const groupImplementationDifferences = (
  differences: readonly ImplementationDifference[]
): readonly DifferenceGroup[] => {
  const groups = new Map<string, ImplementationDifference[]>();

  for (const difference of differences) {
    const componentName = componentNameForDifference(difference);
    const key = `${componentName}:${difference.severity}`;
    groups.set(key, [...(groups.get(key) ?? []), difference]);
  }

  return Array.from(groups.entries()).map(([id, groupDifferences]) => ({
    id,
    componentName: componentNameForDifference(groupDifferences[0]),
    severity: groupDifferences[0].severity,
    differences: groupDifferences
  }));
};

export const componentNameForDifference = (difference: ImplementationDifference): string =>
  difference.path.split(".")[0] || difference.path;

export const severityLabel = (severity: ImplementationDifference["severity"]): string =>
  `${severity[0].toUpperCase()}${severity.slice(1)}`;
