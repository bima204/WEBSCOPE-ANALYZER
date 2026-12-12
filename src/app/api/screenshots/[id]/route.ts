import { NextResponse } from "next/server";
import { readScreenshot } from "@/lib/storage";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const shot = searchParams.get("shot");
  const buffer = await readScreenshot(id, shot);
  if (!buffer) {
    return NextResponse.json({ error: "Screenshot tidak ditemukan." }, { status: 404 });
  }
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
