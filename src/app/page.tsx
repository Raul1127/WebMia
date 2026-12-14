import { Board } from "@/components/public/Collage";
import { Calendar } from "@/components/public/Calendar";
import { listCollage, listDayStatus } from "@/lib/repo";
import { serverNow } from "@/lib/env";

export const dynamic = "force-dynamic";

export default function Home() {
  const now = serverNow();
  const days = listDayStatus(now);
  const photos = listCollage();

  return (
    <main className="stage theme-night">
      <Board photos={photos}>
        <header className="intro">
          <h1>Dos años a tu lado</h1>
          <p className="lead">Cada medianoche abre una parte de mí que te he hecho con todo mi amor.</p>
        </header>

        <Calendar initialDays={days} serverNow={now.toISOString()} />

        <footer className="colophon">
          <p>Juntos desde el 1 de enero de 2025.</p>
        </footer>
      </Board>
    </main>
  );
}
