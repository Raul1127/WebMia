"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Lock, Mail, MailOpen } from "lucide-react";
import type { ChallengeInfo, DayContent, DayStatus } from "@/lib/types";
import { dateParts, longDate, pad2, splitMs } from "@/lib/client";
import { LetterModal, type LetterState } from "./LetterModal";

const SEEN_KEY = "cr-leidas";

function Countdown({ ms, long }: { ms: number; long?: boolean }) {
  const { d, h, m, s } = splitMs(ms);
  if (long) {
    return (
      <span className="day__count num" aria-hidden="true">
        {d}d {pad2(h)}h {pad2(m)}m {pad2(s)}s
      </span>
    );
  }
  return (
    <span className="day__count num" aria-hidden="true">
      <span>{d > 0 ? `${d}d ${pad2(h)}h` : `${pad2(h)}h`}</span>
      <span>
        {pad2(m)}m {pad2(s)}s
      </span>
    </span>
  );
}

export function Calendar({ initialDays, serverNow }: { initialDays: DayStatus[]; serverNow: string }) {
  const [days, setDays] = useState(initialDays);
  const [now, setNow] = useState(() => Date.parse(serverNow));
  const [seen, setSeen] = useState<string[]>([]);
  const [active, setActive] = useState<{ date: string; isSpecial: boolean; state: LetterState } | null>(null);
  // Diferencia entre el reloj del servidor y el del dispositivo: el móvil no decide nada.
  const offset = useRef(Date.parse(serverNow) - Date.now());

  const refresh = useCallback(async () => {
    try {
      const t0 = Date.now();
      const r = await fetch("/api/days", { cache: "no-store" });
      if (!r.ok) return;
      const j = (await r.json()) as { serverNow: string; days: DayStatus[] };
      const rtt = Date.now() - t0;
      offset.current = Date.parse(j.serverNow) + rtt / 2 - Date.now();
      setDays(j.days);
    } catch {
      /* sin conexión: seguimos con lo que hay */
    }
  }, []);

  useEffect(() => {
    try {
      setSeen(JSON.parse(localStorage.getItem(SEEN_KEY) || "[]"));
    } catch {}
    refresh();
    const tick = window.setInterval(() => setNow(Date.now() + offset.current), 1000);
    const resync = window.setInterval(refresh, 5 * 60 * 1000);
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    // Si llegan con ?dia= en la URL (al recargar), la dejamos limpia.
    if (new URLSearchParams(location.search).has("dia")) history.replaceState(null, "", location.pathname);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(resync);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  // Cuando una cuenta atrás llega a cero, el servidor confirma la apertura.
  const due = days.some((d) => !d.unlocked && Date.parse(d.unlockAt) <= now);
  useEffect(() => {
    if (!due) return;
    refresh();
    const t = window.setInterval(refresh, 2000);
    return () => window.clearInterval(t);
  }, [due, refresh]);

  // El botón «atrás» del móvil cierra la carta.
  useEffect(() => {
    const onPop = () => setActive(null);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const markSeen = (date: string) =>
    setSeen((prev) => {
      if (prev.includes(date)) return prev;
      const next = [...prev, date];
      try {
        localStorage.setItem(SEEN_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });

  const open = async (day: DayStatus) => {
    setActive({ date: day.date, isSpecial: day.isSpecial, state: { status: "loading" } });
    history.pushState({ crDay: day.date }, "", `?dia=${day.date}`);
    try {
      const r = await fetch(`/api/days/${day.date}`, { cache: "no-store" });
      if (r.status === 403) {
        const j = (await r.json().catch(() => ({}))) as { challenge?: ChallengeInfo };
        // Abierta por hora, pero con una prueba que superar antes de ver la carta.
        if (j.challenge) {
          const challenge = j.challenge;
          setActive((a) => (a && a.date === day.date ? { ...a, state: { status: "challenge", challenge } } : a));
          return;
        }
        setActive((a) => a && { ...a, state: { status: "locked" } });
        refresh();
        return;
      }
      if (!r.ok) throw new Error();
      const j = (await r.json()) as { day: DayContent };
      setActive((a) => a && a.date === day.date ? { ...a, state: { status: "ready", day: j.day } } : a);
      markSeen(day.date);
    } catch {
      setActive((a) => a && { ...a, state: { status: "error" } });
    }
  };

  const close = () => {
    setActive(null);
    if (history.state?.crDay) history.back();
  };

  return (
    <>
      <ol className="calendar" aria-label="Las cartas, del 14 de diciembre al 1 de enero">
        {days.map((day) => {
          const p = dateParts(day.date);
          const remaining = Date.parse(day.unlockAt) - now;
          const unlocked = day.unlocked;
          const wasSeen = seen.includes(day.date);
          const state = unlocked ? (wasSeen ? "seen" : "open") : remaining <= 0 ? "due" : "locked";
          const cls = `day day--${state}${day.isSpecial ? " day--special" : ""}`;

          const face = (
            <>
              <span className="day__top">
                <span className="day__wd">{p.weekday}</span>
                {state === "locked" && <Lock className="day__icon" aria-hidden="true" size={16} strokeWidth={1.75} />}
                {state === "open" && <Mail className="day__icon" aria-hidden="true" size={18} strokeWidth={1.75} />}
                {state === "seen" && <MailOpen className="day__icon" aria-hidden="true" size={18} strokeWidth={1.75} />}
              </span>
              <span className="day__num">{p.day}</span>
              {state === "locked" && <Countdown ms={remaining} long={day.isSpecial} />}
              {state === "due" && <span className="day__state">Abriéndose…</span>}
              {state === "open" && <span className="day__state">Ábrela</span>}
              {state === "seen" && <span className="day__state">Leída</span>}
            </>
          );

          return (
            <li key={day.date} className={cls}>
              {unlocked ? (
                <button type="button" className="day__face" onClick={() => open(day)} aria-label={`Abrir la carta del ${longDate(day.date)}`}>
                  {face}
                </button>
              ) : (
                <div className="day__face">
                  {face}
                  <span className="visually-hidden">Se abre el {longDate(day.date)} a medianoche.</span>
                </div>
              )}
            </li>
          );
        })}
      </ol>

      {active && <LetterModal key={active.date} date={active.date} isSpecial={active.isSpecial} state={active.state} onClose={close} onUnlocked={(d) => markSeen(d.date)} />}
    </>
  );
}
