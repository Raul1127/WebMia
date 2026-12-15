"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, AudioLines, Film, Image as ImageIcon, Link2, Quote, Ticket, Type } from "lucide-react";
import type { Block, BlockType, ChallengeAttemptAdmin, ChallengeConfig, DayContent, MediaRef } from "@/lib/types";
import { Uploader } from "./Uploader";
import { ChallengeEditor } from "./ChallengeEditor";

const TYPES: { type: BlockType; label: string; Icon: typeof Type }[] = [
  { type: "text", label: "Texto o carta", Icon: Type },
  { type: "image", label: "Foto", Icon: ImageIcon },
  { type: "video", label: "Vídeo", Icon: Film },
  { type: "audio", label: "Audio o canción", Icon: AudioLines },
  { type: "link", label: "Enlace", Icon: Link2 },
  { type: "quote", label: "Cita", Icon: Quote },
  { type: "coupon", label: "Vale regalo", Icon: Ticket },
];
const typeLabel = (t: BlockType) => TYPES.find((x) => x.type === t)?.label ?? t;

type Save = "idle" | "saving" | "saved" | "error";

async function api<T>(url: string, method: string, body?: unknown): Promise<T> {
  const r = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Algo falló");
  return j as T;
}

function SaveState({ s }: { s: Save }) {
  const text = { idle: "", saving: "Guardando…", saved: "Guardado", error: "No se guardó. Revisa la conexión." }[s];
  return (
    <span className={`adm-save adm-save--${s}`} role="status">
      {text}
    </span>
  );
}

/* ---------- Un bloque ---------- */

function BlockCard({
  block,
  index,
  total,
  onChange,
  onMove,
  onDelete,
}: {
  block: Block;
  index: number;
  total: number;
  onChange: (b: Block) => void;
  onMove: (dir: -1 | 1) => void;
  onDelete: () => void;
}) {
  const [draft, setDraft] = useState({
    title: block.title ?? "",
    body: block.body ?? "",
    url: block.url ?? "",
    caption: block.caption ?? "",
  });
  const [save, setSave] = useState<Save>("idle");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const saved = useRef(JSON.stringify(draft));

  useEffect(() => {
    const snapshot = JSON.stringify(draft);
    if (snapshot === saved.current) return;
    setSave("saving");
    const t = window.setTimeout(async () => {
      try {
        const j = await api<{ block: Block }>(`/api/admin/blocks/${block.id}`, "PATCH", draft);
        saved.current = snapshot;
        onChange(j.block);
        setSave("saved");
      } catch {
        setSave("error");
      }
    }, 700);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  const set = (k: keyof typeof draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setDraft((d) => ({ ...d, [k]: e.target.value }));

  async function setMedia(mediaId: string | null) {
    setSave("saving");
    try {
      const j = await api<{ block: Block }>(`/api/admin/blocks/${block.id}`, "PATCH", { mediaId });
      onChange(j.block);
      setSave("saved");
    } catch {
      setSave("error");
    }
  }

  const id = (k: string) => `${block.id}-${k}`;
  const field = (k: keyof typeof draft, label: string, opts: { area?: boolean; rows?: number; help?: string; type?: string; placeholder?: string } = {}) => (
    <div className="adm-field">
      <label htmlFor={id(k)}>{label}</label>
      {opts.area ? (
        <textarea id={id(k)} rows={opts.rows ?? 4} value={draft[k]} onChange={set(k)} placeholder={opts.placeholder} />
      ) : (
        <input id={id(k)} type={opts.type ?? "text"} value={draft[k]} onChange={set(k)} placeholder={opts.placeholder} inputMode={opts.type === "url" ? "url" : undefined} />
      )}
      {opts.help && <p className="adm-help">{opts.help}</p>}
    </div>
  );

  const Icon = TYPES.find((x) => x.type === block.type)?.Icon ?? Type;

  return (
    <li className="adm-block">
      <div className="adm-block__head">
        <h3>
          <Icon aria-hidden="true" size={18} strokeWidth={1.75} />
          {typeLabel(block.type)}
        </h3>
        <SaveState s={save} />
        <div className="adm-block__tools">
          <button type="button" className="adm-icon-btn" onClick={() => onMove(-1)} disabled={index === 0} aria-label="Subir bloque">
            <ArrowUp aria-hidden="true" size={18} />
          </button>
          <button type="button" className="adm-icon-btn" onClick={() => onMove(1)} disabled={index === total - 1} aria-label="Bajar bloque">
            <ArrowDown aria-hidden="true" size={18} />
          </button>
          {confirmDelete ? (
            <>
              <button type="button" className="adm-btn adm-btn--danger" onClick={onDelete}>
                Eliminar
              </button>
              <button type="button" className="adm-btn adm-btn--quiet" onClick={() => setConfirmDelete(false)}>
                Cancelar
              </button>
            </>
          ) : (
            <button type="button" className="adm-btn adm-btn--quiet" onClick={() => setConfirmDelete(true)}>
              Eliminar
            </button>
          )}
        </div>
      </div>

      <div className="adm-block__body">
        {block.type === "text" && (
          <>
            {field("title", "Título (opcional)")}
            {field("body", "Texto", {
              area: true,
              rows: 12,
              help: "Admite Markdown: **negrita**, *cursiva*, [enlace](https://…), listas con guiones. Deja una línea en blanco entre párrafos.",
            })}
          </>
        )}

        {block.type === "image" && (
          <>
            <Uploader kind="image" media={block.media} onUploaded={(m) => setMedia(m.id)} onRemove={() => setMedia(null)} />
            {field("caption", "Pie de foto (opcional)")}
          </>
        )}

        {(block.type === "video" || block.type === "audio") && (
          <>
            {field("title", "Título (opcional)")}
            <Uploader kind={block.type} media={block.media} onUploaded={(m) => setMedia(m.id)} onRemove={() => setMedia(null)} />
            {!block.media &&
              field("url", block.type === "video" ? "O un enlace de YouTube o Vimeo" : "O un enlace de Spotify", {
                type: "url",
                placeholder: block.type === "video" ? "https://youtu.be/…" : "https://open.spotify.com/track/…",
                help: "Si subes un archivo, se usa el archivo y se ignora el enlace.",
              })}
            {field("caption", "Nota debajo (opcional)")}
          </>
        )}

        {block.type === "link" && (
          <>
            {field("url", "Enlace", { type: "url", placeholder: "https://…" })}
            {field("title", "Texto del enlace")}
            {field("body", "Descripción (opcional)", { area: true, rows: 2 })}
          </>
        )}

        {block.type === "quote" && (
          <>
            {field("body", "Cita", { area: true, rows: 3 })}
            {field("caption", "Quién lo dijo, o cuándo (opcional)")}
          </>
        )}

        {block.type === "coupon" && (
          <>
            {field("title", "Vale por…", { placeholder: "una cena en nuestro sitio" })}
            {field("body", "Condiciones o detalles (opcional)", { area: true, rows: 3 })}
            {field("caption", "Validez (opcional)", { placeholder: "Canjeable cuando quieras" })}
          </>
        )}
      </div>
    </li>
  );
}

/* ---------- El editor del día ---------- */

export function DayEditor({
  day,
  unlockLocal,
  defaultLocal,
  challenge,
  timeZone,
}: {
  day: DayContent;
  unlockLocal: string;
  defaultLocal: string;
  challenge: { challenge: ChallengeConfig | null; attempts: ChallengeAttemptAdmin[] };
  timeZone: string;
}) {
  const [blocks, setBlocks] = useState<Block[]>(day.blocks);
  const [unlock, setUnlock] = useState(unlockLocal);
  const [title, setTitle] = useState(day.title ?? "");
  const [daySave, setDaySave] = useState<Save>("idle");
  const [error, setError] = useState("");
  const base = `/api/admin/days/${day.date}`;

  async function saveDay(e: React.FormEvent) {
    e.preventDefault();
    setDaySave("saving");
    try {
      await api(base, "PATCH", { unlockLocal: unlock, title });
      setDaySave("saved");
    } catch {
      setDaySave("error");
    }
  }

  async function add(type: BlockType) {
    setError("");
    try {
      const j = await api<{ block: Block }>(`${base}/blocks`, "POST", { type });
      setBlocks((b) => [...b, j.block]);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function move(i: number, dir: -1 | 1) {
    const next = [...blocks];
    const j = i + dir;
    [next[i], next[j]] = [next[j], next[i]];
    setBlocks(next);
    try {
      await api(`${base}/reorder`, "POST", { ids: next.map((b) => b.id) });
    } catch {
      setError("No se pudo cambiar el orden. Recarga la página.");
    }
  }

  async function remove(id: string) {
    try {
      await api(`/api/admin/blocks/${id}`, "DELETE");
      setBlocks((b) => b.filter((x) => x.id !== id));
    } catch {
      setError("No se pudo eliminar el bloque.");
    }
  }

  return (
    <>
      <div className="adm-head adm-head--split">
        <h1>{day.isSpecial ? "1 de enero, el aniversario" : "Contenido del día"}</h1>
        <Link className="adm-btn adm-btn--primary" href={`/admin/days/${day.date}/preview`}>
          Vista previa
        </Link>
      </div>

      <form className="adm-panel adm-dayform" onSubmit={saveDay}>
        <div className="adm-field">
          <label htmlFor="unlock">Se abre (hora de España)</label>
          <input id="unlock" type="datetime-local" value={unlock} onChange={(e) => setUnlock(e.target.value)} required />
          {unlock !== defaultLocal && (
            <button type="button" className="adm-textbtn" onClick={() => setUnlock(defaultLocal)}>
              Volver a las 00:00 de su día
            </button>
          )}
        </div>
        <div className="adm-field">
          <label htmlFor="title">Título de la carta (opcional)</label>
          <input id="title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={day.isSpecial ? "Nuestro segundo año" : "Para ti"} />
        </div>
        <div className="adm-actions">
          <button type="submit" className="adm-btn" disabled={daySave === "saving"} aria-busy={daySave === "saving"}>
            Guardar fecha y título
          </button>
          <SaveState s={daySave} />
        </div>
      </form>

      <h2 className="adm-h2">Bloques</h2>
      {blocks.length === 0 && (
        <p className="adm-empty">Este día está vacío. Añade el primer bloque: una carta, una foto, una canción…</p>
      )}
      <ol className="adm-blocks">
        {blocks.map((b, i) => (
          <BlockCard
            key={b.id}
            block={b}
            index={i}
            total={blocks.length}
            onChange={(nb) => setBlocks((all) => all.map((x) => (x.id === nb.id ? nb : x)))}
            onMove={(dir) => move(i, dir)}
            onDelete={() => remove(b.id)}
          />
        ))}
      </ol>

      <div className="adm-panel adm-add">
        <h2 className="adm-h3">Añadir un bloque</h2>
        <div className="adm-add__grid">
          {TYPES.map(({ type, label, Icon }) => (
            <button key={type} type="button" className="adm-btn" onClick={() => add(type)}>
              <Icon aria-hidden="true" size={18} strokeWidth={1.75} />
              {label}
            </button>
          ))}
        </div>
        <p className="adm-help adm-help--error" role="alert">
          {error}
        </p>
      </div>

      <ChallengeEditor
        date={day.date}
        initial={challenge}
        timeZone={timeZone}
        dayPhotos={blocks.filter((b) => b.type === "image" && b.media).map((b) => b.media as MediaRef)}
      />
    </>
  );
}
