import type { SprintCoverage, TrackedItem } from "../Domain/TrackedItem";

interface CoverageOptions {
  readonly deduplicateItemIds?: boolean;
}

export const calculateSprintCoverage = (
  provider: TrackedItem["provider"],
  sprintName: string,
  ids: readonly string[],
  linkedItemIds: readonly string[],
  options: CoverageOptions = {}
): SprintCoverage => {
  const linkedItemIdSet = nonEmptyStringSet(linkedItemIds);
  const seenItemIds = options.deduplicateItemIds ? new Set<string>() : undefined;
  let totalItems = 0;
  let linkedItems = 0;

  for (const id of ids) {
    if (id.length === 0 || seenItemIds?.has(id)) {
      continue;
    }

    seenItemIds?.add(id);
    totalItems += 1;

    if (linkedItemIdSet.has(id)) {
      linkedItems += 1;
    }
  }

  return sprintCoverage(provider, sprintName, totalItems, linkedItems);
};

export const calculateIdentifierGroupSprintCoverage = (
  provider: TrackedItem["provider"],
  sprintName: string,
  itemIdentifiers: readonly (readonly string[])[],
  linkedItemIds: readonly string[]
): SprintCoverage => {
  const linkedItemIdSet = nonEmptyStringSet(linkedItemIds);
  let totalItems = 0;
  let linkedItems = 0;

  for (const identifiers of itemIdentifiers) {
    let hasIdentifier = false;
    let isLinked = false;

    for (const identifier of identifiers) {
      if (identifier.length === 0) {
        continue;
      }

      hasIdentifier = true;
      if (linkedItemIdSet.has(identifier)) {
        isLinked = true;
      }
    }

    if (!hasIdentifier) {
      continue;
    }

    totalItems += 1;
    if (isLinked) {
      linkedItems += 1;
    }
  }

  return sprintCoverage(provider, sprintName, totalItems, linkedItems);
};

const nonEmptyStringSet = (values: readonly string[]): ReadonlySet<string> => {
  const set = new Set<string>();

  for (const value of values) {
    if (value.length > 0) {
      set.add(value);
    }
  }

  return set;
};

const sprintCoverage = (
  provider: TrackedItem["provider"],
  sprintName: string,
  totalItems: number,
  linkedItems: number
): SprintCoverage => ({
  provider,
  sprintName,
  totalItems,
  linkedItems,
  unlinkedItems: totalItems - linkedItems,
  coveragePercent: totalItems === 0 ? 0 : Math.round((linkedItems / totalItems) * 100)
});
