import * as v from "valibot";
import { redactSensitiveText } from "@core/errors/AppError";
import type { IStorageProvider } from "@core/storage/IStorageProvider";
import type { ImplementationApprovalIntent, ImplementationApprovalIntentRepository } from "../Domain/ImplementationAst";

export const IMPLEMENTATION_APPROVAL_STORAGE_KEY = "figops.implementation-intake.approvals.v1";
const maxIntents = 100;
// shortcut: only callers sharing this storage object are serialized, use transactional storage for multi-runtime writers.
const writes = new WeakMap<IStorageProvider, Promise<void>>();
const intentSchema = v.object({
  differenceId: v.pipe(v.string(), v.transform(redactSensitiveText), v.trim(), v.minLength(1), v.maxLength(256)),
  action: v.picklist(["accept-implementation", "keep-design"]),
  note: v.optional(v.pipe(v.string(), v.transform((value) => redactSensitiveText(value).slice(0, 2_000))))
});
const collectionSchema = v.object({ version: v.literal(1), intents: v.array(v.unknown()) });

export class StorageBackedImplementationApprovalIntentRepository implements ImplementationApprovalIntentRepository {
  constructor(private readonly storage: IStorageProvider) {}

  async save(intent: ImplementationApprovalIntent): Promise<ImplementationApprovalIntent> {
    const parsed = v.safeParse(intentSchema, intent);
    if (!parsed.success) throw new Error("Implementation approval intent is invalid.");
    const saved = parsed.output;
    const run = (writes.get(this.storage) ?? Promise.resolve()).then(async () => {
      const intents = [...await this.readIntents(true), saved].slice(-maxIntents);
      await this.storage.set(IMPLEMENTATION_APPROVAL_STORAGE_KEY, { version: 1, intents });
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

  async list(): Promise<readonly ImplementationApprovalIntent[]> {
    return this.readIntents(false);
  }

  private async readIntents(forWrite: boolean): Promise<readonly ImplementationApprovalIntent[]> {
    const value = await this.storage.get(IMPLEMENTATION_APPROVAL_STORAGE_KEY);
    const stored = v.safeParse(collectionSchema, value);
    if (forWrite && value !== null && !stored.success) {
      throw new Error("Stored implementation approvals are unreadable. Existing data was not changed.");
    }
    if (!stored.success) return [];
    return stored.output.intents.slice(-maxIntents).flatMap((intent) => {
      const parsed = v.safeParse(intentSchema, intent);
      return parsed.success ? [parsed.output] : [];
    });
  }
}
