import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { reorderBlocks } from "@/lib/repo";

export async function POST(req: NextRequest, { params }: { params: Promise<{ date: string }> }) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  const { ids } = (await req.json().catch(() => ({}))) as { ids?: string[] };
  const blocks = Array.isArray(ids) ? reorderBlocks((await params).date, ids.map(String)) : null;
  return blocks ? NextResponse.json({ blocks }) : NextResponse.json({ error: "Orden no válido." }, { status: 400 });
}
