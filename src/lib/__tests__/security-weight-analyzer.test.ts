import assert from "node:assert/strict";
import test from "node:test";
import {
  analyzePassiveSecurity,
  analyzeWebsiteWeight,
} from "../security-weight-analyzer";
import type { WordPressDetails } from "@/types/scan";

const NON_WP: WordPressDetails = {
  isWordPress: false,
  confidence: "none",
  signals: [],
  plugins: [],
  restApiExposed: false,
};

test("analyzeWebsiteWeight classifies light site and sorts heaviest assets", () => {
  const result = analyzeWebsiteWeight({
    totalTransferKb: 650,
    totalRequests: 14,
    resources: [
      { url: "https://example.org/app.js", initiatorType: "script", bytes: 120 * 1024 },
      { url: "https://example.org/hero.webp", initiatorType: "img", bytes: 320 * 1024 },
      { url: "https://example.org/style.css", initiatorType: "link", bytes: 60 * 1024 },
      { url: "https://example.org/font.woff2", initiatorType: "font", bytes: 50 * 1024 },
    ],
  });

  assert.equal(result.level, "light");
  assert.equal(result.levelLabel, "Ringan (< 1 MB)");
  assert.equal(result.breakdownKb.imagesKb, 320);
  assert.equal(result.breakdownKb.scriptsKb, 120);
  assert.equal(result.breakdownKb.stylesKb, 60);
  assert.equal(result.breakdownKb.fontsKb, 50);
  assert.equal(result.breakdownKb.otherKb, 100);
  assert.equal(result.heaviestAssets[0]?.url, "https://example.org/hero.webp");
  assert.equal(result.heaviestAssets[0]?.sizeKb, 320);
  assert.match(result.plainExplanation, /ringan/i);
});

test("analyzeWebsiteWeight flags very_heavy payload above 5 MB", () => {
  const result = analyzeWebsiteWeight({
    totalTransferKb: 6400,
    totalRequests: 95,
    resources: [
      { url: "https://example.org/banner-raw.png", initiatorType: "img", bytes: 4200 * 1024 },
      { url: "https://example.org/bundle.js", initiatorType: "script", bytes: 1800 * 1024 },
    ],
  });

  assert.equal(result.level, "very_heavy");
  assert.equal(result.levelLabel, "Sangat Berat (> 5 MB)");
  assert.equal(result.totalKb, 6400);
  assert.match(result.plainExplanation, /boros kuota/i);
});

test("analyzePassiveSecurity scores hardened HTTPS site as low_risk", () => {
  const result = analyzePassiveSecurity({
    finalUrl: "https://aman.example.org/",
    headers: {
      "strict-transport-security": "max-age=31536000; includeSubDomains",
      "content-security-policy": "default-src 'self'",
      "x-frame-options": "SAMEORIGIN",
      "x-content-type-options": "nosniff",
      "referrer-policy": "strict-origin-when-cross-origin",
    },
    html: "<html><body>OK</body></html>",
    wordPress: NON_WP,
    cookies: [{ name: "session_id", httpOnly: true, secure: true, sameSite: "Lax" }],
    resourceUrls: ["https://aman.example.org/app.js"],
    insecureFormActionsCount: 0,
  });

  assert.equal(result.isHttps, true);
  assert.equal(result.riskLevel, "low_risk");
  assert.equal(result.score, 100);
  assert.equal(result.missingHeaders.length, 0);
  assert.equal(result.exposedInfo.length, 0);
});

test("analyzePassiveSecurity penalizes non-HTTPS site with insecure form and missing headers", () => {
  const result = analyzePassiveSecurity({
    finalUrl: "http://rentan.example.org/",
    headers: {},
    html: "<html><body><form action='http://rentan.example.org/kirim'></form></body></html>",
    wordPress: NON_WP,
    cookies: [],
    resourceUrls: [],
    insecureFormActionsCount: 1,
  });

  assert.equal(result.isHttps, false);
  assert.equal(result.riskLevel, "high_risk");
  assert.ok(result.score < 55);
  assert.ok(result.findings.some((f) => f.id === "no-https" && f.severity === "high"));
  assert.ok(result.findings.some((f) => f.id === "insecure-form" && f.severity === "high"));
  assert.ok(result.missingHeaders.includes("Content-Security-Policy (CSP)"));
  assert.ok(result.missingHeaders.includes("X-Frame-Options"));
});

test("analyzePassiveSecurity detects mixed content, weak cookies, and server/WordPress disclosure", () => {
  const result = analyzePassiveSecurity({
    finalUrl: "https://wp.example.org/",
    headers: {
      "x-powered-by": "PHP/8.1.12",
      server: "nginx/1.24.0",
    },
    html: "<link rel='pingback' href='https://wp.example.org/xmlrpc.php' />",
    wordPress: {
      ...NON_WP,
      isWordPress: true,
      confidence: "high",
      version: "6.4.2",
      restApiExposed: true,
    },
    cookies: [{ name: "wp_auth_session", httpOnly: false, secure: false }],
    resourceUrls: ["http://cdn.insecure.example/logo.png", "https://wp.example.org/main.css"],
    insecureFormActionsCount: 0,
  });

  assert.equal(result.mixedContentCount, 1);
  assert.ok(result.findings.some((f) => f.id === "mixed-content"));
  assert.ok(result.findings.some((f) => f.id === "weak-cookies"));
  assert.ok(result.findings.some((f) => f.id === "info-disclosure"));
  assert.ok(result.exposedInfo.some((e) => e.includes("X-Powered-By")));
  assert.ok(result.exposedInfo.some((e) => e.includes("xmlrpc.php")));
  assert.ok(result.exposedInfo.some((e) => e.includes("REST API")));
});

test("analyzePassiveSecurity flags slot/defacement compromise indicators cleanly without false positives", () => {
  const cleanSite = analyzePassiveSecurity({
    finalUrl: "https://berita.example.org/",
    headers: {
      "strict-transport-security": "max-age=31536000",
      "content-security-policy": "default-src 'self'",
      "x-frame-options": "SAMEORIGIN",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
    },
    html: "<html><head><title>Portal Berita Resmi</title></head><body><h1>Berita Utama</h1><p>Pemerintah menindak tegas situs judi online di Indonesia.</p></body></html>",
    wordPress: NON_WP,
    cookies: [],
    resourceUrls: [],
    insecureFormActionsCount: 0,
  });
  assert.equal(cleanSite.compromiseIndicators, undefined);

  const slotInjected = analyzePassiveSecurity({
    finalUrl: "https://korban.example.org/",
    headers: {},
    html: "<html><head><title>Situs Slot Gacor Hari Ini Maxwin</title></head><body><h1>Daftar Slot Online</h1></body></html>",
    wordPress: NON_WP,
    cookies: [],
    resourceUrls: [],
    insecureFormActionsCount: 0,
  });
  assert.equal(slotInjected.compromiseIndicators?.detected, true);
  assert.equal(slotInjected.riskLevel, "high_risk");
  assert.ok(slotInjected.findings.some((f) => f.id === "compromise-indicator"));

  const defaced = analyzePassiveSecurity({
    finalUrl: "https://defaced.example.org/",
    headers: {},
    html: "<html><head><title>Hacked by UnknownTeam</title></head><body><h1>Owned by X</h1></body></html>",
    wordPress: NON_WP,
    cookies: [],
    resourceUrls: [],
    insecureFormActionsCount: 0,
  });
  assert.equal(defaced.compromiseIndicators?.detected, true);
  assert.match(defaced.compromiseIndicators?.category ?? "", /Defacement/i);
});
