import type { SiteContentSignals } from "@/lib/site-classifier";
import { formatArchitectureLabel } from "@/lib/tech-detector";
import type {
  ButtonAuditSummary,
  DetectedTechnology,
  InsightItem,
  LinkAuditSummary,
  PerformanceMetrics,
  SeoAndMetaSummary,
  WordPressDetails,
} from "@/types/scan";

export function calculatePerformanceScore(metrics: Omit<PerformanceMetrics, "performanceScore">): number {
  let score = 100;

  if (metrics.ttfbMs !== null) {
    if (metrics.ttfbMs > 1800) score -= 22;
    else if (metrics.ttfbMs > 800) score -= 12;
    else if (metrics.ttfbMs > 400) score -= 5;
  }

  if (metrics.lcpMs !== null) {
    if (metrics.lcpMs > 4000) score -= 26;
    else if (metrics.lcpMs > 2500) score -= 12;
    else if (metrics.lcpMs > 1500) score -= 2;
  }

  if (metrics.loadTimeMs !== null) {
    if (metrics.loadTimeMs > 6000) score -= 20;
    else if (metrics.loadTimeMs > 3000) score -= 10;
    else if (metrics.loadTimeMs > 1800) score -= 4;
  }

  if (metrics.cls !== null) {
    if (metrics.cls > 0.25) score -= 15;
    else if (metrics.cls > 0.1) score -= 7;
  }

  if (metrics.failedRequestsCount > 0) {
    score -= Math.min(20, metrics.failedRequestsCount * 4);
  }

  if (metrics.partialLoadTimedOut) {
    score -= 15;
  }

  // Payload size penalty softened because weight has its own dedicated audit score
  if (metrics.totalTransferKb > 12288) score -= 6;
  else if (metrics.totalTransferKb > 8192) score -= 4;
  else if (metrics.totalTransferKb > 4096) score -= 2;

  return Math.max(0, Math.min(100, Math.round(score)));
}

export function calculateOverallHealthScore(params: {
  performanceScore: number;
  buttonAudit: ButtonAuditSummary;
  linkAudit: LinkAuditSummary;
  consoleErrorsCount: number;
  seo: SeoAndMetaSummary;
  contentSignals?: SiteContentSignals;
}): number {
  let score = params.performanceScore * 0.45 + 55;

  // Button clickability penalty (up to 25 points)
  if (params.buttonAudit.totalScanned > 0) {
    const brokenRatio = params.buttonAudit.unclickableCount / params.buttonAudit.totalScanned;
    score -= Math.min(25, Math.round(brokenRatio * 50) + Math.min(10, params.buttonAudit.unclickableCount * 2));
  }

  // Broken links penalty (up to 15 points)
  if (params.linkAudit.brokenCount > 0) {
    score -= Math.min(15, params.linkAudit.brokenCount * 4);
  }

  // Console errors penalty (up to 10 points)
  if (params.consoleErrorsCount > 0) {
    score -= Math.min(10, params.consoleErrorsCount * 2);
  }

  // SEO essentials penalty (up to 5 points)
  if (!params.seo.title) score -= 2;
  if (!params.seo.metaDescription) score -= 2;
  if (!params.seo.hasViewportMeta) score -= 1;

  // Content & feature completeness penalty (up to 12 points)
  // Prevents sparse/empty static pages from unfairly outscoring active, full-featured sites.
  if (params.contentSignals) {
    const c = params.contentSignals;
    if (c.bodyTextSnippet.trim().length < 180) score -= 4;
    if (params.seo.imagesTotal === 0) score -= 3;
    const hasInteractiveFeature =
      c.formCount > 0 || c.hasLoginOrAuth || c.hasCartOrCheckout || c.hasContactOrServices;
    if (!hasInteractiveFeature) score -= 3;
    if (!params.seo.hasCanonical || params.seo.h1Count === 0) score -= 2;
  }

  return Math.max(0, Math.min(100, Math.round(score)));
}

export function generateInsights(params: {
  wordPress: WordPressDetails;
  technologies?: DetectedTechnology[];
  performance: PerformanceMetrics;
  buttonAudit: ButtonAuditSummary;
  linkAudit: LinkAuditSummary;
  seo: SeoAndMetaSummary;
  consoleErrors: string[];
  pageErrors: string[];
  contentSignals?: SiteContentSignals;
}): InsightItem[] {
  const insights: InsightItem[] = [];

  // 1. WordPress insights
  if (params.wordPress.isWordPress) {
    const details = [
      params.wordPress.version ? `v${params.wordPress.version}` : "versi tersembunyi",
      params.wordPress.theme ? `theme "${params.wordPress.theme}"` : "theme custom/tidak terdeteksi",
      `${params.wordPress.plugins.length} plugin publik terdeteksi`,
    ].join(", ");

    insights.push({
      severity: params.wordPress.plugins.length > 10 ? "warning" : "info",
      category: "tech",
      title: `Website terdeteksi menggunakan WordPress (${params.wordPress.confidence.toUpperCase()})`,
      description: `Detail: ${details}.`,
      recommendation:
        params.wordPress.plugins.length > 8
          ? "Audit plugin yang aktif karena terlalu banyak asset plugin sering memperlambat loading halaman. Pertimbangkan caching (LiteSpeed/WP Rocket)."
          : "Pastikan core WordPress, theme, dan plugin selalu update serta sembunyikan meta generator bila perlu untuk keamanan.",
    });
  } else {
    const archLabel = formatArchitectureLabel(params.wordPress, params.technologies ?? []);
    insights.push({
      severity: "info",
      category: "tech",
      title: `Website menggunakan ${archLabel} (Bukan WordPress)`,
      description:
        "Tidak ditemukan aset WordPress pada domain utama (/wp-content/, /wp-includes/, atau /wp-json/ aktif).",
      recommendation:
        "Lihat tab Tech Stack & WP untuk melihat framework, build tool (mis. Vite/React/Next.js), dan infrastruktur yang terdeteksi.",
    });
  }

  // 2. Performance insights
  if (params.performance.partialLoadTimedOut) {
    insights.push({
      severity: "critical",
      category: "performance",
      title: `Website mengalami lag berat / aset tertahan (${((params.performance.loadTimeMs ?? 45000) / 1000).toFixed(1)}+ detik)`,
      description: `Struktur HTML awal terbuka (DOMContentLoaded: ${params.performance.domContentLoadedMs ?? "-"} ms), tetapi browser belum selesai memuat seluruh aset hingga batas tunggu 45 detik.`,
      recommendation:
        "Periksa gambar berukuran raksasa, widget/script eksternal yang macet, atau server hosting yang lambat.",
    });
  } else if (params.performance.loadTimeMs !== null && params.performance.loadTimeMs > 3500) {
    insights.push({
      severity: "critical",
      category: "performance",
      title: `Waktu loading halaman lambat (${(params.performance.loadTimeMs / 1000).toFixed(2)} detik)`,
      description: `TTFB: ${params.performance.ttfbMs ?? "-"} ms, Total transfer: ${params.performance.totalTransferKb} KB (${params.performance.totalRequests} requests).`,
      recommendation:
        "Kompres gambar ke WebP/AVIF, aktifkan caching/CDN, dan kurangi JavaScript render-blocking.",
    });
  } else if (params.performance.loadTimeMs !== null) {
    insights.push({
      severity: "good",
      category: "performance",
      title: `Waktu loading tergolong baik (${(params.performance.loadTimeMs / 1000).toFixed(2)} detik)`,
      description: `TTFB: ${params.performance.ttfbMs ?? "-"} ms, FCP: ${params.performance.fcpMs ?? "-"} ms, LCP: ${params.performance.lcpMs ?? "-"} ms.`,
      recommendation: "Pertahankan optimasi asset dan pantau konsistensi load time lewat fitur Re-scan.",
    });
  }

  if (params.performance.failedRequestsCount > 0) {
    insights.push({
      severity: "warning",
      category: "performance",
      title: `${params.performance.failedRequestsCount} request asset gagal dimuat (4xx/5xx/Blocked)`,
      description: `Contoh: ${params.performance.failedRequests
        .slice(0, 2)
        .map((r) => `${r.status ?? "ERR"} ${r.resourceType}`)
        .join(", ")}.`,
      recommendation: "Periksa URL asset gambar/script/CSS yang gagal agar tampilan dan fungsi tidak rusak.",
    });
  }

  // 3. Button / clickability insights
  if (params.buttonAudit.unclickableCount > 0) {
    insights.push({
      severity: "critical",
      category: "buttons",
      title: `${params.buttonAudit.unclickableCount} dari ${params.buttonAudit.totalScanned} elemen tombol/interaktif tidak dapat diklik`,
      description: "Ditemukan tombol dengan status disabled, ketutup overlay/elemen lain, pointer-events: none, tersembunyi, atau href kosong (#).",
      recommendation:
        "Periksa daftar 'Button & Interactive Audit' di bawah untuk melihat selector CSS spesifik dan penyebab elemen tidak bisa diklik.",
    });
  } else if (params.buttonAudit.totalScanned > 0) {
    insights.push({
      severity: "good",
      category: "buttons",
      title: `Semua ${params.buttonAudit.totalScanned} elemen tombol yang diperiksa dapat diklik`,
      description: "Tidak ditemukan tombol terhalang overlay, pointer-events: none, atau dead href.",
      recommendation: "Lakukan pengujian fungsional lanjutan untuk memastikan aksi submit/checkout berjalan lancar.",
    });
  }

  // 4. Broken links
  if (params.linkAudit.brokenCount > 0) {
    insights.push({
      severity: "warning",
      category: "links",
      title: `${params.linkAudit.brokenCount} tautan rusak ditemukan (404/5xx/Error)`,
      description: `Dari ${params.linkAudit.totalChecked} link yang dicek, ada beberapa link yang mengembalikan error.`,
      recommendation: "Perbaiki atau hapus link mati tersebut untuk menjaga UX dan skor SEO.",
    });
  }

  // 5. Console / JS errors
  const totalJsErrors = params.consoleErrors.length + params.pageErrors.length;
  if (totalJsErrors > 0) {
    insights.push({
      severity: "warning",
      category: "console",
      title: `${totalJsErrors} error JavaScript / Console terdeteksi`,
      description: params.pageErrors[0] ?? params.consoleErrors[0] ?? "Terjadi error saat runtime.",
      recommendation: "Error JS sering menyebabkan tombol/dropdown berhenti berfungsi. Periksa tab Console Errors.",
    });
  }

  // 6. SEO basics
  if (!params.seo.metaDescription || !params.seo.hasViewportMeta || params.seo.imagesWithoutAlt > 0) {
    const missing: string[] = [];
    if (!params.seo.metaDescription) missing.push("meta description");
    if (!params.seo.hasViewportMeta) missing.push("viewport meta");
    if (params.seo.imagesWithoutAlt > 0) missing.push(`${params.seo.imagesWithoutAlt} gambar tanpa alt`);
    insights.push({
      severity: "info",
      category: "seo",
      title: "Beberapa elemen dasar SEO & Aksesibilitas belum lengkap",
      description: `Kekurangan: ${missing.join(", ")}.`,
      recommendation: "Lengkapi meta tags dan atribut alt pada gambar agar lebih ramah mesin pencari & screen reader.",
    });
  }

  // 7. Content & feature completeness
  if (params.contentSignals) {
    const c = params.contentSignals;
    const gaps: string[] = [];
    if (c.bodyTextSnippet.trim().length < 180) gaps.push("teks informasi halaman masih sangat minim");
    if (params.seo.imagesTotal === 0) gaps.push("belum ada gambar/visual pendukung");
    const hasInteractiveFeature =
      c.formCount > 0 || c.hasLoginOrAuth || c.hasCartOrCheckout || c.hasContactOrServices;
    if (!hasInteractiveFeature) gaps.push("minim fitur layanan/interaktif (form/login/kontak/donasi)");
    if (gaps.length > 0) {
      insights.push({
        severity: "info",
        category: "seo",
        title: "Kelengkapan konten & fitur halaman masih terbatas",
        description: `Terdeteksi: ${gaps.join(", ")}.`,
        recommendation:
          "Tambahkan informasi layanan yang lebih lengkap, visual pendukung, serta kanal aksi utama (form/kontak/donasi) agar website lebih informatif dan hidup.",
      });
    }
  }

  return insights;
}

export async function maybeGenerateGeminiSummary(params: {
  url: string;
  healthScore: number;
  wordPress: WordPressDetails;
  techNames: string[];
  performance: PerformanceMetrics;
  buttonAudit: ButtonAuditSummary;
  linkAudit: LinkAuditSummary;
  consoleErrors: string[];
}): Promise<string | undefined> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return undefined;

  const prompt = `Kamu adalah Web Performance & QA Engineer. Berikan ringkasan eksekutif singkat (maksimal 4 poin bullet dalam Bahasa Indonesia yang santai namun profesional) untuk hasil audit website berikut:
- URL: ${params.url}
- Health Score: ${params.healthScore}/100
- WordPress: ${params.wordPress.isWordPress ? `Ya (Theme: ${params.wordPress.theme ?? "unknown"}, Plugins: ${params.wordPress.plugins.join(", ") || "none"})` : "Bukan WordPress"}
- Tech Stack: ${params.techNames.join(", ") || "Tidak terdeteksi"}
- Load Time: ${params.performance.loadTimeMs ?? "-"} ms, TTFB: ${params.performance.ttfbMs ?? "-"} ms, LCP: ${params.performance.lcpMs ?? "-"} ms
- Tombol tidak bisa diklik: ${params.buttonAudit.unclickableCount} dari ${params.buttonAudit.totalScanned}
- Link rusak: ${params.linkAudit.brokenCount} dari ${params.linkAudit.totalChecked}
- Console errors: ${params.consoleErrors.length}

Berikan prioritas perbaikan paling berdampak.`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
        }),
      }
    );
    clearTimeout(timeout);
    if (!res.ok) return undefined;
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    return json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || undefined;
  } catch {
    return undefined;
  }
}
