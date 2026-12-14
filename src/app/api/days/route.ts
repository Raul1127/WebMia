import { NextResponse } from "next/server";
import { listDayStatus } from "@/lib/repo";
import { serverNow } from "@/lib/env";

/** Estado de los días: solo fecha, hora de apertura y si ya está abierto. */
export async function GET() {
  const now = serverNow();
  return NextResponse.json(
    { serverNow: now.toISOString(), days: listDayStatus(now) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
