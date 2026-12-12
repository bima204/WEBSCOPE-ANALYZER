import crypto from "node:crypto";
import dns from "node:dns/promises";
import {
  buildCandidateDomainsForBranch,
  getProvincePresetById,
  getRegencyPresetsForProvince,
  INDONESIA_PROVINCE_PRESETS,
  parseCustomBranchList,
  sanitizeBrandSlug,
} from "@/lib/region-presets";
import { isBlockedIpAddress } from "@/lib/url-validator";
import type {
  BranchTargetPreset,
  BrandDiscoveryReport,
  DiscoveredSiteResult,
  DiscoveryPreset,
} from "@/types/discovery";

const PARKED_OR_ERROR_TITLE =
  /^(404|403|500|502|503|domain for sale|buy this domain|account suspended|cgi-sys\/defaultwebpage|index of \/)/i;

const PARKED_BODY_RE =
  /this domain is for sale|buy this domain|domain parking|sedoparking|afternic|godaddy\.com\/domainsearch|account suspended/i;

async function resolvesToPublicIp(hostname: string): Promise<boolean> {
  try {
    const records = await dns.lookup(hostname, { all: true });
    if (!records || records.length === 0) return false;
    return records.every((r) => !isBlockedIpAddress(r.address));
  } catch {
    return false;
  }
}

interface ProbeOutcome {
  existsInDns: boolean;
  status: "active" | "issue" | "not_found";
  url?: string;
  hostname: string;
  httpStatus: number | null;
  loadTimeMs: number | null;
  title?: string;
  techHint?: string;
  isWordPress?: boolean;
  note: string;
  htmlSnippet?: string;
}

function quickTechFromHtml(html: string, headers: Headers): {
  isWordPress: boolean;
  techHint: string;
} {
  const hints: string[] = [];
  const isWordPress =
    /\/wp-content\/|\/wp-includes\//i.test(html) ||
    /<meta[^>]+name=["']generator["'][^>]+wordpress/i.test(html);

  if (isWordPress) hints.push("WordPress");
  if (/\/_next\/static\//i.test(html)) hints.push("Next.js");
  if (/\/_nuxt\//i.test(html)) hints.push("Nuxt.js");
  if (/laravel|csrf-token/i.test(html) && !isWordPress) hints.push("Laravel/PHP");
  if (/cdn\.shopify\.com/i.test(html)) hints.push("Shopify");
  if (/elementor/i.test(html)) hints.push("Elementor");

  const server = headers.get("server") ?? "";
  if (/cloudflare/i.test(server) || headers.get("cf-ray")) hints.push("Cloudflare");
  else if (/litespeed/i.test(server)) hints.push("LiteSpeed");
  else if (/nginx/i.test(server)) hints.push("Nginx");
  else if (/apache/i.test(server)) hints.push("Apache");

  return {
    isWordPress,
    techHint: hints.join(", ") || "Custom / Static",
  };
}

export async function probeDomain(hostname: string): Promise<ProbeOutcome> {
  const hasDns = await resolvesToPublicIp(hostname);
  if (!hasDns) {
    return {
      existsInDns: false,
      status: "not_found",
      hostname,
      httpStatus: null,
      loadTimeMs: null,
      note: "DNS tidak ditemukan",
    };
  }

  for (const protocol of ["https", "http"] as const) {
    const targetUrl = `${protocol}://${hostname}`;
    const start = Date.now();
    try {
      const res = await fetch(targetUrl, {
        method: "GET",
        redirect: "follow",
        signal: AbortSignal.timeout(5500),
        headers: {
          "User-Agent": "Mozilla/5.0 WebScopeDiscovery/1.0",
          Accept: "text/html,application/xhtml+xml",
        },
      });

      const loadTimeMs = Date.now() - start;
      const contentType = res.headers.get("content-type") ?? "";
      const rawText = contentType.includes("text/html")
        ? (await res.text()).slice(0, 60000)
        : "";

      const titleMatch = rawText.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const title = titleMatch?.[1]?.replace(/\s+/g, " ").trim().slice(0, 120) || undefined;
      const { isWordPress, techHint } = quickTechFromHtml(rawText, res.headers);

      // Cloudflare / WAF 403 means website actually exists behind security gate
      const isCfGate =
        res.status === 403 &&
        (Boolean(res.headers.get("cf-ray")) || /cloudflare|performing security verification/i.test(rawText));

      if ((res.status >= 200 && res.status < 400) || isCfGate) {
        const isParked =
          (title ? PARKED_OR_ERROR_TITLE.test(title) : false) || PARKED_BODY_RE.test(rawText);

        if (isParked) {
          return {
            existsInDns: true,
            status: "issue",
            url: res.url || targetUrl,
            hostname,
            httpStatus: res.status,
            loadTimeMs,
            title,
            techHint,
            isWordPress,
            note: "Domain terdeteksi parked / halaman default server",
            htmlSnippet: rawText,
          };
        }

        return {
          existsInDns: true,
          status: "active",
          url: res.url || targetUrl,
          hostname,
          httpStatus: res.status,
          loadTimeMs,
          title,
          techHint,
          isWordPress,
          note: isCfGate
            ? "Website aktif (dilindungi Cloudflare Anti-Bot)"
            : `Website aktif (HTTP ${res.status})`,
          htmlSnippet: rawText,
        };
      }

      return {
        existsInDns: true,
        status: "issue",
        url: res.url || targetUrl,
        hostname,
        httpStatus: res.status,
        loadTimeMs,
        title,
        techHint,
        isWordPress,
        note: `Domain ada, tetapi mengembalikan HTTP ${res.status}`,
      };
    } catch {
      // Try http if https failed
    }
  }

  return {
    existsInDns: true,
    status: "issue",
    url: `https://${hostname}`,
    hostname,
    httpStatus: null,
    loadTimeMs: null,
    note: "DNS terdaftar tetapi HTTP/HTTPS tidak merespons (timeout / SSL error)",
  };
}

async function fetchCertSpotterSubdomains(rootDomain: string): Promise<string[]> {
  try {
    const res = await fetch(
      `https://api.certspotter.com/v1/issuances?domain=${encodeURIComponent(rootDomain)}&include_subdomains=true&expand=dns_names`,
      { signal: AbortSignal.timeout(6500) }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as Array<{ dns_names?: string[] }>;
    const hosts = new Set<string>();
    for (const entry of data) {
      for (const name of entry.dns_names ?? []) {
        const clean = name.toLowerCase().replace(/^\*\./, "").trim();
        if (clean && clean !== rootDomain && clean !== `www.${rootDomain}`) {
          hosts.add(clean);
        }
      }
    }
    return Array.from(hosts).slice(0, 20);
  } catch {
    return [];
  }
}

async function fetchSearchApiDomains(brand: string): Promise<string[]> {
  const serperKey = process.env.SERPER_API_KEY?.trim();
  if (serperKey) {
    try {
      const res = await fetch("https://google.serper.dev/search", {
        method: "POST",
        headers: {
          "X-API-KEY": serperKey,
          "Content-Type": "application/json",
        },
        signal: AbortSignal.timeout(7000),
        body: JSON.stringify({ q: brand, gl: "id", hl: "id", num: 30 }),
      });
      if (res.ok) {
        const json = (await res.json()) as { organic?: Array<{ link?: string }> };
        const hosts = new Set<string>();
        for (const item of json.organic ?? []) {
          if (!item.link) continue;
          try {
            const h = new URL(item.link).hostname.toLowerCase().replace(/^www\./, "");
            if (h.includes(sanitizeBrandSlug(brand))) hosts.add(h);
          } catch {
            // Ignore malformed URL
          }
        }
        return Array.from(hosts);
      }
    } catch {
      // Ignore search API error
    }
  }

  const braveKey = process.env.BRAVE_SEARCH_API_KEY?.trim();
  if (braveKey) {
    try {
      const res = await fetch(
        `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(brand)}&count=20`,
        {
          headers: { "X-Subscription-Token": braveKey, Accept: "application/json" },
          signal: AbortSignal.timeout(7000),
        }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          web?: { results?: Array<{ url?: string }> };
        };
        const hosts = new Set<string>();
        for (const item of json.web?.results ?? []) {
          if (!item.url) continue;
          try {
            const h = new URL(item.url).hostname.toLowerCase().replace(/^www\./, "");
            if (h.includes(sanitizeBrandSlug(brand))) hosts.add(h);
          } catch {
            // Ignore
          }
        }
        return Array.from(hosts);
      }
    } catch {
      // Ignore
    }
  }

  return [];
}

function extractBrandDomainsFromHtml(html: string, brandSlug: string): string[] {
  const hosts = new Set<string>();
  const matches = html.matchAll(/https?:\/\/([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi);
  for (const m of matches) {
    const host = (m[1] ?? "").toLowerCase().replace(/^www\./, "");
    if (host.includes(brandSlug)) {
      hosts.add(host);
    }
  }
  return Array.from(hosts).slice(0, 40);
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;

  const runWorker = async () => {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await worker(items[idx]);
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(limit, Math.max(1, items.length)) }, () => runWorker())
  );
  return results;
}

export async function runBrandWebDiscovery(params: {
  brand: string;
  preset: DiscoveryPreset;
  provinceId?: string;
  regencyId?: string;
  customBranchesRaw?: string;
}): Promise<BrandDiscoveryReport> {
  const startClock = Date.now();
  const brandSlug = sanitizeBrandSlug(params.brand);

  if (brandSlug.length < 2) {
    throw new Error("Nama brand / keyword minimal 2 huruf/angka.");
  }

  // 1. Probe root TLDs
  const rootTlds = ["org", "or.id", "id", "co.id", "com", "net"];
  const rootCandidates = rootTlds.map((tld) => `${brandSlug}.${tld}`);
  const rootProbes = await mapWithConcurrency(rootCandidates, 6, probeDomain);

  const discoveredMap = new Map<string, DiscoveredSiteResult>();

  let primaryRootDomain: string | undefined;
  let primaryRootHtml = "";

  for (const p of rootProbes) {
    if (p.status === "not_found") continue;
    if (!primaryRootDomain && p.status === "active") {
      primaryRootDomain = p.hostname;
      primaryRootHtml = p.htmlSnippet ?? "";
    }
    discoveredMap.set(p.hostname, {
      entityName: `${params.brand.trim()} (Pusat / ${p.hostname})`,
      status: p.status,
      url: p.url,
      hostname: p.hostname,
      httpStatus: p.httpStatus,
      loadTimeMs: p.loadTimeMs,
      title: p.title,
      techHint: p.techHint,
      isWordPress: p.isWordPress,
      source: "root_probe",
      note: p.note,
      checkedCandidates: [p.hostname],
    });
  }

  // 2. Parallel enrichment: CertSpotter subdomains + Outbound brand links + Search API
  const [ctSubdomains, searchDomains] = await Promise.all([
    primaryRootDomain ? fetchCertSpotterSubdomains(primaryRootDomain) : Promise.resolve([]),
    fetchSearchApiDomains(params.brand.trim()),
  ]);

  const htmlDomains = primaryRootHtml
    ? extractBrandDomainsFromHtml(primaryRootHtml, brandSlug)
    : [];

  const extraCandidates: Array<{ host: string; source: DiscoveredSiteResult["source"] }> = [];
  const seenHosts = new Set(discoveredMap.keys());

  for (const h of htmlDomains) {
    if (!seenHosts.has(h)) {
      seenHosts.add(h);
      extraCandidates.push({ host: h, source: "root_links" });
    }
  }
  for (const h of ctSubdomains) {
    if (!seenHosts.has(h)) {
      seenHosts.add(h);
      extraCandidates.push({ host: h, source: "certspotter" });
    }
  }
  for (const h of searchDomains) {
    if (!seenHosts.has(h)) {
      seenHosts.add(h);
      extraCandidates.push({ host: h, source: "search_api" });
    }
  }

  const extraProbes = await mapWithConcurrency(
    extraCandidates.slice(0, 35),
    8,
    async (item) => ({
      source: item.source,
      probe: await probeDomain(item.host),
    })
  );

  for (const { source, probe } of extraProbes) {
    if (probe.status === "not_found") continue;
    discoveredMap.set(probe.hostname, {
      entityName: probe.title ? probe.title.slice(0, 60) : probe.hostname,
      status: probe.status,
      url: probe.url,
      hostname: probe.hostname,
      httpStatus: probe.httpStatus,
      loadTimeMs: probe.loadTimeMs,
      title: probe.title,
      techHint: probe.techHint,
      isWordPress: probe.isWordPress,
      source,
      note: probe.note,
      checkedCandidates: [probe.hostname],
    });
  }

  // 3. Branch / Regional Presence Matrix ("Mana yang belum punya website")
  let targets: BranchTargetPreset[] = [];
  let scopeLabel = "Nasional (34 Provinsi Indonesia)";
  const extraSubdomainRoots: string[] = [];

  if (params.preset === "provinces_id") {
    targets = INDONESIA_PROVINCE_PRESETS;
    scopeLabel = "Nasional (34 Provinsi)";
  } else if (params.preset === "single_province") {
    const prov = params.provinceId ? getProvincePresetById(params.provinceId) : null;
    if (!prov) {
      throw new Error("Pilih provinsi terlebih dahulu.");
    }
    targets = [prov];
    scopeLabel = `Provinsi ${prov.name}`;
  } else if (params.preset === "province_regencies") {
    const prov = params.provinceId ? getProvincePresetById(params.provinceId) : null;
    if (!prov) {
      throw new Error("Pilih provinsi untuk melihat daftar kabupaten/kotanya.");
    }
    targets = getRegencyPresetsForProvince(prov.id);
    scopeLabel = `Kabupaten/Kota di ${prov.name} (${targets.length})`;
  } else if (params.preset === "single_regency") {
    const prov = params.provinceId ? getProvincePresetById(params.provinceId) : null;
    if (!prov) {
      throw new Error("Pilih provinsi terlebih dahulu.");
    }
    const allRegs = getRegencyPresetsForProvince(prov.id);
    const reg = allRegs.find((r) => r.id === params.regencyId);
    if (!reg) {
      throw new Error("Pilih kabupaten/kota terlebih dahulu.");
    }
    targets = [reg];
    scopeLabel = `${reg.name}, ${prov.name}`;
  } else if (params.preset === "custom" && params.customBranchesRaw) {
    targets = parseCustomBranchList(params.customBranchesRaw, brandSlug);
    scopeLabel = `Custom (${targets.length} cabang)`;
  } else if (params.preset === "root_only") {
    scopeLabel = "Nasional Pusat & Subdomain";
  }

  // If checking regencies inside a province, also inspect the province's own domain (if live)
  // so outbound links and subdomains under the provincial site can be discovered too
  if (
    (params.preset === "province_regencies" || params.preset === "single_regency") &&
    params.provinceId
  ) {
    const prov = getProvincePresetById(params.provinceId);
    if (prov) {
      const provCandidates = buildCandidateDomainsForBranch(
        brandSlug,
        prov.aliases,
        primaryRootDomain
      );
      const provHits = await Promise.all(
        provCandidates.map(async (dom) => ({ dom, ok: await resolvesToPublicIp(dom) }))
      );
      for (const hit of provHits.filter((h) => h.ok).slice(0, 2)) {
        const res = await probeDomain(hit.dom);
        if (res.status === "active") {
          extraSubdomainRoots.push(res.hostname);
          discoveredMap.set(res.hostname, {
            entityName: `${params.brand.trim()} ${prov.name}`,
            status: res.status,
            url: res.url,
            hostname: res.hostname,
            httpStatus: res.httpStatus,
            loadTimeMs: res.loadTimeMs,
            title: res.title,
            techHint: res.techHint,
            isWordPress: res.isWordPress,
            source: "branch_probe",
            note: res.note,
            checkedCandidates: [res.hostname],
          });

          if (res.htmlSnippet) {
            const linkedHosts = extractBrandDomainsFromHtml(res.htmlSnippet, brandSlug);
            const toProbe = linkedHosts.filter((h) => !discoveredMap.has(h)).slice(0, 20);
            const linkedProbes = await mapWithConcurrency(toProbe, 8, probeDomain);
            for (const lp of linkedProbes) {
              if (lp.status === "not_found") continue;
              discoveredMap.set(lp.hostname, {
                entityName: lp.title ? lp.title.slice(0, 60) : lp.hostname,
                status: lp.status,
                url: lp.url,
                hostname: lp.hostname,
                httpStatus: lp.httpStatus,
                loadTimeMs: lp.loadTimeMs,
                title: lp.title,
                techHint: lp.techHint,
                isWordPress: lp.isWordPress,
                source: "root_links",
                note: lp.note,
                checkedCandidates: [lp.hostname],
              });
            }
          }
        }
      }
    }
  }

  const branchMatrix = await mapWithConcurrency(targets, 8, async (branch): Promise<DiscoveredSiteResult> => {
    const candidates = buildCandidateDomainsForBranch(
      brandSlug,
      branch.aliases,
      primaryRootDomain,
      extraSubdomainRoots
    );

    // Check if already discovered via CT / homepage links / search API
    for (const [host, existing] of discoveredMap.entries()) {
      const matched = branch.aliases.some(
        (alias) => alias.length >= 3 && host.includes(alias)
      );
      if (matched && host !== primaryRootDomain && !extraSubdomainRoots.includes(host)) {
        return {
          ...existing,
          entityName: `${params.brand.trim()} ${branch.name}`,
          checkedCandidates: candidates.slice(0, 6),
        };
      }
    }

    // Fast DNS-only pre-check for all candidate domains of this branch
    const dnsHits = await Promise.all(
      candidates.map(async (domain) => ({
        domain,
        ok: await resolvesToPublicIp(domain),
      }))
    );

    const existingDomains = dnsHits.filter((d) => d.ok).map((d) => d.domain);

    if (existingDomains.length === 0) {
      return {
        entityName: `${params.brand.trim()} ${branch.name}`,
        status: "no_website",
        source: "none",
        note: `Belum ditemukan website aktif pada ${candidates.length} pola domain yang diperiksa.`,
        checkedCandidates: candidates.slice(0, 6),
      };
    }

    // Probe the resolving domains (usually 1-2) to verify HTTP live status
    let bestIssue: ProbeOutcome | null = null;
    for (const dom of existingDomains.slice(0, 3)) {
      const res = await probeDomain(dom);
      if (res.status === "active") {
        discoveredMap.set(res.hostname, {
          entityName: `${params.brand.trim()} ${branch.name}`,
          status: res.status,
          url: res.url,
          hostname: res.hostname,
          httpStatus: res.httpStatus,
          loadTimeMs: res.loadTimeMs,
          title: res.title,
          techHint: res.techHint,
          isWordPress: res.isWordPress,
          source: "branch_probe",
          note: res.note,
          checkedCandidates: candidates.slice(0, 6),
        });
        return {
          entityName: `${params.brand.trim()} ${branch.name}`,
          status: "active",
          url: res.url,
          hostname: res.hostname,
          httpStatus: res.httpStatus,
          loadTimeMs: res.loadTimeMs,
          title: res.title,
          techHint: res.techHint,
          isWordPress: res.isWordPress,
          source: "branch_probe",
          note: res.note,
          checkedCandidates: candidates.slice(0, 6),
        };
      }
      if (!bestIssue && res.status === "issue") {
        bestIssue = res;
      }
    }

    if (bestIssue) {
      return {
        entityName: `${params.brand.trim()} ${branch.name}`,
        status: "issue",
        url: bestIssue.url,
        hostname: bestIssue.hostname,
        httpStatus: bestIssue.httpStatus,
        loadTimeMs: bestIssue.loadTimeMs,
        title: bestIssue.title,
        techHint: bestIssue.techHint,
        isWordPress: bestIssue.isWordPress,
        source: "branch_probe",
        note: bestIssue.note,
        checkedCandidates: candidates.slice(0, 6),
      };
    }

    return {
      entityName: `${params.brand.trim()} ${branch.name}`,
      status: "no_website",
      source: "none",
      note: "Belum ditemukan website aktif.",
      checkedCandidates: candidates.slice(0, 6),
    };
  });

  const discoveredDomains = Array.from(discoveredMap.values());
  const allToSummarize = branchMatrix.length > 0 ? branchMatrix : discoveredDomains;

  return {
    id: crypto.randomUUID(),
    brand: params.brand.trim(),
    preset: params.preset,
    scopeLabel,
    provinceId: params.provinceId,
    regencyId: params.regencyId,
    createdAt: new Date().toISOString(),
    durationMs: Date.now() - startClock,
    summary: {
      totalChecked: allToSummarize.length,
      activeCount: allToSummarize.filter((x) => x.status === "active").length,
      issueCount: allToSummarize.filter((x) => x.status === "issue").length,
      noWebsiteCount: allToSummarize.filter((x) => x.status === "no_website").length,
    },
    discoveredDomains,
    branchMatrix,
  };
}
