import type {
  CompromiseIndicator,
  SecurityAuditSummary,
  SecurityCheckFinding,
  WebsiteWeightSummary,
  WordPressDetails,
} from "@/types/scan";

export interface ResourceEntryInput {
  url: string;
  initiatorType: string;
  bytes: number;
}

export interface CookieMetadataInput {
  name: string;
  httpOnly: boolean;
  secure: boolean;
  sameSite?: string;
}

function formatKbToReadable(kb: number): string {
  if (kb >= 1024) {
    return `${(kb / 1024).toFixed(2)} MB`;
  }
  return `${kb.toLocaleString("id-ID")} KB`;
}

export function analyzeWebsiteWeight(params: {
  totalTransferKb: number;
  totalRequests: number;
  resources: ResourceEntryInput[];
}): WebsiteWeightSummary {
  let imagesBytes = 0;
  let scriptsBytes = 0;
  let stylesBytes = 0;
  let fontsBytes = 0;
  let otherBytes = 0;

  const assetList: Array<{ url: string; resourceType: string; sizeKb: number }> = [];

  for (const r of params.resources) {
    const bytes = Math.max(0, r.bytes);
    const type = r.initiatorType.toLowerCase();
    const urlLower = r.url.toLowerCase();

    if (
      type === "img" ||
      type === "image" ||
      /\.(png|jpe?g|webp|gif|avif|svg)(\?|$)/i.test(urlLower)
    ) {
      imagesBytes += bytes;
    } else if (type === "script" || /\.m?js(\?|$)/i.test(urlLower)) {
      scriptsBytes += bytes;
    } else if (type === "link" || type === "css" || /\.css(\?|$)/i.test(urlLower)) {
      stylesBytes += bytes;
    } else if (type === "font" || /\.(woff2?|ttf|otf|eot)(\?|$)/i.test(urlLower)) {
      fontsBytes += bytes;
    } else {
      otherBytes += bytes;
    }

    if (bytes > 0) {
      assetList.push({
        url: r.url,
        resourceType: r.initiatorType || "other",
        sizeKb: Math.round(bytes / 1024),
      });
    }
  }

  const imagesKb = Math.round(imagesBytes / 1024);
  const scriptsKb = Math.round(scriptsBytes / 1024);
  const stylesKb = Math.round(stylesBytes / 1024);
  const fontsKb = Math.round(fontsBytes / 1024);
  const knownSumKb = imagesKb + scriptsKb + stylesKb + fontsKb;
  const totalKb = Math.max(params.totalTransferKb, knownSumKb + Math.round(otherBytes / 1024));
  const otherKb = Math.max(0, totalKb - knownSumKb);

  const heaviestAssets = assetList
    .sort((a, b) => b.sizeKb - a.sizeKb)
    .slice(0, 6);

  let level: WebsiteWeightSummary["level"] = "light";
  let levelLabel = "Ringan (< 1 MB)";
  if (totalKb > 5120) {
    level = "very_heavy";
    levelLabel = "Sangat Berat (> 5 MB)";
  } else if (totalKb > 2560) {
    level = "heavy";
    levelLabel = "Berat (2.5 – 5 MB)";
  } else if (totalKb > 1024) {
    level = "moderate";
    levelLabel = "Sedang (1 – 2.5 MB)";
  }

  // Identify largest category in plain Indonesian
  const categoryPairs: Array<{ name: string; kb: number }> = [
    { name: "foto/gambar", kb: imagesKb },
    { name: "file script/kode program", kb: scriptsKb },
    { name: "tampilan CSS", kb: stylesKb },
    { name: "font huruf", kb: fontsKb },
  ];
  const topCat = categoryPairs.sort((a, b) => b.kb - a.kb)[0];
  const culpritNote =
    topCat && topCat.kb > 0
      ? ` Beban paling besar berasal dari ${topCat.name} (${formatKbToReadable(topCat.kb)}).`
      : "";

  const plainExplanation =
    level === "very_heavy" || level === "heavy"
      ? `Website tergolong ${levelLabel} dengan total ukuran ${formatKbToReadable(totalKb)} (${params.totalRequests} file dimuat).${culpritNote} Untuk pengunjung HP dengan kuota atau sinyal terbatas, ukuran ini membuat halaman lambat terbuka dan boros kuota.`
      : level === "moderate"
        ? `Total ukuran website sebesar ${formatKbToReadable(totalKb)} (${params.totalRequests} file), tergolong cukup wajar namun masih bisa diringankan.${culpritNote}`
        : `Website tergolong ringan (${formatKbToReadable(totalKb)} dari ${params.totalRequests} file), sehingga hemat kuota dan cepat dibuka di HP.`;

  return {
    totalKb,
    totalRequests: params.totalRequests,
    level,
    levelLabel,
    breakdownKb: {
      imagesKb,
      scriptsKb,
      stylesKb,
      fontsKb,
      otherKb,
    },
    heaviestAssets,
    plainExplanation,
  };
}

function getHeader(headers: Record<string, string>, name: string): string {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) return v;
  }
  return "";
}

const DEFACEMENT_PHRASES = [
  "hacked by",
  "defaced by",
  "pwned by",
  "owned by",
  "touched by",
  "greetz to",
];

const GAMBLING_SPAM_PHRASES = [
  "slot gacor",
  "slot online",
  "judi online",
  "judi slot",
  "situs slot",
  "daftar slot",
  "togel online",
  "bandar togel",
  "toto slot",
  "rtp live",
  "maxwin",
  "sbobet",
  "depo pulsa",
  "gacor hari ini",
  "pragmatic play",
  "pg soft",
  "slot88",
  "slot777",
];

function detectPassiveCompromise(html: string, finalUrl: string): CompromiseIndicator | undefined {
  if (!html) return undefined;

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "";
  const descMatch =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)?.[1] ??
    html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i)?.[1] ??
    "";
  const h1Matches = Array.from(html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi))
    .map((m) => m[1].replace(/<[^>]+>/g, " "))
    .join(" ");

  const headText = `${titleMatch} ${descMatch} ${h1Matches}`.toLowerCase();
  const bodyPlain = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .toLowerCase();

  const evidence: string[] = [];

  // 1. Check defacement markers
  for (const phrase of DEFACEMENT_PHRASES) {
    if (headText.includes(phrase) || bodyPlain.includes(phrase)) {
      evidence.push(`Teks defacement: "${phrase}"`);
    }
  }
  if (evidence.length > 0) {
    return {
      detected: true,
      category: "Indikasi Defacement (Perubahan Halaman Tidak Sah)",
      evidence: evidence.slice(0, 4),
      summaryPlain:
        "Halaman website menampilkan teks khas defacement/peretasan. Tampilan kemungkinan telah diubah oleh pihak tidak berwenang.",
    };
  }

  // 2. Check gambling/slot SEO spam injection
  const headSpamHits = GAMBLING_SPAM_PHRASES.filter((p) => headText.includes(p));
  const bodySpamHits = GAMBLING_SPAM_PHRASES.filter((p) => bodyPlain.includes(p));

  if (headSpamHits.length >= 1 || bodySpamHits.length >= 2) {
    const combined = Array.from(new Set([...headSpamHits, ...bodySpamHits]));
    return {
      detected: true,
      category: "Indikasi Injeksi Konten Judi / Slot Spam",
      evidence: combined.slice(0, 5).map((k) => `Kata kunci injeksi: "${k}"`),
      summaryPlain:
        "Terdeteksi kata kunci promosi judi/slot online disisipkan di halaman website (umumnya akibat celah plugin WordPress atau akun admin yang disusupi).",
    };
  }

  // 3. Suspicious meta refresh redirecting to external unrelated domain
  const metaRefresh = html.match(
    /<meta[^>]+http-equiv=["']refresh["'][^>]+content=["'][^"']*url=([^"'\s>]+)/i
  )?.[1];
  if (metaRefresh && /^https?:\/\//i.test(metaRefresh)) {
    try {
      const targetHost = new URL(finalUrl).hostname.replace(/^www\./, "");
      const redirectHost = new URL(metaRefresh).hostname.replace(/^www\./, "");
      if (targetHost && redirectHost && targetHost !== redirectHost) {
        return {
          detected: true,
          category: "Indikasi Redirect Eksternal Mencurigakan",
          evidence: [`Meta-refresh mengarah ke domain lain: ${redirectHost}`],
          summaryPlain:
            "Halaman mengandung pengalihan otomatis (meta-refresh) ke domain eksternal yang berbeda, yang sering dipakai pada kasus penyusupan redirect spam.",
        };
      }
    } catch {
      // ignore malformed URL
    }
  }

  return undefined;
}

export function analyzePassiveSecurity(params: {
  finalUrl: string;
  headers: Record<string, string>;
  html: string;
  wordPress: WordPressDetails;
  cookies: CookieMetadataInput[];
  resourceUrls: string[];
  insecureFormActionsCount: number;
}): SecurityAuditSummary {
  const findings: SecurityCheckFinding[] = [];
  const missingHeaders: string[] = [];
  const exposedInfo: string[] = [];
  let score = 100;

  const isHttps = params.finalUrl.toLowerCase().startsWith("https://");

  // 1. HTTPS check
  if (!isHttps) {
    score -= 35;
    findings.push({
      id: "no-https",
      severity: "high",
      title: "Website tidak menggunakan HTTPS (tidak terenkripsi)",
      detail: `URL berjalan di HTTP biasa (${params.finalUrl}).`,
      impactPlain:
        "Data pengunjung/donatur (seperti form nama, nomor HP, atau login) dapat disadap di jaringan publik dan browser memberi peringatan 'Not Secure'.",
      recommendation: "Pasang sertifikat SSL (Let's Encrypt / Cloudflare) dan paksa redirect HTTP ke HTTPS.",
    });
  } else {
    findings.push({
      id: "https-ok",
      severity: "good",
      title: "Koneksi sudah terenkripsi HTTPS",
      detail: "Website menggunakan protokol HTTPS.",
      impactPlain: "Komunikasi antara browser pengunjung dan server sudah terlindungi SSL/TLS.",
      recommendation: "Pastikan sertifikat SSL diperpanjang otomatis sebelum masa berlakunya habis.",
    });
  }

  // 2. Mixed content check (HTTPS page loading http:// assets)
  const mixedResources = isHttps
    ? params.resourceUrls.filter((u) => /^http:\/\//i.test(u))
    : [];
  if (mixedResources.length > 0) {
    score -= Math.min(18, mixedResources.length * 6);
    findings.push({
      id: "mixed-content",
      severity: "high",
      title: `${mixedResources.length} aset dimuat melalui HTTP tidak terenkripsi (Mixed Content)`,
      detail: `Contoh: ${mixedResources[0]}`,
      impactPlain:
        "Sebagian gambar atau script masih dipanggil lewat jalur tidak aman, sehingga bisa diblokir browser atau merusak gembok keamanan.",
      recommendation: "Ubah seluruh URL gambar/script/CSS internal maupun eksternal ke https://.",
    });
  }

  // 3. Insecure form submission
  if (params.insecureFormActionsCount > 0) {
    score -= 15;
    findings.push({
      id: "insecure-form",
      severity: "high",
      title: `${params.insecureFormActionsCount} form mengirim data ke alamat HTTP tidak terenkripsi`,
      detail: "Ditemukan <form action='http://...'> di halaman.",
      impactPlain: "Isian formulir pengunjung berisiko terbaca pihak lain saat dikirim.",
      recommendation: "Ubah target action formulir agar selalu menggunakan HTTPS.",
    });
  }

  // 4. Security Response Headers (HSTS, CSP, Clickjacking, X-Content-Type-Options, Referrer-Policy)
  const hsts = getHeader(params.headers, "strict-transport-security");
  if (isHttps && !hsts) {
    score -= 8;
    missingHeaders.push("Strict-Transport-Security (HSTS)");
    findings.push({
      id: "missing-hsts",
      severity: "medium",
      title: "Header Strict-Transport-Security (HSTS) belum aktif",
      detail: "Server belum memerintahkan browser untuk selalu memaksa HTTPS.",
      impactPlain:
        "Pengunjung yang mengetik alamat tanpa https:// masih sempat lewat jalur HTTP biasa sebelum dialihkan.",
      recommendation:
        "Tambahkan header Strict-Transport-Security: max-age=31536000; includeSubDomains.",
    });
  }

  const csp = getHeader(params.headers, "content-security-policy");
  if (!csp) {
    score -= 12;
    missingHeaders.push("Content-Security-Policy (CSP)");
    findings.push({
      id: "missing-csp",
      severity: "medium",
      title: "Content-Security-Policy (CSP) belum dikonfigurasi",
      detail: "Tidak ada header CSP untuk membatasi asal script yang boleh dijalankan browser.",
      impactPlain:
        "Jika ada celah sisipan kode berbahaya (XSS) di website/plugin, browser tidak punya pagar tambahan untuk memblokir script asing tersebut.",
      recommendation:
        "Terapkan header Content-Security-Policy secara bertahap agar hanya script dari domain tepercaya yang boleh berjalan.",
    });
  }

  const xfo = getHeader(params.headers, "x-frame-options");
  const hasCspFrameAncestors = /frame-ancestors/i.test(csp);
  if (!xfo && !hasCspFrameAncestors) {
    score -= 8;
    missingHeaders.push("X-Frame-Options");
    findings.push({
      id: "missing-xfo",
      severity: "medium",
      title: "Proteksi anti-Clickjacking (X-Frame-Options) belum terpasang",
      detail: "Website berpotensi disematkan di dalam <iframe> situs pihak ketiga.",
      impactPlain:
        "Situs penipuan bisa menempelkan halaman asli di dalam frame tersembunyi untuk menjebak klik pengunjung.",
      recommendation: "Tambahkan header X-Frame-Options: SAMEORIGIN atau CSP frame-ancestors 'self'.",
    });
  }

  const xcto = getHeader(params.headers, "x-content-type-options");
  if (!/nosniff/i.test(xcto)) {
    score -= 5;
    missingHeaders.push("X-Content-Type-Options");
    findings.push({
      id: "missing-xcto",
      severity: "low",
      title: "Header X-Content-Type-Options: nosniff belum aktif",
      detail: "Browser tidak dipaksa mengikuti tipe MIME file yang dikirim server.",
      impactPlain: "Risiko kecil browser salah mengeksekusi file unggahan sebagai script.",
      recommendation: "Aktifkan header X-Content-Type-Options: nosniff di web server/CDN.",
    });
  }

  const referrerPolicy = getHeader(params.headers, "referrer-policy");
  if (!referrerPolicy) {
    score -= 3;
    missingHeaders.push("Referrer-Policy");
  }

  // 5. Cookie security flags
  const insecureCookies = params.cookies.filter(
    (c) => (isHttps && !c.secure) || (/sess|token|auth|sid|wp/i.test(c.name) && !c.httpOnly)
  );
  if (insecureCookies.length > 0) {
    score -= 10;
    findings.push({
      id: "weak-cookies",
      severity: "medium",
      title: `${insecureCookies.length} cookie belum memiliki flag keamanan lengkap (Secure / HttpOnly)`,
      detail: `Nama cookie: ${insecureCookies.slice(0, 3).map((c) => c.name).join(", ")}`,
      impactPlain:
        "Cookie sesi login lebih rentan diakses oleh script asing atau dikirim lewat koneksi tidak aman.",
      recommendation: "Aktifkan atribut Secure, HttpOnly, dan SameSite=Lax/Strict pada cookie sesi.",
    });
  }

  // 6. Information / Server / WordPress exposure
  const poweredBy = getHeader(params.headers, "x-powered-by");
  const serverHeader = getHeader(params.headers, "server");
  if (poweredBy) {
    exposedInfo.push(`X-Powered-By: ${poweredBy}`);
  }
  if (serverHeader && /[\d.]+/.test(serverHeader)) {
    exposedInfo.push(`Server: ${serverHeader}`);
  }
  if (params.wordPress.isWordPress) {
    if (params.wordPress.version) {
      exposedInfo.push(`WordPress v${params.wordPress.version}`);
    }
    if (params.wordPress.restApiExposed) {
      exposedInfo.push("REST API /wp-json/ terbuka publik");
    }
    if (/xmlrpc\.php/i.test(params.html)) {
      exposedInfo.push("Endpoint xmlrpc.php terekspos di HTML");
      score -= 6;
    }
  }

  if (exposedInfo.length > 0) {
    score -= Math.min(10, exposedInfo.length * 3);
    findings.push({
      id: "info-disclosure",
      severity: "low",
      title: "Informasi versi server / CMS terlihat ke publik",
      detail: exposedInfo.join(" • "),
      impactPlain:
        "Pihak luar dapat dengan mudah mengetahui versi software/CMS yang dipakai untuk mencari celah yang cocok.",
      recommendation:
        "Sembunyikan header X-Powered-By, meta generator WordPress, serta nonaktifkan xmlrpc.php jika tidak dipakai.",
    });
  }

  const compromiseIndicators = detectPassiveCompromise(params.html, params.finalUrl);
  if (compromiseIndicators?.detected) {
    score -= 45;
    findings.unshift({
      id: "compromise-indicator",
      severity: "high",
      title: compromiseIndicators.category,
      detail: compromiseIndicators.evidence.join(" • "),
      impactPlain:
        "Website berpotensi telah disusupi pihak luar sehingga menampilkan konten spam/peretasan, merusak kredibilitas lembaga, dan berisiko diblokir browser/Google.",
      recommendation:
        "Segera ganti password admin CMS/cPanel/hosting, audit file & plugin yang baru dimodifikasi, hapus kode injeksi/backdoor, atau pulihkan dari backup bersih.",
    });
  }

  const clampedScore = Math.max(0, Math.min(100, Math.round(score)));
  const riskLevel: SecurityAuditSummary["riskLevel"] = compromiseIndicators?.detected
    ? "high_risk"
    : clampedScore >= 80
      ? "low_risk"
      : clampedScore >= 55
        ? "medium_risk"
        : "high_risk";

  const riskLabel = compromiseIndicators?.detected
    ? "TERINDIKASI PENYUSUPAN / RISIKO TINGGI"
    : riskLevel === "high_risk"
      ? "RENTAN / RISIKO TINGGI"
      : riskLevel === "medium_risk"
        ? "CUKUP AMAN (PERLU PENGERASAN)"
        : "TERLINDUNGI BAIK";

  const highCount = findings.filter((f) => f.severity === "high").length;
  const medCount = findings.filter((f) => f.severity === "medium").length;

  const plainExplanation = compromiseIndicators?.detected
    ? `PERINGATAN DARURAT (${clampedScore}/100): ${compromiseIndicators.summaryPlain}`
    : riskLevel === "high_risk"
      ? `Skor keamanan ${clampedScore}/100 (${riskLabel}). Ditemukan ${highCount} celah penting dan ${missingHeaders.length} proteksi header yang belum aktif—website lebih rentan terhadap penyadapan data atau sisipan script berbahaya.`
      : riskLevel === "medium_risk"
        ? `Skor keamanan ${clampedScore}/100 (${riskLabel}). Koneksi dasar sudah berjalan, tetapi masih ada ${medCount} proteksi penting (${missingHeaders.slice(0, 2).join(", ") || "pengamanan header/cookie"}) yang sebaiknya segera dipasang tim IT.`
        : `Skor keamanan ${clampedScore}/100 (${riskLabel}). Enkripsi HTTPS dan header keamanan dasar sudah terpasang dengan baik.`;

  return {
    score: clampedScore,
    riskLevel,
    riskLabel,
    isHttps,
    mixedContentCount: mixedResources.length,
    missingHeaders,
    exposedInfo,
    compromiseIndicators,
    findings,
    plainExplanation,
  };
}
