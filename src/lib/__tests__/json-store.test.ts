import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createJsonArrayStore } from "../json-store";

interface SampleItem {
  id: string;
  createdAt: string;
  name: string;
}

test("createJsonArrayStore persists, sorts, updates, and deletes items", async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "webscope-store-"));
  const filePath = path.join(tempDir, "items.json");

  try {
    const store = createJsonArrayStore<SampleItem>(filePath, 10);

    await store.upsert({
      id: "1",
      createdAt: "2026-12-12T10:00:00.000Z",
      name: "First",
    });
    await store.upsert({
      id: "2",
      createdAt: "2026-12-12T11:00:00.000Z",
      name: "Second",
    });

    const list = await store.list();
    assert.equal(list.length, 2);
    assert.equal(list[0].id, "2");

    await store.updateFields("1", { name: "Updated First" });
    const updated = await store.getById("1");
    assert.equal(updated?.name, "Updated First");

    const deleted = await store.deleteById("2");
    assert.equal(deleted, true);
    assert.equal((await store.list()).length, 1);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});
