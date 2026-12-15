import Link from "next/link";
import { listDaysAdmin } from "@/lib/repo";
import { env, serverNow } from "@/lib/env";
import { formatDateTime } from "@/lib/time";
import { longDate, splitMs } from "@/lib/client";

export default function DaysPage() {
  const now = serverNow().getTime();
  const days = listDaysAdmin();
  const today = days.filter((d) => Date.parse(d.unlockAt) <= now && d.blocks === 0);

  return (
    <div className="adm-page">
      <div className="adm-head">
        <h1>Días</h1>
        <p className="adm-help">
          Cada día se abre a la hora indicada (hora de España). Hasta entonces, el servidor no entrega nada de su contenido.
        </p>
      </div>

      {today.length > 0 && (
        <p className="adm-notice" role="status">
          {today.length === 1 ? "Un día ya abierto está" : `${today.length} días ya abiertos están`} sin contenido:{" "}
          {today.map((d, i) => (
            <span key={d.date}>
              <Link href={`/admin/days/${d.date}`}>{longDate(d.date)}</Link>
              {i < today.length - 1 ? ", " : "."}
            </span>
          ))}
        </p>
      )}

      <table className="adm-table">
        <thead>
          <tr>
            <th scope="col">Día</th>
            <th scope="col">Se abre</th>
            <th scope="col" className="num">Bloques</th>
            <th scope="col">Estado</th>
            <th scope="col"><span className="visually-hidden">Acciones</span></th>
          </tr>
        </thead>
        <tbody>
          {days.map((d) => {
            const left = Date.parse(d.unlockAt) - now;
            const { d: dd, h } = splitMs(left);
            return (
              <tr key={d.date} className={d.isSpecial ? "is-special" : undefined}>
                <th scope="row">
                  <Link href={`/admin/days/${d.date}`}>{longDate(d.date)}</Link>
                  {d.title && <span className="adm-sub">{d.title}</span>}
                </th>
                <td>{formatDateTime(d.unlockAt, env.timezone)}</td>
                <td className="num">{d.blocks}</td>
                <td>
                  {left <= 0 ? (
                    <span className="adm-state adm-state--open">Abierto</span>
                  ) : (
                    <span className="adm-state">Faltan {dd > 0 ? `${dd} d ${h} h` : `${h} h`}</span>
                  )}
                  {d.hasChallenge && <span className="adm-sub">Con puzle</span>}
                </td>
                <td className="adm-row-actions">
                  <Link className="adm-btn" href={`/admin/days/${d.date}`}>
                    Editar
                  </Link>
                  <Link className="adm-link" href={`/admin/days/${d.date}/preview`}>
                    Vista previa
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
