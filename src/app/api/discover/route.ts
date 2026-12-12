import { NextResponse } from "next/server";
import { runBrandWebDiscovery } from "@/lib/brand-discovery";
import { listDiscoveries, saveDiscovery } from "@/lib/discovery-storage";
import type { DiscoveryPreset } from "@/types/discovery";

const VALID_PRESETS = new Set<DiscoveryPreset>([
  "provinces_id",
  "province_regencies",
  "single_province",
  "single_regency",
  "custom",
  "root_only",
]);

export async function GET() {
  try {
    const reports = await listDiscoveries();
    return NextResponse.json({ reports });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal memuat riwayat screening brand.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      brand?: unknown;
      preset?: unknown;
      provinceId?: unknown;
      regencyId?: unknown;
      customBranches?: unknown;
    } | null;

    const brand = typeof body?.brand === "string" ? body.brand.trim() : "";
    const presetRaw = typeof body?.preset === "string" ? body.preset : "provinces_id";
    const preset: DiscoveryPreset = VALID_PRESETS.has(presetRaw as DiscoveryPreset)
      ? (presetRaw as DiscoveryPreset)
      : "provinces_id";
    const provinceId = typeof body?.provinceId === "string" ? body.provinceId : undefined;
    const regencyId = typeof body?.regencyId === "string" ? body.regencyId : undefined;
    const customBranchesRaw =
      typeof body?.customBranches === "string" ? body.customBranches : undefined;

    if (!brand || brand.length < 2) {
      return NextResponse.json(
        { error: "Masukkan nama brand / organisasi (minimal 2 karakter), misal: lazismu" },
        { status: 400 }
      );
    }

    if (preset === "custom" && (!customBranchesRaw || !customBranchesRaw.trim())) {
      return NextResponse.json(
        { error: "Masukkan minimal 1 nama cabang / wilayah pada mode Custom." },
        { status: 400 }
      );
    }

    const report = await runBrandWebDiscovery({
      brand,
      preset,
      provinceId,
      regencyId,
      customBranchesRaw,
    });

    await saveDiscovery(report);

    return NextResponse.json({ report }, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal menjalankan screening brand website.",
      },
      { status: 400 }
    );
  }
}
