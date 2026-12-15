/**
 * Lógica del puzle, compartida por servidor y cliente (sin dependencias de Node).
 *
 * Una disposición es un array `arr` de longitud n²: `arr[pos]` es la pieza que hay en la
 * casilla `pos`. La pieza `k` va en la casilla `k`, así que está resuelto cuando `arr[i] === i`.
 * Un movimiento es un intercambio de dos casillas `[i, j]`. Con intercambios libres cualquier
 * permutación se puede resolver, así que "resoluble" solo exige que sea una permutación válida.
 */

export const GRID_MIN = 3;
export const GRID_MAX = 5;
export const TIME_MIN = 15;
export const TIME_MAX = 1800;
export const ATTEMPTS_MIN = 1;
export const ATTEMPTS_MAX = 10;

export const DEFAULT_GRID = 3;
export const DEFAULT_TIME_SEC = 120;
export const DEFAULT_ATTEMPTS = 3;

/** Margen que da el servidor sobre el tiempo límite (latencia de red). */
export const GRACE_SEC = 5;

/** Límite de movimientos aceptados en una sola entrega. */
export const MAX_SWAPS = 5000;

export function isSolved(arr: readonly number[]): boolean {
  return arr.every((v, i) => v === i);
}

export function correctCount(arr: readonly number[]): number {
  return arr.reduce((n, v, i) => n + (v === i ? 1 : 0), 0);
}

/** ¿Es una permutación de 0..len-1 con len = n², n dentro de los límites? */
export function isValidShuffle(v: unknown): v is number[] {
  if (!Array.isArray(v)) return false;
  const n = Math.sqrt(v.length);
  if (!Number.isInteger(n) || n < GRID_MIN || n > GRID_MAX) return false;
  const seen = new Set<number>();
  for (const x of v) {
    if (!Number.isInteger(x) || x < 0 || x >= v.length || seen.has(x)) return false;
    seen.add(x);
  }
  return true;
}

/** Aplica intercambios. Devuelve null si alguno no es válido. */
export function applySwaps(start: readonly number[], swaps: unknown): number[] | null {
  if (!Array.isArray(swaps) || swaps.length > MAX_SWAPS) return null;
  const arr = [...start];
  for (const s of swaps) {
    if (!Array.isArray(s) || s.length !== 2) return null;
    const [i, j] = s;
    if (!Number.isInteger(i) || !Number.isInteger(j) || i < 0 || j < 0 || i >= arr.length || j >= arr.length) return null;
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Baraja n×n con Fisher-Yates. `randInt(max)` da un entero en [0, max).
 * Repite hasta que como mucho una cuarta parte de las piezas quede en su sitio
 * (nunca sale ya resuelto).
 */
export function makeShuffle(n: number, randInt: (max: number) => number): number[] {
  const len = n * n;
  const maxCorrect = Math.floor(len / 4);
  for (;;) {
    const arr = Array.from({ length: len }, (_, i) => i);
    for (let i = len - 1; i > 0; i--) {
      const j = randInt(i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    if (!isSolved(arr) && correctCount(arr) <= maxCorrect) return arr;
  }
}

export function formatClock(ms: number): string {
  const t = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

/** "2 minutos", "1 minuto y 30 segundos", "45 segundos". */
export function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  const mm = m === 1 ? "1 minuto" : `${m} minutos`;
  const ss = s === 1 ? "1 segundo" : `${s} segundos`;
  if (m === 0) return ss;
  if (s === 0) return mm;
  return `${mm} y ${ss}`;
}
