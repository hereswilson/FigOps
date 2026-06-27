import type { IStorageProvider } from "./IStorageProvider";

export class InMemoryStorageProvider implements IStorageProvider {
  private readonly values = new Map<string, unknown>();

  async get<TValue>(key: string): Promise<TValue | null> {
    return (this.values.get(key) as TValue | undefined) ?? null;
  }

  async set<TValue>(key: string, value: TValue): Promise<void> {
    this.values.set(key, value);
  }

  async delete(key: string): Promise<void> {
    this.values.delete(key);
  }
}
