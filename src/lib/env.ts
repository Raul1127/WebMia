import path from "node:path";

const root = process.cwd();
const isProd = process.env.NODE_ENV === "production";

function resolveFrom(p: string | undefined, fallback: string) {
  if (!p) return path.join(/* turbopackIgnore: true */ root, fallback);
  return path.isAbsolute(p) ? p : path.join(/* turbopackIgnore: true */ root, p);
}

export const env = {
  isProd,
  timezone: process.env.APP_TIMEZONE || "Europe/Madrid",
  databasePath: resolveFrom(process.env.DATABASE_PATH, "data/app.db"),
  uploadDir: resolveFrom(process.env.UPLOAD_DIR, "uploads"),
  maxUploadBytes: Number(process.env.MAX_UPLOAD_MB || 500) * 1024 * 1024,
  adminUser: process.env.ADMIN_USER || "",
  adminPassword: process.env.ADMIN_PASSWORD || "",
  sessionSecret: process.env.SESSION_SECRET || "",
  /** Solo en desarrollo: hora simulada del servidor. */
  debugNow: !isProd && process.env.DEBUG_NOW ? process.env.DEBUG_NOW : null,
};

/** La hora del servidor. Nunca la del cliente. */
export function serverNow(): Date {
  if (env.debugNow) {
    const d = new Date(env.debugNow);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return new Date();
}
