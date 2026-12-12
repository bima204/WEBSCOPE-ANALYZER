import { NextResponse } from "next/server";
import { enqueueScan } from "@/lib/scan-queue";
import { listScans } from "@/lib/storage";
import { validatePublicTargetUrl } from "@/lib/url-validator";

export async function GET() {
  try {
    const scans = await listScans();
    return NextResponse.json({ scans });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memuat riwayat scan." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as { url?: unknown } | null;
    const rawUrl = typeof body?.url === "string" ? body.url : "";

    const validated = await validatePublicTargetUrl(rawUrl);
    const report = await enqueueScan(validated.href);

    return NextResponse.json({ scan: report }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "URL tidak valid.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
