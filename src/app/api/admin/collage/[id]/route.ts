import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { deleteCollagePhoto, updateCollagePhoto } from "@/lib/repo";
import type { CollagePhoto } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  const body = (await req.json().catch(() => ({}))) as Partial<CollagePhoto>;
  const photo = updateCollagePhoto((await params).id, body);
  return photo ? NextResponse.json({ photo }) : NextResponse.json({ error: "No existe" }, { status: 404 });
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  return deleteCollagePhoto((await params).id) ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "No existe" }, { status: 404 });
}
