import type { DetectedTechnology, WordPressDetails } from "@/types/scan";

export interface TechDetectionInput {
  url: string;
  html: string;
  headers: Record<string, string>;
  scriptUrls: string[];
  stylesheetUrls: string[];
  metaTags: Array<{ name: string; property: string; content: string }>;
  globalHints: {
    hasNextData: boolean;
    hasNuxt: boolean;
    hasReactRoot: boolean;
    hasAngularVersion: boolean;
    hasVueApp: boolean;
    hasJquery: boolean;
    jqueryVersion?: string;
    hasWpBlockClass: boolean;
    hasShopifyObj: boolean;
    hasWebflowAttr: boolean;
  };
  wpJsonReachable: boolean;
}

interface SignatureRule {
  name: string;
  category: DetectedTechnology["category"];
  confidence: "high" | "medium";
  detect: (input: TechDetectionInput) => { matched: boolean; evidence?: string; version?: string };
}

function getHeader(headers: Record<string, string>, key: string): string {
  const lower = key.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) return v;
  }
  return "";
}

function findMeta(
  metaTags: TechDetectionInput["metaTags"],
  nameOrProp: string
): string {
  const target = nameOrProp.toLowerCase();
  const hit = metaTags.find(
    (m) => m.name.toLowerCase() === target || m.property.toLowerCase() === target
  );
  return hit?.content ?? "";
}

function isSameSiteAsset(assetUrl: string, targetUrl: string): boolean {
  const trimmed = assetUrl.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  try {
    const assetHost = new URL(trimmed, targetUrl).hostname.toLowerCase().replace(/^www\./, "");
    const targetHost = new URL(targetUrl).hostname.toLowerCase().replace(/^www\./, "");
    return assetHost === targetHost;
  } catch {
    return false;
  }
}

export function detectWordPressDetails(input: TechDetectionInput): WordPressDetails {
  const signals: string[] = [];
  const pluginsSet = new Set<string>();
  let theme: string | undefined;
  let version: string | undefined;

  const sameSiteAssets = [...input.scriptUrls, ...input.stylesheetUrls].filter((u) =>
    isSameSiteAsset(u, input.url)
  );
  const generator = findMeta(input.metaTags, "generator");

  if (/wordpress/i.test(generator)) {
    signals.push(`Meta generator: "${generator}"`);
    const verMatch = generator.match(/WordPress\s+([\d.]+)/i);
    if (verMatch) version = verMatch[1];
  }

  const hasSameSiteWpContent = sameSiteAssets.some((u) => /\/wp-content\//i.test(u));
  const hasSameSiteWpIncludes = sameSiteAssets.some((u) => /\/wp-includes\//i.test(u));
  const hasRelativeWpPathInHtml =
    /(?:src|href)=["']\/wp-(?:content|includes)\//i.test(input.html);

  if (hasSameSiteWpContent || hasRelativeWpPathInHtml) {
    signals.push("Asset /wp-content/ pada domain utama terdeteksi");
  }

  if (hasSameSiteWpIncludes || /(?:src|href)=["']\/wp-includes\//i.test(input.html)) {
    signals.push("Asset /wp-includes/ pada domain utama terdeteksi");
  }

  if (input.wpJsonReachable) {
    signals.push("Endpoint WordPress REST API (/wp-json/) aktif");
  }

  const linkHeader = getHeader(input.headers, "link");
  if (/api\.w\.org/i.test(linkHeader)) {
    signals.push("HTTP Header Link mengarah ke api.w.org");
  }

  const xPoweredBy = getHeader(input.headers, "x-powered-by");
  if (/wp engine/i.test(xPoweredBy)) {
    signals.push(`Header X-Powered-By: ${xPoweredBy}`);
  }

  // Only count Gutenberg block class if at least one core/API/generator signal is also present
  if (input.globalHints.hasWpBlockClass && signals.length > 0) {
    signals.push("Class Gutenberg (.wp-block-*) ditemukan di DOM");
  }

  // Extract theme & plugins ONLY from same-site asset URLs (never external CDN/blog images)
  const sameSiteSource = sameSiteAssets.join("\n");

  const themeMatch = sameSiteSource.match(/\/wp-content\/themes\/([a-zA-Z0-9_-]+)/i);
  if (themeMatch) {
    theme = themeMatch[1];
    signals.push(`Theme aktif terdeteksi: ${theme}`);
  }

  const pluginMatches = sameSiteSource.matchAll(/\/wp-content\/plugins\/([a-zA-Z0-9_-]+)/gi);
  for (const match of pluginMatches) {
    if (match[1]) pluginsSet.add(match[1]);
  }

  if (pluginsSet.size > 0) {
    signals.push(`${pluginsSet.size} plugin WordPress terdeteksi dari asset URLs`);
  }

  const isWordPress = signals.length > 0;
  const confidence: WordPressDetails["confidence"] =
    signals.length >= 2 || hasSameSiteWpContent || hasSameSiteWpIncludes
      ? "high"
      : signals.length === 1
        ? "medium"
        : "none";

  return {
    isWordPress,
    confidence,
    version,
    theme,
    plugins: Array.from(pluginsSet).sort(),
    restApiExposed: input.wpJsonReachable,
    signals,
  };
}

const SIGNATURE_RULES: SignatureRule[] = [
  {
    name: "Next.js",
    category: "Framework",
    confidence: "high",
    detect: (i) => {
      const powered = getHeader(i.headers, "x-powered-by");
      if (i.globalHints.hasNextData || /\/_next\/static\//i.test(i.html)) {
        return { matched: true, evidence: "Script /_next/static/ atau __NEXT_DATA__ terdeteksi" };
      }
      if (/next\.js/i.test(powered)) {
        return { matched: true, evidence: `Header X-Powered-By: ${powered}` };
      }
      return { matched: false };
    },
  },
  {
    name: "Nuxt.js",
    category: "Framework",
    confidence: "high",
    detect: (i) => {
      if (i.globalHints.hasNuxt || /\/_nuxt\//i.test(i.html)) {
        return { matched: true, evidence: "Asset /_nuxt/ atau window.__NUXT__ terdeteksi" };
      }
      return { matched: false };
    },
  },
  {
    name: "React",
    category: "UI Library",
    confidence: "high",
    detect: (i) => {
      if (
        i.globalHints.hasReactRoot ||
        i.globalHints.hasNextData ||
        i.scriptUrls.some((u) => /react(\.min)?\.js|react-dom|vendor-react/i.test(u))
      ) {
        return { matched: true, evidence: "React root / Fiber runtime / vendor-react bundle terdeteksi" };
      }
      return { matched: false };
    },
  },
  {
    name: "Vue.js",
    category: "UI Library",
    confidence: "high",
    detect: (i) => {
      if (
        i.globalHints.hasVueApp ||
        i.globalHints.hasNuxt ||
        /data-v-[a-f0-9]{6,}/i.test(i.html) ||
        i.scriptUrls.some((u) => /vue(\.runtime)?(\.global)?(\.min)?\.js/i.test(u))
      ) {
        return { matched: true, evidence: "Vue scoped attributes (data-v-*) atau runtime terdeteksi" };
      }
      return { matched: false };
    },
  },
  {
    name: "Angular",
    category: "Framework",
    confidence: "high",
    detect: (i) => {
      if (i.globalHints.hasAngularVersion || /ng-version="/i.test(i.html)) {
        const match = i.html.match(/ng-version="([^"]+)"/i);
        return {
          matched: true,
          evidence: "Atribut ng-version ditemukan di DOM",
          version: match?.[1],
        };
      }
      return { matched: false };
    },
  },
  {
    name: "Astro",
    category: "Framework",
    confidence: "high",
    detect: (i) => {
      const gen = findMeta(i.metaTags, "generator");
      if (/astro/i.test(gen) || /astro-island|\/_astro\//i.test(i.html)) {
        return { matched: true, evidence: "Astro island /_astro/ atau meta generator terdeteksi" };
      }
      return { matched: false };
    },
  },
  {
    name: "Svelte / SvelteKit",
    category: "Framework",
    confidence: "medium",
    detect: (i) => {
      if (/svelte-[a-z0-9]+|__sveltekit/i.test(i.html)) {
        return { matched: true, evidence: "Class/marker SvelteKit terdeteksi di HTML" };
      }
      return { matched: false };
    },
  },
  {
    name: "Laravel",
    category: "Framework",
    confidence: "high",
    detect: (i) => {
      const setCookie = getHeader(i.headers, "set-cookie");
      if (/laravel_session|XSRF-TOKEN/i.test(setCookie) && /csrf-token/i.test(i.html)) {
        return { matched: true, evidence: "Cookie laravel_session & meta csrf-token terdeteksi" };
      }
      if (/laravel_session/i.test(setCookie)) {
        return { matched: true, evidence: "Cookie laravel_session ditemukan" };
      }
      return { matched: false };
    },
  },
  {
    name: "Shopify",
    category: "Ecommerce",
    confidence: "high",
    detect: (i) => {
      if (i.globalHints.hasShopifyObj || /cdn\.shopify\.com/i.test(i.html)) {
        return { matched: true, evidence: "CDN Shopify / window.Shopify terdeteksi" };
      }
      return { matched: false };
    },
  },
  {
    name: "WooCommerce",
    category: "Ecommerce",
    confidence: "high",
    detect: (i) => {
      if (/woocommerce/i.test(i.html) || i.scriptUrls.some((u) => /woocommerce/i.test(u))) {
        return { matched: true, evidence: "Asset atau class WooCommerce terdeteksi" };
      }
      return { matched: false };
    },
  },
  {
    name: "Elementor",
    category: "Build Tool",
    confidence: "high",
    detect: (i) => {
      if (
        /elementor-/i.test(i.html) ||
        i.stylesheetUrls.some((u) => /elementor/i.test(u)) ||
        i.scriptUrls.some((u) => /elementor/i.test(u))
      ) {
        return { matched: true, evidence: "Asset/class Elementor Page Builder terdeteksi" };
      }
      return { matched: false };
    },
  },
  {
    name: "Webflow",
    category: "CMS",
    confidence: "high",
    detect: (i) => {
      if (i.globalHints.hasWebflowAttr || /website-files\.com/i.test(i.html)) {
        return { matched: true, evidence: "Atribut data-wf-site atau asset Webflow terdeteksi" };
      }
      return { matched: false };
    },
  },
  {
    name: "Wix",
    category: "CMS",
    confidence: "high",
    detect: (i) => {
      const gen = findMeta(i.metaTags, "generator");
      if (/wix\.com/i.test(gen) || /wixstatic\.com/i.test(i.html)) {
        return { matched: true, evidence: "Domain wixstatic.com / meta generator Wix terdeteksi" };
      }
      return { matched: false };
    },
  },
  {
    name: "Ghost",
    category: "CMS",
    confidence: "high",
    detect: (i) => {
      const gen = findMeta(i.metaTags, "generator");
      if (/ghost/i.test(gen)) {
        return { matched: true, evidence: `Meta generator: ${gen}` };
      }
      return { matched: false };
    },
  },
  {
    name: "Joomla",
    category: "CMS",
    confidence: "high",
    detect: (i) => {
      const gen = findMeta(i.metaTags, "generator");
      if (/joomla/i.test(gen) || /\/media\/jui\//i.test(i.html)) {
        return { matched: true, evidence: "Meta generator Joomla atau /media/jui/ terdeteksi" };
      }
      return { matched: false };
    },
  },
  {
    name: "Drupal",
    category: "CMS",
    confidence: "high",
    detect: (i) => {
      const gen = findMeta(i.metaTags, "generator");
      const drupalHeader = getHeader(i.headers, "x-drupal-cache") || getHeader(i.headers, "x-generator");
      if (/drupal/i.test(gen) || /drupal/i.test(drupalHeader) || /\/sites\/default\/files\//i.test(i.html)) {
        return { matched: true, evidence: "Header/Meta atau path /sites/default/files/ Drupal terdeteksi" };
      }
      return { matched: false };
    },
  },
  {
    name: "Tailwind CSS",
    category: "UI Library",
    confidence: "medium",
    detect: (i) => {
      if (
        i.stylesheetUrls.some((u) => /tailwind/i.test(u)) ||
        (/\b(flex|grid|items-center|justify-between)\b/.test(i.html) &&
          /\b(px-\d|py-\d|bg-\w+-\d{2,3}|text-\w+-\d{2,3})\b/.test(i.html))
      ) {
        return { matched: true, evidence: "Utility class Tailwind CSS terdeteksi di DOM" };
      }
      return { matched: false };
    },
  },
  {
    name: "Bootstrap",
    category: "UI Library",
    confidence: "high",
    detect: (i) => {
      if (
        i.stylesheetUrls.some((u) => /bootstrap/i.test(u)) ||
        i.scriptUrls.some((u) => /bootstrap/i.test(u)) ||
        /\bclass="[^"]*\b(container-fluid|btn-primary|navbar-toggler)\b/.test(i.html)
      ) {
        return { matched: true, evidence: "Stylesheet/script atau class khas Bootstrap terdeteksi" };
      }
      return { matched: false };
    },
  },
  {
    name: "jQuery",
    category: "UI Library",
    confidence: "high",
    detect: (i) => {
      if (i.globalHints.hasJquery || i.scriptUrls.some((u) => /jquery(\.min)?\.js/i.test(u))) {
        return {
          matched: true,
          evidence: "window.jQuery atau script jquery.js terdeteksi",
          version: i.globalHints.jqueryVersion,
        };
      }
      return { matched: false };
    },
  },
  {
    name: "PHP",
    category: "Language / Runtime",
    confidence: "high",
    detect: (i) => {
      const powered = getHeader(i.headers, "x-powered-by");
      const setCookie = getHeader(i.headers, "set-cookie");
      if (/php/i.test(powered) || /PHPSESSID/i.test(setCookie)) {
        const ver = powered.match(/PHP\/([\d.]+)/i)?.[1];
        return {
          matched: true,
          evidence: powered ? `Header X-Powered-By: ${powered}` : "Cookie PHPSESSID terdeteksi",
          version: ver,
        };
      }
      return { matched: false };
    },
  },
  {
    name: "Express.js",
    category: "Language / Runtime",
    confidence: "medium",
    detect: (i) => {
      const powered = getHeader(i.headers, "x-powered-by");
      if (/^express$/i.test(powered.trim())) {
        return { matched: true, evidence: "Header X-Powered-By: Express" };
      }
      return { matched: false };
    },
  },
  {
    name: "Cloudflare",
    category: "Server / CDN",
    confidence: "high",
    detect: (i) => {
      const server = getHeader(i.headers, "server");
      const cfRay = getHeader(i.headers, "cf-ray");
      if (cfRay || /cloudflare/i.test(server)) {
        return { matched: true, evidence: cfRay ? `Header cf-ray: ${cfRay}` : `Server: ${server}` };
      }
      return { matched: false };
    },
  },
  {
    name: "Vercel",
    category: "Server / CDN",
    confidence: "high",
    detect: (i) => {
      const vercelId = getHeader(i.headers, "x-vercel-id");
      const server = getHeader(i.headers, "server");
      if (vercelId || /vercel/i.test(server)) {
        return { matched: true, evidence: vercelId ? "Header x-vercel-id terdeteksi" : "Server: Vercel" };
      }
      return { matched: false };
    },
  },
  {
    name: "Netlify",
    category: "Server / CDN",
    confidence: "high",
    detect: (i) => {
      const nfId = getHeader(i.headers, "x-nf-request-id");
      const server = getHeader(i.headers, "server");
      if (nfId || /netlify/i.test(server)) {
        return { matched: true, evidence: "Header Netlify terdeteksi" };
      }
      return { matched: false };
    },
  },
  {
    name: "Nginx",
    category: "Server / CDN",
    confidence: "high",
    detect: (i) => {
      const server = getHeader(i.headers, "server");
      if (/nginx/i.test(server)) {
        return { matched: true, evidence: `Header Server: ${server}` };
      }
      return { matched: false };
    },
  },
  {
    name: "Apache HTTP Server",
    category: "Server / CDN",
    confidence: "high",
    detect: (i) => {
      const server = getHeader(i.headers, "server");
      if (/apache/i.test(server)) {
        return { matched: true, evidence: `Header Server: ${server}` };
      }
      return { matched: false };
    },
  },
  {
    name: "LiteSpeed",
    category: "Server / CDN",
    confidence: "high",
    detect: (i) => {
      const server = getHeader(i.headers, "server");
      const lscache = getHeader(i.headers, "x-litespeed-cache");
      if (/litespeed/i.test(server) || lscache) {
        return { matched: true, evidence: `Header Server/Cache LiteSpeed terdeteksi` };
      }
      return { matched: false };
    },
  },
  {
    name: "Google Tag Manager",
    category: "Analytics",
    confidence: "high",
    detect: (i) => {
      if (/googletagmanager\.com\/gtm\.js/i.test(i.html) || i.scriptUrls.some((u) => /googletagmanager\.com/i.test(u))) {
        return { matched: true, evidence: "Script googletagmanager.com terdeteksi" };
      }
      return { matched: false };
    },
  },
  {
    name: "Google Analytics (GA4)",
    category: "Analytics",
    confidence: "high",
    detect: (i) => {
      if (/gtag\(|google-analytics\.com/i.test(i.html) || i.scriptUrls.some((u) => /gtag\/js|google-analytics/i.test(u))) {
        return { matched: true, evidence: "Google Analytics / gtag script terdeteksi" };
      }
      return { matched: false };
    },
  },
  {
    name: "Meta Pixel",
    category: "Analytics",
    confidence: "high",
    detect: (i) => {
      if (/connect\.facebook\.net.*fbevents\.js|fbq\(/i.test(i.html)) {
        return { matched: true, evidence: "Script Facebook/Meta Pixel (fbq) terdeteksi" };
      }
      return { matched: false };
    },
  },
  {
    name: "Stripe",
    category: "Other",
    confidence: "high",
    detect: (i) => {
      if (i.scriptUrls.some((u) => /js\.stripe\.com/i.test(u))) {
        return { matched: true, evidence: "Script js.stripe.com terdeteksi" };
      }
      return { matched: false };
    },
  },
  {
    name: "Midtrans Snap",
    category: "Ecommerce",
    confidence: "high",
    detect: (i) => {
      if (i.scriptUrls.some((u) => /midtrans\.com\/snap/i.test(u))) {
        return { matched: true, evidence: "Payment gateway Midtrans Snap terdeteksi" };
      }
      return { matched: false };
    },
  },
  {
    name: "Vite",
    category: "Build Tool",
    confidence: "high",
    detect: (i) => {
      if (
        /@vite\/client/i.test(i.html) ||
        i.scriptUrls.some((u) =>
          /\/assets\/(?:index|main|app|rolldown-runtime|vendor-)[a-zA-Z0-9_-]+\.js/i.test(u)
        )
      ) {
        return {
          matched: true,
          evidence: "Struktur ES module bundle khas Vite (/assets/*.js) terdeteksi",
        };
      }
      return { matched: false };
    },
  },
];

export function formatArchitectureLabel(
  wordPress: WordPressDetails,
  technologies: DetectedTechnology[]
): string {
  if (wordPress.isWordPress) {
    return `WordPress ${wordPress.version ? `v${wordPress.version}` : "CMS"}`.trim();
  }

  const otherCms = technologies.find((t) => t.category === "CMS" || t.name === "Shopify");
  if (otherCms) {
    return `CMS (${otherCms.name})`;
  }

  const codeStack = technologies
    .filter((t) =>
      ["Build Tool", "Framework", "UI Library", "Language / Runtime"].includes(t.category)
    )
    .map((t) => t.name)
    .filter((name, idx, arr) => arr.indexOf(name) === idx)
    .slice(0, 3);

  if (codeStack.length > 0) {
    return `Pure Coding (${codeStack.join(" + ")})`;
  }

  return "Pure Coding (Custom HTML/CSS/JS)";
}

export function detectTechnologies(input: TechDetectionInput): {
  technologies: DetectedTechnology[];
  wordPress: WordPressDetails;
} {
  const wordPress = detectWordPressDetails(input);
  const technologies: DetectedTechnology[] = [];

  if (wordPress.isWordPress) {
    technologies.push({
      name: "WordPress",
      category: "CMS",
      confidence: wordPress.confidence === "high" ? "high" : "medium",
      evidence: wordPress.signals[0] ?? "Signature WordPress ditemukan",
      version: wordPress.version,
    });
  }

  for (const rule of SIGNATURE_RULES) {
    const res = rule.detect(input);
    if (res.matched) {
      technologies.push({
        name: rule.name,
        category: rule.category,
        confidence: rule.confidence,
        evidence: res.evidence ?? "Signature terdeteksi",
        version: res.version,
      });
    }
  }

  return { technologies, wordPress };
}
