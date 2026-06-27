import { describe, expect, it } from "vitest";
import { StorageBackedCacheProvider } from "@core/cache/StorageBackedCacheProvider";
import { InMemoryStorageProvider } from "@core/storage/InMemoryStorageProvider";

describe("cache", () => {
  it("persists cached values through storage and invalidates expired entries", async () => {
    let now = 1_000;
    const storage = new InMemoryStorageProvider();
    const cache = new StorageBackedCacheProvider(storage, () => now);

    await cache.set("task:42", { title: "Checkout" }, 60);
    await expect(cache.get("task:42")).resolves.toEqual({ title: "Checkout" });

    const reloadedCache = new StorageBackedCacheProvider(storage, () => now);
    await expect(reloadedCache.get("task:42")).resolves.toEqual({ title: "Checkout" });

    now = 62_000;
    await expect(reloadedCache.get("task:42")).resolves.toBeNull();
    await expect(storage.get("task:42")).resolves.toBeNull();
  });
});
