import { NextResponse } from "next/server";
import {
  buildLeaderboard,
  filterLeaderboardByQuery,
  type LeaderboardDirection,
  type LeaderboardPlatformFilter,
  type LeaderboardSortKey,
} from "@/lib/leaderboard";
import { buildLeaderboardPdfFilename } from "@/lib/leaderboard-pdf-template";
import { generateLeaderboardPdf } from "@/lib/pdf-generator";
import { listScans } from "@/lib/storage";

const VALID_SORTS = new Set<LeaderboardSortKey>(["health", "speed", "security", "weight", "stability"]);
const VALID_DIRS = new Set<LeaderboardDirection>(["best", "worst"]);
const VALID_PLATFORMS = new Set<LeaderboardPlatformFilter>(["all", "wordpress", "custom"]);

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const sortParam = searchParams.get("sortBy") as LeaderboardSortKey | null;
    const dirParam = searchParams.get("direction") as LeaderboardDirection | null;
    const platformParam = searchParams.get("platform") as LeaderboardPlatformFilter | null;
    const query = (searchParams.get("q") ?? "").trim();
    const isPreview = searchParams.get("preview") === "1";

    const sortBy: LeaderboardSortKey =
      sortParam && VALID_SORTS.has(sortParam) ? sortParam : "health";
    const direction: LeaderboardDirection =
      dirParam && VALID_DIRS.has(dirParam) ? dirParam : "best";
    const platform: LeaderboardPlatformFilter =
      platformParam && VALID_PLATFORMS.has(platformParam) ? platformParam : "all";

    const scans = await listScans();
    const { entries, summary } = buildLeaderboard(scans, { sortBy, direction, platform });
    const filteredEntries = filterLeaderboardByQuery(entries, query);

    if (filteredEntries.length === 0) {
      return NextResponse.json(
        { error: "Belum ada data peringkat website yang tersedia untuk diunduh." },
        { status: 404 }
      );
    }

    const pdfBuffer = await generateLeaderboardPdf({
      entries: filteredEntries,
      summary,
      sortBy,
      direction,
      platform,
      query,
    });
    const filename = buildLeaderboardPdfFilename(platform);

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${isPreview ? "inline" : "attachment"}; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Gagal membuat PDF peringkat: ${err.message}`
            : "Gagal membuat PDF peringkat.",
      },
      { status: 500 }
    );
  }
}
