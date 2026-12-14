import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { createBlock } from "@/lib/repo";
import type { BlockType } from "@/lib/types";

export async function POST(req: NextRequest, { params }: { params: Promise<{ date: string }> }) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  const { type } = (await req.json().catch(() => ({}))) as { type?: BlockType };
  const block = type ? createBlock((await params).date, type) : null;
  return block ? NextResponse.json({ block }, { status: 201 }) : NextResponse.json({ error: "No se pudo crear el bloque." }, { status: 400 });
}
