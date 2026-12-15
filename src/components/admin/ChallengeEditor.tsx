"use client";

import { useEffect, useRef, useState } from "react";
import type { ChallengeAttemptAdmin, ChallengeConfig, MediaRef } from "@/lib/types";
import {
  ATTEMPTS_MAX,
  ATTEMPTS_MIN,
  DEFAULT_ATTEMPTS,
  DEFAULT_TIME_SEC,
  GRID_MAX,
  GRID_MIN,
  TIME_MAX,
  TIME_MIN,
  formatDuration,
} from "@/lib/puzzle";
import { Uploader } from "./Uploader";

type Data = { challenge: ChallengeConfig | null; attempts: ChallengeAttemptAdmin[] };
type Save = "idle" | "saving" | "saved" | "error";

const STATUS: Record<ChallengeAttemptAdmin["status"], string> = {
  in_progress: "En curso",
  passed: "Superada",
  failed: "Se acabó el tiempo",
};

async function call(url: string, method: string, body?: unknown): Promise<Data> {
  const r = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Algo falló");
  return j as Data;
}

/** Apartado "Prueba" del editor de un día: el puzle que ella resuelve antes de ver la carta. */
export function ChallengeEditor({
  date,
  initial,
  dayPhotos,
  timeZone,
}: {
  date: string;
  initial: Data;
  dayPhotos: MediaRef[];
  timeZone: string;
}) {
  const base = `/api/admin/days/${date}/challenge`;
  const [data, setData] = useState<Data>(initial);
  const [save, setSave] = useState<Save>("idle");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<"off" | "reset" | null>(null);
  const ch = data.challenge;

  // Segundos e intentos: se guardan solos al dejar de escribir.
  const [time, setTime] = useState(String(ch?.timeLimitSec ?? DEFAULT_TIME_SEC));
  const [attempts, setAttempts] = useState(String(ch?.maxAttempts ?? DEFAULT_ATTEMPTS));
  const saved = useRef(`${time}|${attempts}`);

  async function run(p: Promise<Data>) {
    setSave("saving");
    setError("");
    try {
      const d = await p;
      setData(d);
      if (d.challenge) {
        setTime(String(d.challenge.timeLimitSec));
        setAttempts(String(d.challenge.maxAttempts));
        saved.current = `${d.challenge.timeLimitSec}|${d.challenge.maxAttempts}`;
      }
      setSave("saved");
    } catch (e) {
      setError((e as Error).message);
      setSave("error");
    }
  }
  const put = (body: Record<string, unknown>) => run(call(base, "PUT", body));

  useEffect(() => {
    if (!ch) return;
    const snap = `${time}|${attempts}`;
    if (snap === saved.current) return;
    const t = Number(time);
    const a = Number(attempts);
    if (!Number.isInteger(t) || t < TIME_MIN || t > TIME_MAX || !Number.isInteger(a) || a < ATTEMPTS_MIN || a > ATTEMPTS_MAX) return;
    const id = window.setTimeout(() => put({ timeLimitSec: t, maxAttempts: a }), 700);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [time, attempts]);

  const fmt = (iso: string | null) =>
    iso ? new Intl.DateTimeFormat("es-ES", { timeZone, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(iso)) : "—";
  const took = (a: ChallengeAttemptAdmin) =>
    a.finishedAt ? formatDuration(Math.max(0, Math.round((Date.parse(a.finishedAt) - Date.parse(a.startedAt)) / 1000))) : "—";

  const used = data.attempts.length;
  const passed = data.attempts.some((a) => a.status === "passed");
  const tNum = Number(time);
  const aNum = Number(attempts);

  return (
    <>
      <h2 className="adm-h2">Prueba</h2>
      <div className="adm-panel adm-challenge">
        <div className="adm-check">
          <input
            id="ch-on"
            type="checkbox"
            checked={!!ch}
            onChange={(e) => (e.target.checked ? put({}) : setConfirm("off"))}
          />
          <label htmlFor="ch-on">Pedir un puzle antes de abrir la carta</label>
        </div>
        <p className="adm-help">
          Al romper el sello, en lugar de la carta verá una foto desordenada que tiene que recomponer en un tiempo límite. El
          servidor cuenta el tiempo y comprueba la solución.
        </p>

        {confirm === "off" && (
          <div className="adm-confirm" role="alert">
            <p>Quitar la prueba borra también sus intentos. La carta se abrirá directamente.</p>
            <div className="adm-actions">
              <button type="button" className="adm-btn adm-btn--danger" onClick={() => { setConfirm(null); run(call(base, "DELETE")); }}>
                Quitar la prueba
              </button>
              <button type="button" className="adm-btn adm-btn--quiet" onClick={() => setConfirm(null)}>
                Cancelar
              </button>
            </div>
          </div>
        )}

        {ch && (
          <>
            {!ch.media && (
              <p className="adm-notice adm-notice--inline" role="status">
                Falta la foto. Hasta que elijas una, la prueba no se aplica y la carta se abre directamente.
              </p>
            )}

            <div className="adm-field">
              <span>Foto del puzle</span>
              <Uploader
                kind="image"
                media={ch.media}
                label="Subir foto"
                onUploaded={(m) => put({ mediaId: m.id })}
                onRemove={() => put({ mediaId: null })}
              />
              {dayPhotos.filter((p) => p.id !== ch.media?.id).length > 0 && (
                <div className="adm-challenge__pick">
                  <span className="adm-help">O usa una foto que ya está en esta carta:</span>
                  <div className="adm-challenge__thumbs">
                    {dayPhotos
                      .filter((p) => p.id !== ch.media?.id)
                      .map((p) => (
                        <button key={p.id} type="button" className="adm-challenge__thumb" onClick={() => put({ mediaId: p.id })} aria-label="Usar esta foto para el puzle">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={p.url} alt="" />
                        </button>
                      ))}
                  </div>
                </div>
              )}
              <p className="adm-help">Se recorta en cuadrado desde el centro. Mejor una foto con detalles en toda la imagen.</p>
            </div>

            <div className="adm-challenge__grid">
              <div className="adm-field">
                <label htmlFor="ch-grid">Cuadrícula</label>
                <select id="ch-grid" value={ch.gridSize} onChange={(e) => put({ gridSize: Number(e.target.value) })}>
                  {Array.from({ length: GRID_MAX - GRID_MIN + 1 }, (_, i) => GRID_MIN + i).map((n) => (
                    <option key={n} value={n}>
                      {n} × {n} ({n * n} piezas)
                    </option>
                  ))}
                </select>
              </div>
              <div className="adm-field">
                <label htmlFor="ch-time">Tiempo (segundos)</label>
                <input id="ch-time" type="number" inputMode="numeric" min={TIME_MIN} max={TIME_MAX} step={5} value={time} onChange={(e) => setTime(e.target.value)} />
                <p className={`adm-help${Number.isInteger(tNum) && tNum >= TIME_MIN && tNum <= TIME_MAX ? "" : " adm-help--error"}`}>
                  {Number.isInteger(tNum) && tNum >= TIME_MIN && tNum <= TIME_MAX ? formatDuration(tNum) : `Entre ${TIME_MIN} y ${TIME_MAX}`}
                </p>
              </div>
              <div className="adm-field">
                <label htmlFor="ch-attempts">Intentos</label>
                <input id="ch-attempts" type="number" inputMode="numeric" min={ATTEMPTS_MIN} max={ATTEMPTS_MAX} value={attempts} onChange={(e) => setAttempts(e.target.value)} />
                <p className={`adm-help${Number.isInteger(aNum) && aNum >= ATTEMPTS_MIN && aNum <= ATTEMPTS_MAX ? "" : " adm-help--error"}`}>
                  {aNum === 1 ? "Si se acaba el tiempo, la carta queda bloqueada" : Number.isInteger(aNum) && aNum >= ATTEMPTS_MIN && aNum <= ATTEMPTS_MAX ? `Hasta ${aNum} oportunidades` : `Entre ${ATTEMPTS_MIN} y ${ATTEMPTS_MAX}`}
                </p>
              </div>
            </div>

            <div className="adm-challenge__attempts">
              <div className="adm-actions adm-challenge__attempts-head">
                <h3 className="adm-h3">
                  Intentos de ella: {used} de {ch.maxAttempts}
                  {passed && <span className="adm-state adm-state--open"> · superada</span>}
                  {!passed && used >= ch.maxAttempts && <span className="adm-state adm-state--locked"> · carta bloqueada</span>}
                </h3>
                <button type="button" className="adm-btn adm-btn--quiet" onClick={() => run(call(base, "GET"))}>
                  Actualizar
                </button>
              </div>
              {data.attempts.length === 0 ? (
                <p className="adm-help">Todavía no lo ha intentado.</p>
              ) : (
                <table className="adm-table adm-table--compact">
                  <thead>
                    <tr>
                      <th scope="col">#</th>
                      <th scope="col">Empezó</th>
                      <th scope="col">Estado</th>
                      <th scope="col">Tardó</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.attempts.map((a, i) => (
                      <tr key={a.id}>
                        <td>{i + 1}</td>
                        <td>{fmt(a.startedAt)}</td>
                        <td>
                          <span className={`adm-state${a.status === "passed" ? " adm-state--open" : ""}`}>{STATUS[a.status]}</span>
                        </td>
                        <td>{took(a)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {used > 0 &&
                (confirm === "reset" ? (
                  <div className="adm-actions">
                    <button type="button" className="adm-btn adm-btn--danger" onClick={() => { setConfirm(null); run(call(`${base}/reset`, "POST")); }}>
                      Sí, reiniciar
                    </button>
                    <button type="button" className="adm-btn adm-btn--quiet" onClick={() => setConfirm(null)}>
                      Cancelar
                    </button>
                    <span className="adm-help">Borra sus intentos: volverá a tener {ch.maxAttempts} y a ver la prueba.</span>
                  </div>
                ) : (
                  <div className="adm-actions">
                    <button type="button" className="adm-btn" onClick={() => setConfirm("reset")}>
                      Reiniciar intentos
                    </button>
                  </div>
                ))}
            </div>
          </>
        )}

        <div className="adm-actions">
          <span className={`adm-save adm-save--${save}`} role="status">
            {{ idle: "", saving: "Guardando…", saved: "Guardado", error: "" }[save]}
          </span>
          <p className="adm-help adm-help--error" role="alert">
            {error}
          </p>
        </div>
      </div>
    </>
  );
}

