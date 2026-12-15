"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { DayContent } from "@/lib/types";
import { longDate } from "@/lib/client";
import { LetterModal, type PreviewChallenge } from "@/components/public/LetterModal";

export function PreviewLauncher({ day, opensAt, challenge }: { day: DayContent; opensAt: string; challenge: PreviewChallenge | null }) {
  const [run, setRun] = useState(1);
  const [open, setOpen] = useState(false);
  const [withChallenge, setWithChallenge] = useState(true);
  const replay = (puzzle: boolean) => {
    setWithChallenge(puzzle);
    setRun((r) => r + 1);
    setOpen(true);
  };
  useEffect(() => setOpen(true), []);

  return (
    <div className="adm-page">
      <div className="adm-head">
        <h1>Vista previa del {longDate(day.date)}</h1>
        <p className="adm-help">Así lo verá ella a partir del {opensAt}. Solo tú puedes ver esto antes de esa hora.</p>
        {challenge && (
          <p className="adm-help">
            Este día tiene prueba: el puzle de la vista previa se juega aquí mismo y no cuenta como intento suyo.
          </p>
        )}
      </div>
      <div className="adm-actions">
        <button
          type="button"
          className="adm-btn adm-btn--primary"
          onClick={() => replay(true)}
        >
          {challenge ? "Ver otra vez, con el puzle" : "Ver la animación otra vez"}
        </button>
        {challenge && (
          <button type="button" className="adm-btn" onClick={() => replay(false)}>
            Ver solo la carta
          </button>
        )}
        <Link className="adm-btn" href={`/admin/days/${day.date}`}>
          Volver al editor
        </Link>
      </div>
      {open && (
        <div className="theme-night">
        <LetterModal
          key={run}
          date={day.date}
          isSpecial={day.isSpecial}
          state={{ status: "ready", day }}
          onClose={() => setOpen(false)}
          previewChallenge={withChallenge ? challenge : null}
          note={<p className="preview-note">Vista previa. Ella todavía no puede verla si no es la hora.</p>}
        />
        </div>
      )}
    </div>
  );
}
