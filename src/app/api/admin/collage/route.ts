import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { createCollagePhoto, listCollage } from "@/lib/repo";
import type { CollageSlot } from "@/lib/types";

export async function GET(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  return NextResponse.json({ photos: listCollage() });
}

export async function POST(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  const { mediaId, slot } = (await req.json().catch(() => ({}))) as { mediaId?: string; slot?: CollageSlot };
  const photo = mediaId ? createCollagePhoto(mediaId, slot) : null;
  return photo ? NextResponse.json({ photo }, { status: 201 }) : NextResponse.json({ error: "Esa foto no se pudo añadir." }, { status: 400 });
}
