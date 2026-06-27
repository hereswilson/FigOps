import type { TrackerProviderKind } from "@core/platform/TrackerProviderKind";
import type { TrackerConnection } from "./TrackerConnection";

export type NativeFieldPurpose =
  | "acceptanceCriteria"
  | "designSpec"
  | "handoffStatus"
  | "sprint"
  | "stagingUrl";

export interface NativeFieldDescriptor {
  readonly allowedValues?: readonly string[];
  readonly custom: boolean;
  readonly id: string;
  readonly name: string;
  readonly readOnly?: boolean;
  readonly required?: boolean;
  readonly type: string;
}

export interface NativeWorkflowState {
  readonly category?: string;
  readonly color?: string;
  readonly id?: string;
  readonly name: string;
}

export interface NativeFieldDiscovery {
  readonly fields: readonly NativeFieldDescriptor[];
  readonly provider: TrackerProviderKind;
  readonly suggestedMappings: Partial<Record<NativeFieldPurpose, string>>;
  readonly workflowStates: readonly NativeWorkflowState[];
}

export interface DiscoverNativeFieldsRequest {
  readonly connection: TrackerConnection;
  readonly issueTypeId?: string;
  readonly projectKey?: string;
  readonly sampleItemId?: string;
  readonly workItemType?: string;
}

export interface INativeFieldDiscovery {
  discoverNativeFields(request: DiscoverNativeFieldsRequest): Promise<NativeFieldDiscovery>;
}

export const suggestNativeFieldMappings = (
  fields: readonly NativeFieldDescriptor[]
): Partial<Record<NativeFieldPurpose, string>> => ({
  ...suggestField(fields, "acceptanceCriteria", [
    "acceptance criteria",
    "acceptance",
    "criteria"
  ]),
  ...suggestField(fields, "designSpec", ["design spec", "design specification", "spec"]),
  ...suggestField(fields, "handoffStatus", ["handoff status", "handoff", "figops status"]),
  ...suggestField(fields, "sprint", ["sprint", "iteration path", "iteration"]),
  ...suggestField(fields, "stagingUrl", ["staging url", "staging", "preview url"])
});

export const suggestNativeFieldMappingsWithFallbacks = (
  fields: readonly NativeFieldDescriptor[],
  fallbacks: Partial<Record<NativeFieldPurpose, readonly string[]>>
): Partial<Record<NativeFieldPurpose, string>> => ({
  ...Object.fromEntries(
    Object.entries(fallbacks).flatMap(([purpose, candidates]) => {
      const field = findFieldByCandidates(fields, candidates);
      return field ? [[purpose, field.id]] : [];
    })
  ),
  ...suggestNativeFieldMappings(fields)
});

const suggestField = (
  fields: readonly NativeFieldDescriptor[],
  purpose: NativeFieldPurpose,
  candidates: readonly string[]
): Partial<Record<NativeFieldPurpose, string>> => {
  const match = findFieldByCandidates(fields, candidates);

  return match ? { [purpose]: match.id } : {};
};

const findFieldByCandidates = (
  fields: readonly NativeFieldDescriptor[],
  candidates: readonly string[]
): NativeFieldDescriptor | undefined =>
  fields.find((field) => {
    const haystack = `${field.id} ${field.name}`.toLowerCase();
    return candidates.some((candidate) => haystack.includes(candidate));
  });
