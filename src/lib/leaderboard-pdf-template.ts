import type {
  LeaderboardDirection,
  LeaderboardEntry,
  LeaderboardPlatformFilter,
  LeaderboardSortKey,
  LeaderboardSummary,
} from "@/lib/leaderboard";
import { renderPdfLogoImgHtml } from "@/lib/pdf-logo";
import { PDF_BASE_CSS } from "@/lib/pdf-styles";
import { escapeHtml } from "@/lib/pdf-template";
import { formatArchitectureLabel } from "@/lib/tech-detector";

const SORT_LABELS: Record<LeaderboardSortKey, string> = {
  health: "Kesehatan Total",
  speed: "Kecepatan",
  security: "Keamanan Pasif",
  weight: "Halaman Teringan",
  stability: "Minim Error",
};

const PLATFORM_LABELS: Record<LeaderboardPlatformFilter, string> = {
  all: "Semua Platform",
  wordpress: "WordPress",
  custom: "Custom Code",
};

function formatWeight(kb: number | null): string {
  if (kb === null) return "—";
  if (kb >= 1024) return `${(kb / 1024).toFixed(2)} MB`;
  return `${kb.toLocaleString("id-ID")} KB`;
}

function formatSec(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return "—";
  return `${(ms / 1000).toFixed(2)}s`;
}

function scoreColorHex(score: number): string {
  if (score >= 80) return "#059669";
  if (score >= 55) return "#d97706";
  return "#e11d48";
}

function scoreBadgeClass(score: number): string {
  if (score >= 80) return "badge-good";
  if (score >= 55) return "badge-warning";
  return "badge-critical";
}

export function buildLeaderboardPdfFilename(platform: LeaderboardPlatformFilter = "all"): string {
  const datePart = new Date().toISOString().slice(0, 10);
  const scope = platform === "all" ? "semua-platform" : platform;
  return `webscope-peringkat-${scope}-${datePart}.pdf`;
}

export function buildLeaderboardPdfHtml(params: {
  entries: LeaderboardEntry[];
  summary: LeaderboardSummary;
  sortBy: LeaderboardSortKey;
  direction: LeaderboardDirection;
  platform: LeaderboardPlatformFilter;
  query?: string;
}): string {
  const generatedAt = new Date().toLocaleString("id-ID");
  const { entries, summary, sortBy, direction, platform, query } = params;

  const podiumCards =
    direction === "best" && entries.length > 0
      ? entries
          .slice(0, 3)
          .map(
            (e) => `
        <div class="podium-card ${e.rank === 1 ? "podium-first" : ""}">
          <div class="podium-top">
            <span class="badge ${e.rank === 1 ? "badge-good" : "badge-info"}">PERINGKAT #${e.rank}</span>
            <span class="podium-score score-num" style="color:${scoreColorHex(e.healthScore)}">${e.healthScore}</span>
          </div>
          <div class="podium-host">${escapeHtml(e.report.hostname)}</div>
          <div class="podium-meta">
            ${escapeHtml(e.report.classification?.siteType ?? "Website Umum")}
            <br/>
            <span class="muted">${escapeHtml(formatArchitectureLabel(e.report.wordPress, e.report.technologies))}</span>
          </div>
          <div class="podium-metrics">
            <div class="metric-item">
              <div class="metric-lbl">SPEED</div>
              <div class="metric-val">${e.speedScore}/100 (${escapeHtml(formatSec(e.loadTimeMs))})</div>
            </div>
            <div class="metric-item">
              <div class="metric-lbl">KEAMANAN</div>
              <div class="metric-val">${e.securityScore !== null ? `${e.securityScore}/100` : "—"}</div>
            </div>
            <div class="metric-item">
              <div class="metric-lbl">BERAT WEB</div>
              <div class="metric-val">${escapeHtml(formatWeight(e.weightKb))}</div>
            </div>
            <div class="metric-item">
              <div class="metric-lbl">TEMUAN</div>
              <div class="metric-val">${e.issueCount} err</div>
            </div>
          </div>
        </div>
      `
          )
          .join("")
      : "";

  const tableRows =
    entries.length > 0
      ? entries
          .map(
            (e) => `
        <tr>
          <td class="mono" style="font-weight:700;color:#0f172a;">#${e.rank}</td>
          <td>
            <div style="font-weight:700;color:#0f172a;">${escapeHtml(e.report.hostname)}</div>
            <div class="muted">${escapeHtml(e.report.classification?.siteType ?? "Website Umum")}</div>
          </td>
          <td>${escapeHtml(formatArchitectureLabel(e.report.wordPress, e.report.technologies))}</td>
          <td><span class="badge ${scoreBadgeClass(e.healthScore)}">${e.healthScore}</span></td>
          <td>
            <div class="mono" style="font-weight:700;">${e.speedScore}/100</div>
            <div class="muted mono">${escapeHtml(formatSec(e.loadTimeMs))}</div>
          </td>
          <td class="mono">${escapeHtml(formatWeight(e.weightKb))}</td>
          <td>${
            e.securityScore !== null
              ? `<span class="badge ${scoreBadgeClass(e.securityScore)}">${e.securityScore}/100</span>`
              : `<span class="muted">—</span>`
          }</td>
          <td class="mono">${e.report.buttonAudit?.unclickableCount ?? 0} tbl • ${e.issueCount} err</td>
        </tr>
      `
          )
          .join("")
      : `<tr><td colspan="8" class="muted">Tidak ada data domain selesai pada filter ini.</td></tr>`;

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Laporan Peringkat &amp; Top Skor Website</title>
  <style>
    ${PDF_BASE_CSS}
    .kpi-card-sm { width: calc(20% - 7.5px); }
    .kpi-card-lg { width: calc(30% - 7.5px); }
    .podium-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .podium-card {
      width: calc(33.333% - 6.67px);
      border: 1px solid #cbd5e1;
      border-top: 2.5px solid #0f172a;
      border-radius: 4px;
      padding: 11px 12px;
      background: #ffffff;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .podium-first {
      border-color: #86efac;
      border-top: 3px solid #059669;
      background: #f8fffb;
    }
    .podium-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 6px;
    }
    .podium-score {
      font-size: 18px;
      font-weight: 700;
      line-height: 1;
    }
    .podium-host {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: -0.01em;
      color: #0f172a;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .podium-meta {
      font-size: 9px;
      color: #334155;
      line-height: 1.35;
      margin: 3px 0 8px 0;
      min-height: 24px;
    }
    .podium-metrics {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      border-top: 1px solid #e2e8f0;
      padding-top: 7px;
    }
    .metric-item {
      width: calc(50% - 3px);
    }
    .metric-lbl {
      font-family: "Cascadia Mono", "Consolas", monospace;
      font-size: 7.5px;
      font-weight: 700;
      letter-spacing: 0.05em;
      color: #64748b;
    }
    .metric-val {
      font-size: 9px;
      font-weight: 700;
      color: #0f172a;
      margin-top: 1px;
    }
  </style>
</head>
<body>
  <header class="header-banner">
    <div class="header-brand-row">
      ${renderPdfLogoImgHtml()}
      <div style="min-width:0;">
        <div class="brand">WEBSCOPE ANALYZER // EXECUTIVE BENCHMARK REPORT</div>
        <h1>Laporan Peringkat &amp; Top Skor Website Teranalisis</h1>
        <div class="meta-line">
          Dicetak: ${escapeHtml(generatedAt)} &nbsp;•&nbsp;
          Urutan: ${escapeHtml(SORT_LABELS[sortBy])} (${direction === "best" ? "Tertinggi ke Terbawah" : "Prioritas Perbaikan"}) &nbsp;•&nbsp;
          Filter: ${escapeHtml(PLATFORM_LABELS[platform])}${query ? ` &nbsp;•&nbsp; Pencarian: "${escapeHtml(query)}"` : ""}
        </div>
      </div>
    </div>
  </header>

  <div class="kpi-grid">
    <div class="kpi-card kpi-card-sm">
      <div class="kpi-title">Domain Unik</div>
      <div class="kpi-val kpi-num">${summary.totalDomains}</div>
      <div class="kpi-sub">${summary.totalCompletedScans} audit selesai</div>
    </div>
    <div class="kpi-card kpi-card-sm">
      <div class="kpi-title">Rata-rata Health</div>
      <div class="kpi-val kpi-num" style="color:${scoreColorHex(summary.averageHealth)}">${summary.totalDomains > 0 ? `${summary.averageHealth}/100` : "—"}</div>
      <div class="kpi-sub">Skor kesehatan rata-rata</div>
    </div>
    <div class="kpi-card kpi-card-lg">
      <div class="kpi-title">Skor Kesehatan Tertinggi</div>
      <div class="kpi-val-domain">${summary.bestDomain ? escapeHtml(summary.bestDomain.hostname) : "—"}</div>
      <div class="kpi-sub">${summary.bestDomain ? `Health Score ${summary.bestDomain.score}/100` : "Belum ada data"}</div>
    </div>
    <div class="kpi-card kpi-card-lg">
      <div class="kpi-title">Respon Loading Tercepat</div>
      <div class="kpi-val-domain">${summary.fastestDomain ? escapeHtml(summary.fastestDomain.hostname) : "—"}</div>
      <div class="kpi-sub">${summary.fastestDomain ? `Full Load ${escapeHtml(formatSec(summary.fastestDomain.loadTimeMs))}` : "Belum ada data"}</div>
    </div>
  </div>

  ${
    podiumCards
      ? `
    <section class="section avoid-break">
      <h2>01 // Peringkat Terbaik (Top 3)</h2>
      <div class="podium-grid">${podiumCards}</div>
    </section>
  `
      : ""
  }

  <section class="section">
    <h2>02 // Tabel Perbandingan Lengkap (${entries.length} Domain)</h2>
    <table>
      <thead>
        <tr>
          <th style="width:6%">Rank</th>
          <th style="width:23%">Domain &amp; Profil</th>
          <th style="width:20%">Arsitektur</th>
          <th style="width:8%">Health</th>
          <th style="width:12%">Speed</th>
          <th style="width:10%">Berat</th>
          <th style="width:10%">Keamanan</th>
          <th style="width:11%">Tombol / Err</th>
        </tr>
      </thead>
      <tbody>
        ${tableRows}
      </tbody>
    </table>
    <p class="muted" style="margin-top:8px;">
      Catatan: Setiap domain menampilkan hasil audit selesai terbaru. Laporan detail per domain beserta tangkapan layar tersedia pada menu Unduh PDF masing-masing website.
    </p>
  </section>
</body>
</html>`;
}
