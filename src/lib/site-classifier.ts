import { formatArchitectureLabel } from "@/lib/tech-detector";
import type {
  ButtonAuditSummary,
  ClientFriendlySummary,
  DetectedTechnology,
  LinkAuditSummary,
  LoginPageCheck,
  PerformanceMetrics,
  RemediationAction,
  ScanReport,
  SecurityAuditSummary,
  SeoAndMetaSummary,
  WebsiteClassification,
  WebsiteWeightSummary,
  WordPressDetails,
} from "@/types/scan";

export interface SiteContentSignals {
  hasCartOrCheckout: boolean;
  hasArticleOrBlog: boolean;
  hasLoginOrAuth: boolean;
  hasPricingOrPlans: boolean;
  hasDocsOrApi: boolean;
  hasContactOrServices: boolean;
  formCount: number;
  bodyTextSnippet: string;
}

export function classifyWebsite(params: {
  hostname: string;
  technologies: DetectedTechnology[];
  wordPress: WordPressDetails;
  seo: SeoAndMetaSummary;
  contentSignals: SiteContentSignals;
}): WebsiteClassification {
  const { hostname, technologies, wordPress, seo, contentSignals } = params;
  const techNames = technologies.map((t) => t.name);
  const combinedText = [seo.title, seo.metaDescription, ...seo.h1Text, contentSignals.bodyTextSnippet]
    .join(" ")
    .toLowerCase();

  const signals: string[] = [];
  let siteType = "Website Informasi / Landing Page";
  let confidence: "high" | "medium" = "medium";

  const isEcommerceTech = techNames.some((n) => n === "WooCommerce" || n === "Shopify");
  const hasShopKeywords =
    contentSignals.hasCartOrCheckout ||
    /\b(cart|keranjang|checkout|beli sekarang|add to cart|produk|shop|store|toko|harga|rp\s?\d|\$\d+)\b/i.test(
      combinedText
    );

  const isBlogTech = techNames.some((n) => n === "Ghost") || wordPress.isWordPress;
  const hasBlogKeywords =
    contentSignals.hasArticleOrBlog ||
    /\b(blog|artikel|berita|news|tutorial|editorial|posts|kategori|author|journal)\b/i.test(
      combinedText
    );

  const hasDocsKeywords =
    contentSignals.hasDocsOrApi ||
    /\b(documentation|docs|api reference|sdk|getting started|panduan|developer)\b/i.test(
      combinedText
    );

  const hasSaasKeywords =
    contentSignals.hasPricingOrPlans ||
    (contentSignals.hasLoginOrAuth &&
      /\b(dashboard|workspace|saas|platform|cloud|sign up|get started|pricing|paket|demo)\b/i.test(
        combinedText
      ));

  const isModernSpaFramework = techNames.some((n) =>
    ["Next.js", "Nuxt.js", "React", "Vue.js", "Angular", "Svelte / SvelteKit"].includes(n)
  );

  if (isEcommerceTech || (contentSignals.hasCartOrCheckout && hasShopKeywords)) {
    siteType = "E-Commerce / Toko Online";
    confidence = "high";
    if (isEcommerceTech) {
      signals.push(
        `Terdeteksi teknologi e-commerce (${techNames.filter((n) => n === "WooCommerce" || n === "Shopify").join(", ")})`
      );
    }
    if (contentSignals.hasCartOrCheckout || hasShopKeywords) {
      signals.push("Ditemukan elemen/teks keranjang belanja, produk, harga, atau checkout");
    }
  } else if (hasDocsKeywords && !hasShopKeywords) {
    siteType = "Portal Dokumentasi / Developer Hub";
    confidence = "high";
    signals.push("Ditemukan struktur dokumentasi, panduan teknis, atau referensi API");
  } else if (hasSaasKeywords && isModernSpaFramework) {
    siteType = "Aplikasi Web / Produk SaaS";
    confidence = "high";
    signals.push("Menggunakan framework web modern dengan alur autentikasi/pricing/dashboard");
  } else if (
    hasBlogKeywords &&
    (isBlogTech || contentSignals.hasArticleOrBlog) &&
    !contentSignals.hasPricingOrPlans
  ) {
    siteType = "Blog / Portal Konten & Berita";
    confidence = isBlogTech && contentSignals.hasArticleOrBlog ? "high" : "medium";
    if (wordPress.isWordPress) {
      signals.push("Berbasis WordPress yang umum dipakai untuk manajemen konten/artikel");
    }
    if (contentSignals.hasArticleOrBlog) {
      signals.push("Ditemukan elemen <article> atau pola halaman artikel/berita");
    }
  } else if (contentSignals.hasContactOrServices || contentSignals.formCount > 0) {
    siteType = "Company Profile / Website Bisnis & Layanan";
    confidence = "medium";
    signals.push("Ditemukan informasi layanan, profil perusahaan, atau form kontak/CTA");
  } else if (isModernSpaFramework) {
    siteType = "Web App / Situs Modern Interaktif";
    confidence = "medium";
    signals.push("Dibangun dengan framework frontend modern (React/Next.js/Vue/Angular)");
  }

  // Build architecture summary
  const cmsOrFramework =
    technologies
      .filter((t) => ["CMS", "Framework", "UI Library", "Ecommerce"].includes(t.category))
      .map((t) => (t.version ? `${t.name} v${t.version}` : t.name))
      .slice(0, 4) || [];

  const infra = technologies
    .filter((t) => ["Server / CDN", "Language / Runtime"].includes(t.category))
    .map((t) => t.name);

  const architectureParts: string[] = [];
  if (wordPress.isWordPress) {
    architectureParts.push(
      `Website berjalan di CMS WordPress${wordPress.theme ? ` (theme "${wordPress.theme}")` : ""}${wordPress.plugins.length > 0 ? ` dengan ${wordPress.plugins.length} plugin terdeteksi` : ""}`
    );
  } else if (cmsOrFramework.length > 0) {
    architectureParts.push(`Dibangun menggunakan ${cmsOrFramework.join(", ")}`);
  } else {
    architectureParts.push("Menggunakan HTML/CSS/JS custom atau static site tanpa signature CMS besar");
  }

  if (infra.length > 0) {
    architectureParts.push(`layanan server/CDN ${infra.join(" & ")}`);
  }

  const architectureSummary = `${architectureParts.join(" dan ")}.`;

  // Build readable Indonesian narrative ("Ini web apa")
  const topicSubject = seo.title
    ? `"${seo.title.slice(0, 90)}"`
    : hostname;
  const descNote = seo.metaDescription
    ? ` Fokus halamannya menjelaskan: "${seo.metaDescription.slice(0, 140)}${seo.metaDescription.length > 140 ? "..." : ""}"`
    : seo.h1Text[0]
      ? ` Heading utama halaman menyorot: "${seo.h1Text[0].slice(0, 100)}".`
      : "";

  const summary = `${hostname} (${topicSubject}) teridentifikasi sebagai ${siteType}.${descNote} Secara teknis, ${architectureSummary.charAt(0).toLowerCase()}${architectureSummary.slice(1)}`;

  if (signals.length === 0) {
    signals.push("Klasifikasi disimpulkan dari judul halaman, struktur heading, dan stack teknologi.");
  }

  return {
    siteType,
    confidence,
    summary,
    architectureSummary,
    signals,
  };
}

export function buildRemediationPlan(params: {
  wordPress: WordPressDetails;
  performance: PerformanceMetrics;
  buttonAudit: ButtonAuditSummary;
  linkAudit: LinkAuditSummary;
  seo: SeoAndMetaSummary;
  consoleErrors: string[];
  pageErrors: string[];
}): RemediationAction[] {
  const actions: RemediationAction[] = [];

  // 1. Unclickable buttons (High priority)
  if (params.buttonAudit.unclickableCount > 0) {
    const issueTypes = new Set(params.buttonAudit.issues.map((i) => i.issueType));
    const hints: string[] = [];
    if (issueTypes.has("obstructed_by_overlay")) {
      hints.push("perbaiki z-index/padding sticky header atau modal yang menutupi tombol");
    }
    if (issueTypes.has("dead_href_or_no_action")) {
      hints.push('ganti link href="#" dengan URL tujuan valid atau elemen <button> dengan handler');
    }
    if (issueTypes.has("pointer_events_none")) {
      hints.push("hapus CSS pointer-events: none pada elemen yang seharusnya aktif");
    }
    if (issueTypes.has("disabled")) {
      hints.push("pastikan kondisi disabled hanya aktif saat validasi form belum terpenuhi");
    }
    if (issueTypes.has("hidden_or_zero_size") || issueTypes.has("offscreen_unreachable")) {
      hints.push("periksa layout CSS agar elemen punya dimensi jelas dan berada dalam area viewport");
    }

    actions.push({
      priority: "high",
      area: "Interaktivitas & Tombol",
      issue: `${params.buttonAudit.unclickableCount} tombol/elemen interaktif tidak dapat diklik user.`,
      action:
        hints.length > 0
          ? `Periksa selector pada tab Audit Tombol lalu ${hints.join("; ")}.`
          : "Periksa selector tombol bermasalah pada tab Audit Tombol dan pastikan bisa diklik user.",
      impact: "Mencegah user gagal klik CTA, menu, atau tombol aksi penting (menaikkan konversi & UX).",
    });
  }

  // 2. Slow loading / TTFB / LCP (High or Medium)
  const loadMs = params.performance.loadTimeMs ?? 0;
  const ttfbMs = params.performance.ttfbMs ?? 0;
  const lcpMs = params.performance.lcpMs ?? 0;

  if (loadMs > 3000 || lcpMs > 2500 || params.performance.partialLoadTimedOut) {
    actions.push({
      priority: loadMs > 5000 || lcpMs > 4000 || params.performance.partialLoadTimedOut ? "high" : "medium",
      area: "Kecepatan Loading & Web Vitals",
      issue: params.performance.partialLoadTimedOut
        ? `Website mengalami lag berat: aset halaman tidak selesai dimuat penuh setelah ${(loadMs / 1000).toFixed(1)}+ detik.`
        : `Loading halaman lambat (Load: ${(loadMs / 1000).toFixed(2)} dtk${lcpMs ? `, LCP: ${(lcpMs / 1000).toFixed(2)} dtk` : ""}).`,
      action:
        "Konversi gambar ke WebP/AVIF, aktifkan lazy-loading gambar di bawah fold, minify CSS/JS, dan tunda script non-kritis (defer/async).",
      impact: "Mempercepat tampilan awal halaman dan menurunkan bounce rate pengunjung.",
    });
  }

  if (ttfbMs > 800) {
    actions.push({
      priority: ttfbMs > 1500 ? "high" : "medium",
      area: "Respons Server (TTFB)",
      issue: `Time to First Byte lambat (${ttfbMs} ms).`,
      action:
        params.wordPress.isWordPress
          ? "Aktifkan page caching (LiteSpeed Cache / WP Rocket / Cloudflare), optimasi query database, dan gunakan PHP 8.2+."
          : "Aktifkan full-page/API caching di CDN (Cloudflare/Vercel Edge) dan optimalkan query backend.",
      impact: "Memangkas waktu tunggu awal sebelum browser mulai merender halaman.",
    });
  }

  if (params.performance.totalTransferKb > 2048) {
    actions.push({
      priority: "medium",
      area: "Ukuran Payload Halaman",
      issue: `Total ukuran halaman cukup berat (${params.performance.totalTransferKb.toLocaleString("id-ID")} KB dalam ${params.performance.totalRequests} requests).`,
      action:
        "Aktifkan kompresi Brotli/Gzip di server, hapus font/library JS yang tidak terpakai, dan batasi ukuran gambar hero di bawah 200 KB.",
      impact: "Menghemat kuota user mobile dan mempercepat loading di jaringan lambat.",
    });
  }

  // 3. JS Runtime / Failed requests
  const totalJsErr = params.consoleErrors.length + params.pageErrors.length;
  if (totalJsErr > 0 || params.performance.failedRequestsCount > 0) {
    actions.push({
      priority: totalJsErr > 0 ? "high" : "medium",
      area: "Stabilitas Frontend & Asset",
      issue: `Terdapat ${totalJsErr} error JavaScript dan ${params.performance.failedRequestsCount} request asset gagal dimuat.`,
      action:
        "Buka tab Link, SEO & Console serta tab Speed untuk melacak script/asset 404/5xx lalu perbaiki path atau error runtime-nya.",
      impact: "Menghindari fitur interaktif (modal, dropdown, checkout) mati mendadak akibat error JS.",
    });
  }

  // 4. Broken links
  if (params.linkAudit.brokenCount > 0) {
    actions.push({
      priority: "medium",
      area: "Tautan Rusak (Broken Links)",
      issue: `${params.linkAudit.brokenCount} tautan mengembalikan status error (404/5xx/timeout).`,
      action: "Perbarui URL yang mati ke halaman tujuan aktif atau pasang redirect 301 yang sesuai.",
      impact: "Menjaga kepercayaan pengunjung dan mencegah penurunan peringkat SEO.",
    });
  }

  // 5. WordPress specific optimization/security
  if (params.wordPress.isWordPress) {
    actions.push({
      priority: params.wordPress.plugins.length > 10 ? "medium" : "low",
      area: "Optimasi & Keamanan WordPress",
      issue: `WordPress terdeteksi (${params.wordPress.plugins.length} plugin terekspos${params.wordPress.version ? `, versi ${params.wordPress.version} terlihat di meta` : ""}).`,
      action:
        "Nonaktifkan plugin yang tidak benar-benar dipakai, hapus meta generator versi WordPress, dan batasi akses endpoint /wp-json/ bila tidak diperlukan publik.",
      impact: "Mengurangi risiko celah keamanan plugin serta meringankan beban CSS/JS di frontend.",
    });
  }

  // 6. SEO & Accessibility
  if (
    !params.seo.metaDescription ||
    params.seo.h1Count === 0 ||
    params.seo.imagesWithoutAlt > 0 ||
    !params.seo.hasViewportMeta
  ) {
    const seoGaps: string[] = [];
    if (!params.seo.metaDescription) seoGaps.push("tambahkan <meta name=\"description\">");
    if (params.seo.h1Count === 0) seoGaps.push("tambahkan 1 tag <h1> utama");
    if (params.seo.imagesWithoutAlt > 0) {
      seoGaps.push(`isi atribut alt pada ${params.seo.imagesWithoutAlt} gambar`);
    }
    if (!params.seo.hasViewportMeta) seoGaps.push("tambahkan meta viewport responsif");

    actions.push({
      priority: "low",
      area: "SEO & Aksesibilitas",
      issue: "Masih ada kelengkapan metadata SEO dan aksesibilitas gambar yang kurang.",
      action: `Lakukan perbaikan: ${seoGaps.join(", ")}.`,
      impact: "Meningkatkan visibilitas di hasil pencarian Google (CTR) dan aksesibilitas screen reader.",
    });
  }

  if (actions.length === 0) {
    actions.push({
      priority: "low",
      area: "Pemeliharaan Berkala",
      issue: "Tidak ditemukan masalah kritis saat pemindaian.",
      action:
        "Jadwalkan re-scan berkala setelah update konten/plugin/deploy untuk memantau konsistensi load time dan tombol interaktif.",
      impact: "Menjaga performa dan keandalan website tetap optimal dari waktu ke waktu.",
    });
  }

  return actions;
}

export function buildClientFriendlySummary(params: {
  hostname: string;
  healthScore: number;
  wordPress: WordPressDetails;
  technologies: DetectedTechnology[];
  classification?: WebsiteClassification;
  performance?: PerformanceMetrics;
  buttonAudit?: ButtonAuditSummary;
  linkAudit?: LinkAuditSummary;
  loginCheck?: LoginPageCheck;
  weightAudit?: WebsiteWeightSummary;
  securityAudit?: SecurityAuditSummary;
  consoleErrorsCount: number;
}): ClientFriendlySummary {
  const {
    hostname,
    healthScore,
    wordPress,
    technologies,
    classification,
    performance,
    buttonAudit,
    linkAudit,
    loginCheck,
    weightAudit,
    securityAudit,
    consoleErrorsCount,
  } = params;

  const isCompromised = Boolean(securityAudit?.compromiseIndicators?.detected);

  const healthLevel: ClientFriendlySummary["healthLevel"] = isCompromised
    ? "danger"
    : healthScore >= 80
      ? "healthy"
      : healthScore >= 55
        ? "warning"
        : "danger";

  const healthHeadline = isCompromised
    ? "DARURAT KEAMANAN / TERINDIKASI DISUSUPI"
    : healthLevel === "danger"
      ? "BAHAYA / PERLU PERBAIKAN SEGERA"
      : healthLevel === "warning"
        ? "CUKUP BAIK, MASIH ADA KENDALA"
        : "SEHAT & LAYAK DIGUNAKAN";

  const healthRiskDescription = isCompromised
    ? `${securityAudit?.compromiseIndicators?.summaryPlain ?? "Terdeteksi indikasi konten berbahaya/peretasan pada halaman."} Segera lakukan pembersihan bersama tim IT agar reputasi organisasi tidak terdampak.`
    : healthLevel === "danger"
      ? `Skor kesehatan website masih rendah (${healthScore}/100). Jika dibiarkan, pengunjung atau calon donatur berisiko langsung menutup halaman karena terlalu lama terbuka, gagal menekan tombol penting, dan kepercayaan terhadap layanan online menurun.`
      : healthLevel === "warning"
        ? `Skor kesehatan berada di tingkat menengah (${healthScore}/100). Website sudah bisa dibuka, tetapi masih ada hambatan kecepatan atau kendala tombol/tautan yang dapat mengganggu kenyamanan pengunjung terutama dari HP.`
        : `Skor kesehatan website sangat baik (${healthScore}/100). Halaman terbuka nyaman, tombol utama bekerja normal, dan siap melayani pengunjung maupun donatur.`;

  const archReadable = wordPress.isWordPress
    ? `sistem WordPress${wordPress.theme ? ` (tampilan tema "${wordPress.theme}")` : ""}`
    : `coding khusus / custom (${formatArchitectureLabel(wordPress, technologies)})`;

  const siteTypeReadable = classification?.siteType ?? "Website Informasi & Layanan";
  const websiteOverviewPlain = `${hostname} merupakan ${siteTypeReadable} yang dibangun menggunakan ${archReadable}. ${
    wordPress.isWordPress
      ? "Pengelola dapat memperbarui konten lewat dashboard WordPress, namun perlu rutin menjaga update plugin agar website tidak berat atau rentan."
      : "Karena dibangun dengan coding khusus (bukan WordPress), tampilan dan fitur bisa lebih fleksibel serta ringan asalkan dikelola oleh tim developer."
  }`;

  const loadMs = performance?.loadTimeMs ?? null;
  const loadSecText = loadMs !== null ? `${(loadMs / 1000).toFixed(2)} detik` : "belum terukur";
  let speedStatusText = "berjalan cukup normal";
  if (performance?.partialLoadTimedOut) {
    speedStatusText =
      "mengalami lag berat / ada file gambar atau script yang macet sehingga halaman belum selesai dimuat penuh meski sudah ditunggu lama";
  } else if (loadMs !== null) {
    if (loadMs > 4000) {
      speedStatusText =
        "tergolong lambat (ideal di bawah 2 detik) — pengunjung di jaringan seluler berisiko menunggu lama atau menutup halaman";
    } else if (loadMs > 2200) {
      speedStatusText =
        "agak terasa menunggu (ideal di bawah 2 detik) — masih bisa dipercepat agar pengunjung lebih betah";
    } else {
      speedStatusText = "tergolong cepat dan nyaman dibuka";
    }
  }

  const loginSpeedSentence = loginCheck
    ? loginCheck.reachable
      ? ` Halaman masuk/login (${loginCheck.url}) merespons dalam ${(loginCheck.loadTimeMs / 1000).toFixed(2)} detik.`
      : ` Halaman masuk/login (${loginCheck.url}) terdeteksi gagal dibuka (status ${loginCheck.httpStatus ?? "error"}).`
    : "";

  const speedPlain = `Saat dibuka, halaman utama membutuhkan waktu sekitar ${loadSecText}, sehingga ${speedStatusText}.${loginSpeedSentence}`;

  const totalBtn = buttonAudit?.totalScanned ?? 0;
  const badBtn = buttonAudit?.unclickableCount ?? 0;
  const buttonsPlain =
    totalBtn === 0
      ? "Belum ada tombol interaktif yang dapat diuji pada halaman ini."
      : badBtn > 0
        ? `Dari ${totalBtn} tombol dan menu yang dicek, ada ${badBtn} tombol yang tidak bisa diklik (terhalang elemen lain, tujuan link masih kosong/#, atau dinonaktifkan). Ini bisa membuat pengunjung bingung saat ingin menekan tombol donasi, daftar, atau menu.`
        : `Semua ${totalBtn} tombol dan tautan menu yang diperiksa dapat diklik dengan normal tanpa ada yang macet.`;

  const topProblemsPlain: string[] = [];
  const nextStepsPlain: string[] = [];

  if (isCompromised && securityAudit?.compromiseIndicators) {
    topProblemsPlain.push(
      `${securityAudit.compromiseIndicators.category}: ${securityAudit.compromiseIndicators.evidence.join(", ")}.`
    );
    nextStepsPlain.push(
      "Segera hubungi tim IT/hosting untuk mengganti seluruh kata sandi, membersihkan file terinfeksi/injeksi spam, dan memulihkan website dari backup bersih."
    );
  }

  if (performance?.partialLoadTimedOut) {
    topProblemsPlain.push(
      `Website mengalami lag berat: halaman tidak selesai terbuka penuh meski sudah ditunggu ${loadSecText} (ada gambar/file yang macet).`
    );
    nextStepsPlain.push(
      "Cek file gambar atau script pihak ketiga yang terlalu berat/gagal dimuat agar halaman bisa langsung terbuka tuntas."
    );
  } else if (loadMs !== null && loadMs > 3000) {
    topProblemsPlain.push(
      `Halaman butuh waktu ${loadSecText} untuk terbuka penuh (terasa lambat bagi pengguna HP).`
    );
    nextStepsPlain.push(
      "Perkecil ukuran foto/banner di halaman depan dan aktifkan penyimpanan cache agar website terbuka di bawah 2 detik."
    );
  }

  if (badBtn > 0) {
    topProblemsPlain.push(
      `Terdapat ${badBtn} tombol atau menu yang tidak bisa diklik oleh pengunjung.`
    );
    nextStepsPlain.push(
      "Minta tim IT/admin memeriksa daftar tombol bermasalah di bagian Lampiran Teknis di bawah agar semua tombol donasi & menu aktif."
    );
  }

  if ((linkAudit?.brokenCount ?? 0) > 0) {
    topProblemsPlain.push(
      `Ditemukan ${linkAudit?.brokenCount} tautan/link halaman yang mati (error 404/tidak ditemukan).`
    );
    nextStepsPlain.push("Perbaiki atau hapus link halaman yang sudah tidak aktif.");
  }

  if (consoleErrorsCount > 0 || (performance?.failedRequestsCount ?? 0) > 0) {
    topProblemsPlain.push(
      `Ada ${consoleErrorsCount + (performance?.failedRequestsCount ?? 0)} gangguan teknis ringan di latar belakang (script error atau gambar/file gagal dimuat).`
    );
    nextStepsPlain.push(
      "Berikan daftar error di Lampiran Teknis bawah kepada developer agar tidak mengganggu fitur interaktif."
    );
  }

  if (wordPress.isWordPress && wordPress.plugins.length > 10) {
    topProblemsPlain.push(
      `Website memakai cukup banyak plugin WordPress (${wordPress.plugins.length} plugin aktif) yang berpotensi memperlambat loading.`
    );
    nextStepsPlain.push("Matikan plugin WordPress yang sudah tidak digunakan.");
  }

  if (weightAudit && (weightAudit.level === "heavy" || weightAudit.level === "very_heavy")) {
    topProblemsPlain.push(
      `Ukuran halaman ${weightAudit.levelLabel} (${(weightAudit.totalKb / 1024).toFixed(2)} MB) sehingga boros kuota dan berat dibuka di HP.`
    );
    nextStepsPlain.push(
      "Kompres gambar paling besar dan kurangi file script yang membebani halaman."
    );
  }

  if (securityAudit && securityAudit.riskLevel !== "low_risk") {
    topProblemsPlain.push(
      `Keamanan website berstatus ${securityAudit.riskLabel} (Skor ${securityAudit.score}/100).`
    );
    nextStepsPlain.push(
      "Minta tim IT/hosting memasang proteksi header keamanan (CSP, HSTS, X-Frame-Options) dan menyembunyikan informasi versi server/CMS."
    );
  }

  if (topProblemsPlain.length === 0) {
    topProblemsPlain.push("Tidak ditemukan masalah berat yang mengganggu pengunjung.");
    nextStepsPlain.push(
      "Lakukan pengecekan ulang secara berkala (misal sebulan sekali) untuk menjaga kecepatan dan keandalan tombol."
    );
  }

  const weightPlain = weightAudit?.plainExplanation;
  const securityPlain = securityAudit?.plainExplanation;

  return {
    healthLevel,
    healthHeadline,
    healthRiskDescription,
    websiteOverviewPlain,
    speedPlain,
    buttonsPlain,
    weightPlain,
    securityPlain,
    topProblemsPlain,
    nextStepsPlain,
  };
}

export function deriveClientSummaryFromReport(report: ScanReport): ClientFriendlySummary {
  if (report.clientSummary) return report.clientSummary;
  return buildClientFriendlySummary({
    hostname: report.hostname,
    healthScore: report.healthScore ?? 0,
    wordPress: report.wordPress,
    technologies: report.technologies,
    classification: report.classification,
    performance: report.performance,
    buttonAudit: report.buttonAudit,
    linkAudit: report.linkAudit,
    loginCheck: report.loginCheck,
    weightAudit: report.weightAudit,
    securityAudit: report.securityAudit,
    consoleErrorsCount: report.consoleErrors.length + report.pageErrors.length,
  });
}
