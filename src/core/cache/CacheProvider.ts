export interface CacheProvider {
  get<TValue>(key: string): Promise<TValue | null>;
  set<TValue>(key: string, value: TValue, ttlSeconds: number): Promise<void>;
  invalidate(key: string): Promise<void>;
}

export interface StoredCacheEntry<TValue> {
  readonly value: TValue;
  readonly writtenAt: number;
  readonly expiresAt: number;
}
