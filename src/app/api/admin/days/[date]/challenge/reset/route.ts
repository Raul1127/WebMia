import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { resetChallengeAttempts } from "@/lib/repo";

/** Borra todos los intentos de la prueba del día: vuelve a tener todos los intentos. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ date: string }> }) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  const r = resetChallengeAttempts((await params).date);
  return r ? NextResponse.json(r) : NextResponse.json({ error: "Este día no tiene prueba" }, { status: 404 });
}
