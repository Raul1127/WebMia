import { notFound } from "next/navigation";
import { getChallengeAdmin, getDayContent } from "@/lib/repo";
import { env } from "@/lib/env";
import { formatDateTime } from "@/lib/time";
import { PreviewLauncher } from "@/components/admin/PreviewLauncher";

export default async function PreviewPage({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  const day = getDayContent(date);
  if (!day) notFound();
  const ch = getChallengeAdmin(date)?.challenge;
  const challenge = ch?.media ? { gridSize: ch.gridSize, timeLimitSec: ch.timeLimitSec, mediaUrl: ch.media.url } : null;
  return <PreviewLauncher day={day} opensAt={formatDateTime(day.unlockAt, env.timezone)} challenge={challenge} />;
}
