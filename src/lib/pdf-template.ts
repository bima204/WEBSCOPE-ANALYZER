import { deriveClientSummaryFromReport } from "@/lib/site-classifier";
import { formatArchitectureLabel } from "@/lib/tech-detector";
import type { ButtonIssueType, InsightItem, ScanReport } from "@/types/scan";

export interface PdfScreenshotItem {
  label: string;
  description?: string;
  dataUri: string;
  isFullPage?: boolean;
}

const ISSUE_LABELS: Record<ButtonIssueType, string> = {
  disabled: "Disabled",
  pointer_events_none: "pointer-events: none",
  hidden_or_zero_size: "Hidden / Zero Size",
  obstructed_by_overlay: "Tertutup Overlay",
  dead_href_or_no_action: "Dead Link (# / Kosong)",
  offscreen_unreachable: "Di Luar Viewport",
};

const SEVERITY_BADGE: Record<InsightItem["severity"], { label: string; cls: string }> = {
  critical: { label: "KRITIS", cls: "badge-critical" },
  warning: { label: "PERINGATAN", cls: "badge-warning" },
  good: { label: "BAIK", cls: "badge-good" },
  info: { label: "INFO", cls: "badge-info" },
};

export function escapeHtml(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return "—";
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)} dtk`;
  return `${ms} ms`;
}

function scoreColorHex(score: number): string {
  if (score >= 80) return "#059669";
  if (score >= 55) return "#d97706";
  return "#e11d48";
}

export function buildPdfFilename(report: ScanReport): string {
  const safeHost = (report.hostname || "website")
    .toLowerCase()
    .replace(/[^a-z0-9.-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const datePart = new Date(report.completedAt ?? report.createdAt)
    .toISOString()
    .slice(0, 10);
  return `webscope-report-${safeHost}-${datePart}.pdf`;
}

/**
 * Renders a complete self-contained A4 HTML document for PDF export.
 */
export function buildReportPdfHtml(
  report: ScanReport,
  screenshotsInput?: string | null | PdfScreenshotItem[]
): string {
  const screenshotItems: PdfScreenshotItem[] = Array.isArray(screenshotsInput)
    ? screenshotsInput
    : screenshotsInput
      ? [
          {
            label: "Tangkapan Layar Halaman (1280×800)",
            dataUri: screenshotsInput,
          },
        ]
      : [];
  const healthScore = report.healthScore ?? 0;
  const perfScore = report.performance?.performanceScore ?? 0;
  const scannedAt = new Date(report.completedAt ?? report.createdAt).toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  const buttonIssues = report.buttonAudit?.issues ?? [];
  const brokenLinks = report.linkAudit?.brokenLinks ?? [];
  const jsErrors = [...report.pageErrors, ...report.consoleErrors];
  const clientSummary = deriveClientSummaryFromReport(report);

  const wpSection = report.wordPress.isWordPress
    ? `
      <div class="wp-box wp-yes">
        <div class="wp-header">
          <span class="badge badge-wp">WORDPRESS TERDETEKSI (${escapeHtml(report.wordPress.confidence.toUpperCase())})</span>
          <span>Versi: <strong>${escapeHtml(report.wordPress.version ?? "Disembunyikan")}</strong></span>
          <span>Theme: <strong>${escapeHtml(report.wordPress.theme ?? "Tidak terdeteksi")}</strong></span>
          <span>REST API: <strong>${report.wordPress.restApiExposed ? "Aktif (/wp-json/)" : "Tertutup"}</strong></span>
        </div>
        ${
          report.wordPress.plugins.length > 0
            ? `<div class="wp-plugins"><strong>Plugin Terdeteksi (${report.wordPress.plugins.length}):</strong> ${report.wordPress.plugins
                .map((p) => `<span class="chip">${escapeHtml(p)}</span>`)
                .join(" ")}</div>`
            : `<div class="muted" style="margin-top:6px;">Tidak ada plugin publik yang terekspos di HTML/asset URL.</div>`
        }
        ${
          report.wordPress.signals.length > 0
            ? `<ul class="signal-list">${report.wordPress.signals
                .map((s) => `<li>${escapeHtml(s)}</li>`)
                .join("")}</ul>`
            : ""
        }
      </div>
    `
    : `
      <div class="wp-box wp-no">
        <span class="badge badge-good">BUKAN WORDPRESS</span>
        <span class="muted" style="margin-left:8px;">Tidak ditemukan signature WordPress (/wp-content/, /wp-includes/, atau /wp-json/).</span>
      </div>
    `;

  const techRows =
    report.technologies.length > 0
      ? report.technologies
          .map(
            (t) => `
          <tr>
            <td><strong>${escapeHtml(t.name)}</strong>${t.version ? ` <span class="muted">v${escapeHtml(t.version)}</span>` : ""}</td>
            <td><span class="chip">${escapeHtml(t.category)}</span></td>
            <td>${escapeHtml(t.confidence.toUpperCase())}</td>
            <td>${escapeHtml(t.evidence)}</td>
          </tr>
        `
          )
          .join("")
      : `<tr><td colspan="4" class="muted">Tidak ada signature framework/CMS populer terdeteksi.</td></tr>`;

  const buttonRows =
    buttonIssues.length > 0
      ? buttonIssues
          .map(
            (btn) => `
          <tr>
            <td>
              <span class="mono-tag">&lt;${escapeHtml(btn.tag)}&gt;</span>
              <strong>${escapeHtml(btn.text)}</strong>
            </td>
            <td><span class="badge badge-critical">${escapeHtml(btn.issueType ? ISSUE_LABELS[btn.issueType] : "Error")}</span></td>
            <td>${escapeHtml(btn.issueReason)}</td>
            <td class="mono-cell">${escapeHtml(btn.selector)}</td>
          </tr>
        `
          )
          .join("")
      : `<tr><td colspan="4" class="ok-text">Semua ${report.buttonAudit?.totalScanned ?? 0} tombol &amp; elemen interaktif yang diperiksa dapat diklik normal.</td></tr>`;

  const insightCards = report.insights
    .map((item) => {
      const badge = SEVERITY_BADGE[item.severity];
      return `
        <div class="insight-item">
          <div class="insight-top">
            <span class="badge ${badge.cls}">${badge.label}</span>
            <strong>${escapeHtml(item.title)}</strong>
          </div>
          <p class="insight-desc">${escapeHtml(item.description)}</p>
          <p class="insight-rec"><strong>Rekomendasi:</strong> ${escapeHtml(item.recommendation)}</p>
        </div>
      `;
    })
    .join("");

  const clientOverviewSection =
    report.status === "completed"
      ? `
    <section class="section avoid-break">
      <h2>Ringkasan Eksekutif Untuk Klien &amp; Manajemen</h2>
      <div class="insight-item" style="border-color:${
        clientSummary.healthLevel === "danger"
          ? "#fda4af;background:#fff1f2"
          : clientSummary.healthLevel === "warning"
            ? "#fcd34d;background:#fffbeb"
            : "#86efac;background:#f0fdf4"
      };">
        <div class="insight-top">
          <span class="badge ${
            clientSummary.healthLevel === "danger"
              ? "badge-critical"
              : clientSummary.healthLevel === "warning"
                ? "badge-warning"
                : "badge-good"
          }">${escapeHtml(clientSummary.healthHeadline)}</span>
          <strong>Penjelasan Dampak &amp; Risiko Kesehatan Website</strong>
        </div>
        <p class="insight-desc">${escapeHtml(clientSummary.healthRiskDescription)}</p>
      </div>
      <table>
        <tbody>
          <tr><th style="width:24%">Gambaran Website</th><td>${escapeHtml(clientSummary.websiteOverviewPlain)}</td></tr>
          <tr><th>Kecepatan &amp; Halaman Login</th><td>${escapeHtml(clientSummary.speedPlain)}</td></tr>
          <tr><th>Kondisi Tombol &amp; Menu</th><td>${escapeHtml(clientSummary.buttonsPlain)}</td></tr>
          ${
            clientSummary.weightPlain
              ? `<tr><th>Berat Website &amp; Kuota</th><td>${escapeHtml(clientSummary.weightPlain)}</td></tr>`
              : ""
          }
          ${
            clientSummary.securityPlain
              ? `<tr><th>Kerentanan &amp; Keamanan</th><td>${escapeHtml(clientSummary.securityPlain)}</td></tr>`
              : ""
          }
        </tbody>
      </table>
    </section>
  `
      : "";

  const bottomPlainSummarySection =
    report.status === "completed"
      ? `
    <section class="section avoid-break">
      <h2>Ringkasan Temuan Utama, Risiko Kesehatan Sistem &amp; Rekomendasi</h2>
      <table>
        <thead>
          <tr>
            <th style="width:50%">Masalah Utama yang Ditemukan</th>
            <th style="width:50%">Langkah Perbaikan yang Disarankan</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <ul style="margin:0;padding-left:16px;">
                ${clientSummary.topProblemsPlain.map((p) => `<li>${escapeHtml(p)}</li>`).join("")}
              </ul>
            </td>
            <td>
              <ul style="margin:0;padding-left:16px;">
                ${clientSummary.nextStepsPlain.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}
              </ul>
            </td>
          </tr>
        </tbody>
      </table>
      <p class="muted" style="margin-top:6px;font-size:9.5px;">
        <strong>Catatan Risiko:</strong> ${escapeHtml(clientSummary.healthRiskDescription)}
      </p>
    </section>
  `
      : "";

  const classificationSection = report.classification
    ? `
      <section class="section avoid-break">
        <h2>Profil &amp; Kategori Website</h2>
        <div class="profile-box">
          <div class="profile-top">
            <span class="badge badge-info">${escapeHtml(report.classification.siteType)}</span>
            <span class="muted">Confidence: <strong>${escapeHtml(report.classification.confidence.toUpperCase())}</strong></span>
          </div>
          <p class="profile-summary">${escapeHtml(report.classification.summary)}</p>
          ${
            report.classification.signals.length > 0
              ? `<div class="profile-signals">${report.classification.signals
                  .map((s) => `<span class="chip">${escapeHtml(s)}</span>`)
                  .join(" ")}</div>`
              : ""
          }
        </div>
      </section>
    `
    : "";

  const remediations = report.remediations ?? [];
  const remediationsSection =
    remediations.length > 0
      ? `
      <section class="section">
        <h2>Rekomendasi Perbaikan Prioritas (${remediations.length})</h2>
        <table>
          <thead>
            <tr>
              <th style="width:15%">Prioritas</th>
              <th style="width:18%">Area</th>
              <th style="width:27%">Temuan Masalah</th>
              <th style="width:40%">Langkah Perbaikan &amp; Dampak</th>
            </tr>
          </thead>
          <tbody>
            ${remediations
              .map((rem) => {
                const prioCls =
                  rem.priority === "high"
                    ? "badge-critical"
                    : rem.priority === "medium"
                      ? "badge-warning"
                      : "badge-info";
                const prioLabel =
                  rem.priority === "high"
                    ? "TINGGI"
                    : rem.priority === "medium"
                      ? "MENENGAH"
                      : "TAMBAHAN";
                return `
                  <tr>
                    <td><span class="badge ${prioCls}">${prioLabel}</span></td>
                    <td><strong>${escapeHtml(rem.area)}</strong></td>
                    <td>${escapeHtml(rem.issue)}</td>
                    <td>
                      <div><strong>Perbaikan:</strong> ${escapeHtml(rem.action)}</div>
                      <div class="muted" style="margin-top:3px;"><strong>Dampak:</strong> ${escapeHtml(rem.impact)}</div>
                    </td>
                  </tr>
                `;
              })
              .join("")}
          </tbody>
        </table>
      </section>
    `
      : "";

  const aiSummarySection = report.aiSummary
    ? `
      <section class="section avoid-break">
        <h2>Ringkasan Eksekutif AI (Gemini)</h2>
        <div class="ai-box">${escapeHtml(report.aiSummary).replace(/\n/g, "<br/>")}</div>
      </section>
    `
    : "";

  const screenshotSection =
    screenshotItems.length > 0
      ? `
      <section class="section">
        <h2>Galeri Tangkapan Layar Audit (${screenshotItems.length} Gambar)</h2>
        <div class="screenshot-grid">
          ${screenshotItems
            .map(
              (shot) => `
            <div class="screenshot-card ${shot.isFullPage ? "screenshot-card-wide" : ""}">
              <div class="screenshot-cap">
                <strong>${escapeHtml(shot.label)}</strong>
                ${shot.description ? `<span class="muted"> — ${escapeHtml(shot.description)}</span>` : ""}
              </div>
              <div class="screenshot-frame ${shot.isFullPage ? "screenshot-frame-full" : ""}">
                <img src="${shot.dataUri}" alt="${escapeHtml(shot.label)}" />
              </div>
            </div>
          `
            )
            .join("")}
        </div>
      </section>
    `
      : "";

  const brokenLinksHtml =
    brokenLinks.length > 0
      ? `
      <table>
        <thead>
          <tr>
            <th>Teks Tautan</th>
            <th>Status</th>
            <th>URL</th>
          </tr>
        </thead>
        <tbody>
          ${brokenLinks
            .map(
              (l) => `
            <tr>
              <td>${escapeHtml(l.text)}</td>
              <td><span class="badge badge-warning">${escapeHtml(l.error ?? `HTTP ${l.status}`)}</span></td>
              <td class="mono-cell">${escapeHtml(l.url)}</td>
            </tr>
          `
            )
            .join("")}
        </tbody>
      </table>
    `
      : `<p class="ok-text">Tidak ditemukan broken link dari ${report.linkAudit?.totalChecked ?? 0} tautan yang dicek.</p>`;

  const jsErrorHtml =
    jsErrors.length > 0
      ? `<ul class="error-list">${jsErrors
          .slice(0, 15)
          .map((e) => `<li class="mono-cell">${escapeHtml(e)}</li>`)
          .join("")}</ul>`
      : `<p class="ok-text">Tidak ada error JavaScript di console browser.</p>`;

  const weightAuditHtml = report.weightAudit
    ? `
    <div class="perf-grid" style="margin-bottom:10px;">
      <div class="perf-cell"><div class="perf-lbl">Berat Halaman</div><div class="perf-val">${escapeHtml(
        report.weightAudit.totalKb >= 1024
          ? `${(report.weightAudit.totalKb / 1024).toFixed(2)} MB`
          : `${report.weightAudit.totalKb.toLocaleString("id-ID")} KB`
      )}</div></div>
      <div class="perf-cell"><div class="perf-lbl">Level Beban</div><div class="perf-val" style="font-size:11px;">${escapeHtml(report.weightAudit.levelLabel)}</div></div>
      <div class="perf-cell"><div class="perf-lbl">Foto / Gambar</div><div class="perf-val">${escapeHtml(report.weightAudit.breakdownKb.imagesKb.toLocaleString("id-ID"))} KB</div></div>
      <div class="perf-cell"><div class="perf-lbl">Script (JS)</div><div class="perf-val">${escapeHtml(report.weightAudit.breakdownKb.scriptsKb.toLocaleString("id-ID"))} KB</div></div>
      <div class="perf-cell"><div class="perf-lbl">CSS Styling</div><div class="perf-val">${escapeHtml(report.weightAudit.breakdownKb.stylesKb.toLocaleString("id-ID"))} KB</div></div>
      <div class="perf-cell"><div class="perf-lbl">Font</div><div class="perf-val">${escapeHtml(report.weightAudit.breakdownKb.fontsKb.toLocaleString("id-ID"))} KB</div></div>
      <div class="perf-cell"><div class="perf-lbl">HTML / Lainnya</div><div class="perf-val">${escapeHtml(report.weightAudit.breakdownKb.otherKb.toLocaleString("id-ID"))} KB</div></div>
      <div class="perf-cell"><div class="perf-lbl">Total File</div><div class="perf-val">${escapeHtml(report.weightAudit.totalRequests)} req</div></div>
    </div>
    <p class="muted" style="margin-bottom:8px;">${escapeHtml(report.weightAudit.plainExplanation)}</p>
    ${
      report.weightAudit.heaviestAssets.length > 0
        ? `
      <table>
        <thead>
          <tr>
            <th style="width:65%">File Terberat (Top ${report.weightAudit.heaviestAssets.length})</th>
            <th style="width:15%">Tipe</th>
            <th style="width:20%">Ukuran</th>
          </tr>
        </thead>
        <tbody>
          ${report.weightAudit.heaviestAssets
            .slice(0, 6)
            .map(
              (a) => `
            <tr>
              <td class="mono">${escapeHtml(a.url)}</td>
              <td>${escapeHtml(a.resourceType)}</td>
              <td><strong>${escapeHtml(
                a.sizeKb >= 1024 ? `${(a.sizeKb / 1024).toFixed(2)} MB` : `${a.sizeKb.toLocaleString("id-ID")} KB`
              )}</strong></td>
            </tr>
          `
            )
            .join("")}
        </tbody>
      </table>
    `
        : ""
    }
  `
    : `<p class="muted">Rincian berat per kategori file belum tersedia untuk hasil scan versi ini.</p>`;

  const securityAuditHtml = report.securityAudit
    ? `
    <div style="margin-bottom:10px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
      <span class="badge ${
        report.securityAudit.riskLevel === "high_risk"
          ? "badge-critical"
          : report.securityAudit.riskLevel === "medium_risk"
            ? "badge-warning"
            : "badge-good"
      }">SKOR KEAMANAN: ${report.securityAudit.score}/100 • ${escapeHtml(report.securityAudit.riskLabel)}</span>
      <span class="muted">HTTPS: <strong>${report.securityAudit.isHttps ? "Aktif" : "Tidak Aktif"}</strong> • Mixed Content: <strong>${report.securityAudit.mixedContentCount}</strong> • Header Hilang: <strong>${report.securityAudit.missingHeaders.length}</strong></span>
    </div>
    <p class="muted" style="margin-bottom:8px;">${escapeHtml(report.securityAudit.plainExplanation)}</p>
    ${
      report.securityAudit.findings.length > 0
        ? `
      <table>
        <thead>
          <tr>
            <th style="width:14%">Tingkat</th>
            <th style="width:24%">Temuan</th>
            <th style="width:32%">Dampak Terhadap Pengguna &amp; Layanan</th>
            <th style="width:30%">Rekomendasi Tim IT</th>
          </tr>
        </thead>
        <tbody>
          ${report.securityAudit.findings
            .map((f) => {
              const cls =
                f.severity === "high"
                  ? "badge-critical"
                  : f.severity === "medium"
                    ? "badge-warning"
                    : f.severity === "low"
                      ? "badge-info"
                      : "badge-good";
              const lbl =
                f.severity === "high"
                  ? "TINGGI"
                  : f.severity === "medium"
                    ? "SEDANG"
                    : f.severity === "low"
                      ? "RENDAH"
                      : "BAIK";
              return `
                <tr>
                  <td><span class="badge ${cls}">${lbl}</span></td>
                  <td><strong>${escapeHtml(f.title)}</strong><div class="muted" style="margin-top:2px;">${escapeHtml(f.detail)}</div></td>
                  <td>${escapeHtml(f.impactPlain)}</td>
                  <td>${escapeHtml(f.recommendation)}</td>
                </tr>
              `;
            })
            .join("")}
        </tbody>
      </table>
    `
        : ""
    }
  `
    : `<p class="muted">Audit keamanan pasif belum tersedia untuk hasil scan versi ini.</p>`;

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>WebScope Report - ${escapeHtml(report.hostname)}</title>
  <style>
    @page {
      size: A4;
      margin: 16mm 14mm 18mm 14mm;
    }
    * {
      box-sizing: border-box;
    }
    body {
      margin: 0;
      font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, Arial, sans-serif;
      font-size: 11px;
      line-height: 1.48;
      color: #0f172a;
      background: #ffffff;
    }
    .header-banner {
      border: 1px solid #cbd5e1;
      border-top: 4px solid #0284c7;
      border-radius: 10px;
      padding: 16px 18px;
      background: #f8fafc;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
    }
    .brand {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #0284c7;
    }
    h1 {
      margin: 4px 0 4px 0;
      font-size: 18px;
      line-height: 1.25;
      color: #0f172a;
      word-break: break-all;
    }
    .meta-line {
      font-size: 10px;
      color: #475569;
    }
    .scores {
      display: flex;
      gap: 10px;
      flex-shrink: 0;
    }
    .score-card {
      width: 74px;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      background: #ffffff;
      padding: 8px 6px;
      text-align: center;
    }
    .score-num {
      font-size: 22px;
      font-weight: 800;
      line-height: 1.1;
    }
    .score-lbl {
      margin-top: 2px;
      font-size: 9px;
      font-weight: 700;
      text-transform: uppercase;
      color: #64748b;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-top: 12px;
    }
    .kpi-card {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 10px 12px;
      background: #ffffff;
    }
    .kpi-title {
      font-size: 9.5px;
      text-transform: uppercase;
      font-weight: 700;
      color: #64748b;
    }
    .kpi-val {
      margin-top: 4px;
      font-size: 15px;
      font-weight: 800;
      color: #0f172a;
    }
    .kpi-sub {
      margin-top: 2px;
      font-size: 9.5px;
      color: #64748b;
    }
    .section {
      margin-top: 16px;
    }
    .avoid-break {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    h2 {
      margin: 0 0 8px 0;
      padding-bottom: 4px;
      border-bottom: 1.5px solid #e2e8f0;
      font-size: 13px;
      font-weight: 700;
      color: #0f172a;
    }
    .badge {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 999px;
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.03em;
    }
    .badge-wp { background: #e0e7ff; color: #3730a3; }
    .badge-critical { background: #ffe4e6; color: #be123c; }
    .badge-warning { background: #fef3c7; color: #b45309; }
    .badge-good { background: #d1fae5; color: #047857; }
    .badge-info { background: #e0f2fe; color: #0369a1; }
    .chip {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 4px;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      font-size: 9.5px;
      color: #334155;
      margin: 1px 2px 1px 0;
    }
    .wp-box {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 10px 12px;
      margin-bottom: 10px;
      background: #f8fafc;
    }
    .wp-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      font-size: 10.5px;
    }
    .wp-plugins {
      margin-top: 8px;
      font-size: 10px;
    }
    .signal-list {
      margin: 6px 0 0 16px;
      padding: 0;
      font-size: 10px;
      color: #475569;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 6px;
      font-size: 10px;
    }
    th, td {
      border: 1px solid #e2e8f0;
      padding: 6px 8px;
      text-align: left;
      vertical-align: top;
    }
    th {
      background: #f1f5f9;
      font-weight: 700;
      color: #334155;
      font-size: 9.5px;
      text-transform: uppercase;
    }
    tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .mono-tag {
      display: inline-block;
      font-family: Consolas, monospace;
      font-size: 9px;
      background: #e2e8f0;
      padding: 1px 4px;
      border-radius: 3px;
      margin-right: 4px;
    }
    .mono-cell {
      font-family: Consolas, monospace;
      font-size: 9px;
      word-break: break-all;
      color: #334155;
    }
    .insight-item {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 9px 11px;
      margin-bottom: 7px;
      background: #ffffff;
      break-inside: avoid;
    }
    .insight-top {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 11px;
    }
    .insight-desc {
      margin: 4px 0 2px 0;
      font-size: 10px;
      color: #334155;
    }
    .insight-rec {
      margin: 0;
      font-size: 10px;
      color: #0369a1;
    }
    .profile-box {
      border: 1px solid #bae6fd;
      background: #f0f9ff;
      border-radius: 8px;
      padding: 11px 13px;
    }
    .profile-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 10px;
    }
    .profile-summary {
      margin: 6px 0 0 0;
      font-size: 11px;
      color: #0f172a;
      line-height: 1.5;
    }
    .profile-signals {
      margin-top: 7px;
    }
    .ai-box {
      border: 1px solid #ddd6fe;
      background: #f5f3ff;
      border-radius: 8px;
      padding: 10px 12px;
      font-size: 10.5px;
      color: #1e1b4b;
    }
    .perf-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
    }
    .perf-cell {
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 7px 9px;
      background: #f8fafc;
    }
    .perf-lbl {
      font-size: 9px;
      color: #64748b;
    }
    .perf-val {
      margin-top: 2px;
      font-size: 12.5px;
      font-weight: 700;
      color: #0f172a;
    }
    .screenshot-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 10px;
    }
    .screenshot-card {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 8px;
      background: #f8fafc;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .screenshot-card-wide {
      grid-column: 1 / -1;
    }
    .screenshot-cap {
      font-size: 9.5px;
      margin-bottom: 6px;
      color: #0f172a;
    }
    .screenshot-frame {
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      overflow: hidden;
      background: #0f172a;
    }
    .screenshot-frame img {
      display: block;
      width: 100%;
      max-height: 220px;
      object-fit: cover;
      object-position: top;
    }
    .screenshot-frame-full img {
      max-height: 460px;
      object-fit: contain;
      background: #0f172a;
    }
    .muted { color: #64748b; }
    .ok-text { color: #047857; font-weight: 600; font-size: 10.5px; }
    .error-list {
      margin: 4px 0 0 16px;
      padding: 0;
      color: #be123c;
    }
  </style>
</head>
<body>
  <header class="header-banner">
    <div>
      <div class="brand">WebScope Analyzer • Website Audit Report</div>
      <h1>${escapeHtml(report.finalUrl)}</h1>
      <div class="meta-line">
        Waktu Audit: ${escapeHtml(scannedAt)} •
        HTTP Status: ${escapeHtml(report.httpStatus ?? "-")} •
        Durasi Scan: ${escapeHtml(formatMs(report.durationMs))}
      </div>
    </div>
    <div class="scores">
      <div class="score-card">
        <div class="score-num" style="color:${report.status === "blocked" ? "#d97706" : scoreColorHex(healthScore)}">${report.status === "blocked" ? "N/A" : healthScore}</div>
        <div class="score-lbl">Health</div>
      </div>
      <div class="score-card">
        <div class="score-num" style="color:${report.status === "blocked" ? "#d97706" : scoreColorHex(perfScore)}">${report.status === "blocked" ? "N/A" : perfScore}</div>
        <div class="score-lbl">Speed</div>
      </div>
    </div>
  </header>

  ${
    report.status === "blocked" && report.blockedByChallenge
      ? `
    <section class="section avoid-break">
      <div class="insight-item" style="border-color:#fcd34d;background:#fffbeb;">
        <div class="insight-top">
          <span class="badge badge-warning">DIBLOKIR ANTI-BOT (${escapeHtml(report.blockedByChallenge.provider)})</span>
          <strong>Audit dihentikan pada layar verifikasi keamanan</strong>
        </div>
        <p class="insight-desc">${escapeHtml(report.blockedByChallenge.reason)}${report.blockedByChallenge.rayId ? ` (Ray ID: ${escapeHtml(report.blockedByChallenge.rayId)})` : ""}</p>
        <p class="insight-rec">Skor performa dan audit tombol sengaja tidak dihitung agar halaman verifikasi keamanan tidak dianggap sebagai website asli.</p>
      </div>
    </section>
  `
      : ""
  }

  <div class="kpi-grid">
    <div class="kpi-card">
      <div class="kpi-title">Platform / Arsitektur</div>
      <div class="kpi-val" style="font-size:12px">${escapeHtml(formatArchitectureLabel(report.wordPress, report.technologies))}</div>
      <div class="kpi-sub">${report.technologies.length} teknologi terdeteksi</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-title">Waktu Loading</div>
      <div class="kpi-val">${escapeHtml(formatMs(report.performance?.loadTimeMs))}</div>
      <div class="kpi-sub">TTFB ${escapeHtml(formatMs(report.performance?.ttfbMs))}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-title">Button Bermasalah</div>
      <div class="kpi-val" style="color:${(report.buttonAudit?.unclickableCount ?? 0) > 0 ? "#e11d48" : "#059669"}">
        ${report.buttonAudit?.unclickableCount ?? 0} / ${report.buttonAudit?.totalScanned ?? 0}
      </div>
      <div class="kpi-sub">${report.buttonAudit?.clickableCount ?? 0} tombol normal</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-title">Broken Links &amp; JS Error</div>
      <div class="kpi-val">${brokenLinks.length + jsErrors.length}</div>
      <div class="kpi-sub">${brokenLinks.length} link mati • ${jsErrors.length} JS error</div>
    </div>
  </div>

  ${clientOverviewSection}

  ${classificationSection}

  ${screenshotSection}

  ${remediationsSection}

  ${aiSummarySection}

  <section class="section" style="margin-top:22px;border-top:2px dashed #cbd5e1;padding-top:14px;">
    <div style="font-size:9.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#64748b;margin-bottom:6px;">
      Lampiran Teknis (Untuk Tim IT / Developer)
    </div>
    <h2>Rekomendasi &amp; Hasil Screening Otomatis</h2>
    ${insightCards}
  </section>

  <section class="section">
    <h2>Deteksi WordPress &amp; Tech Stack</h2>
    ${wpSection}
    <table>
      <thead>
        <tr>
          <th style="width:22%">Teknologi</th>
          <th style="width:18%">Kategori</th>
          <th style="width:12%">Akurasi</th>
          <th>Bukti Deteksi</th>
        </tr>
      </thead>
      <tbody>
        ${techRows}
      </tbody>
    </table>
  </section>

  <section class="section avoid-break">
    <h2>Metrik Kecepatan &amp; Core Web Vitals</h2>
    <div class="perf-grid">
      <div class="perf-cell"><div class="perf-lbl">TTFB</div><div class="perf-val">${escapeHtml(formatMs(report.performance?.ttfbMs))}</div></div>
      <div class="perf-cell"><div class="perf-lbl">DOM Loaded</div><div class="perf-val">${escapeHtml(formatMs(report.performance?.domContentLoadedMs))}</div></div>
      <div class="perf-cell"><div class="perf-lbl">Full Load</div><div class="perf-val">${escapeHtml(formatMs(report.performance?.loadTimeMs))}</div></div>
      <div class="perf-cell"><div class="perf-lbl">FCP</div><div class="perf-val">${escapeHtml(formatMs(report.performance?.fcpMs))}</div></div>
      <div class="perf-cell"><div class="perf-lbl">LCP</div><div class="perf-val">${escapeHtml(formatMs(report.performance?.lcpMs))}</div></div>
      <div class="perf-cell"><div class="perf-lbl">CLS</div><div class="perf-val">${report.performance?.cls !== null && report.performance?.cls !== undefined ? escapeHtml(report.performance.cls) : "—"}</div></div>
      <div class="perf-cell"><div class="perf-lbl">Total Requests</div><div class="perf-val">${escapeHtml(report.performance?.totalRequests ?? 0)} req</div></div>
      <div class="perf-cell"><div class="perf-lbl">Payload Size</div><div class="perf-val">${escapeHtml((report.performance?.totalTransferKb ?? 0).toLocaleString("id-ID"))} KB</div></div>
    </div>
  </section>

  <section class="section">
    <h2>Berat Website &amp; Konsumsi Kuota</h2>
    ${weightAuditHtml}
  </section>

  <section class="section">
    <h2>Audit Kerentanan &amp; Keamanan Pasif</h2>
    ${securityAuditHtml}
  </section>

  <section class="section">
    <h2>Audit Tombol &amp; Elemen Interaktif (${buttonIssues.length} Bermasalah)</h2>
    <table>
      <thead>
        <tr>
          <th style="width:24%">Elemen</th>
          <th style="width:17%">Masalah</th>
          <th style="width:29%">Penyebab</th>
          <th style="width:30%">CSS Selector</th>
        </tr>
      </thead>
      <tbody>
        ${buttonRows}
      </tbody>
    </table>
  </section>

  <section class="section avoid-break">
    <h2>Audit Tautan (Broken Links)</h2>
    ${brokenLinksHtml}
  </section>

  ${
    report.seo
      ? `
    <section class="section avoid-break">
      <h2>SEO &amp; Aksesibilitas Dasar</h2>
      <table>
        <tbody>
          <tr><th style="width:24%">Page Title</th><td>${escapeHtml(report.seo.title || "(Kosong)")}</td></tr>
          <tr><th>Meta Description</th><td>${escapeHtml(report.seo.metaDescription || "(Tidak ditemukan)")}</td></tr>
          <tr><th>H1 / Viewport / Canonical</th><td>H1: ${report.seo.h1Count} • Viewport: ${report.seo.hasViewportMeta ? "Ada" : "Tidak Ada"} • Canonical: ${report.seo.hasCanonical ? "Ada" : "Tidak Ada"} • Lang: ${escapeHtml(report.seo.lang || "-")}</td></tr>
          <tr><th>Gambar Tanpa Alt</th><td>${report.seo.imagesWithoutAlt} dari ${report.seo.imagesTotal} gambar</td></tr>
        </tbody>
      </table>
    </section>
  `
      : ""
  }

  <section class="section avoid-break">
    <h2>Console &amp; Runtime JavaScript Errors</h2>
    ${jsErrorHtml}
  </section>

  ${bottomPlainSummarySection}
</body>
</html>`;
}
