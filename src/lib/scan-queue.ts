import crypto from "node:crypto";
import { runWebsiteScan } from "@/lib/scanner";
import { upsertScan } from "@/lib/storage";
import { normalizeInputUrl } from "@/lib/url-validator";
import type { ScanReport } from "@/types/scan";

const MAX_CONCURRENT_SCANS = 2;
let activeCount = 0;
const pendingQueue: Array<{ id: string; url: string }> = [];

function pumpQueue(): void {
  while (activeCount < MAX_CONCURRENT_SCANS && pendingQueue.length > 0) {
    const next = pendingQueue.shift();
    if (!next) break;

    activeCount += 1;
    void runWebsiteScan(next.id, next.url).finally(() => {
      activeCount = Math.max(0, activeCount - 1);
      pumpQueue();
    });
  }
}

export async function enqueueScan(rawUrl: string): Promise<ScanReport> {
  const normalized = normalizeInputUrl(rawUrl);
  const id = crypto.randomUUID();
  const initialReport: ScanReport = {
    id,
    url: normalized.href,
    finalUrl: normalized.href,
    hostname: normalized.hostname,
    status: "queued",
    stage: "queued",
    stageMessage: "Menunggu giliran worker...",
    createdAt: new Date().toISOString(),
    consoleErrors: [],
    pageErrors: [],
    technologies: [],
    wordPress: {
      isWordPress: false,
      confidence: "none",
      plugins: [],
      restApiExposed: false,
      signals: [],
    },
    insights: [],
  };

  await upsertScan(initialReport);
  pendingQueue.push({ id, url: normalized.href });
  pumpQueue();

  return initialReport;
}
