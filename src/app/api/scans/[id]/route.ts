import { NextResponse } from "next/server";
import { deleteScanById, getScanById } from "@/lib/storage";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const scan = await getScanById(id);
  if (!scan) {
    return NextResponse.json({ error: "Report tidak ditemukan." }, { status: 404 });
  }
  return NextResponse.json({ scan });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const deleted = await deleteScanById(id);
  if (!deleted) {
    return NextResponse.json({ error: "Report tidak ditemukan." }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}
