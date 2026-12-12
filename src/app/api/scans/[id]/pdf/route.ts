import { NextResponse } from "next/server";
import { generateReportPdf } from "@/lib/pdf-generator";
import { buildPdfFilename } from "@/lib/pdf-template";
import { getScanById } from "@/lib/storage";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const scan = await getScanById(id);

  if (!scan) {
    return NextResponse.json({ error: "Report tidak ditemukan." }, { status: 404 });
  }

  if (scan.status !== "completed" && scan.status !== "blocked") {
    return NextResponse.json(
      { error: "PDF hanya tersedia setelah proses scan selesai." },
      { status: 409 }
    );
  }

  try {
    const pdfBuffer = await generateReportPdf(scan);
    const filename = buildPdfFilename(scan);
    const { searchParams } = new URL(request.url);
    const isPreview = searchParams.get("preview") === "1";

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
            ? `Gagal membuat PDF report: ${err.message}`
            : "Gagal membuat PDF report.",
      },
      { status: 500 }
    );
  }
}
