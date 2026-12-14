import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { deleteBlock, updateBlock, type BlockInput } from "@/lib/repo";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  const body = (await req.json().catch(() => ({}))) as BlockInput;
  const block = updateBlock((await params).id, body);
  return block ? NextResponse.json({ block }) : NextResponse.json({ error: "No existe" }, { status: 404 });
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  return deleteBlock((await params).id) ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "No existe" }, { status: 404 });
}
