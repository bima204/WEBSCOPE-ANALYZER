import rawRegions from "@/lib/indonesia-regions.json";
import type {
  BranchTargetPreset,
  IndonesiaProvinceOption,
} from "@/types/discovery";

function toTitleCaseRegion(rawName: string): string {
  const upperKeep = new Set(["DKI", "DI", "NTB", "NTT"]);
  return rawName
    .split(/\s+/)
    .map((word) => {
      if (upperKeep.has(word.toUpperCase())) return word.toUpperCase();
      if (word.toUpperCase() === "ADM.") return "Adm.";
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

const REGENCY_SHORTCUTS: Record<string, string[]> = {
  yogyakarta: ["yogyakarta", "jogja"],
  "jakarta pusat": ["jakartapusat", "jakpus"],
  "jakarta utara": ["jakartautara", "jakut"],
  "jakarta barat": ["jakartabarat", "jakbar"],
  "jakarta selatan": ["jakartaselatan", "jaksel"],
  "jakarta timur": ["jakartatimur", "jaktim"],
  surakarta: ["surakarta", "solo"],
  "banda aceh": ["bandaaceh", "aceh"],
  "gunung kidul": ["gunungkidul"],
  "kulon progo": ["kulonprogo"],
};

export const INDONESIA_PROVINCE_PRESETS: BranchTargetPreset[] = [
  { id: "11", name: "Aceh", aliases: ["aceh"] },
  { id: "12", name: "Sumatera Utara", aliases: ["sumut", "sumaterautara", "medan"] },
  { id: "13", name: "Sumatera Barat", aliases: ["sumbar", "sumaterabarat", "padang"] },
  { id: "14", name: "Riau", aliases: ["riau", "pekanbaru"] },
  { id: "21", name: "Kepulauan Riau", aliases: ["kepri", "batam"] },
  { id: "15", name: "Jambi", aliases: ["jambi"] },
  { id: "16", name: "Sumatera Selatan", aliases: ["sumsel", "sumateraselatan", "palembang"] },
  { id: "19", name: "Bangka Belitung", aliases: ["babel", "bangkabelitung"] },
  { id: "17", name: "Bengkulu", aliases: ["bengkulu"] },
  { id: "18", name: "Lampung", aliases: ["lampung"] },
  { id: "31", name: "DKI Jakarta", aliases: ["dki", "jakarta", "dkijakarta"] },
  { id: "32", name: "Jawa Barat", aliases: ["jabar", "jawabarat", "bandung"] },
  { id: "36", name: "Banten", aliases: ["banten", "tangerang"] },
  { id: "33", name: "Jawa Tengah", aliases: ["jateng", "jawatengah", "semarang"] },
  { id: "34", name: "DI Yogyakarta", aliases: ["diy", "jogja", "yogyakarta"] },
  { id: "35", name: "Jawa Timur", aliases: ["jatim", "jawatimur", "surabaya"] },
  { id: "51", name: "Bali", aliases: ["bali", "denpasar"] },
  { id: "52", name: "Nusa Tenggara Barat", aliases: ["ntb", "lombok", "mataram"] },
  { id: "53", name: "Nusa Tenggara Timur", aliases: ["ntt", "kupang"] },
  { id: "61", name: "Kalimantan Barat", aliases: ["kalbar", "pontianak"] },
  { id: "62", name: "Kalimantan Tengah", aliases: ["kalteng", "palangkaraya"] },
  { id: "63", name: "Kalimantan Selatan", aliases: ["kalsel", "banjarmasin"] },
  { id: "64", name: "Kalimantan Timur", aliases: ["kaltim", "samarinda", "balikpapan"] },
  { id: "65", name: "Kalimantan Utara", aliases: ["kaltara"] },
  { id: "71", name: "Sulawesi Utara", aliases: ["sulut", "manado"] },
  { id: "75", name: "Gorontalo", aliases: ["gorontalo"] },
  { id: "72", name: "Sulawesi Tengah", aliases: ["sulteng", "palu"] },
  { id: "76", name: "Sulawesi Barat", aliases: ["sulbar", "mamuju"] },
  { id: "73", name: "Sulawesi Selatan", aliases: ["sulsel", "makassar", "sulawesiselatan"] },
  { id: "74", name: "Sulawesi Tenggara", aliases: ["sultra", "kendari"] },
  { id: "81", name: "Maluku", aliases: ["maluku", "ambon"] },
  { id: "82", name: "Maluku Utara", aliases: ["malut", "ternate"] },
  { id: "94", name: "Papua", aliases: ["papua", "jayapura"] },
  { id: "91", name: "Papua Barat", aliases: ["papuabarat"] },
];

export const INDONESIA_REGIONS_TREE: IndonesiaProvinceOption[] = (
  rawRegions as IndonesiaProvinceOption[]
).map((prov) => ({
  id: prov.id,
  name: toTitleCaseRegion(prov.name),
  regencies: prov.regencies.map((reg) => ({
    id: reg.id,
    name: toTitleCaseRegion(reg.name),
  })),
}));

export function buildRegencyAliases(regencyName: string): string[] {
  const lower = regencyName.toLowerCase();
  const isKab = lower.startsWith("kabupaten ");
  const isKota = lower.startsWith("kota ");
  const baseRaw = lower
    .replace(/^kabupaten\s+/, "")
    .replace(/^kota\s+adm\.\s+/, "")
    .replace(/^kota\s+/, "")
    .trim();

  const shortcuts = REGENCY_SHORTCUTS[baseRaw] ?? [];
  const compactBase = baseRaw.replace(/[^a-z0-9]/g, "");

  const aliases = new Set<string>([compactBase, ...shortcuts]);
  if (isKab && compactBase) aliases.add(`kab${compactBase}`);
  if (isKota && compactBase) aliases.add(`kota${compactBase}`);

  return Array.from(aliases).filter(Boolean);
}

export function getProvincePresetById(provinceId: string): BranchTargetPreset | null {
  const presetMatch = INDONESIA_PROVINCE_PRESETS.find((p) => p.id === provinceId);
  if (presetMatch) return presetMatch;
  const treeMatch = INDONESIA_REGIONS_TREE.find((p) => p.id === provinceId);
  if (!treeMatch) return null;
  return {
    id: treeMatch.id,
    name: treeMatch.name,
    aliases: [treeMatch.name.toLowerCase().replace(/[^a-z0-9]/g, "")],
  };
}

export function getRegencyPresetsForProvince(provinceId: string): BranchTargetPreset[] {
  const prov = INDONESIA_REGIONS_TREE.find((p) => p.id === provinceId);
  if (!prov) return [];
  return prov.regencies.map((reg) => ({
    id: reg.id,
    name: reg.name,
    aliases: buildRegencyAliases(reg.name),
  }));
}

export function sanitizeBrandSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]/g, "");
}

export function buildCandidateDomainsForBranch(
  brandSlug: string,
  aliases: string[],
  primaryRootDomain?: string,
  extraSubdomainRoots: string[] = []
): string[] {
  const candidates = new Set<string>();
  const tlds = ["org", "or.id", "id", "co.id", "com"];
  const subRoots = [primaryRootDomain, ...extraSubdomainRoots].filter(
    (x): x is string => Boolean(x)
  );

  for (const rawAlias of aliases) {
    const alias = rawAlias.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!alias) continue;

    for (const tld of tlds) {
      candidates.add(`${brandSlug}${alias}.${tld}`);
      candidates.add(`${brandSlug}-${alias}.${tld}`);
    }

    for (const subRoot of subRoots) {
      candidates.add(`${alias}.${subRoot}`);
    }
  }

  return Array.from(candidates);
}

export function parseCustomBranchList(raw: string, brandSlug = ""): BranchTargetPreset[] {
  const lines = raw
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 50);

  return lines.map((name) => {
    let clean = name
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, "")
      .trim();
    if (brandSlug && clean.startsWith(`${brandSlug} `)) {
      clean = clean.slice(brandSlug.length).trim();
    }
    const joined = clean.replace(/\s+/g, "");
    const firstWord = clean.split(/\s+/)[0] ?? joined;
    const aliases = Array.from(new Set([joined, firstWord].filter(Boolean)));
    return {
      id: joined || name.toLowerCase(),
      name,
      aliases: aliases.length > 0 ? aliases : [sanitizeBrandSlug(name)],
    };
  });
}
