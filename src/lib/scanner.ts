import type { Browser, Page } from "playwright";
import { launchBrowser } from "@/lib/browser";
import { detectSecurityChallenge } from "@/lib/challenge-detector";
import {
  calculateOverallHealthScore,
  calculatePerformanceScore,
  generateInsights,
  maybeGenerateGeminiSummary,
} from "@/lib/insights-engine";
import {
  analyzePassiveSecurity,
  analyzeWebsiteWeight,
} from "@/lib/security-weight-analyzer";
import {
  buildClientFriendlySummary,
  buildRemediationPlan,
  classifyWebsite,
  type SiteContentSignals,
} from "@/lib/site-classifier";
import { saveNamedScreenshot, saveScreenshot, updateScanFields } from "@/lib/storage";
import { detectTechnologies } from "@/lib/tech-detector";
import { validatePublicTargetUrl } from "@/lib/url-validator";
import type {
  BrokenLinkItem,
  ButtonAuditSummary,
  InteractiveElementAudit,
  LinkAuditSummary,
  LoginPageCheck,
  PerformanceMetrics,
  ScanReport,
  ScanScreenshot,
  ScanStage,
  SeoAndMetaSummary,
} from "@/types/scan";

async function setStage(id: string, stage: ScanStage, stageMessage: string): Promise<void> {
  await updateScanFields(id, { stage, stageMessage });
}

async function checkWpJson(origin: string): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`${origin}/wp-json/`, {
      method: "GET",
      signal: controller.signal,
      headers: { "User-Agent": "WebReportAnalyzer/1.0" },
    });
    clearTimeout(timer);
    if (!res.ok) return false;
    const ct = res.headers.get("content-type") ?? "";
    if (!ct.includes("application/json")) return false;
    const data = (await res.json().catch(() => null)) as { namespaces?: unknown } | null;
    return Boolean(data && Array.isArray(data.namespaces));
  } catch {
    return false;
  }
}

async function measureLoginPageSpeed(
  candidateLinks: Array<{ url: string; text: string }>,
  finalOrigin: string
): Promise<LoginPageCheck | undefined> {
  const loginCandidate = candidateLinks.find((item) => {
    try {
      const parsed = new URL(item.url);
      if (parsed.origin !== finalOrigin) return false;
      return /\/(login|masuk|signin|sign-in|wp-login|auth)/i.test(parsed.pathname);
    } catch {
      return false;
    }
  });

  if (!loginCandidate) return undefined;

  const start = Date.now();
  try {
    const res = await fetch(loginCandidate.url, {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(5500),
      headers: { "User-Agent": "Mozilla/5.0 WebScopeAnalyzer/1.0" },
    });
    return {
      url: loginCandidate.url,
      loadTimeMs: Date.now() - start,
      httpStatus: res.status,
      reachable: res.status >= 200 && res.status < 400,
    };
  } catch {
    return {
      url: loginCandidate.url,
      loadTimeMs: Date.now() - start,
      httpStatus: null,
      reachable: false,
    };
  }
}

async function checkLinksBatch(
  links: Array<{ url: string; text: string }>
): Promise<LinkAuditSummary> {
  const brokenLinks: BrokenLinkItem[] = [];
  let healthyCount = 0;

  const checkOne = async (item: { url: string; text: string }) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      let res = await fetch(item.url, {
        method: "HEAD",
        redirect: "follow",
        signal: controller.signal,
        headers: { "User-Agent": "Mozilla/5.0 WebReportBot/1.0" },
      });

      if (res.status === 405 || res.status === 501) {
        res = await fetch(item.url, {
          method: "GET",
          redirect: "follow",
          signal: controller.signal,
          headers: { "User-Agent": "Mozilla/5.0 WebReportBot/1.0" },
        });
      }

      clearTimeout(timer);

      // Treat 403/429 as reachable-with-bot-protection unless 404/410/5xx
      if (res.status >= 400 && res.status !== 403 && res.status !== 429) {
        brokenLinks.push({
          url: item.url,
          text: item.text,
          status: res.status,
          error: `HTTP ${res.status}`,
        });
      } else {
        healthyCount += 1;
      }
    } catch (err) {
      clearTimeout(timer);
      brokenLinks.push({
        url: item.url,
        text: item.text,
        status: null,
        error: err instanceof Error ? err.message : "Request failed",
      });
    }
  };

  const batchSize = 5;
  for (let i = 0; i < links.length; i += batchSize) {
    await Promise.all(links.slice(i, i + batchSize).map(checkOne));
  }

  return {
    totalChecked: links.length,
    healthyCount,
    brokenCount: brokenLinks.length,
    brokenLinks,
  };
}

async function auditButtonsAndLinksInDom(page: Page): Promise<{
  buttonAudit: ButtonAuditSummary;
  candidateLinks: Array<{ url: string; text: string }>;
  seo: SeoAndMetaSummary;
  contentSignals: SiteContentSignals;
}> {
  const result = await page.evaluate(() => {
    const buildSelector = (el: Element): string => {
      if (el.id) return `#${CSS.escape(el.id)}`;
      const parts: string[] = [];
      let current: Element | null = el;
      let depth = 0;
      while (current && current.nodeType === Node.ELEMENT_NODE && depth < 4) {
        let part = current.tagName.toLowerCase();
        if (current.classList.length > 0) {
          const validClasses = Array.from(current.classList)
            .filter((c) => c && !c.includes(":") && !c.includes("["))
            .slice(0, 2);
          if (validClasses.length > 0) {
            part += `.${validClasses.map((c) => CSS.escape(c)).join(".")}`;
          }
        }
        const parent: Element | null = current.parentElement;
        if (parent) {
          const siblings = Array.from(parent.children).filter(
            (child: Element) => child.tagName === current?.tagName
          );
          if (siblings.length > 1) {
            const idx = siblings.indexOf(current) + 1;
            part += `:nth-of-type(${idx})`;
          }
        }
        parts.unshift(part);
        current = parent;
        depth += 1;
      }
      return parts.join(" > ");
    };

    const describeEl = (el: Element): string => {
      const tag = el.tagName.toLowerCase();
      const idPart = el.id ? `#${el.id}` : "";
      const clsPart =
        el.classList.length > 0
          ? `.${Array.from(el.classList).slice(0, 2).join(".")}`
          : "";
      return `${tag}${idPart}${clsPart}`;
    };

    const getLabel = (el: Element): string => {
      const raw =
        el.getAttribute("aria-label") ||
        (el as HTMLInputElement).value ||
        el.textContent ||
        el.getAttribute("title") ||
        "";
      return raw.replace(/\s+/g, " ").trim().slice(0, 70) || "(tanpa teks)";
    };

    const candidates = Array.from(
      document.querySelectorAll(
        'button, a, input[type="button"], input[type="submit"], input[type="reset"], [role="button"], [onclick]'
      )
    )
      .filter((el) => el.getClientRects().length > 0)
      .slice(0, 80);

    const issues: InteractiveElementAudit[] = [];
    const healthySample: InteractiveElementAudit[] = [];
    let clickableCount = 0;
    let unclickableCount = 0;

    candidates.forEach((el, index) => {
      const tag = el.tagName.toLowerCase();
      const text = getLabel(el);
      const selector = buildSelector(el);
      const href = tag === "a" ? (el.getAttribute("href") ?? "") : undefined;
      const style = window.getComputedStyle(el);

      const isDisabledAttr =
        el.hasAttribute("disabled") ||
        el.getAttribute("aria-disabled") === "true" ||
        (el as HTMLButtonElement).disabled === true;

      if (isDisabledAttr) {
        unclickableCount += 1;
        issues.push({
          id: `btn-${index}`,
          tag,
          text,
          selector,
          href,
          clickable: false,
          issueType: "disabled",
          issueReason: "Elemen memiliki atribut disabled / aria-disabled='true'.",
        });
        return;
      }

      if (style.pointerEvents === "none") {
        unclickableCount += 1;
        issues.push({
          id: `btn-${index}`,
          tag,
          text,
          selector,
          href,
          clickable: false,
          issueType: "pointer_events_none",
          issueReason: "CSS pointer-events: none memblokir klik user.",
        });
        return;
      }

      if (
        style.display === "none" ||
        style.visibility === "hidden" ||
        Number.parseFloat(style.opacity || "1") === 0
      ) {
        unclickableCount += 1;
        issues.push({
          id: `btn-${index}`,
          tag,
          text,
          selector,
          href,
          clickable: false,
          issueType: "hidden_or_zero_size",
          issueReason: `Elemen tersembunyi (display: ${style.display}, visibility: ${style.visibility}, opacity: ${style.opacity}).`,
        });
        return;
      }

      // Check dead href on anchor tags without onclick
      if (tag === "a") {
        const trimmedHref = (href ?? "").trim();
        const hasInlineClick = el.hasAttribute("onclick") || el.getAttribute("role") === "button";
        if (
          !hasInlineClick &&
          (trimmedHref === "" ||
            trimmedHref === "#" ||
            trimmedHref.toLowerCase().startsWith("javascript:void") ||
            trimmedHref.toLowerCase() === "javascript:;")
        ) {
          unclickableCount += 1;
          issues.push({
            id: `btn-${index}`,
            tag,
            text,
            selector,
            href,
            clickable: false,
            issueType: "dead_href_or_no_action",
            issueReason: `Link tidak memiliki tujuan valid (href="${trimmedHref || "(kosong)"}").`,
          });
          return;
        }
      }

      el.scrollIntoView({ behavior: "instant", block: "center", inline: "center" });
      const rect = el.getBoundingClientRect();

      if (rect.width < 2 || rect.height < 2) {
        unclickableCount += 1;
        issues.push({
          id: `btn-${index}`,
          tag,
          text,
          selector,
          href,
          clickable: false,
          issueType: "hidden_or_zero_size",
          issueReason: `Ukuran elemen terlalu kecil / nol (${Math.round(rect.width)}x${Math.round(rect.height)} px).`,
        });
        return;
      }

      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      if (cx < 0 || cy < 0 || cx > window.innerWidth || cy > window.innerHeight) {
        unclickableCount += 1;
        issues.push({
          id: `btn-${index}`,
          tag,
          text,
          selector,
          href,
          clickable: false,
          issueType: "offscreen_unreachable",
          issueReason: "Elemen berada di luar area viewport meskipun sudah di-scroll.",
          boundingBox: {
            x: Math.round(rect.x),
            y: Math.round(rect.y),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          },
        });
        return;
      }

      const topEl = document.elementFromPoint(cx, cy);
      if (topEl && topEl !== el && !el.contains(topEl) && !topEl.contains(el)) {
        unclickableCount += 1;
        issues.push({
          id: `btn-${index}`,
          tag,
          text,
          selector,
          href,
          clickable: false,
          issueType: "obstructed_by_overlay",
          issueReason: `Titik tengah tombol tertutup elemen lain (${describeEl(topEl)}).`,
          obstructedBy: describeEl(topEl),
          boundingBox: {
            x: Math.round(rect.x),
            y: Math.round(rect.y),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          },
        });
        return;
      }

      clickableCount += 1;
      if (healthySample.length < 12) {
        healthySample.push({
          id: `btn-${index}`,
          tag,
          text,
          selector,
          href,
          clickable: true,
          boundingBox: {
            x: Math.round(rect.x),
            y: Math.round(rect.y),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          },
        });
      }
    });

    // Scroll back to top before taking screenshot
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });

    // Collect unique HTTP(S) links to check for 404/500
    const seenUrls = new Set<string>();
    const candidateLinks: Array<{ url: string; text: string }> = [];
    for (const a of Array.from(document.querySelectorAll("a[href]"))) {
      const rawHref = (a as HTMLAnchorElement).href;
      if (!rawHref || !/^https?:\/\//i.test(rawHref)) continue;
      const cleanUrl = rawHref.split("#")[0];
      if (!cleanUrl || seenUrls.has(cleanUrl)) continue;
      seenUrls.add(cleanUrl);
      candidateLinks.push({
        url: cleanUrl,
        text: (a.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 60) || cleanUrl,
      });
      if (candidateLinks.length >= 20) break;
    }

    // Collect SEO & meta
    const h1Els = Array.from(document.querySelectorAll("h1"));
    const images = Array.from(document.querySelectorAll("img"));
    const imagesWithoutAlt = images.filter((img) => !(img.getAttribute("alt") ?? "").trim()).length;

    const seo: SeoAndMetaSummary = {
      title: document.title || "",
      metaDescription:
        document.querySelector('meta[name="description"]')?.getAttribute("content") ?? "",
      h1Count: h1Els.length,
      h1Text: h1Els
        .slice(0, 3)
        .map((h) => (h.textContent ?? "").replace(/\s+/g, " ").trim())
        .filter(Boolean),
      hasViewportMeta: Boolean(document.querySelector('meta[name="viewport"]')),
      hasCanonical: Boolean(document.querySelector('link[rel="canonical"]')),
      lang: document.documentElement.getAttribute("lang") ?? "",
      imagesTotal: images.length,
      imagesWithoutAlt,
    };

    const bodyTextSnippet = (document.body?.innerText ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 1800);

    const contentSignals: SiteContentSignals = {
      hasCartOrCheckout: Boolean(
        document.querySelector(
          '[class*="cart"], [id*="cart"], [href*="cart"], [href*="checkout"], [class*="add-to-cart"]'
        )
      ),
      hasArticleOrBlog:
        document.querySelectorAll("article").length >= 1 ||
        Boolean(document.querySelector('[class*="post-"], [class*="blog"], [href*="/blog"]')),
      hasLoginOrAuth: Boolean(
        document.querySelector(
          'input[type="password"], [href*="login"], [href*="signin"], [href*="signup"]'
        )
      ),
      hasPricingOrPlans: Boolean(
        document.querySelector('[href*="pricing"], [id*="pricing"], [class*="pricing"]')
      ),
      hasDocsOrApi: Boolean(
        document.querySelector('[href*="/docs"], [href*="documentation"], [href*="api-reference"]')
      ),
      hasContactOrServices: Boolean(
        document.querySelector(
          '[href*="contact"], [href*="about"], [href*="service"], [href*="kontak"], [href*="tentang"]'
        )
      ),
      formCount: document.querySelectorAll("form").length,
      bodyTextSnippet,
    };

    return {
      buttonAudit: {
        totalScanned: candidates.length,
        clickableCount,
        unclickableCount,
        issues,
        healthySample,
      },
      candidateLinks,
      seo,
      contentSignals,
    };
  });

  return result;
}

async function captureAuditScreenshots(
  browser: Browser,
  page: Page,
  scanId: string,
  finalUrl: string,
  buttonIssues: InteractiveElementAudit[]
): Promise<{ primaryUrl: string; screenshots: ScanScreenshot[] }> {
  const screenshots: ScanScreenshot[] = [];

  // 1. Hero / Top viewport (1280x800)
  await page.evaluate(() => window.scrollTo({ top: 0, left: 0, behavior: "instant" }));
  await page.waitForTimeout(180);
  const heroBuffer = await page.screenshot({ type: "png", fullPage: false });
  const primaryUrl = await saveScreenshot(scanId, heroBuffer);
  const heroUrl = await saveNamedScreenshot(scanId, "hero", heroBuffer);
  screenshots.push({
    id: "hero",
    label: "Tampilan Atas (Desktop)",
    description: "Viewport awal 1280×800 di bagian atas halaman.",
    url: heroUrl,
  });

  const dims = await page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight || document.body.scrollHeight || 800,
    innerHeight: window.innerHeight || 800,
  }));

  // 2. Middle section (if tall enough)
  if (dims.scrollHeight > dims.innerHeight + 300) {
    const midY = Math.round((dims.scrollHeight - dims.innerHeight) * 0.45);
    await page.evaluate((y) => window.scrollTo({ top: y, left: 0, behavior: "instant" }), midY);
    await page.waitForTimeout(220);
    const midBuffer = await page.screenshot({ type: "png", fullPage: false });
    const midUrl = await saveNamedScreenshot(scanId, "mid", midBuffer);
    screenshots.push({
      id: "mid",
      label: "Bagian Tengah Halaman",
      description: `Area konten tengah (scroll ke ~${midY}px).`,
      url: midUrl,
    });
  }

  // 3. Footer / bottom section (if tall enough)
  if (dims.scrollHeight > dims.innerHeight * 1.75) {
    const bottomY = Math.max(0, dims.scrollHeight - dims.innerHeight);
    await page.evaluate((y) => window.scrollTo({ top: y, left: 0, behavior: "instant" }), bottomY);
    await page.waitForTimeout(220);
    const footerBuffer = await page.screenshot({ type: "png", fullPage: false });
    const footerUrl = await saveNamedScreenshot(scanId, "footer", footerBuffer);
    screenshots.push({
      id: "footer",
      label: "Bagian Bawah & Footer",
      description: "Area navigasi bawah dan footer halaman.",
      url: footerUrl,
    });
  }

  // 4. Visual highlight over unclickable buttons (focused viewport + full-page)
  await page.evaluate(() => window.scrollTo({ top: 0, left: 0, behavior: "instant" }));
  const issueSelectors = buttonIssues.slice(0, 25).map((issue, idx) => ({
    index: idx + 1,
    selector: issue.selector,
  }));

  let firstVisibleIssueSelector: string | null = null;

  if (issueSelectors.length > 0) {
    firstVisibleIssueSelector = await page.evaluate((items) => {
      const overlayRoot = document.createElement("div");
      overlayRoot.id = "__webscope-audit-overlay";
      overlayRoot.style.cssText =
        "position:absolute;top:0;left:0;width:100%;height:0;pointer-events:none;z-index:2147483647;";

      let firstSelector: string | null = null;

      for (const item of items) {
        try {
          const el = document.querySelector(item.selector);
          if (!el) continue;
          const rect = el.getBoundingClientRect();
          if (rect.width < 2 || rect.height < 2) continue;

          if (!firstSelector) firstSelector = item.selector;

          const box = document.createElement("div");
          box.style.cssText = [
            "position:absolute",
            `left:${Math.round(rect.left + window.scrollX)}px`,
            `top:${Math.round(rect.top + window.scrollY)}px`,
            `width:${Math.round(rect.width)}px`,
            `height:${Math.round(rect.height)}px`,
            "border:2.5px dashed #ef4444",
            "background:rgba(239,68,68,0.16)",
            "border-radius:4px",
            "box-sizing:border-box",
          ].join(";");

          const tag = document.createElement("span");
          tag.textContent = `#${item.index}`;
          tag.style.cssText = [
            "position:absolute",
            "top:-16px",
            "left:-2px",
            "background:#ef4444",
            "color:#ffffff",
            "font:700 10px/14px Arial,sans-serif",
            "padding:1px 4px",
            "border-radius:3px",
          ].join(";");

          box.appendChild(tag);
          overlayRoot.appendChild(box);
        } catch {
          // Ignore invalid selector
        }
      }

      document.body.appendChild(overlayRoot);
      return firstSelector;
    }, issueSelectors);
  }

  if (firstVisibleIssueSelector) {
    await page.evaluate((sel) => {
      const target = document.querySelector(sel);
      target?.scrollIntoView({ behavior: "instant", block: "center", inline: "center" });
    }, firstVisibleIssueSelector);
    await page.waitForTimeout(180);
    const focusBuffer = await page.screenshot({ type: "png", fullPage: false });
    const focusUrl = await saveNamedScreenshot(scanId, "buttons-focus", focusBuffer);
    screenshots.push({
      id: "buttons-focus",
      label: `Fokus Tombol Bermasalah (Desktop)`,
      description: "Zoom area tombol bermasalah dengan kotak merah bernomor.",
      url: focusUrl,
    });
  }

  await page.evaluate(() => window.scrollTo({ top: 0, left: 0, behavior: "instant" }));
  await page.waitForTimeout(150);
  const fullBuffer = await page.screenshot({ type: "png", fullPage: true });
  const fullShotId = issueSelectors.length > 0 ? "buttons-full" : "fullpage";
  const fullUrl = await saveNamedScreenshot(scanId, fullShotId, fullBuffer);
  screenshots.push({
    id: fullShotId,
    label:
      issueSelectors.length > 0
        ? `Highlight Audit Tombol Full Page (${issueSelectors.length} Ditandai)`
        : "Tampilan Penuh (Full Page)",
    description:
      issueSelectors.length > 0
        ? "Tangkapan seluruh halaman (scrollable) dengan kotak merah bernomor pada tombol bermasalah."
        : "Tangkapan penuh halaman dari atas sampai bawah.",
    url: fullUrl,
  });

  if (issueSelectors.length > 0) {
    await page.evaluate(() => {
      document.getElementById("__webscope-audit-overlay")?.remove();
    });
  }

  // 5. Real Android Mobile Emulation (new mobile context with touch, DPR & Android UA)
  const mobileContext = await browser.newContext({
    viewport: { width: 412, height: 915 },
    deviceScaleFactor: 2.625,
    isMobile: true,
    hasTouch: true,
    userAgent:
      "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  });

  try {
    const mobilePage = await mobileContext.newPage();
    await mobilePage.goto(finalUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
    await mobilePage.waitForLoadState("load", { timeout: 15000 }).catch(() => undefined);
    await mobilePage.waitForLoadState("networkidle", { timeout: 2500 }).catch(() => undefined);
    await mobilePage.waitForTimeout(300);
    const mobileBuffer = await mobilePage.screenshot({ type: "png", fullPage: false });
    const mobileUrl = await saveNamedScreenshot(scanId, "mobile", mobileBuffer);
    screenshots.push({
      id: "mobile",
      label: "Tampilan Android Mobile (412×915)",
      description: "Emulasi browser Android asli (touch + DPR 2.6x + Mobile UA).",
      url: mobileUrl,
    });
  } catch {
    // Fallback to viewport resize only if fresh mobile navigation failed
    await page.setViewportSize({ width: 412, height: 915 });
    await page.evaluate(() => window.scrollTo({ top: 0, left: 0, behavior: "instant" }));
    await page.waitForTimeout(250);
    const mobileBuffer = await page.screenshot({ type: "png", fullPage: false });
    const mobileUrl = await saveNamedScreenshot(scanId, "mobile", mobileBuffer);
    screenshots.push({
      id: "mobile",
      label: "Tampilan Android Mobile (412×915)",
      description: "Simulasi tampilan responsif smartphone.",
      url: mobileUrl,
    });
  } finally {
    await mobileContext.close().catch(() => undefined);
  }

  return { primaryUrl, screenshots };
}

export async function runWebsiteScan(scanId: string, rawUrl: string): Promise<void> {
  const startedAt = new Date().toISOString();
  const startClock = Date.now();
  await updateScanFields(scanId, {
    status: "running",
    startedAt,
    stage: "validating",
    stageMessage: "Memvalidasi URL & DNS target...",
  });

  let browser: Browser | null = null;

  try {
    const targetUrl = await validatePublicTargetUrl(rawUrl);

    await setStage(scanId, "loading_page", `Membuka ${targetUrl.href} di headless browser...`);
    browser = await launchBrowser();

    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 WebReportAnalyzer/1.0",
    });

    const page = await context.newPage();

    // Shim esbuild/tsx __name helper inside browser context for page.evaluate callbacks
    await page.addInitScript(
      "window.__name = window.__name || function(target) { return target; };"
    );

    // Inject PerformanceObserver before page scripts execute
    await page.addInitScript(() => {
      const w = window as unknown as {
        __webReportVitals?: { fcp: number | null; lcp: number | null; cls: number };
      };
      w.__webReportVitals = { fcp: null, lcp: null, cls: 0 };

      try {
        const paintObs = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (entry.name === "first-contentful-paint" && w.__webReportVitals) {
              w.__webReportVitals.fcp = Math.round(entry.startTime);
            }
          }
        });
        paintObs.observe({ type: "paint", buffered: true });
      } catch {
        // Ignore unsupported
      }

      try {
        const lcpObs = new PerformanceObserver((list) => {
          const entries = list.getEntries();
          const last = entries[entries.length - 1];
          if (last && w.__webReportVitals) {
            w.__webReportVitals.lcp = Math.round(last.startTime);
          }
        });
        lcpObs.observe({ type: "largest-contentful-paint", buffered: true });
      } catch {
        // Ignore unsupported
      }

      try {
        const clsObs = new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as Array<PerformanceEntry & { value?: number; hadRecentInput?: boolean }>) {
            if (!entry.hadRecentInput && w.__webReportVitals) {
              w.__webReportVitals.cls += entry.value ?? 0;
            }
          }
        });
        clsObs.observe({ type: "layout-shift", buffered: true });
      } catch {
        // Ignore unsupported
      }
    });

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const failedRequests: PerformanceMetrics["failedRequests"] = [];
    let totalRequests = 0;
    let totalTransferBytes = 0;

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text().slice(0, 240));
      }
    });

    page.on("pageerror", (err) => {
      pageErrors.push(err.message.slice(0, 240));
    });

    page.on("request", () => {
      totalRequests += 1;
    });

    page.on("requestfailed", (req) => {
      failedRequests.push({
        url: req.url(),
        status: null,
        resourceType: req.resourceType(),
        reason: req.failure()?.errorText ?? "Failed",
      });
    });

    page.on("response", (res) => {
      const headers = res.headers();
      const len = Number.parseInt(headers["content-length"] ?? "0", 10);
      if (!Number.isNaN(len) && len > 0) {
        totalTransferBytes += len;
      }
      if (res.status() >= 400) {
        failedRequests.push({
          url: res.url(),
          status: res.status(),
          resourceType: res.request().resourceType(),
        });
      }
    });

    const navStartClock = Date.now();
    const response = await page.goto(targetUrl.href, {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });

    await setStage(
      scanId,
      "loading_page",
      `DOM terbuka, menunggu seluruh aset selesai dimuat (toleransi hingga 45 dtk)...`
    );
    let loadTimedOut = false;
    await page.waitForLoadState("load", { timeout: 45000 }).catch(() => {
      loadTimedOut = true;
    });

    // Allow short network settle when load event finished cleanly
    if (!loadTimedOut) {
      await page.waitForLoadState("networkidle", { timeout: 3500 }).catch(() => undefined);
    }
    const totalNavElapsedMs = Date.now() - navStartClock;

    const finalUrl = page.url();
    const httpStatus = response?.status();
    const responseHeaders = response?.headers() ?? {};

    const html = await page.content();
    const gateSnapshot = await page.evaluate(() => ({
      title: document.title || "",
      bodyText: (document.body?.innerText ?? "").slice(0, 3000),
    }));

    const challenge = detectSecurityChallenge({
      title: gateSnapshot.title,
      html,
      bodyText: gateSnapshot.bodyText,
      headers: responseHeaders,
      httpStatus,
    });

    if (challenge) {
      const screenshotBuffer = await page.screenshot({ type: "png", fullPage: false });
      const screenshotUrl = await saveScreenshot(scanId, screenshotBuffer);
      await browser.close();
      browser = null;

      // Only detect server/CDN headers (never score the anti-bot interstitial DOM)
      const { technologies } = detectTechnologies({
        url: finalUrl,
        html: "",
        headers: responseHeaders,
        scriptUrls: [],
        stylesheetUrls: [],
        metaTags: [],
        globalHints: {
          hasNextData: false,
          hasNuxt: false,
          hasReactRoot: false,
          hasAngularVersion: false,
          hasVueApp: false,
          hasJquery: false,
          hasWpBlockClass: false,
          hasShopifyObj: false,
          hasWebflowAttr: false,
        },
        wpJsonReachable: false,
      });

      const parsedHostname = new URL(finalUrl).hostname;
      await updateScanFields(scanId, {
        finalUrl,
        hostname: parsedHostname,
        status: "blocked",
        stage: "blocked",
        stageMessage: `Audit dihentikan: terhalang ${challenge.provider}.`,
        completedAt: new Date().toISOString(),
        durationMs: Date.now() - startClock,
        httpStatus,
        screenshotUrl,
        screenshots: [
          {
            id: "gate",
            label: `Halaman Verifikasi (${challenge.provider})`,
            description: challenge.reason,
            url: screenshotUrl,
          },
        ],
        blockedByChallenge: challenge,
        technologies,
        insights: [
          {
            severity: "warning",
            category: "tech",
            title: `Website dilindungi oleh ${challenge.provider}`,
            description: challenge.reason,
            recommendation:
              "Skor dan audit tombol tidak dihitung karena halaman yang tampil adalah layar verifikasi keamanan, bukan website aslinya.",
          },
        ],
        remediations: [
          {
            priority: "high",
            area: "Akses Audit & Proteksi Anti-Bot",
            issue: `Crawler terhenti di halaman verifikasi ${challenge.provider}${challenge.rayId ? ` (Ray ID: ${challenge.rayId})` : ""}.`,
            action:
              "Jika ini website milikmu sendiri, tambahkan pengecualian/whitelist IP atau matikan sementara Bot Fight Mode / Turnstile di dashboard Cloudflare saat audit berlangsung. Jika bukan milikmu, lakukan inspeksi manual di browser setelah lolos verifikasi.",
            impact:
              "Memungkinkan analisis tech stack, loading time, dan audit tombol membaca halaman website yang sebenarnya.",
          },
        ],
      });
      return;
    }

    // Tech stack detection
    await setStage(scanId, "detecting_tech", "Mendeteksi tech stack (WordPress, Framework, Server/CDN)...");

    const domTechInputs = await page.evaluate(() => {
      const w = window as unknown as Record<string, unknown>;
      const scripts = [
        ...Array.from(document.querySelectorAll("script[src]")).map(
          (s) => (s as HTMLScriptElement).src
        ),
        ...Array.from(document.querySelectorAll('link[rel="modulepreload"][href]')).map(
          (l) => (l as HTMLLinkElement).href
        ),
      ].filter(Boolean);
      const stylesheets = Array.from(document.querySelectorAll('link[rel="stylesheet"][href]'))
        .map((l) => (l as HTMLLinkElement).href)
        .filter(Boolean);
      const metaTags = Array.from(document.querySelectorAll("meta")).map((m) => ({
        name: m.getAttribute("name") ?? "",
        property: m.getAttribute("property") ?? "",
        content: m.getAttribute("content") ?? "",
      }));

      const jq = w.jQuery as { fn?: { jquery?: string } } | undefined;
      const rootCandidates = [
        document.getElementById("root"),
        document.getElementById("app"),
        document.querySelector("body > div"),
      ].filter(Boolean) as Element[];
      const hasReactFiber = rootCandidates.some((el) =>
        Object.keys(el).some(
          (k) =>
            k.startsWith("__reactContainer$") ||
            k.startsWith("__reactFiber$") ||
            k.startsWith("_reactListening")
        )
      );

      return {
        scriptUrls: Array.from(new Set(scripts)),
        stylesheetUrls: stylesheets,
        metaTags,
        globalHints: {
          hasNextData: Boolean(w.__NEXT_DATA__),
          hasNuxt: Boolean(w.__NUXT__),
          hasReactRoot:
            hasReactFiber || Boolean(document.querySelector("[data-reactroot], #__next")),
          hasAngularVersion: Boolean(document.querySelector("[ng-version]")),
          hasVueApp: Boolean(w.__VUE__),
          hasJquery: Boolean(jq),
          jqueryVersion: jq?.fn?.jquery,
          hasWpBlockClass: Boolean(document.querySelector('[class*="wp-block-"]')),
          hasShopifyObj: Boolean(w.Shopify),
          hasWebflowAttr: Boolean(document.documentElement.getAttribute("data-wf-site")),
        },
      };
    });

    const finalOrigin = new URL(finalUrl).origin;
    const wpJsonReachable = await checkWpJson(finalOrigin);

    const { technologies, wordPress } = detectTechnologies({
      url: finalUrl,
      html,
      headers: responseHeaders,
      ...domTechInputs,
      wpJsonReachable,
    });

    // Performance metrics
    await setStage(scanId, "measuring_performance", "Mengukur metrik loading & Core Web Vitals...");
    const timingData = await page.evaluate(() => {
      const nav = window.performance.getEntriesByType("navigation")[0] as
        | PerformanceNavigationTiming
        | undefined;
      const vitals = (
        window as unknown as {
          __webReportVitals?: { fcp: number | null; lcp: number | null; cls: number };
        }
      ).__webReportVitals;

      const resources = window.performance.getEntriesByType("resource") as PerformanceResourceTiming[];
      const resourceTransferBytes = resources.reduce(
        (sum, r) => sum + (r.transferSize || r.encodedBodySize || 0),
        0
      );

      const resourceEntries = resources.map((r) => ({
        url: r.name,
        initiatorType: r.initiatorType || "other",
        bytes: r.transferSize || r.encodedBodySize || 0,
      }));
      const insecureFormActionsCount = document.querySelectorAll('form[action^="http://"]').length;

      return {
        ttfbMs: nav ? Math.max(0, Math.round(nav.responseStart - nav.requestStart)) : null,
        domContentLoadedMs: nav ? Math.max(0, Math.round(nav.domContentLoadedEventEnd)) : null,
        loadTimeMs: nav ? Math.max(0, Math.round(nav.loadEventEnd || nav.duration)) : null,
        fcpMs: vitals?.fcp ?? null,
        lcpMs: vitals?.lcp ?? null,
        cls: vitals ? Number(vitals.cls.toFixed(3)) : null,
        resourceTransferBytes: resourceTransferBytes + (nav?.transferSize ?? 0),
        resourceEntries,
        insecureFormActionsCount,
      };
    });

    const totalKb = Math.round(
      Math.max(totalTransferBytes, timingData.resourceTransferBytes) / 1024
    );

    const baseMetrics = {
      ttfbMs: timingData.ttfbMs,
      domContentLoadedMs: timingData.domContentLoadedMs,
      loadTimeMs:
        timingData.loadTimeMs && timingData.loadTimeMs > 0
          ? timingData.loadTimeMs
          : totalNavElapsedMs,
      fcpMs: timingData.fcpMs,
      lcpMs: timingData.lcpMs,
      cls: timingData.cls,
      totalRequests,
      totalTransferKb: totalKb,
      failedRequestsCount: failedRequests.length,
      failedRequests: failedRequests.slice(0, 25),
      partialLoadTimedOut: loadTimedOut,
    };

    const performance: PerformanceMetrics = {
      ...baseMetrics,
      performanceScore: calculatePerformanceScore(baseMetrics),
    };

    // Button & DOM audit
    await setStage(scanId, "auditing_buttons", "Mengaudit tombol & elemen interaktif yang tidak bisa diklik...");
    const { buttonAudit, candidateLinks, seo, contentSignals } =
      await auditButtonsAndLinksInDom(page);

    const cookiesMeta = (await context.cookies()).map((c) => ({
      name: c.name,
      httpOnly: c.httpOnly,
      secure: c.secure,
      sameSite: c.sameSite,
    }));

    // Multi-section & visual audit screenshots (Desktop + Android Mobile)
    const { primaryUrl: screenshotUrl, screenshots } = await captureAuditScreenshots(
      browser,
      page,
      scanId,
      finalUrl,
      buttonAudit.issues
    );

    await browser.close();
    browser = null;

    // Broken links & optional login page load check
    await setStage(scanId, "checking_links", `Memeriksa ${candidateLinks.length} tautan halaman...`);
    const [linkAudit, loginCheck] = await Promise.all([
      checkLinksBatch(candidateLinks),
      measureLoginPageSpeed(candidateLinks, finalOrigin),
    ]);

    // Insights & scores
    await setStage(scanId, "generating_insights", "Menyusun skor kesehatan & rekomendasi...");
    const healthScore = calculateOverallHealthScore({
      performanceScore: performance.performanceScore,
      buttonAudit,
      linkAudit,
      consoleErrorsCount: consoleErrors.length + pageErrors.length,
      seo,
      contentSignals,
    });

    const parsedFinalHostname = new URL(finalUrl).hostname;
    const classification = classifyWebsite({
      hostname: parsedFinalHostname,
      technologies,
      wordPress,
      seo,
      contentSignals,
    });

    const remediations = buildRemediationPlan({
      wordPress,
      performance,
      buttonAudit,
      linkAudit,
      seo,
      consoleErrors,
      pageErrors,
    });

    const insights = generateInsights({
      wordPress,
      technologies,
      performance,
      buttonAudit,
      linkAudit,
      seo,
      consoleErrors,
      pageErrors,
      contentSignals,
    });

    const weightAudit = analyzeWebsiteWeight({
      totalTransferKb: totalKb,
      totalRequests,
      resources: timingData.resourceEntries,
    });

    const securityAudit = analyzePassiveSecurity({
      finalUrl,
      headers: responseHeaders,
      html,
      wordPress,
      cookies: cookiesMeta,
      resourceUrls: [
        ...timingData.resourceEntries.map((r) => r.url),
        ...domTechInputs.scriptUrls,
        ...domTechInputs.stylesheetUrls,
      ],
      insecureFormActionsCount: timingData.insecureFormActionsCount,
    });

    const clientSummary = buildClientFriendlySummary({
      hostname: parsedFinalHostname,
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
      consoleErrorsCount: consoleErrors.length + pageErrors.length,
    });

    const aiSummary = await maybeGenerateGeminiSummary({
      url: finalUrl,
      healthScore,
      wordPress,
      techNames: technologies.map((t) => t.name),
      performance,
      buttonAudit,
      linkAudit,
      consoleErrors: [...consoleErrors, ...pageErrors],
    });

    const completedAt = new Date().toISOString();
    const durationMs = Date.now() - startClock;

    const finalPatch: Partial<ScanReport> = {
      finalUrl,
      hostname: parsedFinalHostname,
      status: "completed",
      stage: "completed",
      stageMessage: "Analisis selesai.",
      completedAt,
      durationMs,
      httpStatus,
      healthScore,
      screenshotUrl,
      screenshots,
      consoleErrors: consoleErrors.slice(0, 30),
      pageErrors: pageErrors.slice(0, 20),
      technologies,
      wordPress,
      performance,
      buttonAudit,
      linkAudit,
      seo,
      loginCheck,
      weightAudit,
      securityAudit,
      classification,
      clientSummary,
      remediations,
      insights,
      aiSummary,
    };

    await updateScanFields(scanId, finalPatch);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Terjadi kesalahan saat menganalisis website.";
    await updateScanFields(scanId, {
      status: "failed",
      stage: "failed",
      stageMessage: "Analisis gagal.",
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - startClock,
      error: message,
    });
  } finally {
    if (browser) {
      await browser.close().catch(() => undefined);
    }
  }
}
