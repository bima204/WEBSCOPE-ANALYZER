"use client";

import { useMemo, useState } from "react";
import {
  ArrowDownUp,
  ArrowUpRight,
  Award,
  Download,
  FileText,
  Gauge,
  Globe,
  HardDrive,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Trophy,
  Zap,
} from "lucide-react";
import {
  buildLeaderboard,
  filterLeaderboardByQuery,
  type LeaderboardDirection,
  type LeaderboardPlatformFilter,
  type LeaderboardSortKey,
} from "@/lib/leaderboard";
import { formatArchitectureLabel } from "@/lib/tech-detector";
import type { ScanReport } from "@/types/scan";

interface LeaderboardPanelProps {
  scans: ScanReport[];
  onSelectReport: (scanId: string) => void;
  onRescan: (url: string) => void;
  isSubmitting: boolean;
}

function formatWeight(kb: number | null): string {
  if (kb === null) return "—";
  if (kb >= 1024) return `${(kb / 1024).toFixed(2)} MB`;
  return `${kb.toLocaleString("id-ID")} KB`;
}

function formatSec(ms: number | null): string {
  if (ms === null) return "—";
  return `${(ms / 1000).toFixed(2)} dtk`;
}

function scoreToneClass(score: number): string {
  if (score >= 80) return "text-[#d8ff00]";
  if (score >= 55) return "text-amber-300";
  return "text-rose-400";
}

function scoreChipClass(score: number): string {
  if (score >= 80) return "bg-[#d8ff00] text-black";
  if (score >= 55) return "bg-amber-500 text-black";
  return "bg-rose-600 text-white";
}

export function LeaderboardPanel({
  scans,
  onSelectReport,
  onRescan,
  isSubmitting,
}: LeaderboardPanelProps) {
  const [sortBy, setSortBy] = useState<LeaderboardSortKey>("health");
  const [direction, setDirection] = useState<LeaderboardDirection>("best");
  const [platform, setPlatform] = useState<LeaderboardPlatformFilter>("all");
  const [query, setQuery] = useState("");
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const { entries, summary } = useMemo(
    () => buildLeaderboard(scans, { sortBy, direction, platform }),
    [scans, sortBy, direction, platform]
  );

  const visibleEntries = useMemo(
    () => filterLeaderboardByQuery(entries, query),
    [entries, query]
  );

  const leaderboardPdfQuery = useMemo(() => {
    const sp = new URLSearchParams({
      sortBy,
      direction,
      platform,
    });
    if (query.trim()) sp.set("q", query.trim());
    return sp.toString();
  }, [sortBy, direction, platform, query]);

  const handleDownloadLeaderboardPdf = async () => {
    setPdfError(null);
    setIsDownloadingPdf(true);
    try {
      const res = await fetch(`/api/leaderboard/pdf?${leaderboardPdfQuery}`);
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setPdfError(data.error ?? "Gagal mengunduh laporan PDF peringkat.");
        return;
      }
      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") ?? "";
      const match = disposition.match(/filename="([^"]+)"/i);
      const filename = match?.[1] ?? "webscope-peringkat.pdf";
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(blobUrl);
    } catch {
      setPdfError("Gagal menghubungi server saat membuat PDF peringkat.");
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const topThree = query.trim() === "" && direction === "best" ? visibleEntries.slice(0, 3) : [];

  const sortOptions: Array<{ id: LeaderboardSortKey; label: string; icon: typeof Trophy }> = [
    { id: "health", label: "Kesehatan Total", icon: Trophy },
    { id: "speed", label: "Kecepatan", icon: Zap },
    { id: "security", label: "Keamanan", icon: ShieldCheck },
    { id: "weight", label: "Halaman Teringan", icon: HardDrive },
    { id: "stability", label: "Minim Error", icon: Gauge },
  ];

  return (
    <div className="space-y-5">
      {/* KPI Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="cyber-panel cyber-crosshair flex flex-col justify-between p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-mono-tech text-[10px] text-zinc-500">/01</div>
              <div className="font-mono-tech text-[11px] font-bold uppercase tracking-wider text-zinc-200">
                DOMAIN TERANALISIS
              </div>
            </div>
            <Globe className="h-4 w-4 text-[#d8ff00]" />
          </div>
          <div className="mt-3">
            <div className="font-mono-tech text-2xl font-bold text-white">
              {summary.totalDomains}
            </div>
            <div className="font-mono-tech mt-1 text-[11px] text-zinc-400">
              {summary.totalCompletedScans} total riwayat audit selesai
            </div>
          </div>
        </div>

        <div className="cyber-panel cyber-crosshair flex flex-col justify-between p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-mono-tech text-[10px] text-zinc-500">/02</div>
              <div className="font-mono-tech text-[11px] font-bold uppercase tracking-wider text-zinc-200">
                RATA-RATA KESEHATAN
              </div>
            </div>
            <Award className="h-4 w-4 text-[#d8ff00]" />
          </div>
          <div className="mt-3">
            <div className={`font-mono-tech text-2xl font-bold ${scoreToneClass(summary.averageHealth)}`}>
              {summary.totalDomains > 0 ? `${summary.averageHealth} / 100` : "—"}
            </div>
            <div className="font-mono-tech mt-1 text-[11px] text-zinc-400">
              Rata-rata seluruh domain unik
            </div>
          </div>
        </div>

        <div className="cyber-panel cyber-crosshair flex flex-col justify-between p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-mono-tech text-[10px] text-zinc-500">/03</div>
              <div className="font-mono-tech text-[11px] font-bold uppercase tracking-wider text-zinc-200">
                SKOR KESEHATAN TERTINGGI
              </div>
            </div>
            <Trophy className="h-4 w-4 text-[#d8ff00]" />
          </div>
          <div className="mt-3">
            <div className="font-mono-tech truncate text-lg font-bold text-[#d8ff00]">
              {summary.bestDomain ? summary.bestDomain.hostname : "—"}
            </div>
            <div className="font-mono-tech mt-1 text-[11px] text-zinc-400">
              {summary.bestDomain ? `Health Score ${summary.bestDomain.score}/100` : "Belum ada data"}
            </div>
          </div>
        </div>

        <div className="cyber-panel cyber-crosshair flex flex-col justify-between p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-mono-tech text-[10px] text-zinc-500">/04</div>
              <div className="font-mono-tech text-[11px] font-bold uppercase tracking-wider text-zinc-200">
                RESPON LOADING TERCEPAT
              </div>
            </div>
            <Zap className="h-4 w-4 text-[#d8ff00]" />
          </div>
          <div className="mt-3">
            <div className="font-mono-tech truncate text-lg font-bold text-white">
              {summary.fastestDomain ? summary.fastestDomain.hostname : "—"}
            </div>
            <div className="font-mono-tech mt-1 text-[11px] text-zinc-400">
              {summary.fastestDomain
                ? `Full Load ${formatSec(summary.fastestDomain.loadTimeMs)}`
                : "Belum ada data"}
            </div>
          </div>
        </div>
      </div>

      {/* Controls & Filters */}
      <div className="cyber-panel cyber-crosshair p-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="font-mono-tech flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[10px] font-bold uppercase text-zinc-500">
              URUTKAN BERDASARKAN:
            </span>
            {sortOptions.map((opt) => {
              const Icon = opt.icon;
              const active = sortBy === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSortBy(opt.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold uppercase transition ${
                    active
                      ? "bg-[#d8ff00] text-black"
                      : "border border-[#2a2f35] bg-[#090b0d] text-zinc-300 hover:border-zinc-500 hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="font-mono-tech inline-flex border border-[#2a2f35] bg-[#090b0d] p-0.5 text-[10px] font-bold uppercase">
              {(
                [
                  { id: "all", label: "Semua" },
                  { id: "wordpress", label: "WordPress" },
                  { id: "custom", label: "Custom Code" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setPlatform(f.id)}
                  className={`px-2.5 py-1 transition ${
                    platform === f.id
                      ? "bg-white text-black"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setDirection((d) => (d === "best" ? "worst" : "best"))}
              className="font-mono-tech inline-flex items-center gap-1.5 border border-[#2a2f35] bg-[#090b0d] px-3 py-1.5 text-[10px] font-bold uppercase text-zinc-200 transition hover:border-[#d8ff00] hover:text-[#d8ff00]"
            >
              <ArrowDownUp className="h-3.5 w-3.5" />
              {direction === "best" ? "Terbaik → Terbawah" : "Prioritas Perbaikan"}
            </button>

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter domain..."
                className="font-mono-tech w-44 border border-[#2a2f35] bg-[#090b0d] py-1.5 pr-3 pl-8 text-xs text-white placeholder:text-zinc-600 focus:border-[#d8ff00] focus:outline-none"
              />
            </div>

            {visibleEntries.length > 0 && (
              <div className="font-mono-tech flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleDownloadLeaderboardPdf()}
                  disabled={isDownloadingPdf}
                  className="inline-flex items-center gap-1.5 bg-[#d8ff00] px-3 py-1.5 text-[10px] font-bold uppercase text-black transition hover:bg-[#e5ff4d] disabled:opacity-50"
                >
                  {isDownloadingPdf ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  {isDownloadingPdf ? "MEMBUAT PDF..." : "UNDUH PDF PERINGKAT ↗"}
                </button>
                <a
                  href={`/api/leaderboard/pdf?${leaderboardPdfQuery}&preview=1`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 border border-[#2a2f35] bg-[#090b0d] px-2.5 py-1.5 text-[10px] font-bold uppercase text-zinc-200 transition hover:border-[#d8ff00] hover:text-[#d8ff00]"
                >
                  <FileText className="h-3.5 w-3.5" />
                  PREVIEW PDF
                </a>
              </div>
            )}
          </div>
        </div>
        {pdfError ? (
          <div className="font-mono-tech mt-3 border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            [ERR] {pdfError}
          </div>
        ) : null}
      </div>

      {visibleEntries.length === 0 ? (
        <div className="cyber-panel cyber-crosshair py-16 text-center">
          <div className="font-mono-tech text-sm font-bold uppercase text-white">
            BELUM ADA DATA PERINGKAT
          </div>
          <p className="font-mono-tech mt-2 text-xs text-zinc-400">
            Selesaikan minimal satu analisis website pada tab Audit URL Spesifik untuk melihat
            perbandingan skor antar website.
          </p>
        </div>
      ) : (
        <>
          {/* Top 3 Podium Cards */}
          {topThree.length > 0 && (
            <div className="grid gap-4 lg:grid-cols-3">
              {topThree.map((entry) => {
                const isFirst = entry.rank === 1;
                return (
                  <div
                    key={entry.report.id}
                    className={`cyber-panel cyber-crosshair flex flex-col justify-between p-5 ${
                      isFirst ? "border-[#d8ff00]/80 bg-[#d8ff00]/[0.03]" : ""
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 border-b border-[#24282d] pb-3">
                        <div className="min-w-0">
                          <div className="font-mono-tech flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 text-[10px] font-bold uppercase ${
                                isFirst
                                  ? "bg-[#d8ff00] text-black"
                                  : entry.rank === 2
                                    ? "bg-zinc-200 text-black"
                                    : "border border-zinc-600 text-zinc-200"
                              }`}
                            >
                              PERINGKAT #{entry.rank}
                            </span>
                            {entry.report.classification ? (
                              <span className="truncate text-[10px] uppercase text-zinc-400">
                                {entry.report.classification.siteType.split(" / ")[0]}
                              </span>
                            ) : null}
                          </div>
                          <h3 className="font-mono-tech mt-2 truncate text-base font-bold text-white">
                            {entry.report.hostname}
                          </h3>
                          <div className="font-mono-tech mt-0.5 truncate text-[11px] text-zinc-400">
                            {formatArchitectureLabel(entry.report.wordPress, entry.report.technologies)}
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="font-mono-tech text-[10px] uppercase text-zinc-500">
                            HEALTH
                          </div>
                          <div
                            className={`font-mono-tech text-2xl font-bold ${scoreToneClass(entry.healthScore)}`}
                          >
                            {entry.healthScore}
                          </div>
                        </div>
                      </div>

                      <div className="mt-3.5 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4 lg:grid-cols-2">
                        <div className="cyber-subcard p-2.5">
                          <div className="font-mono-tech text-[10px] text-zinc-500">SPEED SCORE</div>
                          <div className={`font-mono-tech font-bold ${scoreToneClass(entry.speedScore)}`}>
                            {entry.speedScore}/100 ({formatSec(entry.loadTimeMs)})
                          </div>
                        </div>
                        <div className="cyber-subcard p-2.5">
                          <div className="font-mono-tech text-[10px] text-zinc-500">KEAMANAN</div>
                          <div
                            className={`font-mono-tech font-bold ${
                              entry.securityScore !== null
                                ? scoreToneClass(entry.securityScore)
                                : "text-zinc-400"
                            }`}
                          >
                            {entry.securityScore !== null ? `${entry.securityScore}/100` : "Belum diukur"}
                          </div>
                        </div>
                        <div className="cyber-subcard p-2.5">
                          <div className="font-mono-tech text-[10px] text-zinc-500">BERAT WEB</div>
                          <div className="font-mono-tech font-bold text-white">
                            {formatWeight(entry.weightKb)}
                          </div>
                        </div>
                        <div className="cyber-subcard p-2.5">
                          <div className="font-mono-tech text-[10px] text-zinc-500">TOTAL ERROR</div>
                          <div
                            className={`font-mono-tech font-bold ${
                              entry.issueCount === 0 ? "text-[#d8ff00]" : "text-rose-400"
                            }`}
                          >
                            {entry.issueCount} temuan
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#24282d] pt-3">
                      <span className="font-mono-tech text-[10px] text-zinc-500">
                        {entry.scanCountForHost > 1
                          ? `${entry.scanCountForHost}x audit • terbaru`
                          : "1x audit"}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <a
                          href={`/api/scans/${entry.report.id}/pdf`}
                          className="font-mono-tech inline-flex items-center gap-1 border border-[#2a2f35] bg-[#090b0d] px-2.5 py-1.5 text-[10px] font-bold uppercase text-zinc-300 transition hover:border-[#d8ff00] hover:text-[#d8ff00]"
                          title="Unduh laporan PDF website ini"
                        >
                          <Download className="h-3 w-3" />
                          PDF
                        </a>
                        <button
                          type="button"
                          onClick={() => onRescan(entry.report.finalUrl)}
                          disabled={isSubmitting}
                          className="font-mono-tech inline-flex items-center gap-1 border border-[#2a2f35] bg-[#090b0d] px-2.5 py-1.5 text-[10px] font-bold uppercase text-zinc-300 transition hover:border-zinc-500 hover:text-white disabled:opacity-50"
                        >
                          <RefreshCw className="h-3 w-3" />
                          RE-SCAN
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectReport(entry.report.id)}
                          className="font-mono-tech inline-flex items-center gap-1 bg-[#d8ff00] px-3 py-1.5 text-[10px] font-bold uppercase text-black transition hover:bg-[#c8ee00]"
                        >
                          BUKA LAPORAN
                          <ArrowUpRight className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Full Ranking Table */}
          <div className="cyber-panel cyber-crosshair p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#24282d] pb-3">
              <h2 className="font-mono-tech text-xs font-bold uppercase tracking-wider text-white">
                {"//"} TABEL PERINGKAT WEBSITE TERANALISIS ({visibleEntries.length} DOMAIN)
              </h2>
              <span className="font-mono-tech text-[10px] uppercase text-zinc-400">
                Menampilkan hasil audit terbaru per domain
              </span>
            </div>

            <div className="mt-3 overflow-x-auto">
              <table className="font-mono-tech w-full text-left text-xs">
                <thead className="border-b border-[#24282d] text-[10px] uppercase text-zinc-400">
                  <tr>
                    <th className="py-2.5 pr-3">RANK</th>
                    <th className="py-2.5 pr-3">DOMAIN &amp; PROFIL</th>
                    <th className="py-2.5 pr-3">ARSITEKTUR</th>
                    <th className="py-2.5 pr-3">HEALTH</th>
                    <th className="py-2.5 pr-3">SPEED &amp; LOAD</th>
                    <th className="py-2.5 pr-3">BERAT WEB</th>
                    <th className="py-2.5 pr-3">KEAMANAN</th>
                    <th className="py-2.5 pr-3">TOMBOL / ERR</th>
                    <th className="py-2.5 text-right">AKSI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e2227]">
                  {visibleEntries.map((entry) => (
                    <tr
                      key={entry.report.id}
                      onClick={() => onSelectReport(entry.report.id)}
                      className="cursor-pointer transition hover:bg-white/[0.03]"
                    >
                      <td className="py-3 pr-3 font-bold text-white">
                        <span
                          className={`inline-block min-w-[2.2rem] px-1.5 py-0.5 text-center text-[10px] font-bold ${
                            entry.rank <= 3 && direction === "best"
                              ? "bg-[#d8ff00] text-black"
                              : "border border-zinc-700 text-zinc-300"
                          }`}
                        >
                          #{entry.rank}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="font-bold text-white">{entry.report.hostname}</div>
                        <div className="text-[10px] text-zinc-400">
                          {entry.report.classification?.siteType ?? "Website Umum"}
                        </div>
                      </td>
                      <td className="py-3 pr-3 text-[11px] text-zinc-300">
                        {formatArchitectureLabel(entry.report.wordPress, entry.report.technologies)}
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-bold ${scoreChipClass(entry.healthScore)}`}
                        >
                          {entry.healthScore}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <span className={`font-bold ${scoreToneClass(entry.speedScore)}`}>
                          {entry.speedScore}
                        </span>{" "}
                        <span className="text-[10px] text-zinc-400">
                          ({formatSec(entry.loadTimeMs)})
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-zinc-200">{formatWeight(entry.weightKb)}</td>
                      <td className="py-3 pr-3">
                        {entry.securityScore !== null ? (
                          <span className={`font-bold ${scoreToneClass(entry.securityScore)}`}>
                            {entry.securityScore}/100
                          </span>
                        ) : (
                          <span className="text-[10px] text-zinc-500">—</span>
                        )}
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={
                            entry.issueCount > 0 ? "font-bold text-rose-400" : "text-[#d8ff00]"
                          }
                        >
                          {entry.report.buttonAudit?.unclickableCount ?? 0} tbl •{" "}
                          {entry.issueCount} err
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <a
                            href={`/api/scans/${entry.report.id}/pdf`}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 border border-[#2a2f35] bg-[#090b0d] px-2.5 py-1 text-[10px] font-bold uppercase text-zinc-200 hover:border-[#d8ff00] hover:text-[#d8ff00]"
                            title="Unduh laporan PDF domain ini"
                          >
                            <Download className="h-3 w-3" />
                            PDF
                          </a>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectReport(entry.report.id);
                            }}
                            className="inline-flex items-center gap-1 border border-[#2a2f35] bg-[#090b0d] px-2.5 py-1 text-[10px] font-bold uppercase text-[#d8ff00] hover:border-[#d8ff00]"
                          >
                            DETAIL
                            <ArrowUpRight className="h-3 w-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
