import "server-only";
import fs from "node:fs";
import path from "node:path";
import { randomInt, randomUUID } from "node:crypto";
import { db, tx } from "./db";
import { env, serverNow } from "./env";
import type {
  AttemptStatus,
  Block,
  BlockType,
  ChallengeAttempt,
  ChallengeAttemptAdmin,
  ChallengeConfig,
  ChallengeInfo,
  CollagePhoto,
  CollageSlot,
  DayContent,
  DayStatus,
  MediaKind,
  MediaRef,
} from "./types";
import { BLOCK_TYPES, COLLAGE_SLOTS } from "./types";
import {
  ATTEMPTS_MAX,
  ATTEMPTS_MIN,
  DEFAULT_ATTEMPTS,
  DEFAULT_GRID,
  DEFAULT_TIME_SEC,
  GRACE_SEC,
  GRID_MAX,
  GRID_MIN,
  TIME_MAX,
  TIME_MIN,
  applySwaps,
  isSolved,
  makeShuffle,
} from "./puzzle";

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

export type UnlockedResult =
  | { status: "ok"; day: DayContent }
  | { status: "locked"; unlockAt: string }
  | { status: "challenge"; challenge: ChallengeInfo }
  | { status: "missing" };

/**
 * La única puerta pública al contenido: valida la hora en el servidor y,
 * si el día tiene prueba, que esté superada.
 */
export function getUnlockedDay(date: string, now = serverNow()): UnlockedResult {
  const d = dayRow(date);
  if (!d) return { status: "missing" };
  if (!isUnlocked(d.unlock_at, now)) return { status: "locked", unlockAt: d.unlock_at };
  const ch = activeChallenge(d.id);
  if (ch) {
    const st = challengeState(ch, now);
    if (!st.passed) return { status: "challenge", challenge: challengeInfo(ch, st, now) };
  }
  return { status: "ok", day: getDayContent(date)! };
}

/* ---------- La prueba del día (puzle) ---------- */

interface ChallengeRow {
  id: string;
  day_id: string;
  type: string;
  media_id: string | null;
  grid_size: number;
  time_limit_sec: number;
  max_attempts: number;
}
interface AttemptRow {
  id: string;
  challenge_id: string;
  started_at: string;
  shuffle: string;
  status: AttemptStatus;
  finished_at: string | null;
}

function challengeRow(dayId: string): ChallengeRow | undefined {
  return db().prepare("SELECT * FROM challenges WHERE day_id = ?").get(dayId) as unknown as ChallengeRow | undefined;
}

/** La prueba solo se aplica si tiene foto. */
function activeChallenge(dayId: string): ChallengeRow | null {
  const ch = challengeRow(dayId);
  return ch && ch.media_id ? ch : null;
}

const deadlineMs = (a: AttemptRow, ch: ChallengeRow) => Date.parse(a.started_at) + ch.time_limit_sec * 1000;

/** Un intento en curso cuyo tiempo (más el margen) ya pasó cuenta como fallado, y así se guarda. */
function expireAttempts(ch: ChallengeRow, now: Date) {
  const open = db()
    .prepare("SELECT * FROM challenge_attempts WHERE challenge_id = ? AND status = 'in_progress'")
    .all(ch.id) as unknown as AttemptRow[];
  for (const a of open) {
    const end = deadlineMs(a, ch);
    if (now.getTime() > end + GRACE_SEC * 1000) {
      db().prepare("UPDATE challenge_attempts SET status = 'failed', finished_at = ? WHERE id = ? AND status = 'in_progress'")
        .run(new Date(end).toISOString(), a.id);
    }
  }
}

interface ChallengeState {
  passed: boolean;
  inProgress: AttemptRow | null;
  used: number;
  lastFailed: boolean;
}

function challengeState(ch: ChallengeRow, now: Date): ChallengeState {
  expireAttempts(ch, now);
  const rows = db()
    .prepare("SELECT * FROM challenge_attempts WHERE challenge_id = ? ORDER BY started_at")
    .all(ch.id) as unknown as AttemptRow[];
  return {
    passed: rows.some((a) => a.status === "passed"),
    inProgress: rows.find((a) => a.status === "in_progress") ?? null,
    used: rows.length,
    lastFailed: rows.at(-1)?.status === "failed",
  };
}

function toAttempt(a: AttemptRow, ch: ChallengeRow): ChallengeAttempt {
  const shuffle = JSON.parse(a.shuffle) as number[];
  return {
    id: a.id,
    gridSize: Math.round(Math.sqrt(shuffle.length)),
    startedAt: a.started_at,
    deadline: new Date(deadlineMs(a, ch)).toISOString(),
    shuffle,
    mediaUrl: `/api/media/${ch.media_id}`,
  };
}

function challengeInfo(ch: ChallengeRow, st: ChallengeState, now: Date): ChallengeInfo {
  return {
    gridSize: ch.grid_size,
    timeLimitSec: ch.time_limit_sec,
    maxAttempts: ch.max_attempts,
    attemptsLeft: Math.max(0, ch.max_attempts - st.used),
    attempt: st.inProgress ? toAttempt(st.inProgress, ch) : null,
    lastFailed: st.lastFailed,
    serverNow: now.toISOString(),
  };
}

export type StartResult =
  | { status: "missing" | "locked" | "none" }
  | { status: "passed"; day: DayContent }
  | { status: "no_attempts"; challenge: ChallengeInfo }
  | { status: "started"; challenge: ChallengeInfo };

/**
 * Empieza un intento: la baraja la hace el servidor y queda guardada.
 * Si ya hay uno en curso devuelve ese mismo (recargar no rebaraja ni reinicia el tiempo).
 */
export function startChallenge(date: string, now = serverNow()): StartResult {
  const d = dayRow(date);
  if (!d) return { status: "missing" };
  if (!isUnlocked(d.unlock_at, now)) return { status: "locked" };
  const ch = activeChallenge(d.id);
  if (!ch) return { status: "none" };
  return tx(() => {
    const st = challengeState(ch, now);
    if (st.passed) return { status: "passed", day: getDayContent(date)! };
    if (st.inProgress) return { status: "started", challenge: challengeInfo(ch, st, now) };
    if (st.used >= ch.max_attempts) return { status: "no_attempts", challenge: challengeInfo(ch, st, now) };
    const shuffle = makeShuffle(ch.grid_size, (max) => randomInt(max));
    db().prepare("INSERT INTO challenge_attempts (id, challenge_id, started_at, shuffle, status) VALUES (?, ?, ?, ?, 'in_progress')")
      .run(randomUUID(), ch.id, now.toISOString(), JSON.stringify(shuffle));
    return { status: "started", challenge: challengeInfo(ch, challengeState(ch, now), now) };
  });
}

export type FinishResult =
  | { status: "missing" | "locked" | "none" | "invalid" }
  | { status: "passed"; day: DayContent }
  | { status: "failed"; challenge: ChallengeInfo }
  | { status: "no_attempt"; challenge: ChallengeInfo }
  | { status: "not_finished"; remainingMs: number };

/**
 * Entrega de un intento: el servidor aplica los intercambios sobre la baraja guardada
 * y decide. El cliente nunca dice si ha ganado.
 */
export function finishChallenge(date: string, swaps: unknown, now = serverNow()): FinishResult {
  const d = dayRow(date);
  if (!d) return { status: "missing" };
  if (!isUnlocked(d.unlock_at, now)) return { status: "locked" };
  const ch = activeChallenge(d.id);
  if (!ch) return { status: "none" };
  return tx(() => {
    const st = challengeState(ch, now);
    if (st.passed) return { status: "passed", day: getDayContent(date)! };
    const a = st.inProgress;
    if (!a) return { status: "no_attempt", challenge: challengeInfo(ch, st, now) };

    const result = applySwaps(JSON.parse(a.shuffle) as number[], swaps);
    if (!result) return { status: "invalid" };
    const elapsed = now.getTime() - Date.parse(a.started_at);
    const limit = ch.time_limit_sec * 1000;
    const solved = isSolved(result);

    if (solved && elapsed <= limit + GRACE_SEC * 1000) {
      db().prepare("UPDATE challenge_attempts SET status = 'passed', finished_at = ? WHERE id = ?").run(now.toISOString(), a.id);
      return { status: "passed", day: getDayContent(date)! };
    }
    // Sin resolver y con tiempo todavía: no se gasta el intento (puede ser un desfase del reloj).
    if (!solved && elapsed < limit) return { status: "not_finished", remainingMs: limit - elapsed };

    db().prepare("UPDATE challenge_attempts SET status = 'failed', finished_at = ? WHERE id = ?")
      .run(new Date(Math.min(now.getTime(), Date.parse(a.started_at) + limit)).toISOString(), a.id);
    return { status: "failed", challenge: challengeInfo(ch, challengeState(ch, now), now) };
  });
}

/* ---------- La prueba: admin ---------- */

export function getChallengeAdmin(date: string): { challenge: ChallengeConfig | null; attempts: ChallengeAttemptAdmin[] } | null {
  const d = dayRow(date);
  if (!d) return null;
  const ch = challengeRow(d.id);
  if (!ch) return { challenge: null, attempts: [] };
  expireAttempts(ch, serverNow());
  const m = ch.media_id ? getMedia(ch.media_id) : null;
  const attempts = (db()
    .prepare("SELECT * FROM challenge_attempts WHERE challenge_id = ? ORDER BY started_at")
    .all(ch.id) as unknown as AttemptRow[]).map((a) => ({ id: a.id, startedAt: a.started_at, finishedAt: a.finished_at, status: a.status }));
  return {
    challenge: {
      id: ch.id,
      media: m ? mediaRef(m.id, m.kind, m.mime) : null,
      gridSize: ch.grid_size,
      timeLimitSec: ch.time_limit_sec,
      maxAttempts: ch.max_attempts,
    },
    attempts,
  };
}

export interface ChallengeInput {
  mediaId?: string | null;
  gridSize?: number;
  timeLimitSec?: number;
  maxAttempts?: number;
}

/** Crea o actualiza la prueba de un día. */
export function upsertChallenge(date: string, input: ChallengeInput) {
  const d = dayRow(date);
  if (!d) return null;
  const cur = challengeRow(d.id);
  const int = (v: unknown, lo: number, hi: number, fb: number) => Math.round(clamp(v ?? fb, lo, hi, fb));
  let mediaId = input.mediaId === undefined ? (cur?.media_id ?? null) : input.mediaId || null;
  if (mediaId) {
    const m = getMedia(mediaId);
    if (!m || m.kind !== "image") mediaId = null;
  }
  const next = {
    grid: int(input.gridSize, GRID_MIN, GRID_MAX, cur?.grid_size ?? DEFAULT_GRID),
    time: int(input.timeLimitSec, TIME_MIN, TIME_MAX, cur?.time_limit_sec ?? DEFAULT_TIME_SEC),
    attempts: int(input.maxAttempts, ATTEMPTS_MIN, ATTEMPTS_MAX, cur?.max_attempts ?? DEFAULT_ATTEMPTS),
  };
  if (cur) {
    db().prepare("UPDATE challenges SET media_id = ?, grid_size = ?, time_limit_sec = ?, max_attempts = ? WHERE id = ?")
      .run(mediaId, next.grid, next.time, next.attempts, cur.id);
    if (cur.media_id && cur.media_id !== mediaId) removeMediaIfOrphan(cur.media_id);
  } else {
    db().prepare(
      "INSERT INTO challenges (id, day_id, type, media_id, grid_size, time_limit_sec, max_attempts, created_at) VALUES (?, ?, 'puzzle', ?, ?, ?, ?, ?)",
    ).run(randomUUID(), d.id, mediaId, next.grid, next.time, next.attempts, new Date().toISOString());
  }
  return getChallengeAdmin(date);
}

export function deleteChallenge(date: string): boolean {
  const d = dayRow(date);
  const ch = d && challengeRow(d.id);
  if (!ch) return false;
  db().prepare("DELETE FROM challenges WHERE id = ?").run(ch.id);
  if (ch.media_id) removeMediaIfOrphan(ch.media_id);
  return true;
}

export function resetChallengeAttempts(date: string) {
  const d = dayRow(date);
  const ch = d && challengeRow(d.id);
  if (!ch) return null;
  db().prepare("DELETE FROM challenge_attempts WHERE challenge_id = ?").run(ch.id);
  return getChallengeAdmin(date);
}

/* ---------- Días: admin ---------- */

export function listDaysAdmin() {
  const rows = db()
    .prepare(
      `SELECT d.date, d.unlock_at, d.title, d.is_special, COUNT(b.id) AS blocks,
              (SELECT COUNT(*) FROM challenges c WHERE c.day_id = d.id AND c.media_id IS NOT NULL) AS has_challenge
       FROM days d LEFT JOIN blocks b ON b.day_id = d.id GROUP BY d.id ORDER BY d.date`,
    )
    .all() as Row[];
  return rows.map((r) => ({
    date: String(r.date),
    unlockAt: String(r.unlock_at),
    title: s(r.title),
    isSpecial: !!r.is_special,
    blocks: Number(r.blocks),
    hasChallenge: Number(r.has_challenge) > 0,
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
    db().prepare("SELECT 1 FROM collage_photos WHERE media_id = ? LIMIT 1").get(id) ||
    db().prepare("SELECT 1 FROM challenges WHERE media_id = ? LIMIT 1").get(id);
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

  // Archivos de bloques: día abierto por hora y, si tiene prueba, superada.
  const blockDays = db()
    .prepare("SELECT d.id, d.unlock_at FROM blocks b JOIN days d ON d.id = b.day_id WHERE b.media_id = ?")
    .all(id) as Row[];
  for (const r of blockDays) {
    if (!isUnlocked(String(r.unlock_at), now)) continue;
    const ch = activeChallenge(String(r.id));
    if (!ch || challengeState(ch, now).passed) return true;
  }

  // La foto del puzle: día abierto por hora y un intento en curso o superado.
  const puzzleDays = db()
    .prepare("SELECT d.id, d.unlock_at FROM challenges c JOIN days d ON d.id = c.day_id WHERE c.media_id = ?")
    .all(id) as Row[];
  for (const r of puzzleDays) {
    if (!isUnlocked(String(r.unlock_at), now)) continue;
    const ch = activeChallenge(String(r.id));
    if (!ch) continue;
    const st = challengeState(ch, now);
    if (st.passed || st.inProgress) return true;
  }
  return false;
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
