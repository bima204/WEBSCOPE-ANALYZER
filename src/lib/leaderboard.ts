import type { ScanReport } from "@/types/scan";

export type LeaderboardSortKey = "health" | "speed" | "security" | "weight" | "stability";
export type LeaderboardDirection = "best" | "worst";
export type LeaderboardPlatformFilter = "all" | "wordpress" | "custom";

export interface LeaderboardEntry {
  rank: number;
  report: ScanReport;
  healthScore: number;
  speedScore: number;
  loadTimeMs: number | null;
  weightKb: number | null;
  securityScore: number | null;
  issueCount: number;
  scanCountForHost: number;
}

export interface LeaderboardSummary {
  totalDomains: number;
  totalCompletedScans: number;
  averageHealth: number;
  bestDomain: { hostname: string; score: number } | null;
  fastestDomain: { hostname: string; loadTimeMs: number } | null;
  safestDomain: { hostname: string; score: number } | null;
}

export function getLatestCompletedPerDomain(scans: ScanReport[]): {
  latest: ScanReport[];
  countsByHost: Map<string, number>;
} {
  const byHost = new Map<string, ScanReport>();
  const countsByHost = new Map<string, number>();

  for (const scan of scans) {
    if (scan.status !== "completed") continue;
    const key = scan.hostname.toLowerCase();
    countsByHost.set(key, (countsByHost.get(key) ?? 0) + 1);

    const existing = byHost.get(key);
    if (!existing || scan.createdAt > existing.createdAt) {
      byHost.set(key, scan);
    }
  }

  return { latest: Array.from(byHost.values()), countsByHost };
}

function getIssueCount(scan: ScanReport): number {
  return (
    (scan.buttonAudit?.unclickableCount ?? 0) +
    (scan.linkAudit?.brokenCount ?? 0) +
    scan.consoleErrors.length +
    scan.pageErrors.length
  );
}

function getWeightKb(scan: ScanReport): number | null {
  if (scan.weightAudit) return scan.weightAudit.totalKb;
  if (scan.performance) return scan.performance.totalTransferKb;
  return null;
}

export function buildLeaderboard(
  scans: ScanReport[],
  options?: {
    sortBy?: LeaderboardSortKey;
    direction?: LeaderboardDirection;
    platform?: LeaderboardPlatformFilter;
  }
): { entries: LeaderboardEntry[]; summary: LeaderboardSummary } {
  const sortBy = options?.sortBy ?? "health";
  const direction = options?.direction ?? "best";
  const platform = options?.platform ?? "all";

  const { latest, countsByHost } = getLatestCompletedPerDomain(scans);

  const totalCompletedScans = Array.from(countsByHost.values()).reduce((sum, n) => sum + n, 0);

  const avgHealth =
    latest.length > 0
      ? Math.round(latest.reduce((sum, r) => sum + (r.healthScore ?? 0), 0) / latest.length)
      : 0;

  const sortedByHealth = [...latest].sort(
    (a, b) => (b.healthScore ?? 0) - (a.healthScore ?? 0)
  );
  const sortedBySpeed = latest
    .filter((r) => typeof r.performance?.loadTimeMs === "number")
    .sort((a, b) => (a.performance!.loadTimeMs ?? 0) - (b.performance!.loadTimeMs ?? 0));
  const sortedBySecurity = latest
    .filter((r) => Boolean(r.securityAudit))
    .sort((a, b) => (b.securityAudit!.score ?? 0) - (a.securityAudit!.score ?? 0));

  const summary: LeaderboardSummary = {
    totalDomains: latest.length,
    totalCompletedScans,
    averageHealth: avgHealth,
    bestDomain: sortedByHealth[0]
      ? { hostname: sortedByHealth[0].hostname, score: sortedByHealth[0].healthScore ?? 0 }
      : null,
    fastestDomain: sortedBySpeed[0]
      ? {
          hostname: sortedBySpeed[0].hostname,
          loadTimeMs: sortedBySpeed[0].performance!.loadTimeMs!,
        }
      : null,
    safestDomain: sortedBySecurity[0]
      ? {
          hostname: sortedBySecurity[0].hostname,
          score: sortedBySecurity[0].securityAudit!.score,
        }
      : null,
  };

  const filtered = latest.filter((r) => {
    if (platform === "wordpress") return r.wordPress.isWordPress;
    if (platform === "custom") return !r.wordPress.isWordPress;
    return true;
  });

  const mapped: Omit<LeaderboardEntry, "rank">[] = filtered.map((report) => ({
    report,
    healthScore: report.healthScore ?? 0,
    speedScore: report.performance?.performanceScore ?? 0,
    loadTimeMs: report.performance?.loadTimeMs ?? null,
    weightKb: getWeightKb(report),
    securityScore: report.securityAudit?.score ?? null,
    issueCount: getIssueCount(report),
    scanCountForHost: countsByHost.get(report.hostname.toLowerCase()) ?? 1,
  }));

  mapped.sort((a, b) => {
    let cmp = 0;

    if (sortBy === "health") {
      cmp = b.healthScore - a.healthScore || b.speedScore - a.speedScore;
    } else if (sortBy === "speed") {
      cmp =
        b.speedScore - a.speedScore ||
        (a.loadTimeMs ?? Number.MAX_SAFE_INTEGER) - (b.loadTimeMs ?? Number.MAX_SAFE_INTEGER);
    } else if (sortBy === "security") {
      if (a.securityScore === null && b.securityScore === null) {
        cmp = b.healthScore - a.healthScore;
      } else if (a.securityScore === null) {
        return 1;
      } else if (b.securityScore === null) {
        return -1;
      } else {
        cmp = b.securityScore - a.securityScore || b.healthScore - a.healthScore;
      }
    } else if (sortBy === "weight") {
      if (a.weightKb === null && b.weightKb === null) {
        cmp = b.healthScore - a.healthScore;
      } else if (a.weightKb === null) {
        return 1;
      } else if (b.weightKb === null) {
        return -1;
      } else {
        cmp = a.weightKb - b.weightKb || b.healthScore - a.healthScore;
      }
    } else if (sortBy === "stability") {
      cmp = a.issueCount - b.issueCount || b.healthScore - a.healthScore;
    }

    return direction === "worst" ? -cmp : cmp;
  });

  const entries: LeaderboardEntry[] = mapped.map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));

  return { entries, summary };
}

export function filterLeaderboardByQuery(
  entries: LeaderboardEntry[],
  query?: string
): LeaderboardEntry[] {
  const q = (query ?? "").trim().toLowerCase();
  if (!q) return entries;
  return entries.filter(
    (e) =>
      e.report.hostname.toLowerCase().includes(q) ||
      (e.report.classification?.siteType.toLowerCase().includes(q) ?? false)
  );
}
