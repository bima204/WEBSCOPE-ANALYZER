import { NextResponse } from "next/server";
import { deleteDiscoveryById } from "@/lib/discovery-storage";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const deleted = await deleteDiscoveryById(id);
  if (!deleted) {
    return NextResponse.json({ error: "Riwayat screening tidak ditemukan." }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}
