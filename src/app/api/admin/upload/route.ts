import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { insertMedia } from "@/lib/repo";
import { env } from "@/lib/env";
import type { MediaKind } from "@/lib/types";

/** Lista blanca por extensión. El tipo MIME lo decide el servidor, no el navegador. */
const ALLOWED: Record<string, { kind: MediaKind; mime: string }> = {
  ".jpg": { kind: "image", mime: "image/jpeg" },
  ".jpeg": { kind: "image", mime: "image/jpeg" },
  ".png": { kind: "image", mime: "image/png" },
  ".webp": { kind: "image", mime: "image/webp" },
  ".gif": { kind: "image", mime: "image/gif" },
  ".avif": { kind: "image", mime: "image/avif" },
  ".mp4": { kind: "video", mime: "video/mp4" },
  ".m4v": { kind: "video", mime: "video/mp4" },
  ".webm": { kind: "video", mime: "video/webm" },
  ".mov": { kind: "video", mime: "video/quicktime" },
  ".mp3": { kind: "audio", mime: "audio/mpeg" },
  ".m4a": { kind: "audio", mime: "audio/mp4" },
  ".aac": { kind: "audio", mime: "audio/aac" },
  ".wav": { kind: "audio", mime: "audio/wav" },
  ".ogg": { kind: "audio", mime: "audio/ogg" },
};

/**
 * Subida en streaming: el cuerpo de la petición es el archivo tal cual
 * (PUT/POST con cabecera x-file-name). Va directo a disco, sin cargarlo en memoria.
 */
export async function POST(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;

  const originalName = decodeURIComponent(req.headers.get("x-file-name") || "archivo");
  const ext = path.extname(originalName).toLowerCase();
  const rule = ALLOWED[ext];
  if (!rule) {
    return NextResponse.json(
      { error: `El formato ${ext || "desconocido"} no está permitido. Usa JPG, PNG, WEBP, MP4, WEBM, MOV, MP3, M4A o WAV.` },
      { status: 415 },
    );
  }
  const declared = Number(req.headers.get("content-length") || 0);
  if (declared > env.maxUploadBytes) {
    return NextResponse.json({ error: `El archivo pasa del límite de ${Math.round(env.maxUploadBytes / 1048576)} MB.` }, { status: 413 });
  }
  if (!req.body) return NextResponse.json({ error: "No llegó ningún archivo." }, { status: 400 });

  fs.mkdirSync(env.uploadDir, { recursive: true });
  const id = randomUUID();
  const filename = `${id}${ext === ".jpeg" ? ".jpg" : ext}`;
  const finalPath = path.join(env.uploadDir, filename);
  const tmpPath = `${finalPath}.part`;

  let size = 0;
  const limiter = new Transform({
    transform(chunk: Buffer, _enc, cb) {
      size += chunk.length;
      if (size > env.maxUploadBytes) cb(new Error("TOO_LARGE"));
      else cb(null, chunk);
    },
  });

  try {
    await pipeline(Readable.fromWeb(req.body as import("node:stream/web").ReadableStream), limiter, fs.createWriteStream(tmpPath));
    if (size === 0) throw new Error("EMPTY");
    await fs.promises.rename(tmpPath, finalPath);
  } catch (e) {
    await fs.promises.rm(tmpPath, { force: true });
    const msg = (e as Error).message;
    if (msg === "TOO_LARGE") return NextResponse.json({ error: "El archivo es demasiado grande." }, { status: 413 });
    if (msg === "EMPTY") return NextResponse.json({ error: "El archivo está vacío." }, { status: 400 });
    return NextResponse.json({ error: "La subida se cortó. Vuelve a intentarlo." }, { status: 500 });
  }

  insertMedia({ id, filename, originalName, mime: rule.mime, size, kind: rule.kind });
  return NextResponse.json({ media: { id, kind: rule.kind, mime: rule.mime, url: `/api/media/${id}` } }, { status: 201 });
}
