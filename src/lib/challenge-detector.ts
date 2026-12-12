export interface SecurityChallengeInfo {
  provider: string;
  reason: string;
  rayId?: string;
}

export interface ChallengeDetectionInput {
  title: string;
  html: string;
  bodyText: string;
  headers: Record<string, string>;
  httpStatus?: number;
}

function getHeader(headers: Record<string, string>, key: string): string {
  const target = key.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) return v;
  }
  return "";
}

/**
 * Detects anti-bot, CAPTCHA, or security verification interstitial pages
 * (such as Cloudflare Turnstile/Bot Check) so the scanner stops instead of
 * mis-scoring the verification gate as the real website.
 */
export function detectSecurityChallenge(
  input: ChallengeDetectionInput
): SecurityChallengeInfo | null {
  const title = input.title.trim();
  const body = input.bodyText.trim();
  const html = input.html;
  const cfMitigated = getHeader(input.headers, "cf-mitigated");
  const cfRay = getHeader(input.headers, "cf-ray");

  const rayMatch =
    body.match(/Ray ID:\s*([a-z0-9]+)/i) || html.match(/Ray ID:\s*([a-z0-9]+)/i);
  const rayId = rayMatch?.[1] || (cfRay ? cfRay.split("-")[0] : undefined);

  // 1. Explicit Cloudflare mitigation header
  if (/challenge/i.test(cfMitigated)) {
    return {
      provider: "Cloudflare",
      reason: "Server mengembalikan header cf-mitigated: challenge (verifikasi bot Cloudflare).",
      rayId,
    };
  }

  // 2. Cloudflare security verification / Turnstile / "Just a moment..." interstitial
  const hasCfChallengeMarker =
    /performing security verification/i.test(body) ||
    /performing security verification/i.test(title) ||
    /just a moment\.\.\./i.test(title) ||
    /attention required!\s*\|\s*cloudflare/i.test(title) ||
    /cdn-cgi\/challenge-platform/i.test(html) ||
    (/challenges\.cloudflare\.com\/turnstile/i.test(html) && body.length < 1500) ||
    (/verifies you are not a bot/i.test(body) && /cloudflare/i.test(body));

  if (hasCfChallengeMarker) {
    return {
      provider: "Cloudflare",
      reason:
        "Halaman tertahan di layar 'Performing security verification' / Cloudflare Bot Protection sehingga isi asli website tidak dapat dibaca crawler.",
      rayId,
    };
  }

  // 3. Other common WAF / CAPTCHA interstitial gates (only when page content looks like a gate)
  const looksLikeInterstitial = body.length < 1800;
  if (looksLikeInterstitial) {
    if (
      /verify you are human|are you a robot|i am not a robot/i.test(body) &&
      (/hcaptcha\.com/i.test(html) || /recaptcha/i.test(html) || /altcha/i.test(html))
    ) {
      return {
        provider: "CAPTCHA / Anti-Bot",
        reason:
          "Website dilindungi halaman verifikasi manusia (CAPTCHA) sebelum konten utama dapat diakses.",
      };
    }

    if (
      (input.httpStatus === 403 || input.httpStatus === 429 || input.httpStatus === 503) &&
      (/ddos-guard/i.test(html) ||
        /incapsula/i.test(html) ||
        /sucuri website firewall/i.test(html) ||
        /checking your browser/i.test(body))
    ) {
      return {
        provider: "WAF / Anti-Bot Firewall",
        reason: `Akses ditahan oleh firewall anti-bot (HTTP ${input.httpStatus}).`,
      };
    }
  }

  return null;
}
