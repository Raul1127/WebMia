import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { deleteChallenge, getChallengeAdmin, upsertChallenge, type ChallengeInput } from "@/lib/repo";

type Ctx = { params: Promise<{ date: string }> };
const missing = () => NextResponse.json({ error: "No existe" }, { status: 404 });

/** Configuración de la prueba del día y sus intentos. */
export async function GET(req: NextRequest, { params }: Ctx) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  const r = getChallengeAdmin((await params).date);
  return r ? NextResponse.json(r) : missing();
}

/** Activa o actualiza: { mediaId?, gridSize?, timeLimitSec?, maxAttempts? } */
export async function PUT(req: NextRequest, { params }: Ctx) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  const body = (await req.json().catch(() => ({}))) as ChallengeInput;
  const r = upsertChallenge((await params).date, body);
  return r ? NextResponse.json(r) : missing();
}

/** Desactiva la prueba (borra también sus intentos). */
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  deleteChallenge((await params).date);
  return NextResponse.json({ challenge: null, attempts: [] });
}
