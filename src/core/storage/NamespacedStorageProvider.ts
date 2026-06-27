import type { IStorageProvider } from "./IStorageProvider";

export class NamespacedStorageProvider implements IStorageProvider {
  constructor(
    private readonly storage: IStorageProvider,
    private readonly namespace: string
  ) {}

  async get<TValue>(key: string): Promise<TValue | null> {
    return this.storage.get<TValue>(this.key(key));
  }

  async set<TValue>(key: string, value: TValue): Promise<void> {
    await this.storage.set(this.key(key), value);
  }

  async delete(key: string): Promise<void> {
    await this.storage.delete(this.key(key));
  }

  private key(key: string): string {
    return `${this.namespace}.${key}`;
  }
}
