"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { DayContent } from "@/lib/types";
import { longDate } from "@/lib/client";
import { LetterModal } from "@/components/public/LetterModal";

export function PreviewLauncher({ day, opensAt }: { day: DayContent; opensAt: string }) {
  const [run, setRun] = useState(1);
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(true), []);

  return (
    <div className="adm-page">
      <div className="adm-head">
        <h1>Vista previa del {longDate(day.date)}</h1>
        <p className="adm-help">Así lo verá ella a partir del {opensAt}. Solo tú puedes ver esto antes de esa hora.</p>
      </div>
      <div className="adm-actions">
        <button
          type="button"
          className="adm-btn adm-btn--primary"
          onClick={() => {
            setRun((r) => r + 1);
            setOpen(true);
          }}
        >
          Ver la animación otra vez
        </button>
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
          note={<p className="preview-note">Vista previa. Ella todavía no puede verla si no es la hora.</p>}
        />
        </div>
      )}
    </div>
  );
}
