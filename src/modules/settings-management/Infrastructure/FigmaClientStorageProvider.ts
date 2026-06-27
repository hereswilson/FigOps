import type { IStorageProvider } from "@core/storage/IStorageProvider";

export class FigmaClientStorageProvider implements IStorageProvider {
  async get<TValue>(key: string): Promise<TValue | null> {
    return ((await figma.clientStorage.getAsync(key)) as TValue | undefined) ?? null;
  }

  async set<TValue>(key: string, value: TValue): Promise<void> {
    await figma.clientStorage.setAsync(key, value);
  }

  async delete(key: string): Promise<void> {
    await figma.clientStorage.deleteAsync(key);
  }
}
