import assert from "node:assert/strict";
import test from "node:test";
import type { ScanReport } from "@/types/scan";
import { buildPdfFilename, buildReportPdfHtml, escapeHtml } from "../pdf-template";

const sampleReport: ScanReport = {
  id: "scan-123",
  url: "https://example.com",
  finalUrl: "https://example.com/",
  hostname: "Example.COM",
  status: "completed",
  stage: "completed",
  stageMessage: "Analisis selesai.",
  createdAt: "2026-12-12T10:00:00.000Z",
  completedAt: "2026-12-12T10:00:12.000Z",
  durationMs: 4200,
  httpStatus: 200,
  healthScore: 84,
  consoleErrors: [],
  pageErrors: [],
  technologies: [
    {
      name: "WordPress",
      category: "CMS",
      confidence: "high",
      evidence: "Path /wp-content/ ditemukan",
      version: "6.7",
    },
  ],
  wordPress: {
    isWordPress: true,
    confidence: "high",
    version: "6.7",
    theme: "astra",
    plugins: ["elementor"],
    restApiExposed: true,
    signals: ["Meta generator WordPress 6.7"],
  },
  performance: {
    ttfbMs: 210,
    domContentLoadedMs: 650,
    loadTimeMs: 1450,
    fcpMs: 520,
    lcpMs: 1100,
    cls: 0.02,
    totalRequests: 24,
    totalTransferKb: 640,
    failedRequestsCount: 0,
    failedRequests: [],
    performanceScore: 91,
  },
  buttonAudit: {
    totalScanned: 10,
    clickableCount: 9,
    unclickableCount: 1,
    issues: [
      {
        id: "btn-1",
        tag: "button",
        text: "Beli <script>alert(1)</script>",
        selector: "#checkout-btn",
        clickable: false,
        issueType: "obstructed_by_overlay",
        issueReason: "Tertutup modal banner.",
      },
    ],
    healthySample: [],
  },
  linkAudit: {
    totalChecked: 5,
    healthyCount: 5,
    brokenCount: 0,
    brokenLinks: [],
  },
  seo: {
    title: "Toko Contoh",
    metaDescription: "Deskripsi toko",
    h1Count: 1,
    h1Text: ["Selamat Datang"],
    hasViewportMeta: true,
    hasCanonical: true,
    lang: "id",
    imagesTotal: 3,
    imagesWithoutAlt: 0,
  },
  insights: [
    {
      severity: "critical",
      category: "buttons",
      title: "1 tombol tidak bisa diklik",
      description: "Tertutup overlay.",
      recommendation: "Perbaiki z-index.",
    },
  ],
  classification: {
    siteType: "E-Commerce / Toko Online",
    confidence: "high",
    summary: "example.com adalah toko online berbasis WordPress + WooCommerce.",
    architectureSummary: "Berjalan di WordPress.",
    signals: ["Terdeteksi WooCommerce"],
  },
  remediations: [
    {
      priority: "high",
      area: "Interaktivitas & Tombol",
      issue: "1 tombol tertutup banner.",
      action: "Naikkan z-index tombol checkout.",
      impact: "User bisa menyelesaikan pembelian.",
    },
  ],
};

test("buildPdfFilename creates sanitized filename with date", () => {
  const filename = buildPdfFilename(sampleReport);
  assert.equal(filename, "webscope-report-example.com-2026-12-12.pdf");
});

test("escapeHtml escapes dangerous HTML characters", () => {
  assert.equal(
    escapeHtml('<script>alert("xss")</script>'),
    "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;"
  );
});

test("buildReportPdfHtml renders report data, multiple screenshots, and escapes XSS content", () => {
  const html = buildReportPdfHtml(sampleReport, [
    { label: "Tampilan Atas", dataUri: "data:image/png;base64,AAA" },
    { label: "Highlight Audit Tombol", dataUri: "data:image/png;base64,BBB", isFullPage: true },
  ]);
  assert.ok(html.includes("https://example.com/"));
  assert.ok(html.includes("WORDPRESS TERDETEKSI"));
  assert.ok(html.includes("elementor"));
  assert.ok(html.includes("#checkout-btn"));
  assert.ok(html.includes("Profil &amp; Kategori Website"));
  assert.ok(html.includes("E-Commerce / Toko Online"));
  assert.ok(html.includes("Rekomendasi Perbaikan Prioritas"));
  assert.ok(html.includes("Naikkan z-index tombol checkout."));
  assert.ok(html.includes("Galeri Tangkapan Layar Audit (2 Gambar)"));
  assert.ok(html.includes("Highlight Audit Tombol"));
  assert.ok(html.includes("Ringkasan Eksekutif Untuk Klien"));
  assert.ok(html.includes("Ringkasan Temuan Utama, Risiko Kesehatan Sistem"));
  assert.ok(html.includes("Lampiran Teknis (Untuk Tim IT / Developer)"));
  assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
  assert.equal(html.includes("<script>alert(1)</script>"), false);
});

test("buildReportPdfHtml renders clean failed-domain diagnosis and strips ANSI codes", () => {
  const failedReport: ScanReport = {
    ...sampleReport,
    id: "failed-1",
    url: "https://lazismuklaten.com/",
    finalUrl: "https://lazismuklaten.com/",
    hostname: "lazismuklaten.com",
    status: "failed",
    stage: "failed",
    stageMessage: "Analisis gagal.",
    httpStatus: undefined,
    healthScore: undefined,
    error: `page.goto: net::ERR_CONNECTION_TIMED_OUT at https://lazismuklaten.com/ Call log: ${String.fromCharCode(27)}[2m - navigating${String.fromCharCode(27)}[22m`,
  };

  const html = buildReportPdfHtml(failedReport);
  assert.ok(html.includes("CONNECTION TIMED OUT"));
  assert.ok(html.includes("Server Website Tidak Merespons"));
  assert.ok(html.includes("Langkah Penanganan yang Disarankan"));
  assert.equal(html.includes("[2m"), false);
});
