export type BlockType = "text" | "image" | "video" | "audio" | "link" | "quote" | "coupon";
export const BLOCK_TYPES: BlockType[] = ["text", "image", "video", "audio", "link", "quote", "coupon"];

export type MediaKind = "image" | "video" | "audio";

export interface MediaRef {
  id: string;
  kind: MediaKind;
  mime: string;
  url: string;
}

export interface Block {
  id: string;
  type: BlockType;
  position: number;
  title: string | null;
  body: string | null;
  url: string | null;
  caption: string | null;
  media: MediaRef | null;
}

/** Lo único que la parte pública sabe de un día bloqueado. */
export interface DayStatus {
  date: string;
  unlockAt: string; // ISO UTC
  unlocked: boolean;
  isSpecial: boolean;
}

export interface DayContent {
  date: string;
  unlockAt: string;
  isSpecial: boolean;
  title: string | null;
  blocks: Block[];
}

/* ---------- La prueba del día (puzle) ---------- */

export type AttemptStatus = "in_progress" | "passed" | "failed";

/** Un intento en curso, tal como lo ve ella: solo lo necesario para jugar. */
export interface ChallengeAttempt {
  id: string;
  gridSize: number;
  startedAt: string; // ISO UTC
  deadline: string; // startedAt + tiempo límite
  shuffle: number[]; // disposición inicial: shuffle[casilla] = pieza
  mediaUrl: string;
}

/** Lo que la parte pública sabe de un día abierto por hora con prueba sin superar. */
export interface ChallengeInfo {
  gridSize: number;
  timeLimitSec: number;
  maxAttempts: number;
  attemptsLeft: number;
  attempt: ChallengeAttempt | null;
  lastFailed: boolean;
  serverNow: string;
}

/** Configuración de la prueba en el panel. */
export interface ChallengeConfig {
  id: string;
  media: MediaRef | null;
  gridSize: number;
  timeLimitSec: number;
  maxAttempts: number;
}

export interface ChallengeAttemptAdmin {
  id: string;
  startedAt: string;
  finishedAt: string | null;
  status: AttemptStatus;
}

export interface CollagePhoto {
  id: string;
  mediaId: string;
  url: string;
  slot: CollageSlot;
  offsetX: number;
  offsetY: number;
  rotation: number;
  scale: number;
  zIndex: number;
  caption: string | null;
  credit: string | null;
  creditUrl: string | null;
}

export type CollageSlot = "top-left" | "left" | "bottom-left" | "top-right" | "right" | "bottom-right";
export const COLLAGE_SLOTS: CollageSlot[] = ["top-left", "left", "bottom-left", "top-right", "right", "bottom-right"];
