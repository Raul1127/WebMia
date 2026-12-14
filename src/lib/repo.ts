import "server-only";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { db, tx } from "./db";
import { env, serverNow } from "./env";
import type { Block, BlockType, CollagePhoto, CollageSlot, DayContent, DayStatus, MediaKind, MediaRef } from "./types";
import { BLOCK_TYPES, COLLAGE_SLOTS } from "./types";

type Row = Record<string, unknown>;
const s = (v: unknown) => (v == null ? null : String(v));

interface DayRow { id: string; date: string; unlock_at: string; title: string | null; is_special: number }

function dayRow(date: string): DayRow | undefined {
  return db().prepare("SELECT * FROM days WHERE date = ?").get(date) as unknown as DayRow | undefined;
}

export function isUnlocked(unlockAtIso: string, now = serverNow()): boolean {
  return now.getTime() >= new Date(unlockAtIso).getTime();
}

/* ---------- Días: parte pública ---------- */

/** Solo fecha, hora de apertura y estado. Nunca contenido. */
export function listDayStatus(now = serverNow()): DayStatus[] {
  const rows = db().prepare("SELECT date, unlock_at, is_special FROM days ORDER BY date").all() as unknown as DayRow[];
  return rows.map((r) => ({
    date: r.date,
    unlockAt: r.unlock_at,
    unlocked: isUnlocked(r.unlock_at, now),
    isSpecial: !!r.is_special,
  }));
}

/** Contenido completo de un día. La comprobación de fecha la hace quien llama (o `getUnlockedDay`). */
export function getDayContent(date: string): DayContent | null {
  const d = dayRow(date);
  if (!d) return null;
  return { date: d.date, unlockAt: d.unlock_at, isSpecial: !!d.is_special, title: d.title, blocks: listBlocks(d.id) };
}

export type UnlockedResult = { status: "ok"; day: DayContent } | { status: "locked"; unlockAt: string } | { status: "missing" };

/** La única puerta pública al contenido: valida la hora en el servidor. */
export function getUnlockedDay(date: string, now = serverNow()): UnlockedResult {
  const d = dayRow(date);
  if (!d) return { status: "missing" };
  if (!isUnlocked(d.unlock_at, now)) return { status: "locked", unlockAt: d.unlock_at };
  return { status: "ok", day: getDayContent(date)! };
}

/* ---------- Días: admin ---------- */

export function listDaysAdmin() {
  const rows = db()
    .prepare(
      `SELECT d.date, d.unlock_at, d.title, d.is_special, COUNT(b.id) AS blocks
       FROM days d LEFT JOIN blocks b ON b.day_id = d.id GROUP BY d.id ORDER BY d.date`,
    )
    .all() as Row[];
  return rows.map((r) => ({
    date: String(r.date),
    unlockAt: String(r.unlock_at),
    title: s(r.title),
    isSpecial: !!r.is_special,
    blocks: Number(r.blocks),
  }));
}

export function updateDay(date: string, patch: { unlockAt?: string; title?: string | null }) {
  const d = dayRow(date);
  if (!d) return null;
  const unlockAt = patch.unlockAt ?? d.unlock_at;
  const title = patch.title === undefined ? d.title : patch.title?.trim() || null;
  db().prepare("UPDATE days SET unlock_at = ?, title = ? WHERE id = ?").run(unlockAt, title, d.id);
  return getDayContent(date);
}

/* ---------- Bloques ---------- */

function mediaRef(id: unknown, kind: unknown, mime: unknown): MediaRef | null {
  if (!id) return null;
  return { id: String(id), kind: String(kind) as MediaKind, mime: String(mime), url: `/api/media/${id}` };
}

function toBlock(r: Row): Block {
  return {
    id: String(r.id),
    type: String(r.type) as BlockType,
    position: Number(r.position),
    title: s(r.title),
    body: s(r.body),
    url: s(r.url),
    caption: s(r.caption),
    media: mediaRef(r.media_id, r.m_kind, r.m_mime),
  };
}

const BLOCK_SELECT = `SELECT b.*, m.kind AS m_kind, m.mime AS m_mime FROM blocks b LEFT JOIN media m ON m.id = b.media_id`;

export function listBlocks(dayId: string): Block[] {
  return (db().prepare(`${BLOCK_SELECT} WHERE b.day_id = ? ORDER BY b.position`).all(dayId) as Row[]).map(toBlock);
}

export function getBlock(id: string): Block | null {
  const r = db().prepare(`${BLOCK_SELECT} WHERE b.id = ?`).get(id) as Row | undefined;
  return r ? toBlock(r) : null;
}

export interface BlockInput {
  title?: string | null;
  body?: string | null;
  url?: string | null;
  caption?: string | null;
  mediaId?: string | null;
}

const clean = (v: string | null | undefined, max: number) => {
  if (v == null) return null;
  const t = String(v).slice(0, max);
  return t.trim() === "" ? null : t;
};

function cleanUrl(v: string | null | undefined): string | null {
  const t = clean(v, 2000)?.trim();
  if (!t) return null;
  try {
    const u = new URL(t);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export function createBlock(date: string, type: BlockType): Block | null {
  if (!BLOCK_TYPES.includes(type)) return null;
  const d = dayRow(date);
  if (!d) return null;
  const max = db().prepare("SELECT COALESCE(MAX(position), -1) AS m FROM blocks WHERE day_id = ?").get(d.id) as Row;
  const id = randomUUID();
  const now = new Date().toISOString();
  db().prepare("INSERT INTO blocks (id, day_id, position, type, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run(id, d.id, Number(max.m) + 1, type, now, now);
  return getBlock(id);
}

export function updateBlock(id: string, input: BlockInput): Block | null {
  const cur = db().prepare("SELECT * FROM blocks WHERE id = ?").get(id) as Row | undefined;
  if (!cur) return null;
  const next = {
    title: input.title === undefined ? s(cur.title) : clean(input.title, 300),
    body: input.body === undefined ? s(cur.body) : clean(input.body, 50_000),
    url: input.url === undefined ? s(cur.url) : cleanUrl(input.url),
    caption: input.caption === undefined ? s(cur.caption) : clean(input.caption, 500),
    mediaId: input.mediaId === undefined ? s(cur.media_id) : input.mediaId || null,
  };
  if (next.mediaId && !getMedia(next.mediaId)) next.mediaId = null;
  db().prepare("UPDATE blocks SET title = ?, body = ?, url = ?, caption = ?, media_id = ?, updated_at = ? WHERE id = ?")
    .run(next.title, next.body, next.url, next.caption, next.mediaId, new Date().toISOString(), id);
  const old = s(cur.media_id);
  if (old && old !== next.mediaId) removeMediaIfOrphan(old);
  return getBlock(id);
}

export function deleteBlock(id: string): boolean {
  const cur = db().prepare("SELECT media_id FROM blocks WHERE id = ?").get(id) as Row | undefined;
  if (!cur) return false;
  db().prepare("DELETE FROM blocks WHERE id = ?").run(id);
  if (cur.media_id) removeMediaIfOrphan(String(cur.media_id));
  return true;
}

export function reorderBlocks(date: string, ids: string[]): Block[] | null {
  const d = dayRow(date);
  if (!d) return null;
  const existing = new Set(listBlocks(d.id).map((b) => b.id));
  if (ids.length !== existing.size || !ids.every((i) => existing.has(i))) return null;
  tx(() => {
    const st = db().prepare("UPDATE blocks SET position = ? WHERE id = ? AND day_id = ?");
    ids.forEach((id, i) => st.run(i, id, d.id));
  });
  return listBlocks(d.id);
}

/* ---------- Archivos ---------- */

export interface MediaRow { id: string; filename: string; mime: string; size: number; kind: MediaKind }

export function getMedia(id: string): MediaRow | null {
  return (db().prepare("SELECT id, filename, mime, size, kind FROM media WHERE id = ?").get(id) as unknown as MediaRow) ?? null;
}

export function insertMedia(m: { id: string; filename: string; originalName: string; mime: string; size: number; kind: MediaKind }) {
  db().prepare("INSERT INTO media (id, filename, original_name, mime, size, kind, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(m.id, m.filename, m.originalName.slice(0, 255), m.mime, m.size, m.kind, new Date().toISOString());
}

export function mediaFilePath(m: MediaRow): string {
  return path.join(env.uploadDir, path.basename(m.filename));
}

export function removeMediaIfOrphan(id: string) {
  const used =
    db().prepare("SELECT 1 FROM blocks WHERE media_id = ? LIMIT 1").get(id) ||
    db().prepare("SELECT 1 FROM collage_photos WHERE media_id = ? LIMIT 1").get(id);
  if (used) return;
  const m = getMedia(id);
  if (!m) return;
  db().prepare("DELETE FROM media WHERE id = ?").run(id);
  fs.rm(mediaFilePath(m), { force: true }, () => {});
}

/**
 * ¿Puede servirse este archivo a quien lo pide?
 * Público: fotos del collage, o archivos de un día ya desbloqueado (hora del servidor).
 * Admin: todo.
 */
export function canServeMedia(id: string, isAdmin: boolean, now = serverNow()): boolean {
  if (isAdmin) return true;
  if (db().prepare("SELECT 1 FROM collage_photos WHERE media_id = ?").get(id)) return true;
  const rows = db()
    .prepare("SELECT d.unlock_at FROM blocks b JOIN days d ON d.id = b.day_id WHERE b.media_id = ?")
    .all(id) as Row[];
  return rows.some((r) => isUnlocked(String(r.unlock_at), now));
}

/* ---------- Collage ---------- */

function toPhoto(r: Row): CollagePhoto {
  return {
    id: String(r.id),
    mediaId: String(r.media_id),
    url: `/api/media/${r.media_id}`,
    slot: String(r.slot) as CollageSlot,
    offsetX: Number(r.offset_x),
    offsetY: Number(r.offset_y),
    rotation: Number(r.rotation),
    scale: Number(r.scale),
    zIndex: Number(r.z_index),
    caption: s(r.caption),
    credit: s(r.credit),
    creditUrl: s(r.credit_url),
  };
}

export function listCollage(): CollagePhoto[] {
  return (db().prepare("SELECT * FROM collage_photos ORDER BY z_index, created_at").all() as Row[]).map(toPhoto);
}

export function createCollagePhoto(mediaId: string, slot?: CollageSlot): CollagePhoto | null {
  const m = getMedia(mediaId);
  if (!m || m.kind !== "image") return null;
  const count = (db().prepare("SELECT COUNT(*) AS c FROM collage_photos").get() as Row).c as number;
  const useSlot = slot && COLLAGE_SLOTS.includes(slot) ? slot : COLLAGE_SLOTS[Number(count) % COLLAGE_SLOTS.length];
  const id = randomUUID();
  const rotation = Math.round((Math.random() * 16 - 8) * 2) / 2;
  db().prepare(
    `INSERT INTO collage_photos (id, media_id, slot, offset_x, offset_y, rotation, scale, z_index, created_at)
     VALUES (?, ?, ?, 0, 0, ?, 1, ?, ?)`,
  ).run(id, mediaId, useSlot, rotation, Number(count) + 1, new Date().toISOString());
  return toPhoto(db().prepare("SELECT * FROM collage_photos WHERE id = ?").get(id) as Row);
}

const clamp = (v: unknown, lo: number, hi: number, fb: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fb;
};

export function updateCollagePhoto(id: string, p: Partial<CollagePhoto>): CollagePhoto | null {
  const cur = db().prepare("SELECT * FROM collage_photos WHERE id = ?").get(id) as Row | undefined;
  if (!cur) return null;
  const c = toPhoto(cur);
  const slot = p.slot && COLLAGE_SLOTS.includes(p.slot) ? p.slot : c.slot;
  const caption = p.caption === undefined ? c.caption : clean(p.caption, 80);
  const credit = p.credit === undefined ? c.credit : clean(p.credit, 200);
  db().prepare(
    `UPDATE collage_photos SET slot = ?, offset_x = ?, offset_y = ?, rotation = ?, scale = ?, z_index = ?, caption = ?, credit = ?, credit_url = ? WHERE id = ?`,
  ).run(
    slot,
    clamp(p.offsetX ?? c.offsetX, -60, 60, 0),
    clamp(p.offsetY ?? c.offsetY, -60, 60, 0),
    clamp(p.rotation ?? c.rotation, -15, 15, 0),
    clamp(p.scale ?? c.scale, 0.5, 1.6, 1),
    Math.round(clamp(p.zIndex ?? c.zIndex, 1, 50, 1)),
    caption,
    credit,
    credit ? c.creditUrl : null,
    id,
  );
  return toPhoto(db().prepare("SELECT * FROM collage_photos WHERE id = ?").get(id) as Row);
}

export function deleteCollagePhoto(id: string): boolean {
  const cur = db().prepare("SELECT media_id FROM collage_photos WHERE id = ?").get(id) as Row | undefined;
  if (!cur) return false;
  db().prepare("DELETE FROM collage_photos WHERE id = ?").run(id);
  removeMediaIfOrphan(String(cur.media_id));
  return true;
}
