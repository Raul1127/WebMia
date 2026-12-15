import { NextResponse } from "next/server";
import { getUnlockedDay } from "@/lib/repo";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(_req: Request, { params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ error: "Fecha no válida" }, { status: 400, headers: NO_STORE });
  const r = getUnlockedDay(date);
  if (r.status === "missing") return NextResponse.json({ error: "No existe" }, { status: 404, headers: NO_STORE });
  // Bloqueado: no sale nada del contenido, solo cuándo se abre.
  if (r.status === "locked") return NextResponse.json({ locked: true, unlockAt: r.unlockAt }, { status: 403, headers: NO_STORE });
  // Abierto por hora pero con prueba sin superar: solo los datos de la prueba, nunca los bloques.
  if (r.status === "challenge") return NextResponse.json({ locked: false, challenge: r.challenge }, { status: 403, headers: NO_STORE });
  return NextResponse.json({ day: r.day }, { headers: NO_STORE });
}
