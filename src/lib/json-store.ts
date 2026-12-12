import fs from "node:fs/promises";
import path from "node:path";

export interface JsonArrayStore<T extends { id: string; createdAt: string }> {
  list: () => Promise<T[]>;
  getById: (id: string) => Promise<T | null>;
  upsert: (item: T) => Promise<void>;
  updateFields: (id: string, patch: Partial<T>) => Promise<T | null>;
  deleteById: (id: string) => Promise<boolean>;
}

/**
 * Creates a concurrency-safe, atomic JSON array file store.
 */
export function createJsonArrayStore<T extends { id: string; createdAt: string }>(
  filePath: string,
  maxItems = 100
): JsonArrayStore<T> {
  let writeQueue: Promise<void> = Promise.resolve();

  const ensureParentDir = async () => {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
  };

  const readAllRaw = async (): Promise<T[]> => {
    await ensureParentDir();
    try {
      const content = await fs.readFile(filePath, "utf8");
      const parsed = JSON.parse(content);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  };

  const writeAllAtomic = async (items: T[]): Promise<void> => {
    await ensureParentDir();
    const tempPath = `${filePath}.tmp`;
    await fs.writeFile(tempPath, JSON.stringify(items, null, 2), "utf8");
    await fs.rename(tempPath, filePath);
  };

  const enqueueWrite = <R>(task: () => Promise<R>): Promise<R> => {
    const next = writeQueue.then(task, task);
    writeQueue = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  };

  return {
    async list(): Promise<T[]> {
      const items = await readAllRaw();
      return items.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    },

    async getById(id: string): Promise<T | null> {
      const items = await readAllRaw();
      return items.find((item) => item.id === id) ?? null;
    },

    async upsert(item: T): Promise<void> {
      await enqueueWrite(async () => {
        const items = await readAllRaw();
        const idx = items.findIndex((existing) => existing.id === item.id);
        if (idx >= 0) {
          items[idx] = item;
        } else {
          items.unshift(item);
        }
        await writeAllAtomic(items.slice(0, maxItems));
      });
    },

    async updateFields(id: string, patch: Partial<T>): Promise<T | null> {
      return enqueueWrite(async () => {
        const items = await readAllRaw();
        const idx = items.findIndex((existing) => existing.id === id);
        if (idx < 0) return null;
        const updated: T = { ...items[idx], ...patch };
        items[idx] = updated;
        await writeAllAtomic(items);
        return updated;
      });
    },

    async deleteById(id: string): Promise<boolean> {
      return enqueueWrite(async () => {
        const items = await readAllRaw();
        const filtered = items.filter((existing) => existing.id !== id);
        if (filtered.length === items.length) return false;
        await writeAllAtomic(filtered);
        return true;
      });
    },
  };
}
