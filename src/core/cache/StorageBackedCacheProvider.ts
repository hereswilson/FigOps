import type { IStorageProvider } from "@core/storage/IStorageProvider";
import type { CacheProvider, StoredCacheEntry } from "./CacheProvider";

export class StorageBackedCacheProvider implements CacheProvider {
  constructor(
    private readonly storage: IStorageProvider,
    private readonly now: () => number = () => Date.now()
  ) {}

  async get<TValue>(key: string): Promise<TValue | null> {
    const entry = await this.storage.get<unknown>(key);
    if (!entry) {
      return null;
    }

    if (!isStoredCacheEntry<TValue>(entry)) {
      await this.discardUnreadableEntry(key);
      return null;
    }

    if (entry.expiresAt <= this.now()) {
      await this.discardUnreadableEntry(key);
      return null;
    }

    return entry.value;
  }

  async set<TValue>(key: string, value: TValue, ttlSeconds: number): Promise<void> {
    const writtenAt = this.now();
    await this.storage.set<StoredCacheEntry<TValue>>(key, {
      value,
      writtenAt,
      expiresAt: writtenAt + ttlSeconds * 1000
    });
  }

  async invalidate(key: string): Promise<void> {
    await this.storage.delete(key);
  }

  private async discardUnreadableEntry(key: string): Promise<void> {
    try {
      await this.storage.delete(key);
    } catch {
      // A broken clientStorage delete should not turn an already unusable cache entry into a read failure.
    }
  }
}

const isStoredCacheEntry = <TValue>(entry: unknown): entry is StoredCacheEntry<TValue> => {
  if (typeof entry !== "object" || entry === null) {
    return false;
  }

  const candidate = entry as Partial<StoredCacheEntry<TValue>>;
  return (
    "value" in candidate &&
    Number.isFinite(candidate.writtenAt) &&
    Number.isFinite(candidate.expiresAt)
  );
};
