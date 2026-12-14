import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getDayContent, updateDay } from "@/lib/repo";
import { zonedLocalToUtc } from "@/lib/time";
import { env } from "@/lib/env";

type Ctx = { params: Promise<{ date: string }> };

export async function GET(req: NextRequest, { params }: Ctx) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  const day = getDayContent((await params).date);
  return day ? NextResponse.json({ day }) : NextResponse.json({ error: "No existe" }, { status: 404 });
}

/** { unlockLocal?: "2026-12-14T00:00" (hora de España), title?: string } */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  const body = (await req.json().catch(() => ({}))) as { unlockLocal?: string; title?: string | null };
  let unlockAt: string | undefined;
  if (body.unlockLocal !== undefined) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(body.unlockLocal)) {
      return NextResponse.json({ error: "La fecha de apertura no es válida." }, { status: 400 });
    }
    unlockAt = zonedLocalToUtc(body.unlockLocal, env.timezone).toISOString();
  }
  const day = updateDay((await params).date, { unlockAt, title: body.title });
  return day ? NextResponse.json({ day }) : NextResponse.json({ error: "No existe" }, { status: 404 });
}
