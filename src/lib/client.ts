/** Utilidades compartidas por servidor y cliente (sin dependencias de Node). */

export function splitMs(ms: number) {
  const t = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(t / 86400), h: Math.floor((t % 86400) / 3600), m: Math.floor((t % 3600) / 60), s: t % 60 };
}
export const pad2 = (n: number) => String(n).padStart(2, "0");

const WEEKDAYS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const WEEKDAYS_LONG = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** "2026-12-14" → partes legibles, sin depender de la zona del dispositivo. */
export function dateParts(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay();
  return { day: d, month: MONTHS[m - 1], weekday: WEEKDAYS[wd], weekdayLong: WEEKDAYS_LONG[wd], year: y };
}
export const longDate = (date: string) => {
  const p = dateParts(date);
  return `${p.weekdayLong} ${p.day} de ${p.month}`;
};

/** YouTube, Vimeo o Spotify → URL de reproductor embebido. */
export function embedFor(raw: string | null): { src: string; kind: "youtube" | "vimeo" | "spotify" } | null {
  if (!raw) return null;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\.|^m\./, "");
  if (host === "youtu.be") return { kind: "youtube", src: `https://www.youtube-nocookie.com/embed/${u.pathname.slice(1)}` };
  if (host === "youtube.com" || host === "music.youtube.com") {
    const v = u.searchParams.get("v");
    const m = /^\/(?:shorts|embed|live)\/([\w-]+)/.exec(u.pathname);
    const id = v || m?.[1];
    if (id) return { kind: "youtube", src: `https://www.youtube-nocookie.com/embed/${id}` };
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const m = /(\d{5,})/.exec(u.pathname);
    if (m) return { kind: "vimeo", src: `https://player.vimeo.com/video/${m[1]}` };
  }
  if (host === "open.spotify.com") {
    const m = /^\/(?:intl-[a-z-]+\/)?(track|album|playlist|episode|show)\/([A-Za-z0-9]+)/.exec(u.pathname);
    if (m) return { kind: "spotify", src: `https://open.spotify.com/embed/${m[1]}/${m[2]}` };
  }
  return null;
}
