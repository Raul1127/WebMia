import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { SignJWT, jwtVerify } from "jose";
import { env } from "./env";

export const SESSION_COOKIE = "cr_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 días

function secretKey(): Uint8Array {
  if (env.sessionSecret.length < 32) {
    throw new Error("SESSION_SECRET falta o tiene menos de 32 caracteres. Revisa tu .env.");
  }
  return new TextEncoder().encode(env.sessionSecret);
}

export function credentialsConfigured() {
  return !!env.adminUser && !!env.adminPassword && env.sessionSecret.length >= 32;
}

const digest = (v: string) => createHash("sha256").update(v).digest();
export function checkCredentials(user: string, password: string): boolean {
  if (!credentialsConfigured()) return false;
  const okUser = timingSafeEqual(digest(user), digest(env.adminUser));
  const okPass = timingSafeEqual(digest(password), digest(env.adminPassword));
  return okUser && okPass;
}

export async function createSessionToken(): Promise<string> {
  return new SignJWT({ role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(env.adminUser)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secretKey());
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    return payload.role === "admin" && payload.sub === env.adminUser;
  } catch {
    return false;
  }
}

export const sessionCookie = (value: string, maxAge = MAX_AGE) => ({
  name: SESSION_COOKIE,
  value,
  httpOnly: true,
  secure: env.isProd,
  sameSite: "strict" as const,
  path: "/",
  maxAge,
});

/** Para componentes de servidor. */
export async function isAdmin(): Promise<boolean> {
  const jar = await cookies();
  return verifySessionToken(jar.get(SESSION_COOKIE)?.value);
}

/**
 * Para rutas API de escritura: sesión válida y, en peticiones que modifican,
 * el Origin debe ser el propio sitio (defensa extra contra CSRF).
 */
export async function requireAdmin(req: NextRequest): Promise<NextResponse | null> {
  const ok = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
  if (!ok) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  return checkOrigin(req);
}

/** En peticiones que modifican, el Origin (si lo hay) debe ser el propio sitio. */
export function checkOrigin(req: NextRequest): NextResponse | null {
  if (req.method !== "GET" && req.method !== "HEAD") {
    const origin = req.headers.get("origin");
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    if (origin && host && new URL(origin).host !== host) {
      return NextResponse.json({ error: "Origen no permitido" }, { status: 403 });
    }
  }
  return null;
}

/* Límite simple de intentos de login, en memoria. */
const attempts = new Map<string, { n: number; until: number }>();
export function loginBlocked(ip: string): boolean {
  const a = attempts.get(ip);
  return !!a && a.n >= 5 && a.until > Date.now();
}
export function noteLoginFailure(ip: string) {
  const a = attempts.get(ip);
  const fresh = !a || a.until < Date.now();
  attempts.set(ip, { n: fresh ? 1 : a!.n + 1, until: Date.now() + 15 * 60 * 1000 });
}
export function clearLoginFailures(ip: string) {
  attempts.delete(ip);
}
