"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Download,
  ExternalLink,
  Globe,
  History,
  Loader2,
  Radar,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import { INDONESIA_REGIONS_TREE } from "@/lib/region-presets";
import type {
  BrandDiscoveryReport,
  DiscoveredSiteResult,
  DiscoveryPreset,
  DiscoverySiteStatus,
} from "@/types/discovery";

interface BrandDiscoveryPanelProps {
  onAuditUrl: (url: string) => void;
}

const SOURCE_LABELS: Record<DiscoveredSiteResult["source"], string> = {
  root_probe: "Root Probe",
  certspotter: "SSL Log (CT)",
  root_links: "Tautan Pusat",
  branch_probe: "Matrix Cabang",
  search_api: "Search API",
  none: "—",
};

export function BrandDiscoveryPanel({ onAuditUrl }: BrandDiscoveryPanelProps) {
  const [brandInput, setBrandInput] = useState("");
  const [preset, setPreset] = useState<DiscoveryPreset>("provinces_id");
  const [provinceId, setProvinceId] = useState<string>("33"); // Default: Jawa Tengah
  const [regencyId, setRegencyId] = useState<string>(
    () => INDONESIA_REGIONS_TREE.find((p) => p.id === "33")?.regencies[0]?.id ?? ""
  );
  const [customBranches, setCustomBranches] = useState(
    "Sleman\nBantul\nSolo\nBanyumas\nMalang\nSurabaya"
  );

  const selectedProvince = useMemo(
    () => INDONESIA_REGIONS_TREE.find((p) => p.id === provinceId) ?? INDONESIA_REGIONS_TREE[0],
    [provinceId]
  );

  const handleProvinceChange = (nextProvId: string) => {
    setProvinceId(nextProvId);
    const nextProv = INDONESIA_REGIONS_TREE.find((p) => p.id === nextProvId);
    setRegencyId(nextProv?.regencies[0]?.id ?? "");
  };
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<BrandDiscoveryReport[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<DiscoverySiteStatus | "all">("all");

  const fetchHistory = useCallback(async () => {
    try {
      const res = await fetch("/api/discover", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { reports: BrandDiscoveryReport[] };
      setHistory(data.reports);
      setSelectedId((prev) => prev ?? data.reports[0]?.id ?? null);
    } finally {
      setIsLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    void fetchHistory();
  }, [fetchHistory]);

  const report = useMemo(
    () => history.find((item) => item.id === selectedId) ?? history[0] ?? null,
    [history, selectedId]
  );

  const runDiscovery = async (
    targetBrand: string,
    overrideOpts?: {
      preset?: DiscoveryPreset;
      provinceId?: string;
      regencyId?: string;
    }
  ) => {
    const activePreset = overrideOpts?.preset ?? preset;
    const activeProvinceId = overrideOpts?.provinceId ?? provinceId;
    const activeRegencyId = overrideOpts?.regencyId ?? regencyId;
    setError(null);
    setIsLoading(true);
    try {
      const res = await fetch("/api/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brand: targetBrand,
          preset: activePreset,
          provinceId:
            activePreset === "province_regencies" ||
            activePreset === "single_province" ||
            activePreset === "single_regency"
              ? activeProvinceId
              : undefined,
          regencyId: activePreset === "single_regency" ? activeRegencyId : undefined,
          customBranches: activePreset === "custom" ? customBranches : undefined,
        }),
      });
      const data = (await res.json()) as {
        report?: BrandDiscoveryReport;
        error?: string;
      };
      if (!res.ok || !data.report) {
        setError(data.error ?? "Gagal melakukan screening brand.");
        return;
      }
      setHistory((prev) => [data.report!, ...prev]);
      setSelectedId(data.report.id);
      setStatusFilter("all");
    } catch {
      setError("Gagal menghubungi server discovery.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteHistory = async (id: string) => {
    await fetch(`/api/discover/${id}`, { method: "DELETE" });
    setHistory((prev) => {
      const next = prev.filter((r) => r.id !== id);
      if (selectedId === id) {
        setSelectedId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!brandInput.trim()) {
      setError("Masukkan nama brand / organisasi, misal: lazismu");
      return;
    }
    void runDiscovery(brandInput.trim());
  };

  const activeRows = useMemo(() => {
    if (!report) return [];
    const rows =
      report.branchMatrix.length > 0 ? report.branchMatrix : report.discoveredDomains;
    if (statusFilter === "all") return rows;
    return rows.filter((r) => r.status === statusFilter);
  }, [report, statusFilter]);

  const exportCsv = () => {
    if (!report) return;
    const rows =
      report.branchMatrix.length > 0 ? report.branchMatrix : report.discoveredDomains;
    const header = ["Entitas", "Status", "URL", "HTTP", "Load_ms", "Tech", "Sumber", "Catatan"];
    const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;

    const lines = [
      header.join(","),
      ...rows.map((r) =>
        [
          r.entityName,
          r.status === "active"
            ? "Punya Website"
            : r.status === "issue"
              ? "Bermasalah"
              : "Belum Punya Website",
          r.url ?? "",
          r.httpStatus ? String(r.httpStatus) : "",
          r.loadTimeMs ? String(r.loadTimeMs) : "",
          r.techHint ?? "",
          SOURCE_LABELS[r.source],
          r.note,
        ]
          .map(escapeCsv)
          .join(",")
      ),
    ];

    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `brand-screening-${report.brand.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Input & Preset Card */}
      <div className="cyber-panel cyber-crosshair p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-mono-tech flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-white">
              <Radar className="h-4 w-4 text-[#d8ff00]" />
              {"//"} SCREENING BRAND &amp; DETEKSI CABANG TANPA WEBSITE
            </h2>
            <p className="font-mono-tech mt-1 text-[11px] text-zinc-400">
              Ketik nama organisasi/brand (misal <code className="text-[#d8ff00]">lazismu</code>)
              untuk melacak domain pusat, subdomain SSL, tautan jaringan, serta mengecek cabang
              wilayah mana yang sudah punya website dan mana yang belum.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setBrandInput("lazismu");
              void runDiscovery("lazismu");
            }}
            disabled={isLoading}
            className="font-mono-tech shrink-0 border border-[#d8ff00]/50 bg-[#d8ff00]/10 px-3.5 py-2 text-[11px] font-bold uppercase text-[#d8ff00] hover:bg-[#d8ff00]/20 disabled:opacity-50"
          >
            [ DEMO: LAZISMU ]
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={brandInput}
                onChange={(e) => setBrandInput(e.target.value)}
                placeholder="Ketik nama brand / organisasi, misal: lazismu"
                className="font-mono-tech w-full border border-[#2a2f35] bg-[#090b0d] py-2.5 pr-4 pl-10 text-xs text-white placeholder-zinc-500 focus:border-[#d8ff00] focus:outline-none"
              />
            </div>

            <select
              value={preset}
              onChange={(e) => setPreset(e.target.value as DiscoveryPreset)}
              className="font-mono-tech border border-[#2a2f35] bg-[#090b0d] px-3.5 py-2.5 text-xs font-medium text-zinc-200 focus:border-[#d8ff00] focus:outline-none"
            >
              <option value="provinces_id">Nasional (34 Provinsi Indonesia)</option>
              <option value="province_regencies">Kabupaten / Kota dalam 1 Provinsi</option>
              <option value="single_province">Pilih 1 Provinsi Spesifik</option>
              <option value="single_regency">Pilih 1 Kabupaten / Kota Spesifik</option>
              <option value="custom">Custom Daftar Cabang / Kota</option>
              <option value="root_only">Nasional Pusat &amp; Subdomain Saja</option>
            </select>

            <button
              type="submit"
              disabled={isLoading}
              className="font-mono-tech inline-flex items-center justify-center gap-2 bg-[#d8ff00] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-black transition hover:bg-[#e5ff4d] disabled:opacity-50"
            >
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {isLoading ? "MEMINDAI..." : "SCREENING BRAND ↗"}
            </button>
          </div>

          {(preset === "province_regencies" ||
            preset === "single_province" ||
            preset === "single_regency") && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="font-mono-tech block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Pilih Provinsi ({INDONESIA_REGIONS_TREE.length} Provinsi):
                </label>
                <select
                  value={provinceId}
                  onChange={(e) => handleProvinceChange(e.target.value)}
                  className="font-mono-tech mt-1.5 w-full border border-[#2a2f35] bg-[#090b0d] px-3.5 py-2.5 text-xs text-white focus:border-[#d8ff00] focus:outline-none"
                >
                  {INDONESIA_REGIONS_TREE.map((prov) => (
                    <option key={prov.id} value={prov.id}>
                      {prov.name} ({prov.regencies.length} Kab/Kota)
                    </option>
                  ))}
                </select>
              </div>

              {preset === "single_regency" && (
                <div>
                  <label className="font-mono-tech block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Pilih Kabupaten / Kota di {selectedProvince.name}:
                  </label>
                  <select
                    value={regencyId}
                    onChange={(e) => setRegencyId(e.target.value)}
                    className="font-mono-tech mt-1.5 w-full border border-[#2a2f35] bg-[#090b0d] px-3.5 py-2.5 text-xs text-white focus:border-[#d8ff00] focus:outline-none"
                  >
                    {selectedProvince.regencies.map((reg) => (
                      <option key={reg.id} value={reg.id}>
                        {reg.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {preset === "custom" && (
            <div>
              <label className="font-mono-tech block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Daftar Cabang / Kota / Daerah (pisahkan baris baru atau koma, maks 50):
              </label>
              <textarea
                rows={3}
                value={customBranches}
                onChange={(e) => setCustomBranches(e.target.value)}
                placeholder="Contoh: Sleman, Bantul, Solo, Banyumas, Malang"
                className="font-mono-tech mt-1.5 w-full border border-[#2a2f35] bg-[#090b0d] p-3 text-xs text-white placeholder-zinc-600 focus:border-[#d8ff00] focus:outline-none"
              />
            </div>
          )}
        </form>

        {error ? (
          <div className="font-mono-tech mt-3 border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs text-rose-300">
            [ERR] {error}
          </div>
        ) : null}
      </div>

      {/* Two-Column Full-Width Layout: History Sidebar + Main Results */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        <aside className="w-full shrink-0 lg:w-72 xl:w-80">
          <div className="cyber-panel cyber-crosshair p-4">
            <div className="flex items-center justify-between border-b border-[#24282d] pb-3">
              <h3 className="font-mono-tech flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white">
                <History className="h-3.5 w-3.5 text-[#d8ff00]" />
                {"//"} 01 RIWAYAT SCREENING
              </h3>
              <span className="font-mono-tech text-[11px] font-bold text-zinc-400">
                [{String(history.length).padStart(2, "0")}]
              </span>
            </div>

            {isLoadingHistory ? (
              <div className="font-mono-tech flex items-center justify-center py-8 text-xs text-zinc-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> MEMUAT RIWAYAT...
              </div>
            ) : history.length === 0 ? (
              <div className="font-mono-tech py-8 text-center text-xs text-zinc-500">
                Belum ada riwayat screening brand. Ketik nama brand di atas untuk memulai.
              </div>
            ) : (
              <div className="no-scrollbar mt-3 max-h-[65vh] space-y-2.5 overflow-y-auto">
                {history.map((item, idx) => {
                  const isSelected = report?.id === item.id;
                  const presetLabel =
                    item.scopeLabel ??
                    (item.preset === "provinces_id"
                      ? "Nasional"
                      : item.preset === "custom"
                        ? "Custom"
                        : "Pusat");
                  return (
                    <div
                      key={item.id}
                      onClick={() => {
                        setSelectedId(item.id);
                        setStatusFilter("all");
                      }}
                      className={`group cursor-pointer border p-3 transition ${
                        isSelected
                          ? "border-[#d8ff00] bg-[#d8ff00]/[0.05]"
                          : "cyber-subcard border-[#24282d] hover:border-zinc-600"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <Radar className="h-3 w-3 shrink-0 text-[#d8ff00]" />
                              <span className="font-mono-tech truncate text-xs font-bold text-white">
                                {item.brand}
                              </span>
                            </div>
                            <span className="font-mono-tech shrink-0 text-[10px] text-zinc-500">
                              [{String(idx + 1).padStart(2, "0")}]
                            </span>
                          </div>
                          <div className="font-mono-tech mt-1 truncate text-[10px] text-zinc-400">
                            {presetLabel}
                          </div>
                          <div className="font-mono-tech mt-2 flex flex-wrap gap-1.5 text-[10px]">
                            <span className="bg-[#d8ff00]/15 px-1.5 py-0.5 font-bold uppercase text-[#d8ff00]">
                              {item.summary.activeCount} WEB
                            </span>
                            <span className="bg-rose-600/20 px-1.5 py-0.5 font-bold uppercase text-rose-300">
                              {item.summary.noWebsiteCount} BELUM
                            </span>
                          </div>
                          <div className="font-mono-tech mt-1.5 text-[10px] text-zinc-500">
                            {new Date(item.createdAt).toLocaleString("id-ID")}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDeleteHistory(item.id);
                          }}
                          title="Hapus riwayat"
                          className="p-1 text-zinc-500 opacity-0 transition hover:text-rose-400 group-hover:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          {isLoading ? (
            <div className="cyber-panel cyber-crosshair p-10 text-center">
              <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#d8ff00]" />
              <p className="font-mono-tech mt-3 text-sm font-bold uppercase text-white">
                SEDANG MELAKUKAN DNS PROBE, CEK SSL SUBDOMAIN &amp; VERIFIKASI HTTP...
              </p>
              <p className="font-mono-tech mt-1.5 text-xs text-zinc-400">
                Untuk 34 provinsi biasanya membutuhkan waktu sekitar 15–45 detik.
              </p>
            </div>
          ) : report ? (
            <div className="space-y-5">
              {/* Selected Discovery Banner */}
              <div className="cyber-panel cyber-crosshair flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                <div className="font-mono-tech text-xs text-zinc-300">
                  <span className="text-zinc-500">{"//"} TARGET_BRAND: </span>
                  <strong className="uppercase text-white">{report.brand}</strong>{" "}
                  {report.scopeLabel ? (
                    <span className="text-[#d8ff00]">[{report.scopeLabel}]</span>
                  ) : null}{" "}
                  <span className="text-zinc-500">
                    • {new Date(report.createdAt).toLocaleString("id-ID")}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void runDiscovery(report.brand, {
                      preset: report.preset,
                      provinceId: report.provinceId,
                      regencyId: report.regencyId,
                    })
                  }
                  disabled={isLoading}
                  className="font-mono-tech inline-flex items-center gap-1.5 border border-[#2a2f35] bg-[#090b0d] px-3 py-1.5 text-[11px] font-bold uppercase text-zinc-200 transition hover:border-[#d8ff00] hover:text-[#d8ff00] disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  SCREENING ULANG
                </button>
              </div>

              {/* KPI Summary */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="cyber-panel flex flex-col justify-between p-4">
                  <div className="font-mono-tech text-[10px] text-zinc-500">/01 TOTAL WILAYAH</div>
                  <div className="font-mono-tech mt-2 text-2xl font-bold text-white">
                    {report.summary.totalChecked}
                  </div>
                  <div className="font-mono-tech mt-1 text-[11px] text-zinc-400">
                    Selesai dalam {(report.durationMs / 1000).toFixed(1)} dtk
                  </div>
                </div>

                <div className="cyber-panel flex flex-col justify-between border-[#d8ff00]/30 p-4">
                  <div className="font-mono-tech text-[10px] text-[#d8ff00]">
                    /02 PUNYA WEBSITE (AKTIF)
                  </div>
                  <div className="font-mono-tech mt-2 text-2xl font-bold text-[#d8ff00]">
                    {report.summary.activeCount}
                  </div>
                  <div className="font-mono-tech mt-1 text-[11px] text-zinc-400">
                    Siap diaudit lengkap
                  </div>
                </div>

                <div className="cyber-panel flex flex-col justify-between border-amber-500/30 p-4">
                  <div className="font-mono-tech text-[10px] text-amber-300">
                    /03 DOMAIN BERMASALAH
                  </div>
                  <div className="font-mono-tech mt-2 text-2xl font-bold text-amber-300">
                    {report.summary.issueCount}
                  </div>
                  <div className="font-mono-tech mt-1 text-[11px] text-zinc-400">
                    Error HTTP / Parked / Timeout
                  </div>
                </div>

                <div className="cyber-panel flex flex-col justify-between border-rose-500/30 p-4">
                  <div className="font-mono-tech text-[10px] text-rose-400">
                    /04 BELUM PUNYA WEBSITE
                  </div>
                  <div className="font-mono-tech mt-2 text-2xl font-bold text-rose-400">
                    {report.summary.noWebsiteCount}
                  </div>
                  <div className="font-mono-tech mt-1 text-[11px] text-zinc-400">
                    Tidak ditemukan domain aktif
                  </div>
                </div>
              </div>

              {/* Discovered Root / Subdomains / Link Network */}
              {report.discoveredDomains.length > 0 && (
                <div className="cyber-panel cyber-crosshair p-5">
                  <h3 className="font-mono-tech flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white">
                    <Globe className="h-4 w-4 text-[#d8ff00]" />
                    {"//"} 02 WEBSITE &amp; SUBDOMAIN &ldquo;{report.brand}&rdquo; TERDETEKSI (
                    {report.discoveredDomains.length})
                  </h3>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {report.discoveredDomains.map((site, idx) => (
                      <div
                        key={idx}
                        className="cyber-subcard flex flex-col justify-between p-3.5 transition hover:border-zinc-600"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono-tech truncate text-xs font-bold text-white">
                              {site.hostname}
                            </span>
                            <span className="font-mono-tech shrink-0 border border-zinc-700 bg-black/50 px-1.5 py-0.5 text-[9px] font-bold uppercase text-zinc-300">
                              {SOURCE_LABELS[site.source]}
                            </span>
                          </div>
                          <p className="mt-1.5 line-clamp-1 text-[11px] text-zinc-400">
                            {site.title ?? site.note}
                          </p>
                          <div className="font-mono-tech mt-2 flex flex-wrap gap-1.5 text-[10px]">
                            {site.techHint ? (
                              <span className="border border-[#2b3036] bg-[#090b0d] px-1.5 py-0.5 text-zinc-200">
                                {site.techHint}
                              </span>
                            ) : null}
                            {site.loadTimeMs ? (
                              <span className="border border-[#2b3036] bg-[#090b0d] px-1.5 py-0.5 text-zinc-400">
                                {site.loadTimeMs} ms
                              </span>
                            ) : null}
                          </div>
                        </div>
                        {site.url && (
                          <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#24282d] pt-2.5">
                            <a
                              href={site.url}
                              target="_blank"
                              rel="noreferrer"
                              className="font-mono-tech inline-flex items-center gap-1 text-[10px] font-semibold uppercase text-zinc-400 hover:text-[#d8ff00]"
                            >
                              BUKA <ExternalLink className="h-3 w-3" />
                            </a>
                            <button
                              type="button"
                              onClick={() => onAuditUrl(site.url!)}
                              className="font-mono-tech bg-[#d8ff00] px-2.5 py-1 text-[10px] font-bold uppercase text-black transition hover:bg-[#c8ee00]"
                            >
                              AUDIT LENGKAP ↗
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Branch Matrix Table */}
              <div className="cyber-panel cyber-crosshair p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#24282d] pb-3.5">
                  <div>
                    <h3 className="font-mono-tech flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white">
                      <Building2 className="h-4 w-4 text-[#d8ff00]" />
                      {"//"} 03 MATRIKS SCREENING CABANG / WILAYAH ({activeRows.length})
                    </h3>
                    <p className="mt-1 text-xs text-zinc-400">
                      Pilih &ldquo;Audit Lengkap&rdquo; untuk menganalisis teknologi, performa,
                      keamanan, dan elemen interaktif pada cabang terkait.
                    </p>
                  </div>
                  <div className="font-mono-tech flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: "all", label: "Semua" },
                        { id: "active", label: "Punya Web" },
                        { id: "issue", label: "Bermasalah" },
                        { id: "no_website", label: "Belum Punya Web" },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setStatusFilter(f.id)}
                        className={`px-2.5 py-1.5 text-[10px] font-bold uppercase transition ${
                          statusFilter === f.id
                            ? "bg-[#d8ff00] text-black"
                            : "border border-[#2a2f35] bg-[#090b0d] text-zinc-300 hover:border-zinc-500 hover:text-white"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={exportCsv}
                      className="inline-flex items-center gap-1.5 border border-[#d8ff00]/50 bg-[#d8ff00]/10 px-3 py-1.5 text-[10px] font-bold uppercase text-[#d8ff00] hover:bg-[#d8ff00]/20"
                    >
                      <Download className="h-3.5 w-3.5" />
                      EXPORT CSV
                    </button>
                  </div>
                </div>

                <div className="mt-3 overflow-x-auto">
                  <table className="font-mono-tech w-full text-left text-xs">
                    <thead className="border-b border-[#24282d] text-[10px] uppercase text-zinc-400">
                      <tr>
                        <th className="py-2.5 pr-3">ENTITAS / CABANG</th>
                        <th className="py-2.5 pr-3">STATUS</th>
                        <th className="py-2.5 pr-3">WEBSITE &amp; TECH</th>
                        <th className="py-2.5 pr-3">LOAD</th>
                        <th className="py-2.5 text-right">AKSI</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1e2227]">
                      {activeRows.map((row, idx) => (
                        <tr key={idx} className="transition hover:bg-white/[0.02]">
                          <td className="py-3 pr-3 font-bold text-white">{row.entityName}</td>
                          <td className="py-3 pr-3">
                            {row.status === "active" ? (
                              <span className="inline-flex items-center gap-1 border border-[#d8ff00]/40 bg-[#d8ff00]/10 px-2 py-0.5 text-[10px] font-bold uppercase text-[#d8ff00]">
                                <CheckCircle2 className="h-3 w-3" /> PUNYA WEBSITE
                              </span>
                            ) : row.status === "issue" ? (
                              <span className="inline-flex items-center gap-1 border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                                <AlertTriangle className="h-3 w-3" /> BERMASALAH
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-300">
                                <XCircle className="h-3 w-3" /> BELUM PUNYA WEB
                              </span>
                            )}
                          </td>
                          <td className="py-3 pr-3">
                            {row.url ? (
                              <div>
                                <a
                                  href={row.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="font-bold text-[#d8ff00] hover:underline"
                                >
                                  {row.hostname}
                                </a>
                                <div className="font-sans text-[11px] text-zinc-400">
                                  {row.techHint ? `${row.techHint} • ` : ""}
                                  {row.note}
                                </div>
                              </div>
                            ) : (
                              <span className="font-sans text-[11px] text-zinc-500">{row.note}</span>
                            )}
                          </td>
                          <td className="py-3 pr-3 text-zinc-300">
                            {row.loadTimeMs ? `${row.loadTimeMs} ms` : "—"}
                          </td>
                          <td className="py-3 text-right">
                            {row.url ? (
                              <button
                                type="button"
                                onClick={() => onAuditUrl(row.url!)}
                                className="bg-[#d8ff00] px-3 py-1.5 text-[10px] font-bold uppercase text-black transition hover:bg-[#c8ee00]"
                              >
                                AUDIT LENGKAP ↗
                              </button>
                            ) : (
                              <span className="text-[11px] text-zinc-600">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            <div className="cyber-panel cyber-crosshair flex flex-col items-center justify-center px-6 py-16 text-center">
              <div className="flex h-12 w-12 items-center justify-center bg-[#d8ff00] text-black">
                <Radar className="h-6 w-6" />
              </div>
              <h3 className="font-mono-tech mt-4 text-sm font-bold uppercase tracking-wider text-white">
                BELUM ADA HASIL DIPILIH
              </h3>
              <p className="font-mono-tech mt-1.5 max-w-md text-xs text-zinc-400">
                Ketik nama brand di atas atau pilih dari riwayat di sebelah kiri. Semua hasil
                screening otomatis tersimpan dan tidak akan hilang saat berpindah tab.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
