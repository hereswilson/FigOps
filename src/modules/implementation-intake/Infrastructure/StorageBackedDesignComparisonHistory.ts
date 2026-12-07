import type { IStorageProvider } from "@core/storage/IStorageProvider";
import { redactSensitiveText } from "@core/errors/AppError";
import { isRecord, isStringArray } from "@core/validation/guards";
import type { DesignBaselineCompiler, DesignComparisonBaseline, DesignComparisonHistory } from "../Domain/DesignComparisonHistory";
import { buildDesignChangeComparisonPreview } from "../Domain/ComponentMapWorkbench";

const key = "figops.designComparisonBaseline.v1";
const maxBytes = 60_000;
export interface PluginDataDocument {
  getPluginData(key: string): string;
  setPluginData(key: string, value: string): void;
}

export const createStorageBackedDesignComparisonHistory = ({ storage, document, compiler }: {
  readonly storage: IStorageProvider;
  readonly document?: PluginDataDocument;
  readonly compiler: DesignBaselineCompiler;
}): DesignComparisonHistory => ({
  async compare(ast) {
    const raw: unknown = document ? document.getPluginData(key) : await storage.get(key);
    const saved = parseBaseline(raw);
    if (!saved || selectionKey(saved.sourceNodeIds) !== selectionKey(ast.sourceNodeIds)) {
      return buildDesignChangeComparisonPreview(ast);
    }
    const comparison = compiler.compare(ast, saved.baseline);
    const changes = comparison.groups.reduce((total, group) => total + group.changes.length, 0);
    return {
      ...comparison,
      summary: `${changes} changes since the saved comparison baseline.`,
      groups: comparison.groups.map((group) => ({ ...group, changes: group.changes.map((change) => ({
        ...change,
        path: redactSensitiveText(change.path),
        ...(typeof change.before === "string" ? { before: redactSensitiveText(change.before) } : {}),
        ...(typeof change.after === "string" ? { after: redactSensitiveText(change.after) } : {})
      })) }))
    };
  },
  async save(ast) {
    if (ast.sourceNodeIds.length === 0) throw new Error("Select a frame or component before saving a comparison baseline.");
    if (ast.sourceNodeIds.length > 500) throw new Error("The comparison baseline exceeds the 500 selected node limit.");
    const baseline = compiler.build(ast, new Date().toISOString());
    const raw = redactSensitiveText(JSON.stringify({ sourceNodeIds: ast.sourceNodeIds, baseline }));
    if (new TextEncoder().encode(raw).byteLength > maxBytes) throw new Error("The comparison baseline exceeds the document storage limit.");
    if (document) document.setPluginData(key, raw);
    else await storage.set(key, raw);
  }
});

const selectionKey = (ids: readonly string[]): string => JSON.stringify([...ids].sort());

const parseBaseline = (raw: unknown): { readonly sourceNodeIds: readonly string[]; readonly baseline: DesignComparisonBaseline } | null => {
  if (typeof raw !== "string" || raw.length > maxBytes || new TextEncoder().encode(raw).byteLength > maxBytes) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value) || !isStringArray(value.sourceNodeIds) || value.sourceNodeIds.length > 500 || !isRecord(value.baseline)) return null;
    const baseline = value.baseline;
    if (typeof baseline.handoffId !== "string" || typeof baseline.createdAt !== "string" ||
      !isStringRecord(baseline.tokens) || !isStringRecord(baseline.componentMap) || !isRecord(baseline.layouts) ||
      !Object.values(baseline.layouts).every((layout) => isRecord(layout) &&
        (layout.direction === undefined || typeof layout.direction === "string") &&
        (layout.gap === undefined || typeof layout.gap === "number" && Number.isFinite(layout.gap)))) return null;
    return { sourceNodeIds: value.sourceNodeIds, baseline: baseline as unknown as DesignComparisonBaseline };
  } catch { return null; }
};

const isStringRecord = (value: unknown): value is Record<string, string> =>
  isRecord(value) && Object.values(value).every((entry) => typeof entry === "string");
