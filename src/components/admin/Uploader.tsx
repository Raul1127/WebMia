"use client";

import { useRef, useState } from "react";
import type { MediaKind, MediaRef } from "@/lib/types";

const ACCEPT: Record<MediaKind, string> = {
  image: ".jpg,.jpeg,.png,.webp,.gif,.avif",
  video: ".mp4,.m4v,.webm,.mov",
  audio: ".mp3,.m4a,.aac,.wav,.ogg",
};

const LABEL: Record<MediaKind, string> = {
  image: "Subir foto",
  video: "Subir vídeo",
  audio: "Subir audio",
};

/** Sube un archivo en streaming al servidor, con barra de progreso. */
export function uploadFile(file: File, onProgress?: (pct: number) => void): Promise<MediaRef> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/admin/upload");
    xhr.setRequestHeader("x-file-name", encodeURIComponent(file.name));
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      let j: { media?: MediaRef; error?: string } = {};
      try {
        j = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300 && j.media) resolve(j.media);
      else reject(new Error(j.error || "La subida falló."));
    };
    xhr.onerror = () => reject(new Error("Se perdió la conexión durante la subida."));
    xhr.send(file);
  });
}

export function Uploader({
  kind,
  media,
  onUploaded,
  onRemove,
  multiple,
  label,
}: {
  kind: MediaKind;
  media?: MediaRef | null;
  onUploaded: (m: MediaRef) => void | Promise<void>;
  onRemove?: () => void;
  multiple?: boolean;
  label?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [pct, setPct] = useState<number | null>(null);
  const [error, setError] = useState("");

  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    setError("");
    for (const f of files) {
      try {
        setPct(0);
        const m = await uploadFile(f, setPct);
        await onUploaded(m);
      } catch (err) {
        setError(`${f.name}: ${(err as Error).message}`);
      }
    }
    setPct(null);
  }

  return (
    <div className="adm-uploader">
      {media && kind === "image" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="adm-uploader__preview" src={media.url} alt="Vista previa de la foto subida" />
      )}
      {media && kind === "video" && <video className="adm-uploader__preview" src={media.url} controls playsInline preload="metadata" />}
      {media && kind === "audio" && <audio src={media.url} controls preload="metadata" />}

      <div className="adm-actions">
        <input ref={input} type="file" accept={ACCEPT[kind]} multiple={multiple} onChange={onChange} className="visually-hidden" tabIndex={-1} aria-hidden="true" />
        <button type="button" className="adm-btn" onClick={() => input.current?.click()} disabled={pct !== null} aria-busy={pct !== null}>
          {pct !== null ? `Subiendo… ${pct}%` : media ? "Cambiar archivo" : label || LABEL[kind]}
        </button>
        {media && onRemove && (
          <button type="button" className="adm-btn adm-btn--quiet" onClick={onRemove}>
            Quitar archivo
          </button>
        )}
      </div>
      {pct !== null && (
        <progress className="adm-progress" max={100} value={pct}>
          {pct}%
        </progress>
      )}
      <p className="adm-help adm-help--error" role="alert">
        {error}
      </p>
    </div>
  );
}
