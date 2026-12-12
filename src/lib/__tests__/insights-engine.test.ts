import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateOverallHealthScore,
  calculatePerformanceScore,
} from "../insights-engine";
import type {
  ButtonAuditSummary,
  LinkAuditSummary,
  SeoAndMetaSummary,
} from "@/types/scan";

const baseButtons: ButtonAuditSummary = {
  totalScanned: 55,
  clickableCount: 52,
  unclickableCount: 3,
  issues: [],
  healthySample: [],
};

const baseLinks: LinkAuditSummary = {
  totalChecked: 20,
  healthyCount: 20,
  brokenCount: 0,
  brokenLinks: [],
};

const baseSeo: SeoAndMetaSummary = {
  title: "Contoh Website",
  metaDescription: "Deskripsi lengkap contoh website resmi.",
  h1Count: 1,
  h1Text: ["Selamat Datang"],
  hasViewportMeta: true,
  hasCanonical: true,
  imagesTotal: 6,
  imagesWithoutAlt: 0,
  lang: "id",
};

test("calculatePerformanceScore softens LCP 1.5-2.5s and payload penalty for modern media-rich sites", () => {
  const banjarnegaraLike = calculatePerformanceScore({
    ttfbMs: 124,
    domContentLoadedMs: 873,
    loadTimeMs: 873,
    fcpMs: 1160,
    lcpMs: 2180,
    cls: 0.025,
    totalRequests: 57,
    totalTransferKb: 9103,
    failedRequestsCount: 0,
    failedRequests: [],
  });
  const tegalLike = calculatePerformanceScore({
    ttfbMs: 134,
    domContentLoadedMs: 581,
    loadTimeMs: 935,
    fcpMs: 892,
    lcpMs: 892,
    cls: 0.008,
    totalRequests: 22,
    totalTransferKb: 1573,
    failedRequestsCount: 0,
    failedRequests: [],
  });

  assert.equal(banjarnegaraLike, 94);
  assert.equal(tegalLike, 100);
});

test("calculateOverallHealthScore penalizes sparse/empty pages compared to full-featured sites", () => {
  const richScore = calculateOverallHealthScore({
    performanceScore: 94,
    buttonAudit: baseButtons,
    linkAudit: baseLinks,
    consoleErrorsCount: 1,
    seo: baseSeo,
    contentSignals: {
      hasCartOrCheckout: false,
      hasArticleOrBlog: true,
      hasLoginOrAuth: true,
      hasPricingOrPlans: false,
      hasDocsOrApi: false,
      hasContactOrServices: true,
      formCount: 1,
      bodyTextSnippet: "A".repeat(400),
    },
  });

  const sparseScore = calculateOverallHealthScore({
    performanceScore: 94,
    buttonAudit: baseButtons,
    linkAudit: baseLinks,
    consoleErrorsCount: 1,
    seo: {
      ...baseSeo,
      imagesTotal: 0,
      hasCanonical: false,
      h1Count: 0,
    },
    contentSignals: {
      hasCartOrCheckout: false,
      hasArticleOrBlog: false,
      hasLoginOrAuth: false,
      hasPricingOrPlans: false,
      hasDocsOrApi: false,
      hasContactOrServices: false,
      formCount: 0,
      bodyTextSnippet: "Halo",
    },
  });

  assert.ok(richScore > sparseScore);
  assert.equal(richScore - sparseScore, 12);
});
