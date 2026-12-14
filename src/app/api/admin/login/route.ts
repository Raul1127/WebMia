import { NextResponse, type NextRequest } from "next/server";
import {
  checkCredentials,
  clearLoginFailures,
  createSessionToken,
  credentialsConfigured,
  loginBlocked,
  noteLoginFailure,
  sessionCookie,
} from "@/lib/auth";

export async function POST(req: NextRequest) {
  if (!credentialsConfigured()) {
    return NextResponse.json({ error: "Faltan ADMIN_USER, ADMIN_PASSWORD o SESSION_SECRET en el .env." }, { status: 500 });
  }
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (loginBlocked(ip)) {
    return NextResponse.json({ error: "Demasiados intentos. Espera 15 minutos y vuelve a probar." }, { status: 429 });
  }
  const body = (await req.json().catch(() => ({}))) as { user?: string; password?: string };
  if (!checkCredentials(String(body.user ?? ""), String(body.password ?? ""))) {
    noteLoginFailure(ip);
    return NextResponse.json({ error: "Usuario o contraseña incorrectos." }, { status: 401 });
  }
  clearLoginFailures(ip);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(sessionCookie(await createSessionToken()));
  return res;
}
