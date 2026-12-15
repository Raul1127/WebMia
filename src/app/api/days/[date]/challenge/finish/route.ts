import { NextResponse, type NextRequest } from "next/server";
import { checkOrigin } from "@/lib/auth";
import { finishChallenge } from "@/lib/repo";
import { serverNow } from "@/lib/env";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Entrega del intento: { swaps: [[i, j], ...] }. El servidor los aplica sobre la baraja
 * que guardó, comprueba que queda resuelto y que se hizo a tiempo, y decide.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ date: string }> }) {
  const denied = checkOrigin(req);
  if (denied) return denied;
  const { date } = await params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ error: "Fecha no válida" }, { status: 400, headers: NO_STORE });

  const body = (await req.json().catch(() => null)) as { swaps?: unknown } | null;
  const r = finishChallenge(date, body?.swaps);
  switch (r.status) {
    case "missing":
      return NextResponse.json({ error: "No existe" }, { status: 404, headers: NO_STORE });
    case "locked":
      return NextResponse.json({ error: "Todavía no es la hora" }, { status: 403, headers: NO_STORE });
    case "none":
      return NextResponse.json({ error: "Este día no tiene prueba" }, { status: 409, headers: NO_STORE });
    case "invalid":
      return NextResponse.json({ error: "Movimientos no válidos" }, { status: 400, headers: NO_STORE });
    case "not_finished":
      return NextResponse.json(
        { result: "not_finished", remainingMs: r.remainingMs, serverNow: serverNow().toISOString() },
        { status: 409, headers: NO_STORE },
      );
    case "passed":
      return NextResponse.json({ result: "passed", day: r.day }, { headers: NO_STORE });
    case "failed":
      return NextResponse.json({ result: "failed", challenge: r.challenge }, { status: 403, headers: NO_STORE });
    case "no_attempt":
      return NextResponse.json({ result: "no_attempt", challenge: r.challenge }, { status: 409, headers: NO_STORE });
  }
}
