"use client";

import { useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  HardDrive,
  Info,
  Link2Off,
  Loader2,
  Maximize2,
  MousePointerClick,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Wrench,
  X,
  XCircle,
} from "lucide-react";
import { ScoreRing } from "@/components/ScoreRing";
import { explainScanFailure } from "@/lib/scan-failure-explainer";
import { deriveClientSummaryFromReport } from "@/lib/site-classifier";
import { formatArchitectureLabel } from "@/lib/tech-detector";
import type { ButtonIssueType, ScanReport, ScanStage } from "@/types/scan";

interface ReportViewProps {
  report: ScanReport;
  historyForHost: ScanReport[];
  onRescan: (url: string) => void;
  isSubmitting: boolean;
}

type ReportTab = "overview" | "tech" | "buttons" | "performance" | "security_weight" | "links_seo";

const STAGE_ORDER: Array<{ key: ScanStage; label: string }> = [
  { key: "validating", label: "Validasi URL & DNS" },
  { key: "loading_page", label: "Buka Halaman" },
  { key: "detecting_tech", label: "Screening Tech Stack" },
  { key: "measuring_performance", label: "Ukur Loading & Vitals" },
  { key: "auditing_buttons", label: "Audit Tombol Interaktif" },
  { key: "checking_links", label: "Cek Broken Links" },
  { key: "generating_insights", label: "Susun Insight & Skor" },
];

const ISSUE_LABELS: Record<ButtonIssueType, string> = {
  disabled: "Disabled",
  pointer_events_none: "pointer-events: none",
  hidden_or_zero_size: "Hidden / Zero Size",
  obstructed_by_overlay: "Tertutup Elemen Lain",
  dead_href_or_no_action: "Dead Link (# / Kosong)",
  offscreen_unreachable: "Di Luar Viewport",
};

function formatMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return "—";
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)} dtk`;
  return `${ms} ms`;
}

export function ReportView({
  report,
  historyForHost,
  onRescan,
  isSubmitting,
}: ReportViewProps) {
  const [activeTab, setActiveTab] = useState<ReportTab>("overview");
  const [copiedSelector, setCopiedSelector] = useState<string | null>(null);
  const [issueFilter, setIssueFilter] = useState<ButtonIssueType | "all">("all");
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const galleryShots =
    report.screenshots && report.screenshots.length > 0
      ? report.screenshots
      : report.screenshotUrl
        ? [
            {
              id: "main",
              label: "Preview Halaman",
              description: "Tangkapan layar viewport 1280×800 saat audit.",
              url: report.screenshotUrl,
            },
          ]
        : [];

  const highlightShotIdx = galleryShots.findIndex((s) => s.id === "buttons-full");
  const focusShotIdx = galleryShots.findIndex((s) => s.id === "buttons-focus");
  const archLabel = formatArchitectureLabel(report.wordPress, report.technologies);
  const clientSummary = deriveClientSummaryFromReport(report);

  const handleDownloadPdf = async () => {
    setPdfError(null);
    setIsDownloadingPdf(true);
    try {
      const res = await fetch(`/api/scans/${report.id}/pdf`);
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? "Gagal mengunduh PDF report.");
      }

      const blob = await res.blob();
      const disposition = res.headers.get("content-disposition") ?? "";
      const filenameMatch = disposition.match(/filename="([^"]+)"/);
      const filename = filenameMatch?.[1] ?? `webscope-report-${report.hostname}.pdf`;

      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : "Gagal mengunduh PDF report.");
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const copySelector = async (selector: string) => {
    try {
      await navigator.clipboard.writeText(selector);
      setCopiedSelector(selector);
      setTimeout(() => setCopiedSelector(null), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  if (report.status === "queued" || report.status === "running") {
    const activeIdx = STAGE_ORDER.findIndex((s) => s.key === report.stage);
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-sky-500/15 px-3 py-1 text-xs font-medium text-sky-300">
              <span className="h-2 w-2 animate-pulse rounded-full bg-sky-400" />
              Sedang Menganalisis
            </span>
            <h2 className="mt-2 text-lg font-semibold text-white">{report.url}</h2>
            <p className="text-sm text-slate-400">{report.stageMessage}</p>
          </div>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {STAGE_ORDER.map((step, idx) => {
            const isDone = activeIdx > idx;
            const isCurrent = activeIdx === idx;
            return (
              <div
                key={step.key}
                className={`rounded-xl border p-3 text-xs transition-all ${
                  isDone
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    : isCurrent
                      ? "border-sky-500/40 bg-sky-500/15 text-sky-200 ring-1 ring-sky-500/30"
                      : "border-slate-800 bg-slate-950/50 text-slate-500"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium">
                    {idx + 1}. {step.label}
                  </span>
                  {isDone ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  ) : isCurrent ? (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin text-sky-400" />
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (report.status === "blocked") {
    const challenge = report.blockedByChallenge;
    return (
      <div className="space-y-5">
        <div className="rounded-2xl border border-amber-500/35 bg-amber-950/20 p-6 shadow-xl">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-amber-400" />
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-amber-500/20 px-3 py-0.5 text-xs font-semibold text-amber-300">
                    Diblokir Proteksi Anti-Bot ({challenge?.provider ?? "Security Gate"})
                  </span>
                  {challenge?.rayId ? (
                    <span className="rounded-full bg-slate-800 px-2.5 py-0.5 font-mono text-[11px] text-slate-300">
                      Ray ID: {challenge.rayId}
                    </span>
                  ) : null}
                </div>
                <h2 className="text-lg font-bold text-white">{report.finalUrl}</h2>
                <p className="text-sm text-amber-100/90">
                  {challenge?.reason ??
                    "Website menampilkan halaman verifikasi keamanan sehingga konten asli tidak dapat diaudit oleh crawler."}
                </p>
                <p className="text-xs text-slate-400">
                  Audit dihentikan agar skor Health, Speed, dan tombol dari halaman verifikasi tidak
                  terhitung sebagai skor website asli.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleDownloadPdf()}
                disabled={isDownloadingPdf}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                {isDownloadingPdf ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                {isDownloadingPdf ? "Membuat PDF..." : "Unduh PDF"}
              </button>
              <button
                type="button"
                onClick={() => onRescan(report.url)}
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500/20 px-4 py-2.5 text-xs font-semibold text-amber-100 hover:bg-amber-500/30 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isSubmitting ? "animate-spin" : ""}`} />
                Re-scan
              </button>
            </div>
          </div>

          {pdfError ? (
            <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-300">
              {pdfError}
            </div>
          ) : null}
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Wrench className="h-4 w-4 text-amber-400" />
              Cara Mengatasi Agar Website Bisa Diaudit
            </h3>
            <ul className="space-y-2 text-xs text-slate-300 list-disc pl-4">
              <li>
                <strong>Jika ini website milikmu sendiri:</strong> masuk ke dashboard{" "}
                <strong>{challenge?.provider ?? "Cloudflare / WAF"}</strong>, lalu tambahkan
                whitelist IP server atau nonaktifkan sementara <em>Bot Fight Mode / Turnstile</em>{" "}
                selama proses audit.
              </li>
              <li>
                <strong>Jika bukan website milikmu:</strong> sistem secara sadar tidak mem-bypass
                verifikasi manusia/CAPTCHA. Kamu bisa mengauditnya langsung di browser setelah
                menyelesaikan verifikasi secara manual.
              </li>
            </ul>

            {report.technologies.length > 0 && (
              <div className="border-t border-slate-800 pt-3">
                <div className="text-xs font-semibold text-slate-300">
                  Infrastruktur Terdeteksi dari HTTP Header:
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {report.technologies.map((t, i) => (
                    <span
                      key={i}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-sky-300"
                    >
                      {t.name} — <span className="text-slate-400">{t.evidence}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <h3 className="text-sm font-semibold text-white">Bukti Halaman yang Ditampilkan</h3>
            {report.screenshotUrl ? (
              <div className="mt-3 overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={report.screenshotUrl}
                  alt={`Security gate ${report.hostname}`}
                  className="w-full object-cover"
                />
              </div>
            ) : (
              <div className="mt-3 flex h-48 items-center justify-center rounded-xl border border-dashed border-slate-800 text-xs text-slate-500">
                Screenshot tidak tersedia
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (report.status === "failed") {
    const failureInfo = explainScanFailure(report.error, report.url);
    return (
      <div className="space-y-5">
        <div className="cyber-panel cyber-crosshair border-rose-500/50 p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex items-start gap-3">
              <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-rose-400" />
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-tech bg-rose-600 px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">
                    {failureInfo.categoryLabel}
                  </span>
                  <span className="font-mono-tech border border-zinc-700 bg-[#090b0d] px-2.5 py-0.5 text-[10px] text-zinc-300">
                    {new Date(report.completedAt ?? report.createdAt).toLocaleString("id-ID")}
                  </span>
                </div>
                <h2 className="font-mono-tech text-lg font-bold text-white">{report.url}</h2>
                <p className="text-sm font-semibold text-rose-300">{failureInfo.headline}</p>
              </div>
            </div>

            <div className="font-mono-tech flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleDownloadPdf()}
                disabled={isDownloadingPdf}
                className="inline-flex items-center gap-2 bg-[#d8ff00] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-black transition hover:bg-[#e4ff4d] disabled:opacity-50"
              >
                {isDownloadingPdf ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                {isDownloadingPdf ? "MEMBUAT PDF..." : "UNDUH PDF ↗"}
              </button>
              <a
                href={`/api/scans/${report.id}/pdf?preview=1`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 border border-[#2a2f35] bg-[#090b0d] px-3.5 py-2.5 text-xs font-semibold uppercase text-zinc-200 transition hover:border-zinc-500 hover:text-white"
              >
                <FileText className="h-3.5 w-3.5 text-zinc-400" />
                PREVIEW PDF
              </a>
              <button
                type="button"
                onClick={() => onRescan(report.url)}
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 border border-[#2a2f35] bg-[#090b0d] px-3.5 py-2.5 text-xs font-semibold uppercase text-zinc-200 transition hover:border-[#d8ff00] hover:text-[#d8ff00] disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isSubmitting ? "animate-spin" : ""}`} />
                COBA SCAN ULANG
              </button>
            </div>
          </div>

          {pdfError ? (
            <div className="font-mono-tech mt-3 border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs text-rose-300">
              [ERR] {pdfError}
            </div>
          ) : null}
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <div className="cyber-panel cyber-crosshair space-y-3 p-5">
            <div className="font-mono-tech text-xs font-bold uppercase tracking-wider text-white">
              {"//"} 01 PENJELASAN KENDALA &amp; DAMPAK LAYANAN
            </div>
            <p className="text-xs leading-relaxed text-zinc-200">{failureInfo.plainExplanation}</p>
            <div className="border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs leading-relaxed text-rose-200">
              <strong className="font-mono-tech uppercase">Dampak Layanan: </strong>
              {failureInfo.impactPlain}
            </div>
            <div className="cyber-subcard p-3">
              <div className="font-mono-tech text-[10px] font-bold uppercase text-zinc-400">
                Log Teknis Pemeriksaan:
              </div>
              <div className="mt-1 font-mono text-[11px] break-words text-zinc-300">
                {failureInfo.cleanTechnicalError}
              </div>
            </div>
          </div>

          <div className="cyber-panel cyber-crosshair space-y-3 p-5">
            <div className="font-mono-tech flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white">
              <Wrench className="h-4 w-4 text-[#d8ff00]" />
              {"//"} 02 LANGKAH PENANGANAN TIM IT / HOSTING
            </div>
            <ul className="space-y-2.5 text-xs text-zinc-200">
              {failureInfo.recommendations.map((rec, idx) => (
                <li key={idx} className="cyber-subcard flex gap-2.5 p-3">
                  <span className="font-mono-tech font-bold text-[#d8ff00]">
                    [{String(idx + 1).padStart(2, "0")}]
                  </span>
                  <span className="leading-relaxed">{rec}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    );
  }

  const buttonIssues = report.buttonAudit?.issues ?? [];
  const filteredButtonIssues =
    issueFilter === "all"
      ? buttonIssues
      : buttonIssues.filter((item) => item.issueType === issueFilter);

  const tabs: Array<{ id: ReportTab; label: string; badge?: string | number }> = [
    { id: "overview", label: "Ringkasan & Insight", badge: report.insights.length },
    { id: "tech", label: "Tech Stack & WP", badge: report.technologies.length },
    {
      id: "buttons",
      label: "Audit Tombol",
      badge: report.buttonAudit?.unclickableCount ?? 0,
    },
    { id: "performance", label: "Loading & Speed" },
    {
      id: "security_weight",
      label: "Keamanan & Berat Web",
      badge: report.securityAudit ? `${report.securityAudit.score}` : undefined,
    },
    {
      id: "links_seo",
      label: "Link, SEO & Console",
      badge:
        (report.linkAudit?.brokenCount ?? 0) +
        report.consoleErrors.length +
        report.pageErrors.length,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Top URL Banner Card */}
      <div className="cyber-panel cyber-crosshair p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex items-center gap-2">
              <span className="font-mono-tech text-xs font-semibold text-zinc-400">
                {"//"} TARGET:
              </span>
              <a
                href={report.finalUrl}
                target="_blank"
                rel="noreferrer"
                className="font-mono-tech truncate text-base font-bold tracking-tight text-white hover:text-[#d8ff00] sm:text-lg"
              >
                {report.finalUrl}
              </a>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
            </div>

            <div className="font-mono-tech flex flex-wrap items-center gap-2 text-[10px]">
              <span
                className={`inline-flex items-center gap-1.5 border px-2.5 py-1 font-semibold uppercase ${
                  report.wordPress.isWordPress
                    ? "border-zinc-700 bg-[#090b0d] text-zinc-200"
                    : "border-[#d8ff00]/40 bg-[#d8ff00]/10 text-[#d8ff00]"
                }`}
              >
                [ {report.wordPress.isWordPress ? "CMS" : "STACK"}: {archLabel.toUpperCase()} ]
              </span>

              {report.classification ? (
                <span className="inline-flex items-center gap-1.5 border border-zinc-700 bg-[#090b0d] px-2.5 py-1 font-semibold uppercase text-zinc-200">
                  [ CAT: {report.classification.siteType.toUpperCase()} ]
                </span>
              ) : null}

              {report.httpStatus ? (
                <span className="border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 font-semibold uppercase text-emerald-300">
                  [ STATUS: HTTP {report.httpStatus} ]
                </span>
              ) : null}
            </div>

            <p className="font-mono-tech text-[11px] text-zinc-400">
              SCAN_TIME: {new Date(report.completedAt ?? report.createdAt).toLocaleString("id-ID")}
              {"  •  "}DURASI: {formatMs(report.durationMs)}
              {historyForHost.length > 1
                ? `  •  TRACKING: ${historyForHost.length} RUNS`
                : ""}
            </p>
          </div>

          <div className="font-mono-tech flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleDownloadPdf()}
              disabled={isDownloadingPdf}
              className="inline-flex items-center gap-2 bg-[#d8ff00] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-black transition hover:bg-[#e4ff4d] disabled:opacity-50"
            >
              {isDownloadingPdf ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              {isDownloadingPdf ? "MEMBUAT PDF..." : "UNDUH PDF ↗"}
            </button>
            <a
              href={`/api/scans/${report.id}/pdf?preview=1`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 border border-[#2a2f35] bg-[#090b0d] px-3.5 py-2.5 text-xs font-semibold uppercase text-zinc-200 transition hover:border-zinc-500 hover:text-white"
            >
              <FileText className="h-3.5 w-3.5 text-zinc-400" />
              PREVIEW PDF
            </a>
            <button
              type="button"
              onClick={() => onRescan(report.finalUrl)}
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 border border-[#2a2f35] bg-[#090b0d] px-3.5 py-2.5 text-xs font-semibold uppercase text-zinc-200 transition hover:border-[#d8ff00]/60 hover:text-[#d8ff00] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSubmitting ? "animate-spin" : ""}`} />
              RE-SCAN
            </button>
          </div>
        </div>

        {pdfError ? (
          <div className="font-mono-tech mt-3 border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs text-rose-300">
            [ERR] {pdfError}
          </div>
        ) : null}
      </div>

      {/* Score Rings + 4 Numbered KPI Cards Row */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-stretch">
        <div className="cyber-panel flex items-center justify-around gap-6 px-6 py-4 xl:shrink-0">
          <ScoreRing
            score={report.healthScore ?? 0}
            label="Health"
            sublabel={
              (report.healthScore ?? 0) >= 80
                ? "Good Health"
                : (report.healthScore ?? 0) >= 55
                  ? "Fair Health"
                  : "Needs Attention"
            }
          />
          <ScoreRing
            score={report.performance?.performanceScore ?? 0}
            label="Speed"
            sublabel={
              (report.performance?.performanceScore ?? 0) >= 80
                ? "Fast Load"
                : (report.performance?.performanceScore ?? 0) >= 55
                  ? "Moderate Speed"
                  : "Poor Performance"
            }
          />
        </div>

        <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="cyber-panel flex flex-col justify-between p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-mono-tech text-[10px] text-zinc-500">/01</div>
                <div className="font-mono-tech text-[11px] font-bold uppercase tracking-wider text-zinc-200">
                  LOADING TIME
                </div>
              </div>
              <Clock className="h-3.5 w-3.5 text-zinc-500" />
            </div>
            <div className="mt-3">
              <div className="font-mono-tech text-2xl font-bold tracking-tight text-white">
                {formatMs(report.performance?.loadTimeMs)}
                {report.performance?.partialLoadTimedOut ? "+" : ""}
              </div>
              <div className="font-mono-tech mt-1 text-[11px] text-zinc-400">
                TTFB: {formatMs(report.performance?.ttfbMs)}
              </div>
              {report.performance?.partialLoadTimedOut ? (
                <div className="font-mono-tech mt-2 inline-flex items-center gap-1 border border-rose-500/60 bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-rose-300">
                  <AlertTriangle className="h-3 w-3" /> LAG / PARTIAL LOAD
                </div>
              ) : (report.performance?.loadTimeMs ?? 0) > 3000 ? (
                <div className="font-mono-tech mt-2 inline-flex items-center gap-1 border border-amber-500/50 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-300">
                  <AlertTriangle className="h-3 w-3" /> NEEDS ATTENTION
                </div>
              ) : null}
            </div>
          </div>

          <div className="cyber-panel flex flex-col justify-between p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-mono-tech text-[10px] text-zinc-500">/02</div>
                <div className="font-mono-tech text-[11px] font-bold uppercase tracking-wider text-zinc-200">
                  TOMBOL TIDAK RESPONSIF
                </div>
              </div>
              <MousePointerClick className="h-3.5 w-3.5 text-zinc-500" />
            </div>
            <div className="mt-3">
              <div className="font-mono-tech text-2xl font-bold tracking-tight">
                <span
                  className={
                    (report.buttonAudit?.unclickableCount ?? 0) > 0
                      ? "text-rose-400"
                      : "text-[#d8ff00]"
                  }
                >
                  {report.buttonAudit?.unclickableCount ?? 0}
                </span>
                <span className="text-sm font-normal text-zinc-400">
                  {" "}
                  / {report.buttonAudit?.totalScanned ?? 0}
                </span>
              </div>
              <div className="font-mono-tech mt-1 text-[11px] text-zinc-400">
                {report.buttonAudit?.clickableCount ?? 0} tombol normal
              </div>
            </div>
          </div>

          <div className="cyber-panel flex flex-col justify-between p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-mono-tech text-[10px] text-zinc-500">/03</div>
                <div className="font-mono-tech text-[11px] font-bold uppercase tracking-wider text-zinc-200">
                  TECH TERDETEKSI
                </div>
              </div>
              <Wrench className="h-3.5 w-3.5 text-zinc-500" />
            </div>
            <div className="mt-3">
              <div className="font-mono-tech text-2xl font-bold tracking-tight text-white">
                {report.technologies.length}
              </div>
              <div className="font-mono-tech mt-1 truncate text-[11px] text-zinc-400">
                {report.technologies
                  .slice(0, 3)
                  .map((t) => t.name)
                  .join(", ") || "Plain HTML"}
              </div>
            </div>
          </div>

          <div className="cyber-panel flex flex-col justify-between p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-mono-tech text-[10px] text-zinc-500">/04</div>
                <div className="font-mono-tech text-[11px] font-bold uppercase tracking-wider text-zinc-200">
                  BROKEN LINKS &amp; JS
                </div>
              </div>
              <Link2Off className="h-3.5 w-3.5 text-zinc-500" />
            </div>
            <div className="mt-3">
              <div className="font-mono-tech text-2xl font-bold tracking-tight text-white">
                {(report.linkAudit?.brokenCount ?? 0) +
                  report.consoleErrors.length +
                  report.pageErrors.length}
              </div>
              <div className="font-mono-tech mt-1 text-[11px] text-zinc-400">
                {report.linkAudit?.brokenCount ?? 0} link mati •{" "}
                {report.consoleErrors.length + report.pageErrors.length} error JS
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bracketed Tactical Underline Tabs */}
      <div className="font-mono-tech flex flex-wrap items-center gap-1 border-b border-[#24282d]">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-[11px] font-bold uppercase tracking-wider transition ${
                isActive
                  ? "border-[#d8ff00] text-[#d8ff00]"
                  : "border-transparent text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <span>
                [ {tab.label}
                {tab.badge !== undefined ? ` [${tab.badge}]` : ""} ]
              </span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeTab === "overview" && (
        <div className="space-y-5">
          {report.securityAudit?.compromiseIndicators?.detected ? (
            <div className="cyber-panel border-rose-500/70 bg-rose-500/10 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-mono-tech flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-300">
                  <ShieldAlert className="h-4 w-4 text-rose-400" />
                  <span>
                    PERINGATAN DARURAT KEAMANAN:{" "}
                    {report.securityAudit.compromiseIndicators.category}
                  </span>
                </div>
                <span className="font-mono-tech bg-rose-600 px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">
                  INDIKASI PENYUSUPAN
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-zinc-100">
                {report.securityAudit.compromiseIndicators.summaryPlain}
              </p>
              <div className="font-mono-tech mt-2.5 flex flex-wrap gap-1.5">
                {report.securityAudit.compromiseIndicators.evidence.map((ev, i) => (
                  <span
                    key={i}
                    className="border border-rose-500/40 bg-rose-500/20 px-2 py-0.5 text-[10px] text-rose-200"
                  >
                    {ev}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {/* Top Wide Row: Plain Client Report + Site Profile (Left 8 cols) & Screenshot Gallery (Right 4 cols) */}
          <div className="grid gap-5 xl:grid-cols-12 xl:items-start">
            <div className="space-y-4 xl:col-span-8">
              {/* Client-Friendly Plain-Indonesian Executive Summary */}
              <div className="cyber-panel cyber-crosshair p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#24282d] pb-3">
                  <div className="font-mono-tech text-xs font-bold uppercase tracking-wider text-white">
                    {"//"} 01 RINGKASAN EKSEKUTIF
                  </div>
                  <span
                    className={`font-mono-tech px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                      clientSummary.healthLevel === "danger"
                        ? "bg-rose-600 text-white"
                        : clientSummary.healthLevel === "warning"
                          ? "bg-amber-500 text-black"
                          : "bg-[#d8ff00] text-black"
                    }`}
                  >
                    {clientSummary.healthHeadline}
                  </span>
                </div>

                {/* Health Risk / Danger Box */}
                <div
                  className={`mt-3.5 border p-3.5 ${
                    clientSummary.healthLevel === "danger"
                      ? "border-rose-500/50 bg-rose-500/10 text-rose-200"
                      : clientSummary.healthLevel === "warning"
                        ? "border-amber-500/50 bg-amber-500/10 text-amber-200"
                        : "border-[#d8ff00]/40 bg-[#d8ff00]/10 text-[#d8ff00]"
                  }`}
                >
                  <div className="font-mono-tech text-[11px] font-bold uppercase">
                    Dampak &amp; Risiko Kesehatan Website:
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-100">
                    {clientSummary.healthRiskDescription}
                  </p>
                </div>

                <div className="mt-4 grid gap-3 md:grid-cols-3">
                  <div className="cyber-subcard p-3.5">
                    <div className="font-mono-tech text-[10px] font-bold uppercase text-[#d8ff00]">
                      [ GAMBARAN WEB ]
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-zinc-200">
                      {clientSummary.websiteOverviewPlain}
                    </p>
                  </div>
                  <div className="cyber-subcard p-3.5">
                    <div className="font-mono-tech text-[10px] font-bold uppercase text-[#d8ff00]">
                      [ KECEPATAN &amp; LOGIN ]
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-zinc-200">
                      {clientSummary.speedPlain}
                    </p>
                  </div>
                  <div className="cyber-subcard p-3.5">
                    <div className="font-mono-tech text-[10px] font-bold uppercase text-[#d8ff00]">
                      [ KONDISI TOMBOL ]
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-zinc-200">
                      {clientSummary.buttonsPlain}
                    </p>
                  </div>
                </div>

                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  <div className="cyber-subcard p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tech text-[10px] font-bold uppercase text-[#d8ff00]">
                        [ BERAT WEBSITE &amp; KUOTA ]
                      </span>
                      {report.weightAudit ? (
                        <span
                          className={`font-mono-tech px-2 py-0.5 text-[10px] font-bold uppercase ${
                            report.weightAudit.level === "very_heavy"
                              ? "bg-rose-600/20 text-rose-300"
                              : report.weightAudit.level === "heavy"
                                ? "bg-amber-500/20 text-amber-300"
                                : report.weightAudit.level === "moderate"
                                  ? "bg-zinc-700/60 text-zinc-200"
                                  : "bg-[#d8ff00]/15 text-[#d8ff00]"
                          }`}
                        >
                          {report.weightAudit.levelLabel}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-zinc-200">
                      {clientSummary.weightPlain ??
                        (report.performance
                          ? `Total ukuran file halaman sekitar ${
                              report.performance.totalTransferKb >= 1024
                                ? `${(report.performance.totalTransferKb / 1024).toFixed(2)} MB`
                                : `${report.performance.totalTransferKb.toLocaleString("id-ID")} KB`
                            } (${report.performance.totalRequests} file). Klik Re-scan untuk rincian per kategori file.`
                          : "Data berat halaman belum tersedia pada hasil scan ini.")}
                    </p>
                  </div>

                  <div className="cyber-subcard p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tech text-[10px] font-bold uppercase text-[#d8ff00]">
                        [ KERENTANAN &amp; KEAMANAN ]
                      </span>
                      {report.securityAudit ? (
                        <span
                          className={`font-mono-tech px-2 py-0.5 text-[10px] font-bold uppercase ${
                            report.securityAudit.riskLevel === "high_risk"
                              ? "bg-rose-600/20 text-rose-300"
                              : report.securityAudit.riskLevel === "medium_risk"
                                ? "bg-amber-500/20 text-amber-300"
                                : "bg-[#d8ff00]/15 text-[#d8ff00]"
                          }`}
                        >
                          SKOR {report.securityAudit.score}/100
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-zinc-200">
                      {clientSummary.securityPlain ??
                        "Audit keamanan pasif belum tersedia pada riwayat scan lama ini. Klik Re-scan untuk memeriksa celah keamanan dasar."}
                    </p>
                  </div>
                </div>
              </div>

              {report.classification ? (
                <div className="cyber-panel cyber-crosshair p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-mono-tech flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white">
                      <span>{"//"} 02 PROFIL &amp; KATEGORI WEBSITE</span>
                    </div>
                    <span className="font-mono-tech bg-white px-2.5 py-0.5 text-[10px] font-bold uppercase text-black">
                      {report.classification.siteType}
                    </span>
                  </div>
                  <p className="font-mono-tech mt-3.5 text-xs leading-relaxed text-zinc-200">
                    {report.classification.summary}
                  </p>
                  {(report.classification.signals.length > 0 || report.technologies.length > 0) && (
                    <div className="mt-4 space-y-2.5">
                      {report.classification.signals.length > 0 && (
                        <div className="font-mono-tech text-[11px] text-zinc-400">
                          {report.classification.signals.join(" // ")}
                        </div>
                      )}
                      <div className="font-mono-tech flex flex-wrap gap-1.5">
                        {report.technologies.slice(0, 8).map((t, i) => (
                          <span
                            key={i}
                            className="border border-[#2b3036] bg-[#090b0d] px-2.5 py-1 text-[10px] font-semibold uppercase text-zinc-200"
                          >
                            {t.name}
                          </span>
                        ))}
                        {report.wordPress.theme ? (
                          <span className="border border-[#d8ff00]/40 bg-[#d8ff00]/10 px-2.5 py-1 text-[10px] font-semibold uppercase text-[#d8ff00]">
                            THEME: {report.wordPress.theme}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            {/* Right Column: Tactical Screenshot Gallery */}
            <div className="cyber-panel cyber-crosshair p-5 xl:col-span-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-mono-tech text-xs font-bold uppercase tracking-wider text-white">
                  {"//"} 03 SEMUA SCREENSHOT AUDIT ({galleryShots.length})
                </h3>
                {galleryShots.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setLightboxIndex(0)}
                    className="font-mono-tech text-[10px] font-semibold uppercase text-zinc-400 hover:text-[#d8ff00]"
                  >
                    [ KLIK UNTUK PERBESAR ]
                  </button>
                )}
              </div>
              {galleryShots.length > 0 ? (
                <div className="mt-3.5 space-y-3">
                  <div
                    onClick={() => setLightboxIndex(0)}
                    className="group relative cursor-pointer overflow-hidden border border-[#2a2f35] bg-black"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={galleryShots[0].url}
                      alt={galleryShots[0].label}
                      className="h-48 w-full object-cover object-top transition duration-300 group-hover:scale-[1.02]"
                    />
                    <span className="font-mono-tech absolute right-2 bottom-2 border border-zinc-700 bg-black/90 px-2.5 py-1 text-[10px] font-bold uppercase text-white">
                      +{galleryShots.length} IMAGES
                    </span>
                  </div>

                  {/* Full Interactive Shot List */}
                  <div className="space-y-1.5">
                    {galleryShots.map((shot, idx) => (
                      <button
                        key={shot.id}
                        type="button"
                        onClick={() => setLightboxIndex(idx)}
                        className="cyber-subcard flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition hover:border-[#d8ff00]/60"
                      >
                        <div className="min-w-0">
                          <div className="font-mono-tech truncate text-[11px] font-semibold uppercase text-white">
                            [{String(idx + 1).padStart(2, "0")}] {shot.label}
                          </div>
                          <div className="truncate text-[10px] text-zinc-400">
                            {shot.description}
                          </div>
                        </div>
                        <Maximize2 className="h-3.5 w-3.5 shrink-0 text-[#d8ff00]" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="font-mono-tech mt-3 flex h-48 items-center justify-center border border-dashed border-[#24282d] text-xs text-zinc-500">
                  [ NO SCREENSHOT AVAILABLE ]
                </div>
              )}
            </div>
          </div>

          {/* Full-Width Multi-Column Remediation Grid */}
          {report.remediations && report.remediations.length > 0 ? (
            <div className="cyber-panel cyber-crosshair p-5">
              <h3 className="font-mono-tech flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white">
                <Wrench className="h-4 w-4 text-[#d8ff00]" />
                {"//"} 04 REKOMENDASI PERBAIKAN PRIORITAS ({report.remediations.length})
              </h3>
              <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {report.remediations.map((rem, idx) => {
                  const prioBadge =
                    rem.priority === "high"
                      ? "bg-rose-600 text-white"
                      : rem.priority === "medium"
                        ? "bg-amber-500 text-black"
                        : "border border-zinc-600 text-zinc-200";
                  const prioText =
                    rem.priority === "high"
                      ? "PRIORITAS TINGGI"
                      : rem.priority === "medium"
                        ? "MENENGAH"
                        : "OPTIMASI";

                  return (
                    <div
                      key={idx}
                      className="cyber-subcard flex flex-col justify-between p-4"
                    >
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono-tech text-[11px] font-bold uppercase text-[#d8ff00]">
                            {rem.area}
                          </span>
                          <span className={`font-mono-tech px-2 py-0.5 text-[10px] font-bold uppercase ${prioBadge}`}>
                            {prioText}
                          </span>
                        </div>
                        <p className="mt-2 text-xs font-semibold text-white">{rem.issue}</p>
                        <p className="mt-1.5 text-xs text-zinc-300">
                          <span className="font-semibold text-[#d8ff00]">Perbaikan:</span> {rem.action}
                        </p>
                      </div>
                      <p className="mt-2 border-t border-[#1e2227] pt-2 text-[11px] text-zinc-400">
                        <span className="font-semibold text-zinc-300">Dampak:</span> {rem.impact}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {report.aiSummary ? (
            <div className="cyber-panel cyber-crosshair p-5">
              <div className="font-mono-tech flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#d8ff00]">
                <Sparkles className="h-4 w-4" />
                {"//"} RINGKASAN AI (GEMINI)
              </div>
              <div className="mt-2.5 whitespace-pre-line text-xs leading-relaxed text-zinc-200">
                {report.aiSummary}
              </div>
            </div>
          ) : null}

          {/* Full-Width Multi-Column Automated Screening Insights */}
          <div className="cyber-panel cyber-crosshair p-5">
            <h3 className="font-mono-tech flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white">
              <Activity className="h-4 w-4 text-[#d8ff00]" />
              {"//"} 05 HASIL SCREENING &amp; INSIGHT OTOMATIS ({report.insights.length})
            </h3>
            <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {report.insights.map((item, idx) => {
                const styleMap = {
                  critical: "border-rose-500/50 bg-rose-500/10 text-rose-200",
                  warning: "border-amber-500/50 bg-amber-500/10 text-amber-200",
                  good: "border-[#d8ff00]/40 bg-[#d8ff00]/10 text-[#d8ff00]",
                  info: "border-[#2a2f35] bg-[#090b0d] text-zinc-200",
                }[item.severity];

                const Icon =
                  item.severity === "critical"
                    ? ShieldAlert
                    : item.severity === "warning"
                      ? AlertTriangle
                      : item.severity === "good"
                        ? CheckCircle2
                        : Info;

                return (
                  <div key={idx} className={`border p-4 ${styleMap}`}>
                    <div className="flex items-start gap-2.5">
                      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-white">{item.title}</div>
                        <p className="text-[11px] leading-relaxed opacity-90">{item.description}</p>
                        <p className="pt-1 text-[11px] font-medium opacity-80">
                          Saran: {item.recommendation}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom Full-Width Plain-Language Problem & Health Risk Recap */}
          <div className="cyber-panel cyber-crosshair p-5">
            <div className="font-mono-tech text-xs font-bold uppercase tracking-wider text-white">
              {"//"} 06 RINGKASAN AKHIR MASALAH &amp; LANGKAH PERBAIKAN
            </div>
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              <div className="cyber-subcard p-4">
                <div className="font-mono-tech text-[10px] font-bold uppercase text-rose-400">
                  [ MASALAH UTAMA YANG DITEMUKAN ]
                </div>
                <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs text-zinc-200">
                  {clientSummary.topProblemsPlain.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>
              <div className="cyber-subcard p-4">
                <div className="font-mono-tech text-[10px] font-bold uppercase text-[#d8ff00]">
                  [ SARAN PERBAIKAN UNTUK PENGELOLA ]
                </div>
                <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs text-zinc-200">
                  {clientSummary.nextStepsPlain.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
            </div>
            <p className="font-mono-tech mt-3 text-[10px] text-zinc-400">
              NOTE: Detail error teknis (selector tombol, log JavaScript, dan asset 404/5xx) dapat
              dilihat oleh tim IT pada tab Audit Tombol, Loading &amp; Speed, serta Link, SEO &amp;
              Console.
            </p>
          </div>

          {historyForHost.length > 1 && (
            <div className="cyber-panel cyber-crosshair p-5">
              <h3 className="font-mono-tech text-xs font-bold uppercase tracking-wider text-white">
                {"//"} RIWAYAT TRACKING DOMAIN ({report.hostname})
              </h3>
              <div className="mt-3 overflow-x-auto">
                <table className="font-mono-tech w-full text-left text-xs">
                  <thead className="border-b border-[#24282d] text-zinc-400">
                    <tr>
                      <th className="py-2 pr-3">WAKTU</th>
                      <th className="py-2 pr-3">HEALTH</th>
                      <th className="py-2 pr-3">LOAD TIME</th>
                      <th className="py-2 pr-3">TOMBOL BERMASALAH</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1e2227]">
                    {historyForHost.slice(0, 6).map((h) => (
                      <tr key={h.id} className="text-zinc-300">
                        <td className="py-2 pr-3">
                          {new Date(h.createdAt).toLocaleString("id-ID")}
                        </td>
                        <td className="py-2 pr-3 font-semibold text-[#d8ff00]">
                          {h.healthScore ?? "-"}
                        </td>
                        <td className="py-2 pr-3">{formatMs(h.performance?.loadTimeMs)}</td>
                        <td className="py-2 pr-3">{h.buttonAudit?.unclickableCount ?? "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === "tech" && (
        <div className="grid gap-5 xl:grid-cols-12">
          {/* WordPress Deep Check Card */}
          <div className="cyber-panel cyber-crosshair p-5 xl:col-span-4">
            <h3 className="font-mono-tech text-xs font-bold uppercase tracking-wider text-white">
              {"//"} SCREENING WORDPRESS VS PURE CODING
            </h3>
            <div className="cyber-subcard mt-3 p-4">
              <div className="flex items-center justify-between">
                <span className="font-mono-tech text-xs text-zinc-400">STATUS</span>
                <span
                  className={`font-mono-tech px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    report.wordPress.isWordPress
                      ? "bg-white text-black"
                      : "bg-[#d8ff00] text-black"
                  }`}
                >
                  {report.wordPress.isWordPress ? "WORDPRESS CMS" : archLabel}
                </span>
              </div>

              {report.wordPress.isWordPress ? (
                <div className="mt-3 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Confidence</span>
                    <span className="font-mono-tech font-medium uppercase text-zinc-200">
                      {report.wordPress.confidence}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Versi WP</span>
                    <span className="font-mono-tech font-medium text-zinc-200">
                      {report.wordPress.version ?? "Disembunyikan"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Theme</span>
                    <span className="font-mono-tech font-medium text-zinc-200">
                      {report.wordPress.theme ?? "Tidak terdeteksi"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">REST API (/wp-json/)</span>
                    <span className="font-mono-tech font-medium text-zinc-200">
                      {report.wordPress.restApiExposed ? "Terbuka" : "Tertutup / Tidak ada"}
                    </span>
                  </div>

                  {report.wordPress.plugins.length > 0 && (
                    <div className="pt-2">
                      <span className="text-zinc-400">Plugin Terdeteksi:</span>
                      <div className="font-mono-tech mt-1.5 flex flex-wrap gap-1.5">
                        {report.wordPress.plugins.map((plugin) => (
                          <span
                            key={plugin}
                            className="border border-[#2a2f35] bg-[#0c0e10] px-2 py-0.5 text-[10px] text-[#d8ff00]"
                          >
                            {plugin}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-2">
                    <span className="text-zinc-400">Sinyal Bukti:</span>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-zinc-300">
                      {report.wordPress.signals.map((sig, i) => (
                        <li key={i}>{sig}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-xs leading-relaxed text-zinc-300">
                  Website ini bukan berbasis WordPress (tidak ditemukan aset WordPress pada domain
                  utama maupun endpoint /wp-json/).
                </p>
              )}
            </div>
          </div>

          {/* All Detected Technologies */}
          <div className="cyber-panel cyber-crosshair p-5 xl:col-span-8">
            <h3 className="font-mono-tech text-xs font-bold uppercase tracking-wider text-white">
              {"//"} SEMUA TECH STACK TERDETEKSI ({report.technologies.length})
            </h3>
            {report.technologies.length === 0 ? (
              <p className="mt-3 text-xs text-zinc-400">
                Tidak ada signature framework/CMS populer yang terdeteksi (kemungkinan custom
                HTML/CSS statis atau header disembunyikan).
              </p>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {report.technologies.map((tech, idx) => (
                  <div key={idx} className="cyber-subcard p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-mono-tech text-xs font-bold text-white">
                        {tech.name}{" "}
                        {tech.version ? (
                          <span className="text-[11px] font-normal text-[#d8ff00]">
                            v{tech.version}
                          </span>
                        ) : null}
                      </div>
                      <span className="font-mono-tech border border-zinc-700 px-2 py-0.5 text-[9px] font-bold uppercase text-zinc-300">
                        {tech.category}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11px] text-zinc-400">{tech.evidence}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === "buttons" && (
        <div className="space-y-4">
          {(focusShotIdx >= 0 || highlightShotIdx >= 0) && (
            <div className="grid gap-4 lg:grid-cols-2">
              {focusShotIdx >= 0 && (
                <div className="cyber-panel cyber-crosshair p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-mono-tech text-xs font-bold uppercase tracking-wider text-white">
                        {"//"} {galleryShots[focusShotIdx].label}
                      </h3>
                      <p className="text-xs text-zinc-400">
                        {galleryShots[focusShotIdx].description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setLightboxIndex(focusShotIdx)}
                      className="font-mono-tech inline-flex items-center gap-1.5 border border-[#2a2f35] bg-[#090b0d] px-3 py-1.5 text-[10px] font-bold uppercase text-[#d8ff00] hover:border-[#d8ff00]"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                      PERBESAR
                    </button>
                  </div>
                  <div
                    onClick={() => setLightboxIndex(focusShotIdx)}
                    className="mt-3 cursor-pointer overflow-hidden border border-[#2a2f35] bg-black"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={galleryShots[focusShotIdx].url}
                      alt={galleryShots[focusShotIdx].label}
                      className="h-auto w-full"
                    />
                  </div>
                </div>
              )}

              {highlightShotIdx >= 0 && (
                <div
                  className={`cyber-panel cyber-crosshair p-5 ${
                    focusShotIdx < 0 ? "lg:col-span-2" : ""
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-mono-tech text-xs font-bold uppercase tracking-wider text-white">
                        {"//"} {galleryShots[highlightShotIdx].label}
                      </h3>
                      <p className="text-xs text-zinc-400">
                        {galleryShots[highlightShotIdx].description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setLightboxIndex(highlightShotIdx)}
                      className="font-mono-tech inline-flex items-center gap-1.5 border border-[#2a2f35] bg-[#090b0d] px-3 py-1.5 text-[10px] font-bold uppercase text-[#d8ff00] hover:border-[#d8ff00]"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                      BUKA FULLSCREEN
                    </button>
                  </div>
                  <div className="mt-3 max-h-[380px] overflow-y-auto border border-[#2a2f35] bg-black">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={galleryShots[highlightShotIdx].url}
                      alt={galleryShots[highlightShotIdx].label}
                      onClick={() => setLightboxIndex(highlightShotIdx)}
                      className="h-auto w-full cursor-pointer"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="cyber-panel cyber-crosshair p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-mono-tech text-xs font-bold uppercase tracking-wider text-white">
                  {"//"} AUDIT TOMBOL &amp; ELEMEN INTERAKTIF
                </h3>
                <p className="text-xs text-zinc-400">
                  Mengecek atribut disabled, pointer-events: none, visibilitas, overlap oleh
                  elemen lain, serta dead href (#).
                </p>
              </div>
              <div className="font-mono-tech flex flex-wrap gap-2">
                <button
                  onClick={() => setIssueFilter("all")}
                  className={`px-2.5 py-1 text-[10px] font-bold uppercase ${
                    issueFilter === "all"
                      ? "bg-[#d8ff00] text-black"
                      : "border border-[#2a2f35] bg-[#090b0d] text-zinc-300"
                  }`}
                >
                  SEMUA ({buttonIssues.length})
                </button>
                {(Object.keys(ISSUE_LABELS) as ButtonIssueType[]).map((key) => {
                  const count = buttonIssues.filter((i) => i.issueType === key).length;
                  if (count === 0) return null;
                  return (
                    <button
                      key={key}
                      onClick={() => setIssueFilter(key)}
                      className={`px-2.5 py-1 text-[10px] font-bold uppercase ${
                        issueFilter === key
                          ? "bg-rose-600 text-white"
                          : "border border-[#2a2f35] bg-[#090b0d] text-zinc-300"
                      }`}
                    >
                      {ISSUE_LABELS[key]} ({count})
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredButtonIssues.length === 0 ? (
              <div className="mt-4 border border-[#d8ff00]/40 bg-[#d8ff00]/10 p-4 text-xs text-[#d8ff00]">
                Tidak ada tombol bermasalah yang ditemukan pada filter ini.
              </div>
            ) : (
              <div className="mt-4 grid gap-3 lg:grid-cols-2">
                {filteredButtonIssues.map((btn) => (
                  <div
                    key={btn.id}
                    className="cyber-subcard border-rose-500/30 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tech border border-zinc-700 bg-black px-2 py-0.5 text-[10px] text-[#d8ff00]">
                          &lt;{btn.tag}&gt;
                        </span>
                        <span className="text-xs font-semibold text-white">{btn.text}</span>
                      </div>
                      {btn.issueType ? (
                        <span className="font-mono-tech bg-rose-600/20 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-300">
                          {ISSUE_LABELS[btn.issueType]}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1.5 text-xs text-rose-200/90">{btn.issueReason}</p>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border border-[#1e2227] bg-black px-3 py-1.5">
                      <code className="truncate font-mono text-[10px] text-zinc-300">
                        {btn.selector}
                      </code>
                      <button
                        onClick={() => copySelector(btn.selector)}
                        className="font-mono-tech inline-flex items-center gap-1 text-[10px] font-bold uppercase text-[#d8ff00] hover:underline"
                      >
                        <Copy className="h-3 w-3" />
                        {copiedSelector === btn.selector ? "TERSALIN!" : "COPY"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {(report.buttonAudit?.healthySample.length ?? 0) > 0 && (
              <div className="mt-6 border-t border-[#24282d] pt-4">
                <h4 className="font-mono-tech text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  SAMPEL ELEMEN INTERAKTIF NORMAL
                </h4>
                <div className="mt-2.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {report.buttonAudit?.healthySample.map((btn) => (
                    <div
                      key={btn.id}
                      className="cyber-subcard flex items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <span className="truncate text-zinc-200">{btn.text}</span>
                      <span className="font-mono-tech shrink-0 text-[10px] font-bold text-[#d8ff00]">
                        &lt;{btn.tag}&gt; OK
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === "performance" && report.performance && (
        <div className="space-y-4">
          <div className="cyber-panel cyber-crosshair p-5">
            <h3 className="font-mono-tech text-xs font-bold uppercase tracking-wider text-white">
              {"//"} METRIK KECEPATAN &amp; CORE WEB VITALS
            </h3>
            <div className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {[
                { label: "TTFB (Server Response)", value: formatMs(report.performance.ttfbMs) },
                {
                  label: "DOM Content Loaded",
                  value: formatMs(report.performance.domContentLoadedMs),
                },
                { label: "Full Page Load", value: formatMs(report.performance.loadTimeMs) },
                { label: "FCP (First Contentful Paint)", value: formatMs(report.performance.fcpMs) },
                { label: "LCP (Largest Contentful Paint)", value: formatMs(report.performance.lcpMs) },
                {
                  label: "CLS (Layout Shift)",
                  value:
                    report.performance.cls !== null ? String(report.performance.cls) : "—",
                },
                { label: "Total HTTP Requests", value: `${report.performance.totalRequests} req` },
                {
                  label: "Total Transfer Size",
                  value: `${report.performance.totalTransferKb.toLocaleString("id-ID")} KB`,
                },
              ].map((m) => (
                <div key={m.label} className="cyber-subcard p-3.5">
                  <div className="font-mono-tech text-[11px] text-zinc-400">{m.label}</div>
                  <div className="font-mono-tech mt-1 text-lg font-bold text-white">{m.value}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="cyber-panel cyber-crosshair p-5">
            <h3 className="font-mono-tech text-xs font-bold uppercase tracking-wider text-white">
              {"//"} REQUEST ASSET GAGAL ({report.performance.failedRequestsCount})
            </h3>
            {report.performance.failedRequests.length === 0 ? (
              <p className="mt-2 text-xs text-[#d8ff00]">
                Semua asset halaman (JS, CSS, gambar, font) berhasil dimuat tanpa error 4xx/5xx.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {report.performance.failedRequests.map((req, idx) => (
                  <div
                    key={idx}
                    className="cyber-subcard flex flex-wrap items-center justify-between gap-2 border-rose-500/30 px-3 py-2 text-xs"
                  >
                    <span className="max-w-xl truncate font-mono text-zinc-300">{req.url}</span>
                    <span className="font-mono-tech bg-rose-600/20 px-2 py-0.5 font-semibold text-rose-300">
                      {req.status ?? req.reason ?? "FAILED"} ({req.resourceType})
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === "security_weight" && (
        <div className="grid gap-5 xl:grid-cols-12">
          {/* Weight Analysis Panel */}
          <div className="cyber-panel cyber-crosshair space-y-4 p-5 xl:col-span-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#24282d] pb-3">
              <div className="font-mono-tech flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white">
                <HardDrive className="h-4 w-4 text-[#d8ff00]" />
                <span>{"//"} BERAT WEBSITE &amp; RINCIAN FILE</span>
              </div>
              {report.weightAudit ? (
                <span
                  className={`font-mono-tech px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    report.weightAudit.level === "very_heavy"
                      ? "bg-rose-600 text-white"
                      : report.weightAudit.level === "heavy"
                        ? "bg-amber-500 text-black"
                        : report.weightAudit.level === "moderate"
                          ? "bg-zinc-200 text-black"
                          : "bg-[#d8ff00] text-black"
                  }`}
                >
                  {report.weightAudit.levelLabel}
                </span>
              ) : null}
            </div>

            {report.weightAudit ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="cyber-subcard p-3.5">
                    <div className="font-mono-tech text-[10px] uppercase text-zinc-400">
                      Total Berat Halaman
                    </div>
                    <div className="font-mono-tech mt-1 text-xl font-bold text-white">
                      {report.weightAudit.totalKb >= 1024
                        ? `${(report.weightAudit.totalKb / 1024).toFixed(2)} MB`
                        : `${report.weightAudit.totalKb.toLocaleString("id-ID")} KB`}
                    </div>
                    <div className="font-mono-tech mt-0.5 text-[11px] text-zinc-400">
                      ({report.weightAudit.totalKb.toLocaleString("id-ID")} KB)
                    </div>
                  </div>
                  <div className="cyber-subcard p-3.5">
                    <div className="font-mono-tech text-[10px] uppercase text-zinc-400">
                      Total File Dimuat
                    </div>
                    <div className="font-mono-tech mt-1 text-xl font-bold text-white">
                      {report.weightAudit.totalRequests}
                    </div>
                    <div className="font-mono-tech mt-0.5 text-[11px] text-zinc-400">
                      HTTP requests
                    </div>
                  </div>
                </div>

                <div className="cyber-subcard border-[#2b3036] p-3.5">
                  <div className="font-mono-tech text-[10px] font-bold uppercase text-[#d8ff00]">
                    Ringkasan Analisis Beban Halaman
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-200">
                    {report.weightAudit.plainExplanation}
                  </p>
                </div>

                <div>
                  <div className="font-mono-tech mb-2.5 text-[11px] font-bold uppercase text-zinc-300">
                    Komposisi Ukuran File
                  </div>
                  <div className="space-y-2.5">
                    {[
                      {
                        label: "Foto & Gambar",
                        kb: report.weightAudit.breakdownKb.imagesKb,
                        barClass: "bg-[#d8ff00]",
                      },
                      {
                        label: "Script / JavaScript",
                        kb: report.weightAudit.breakdownKb.scriptsKb,
                        barClass: "bg-cyan-400",
                      },
                      {
                        label: "Styling CSS",
                        kb: report.weightAudit.breakdownKb.stylesKb,
                        barClass: "bg-indigo-400",
                      },
                      {
                        label: "Font / Huruf",
                        kb: report.weightAudit.breakdownKb.fontsKb,
                        barClass: "bg-amber-400",
                      },
                      {
                        label: "HTML / Lainnya",
                        kb: report.weightAudit.breakdownKb.otherKb,
                        barClass: "bg-zinc-400",
                      },
                    ].map((cat) => {
                      const pct =
                        report.weightAudit && report.weightAudit.totalKb > 0
                          ? Math.min(100, Math.round((cat.kb / report.weightAudit.totalKb) * 100))
                          : 0;
                      return (
                        <div key={cat.label} className="cyber-subcard p-2.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-zinc-200">{cat.label}</span>
                            <span className="font-mono-tech text-zinc-300">
                              {cat.kb >= 1024
                                ? `${(cat.kb / 1024).toFixed(2)} MB`
                                : `${cat.kb.toLocaleString("id-ID")} KB`}{" "}
                              <span className="text-zinc-500">({pct}%)</span>
                            </span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden bg-zinc-800">
                            <div
                              className={`h-full ${cat.barClass}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="font-mono-tech mb-2 text-[11px] font-bold uppercase text-zinc-300">
                    File Terberat ({report.weightAudit.heaviestAssets.length})
                  </div>
                  {report.weightAudit.heaviestAssets.length === 0 ? (
                    <p className="text-xs text-zinc-400">
                      Ukuran detail per file disembunyikan header lintas-domain oleh server target.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {report.weightAudit.heaviestAssets.map((asset, idx) => (
                        <div
                          key={idx}
                          className="cyber-subcard flex items-center justify-between gap-2 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-mono text-[11px] text-zinc-200">
                              {asset.url}
                            </div>
                            <div className="font-mono-tech text-[10px] uppercase text-zinc-500">
                              {asset.resourceType}
                            </div>
                          </div>
                          <span className="font-mono-tech shrink-0 border border-zinc-700 bg-black/50 px-2 py-0.5 font-bold text-[#d8ff00]">
                            {asset.sizeKb >= 1024
                              ? `${(asset.sizeKb / 1024).toFixed(2)} MB`
                              : `${asset.sizeKb.toLocaleString("id-ID")} KB`}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="cyber-subcard p-4 text-xs text-zinc-300">
                Rincian berat file per kategori belum tersedia untuk riwayat scan ini. Klik{" "}
                <span className="font-semibold text-[#d8ff00]">Re-scan</span> di kanan atas untuk
                mengukur berat website secara lengkap.
              </div>
            )}
          </div>

          {/* Passive Security Panel */}
          <div className="cyber-panel cyber-crosshair space-y-4 p-5 xl:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#24282d] pb-3">
              <div className="font-mono-tech flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white">
                {report.securityAudit?.riskLevel === "low_risk" ? (
                  <ShieldCheck className="h-4 w-4 text-[#d8ff00]" />
                ) : (
                  <ShieldAlert className="h-4 w-4 text-amber-400" />
                )}
                <span>{"//"} AUDIT KERENTANAN &amp; KEAMANAN PASIF</span>
              </div>
              {report.securityAudit ? (
                <div className="flex items-center gap-2">
                  <span className="font-mono-tech border border-zinc-700 bg-black/60 px-2.5 py-0.5 text-[10px] font-bold text-white">
                    SKOR: {report.securityAudit.score}/100
                  </span>
                  <span
                    className={`font-mono-tech px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                      report.securityAudit.riskLevel === "high_risk"
                        ? "bg-rose-600 text-white"
                        : report.securityAudit.riskLevel === "medium_risk"
                          ? "bg-amber-500 text-black"
                          : "bg-[#d8ff00] text-black"
                    }`}
                  >
                    {report.securityAudit.riskLabel}
                  </span>
                </div>
              ) : null}
            </div>

            {report.securityAudit ? (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="cyber-subcard p-3">
                    <div className="font-mono-tech text-[10px] uppercase text-zinc-400">
                      Protokol HTTPS
                    </div>
                    <div
                      className={`font-mono-tech mt-1 text-sm font-bold ${
                        report.securityAudit.isHttps ? "text-[#d8ff00]" : "text-rose-400"
                      }`}
                    >
                      {report.securityAudit.isHttps ? "AKTIF (SSL/TLS)" : "TIDAK HTTPS (HTTP)"}
                    </div>
                  </div>
                  <div className="cyber-subcard p-3">
                    <div className="font-mono-tech text-[10px] uppercase text-zinc-400">
                      Mixed Content HTTP
                    </div>
                    <div
                      className={`font-mono-tech mt-1 text-sm font-bold ${
                        report.securityAudit.mixedContentCount === 0
                          ? "text-[#d8ff00]"
                          : "text-amber-300"
                      }`}
                    >
                      {report.securityAudit.mixedContentCount === 0
                        ? "BERSIH (0)"
                        : `${report.securityAudit.mixedContentCount} ASSET`}
                    </div>
                  </div>
                  <div className="cyber-subcard p-3">
                    <div className="font-mono-tech text-[10px] uppercase text-zinc-400">
                      Header Proteksi Hilang
                    </div>
                    <div
                      className={`font-mono-tech mt-1 text-sm font-bold ${
                        report.securityAudit.missingHeaders.length === 0
                          ? "text-[#d8ff00]"
                          : "text-amber-300"
                      }`}
                    >
                      {report.securityAudit.missingHeaders.length} HEADER
                    </div>
                  </div>
                </div>

                <div className="cyber-subcard border-[#2b3036] p-3.5">
                  <div className="font-mono-tech text-[10px] font-bold uppercase text-[#d8ff00]">
                    Ringkasan Evaluasi Keamanan
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-200">
                    {report.securityAudit.plainExplanation}
                  </p>
                </div>

                {(report.securityAudit.missingHeaders.length > 0 ||
                  report.securityAudit.exposedInfo.length > 0) && (
                  <div className="grid gap-3 md:grid-cols-2">
                    {report.securityAudit.missingHeaders.length > 0 && (
                      <div className="cyber-subcard p-3">
                        <div className="font-mono-tech text-[10px] font-bold uppercase text-amber-300">
                          Security Headers Belum Terpasang
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {report.securityAudit.missingHeaders.map((h) => (
                            <span
                              key={h}
                              className="font-mono-tech border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-200"
                            >
                              {h}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {report.securityAudit.exposedInfo.length > 0 && (
                      <div className="cyber-subcard p-3">
                        <div className="font-mono-tech text-[10px] font-bold uppercase text-rose-300">
                          Informasi Server / API Terekspos
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {report.securityAudit.exposedInfo.map((info) => (
                            <span
                              key={info}
                              className="font-mono-tech border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 text-[10px] text-rose-200"
                            >
                              {info}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <div className="font-mono-tech mb-2.5 text-[11px] font-bold uppercase text-zinc-300">
                    Detail Temuan Keamanan Pasif ({report.securityAudit.findings.length})
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    {report.securityAudit.findings.map((finding) => {
                      const badgeCls =
                        finding.severity === "high"
                          ? "bg-rose-600 text-white"
                          : finding.severity === "medium"
                            ? "bg-amber-500 text-black"
                            : finding.severity === "low"
                              ? "bg-sky-500/20 text-sky-200 border border-sky-500/40"
                              : "bg-[#d8ff00] text-black";
                      const badgeLabel =
                        finding.severity === "high"
                          ? "RISIKO TINGGI"
                          : finding.severity === "medium"
                            ? "RISIKO SEDANG"
                            : finding.severity === "low"
                              ? "INFO / RENDAH"
                              : "AMAN / BAIK";
                      return (
                        <div key={finding.id} className="cyber-subcard flex flex-col justify-between p-3.5">
                          <div>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-bold text-white">{finding.title}</span>
                              <span
                                className={`font-mono-tech px-2 py-0.5 text-[9px] font-bold uppercase ${badgeCls}`}
                              >
                                {badgeLabel}
                              </span>
                            </div>
                            <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">
                              {finding.detail}
                            </p>
                            <div className="mt-2 border-l-2 border-[#d8ff00]/60 pl-2.5 text-[11px] leading-relaxed text-zinc-200">
                              <span className="font-semibold text-[#d8ff00]">Dampak Layanan: </span>
                              {finding.impactPlain}
                            </div>
                          </div>
                          <div className="mt-2.5 border-t border-[#24282d] pt-2 text-[11px] text-zinc-300">
                            <span className="font-mono-tech font-bold text-white">Rekomendasi Teknis: </span>
                            {finding.recommendation}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <div className="cyber-subcard p-4 text-xs text-zinc-300">
                Audit keamanan pasif belum tersedia untuk riwayat scan ini. Klik{" "}
                <span className="font-semibold text-[#d8ff00]">Re-scan</span> di kanan atas untuk
                memeriksa HTTPS, mixed content, header keamanan, cookie, dan eksposur informasi.
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === "links_seo" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="cyber-panel cyber-crosshair p-5">
            <h3 className="font-mono-tech text-xs font-bold uppercase tracking-wider text-white">
              {"//"} AUDIT TAUTAN ({report.linkAudit?.totalChecked ?? 0} DICEK)
            </h3>
            {(report.linkAudit?.brokenLinks.length ?? 0) === 0 ? (
              <p className="mt-3 text-xs text-[#d8ff00]">
                Tidak ada broken link (404/5xx) dari {report.linkAudit?.totalChecked ?? 0} tautan
                yang diperiksa.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {report.linkAudit?.brokenLinks.map((link, idx) => (
                  <div key={idx} className="cyber-subcard border-amber-500/30 p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold text-white">{link.text}</span>
                      <span className="font-mono-tech bg-amber-500/20 px-2 py-0.5 text-amber-300">
                        {link.error ?? `HTTP ${link.status}`}
                      </span>
                    </div>
                    <div className="mt-1 truncate font-mono text-[11px] text-zinc-400">
                      {link.url}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-6 border-t border-[#24282d] pt-4">
              <h4 className="font-mono-tech flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white">
                <Terminal className="h-4 w-4 text-rose-400" />
                CONSOLE &amp; RUNTIME JS ERRORS (
                {report.consoleErrors.length + report.pageErrors.length})
              </h4>
              {report.consoleErrors.length + report.pageErrors.length === 0 ? (
                <p className="mt-2 text-xs text-[#d8ff00]">
                  Tidak ada error JavaScript di console browser.
                </p>
              ) : (
                <div className="mt-2 space-y-1.5">
                  {[...report.pageErrors, ...report.consoleErrors].map((err, i) => (
                    <div
                      key={i}
                      className="border border-rose-500/30 bg-black p-2.5 font-mono text-[11px] text-rose-300"
                    >
                      {err}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {report.seo && (
            <div className="cyber-panel cyber-crosshair p-5">
              <h3 className="font-mono-tech text-xs font-bold uppercase tracking-wider text-white">
                {"//"} SEO &amp; AKSESIBILITAS DASAR
              </h3>
              <div className="mt-3 space-y-3 text-xs">
                <div className="cyber-subcard p-3">
                  <div className="font-mono-tech text-[10px] uppercase text-zinc-400">Page Title</div>
                  <div className="mt-0.5 font-medium text-white">
                    {report.seo.title || "(Kosong)"}
                  </div>
                </div>
                <div className="cyber-subcard p-3">
                  <div className="font-mono-tech text-[10px] uppercase text-zinc-400">
                    Meta Description
                  </div>
                  <div className="mt-0.5 text-zinc-200">
                    {report.seo.metaDescription || "(Tidak ditemukan)"}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="cyber-subcard p-3">
                    <div className="font-mono-tech text-[10px] uppercase text-zinc-400">
                      Jumlah H1
                    </div>
                    <div className="mt-0.5 font-semibold text-white">{report.seo.h1Count}</div>
                  </div>
                  <div className="cyber-subcard p-3">
                    <div className="font-mono-tech text-[10px] uppercase text-zinc-400">
                      Gambar Tanpa Alt
                    </div>
                    <div className="mt-0.5 font-semibold text-white">
                      {report.seo.imagesWithoutAlt} / {report.seo.imagesTotal}
                    </div>
                  </div>
                  <div className="cyber-subcard p-3">
                    <div className="font-mono-tech text-[10px] uppercase text-zinc-400">
                      Viewport Meta
                    </div>
                    <div className="mt-0.5 font-semibold text-white">
                      {report.seo.hasViewportMeta ? "Ada" : "Tidak Ada"}
                    </div>
                  </div>
                  <div className="cyber-subcard p-3">
                    <div className="font-mono-tech text-[10px] uppercase text-zinc-400">
                      Canonical &amp; Lang
                    </div>
                    <div className="mt-0.5 font-semibold text-white">
                      {report.seo.hasCanonical ? "Canonical OK" : "No Canonical"} •{" "}
                      {report.seo.lang || "-"}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Lightbox Modal for Zooming Audited Screenshots */}
      {lightboxIndex !== null && galleryShots[lightboxIndex] ? (
        <div
          onClick={() => setLightboxIndex(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-4 py-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-white">
                  {galleryShots[lightboxIndex].label} ({lightboxIndex + 1}/{galleryShots.length})
                </div>
                <div className="truncate text-xs text-slate-400">
                  {galleryShots[lightboxIndex].description}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {galleryShots.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxIndex(
                          (lightboxIndex - 1 + galleryShots.length) % galleryShots.length
                        )
                      }
                      className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700"
                      title="Sebelumnya"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxIndex((lightboxIndex + 1) % galleryShots.length)
                      }
                      className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700"
                      title="Berikutnya"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setLightboxIndex(null)}
                  className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:bg-rose-500/20 hover:text-rose-200"
                  title="Tutup"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-slate-950 p-4 text-center">
              {galleryShots[lightboxIndex].id === "mobile" ? (
                <div className="mx-auto max-w-[320px] rounded-[28px] border-4 border-slate-700 bg-black p-2 shadow-2xl">
                  <div className="mx-auto mb-2 h-1.5 w-16 rounded-full bg-slate-700" />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={galleryShots[lightboxIndex].url}
                    alt={galleryShots[lightboxIndex].label}
                    className="h-auto w-full rounded-[20px]"
                  />
                </div>
              ) : (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={galleryShots[lightboxIndex].url}
                  alt={galleryShots[lightboxIndex].label}
                  className="mx-auto h-auto w-full max-w-4xl rounded-lg border border-slate-800"
                />
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
