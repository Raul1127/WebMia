import Link from "next/link";
import { notFound } from "next/navigation";
import { getChallengeAdmin, getDayContent } from "@/lib/repo";
import { env } from "@/lib/env";
import { utcToZonedLocal } from "@/lib/time";
import { longDate } from "@/lib/client";
import { DayEditor } from "@/components/admin/DayEditor";

export default async function DayPage({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  const day = getDayContent(date);
  if (!day) notFound();
  return (
    <div className="adm-page">
      <p className="adm-crumbs">
        <Link href="/admin">Días</Link> / {longDate(date)}
      </p>
      <DayEditor
        key={date}
        day={day}
        unlockLocal={utcToZonedLocal(new Date(day.unlockAt), env.timezone)}
        defaultLocal={`${date}T00:00`}
        challenge={getChallengeAdmin(date) ?? { challenge: null, attempts: [] }}
        timeZone={env.timezone}
      />
    </div>
  );
}
