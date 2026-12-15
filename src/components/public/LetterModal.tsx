"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowLeft } from "lucide-react";
import type { ChallengeInfo, DayContent } from "@/lib/types";
import { longDate } from "@/lib/client";
import { BlockView } from "@/components/blocks/BlockView";
import { PuzzleChallenge } from "./PuzzleChallenge";

export type LetterState =
  | { status: "loading" }
  | { status: "ready"; day: DayContent }
  | { status: "locked" }
  | { status: "challenge"; challenge: ChallengeInfo }
  | { status: "error" };

/** Prueba para la vista previa del panel: se juega en local y no registra intentos. */
export interface PreviewChallenge {
  gridSize: number;
  timeLimitSec: number;
  mediaUrl: string;
}

type Phase = "sealed" | "breaking" | "open";

const EASE = [0.16, 1, 0.3, 1] as const;

/** Pétalos de papel que caen una sola vez al abrir la carta. */
function Petals() {
  const petals = useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => ({
        id: i,
        x: Math.random() * 100,
        drift: (Math.random() - 0.5) * 120,
        rot: (Math.random() - 0.5) * 540,
        delay: Math.random() * 0.5,
        dur: 2.4 + Math.random() * 1.4,
        tone: i % 3,
        size: 6 + Math.round(Math.random() * 6),
      })),
    [],
  );
  return (
    <div className="petals" aria-hidden="true">
      {petals.map((p) => (
        <motion.span
          key={p.id}
          className={`petal petal--${p.tone}`}
          style={{ left: `${p.x}%`, width: p.size, height: p.size * 1.4 }}
          initial={{ y: "-10vh", x: 0, rotate: 0, opacity: 0 }}
          animate={{ y: "110vh", x: p.drift, rotate: p.rot, opacity: [0, 1, 1, 0] }}
          transition={{ duration: p.dur, delay: p.delay, ease: "linear", opacity: { times: [0, 0.1, 0.8, 1], duration: p.dur, delay: p.delay } }}
        />
      ))}
    </div>
  );
}

export function LetterModal({
  date,
  isSpecial,
  state,
  onClose,
  note,
  previewChallenge,
  onUnlocked,
}: {
  date: string;
  isSpecial: boolean;
  state: LetterState;
  onClose: () => void;
  note?: React.ReactNode;
  previewChallenge?: PreviewChallenge | null;
  /** Se llama cuando la prueba del día se supera y el servidor entrega la carta. */
  onUnlocked?: (day: DayContent) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const sealRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState<Phase>("sealed");
  const [leaving, setLeaving] = useState(false);
  // Entre el sello y la carta puede haber una prueba. Al superarla, el servidor entrega el día.
  const [passedDay, setPassedDay] = useState<DayContent | null>(null);
  const [previewPassed, setPreviewPassed] = useState(false);
  const shown: LetterState = passedDay ? { status: "ready", day: passedDay } : state;
  const inChallenge = (shown.status === "challenge") || (!!previewChallenge && !previewPassed);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    sealRef.current?.focus();
  }, []);

  useEffect(() => {
    if (phase === "open" && !inChallenge) closeRef.current?.focus();
  }, [phase, inChallenge]);

  const requestClose = useCallback(() => {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(() => {
      ref.current?.close();
      onClose();
    }, reduce ? 0 : 200);
  }, [leaving, onClose, reduce]);

  const breakSeal = () => {
    if (phase !== "sealed") return;
    if (reduce) {
      setPhase("open");
      return;
    }
    setPhase("breaking");
    window.setTimeout(() => setPhase("open"), 900);
  };

  const heading = shown.status === "ready" && shown.day.title ? shown.day.title : isSpecial ? "Nuestro segundo año" : "Para ti";

  return (
    <dialog
      ref={ref}
      className={`letter-dialog${isSpecial ? " is-special" : ""}`}
      aria-label={`Carta del ${longDate(date)}`}
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
    >
      <motion.div
        className="letter-stage"
        initial={{ opacity: 0 }}
        animate={{ opacity: leaving ? 0 : 1 }}
        transition={{ duration: reduce ? 0 : leaving ? 0.18 : 0.3 }}
      >
        {phase !== "open" && (
          <div className="envelope-wrap">
            <motion.div
              className="envelope"
              initial={reduce ? false : { opacity: 0, y: 32, scale: 0.94 }}
              animate={
                phase === "breaking"
                  ? { opacity: [1, 1, 0], y: [0, 0, 60], scale: [1, 1, 0.96] }
                  : { opacity: 1, y: 0, scale: 1 }
              }
              transition={phase === "breaking" ? { duration: 0.9, times: [0, 0.55, 1], ease: EASE } : { duration: 0.55, ease: EASE }}
            >
              <motion.div
                className="envelope__flap"
                aria-hidden="true"
                animate={phase === "breaking" ? { rotateX: 180 } : { rotateX: 0 }}
                transition={{ duration: 0.5, delay: 0.18, ease: EASE }}
              />
              <p className="envelope__date">
                <time dateTime={date}>{longDate(date)}</time>
              </p>
              <motion.button
                ref={sealRef}
                type="button"
                className="seal"
                onClick={breakSeal}
                aria-label="Romper el sello y abrir la carta"
                animate={phase === "breaking" ? { scale: [1, 1.12, 0.3], rotate: [0, -6, 28], opacity: [1, 1, 0] } : {}}
                transition={{ duration: 0.45, ease: EASE }}
              >
                <span className="seal__mark">C+R</span>
              </motion.button>
              <p className="envelope__hint">Toca el sello para abrirla</p>
            </motion.div>
            <button type="button" className="btn btn--ghost envelope__back" onClick={requestClose}>
              <ArrowLeft aria-hidden="true" size={18} strokeWidth={1.75} />
              Volver
            </button>
          </div>
        )}

        {phase === "open" && inChallenge && (
          <PuzzleChallenge
            source={
              shown.status === "challenge"
                ? { kind: "live", date, info: shown.challenge }
                : { kind: "preview", ...previewChallenge! }
            }
            onClose={requestClose}
            onContinue={(day) => {
              if (day) {
                setPassedDay(day);
                onUnlocked?.(day);
              }
              setPreviewPassed(true);
            }}
          />
        )}

        {phase === "open" && !inChallenge && (
          <>
            {!reduce && <Petals />}
            <motion.article
              className="letter"
              initial={reduce ? false : { opacity: 0, y: 48, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.7, ease: EASE }}
            >
              <div className="letter__bar">
                <button ref={closeRef} type="button" className="btn btn--quiet" onClick={requestClose}>
                  <ArrowLeft aria-hidden="true" size={18} strokeWidth={1.75} />
                  Volver
                </button>
              </div>
              {note}
              <header className="letter__head">
                <time dateTime={date} className="letter__date">
                  {longDate(date)}
                </time>
                <h2>{heading}</h2>
              </header>

              {shown.status === "loading" && <p className="letter__status" role="status">Abriendo la carta…</p>}
              {shown.status === "locked" && (
                <p className="letter__status" role="status">Todavía no es la hora. Esta carta se abre a medianoche.</p>
              )}
              {shown.status === "error" && (
                <p className="letter__status" role="status">No se pudo abrir ahora mismo. Cierra y vuelve a intentarlo en un momento.</p>
              )}
              {shown.status === "ready" && shown.day.blocks.length === 0 && (
                <p className="letter__status">Esta carta todavía está en blanco. Vuelve un poco más tarde.</p>
              )}
              {shown.status === "ready" && (
                <div className="letter__body">
                  {shown.day.blocks.map((b) => (
                    <BlockView key={b.id} block={b} />
                  ))}
                </div>
              )}

              <footer className="letter__sign">
                <span className="letter__mono">Raul</span>
              </footer>
            </motion.article>
          </>
        )}
      </motion.div>
    </dialog>
  );
}
