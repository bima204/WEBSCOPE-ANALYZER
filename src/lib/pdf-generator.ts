import { launchBrowser } from "@/lib/browser";
import type {
  LeaderboardDirection,
  LeaderboardEntry,
  LeaderboardPlatformFilter,
  LeaderboardSortKey,
  LeaderboardSummary,
} from "@/lib/leaderboard";
import { buildLeaderboardPdfHtml } from "@/lib/leaderboard-pdf-template";
import {
  buildReportPdfHtml,
  escapeHtml,
  type PdfScreenshotItem,
} from "@/lib/pdf-template";
import { readScreenshot } from "@/lib/storage";
import type { ScanReport } from "@/types/scan";

async function renderHtmlToPdfBuffer(html: string, footerTitle: string): Promise<Buffer> {
  const browser = await launchBrowser();

  try {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: { width: 1240, height: 1754 },
    });
    const page = await context.newPage();
    await page.setContent(html, { waitUntil: "load" });

    const pdfBuffer = await page.pdf({
      format: "A4",
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: `<div></div>`,
      footerTemplate: `
        <div style="width:100%;font-family:Arial,sans-serif;font-size:8.5px;color:#64748b;padding:0 14mm;display:flex;justify-content:space-between;align-items:center;">
          <span>${escapeHtml(footerTitle)}</span>
          <span>Halaman <span class="pageNumber"></span> / <span class="totalPages"></span></span>
        </div>
      `,
      margin: {
        top: "14mm",
        right: "12mm",
        bottom: "16mm",
        left: "12mm",
      },
    });

    return Buffer.from(pdfBuffer);
  } finally {
    await browser.close().catch(() => undefined);
  }
}

export async function generateReportPdf(report: ScanReport): Promise<Buffer> {
  const screenshots: PdfScreenshotItem[] = [];

  if (report.screenshots && report.screenshots.length > 0) {
    for (const shot of report.screenshots) {
      const buf = await readScreenshot(report.id, shot.id);
      if (buf) {
        screenshots.push({
          label: shot.label,
          description: shot.description,
          dataUri: `data:image/png;base64,${buf.toString("base64")}`,
          isFullPage: shot.id === "buttons-full" || shot.id === "fullpage",
        });
      }
    }
  }

  if (screenshots.length === 0) {
    const fallbackBuf = await readScreenshot(report.id);
    if (fallbackBuf) {
      screenshots.push({
        label: "Preview Halaman (1280×800)",
        description: "Tangkapan layar utama halaman saat audit.",
        dataUri: `data:image/png;base64,${fallbackBuf.toString("base64")}`,
      });
    }
  }

  const html = buildReportPdfHtml(report, screenshots);
  return renderHtmlToPdfBuffer(html, `WebScope Analyzer • ${report.hostname}`);
}

export async function generateLeaderboardPdf(params: {
  entries: LeaderboardEntry[];
  summary: LeaderboardSummary;
  sortBy: LeaderboardSortKey;
  direction: LeaderboardDirection;
  platform: LeaderboardPlatformFilter;
  query?: string;
}): Promise<Buffer> {
  const html = buildLeaderboardPdfHtml(params);
  return renderHtmlToPdfBuffer(html, "WebScope Analyzer • Laporan Peringkat Website");
}
