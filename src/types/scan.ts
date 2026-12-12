export type ScanStatus = "queued" | "running" | "completed" | "blocked" | "failed";

export type ScanStage =
  | "queued"
  | "validating"
  | "loading_page"
  | "detecting_tech"
  | "measuring_performance"
  | "auditing_buttons"
  | "checking_links"
  | "generating_insights"
  | "completed"
  | "blocked"
  | "failed";

export interface DetectedTechnology {
  name: string;
  category:
    | "CMS"
    | "Framework"
    | "UI Library"
    | "Language / Runtime"
    | "Server / CDN"
    | "Analytics"
    | "Ecommerce"
    | "Build Tool"
    | "Other";
  confidence: "high" | "medium";
  evidence: string;
  version?: string;
}

export interface WordPressDetails {
  isWordPress: boolean;
  confidence: "high" | "medium" | "none";
  version?: string;
  theme?: string;
  plugins: string[];
  restApiExposed: boolean;
  signals: string[];
}

export interface PerformanceMetrics {
  ttfbMs: number | null;
  domContentLoadedMs: number | null;
  loadTimeMs: number | null;
  fcpMs: number | null;
  lcpMs: number | null;
  cls: number | null;
  totalRequests: number;
  totalTransferKb: number;
  failedRequestsCount: number;
  failedRequests: Array<{
    url: string;
    status: number | null;
    resourceType: string;
    reason?: string;
  }>;
  partialLoadTimedOut?: boolean;
  performanceScore: number;
}

export type ButtonIssueType =
  | "disabled"
  | "pointer_events_none"
  | "hidden_or_zero_size"
  | "obstructed_by_overlay"
  | "dead_href_or_no_action"
  | "offscreen_unreachable";

export interface InteractiveElementAudit {
  id: string;
  tag: string;
  text: string;
  selector: string;
  href?: string;
  clickable: boolean;
  issueType?: ButtonIssueType;
  issueReason?: string;
  obstructedBy?: string;
  boundingBox?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

export interface ButtonAuditSummary {
  totalScanned: number;
  clickableCount: number;
  unclickableCount: number;
  issues: InteractiveElementAudit[];
  healthySample: InteractiveElementAudit[];
}

export interface BrokenLinkItem {
  url: string;
  text: string;
  status: number | null;
  error?: string;
}

export interface LinkAuditSummary {
  totalChecked: number;
  healthyCount: number;
  brokenCount: number;
  brokenLinks: BrokenLinkItem[];
}

export interface SeoAndMetaSummary {
  title: string;
  metaDescription: string;
  h1Count: number;
  h1Text: string[];
  hasViewportMeta: boolean;
  hasCanonical: boolean;
  lang: string;
  imagesTotal: number;
  imagesWithoutAlt: number;
}

export interface InsightItem {
  severity: "critical" | "warning" | "info" | "good";
  category: "tech" | "performance" | "buttons" | "links" | "seo" | "console";
  title: string;
  description: string;
  recommendation: string;
}

export interface WebsiteClassification {
  siteType: string;
  confidence: "high" | "medium";
  summary: string;
  architectureSummary: string;
  signals: string[];
}

export interface RemediationAction {
  priority: "high" | "medium" | "low";
  area: string;
  issue: string;
  action: string;
  impact: string;
}

export interface ScanScreenshot {
  id: string;
  label: string;
  description: string;
  url: string;
}

export interface LoginPageCheck {
  url: string;
  loadTimeMs: number;
  httpStatus: number | null;
  reachable: boolean;
}

export interface WebsiteWeightSummary {
  totalKb: number;
  totalRequests: number;
  level: "light" | "moderate" | "heavy" | "very_heavy";
  levelLabel: string;
  breakdownKb: {
    imagesKb: number;
    scriptsKb: number;
    stylesKb: number;
    fontsKb: number;
    otherKb: number;
  };
  heaviestAssets: Array<{
    url: string;
    resourceType: string;
    sizeKb: number;
  }>;
  plainExplanation: string;
}

export interface SecurityCheckFinding {
  id: string;
  severity: "high" | "medium" | "low" | "good";
  title: string;
  detail: string;
  impactPlain: string;
  recommendation: string;
}

export interface CompromiseIndicator {
  detected: boolean;
  category: string;
  evidence: string[];
  summaryPlain: string;
}

export interface SecurityAuditSummary {
  score: number;
  riskLevel: "high_risk" | "medium_risk" | "low_risk";
  riskLabel: string;
  isHttps: boolean;
  mixedContentCount: number;
  missingHeaders: string[];
  exposedInfo: string[];
  compromiseIndicators?: CompromiseIndicator;
  findings: SecurityCheckFinding[];
  plainExplanation: string;
}

export interface ClientFriendlySummary {
  healthLevel: "danger" | "warning" | "healthy";
  healthHeadline: string;
  healthRiskDescription: string;
  websiteOverviewPlain: string;
  speedPlain: string;
  buttonsPlain: string;
  weightPlain?: string;
  securityPlain?: string;
  topProblemsPlain: string[];
  nextStepsPlain: string[];
}

export interface ScanReport {
  id: string;
  url: string;
  finalUrl: string;
  hostname: string;
  status: ScanStatus;
  stage: ScanStage;
  stageMessage: string;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  durationMs?: number;
  httpStatus?: number;
  error?: string;
  blockedByChallenge?: {
    provider: string;
    reason: string;
    rayId?: string;
  };
  healthScore?: number;
  screenshotUrl?: string;
  screenshots?: ScanScreenshot[];
  consoleErrors: string[];
  pageErrors: string[];
  technologies: DetectedTechnology[];
  wordPress: WordPressDetails;
  performance?: PerformanceMetrics;
  buttonAudit?: ButtonAuditSummary;
  linkAudit?: LinkAuditSummary;
  seo?: SeoAndMetaSummary;
  loginCheck?: LoginPageCheck;
  weightAudit?: WebsiteWeightSummary;
  securityAudit?: SecurityAuditSummary;
  classification?: WebsiteClassification;
  clientSummary?: ClientFriendlySummary;
  remediations?: RemediationAction[];
  insights: InsightItem[];
  aiSummary?: string;
}
