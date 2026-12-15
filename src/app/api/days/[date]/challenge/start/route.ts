import { NextResponse, type NextRequest } from "next/server";
import { checkOrigin } from "@/lib/auth";
import { startChallenge } from "@/lib/repo";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Empieza (o retoma) el intento de la prueba del día. El servidor guarda la hora de inicio
 * y la baraja. Si ya hay un intento en curso, devuelve ese mismo.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ date: string }> }) {
  const denied = checkOrigin(req);
  if (denied) return denied;
  const { date } = await params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ error: "Fecha no válida" }, { status: 400, headers: NO_STORE });

  const r = startChallenge(date);
  switch (r.status) {
    case "missing":
      return NextResponse.json({ error: "No existe" }, { status: 404, headers: NO_STORE });
    case "locked":
      return NextResponse.json({ error: "Todavía no es la hora" }, { status: 403, headers: NO_STORE });
    case "none":
      return NextResponse.json({ error: "Este día no tiene prueba" }, { status: 409, headers: NO_STORE });
    case "passed":
      return NextResponse.json({ result: "passed", day: r.day }, { headers: NO_STORE });
    case "no_attempts":
      return NextResponse.json({ result: "no_attempts", challenge: r.challenge }, { status: 403, headers: NO_STORE });
    case "started": {
      const a = r.challenge.attempt!;
      return NextResponse.json(
        {
          result: "started",
          challenge: r.challenge,
          attempt: a,
          startedAt: a.startedAt,
          serverNow: r.challenge.serverNow,
          mediaId: a.mediaUrl.split("/").pop(),
        },
        { headers: NO_STORE },
      );
    }
  }
}
