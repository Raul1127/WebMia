"use client";

import { useEffect, useRef, useState } from "react";
import type { CollagePhoto, CollageSlot } from "@/lib/types";
import { COLLAGE_SLOTS } from "@/lib/types";
import { CALENDAR_DATES } from "@/lib/time";
import { dateParts } from "@/lib/client";
import { Board } from "@/components/public/Collage";
import { Uploader } from "./Uploader";

const SLOT_LABEL: Record<CollageSlot, string> = {
  "top-left": "Arriba a la izquierda",
  left: "Centro a la izquierda",
  "bottom-left": "Abajo a la izquierda",
  "top-right": "Arriba a la derecha",
  right: "Centro a la derecha",
  "bottom-right": "Abajo a la derecha",
};

const SIZES = { desktop: { w: 1440, h: 900, label: "Ordenador" }, mobile: { w: 390, h: 0, label: "Móvil" } } as const;

/** La página pública en miniatura, con las fotos tal como las tienes ahora. */
function LivePreview({ photos, selected }: { photos: CollagePhoto[]; selected: string | null }) {
  const [mode, setMode] = useState<keyof typeof SIZES>("desktop");
  const pane = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  const [height, setHeight] = useState(450);
  const size = SIZES[mode];

  useEffect(() => {
    const measure = () => {
      if (!pane.current || !stage.current) return;
      const k = Math.min(1, pane.current.clientWidth / size.w);
      setScale(k);
      setHeight(stage.current.offsetHeight * k);
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (pane.current) ro.observe(pane.current);
    if (stage.current) ro.observe(stage.current);
    return () => ro.disconnect();
  }, [size.w]);

  return (
    <section className="adm-preview" aria-label="Vista previa en vivo">
      <div className="adm-seg" role="group" aria-label="Tamaño de la vista previa">
        {(Object.keys(SIZES) as (keyof typeof SIZES)[]).map((k) => (
          <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)}>
            {SIZES[k].label}
          </button>
        ))}
      </div>
      <div ref={pane} className={`adm-preview__pane adm-preview__pane--${mode}`} style={{ height }}>
        <div
          ref={stage}
          className="stage theme-night adm-preview__stage"
          data-selected={selected ?? undefined}
          style={{ width: size.w, minHeight: size.h || undefined, transform: `scale(${scale})` }}
          aria-hidden="true"
          inert
        >
          <Board photos={photos}>
            <header className="intro">
              <h1>Dos años a tu lado</h1>
              <p className="lead">Cada medianoche abre una parte de mí que te he hecho con todo mi amor.</p>
            </header>
            <ol className="calendar">
              {CALENDAR_DATES.map((d, i) => (
                <li key={d} className={`day ${i === 0 ? "day--open" : "day--locked"}${i === CALENDAR_DATES.length - 1 ? " day--special" : ""}`}>
                  <div className="day__face">
                    <span className="day__top">
                      <span className="day__wd">{dateParts(d).weekday}</span>
                    </span>
                    <span className="day__num">{dateParts(d).day}</span>
                  </div>
                </li>
              ))}
            </ol>
          </Board>
        </div>
      </div>
      {selected && (
        <style>{`.adm-preview__stage [data-slot="collage-${selected}"] { outline: 3px solid var(--color-accent); outline-offset: 2px; }`}</style>
      )}
    </section>
  );
}

/* ---------- Controles de una foto ---------- */

function PhotoControls({
  photo,
  onLocal,
  onDelete,
  onFocus,
}: {
  photo: CollagePhoto;
  onLocal: (p: CollagePhoto) => void;
  onDelete: () => void;
  onFocus: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const timer = useRef<number | undefined>(undefined);

  function update(patch: Partial<CollagePhoto>) {
    const next = { ...photo, ...patch };
    onLocal(next);
    setState("saving");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => {
      try {
        const r = await fetch(`/api/admin/collage/${photo.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(next),
        });
        setState(r.ok ? "saved" : "error");
      } catch {
        setState("error");
      }
    }, 500);
  }

  const id = (k: string) => `${photo.id}-${k}`;
  const range = (k: "rotation" | "scale" | "offsetX" | "offsetY", label: string, min: number, max: number, step: number, unit: string) => (
    <div className="adm-field adm-range">
      <label htmlFor={id(k)}>
        {label} <output htmlFor={id(k)} className="num">{photo[k]}{unit}</output>
      </label>
      <input id={id(k)} type="range" min={min} max={max} step={step} value={photo[k]} onChange={(e) => update({ [k]: Number(e.target.value) })} />
    </div>
  );

  return (
    <li className="adm-photo" onFocusCapture={onFocus} onPointerEnter={onFocus}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="adm-photo__thumb" src={photo.url} alt="" />
      <div className="adm-photo__fields">
        <div className="adm-field">
          <label htmlFor={id("caption")}>Pie de foto</label>
          <input id={id("caption")} value={photo.caption ?? ""} maxLength={80} onChange={(e) => update({ caption: e.target.value })} />
        </div>
        <div className="adm-field">
          <label htmlFor={id("slot")}>Posición</label>
          <select id={id("slot")} value={photo.slot} onChange={(e) => update({ slot: e.target.value as CollageSlot })}>
            {COLLAGE_SLOTS.map((s) => (
              <option key={s} value={s}>
                {SLOT_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
        {range("rotation", "Giro", -15, 15, 0.5, "°")}
        {range("scale", "Tamaño", 0.5, 1.6, 0.05, "×")}
        {range("offsetX", "Desplazar en horizontal", -40, 40, 1, "%")}
        {range("offsetY", "Desplazar en vertical", -40, 40, 1, "%")}
        <div className="adm-field adm-field--narrow">
          <label htmlFor={id("z")}>Capa (más alto, encima)</label>
          <input id={id("z")} type="number" min={1} max={50} value={photo.zIndex} onChange={(e) => update({ zIndex: Number(e.target.value) || 1 })} />
        </div>
        {photo.credit && <p className="adm-help">Foto de ejemplo de {photo.credit}. Sustitúyela por una vuestra.</p>}
        <div className="adm-actions">
          <span className={`adm-save adm-save--${state}`} role="status">
            {{ idle: "", saving: "Guardando…", saved: "Guardado", error: "No se guardó" }[state]}
          </span>
          {confirm ? (
            <>
              <button type="button" className="adm-btn adm-btn--danger" onClick={onDelete}>
                Eliminar foto
              </button>
              <button type="button" className="adm-btn adm-btn--quiet" onClick={() => setConfirm(false)}>
                Cancelar
              </button>
            </>
          ) : (
            <button type="button" className="adm-btn adm-btn--quiet" onClick={() => setConfirm(true)}>
              Eliminar
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

export function CollageEditor({ initial }: { initial: CollagePhoto[] }) {
  const [photos, setPhotos] = useState(initial);
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function addMedia(mediaId: string) {
    const r = await fetch("/api/admin/collage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mediaId }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "No se pudo añadir la foto.");
    setPhotos((p) => [...p, j.photo]);
  }

  async function remove(id: string) {
    const r = await fetch(`/api/admin/collage/${id}`, { method: "DELETE" });
    if (r.ok) setPhotos((p) => p.filter((x) => x.id !== id));
    else setError("No se pudo eliminar la foto.");
  }

  const sorted = [...photos].sort((a, b) => a.zIndex - b.zIndex);

  return (
    <div className="adm-collage">
      <LivePreview photos={sorted} selected={selected} />
      <section className="adm-collage__list" aria-label="Fotos del collage">
        <div className="adm-panel">
          <Uploader kind="image" multiple label="Subir fotos" onUploaded={(m) => addMedia(m.id)} />
          <p className="adm-help">Puedes elegir varias a la vez. Mejor en vertical; se recortan a 4:5.</p>
          <p className="adm-help adm-help--error" role="alert">
            {error}
          </p>
        </div>
        {photos.length === 0 && <p className="adm-empty">No hay fotos en el collage. Sube unas cuantas vuestras.</p>}
        <ol className="adm-photos">
          {photos.map((p) => (
            <PhotoControls
              key={p.id}
              photo={p}
              onFocus={() => setSelected(p.id)}
              onLocal={(np) => setPhotos((all) => all.map((x) => (x.id === np.id ? np : x)))}
              onDelete={() => remove(p.id)}
            />
          ))}
        </ol>
      </section>
    </div>
  );
}
