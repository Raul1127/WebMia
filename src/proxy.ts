import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

/** Primera barrera de /admin. Cada ruta API de admin vuelve a comprobar la sesión por su cuenta. */
export async function proxy(req: NextRequest) {
  if (req.nextUrl.pathname.startsWith("/admin/login")) return NextResponse.next();
  const token = req.cookies.get("cr_session")?.value;
  const secret = process.env.SESSION_SECRET || "";
  let ok = false;
  if (token && secret.length >= 32) {
    try {
      const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), { algorithms: ["HS256"] });
      ok = payload.role === "admin";
    } catch {
      ok = false;
    }
  }
  if (ok) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = "/admin/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/admin", "/admin/:path*"] };
