"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  Clock,
  Globe,
  History,
  Loader2,
  Moon,
  Radar,
  Rocket,
  Search,
  Sun,
  Trash2,
  Trophy,
} from "lucide-react";
import { BrandDiscoveryPanel } from "@/components/BrandDiscoveryPanel";
import { LeaderboardPanel } from "@/components/LeaderboardPanel";
import { ReportView } from "@/components/ReportView";
import type { ScanReport } from "@/types/scan";

function subscribeTheme(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  window.addEventListener("webscope-theme-change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("webscope-theme-change", callback);
  };
}

function getThemeSnapshot(): "dark" | "light" {
  const saved = window.localStorage.getItem("webscope-theme");
  return saved === "light" ? "light" : "dark";
}

export default function HomePage() {
  const [mode, setMode] = useState<"audit" | "discover" | "leaderboard">("audit");
  const theme = useSyncExternalStore(subscribeTheme, getThemeSnapshot, () => "dark");
  const [urlInput, setUrlInput] = useState("");
  const [scans, setScans] = useState<ScanReport[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fetchScans = useCallback(async () => {
    try {
      const res = await fetch("/api/scans", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { scans: ScanReport[] };
      setScans(data.scans);
      setSelectedId((prev) => prev ?? data.scans[0]?.id ?? null);
    } finally {
      setIsLoadingList(false);
    }
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("light", theme === "light");
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  const toggleTheme = (nextTheme: "dark" | "light") => {
    window.localStorage.setItem("webscope-theme", nextTheme);
    window.dispatchEvent(new Event("webscope-theme-change"));
  };

  useEffect(() => {
    void fetchScans();
  }, [fetchScans]);

  const selectedReport = useMemo(
    () => scans.find((s) => s.id === selectedId) ?? scans[0] ?? null,
    [scans, selectedId]
  );

  // Poll active scans every 1.5s until completed or failed
  const hasActiveScan = useMemo(
    () => scans.some((s) => s.status === "queued" || s.status === "running"),
    [scans]
  );

  useEffect(() => {
    if (!hasActiveScan) return;
    const interval = setInterval(() => {
      void fetchScans();
    }, 1500);
    return () => clearInterval(interval);
  }, [hasActiveScan, fetchScans]);

  const startScan = async (targetUrl: string) => {
    setFormError(null);
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/scans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: targetUrl }),
      });
      const data = (await res.json()) as { scan?: ScanReport; error?: string };
      if (!res.ok || !data.scan) {
        setFormError(data.error ?? "Gagal memulai scan.");
        return;
      }
      setScans((prev) => [data.scan!, ...prev]);
      setSelectedId(data.scan.id);
      setUrlInput("");
    } catch {
      setFormError("Gagal menghubungi server.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) {
      setFormError("Masukkan URL website terlebih dahulu.");
      return;
    }
    void startScan(urlInput.trim());
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/scans/${id}`, { method: "DELETE" });
    setScans((prev) => {
      const next = prev.filter((s) => s.id !== id);
      if (selectedId === id) {
        setSelectedId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const historyForSelectedHost = useMemo(() => {
    if (!selectedReport) return [];
    return scans.filter((s) => s.hostname === selectedReport.hostname);
  }, [scans, selectedReport]);

  return (
    <div className="w-full px-4 py-4 sm:px-6 lg:px-8">
      {/* Top Navbar & URL Input */}
      <header className="cyber-panel cyber-crosshair p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="h-12 w-12 shrink-0 overflow-hidden border border-[#2a2f35] bg-[#0d0f0e]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/webscope-logo.jpeg"
                alt="WebScope Analyzer Logo"
                className="h-full w-full object-cover"
              />
            </div>
            <div>
              <h1 className="font-mono-tech text-xl font-bold uppercase tracking-tight text-white">
                WEBSCOPE ANALYZER {"//"}
              </h1>
              <p className="font-mono-tech text-[11px] uppercase tracking-wider text-zinc-400">
                &gt; SYS_AUDIT: WORDPRESS &amp; PURE CODING {"//"} SPEED &amp; VITALS {"//"} BUTTON
                AUDIT
              </p>
            </div>
          </div>

          <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-end lg:justify-end">
            <form onSubmit={handleSubmit} className="flex w-full flex-col gap-2 sm:flex-row sm:items-end lg:max-w-lg">
              <div className="flex-1">
                <div className="font-mono-tech mb-1 text-[10px] font-semibold uppercase tracking-widest text-zinc-400">
                  INPUT_URL:
                </div>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="text"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="Masukkan URL website, misal: https://wordpress.org"
                    className="font-mono-tech w-full border border-[#2a2f35] bg-[#090b0d] py-2.5 pr-4 pl-9 text-xs text-white placeholder-zinc-500 focus:border-[#d8ff00] focus:outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={isSubmitting}
                className="font-mono-tech inline-flex items-center justify-center gap-2 bg-[#d8ff00] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-black transition hover:bg-[#e5ff4d] disabled:opacity-50"
              >
                {isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Rocket className="h-3.5 w-3.5" />
                )}
                ANALISIS URL ↗
              </button>
            </form>

            {/* Dark / Light Theme Switcher */}
            <div className="font-mono-tech flex shrink-0 flex-col items-start gap-1 sm:items-end">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                &gt; SYS_THEME: [ {theme.toUpperCase()} ]
              </div>
              <div className="inline-flex items-center border border-[#2a2f35] bg-[#090b0d] p-0.5 text-[10px] font-bold uppercase">
                <span className="px-2 text-zinc-500">MODE:</span>
                <button
                  type="button"
                  onClick={() => toggleTheme("dark")}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 transition ${
                    theme === "dark"
                      ? "bg-[#d8ff00] text-black"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <Moon className="h-3 w-3" />
                  DARK
                </button>
                <button
                  type="button"
                  onClick={() => toggleTheme("light")}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 transition ${
                    theme === "light"
                      ? "bg-[#d8ff00] text-black"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <Sun className="h-3 w-3" />
                  LIGHT
                </button>
              </div>
            </div>
          </div>
        </div>

        {formError ? (
          <div className="font-mono-tech mt-3 border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs text-rose-300">
            [ERR] {formError}
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#24282d] pt-3.5">
          <div className="font-mono-tech flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setMode("audit")}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold uppercase tracking-wider transition ${
                mode === "audit"
                  ? "bg-[#d8ff00] text-black"
                  : "border border-[#2a2f35] bg-[#090b0d] text-zinc-300 hover:border-zinc-500 hover:text-white"
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              AUDIT URL SPESIFIK
            </button>
            <button
              type="button"
              onClick={() => setMode("discover")}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold uppercase tracking-wider transition ${
                mode === "discover"
                  ? "bg-[#d8ff00] text-black"
                  : "border border-[#2a2f35] bg-[#090b0d] text-zinc-300 hover:border-zinc-500 hover:text-white"
              }`}
            >
              <Radar className="h-3.5 w-3.5" />
              SCREENING BRAND &amp; CABANG
            </button>
            <button
              type="button"
              onClick={() => setMode("leaderboard")}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold uppercase tracking-wider transition ${
                mode === "leaderboard"
                  ? "bg-[#d8ff00] text-black"
                  : "border border-[#2a2f35] bg-[#090b0d] text-zinc-300 hover:border-zinc-500 hover:text-white"
              }`}
            >
              <Trophy className="h-3.5 w-3.5" />
              PERINGKAT &amp; TOP SKOR
            </button>
          </div>
          <span className="font-mono-tech text-[11px] uppercase text-zinc-500">
            {"//"} {mode === "audit" ? "SCN_01" : mode === "discover" ? "BRD_02" : "RNK_03"}
          </span>
        </div>
      </header>

      <div className={mode === "leaderboard" ? "mt-5" : "hidden"}>
        <LeaderboardPanel
          scans={scans}
          onSelectReport={(scanId) => {
            setSelectedId(scanId);
            setMode("audit");
          }}
          onRescan={(targetUrl) => {
            setMode("audit");
            void startScan(targetUrl);
          }}
          isSubmitting={isSubmitting}
        />
      </div>

      <div className={mode === "discover" ? "mt-5" : "hidden"}>
        <BrandDiscoveryPanel
          onAuditUrl={(targetUrl) => {
            setMode("audit");
            void startScan(targetUrl);
          }}
        />
      </div>

      <div className={mode === "audit" ? "mt-5 flex flex-col gap-5 lg:flex-row lg:items-start" : "hidden"}>
        {/* Left Sidebar: Tracking & Scan History */}
        <aside className="w-full shrink-0 lg:w-72 xl:w-80">
          <div className="cyber-panel cyber-crosshair p-4">
            <div className="flex items-center justify-between border-b border-[#24282d] pb-3">
              <h2 className="font-mono-tech flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white">
                <History className="h-3.5 w-3.5 text-[#d8ff00]" />
                {"//"} 01 RIWAYAT &amp; TRACKING
              </h2>
              <span className="font-mono-tech text-[11px] font-bold text-zinc-400">
                [{String(scans.length).padStart(2, "0")}]
              </span>
            </div>

            {isLoadingList ? (
              <div className="font-mono-tech flex items-center justify-center py-10 text-xs text-zinc-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> LOADING...
              </div>
            ) : scans.length === 0 ? (
              <div className="font-mono-tech py-8 text-center text-xs text-zinc-500">
                Belum ada website yang discan. Masukkan URL di atas untuk mulai screening.
              </div>
            ) : (
              <div className="no-scrollbar mt-3 space-y-2.5 max-h-[70vh] overflow-y-auto">
                {scans.map((item, idx) => {
                  const isSelected = selectedReport?.id === item.id;
                  const score = item.healthScore ?? 0;
                  const scoreChip =
                    score >= 80
                      ? "bg-[#d8ff00] text-black"
                      : score >= 55
                        ? "bg-amber-600/90 text-white"
                        : "bg-rose-600 text-white";
                  return (
                    <div
                      key={item.id}
                      onClick={() => setSelectedId(item.id)}
                      className={`group cursor-pointer border p-3 transition ${
                        isSelected
                          ? "border-[#d8ff00] bg-[#d8ff00]/[0.05]"
                          : "cyber-subcard border-[#24282d] hover:border-zinc-600"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="font-mono-tech truncate text-xs font-bold text-white">
                              {item.hostname}
                            </span>
                            <span className="font-mono-tech shrink-0 text-[10px] text-zinc-500">
                              [{String(idx + 1).padStart(2, "0")}]
                            </span>
                          </div>
                          <div className="font-mono-tech mt-2 flex flex-wrap items-center gap-1.5 text-[10px]">
                            {item.status === "queued" || item.status === "running" ? (
                              <span className="bg-[#d8ff00]/20 px-1.5 py-0.5 font-bold uppercase text-[#d8ff00]">
                                SCANNING...
                              </span>
                            ) : item.status === "blocked" ? (
                              <span className="bg-amber-500/20 px-1.5 py-0.5 font-bold uppercase text-amber-300">
                                BLOCKED
                              </span>
                            ) : item.status === "failed" ? (
                              <span className="bg-rose-500/20 px-1.5 py-0.5 font-bold uppercase text-rose-300">
                                FAILED
                              </span>
                            ) : (
                              <>
                                <span className={`px-1.5 py-0.5 font-bold uppercase ${scoreChip}`}>
                                  SCORE {score}
                                </span>
                                <span className="border border-zinc-700 px-1.5 py-0.5 uppercase text-zinc-300">
                                  {item.wordPress.isWordPress ? "WP" : "CODE"}
                                </span>
                                {item.classification ? (
                                  <span className="max-w-[95px] truncate text-[10px] uppercase text-zinc-400">
                                    • {item.classification.siteType.split(" / ")[0]}
                                  </span>
                                ) : null}
                              </>
                            )}
                          </div>
                          <div className="mt-2 flex items-center justify-between gap-2">
                            {item.performance?.loadTimeMs !== undefined &&
                            item.performance?.loadTimeMs !== null ? (
                              <div className="font-mono-tech flex items-center gap-1 text-[10px] text-zinc-400">
                                <Clock className="h-2.5 w-2.5" />
                                {(item.performance.loadTimeMs / 1000).toFixed(2)}s •{" "}
                                {item.buttonAudit?.unclickableCount ?? 0} err
                              </div>
                            ) : (
                              <span />
                            )}
                            {/* Mini telemetry bars */}
                            <div className="flex items-end gap-0.5 opacity-60">
                              <span className="h-1.5 w-0.5 bg-zinc-500" />
                              <span className="h-2.5 w-0.5 bg-zinc-400" />
                              <span className="h-1 w-0.5 bg-zinc-600" />
                              <span className="h-3 w-0.5 bg-[#d8ff00]" />
                              <span className="h-2 w-0.5 bg-zinc-500" />
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDelete(item.id);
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

        {/* Main Report Panel */}
        <main className="min-w-0 flex-1">
          {selectedReport ? (
            <ReportView
              report={selectedReport}
              historyForHost={historyForSelectedHost}
              onRescan={(url) => void startScan(url)}
              isSubmitting={isSubmitting}
            />
          ) : (
            <div className="cyber-panel cyber-crosshair flex flex-col items-center justify-center px-6 py-20 text-center">
              <div className="flex h-14 w-14 items-center justify-center bg-[#d8ff00] text-black">
                <Globe className="h-7 w-7" />
              </div>
              <h2 className="font-mono-tech mt-4 text-base font-bold uppercase tracking-wider text-white">
                SIAP SCREENING WEBSITE KAMU
              </h2>
              <p className="font-mono-tech mt-2 max-w-md text-xs text-zinc-400">
                Masukkan URL di kolom atas untuk mendeteksi WordPress vs Pure Coding, mengukur
                kecepatan loading, dan menemukan tombol yang tidak bisa diklik.
              </p>
              <div className="font-mono-tech mt-6 flex flex-wrap justify-center gap-2">
                {["https://wordpress.org", "https://nextjs.org", "https://example.com"].map(
                  (sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => void startScan(sample)}
                      disabled={isSubmitting}
                      className="border border-[#2a2f35] bg-[#090b0d] px-3.5 py-2 text-xs font-semibold uppercase text-zinc-200 transition hover:border-[#d8ff00] hover:text-[#d8ff00]"
                    >
                      [ SCAN: {sample.replace("https://", "")} ]
                    </button>
                  )
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
