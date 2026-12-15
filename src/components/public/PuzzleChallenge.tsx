"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowLeft, Puzzle, RotateCcw, Timer } from "lucide-react";
import type { ChallengeAttempt, ChallengeInfo, DayContent } from "@/lib/types";
import { applySwaps, formatClock, formatDuration, isSolved, makeShuffle } from "@/lib/puzzle";

/**
 * La prueba del día: un puzle con una foto, a contrarreloj.
 *
 * En modo "live" todo lo decide el servidor: él baraja, guarda la hora de inicio y comprueba
 * la solución. Este componente solo pinta, cuenta los intercambios y los entrega.
 * En modo "preview" (panel) se juega en local y no se registra nada.
 */
export type PuzzleSource =
  | { kind: "live"; date: string; info: ChallengeInfo }
  | { kind: "preview"; gridSize: number; timeLimitSec: number; mediaUrl: string };

interface Play {
  id: string;
  n: number;
  start: number[];
  deadline: number; // ms, hora del servidor
  mediaUrl: string;
}

type Stage =
  | { s: "intro" }
  | { s: "starting" }
  | { s: "playing" }
  | { s: "checking"; failedRequest?: boolean }
  | { s: "won"; day: DayContent | null }
  | { s: "lost"; attemptsLeft: number | null }
  | { s: "error" };

const EASE = [0.16, 1, 0.3, 1] as const;
const storeKey = (id: string) => `cr-puzzle-${id}`;

function toPlay(a: ChallengeAttempt): Play {
  return { id: a.id, n: a.gridSize, start: a.shuffle, deadline: Date.parse(a.deadline), mediaUrl: a.mediaUrl };
}

function loadSwaps(play: Play): { arr: number[]; swaps: [number, number][] } {
  try {
    const saved = JSON.parse(localStorage.getItem(storeKey(play.id)) || "[]");
    const arr = applySwaps(play.start, saved);
    if (arr) return { arr, swaps: saved };
  } catch {}
  return { arr: [...play.start], swaps: [] };
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
const rowCol = (pos: number, n: number) => `fila ${Math.floor(pos / n) + 1}, columna ${(pos % n) + 1}`;

export function PuzzleChallenge({
  source,
  onContinue,
  onClose,
}: {
  source: PuzzleSource;
  onContinue: (day: DayContent | null) => void;
  onClose: () => void;
}) {
  const reduce = useReducedMotion();
  const live = source.kind === "live" ? source : null;
  const gridSize = live ? live.info.gridSize : source.kind === "preview" ? source.gridSize : 3;
  const timeLimitSec = live ? live.info.timeLimitSec : source.kind === "preview" ? source.timeLimitSec : 120;

  // Desfase entre el reloj del servidor y el del dispositivo: adelantar el móvil no da más tiempo.
  const offset = useRef(live ? Date.parse(live.info.serverNow) - Date.now() : 0);
  const serverClock = useCallback(() => Date.now() + offset.current, []);

  const [info, setInfo] = useState<ChallengeInfo | null>(live?.info ?? null);
  const [play, setPlay] = useState<Play | null>(null);
  const [arr, setArr] = useState<number[]>([]);
  const swapsRef = useRef<[number, number][]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [now, setNow] = useState(() => serverClock());
  const [announce, setAnnounce] = useState("");
  const submitting = useRef(false);

  const [stage, setStage] = useState<Stage>(() => {
    if (live?.info.attempt) return { s: "starting" }; // se retoma en el efecto de abajo
    if (live && live.info.attemptsLeft === 0) return { s: "lost", attemptsLeft: 0 };
    return { s: "intro" };
  });

  const begin = useCallback((p: Play) => {
    const saved = loadSwaps(p);
    swapsRef.current = saved.swaps;
    submitting.current = false;
    setPlay(p);
    setArr(saved.arr);
    setSelected(null);
    setNow(Date.now() + offset.current);
    setStage({ s: "playing" });
    setAnnounce(`Empieza la prueba. Tienes ${formatDuration(Math.max(0, Math.round((p.deadline - Date.now() - offset.current) / 1000)))}.`);
  }, []);

  // Si al abrir ya había un intento en curso (recarga, o volvió a entrar), se retoma tal cual.
  useEffect(() => {
    if (live?.info.attempt) begin(toPlay(live.info.attempt));
    // Solo al montar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------- Empezar ---------- */

  async function start() {
    if (source.kind === "preview") {
      const n = source.gridSize;
      begin({
        id: `preview-${Date.now()}`,
        n,
        start: makeShuffle(n, (max) => Math.floor(Math.random() * max)),
        deadline: Date.now() + source.timeLimitSec * 1000,
        mediaUrl: source.mediaUrl,
      });
      return;
    }
    setStage({ s: "starting" });
    try {
      const t0 = Date.now();
      const r = await fetch(`/api/days/${source.date}/challenge/start`, { method: "POST", cache: "no-store" });
      const j = await r.json();
      if (j.result === "passed") {
        setStage({ s: "won", day: j.day });
        return;
      }
      if (j.result === "no_attempts") {
        setInfo(j.challenge);
        setStage({ s: "lost", attemptsLeft: 0 });
        return;
      }
      if (!r.ok || j.result !== "started") throw new Error();
      offset.current = Date.parse(j.serverNow) + (Date.now() - t0) / 2 - Date.now();
      setInfo(j.challenge);
      begin(toPlay(j.attempt));
    } catch {
      setStage({ s: "error" });
    }
  }

  /* ---------- Entregar ---------- */

  const submit = useCallback(
    async (finalArr: number[]) => {
      if (!play || submitting.current) return;
      submitting.current = true;
      setSelected(null);

      if (source.kind === "preview") {
        const won = isSolved(finalArr);
        setStage(won ? { s: "won", day: null } : { s: "lost", attemptsLeft: null });
        setAnnounce(won ? "¡Has completado el puzle!" : "Se acabó el tiempo.");
        return;
      }

      setStage({ s: "checking" });
      try {
        const r = await fetch(`/api/days/${source.date}/challenge/finish`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ swaps: swapsRef.current }),
          cache: "no-store",
        });
        const j = await r.json();
        if (j.result === "passed") {
          localStorage.removeItem(storeKey(play.id));
          setStage({ s: "won", day: j.day });
          setAnnounce("¡Has completado el puzle! Pulsa Siguiente para abrir la carta.");
        } else if (j.result === "not_finished") {
          // El reloj de este dispositivo iba por delante: el servidor dice que aún queda tiempo.
          offset.current = Date.parse(j.serverNow) - Date.now();
          submitting.current = false;
          setNow(Date.now() + offset.current);
          setStage({ s: "playing" });
        } else if (j.result === "failed" || j.result === "no_attempt") {
          localStorage.removeItem(storeKey(play.id));
          setInfo(j.challenge);
          const left = j.challenge?.attemptsLeft ?? 0;
          setStage({ s: "lost", attemptsLeft: left });
          setAnnounce(`Se acabó el tiempo. ${left > 0 ? `Te ${plural(left, "queda 1 intento", `quedan ${left} intentos`)}.` : "No quedan intentos."}`);
        } else {
          throw new Error();
        }
      } catch {
        submitting.current = false;
        setStage({ s: "checking", failedRequest: true });
      }
    },
    [play, source],
  );

  /* ---------- Reloj ---------- */

  const playing = stage.s === "playing";
  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => setNow(serverClock()), 250);
    return () => window.clearInterval(t);
  }, [playing, serverClock]);

  const remaining = play ? play.deadline - now : timeLimitSec * 1000;
  const remSec = Math.ceil(remaining / 1000);

  useEffect(() => {
    if (!playing || !play) return;
    if (remaining <= 0) submit(arr);
    else if (remSec === 30 || remSec === 10) setAnnounce(`Quedan ${remSec} segundos.`);
  }, [playing, play, remaining, remSec, arr, submit]);

  /* ---------- Mover piezas ---------- */

  function tap(pos: number) {
    if (stage.s !== "playing" || !play) return;
    if (selected === null) {
      setSelected(pos);
      setAnnounce(`Pieza ${arr[pos] + 1} elegida, en ${rowCol(pos, play.n)}. Toca otra para cambiarlas.`);
      return;
    }
    if (selected === pos) {
      setSelected(null);
      setAnnounce("Pieza soltada.");
      return;
    }
    const next = [...arr];
    [next[selected], next[pos]] = [next[pos], next[selected]];
    swapsRef.current = [...swapsRef.current, [selected, pos]];
    try {
      localStorage.setItem(storeKey(play.id), JSON.stringify(swapsRef.current));
    } catch {}
    setArr(next);
    setSelected(null);
    if (isSolved(next)) submit(next);
    else setAnnounce("Piezas cambiadas.");
  }

  /* ---------- Foco ---------- */

  const primaryRef = useRef<HTMLButtonElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (stage.s === "playing") boardRef.current?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
    else if (stage.s === "intro" || stage.s === "won" || stage.s === "lost" || stage.s === "error") primaryRef.current?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage.s]);

  /* ---------- Pintar ---------- */

  const attemptsLeft = info?.attemptsLeft ?? null;
  const maxAttempts = info?.maxAttempts ?? null;
  const showBoard = play && (stage.s === "playing" || stage.s === "checking" || stage.s === "won" || (stage.s === "lost" && !!play));
  const n = play?.n ?? gridSize;
  const urgent = playing && remaining <= 20_000;
  const pct = play ? Math.max(0, Math.min(1, remaining / (timeLimitSec * 1000))) : 1;

  const tiles = useMemo(() => arr.map((piece, pos) => ({ piece, pos })), [arr]);

  return (
    <motion.section
      className="puzzle"
      aria-labelledby="puzzle-title"
      initial={reduce ? false : { opacity: 0, y: 32, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.55, ease: EASE }}
    >
      <div className="puzzle__bar">
        <button type="button" className="btn btn--quiet" onClick={onClose}>
          <ArrowLeft aria-hidden="true" size={18} strokeWidth={1.75} />
          Volver
        </button>
        {play && (stage.s === "playing" || stage.s === "checking") && (
          <p className={`puzzle__clock num${urgent ? " is-urgent" : ""}`} role="timer" aria-label={`Tiempo restante: ${formatClock(remaining)}`}>
            <Timer aria-hidden="true" size={18} strokeWidth={1.75} />
            {formatClock(remaining)}
          </p>
        )}
      </div>

      {play && (stage.s === "playing" || stage.s === "checking") && (
        <div className="puzzle__meter" aria-hidden="true">
          <span style={{ transform: `scaleX(${pct})` }} className={urgent ? "is-urgent" : undefined} />
        </div>
      )}

      <p className="puzzle__eyebrow">
        <Puzzle aria-hidden="true" size={16} strokeWidth={1.75} />
        Prueba del día
      </p>

      {stage.s === "intro" && (
        <div className="puzzle__intro">
          <h2 id="puzzle-title">Tienes {formatDuration(timeLimitSec)} para completar el puzle</h2>
          <p className="puzzle__text">
            Antes de leer la carta, recompón una foto nuestra. Toca una pieza y luego otra para cambiarlas de sitio.
          </p>
          <p className="puzzle__text puzzle__text--muted">
            El tiempo empieza al pulsar «Empezar» y sigue corriendo aunque cierres la página.
            {attemptsLeft !== null && maxAttempts !== null && (
              <>
                {" "}
                {attemptsLeft === maxAttempts
                  ? `Tienes ${plural(maxAttempts, "un solo intento", `${maxAttempts} intentos`)}.`
                  : `Te ${plural(attemptsLeft, "queda 1 intento", `quedan ${attemptsLeft} intentos`)} de ${maxAttempts}.`}
              </>
            )}
          </p>
          {info?.lastFailed && <p className="puzzle__note">La última vez se acabó el tiempo. Esta vez sí.</p>}
          <button ref={primaryRef} type="button" className="btn puzzle__cta" onClick={start}>
            Empezar
          </button>
        </div>
      )}

      {stage.s === "starting" && (
        <p className="puzzle__text" role="status">
          Barajando las piezas…
        </p>
      )}

      {stage.s === "error" && (
        <div className="puzzle__intro">
          <h2 id="puzzle-title">No se pudo empezar</h2>
          <p className="puzzle__text">Revisa la conexión y vuelve a intentarlo. No has gastado ningún intento.</p>
          <button ref={primaryRef} type="button" className="btn puzzle__cta" onClick={start}>
            Intentarlo otra vez
          </button>
        </div>
      )}

      {showBoard && play && (
        <>
          {(stage.s === "playing" || stage.s === "checking") && (
            <div className="puzzle__playhead">
              <h2 id="puzzle-title" className="puzzle__h">Recompón la foto</h2>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="puzzle__ref" src={play.mediaUrl} alt="" aria-hidden="true" />
            </div>
          )}

          <motion.div
            ref={boardRef}
            className={`puzzle__board${stage.s === "won" ? " is-solved" : ""}${stage.s === "lost" ? " is-lost" : ""}`}
            style={{ "--n": n } as React.CSSProperties}
            role="group"
            aria-label={`Puzle de ${n} por ${n} piezas`}
            animate={
              reduce
                ? {}
                : stage.s === "won"
                  ? { scale: [1, 1.035, 1] }
                  : stage.s === "lost"
                    ? { x: [0, -10, 10, -6, 6, -2, 0] }
                    : { scale: 1, x: 0 }
            }
            transition={{ duration: stage.s === "lost" ? 0.5 : 0.7, ease: EASE, delay: stage.s === "won" ? 0.25 : 0 }}
          >
            {tiles.map(({ piece, pos }) => (
              <motion.button
                key={piece}
                layout={!reduce}
                transition={{ type: "spring", stiffness: 520, damping: 38 }}
                type="button"
                className={`puzzle__tile${selected === pos ? " is-selected" : ""}`}
                onClick={() => tap(pos)}
                disabled={stage.s !== "playing"}
                aria-pressed={selected === pos}
                aria-label={`Pieza ${piece + 1} de ${n * n}, en ${rowCol(pos, n)}`}
              >
                <span
                  className="puzzle__art"
                  aria-hidden="true"
                  style={{
                    backgroundImage: `url(${play.mediaUrl})`,
                    left: `${-(piece % n) * 100}%`,
                    top: `${-Math.floor(piece / n) * 100}%`,
                  }}
                />
              </motion.button>
            ))}
          </motion.div>
        </>
      )}

      {stage.s === "checking" && (
        <p className="puzzle__text" role="status">
          {stage.failedRequest ? "No se pudo comprobar. " : "Comprobando…"}
          {stage.failedRequest && (
            <button type="button" className="btn btn--quiet" onClick={() => submit(arr)}>
              Comprobar otra vez
            </button>
          )}
        </p>
      )}

      {stage.s === "won" && (
        <motion.div
          className="puzzle__result"
          initial={reduce ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: EASE, delay: reduce ? 0 : 0.6 }}
        >
          <h2 id="puzzle-title">¡Has completado el puzle!</h2>
          <p className="puzzle__text">Te has ganado la carta de hoy.</p>
          <button ref={primaryRef} type="button" className="btn puzzle__cta" onClick={() => onContinue(stage.day)}>
            Siguiente
          </button>
        </motion.div>
      )}

      {stage.s === "lost" && (
        <motion.div
          className="puzzle__result"
          initial={reduce ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: EASE, delay: reduce || !play ? 0 : 0.5 }}
        >
          <h2 id="puzzle-title">{play ? "Se acabó el tiempo" : "Se acabaron los intentos"}</h2>
          {stage.attemptsLeft === null || stage.attemptsLeft > 0 ? (
            <>
              <p className="puzzle__text">
                {stage.attemptsLeft === null
                  ? "Vista previa: puedes repetirla las veces que quieras."
                  : `Casi. Te ${plural(stage.attemptsLeft, "queda 1 intento", `quedan ${stage.attemptsLeft} intentos`)}.`}
              </p>
              <button ref={primaryRef} type="button" className="btn puzzle__cta" onClick={start}>
                <RotateCcw aria-hidden="true" size={18} strokeWidth={1.75} />
                Intentarlo otra vez
              </button>
            </>
          ) : (
            <>
              <p className="puzzle__text">No quedan intentos, así que el regalo de hoy se queda guardado en su sobre.</p>
              <button ref={primaryRef} type="button" className="btn btn--quiet puzzle__cta" onClick={onClose}>
                Volver al calendario
              </button>
            </>
          )}
        </motion.div>
      )}

      <p className="visually-hidden" role="status" aria-live="polite">
        {announce}
      </p>
    </motion.section>
  );
}
