import * as v from "valibot";
import { redactSensitiveText } from "@core/errors/AppError";
import type { IStorageProvider } from "@core/storage/IStorageProvider";
import type { VisualBaselineApprovalRepository } from "../Application/VisualBaselineHandlers";
import type { VisualBaselineApprovalRecord } from "../Domain/VisualBaselineApproval";
import { StagingUrl } from "../Domain/StagingUrl";

export const VISUAL_BASELINE_STORAGE_KEY = "figops.visual-qa.baselines.v1";
const maxRecords = 100;
// shortcut: only callers sharing this storage object are serialized, use transactional storage for multi-runtime writers.
const writes = new WeakMap<IStorageProvider, Promise<void>>();
const safeText = (limit: number) => v.pipe(v.string(), v.transform(redactSensitiveText), v.maxLength(limit));
const identifier = v.pipe(safeText(256), v.trim(), v.minLength(1));
const positiveInteger = v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(10_000));
const recordSchema = v.object({
  id: identifier,
  nodeId: identifier,
  targetUrl: v.pipe(safeText(2_048), v.check((value) => StagingUrl.create(value).ok)),
  status: v.picklist(["accepted", "rejected"]),
  viewport: v.object({ width: positiveInteger, height: positiveInteger, name: identifier }),
  theme: identifier,
  ignoredRegions: v.pipe(v.array(v.object({
    x: v.pipe(v.number(), v.finite()), y: v.pipe(v.number(), v.finite()),
    width: positiveInteger, height: positiveInteger, reason: v.optional(safeText(160))
  })), v.maxLength(20)),
  handoffHistoryCorrelationId: identifier,
  diffSummary: v.object({
    differentPixels: v.pipe(v.number(), v.integer(), v.minValue(0)),
    differencePercent: v.pipe(v.number(), v.minValue(0), v.maxValue(100)),
    passes: v.boolean()
  }),
  comment: v.optional(v.pipe(v.string(), v.transform((value) => redactSensitiveText(value).slice(0, 500)))),
  approvedAt: v.pipe(v.string(), v.isoTimestamp())
});
const collectionSchema = v.object({ version: v.literal(1), records: v.array(v.unknown()) });

export class StorageBackedVisualBaselineApprovalRepository implements VisualBaselineApprovalRepository {
  constructor(private readonly storage: IStorageProvider) {}

  async save(record: VisualBaselineApprovalRecord): Promise<VisualBaselineApprovalRecord> {
    const parsed = v.safeParse(recordSchema, record);
    if (!parsed.success) throw new Error("Visual baseline approval is invalid.");
    const saved = parsed.output;
    const run = (writes.get(this.storage) ?? Promise.resolve()).then(async () => {
      const records = [...await this.readRecords(true), saved].slice(-maxRecords);
      await this.storage.set(VISUAL_BASELINE_STORAGE_KEY, { version: 1, records });
    });
    const queued = run.then(() => undefined, () => undefined);
    writes.set(this.storage, queued);
    try {
      await run;
      return saved;
    } finally {
      if (writes.get(this.storage) === queued) writes.delete(this.storage);
    }
  }

  async list(): Promise<readonly VisualBaselineApprovalRecord[]> {
    return this.readRecords(false);
  }

  private async readRecords(forWrite: boolean): Promise<readonly VisualBaselineApprovalRecord[]> {
    const value = await this.storage.get(VISUAL_BASELINE_STORAGE_KEY);
    const stored = v.safeParse(collectionSchema, value);
    if (forWrite && value !== null && !stored.success) {
      throw new Error("Stored visual baseline approvals are unreadable. Existing data was not changed.");
    }
    if (!stored.success) return [];
    return stored.output.records.slice(-maxRecords).flatMap((record) => {
      const parsed = v.safeParse(recordSchema, record);
      return parsed.success ? [parsed.output] : [];
    });
  }
}
