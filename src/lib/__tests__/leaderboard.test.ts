import assert from "node:assert/strict";
import test from "node:test";
import { buildLeaderboard } from "../leaderboard";
import type { ScanReport } from "@/types/scan";

function makeScan(overrides: Partial<ScanReport>): ScanReport {
  return {
    id: "scan-1",
    url: "https://example.org",
    finalUrl: "https://example.org/",
    hostname: "example.org",
    status: "completed",
    stage: "completed",
    stageMessage: "Selesai",
    createdAt: "2026-12-12T10:00:00.000Z",
    healthScore: 80,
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
    performance: {
      ttfbMs: 200,
      domContentLoadedMs: 800,
      loadTimeMs: 1500,
      fcpMs: 600,
      lcpMs: 1200,
      cls: 0.01,
      totalRequests: 20,
      totalTransferKb: 800,
      failedRequestsCount: 0,
      failedRequests: [],
      performanceScore: 85,
    },
    buttonAudit: {
      totalScanned: 20,
      clickableCount: 20,
      unclickableCount: 0,
      issues: [],
      healthySample: [],
    },
    insights: [],
    ...overrides,
  };
}

test("buildLeaderboard deduplicates by hostname keeping latest completed scan and excludes non-completed", () => {
  const scans: ScanReport[] = [
    makeScan({
      id: "old-a",
      hostname: "alpha.org",
      createdAt: "2026-12-10T10:00:00.000Z",
      healthScore: 40,
    }),
    makeScan({
      id: "new-a",
      hostname: "alpha.org",
      createdAt: "2026-12-12T10:00:00.000Z",
      healthScore: 92,
    }),
    makeScan({
      id: "blocked-b",
      hostname: "blocked.org",
      status: "blocked",
      healthScore: undefined,
    }),
    makeScan({
      id: "beta",
      hostname: "beta.org",
      healthScore: 76,
    }),
  ];

  const { entries, summary } = buildLeaderboard(scans);

  assert.equal(summary.totalDomains, 2);
  assert.equal(summary.totalCompletedScans, 3);
  assert.equal(entries[0]?.report.id, "new-a");
  assert.equal(entries[0]?.scanCountForHost, 2);
  assert.equal(entries[1]?.report.id, "beta");
  assert.equal(summary.averageHealth, 84);
  assert.equal(summary.bestDomain?.hostname, "alpha.org");
});

test("buildLeaderboard sorts by speed, security, weight, and filters WordPress vs Custom", () => {
  const scans: ScanReport[] = [
    makeScan({
      id: "wp-site",
      hostname: "wp.org",
      healthScore: 65,
      wordPress: {
        isWordPress: true,
        confidence: "high",
        plugins: ["elementor"],
        restApiExposed: true,
        signals: [],
      },
      performance: {
        ttfbMs: 900,
        domContentLoadedMs: 3200,
        loadTimeMs: 4500,
        fcpMs: 2100,
        lcpMs: 3800,
        cls: 0.1,
        totalRequests: 70,
        totalTransferKb: 4200,
        failedRequestsCount: 0,
        failedRequests: [],
        performanceScore: 45,
      },
      securityAudit: {
        score: 52,
        riskLevel: "high_risk",
        riskLabel: "RENTAN",
        isHttps: true,
        mixedContentCount: 0,
        missingHeaders: ["CSP"],
        exposedInfo: [],
        findings: [],
        plainExplanation: "",
      },
    }),
    makeScan({
      id: "code-site",
      hostname: "fastcode.org",
      healthScore: 90,
      performance: {
        ttfbMs: 120,
        domContentLoadedMs: 450,
        loadTimeMs: 900,
        fcpMs: 350,
        lcpMs: 700,
        cls: 0,
        totalRequests: 12,
        totalTransferKb: 450,
        failedRequestsCount: 0,
        failedRequests: [],
        performanceScore: 96,
      },
      securityAudit: {
        score: 92,
        riskLevel: "low_risk",
        riskLabel: "TERLINDUNGI BAIK",
        isHttps: true,
        mixedContentCount: 0,
        missingHeaders: [],
        exposedInfo: [],
        findings: [],
        plainExplanation: "",
      },
    }),
  ];

  const bySpeed = buildLeaderboard(scans, { sortBy: "speed" });
  assert.equal(bySpeed.entries[0]?.report.hostname, "fastcode.org");
  assert.equal(bySpeed.summary.fastestDomain?.hostname, "fastcode.org");

  const bySecurityWorst = buildLeaderboard(scans, { sortBy: "security", direction: "worst" });
  assert.equal(bySecurityWorst.entries[0]?.report.hostname, "wp.org");

  const byWeight = buildLeaderboard(scans, { sortBy: "weight" });
  assert.equal(byWeight.entries[0]?.report.hostname, "fastcode.org");

  const onlyWp = buildLeaderboard(scans, { platform: "wordpress" });
  assert.equal(onlyWp.entries.length, 1);
  assert.equal(onlyWp.entries[0]?.report.hostname, "wp.org");
});
