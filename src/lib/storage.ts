import fs from "node:fs/promises";
import path from "node:path";
import { createJsonArrayStore } from "@/lib/json-store";
import type { ScanReport } from "@/types/scan";

const DATA_DIR = path.join(process.cwd(), "data");
const SCANS_FILE = path.join(DATA_DIR, "scans.json");
const SCREENSHOTS_DIR = path.join(DATA_DIR, "screenshots");

const scanStore = createJsonArrayStore<ScanReport>(SCANS_FILE, 100);

export const listScans = () => scanStore.list();
export const getScanById = (id: string) => scanStore.getById(id);
export const upsertScan = (report: ScanReport) => scanStore.upsert(report);
export const updateScanFields = (id: string, patch: Partial<ScanReport>) =>
  scanStore.updateFields(id, patch);

export async function deleteScanById(id: string): Promise<boolean> {
  const deleted = await scanStore.deleteById(id);
  if (!deleted) return false;

  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, "");
  const screenshotPath = path.join(SCREENSHOTS_DIR, `${safeId}.png`);
  const screenshotFolder = path.join(SCREENSHOTS_DIR, safeId);
  await fs.unlink(screenshotPath).catch(() => undefined);
  await fs.rm(screenshotFolder, { recursive: true, force: true }).catch(() => undefined);
  return true;
}

export async function saveScreenshot(id: string, buffer: Buffer): Promise<string> {
  await fs.mkdir(SCREENSHOTS_DIR, { recursive: true });
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, "");
  const filePath = path.join(SCREENSHOTS_DIR, `${safeId}.png`);
  await fs.writeFile(filePath, buffer);
  return `/api/screenshots/${safeId}`;
}

export async function saveNamedScreenshot(
  id: string,
  shotId: string,
  buffer: Buffer
): Promise<string> {
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, "");
  const safeShot = shotId.replace(/[^a-zA-Z0-9_-]/g, "");
  const folder = path.join(SCREENSHOTS_DIR, safeId);
  await fs.mkdir(folder, { recursive: true });
  const filePath = path.join(folder, `${safeShot}.png`);
  await fs.writeFile(filePath, buffer);
  return `/api/screenshots/${safeId}?shot=${safeShot}`;
}

export async function readScreenshot(id: string, shotId?: string | null): Promise<Buffer | null> {
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, "");
  if (shotId) {
    const safeShot = shotId.replace(/[^a-zA-Z0-9_-]/g, "");
    const namedPath = path.join(SCREENSHOTS_DIR, safeId, `${safeShot}.png`);
    try {
      return await fs.readFile(namedPath);
    } catch {
      return null;
    }
  }
  const filePath = path.join(SCREENSHOTS_DIR, `${safeId}.png`);
  try {
    return await fs.readFile(filePath);
  } catch {
    return null;
  }
}
