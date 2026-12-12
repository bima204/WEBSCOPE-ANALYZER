import assert from "node:assert/strict";
import test from "node:test";
import {
  buildClientFriendlySummary,
  buildRemediationPlan,
  classifyWebsite,
} from "../site-classifier";

test("classifyWebsite identifies E-Commerce / Toko Online from WooCommerce and cart signals", () => {
  const result = classifyWebsite({
    hostname: "tokoku.test",
    technologies: [
      {
        name: "WordPress",
        category: "CMS",
        confidence: "high",
        evidence: "wp-content",
      },
      {
        name: "WooCommerce",
        category: "Ecommerce",
        confidence: "high",
        evidence: "woocommerce.js",
      },
    ],
    wordPress: {
      isWordPress: true,
      confidence: "high",
      theme: "storefront",
      plugins: ["woocommerce"],
      restApiExposed: true,
      signals: ["wp-content"],
    },
    seo: {
      title: "Toko Baju Online Murah",
      metaDescription: "Belanja baju kekinian dengan pengiriman cepat.",
      h1Count: 1,
      h1Text: ["Promo Spesial Hari Ini"],
      hasViewportMeta: true,
      hasCanonical: true,
      lang: "id",
      imagesTotal: 5,
      imagesWithoutAlt: 0,
    },
    contentSignals: {
      hasCartOrCheckout: true,
      hasArticleOrBlog: false,
      hasLoginOrAuth: false,
      hasPricingOrPlans: false,
      hasDocsOrApi: false,
      hasContactOrServices: true,
      formCount: 1,
      bodyTextSnippet: "Keranjang Belanja Checkout Produk Harga Rp 150.000",
    },
  });

  assert.equal(result.siteType, "E-Commerce / Toko Online");
  assert.equal(result.confidence, "high");
  assert.ok(result.summary.includes("E-Commerce / Toko Online"));
  assert.ok(result.summary.includes("WordPress"));
});

test("buildRemediationPlan prioritizes unclickable buttons, slow TTFB, and SEO gaps", () => {
  const actions = buildRemediationPlan({
    wordPress: {
      isWordPress: true,
      confidence: "high",
      version: "6.7",
      plugins: ["elementor"],
      restApiExposed: true,
      signals: [],
    },
    performance: {
      ttfbMs: 1800,
      domContentLoadedMs: 2500,
      loadTimeMs: 5600,
      fcpMs: 2100,
      lcpMs: 4200,
      cls: 0.05,
      totalRequests: 40,
      totalTransferKb: 3100,
      failedRequestsCount: 1,
      failedRequests: [],
      performanceScore: 45,
    },
    buttonAudit: {
      totalScanned: 20,
      clickableCount: 18,
      unclickableCount: 2,
      issues: [
        {
          id: "b1",
          tag: "button",
          text: "Checkout",
          selector: "#checkout",
          clickable: false,
          issueType: "obstructed_by_overlay",
          issueReason: "Tertutup sticky header",
        },
      ],
      healthySample: [],
    },
    linkAudit: {
      totalChecked: 10,
      healthyCount: 9,
      brokenCount: 1,
      brokenLinks: [{ url: "https://example.com/404", text: "Promo", status: 404 }],
    },
    seo: {
      title: "Test",
      metaDescription: "",
      h1Count: 0,
      h1Text: [],
      hasViewportMeta: true,
      hasCanonical: false,
      lang: "id",
      imagesTotal: 4,
      imagesWithoutAlt: 2,
    },
    consoleErrors: ["Uncaught TypeError"],
    pageErrors: [],
  });

  assert.ok(actions.some((a) => a.priority === "high" && a.area.includes("Tombol")));
  assert.ok(actions.some((a) => a.priority === "high" && a.area.includes("TTFB")));
  assert.ok(actions.some((a) => a.area.includes("WordPress")));
  assert.ok(actions.some((a) => a.area.includes("SEO")));
});

test("buildClientFriendlySummary explains health danger, login load speed, and plain problems", () => {
  const summary = buildClientFriendlySummary({
    hostname: "lazismu-cabang.test",
    healthScore: 42,
    wordPress: {
      isWordPress: false,
      confidence: "none",
      plugins: [],
      restApiExposed: false,
      signals: [],
    },
    technologies: [
      { name: "React", category: "UI Library", confidence: "high", evidence: "root" },
      { name: "Vite", category: "Build Tool", confidence: "high", evidence: "bundle" },
    ],
    performance: {
      ttfbMs: 900,
      domContentLoadedMs: 2500,
      loadTimeMs: 4800,
      fcpMs: 1800,
      lcpMs: 3900,
      cls: 0.05,
      totalRequests: 30,
      totalTransferKb: 1500,
      failedRequestsCount: 0,
      failedRequests: [],
      performanceScore: 40,
    },
    buttonAudit: {
      totalScanned: 20,
      clickableCount: 17,
      unclickableCount: 3,
      issues: [],
      healthySample: [],
    },
    linkAudit: { totalChecked: 10, healthyCount: 10, brokenCount: 0, brokenLinks: [] },
    loginCheck: {
      url: "https://lazismu-cabang.test/login",
      loadTimeMs: 1250,
      httpStatus: 200,
      reachable: true,
    },
    consoleErrorsCount: 1,
  });

  assert.equal(summary.healthLevel, "danger");
  assert.ok(summary.healthHeadline.includes("BAHAYA"));
  assert.ok(summary.speedPlain.includes("4.80 detik"));
  assert.ok(summary.speedPlain.includes("1.25 detik"));
  assert.ok(summary.buttonsPlain.includes("3 tombol"));
  assert.ok(summary.topProblemsPlain.length >= 2);
});
