export interface FailureExplanation {
  categoryLabel: string;
  headline: string;
  plainExplanation: string;
  impactPlain: string;
  recommendations: string[];
  cleanTechnicalError: string;
}

const ANSI_ESCAPE_PATTERN = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");

export function stripAnsiCodes(text: string): string {
  return text.replace(ANSI_ESCAPE_PATTERN, "").replace(/\[2m|\[22m/g, "").trim();
}

export function explainScanFailure(
  rawError: string | undefined,
  targetUrl: string
): FailureExplanation {
  const clean = stripAnsiCodes(rawError ?? "Website gagal dimuat saat pemeriksaan.");
  const lower = clean.toLowerCase();

  if (lower.includes("err_connection_timed_out") || lower.includes("timeout")) {
    return {
      categoryLabel: "CONNECTION TIMED OUT",
      headline: "Server Website Tidak Merespons (Timeout)",
      plainExplanation: `Server tujuan untuk ${targetUrl} tidak memberikan balasan hingga batas waktu tunggu habis. Halaman sama sekali tidak dapat dibuka saat audit dilakukan.`,
      impactPlain:
        "Pengunjung, calon donatur, maupun mesin pencari Google tidak dapat mengakses website Anda. Jika berlangsung lama, reputasi layanan dan peringkat di Google akan turun.",
      recommendations: [
        "Periksa status server/hosting atau VPS di penyedia layanan (apakah server sedang down, kehabisan resource CPU/RAM, atau masa aktif hosting habis).",
        "Pastikan firewall server atau penyedia CDN tidak memblokir koneksi masuk pada port HTTPS/HTTP.",
        "Lakukan uji akses dari jaringan berbeda dan aktifkan monitoring uptime otomatis.",
      ],
      cleanTechnicalError: clean,
    };
  }

  if (lower.includes("err_name_not_resolved") || lower.includes("enotfound") || lower.includes("nxdomain")) {
    return {
      categoryLabel: "DNS / DOMAIN TIDAK AKTIF",
      headline: "Nama Domain Tidak Ditemukan (DNS Error)",
      plainExplanation: `Alamat domain ${targetUrl} tidak memiliki catatan DNS aktif sehingga browser tidak tahu ke server mana harus menghubungkan pengunjung.`,
      impactPlain:
        "Website benar-benar offline dan menampilkan error 'This site can't be reached' di browser seluruh pengunjung.",
      recommendations: [
        "Periksa masa berlaku (expired date) nama domain di registrar tempat domain dibeli.",
        "Cek konfigurasi DNS A Record / CNAME / Nameserver apakah mengarah ke IP server yang benar.",
        "Jika domain baru dipindahkan, tunggu propagasi DNS selesai atau perbaiki zona DNS yang terhapus.",
      ],
      cleanTechnicalError: clean,
    };
  }

  if (lower.includes("err_connection_refused") || lower.includes("econnrefused")) {
    return {
      categoryLabel: "KONEKSI DITOLAK SERVER",
      headline: "Server Menolak Koneksi Masuk",
      plainExplanation: `Server untuk ${targetUrl} ditemukan, tetapi layanan web server (Nginx/Apache) menolak permintaan halaman.`,
      impactPlain:
        "Pengunjung gagal membuka website karena layanan web di server sedang mati atau dalam perawatan.",
      recommendations: [
        "Restart layanan web server (Nginx/Apache/LiteSpeed) atau container aplikasi di server.",
        "Periksa apakah port 80/443 aktif dan tidak terblokir firewall.",
      ],
      cleanTechnicalError: clean,
    };
  }

  if (lower.includes("err_cert_") || lower.includes("ssl") || lower.includes("certificate")) {
    return {
      categoryLabel: "SERTIFIKAT SSL BERMASALAH",
      headline: "Sertifikat Keamanan HTTPS (SSL) Kedaluwarsa atau Tidak Valid",
      plainExplanation: `Koneksi aman ke ${targetUrl} ditolak oleh browser karena sertifikat SSL tidak valid, salah domain, atau sudah habis masa berlakunya.`,
      impactPlain:
        "Browser menampilkan layar peringatan bahaya merah ('Your connection is not private') sehingga hampir semua pengunjung langsung batal masuk.",
      recommendations: [
        "Perbarui / terbitkan ulang sertifikat SSL (misal Let's Encrypt / AutoSSL di cPanel / Cloudflare SSL).",
        "Pastikan sertifikat mencakup versi www maupun non-www domain.",
      ],
      cleanTechnicalError: clean,
    };
  }

  if (lower.includes("err_too_many_redirects")) {
    return {
      categoryLabel: "REDIRECT LOOP",
      headline: "Pengalihan Halaman Berputar Tanpa Henti",
      plainExplanation: `Website ${targetUrl} terus-menerus mengalihkan alamat bolak-balik sehingga browser membatalkan pembukaan halaman.`,
      impactPlain:
        "Website tidak bisa dibuka sama sekali baik di HP maupun desktop meskipun servernya menyala.",
      recommendations: [
        "Periksa pengaturan SSL/HTTPS di Cloudflare (ubah dari Flexible ke Full/Strict jika server sudah memakai SSL).",
        "Cek aturan redirect di file .htaccess, Nginx config, atau pengaturan Site URL WordPress.",
      ],
      cleanTechnicalError: clean,
    };
  }

  return {
    categoryLabel: "GAGAL DIAKSES",
    headline: "Website Tidak Dapat Dimuat Saat Audit",
    plainExplanation: `Pemeriksaan otomatis tidak berhasil memuat halaman ${targetUrl} karena kendala jaringan, server tujuan tidak merespons, atau akses ditolak.`,
    impactPlain:
      "Pengunjung berisiko gagal membuka website dan layanan digital organisasi menjadi terhambat.",
    recommendations: [
      "Pastikan domain dan server hosting aktif serta dapat diakses dari jaringan publik.",
      "Periksa log error web server atau hubungi penyedia hosting untuk pengecekan koneksi.",
    ],
    cleanTechnicalError: clean,
  };
}
