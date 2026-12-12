export type DiscoverySiteStatus = "active" | "issue" | "no_website";

export type DiscoveryPreset =
  | "provinces_id"
  | "province_regencies"
  | "single_province"
  | "single_regency"
  | "custom"
  | "root_only";

export interface BranchTargetPreset {
  id: string;
  name: string;
  aliases: string[];
}

export interface IndonesiaRegencyOption {
  id: string;
  name: string;
}

export interface IndonesiaProvinceOption {
  id: string;
  name: string;
  regencies: IndonesiaRegencyOption[];
}

export interface DiscoveredSiteResult {
  entityName: string;
  status: DiscoverySiteStatus;
  url?: string;
  hostname?: string;
  httpStatus?: number | null;
  loadTimeMs?: number | null;
  title?: string;
  techHint?: string;
  isWordPress?: boolean;
  source: "root_probe" | "certspotter" | "root_links" | "branch_probe" | "search_api" | "none";
  note: string;
  checkedCandidates: string[];
}

export interface BrandDiscoveryReport {
  id: string;
  brand: string;
  preset: DiscoveryPreset;
  scopeLabel?: string;
  provinceId?: string;
  regencyId?: string;
  createdAt: string;
  durationMs: number;
  summary: {
    totalChecked: number;
    activeCount: number;
    issueCount: number;
    noWebsiteCount: number;
  };
  discoveredDomains: DiscoveredSiteResult[];
  branchMatrix: DiscoveredSiteResult[];
}
