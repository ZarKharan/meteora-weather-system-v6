import { NextRequest, NextResponse } from "next/server";
import { buildMeteoraForecast } from "@/lib/forecast/engine";
import {
  queryTelemetryRows,
  sanitizeDeviceId,
  verifyUserSession,
} from "@/lib/supabase/server-rest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await verifyUserSession(req);
  if (!session.ok) {
    return NextResponse.json({ error: session.error }, { status: session.status });
  }

  const deviceId = sanitizeDeviceId(req.nextUrl.searchParams.get("device_id"));
  const from7dIso = new Date(Date.now() - 7 * 86_400_000).toISOString();

  const { rows, error } = await queryTelemetryRows({
    accessToken: session.accessToken,
    deviceId,
    eventType: "data",
    fromIso: from7dIso,
    limit: 1500,
  });

  if (error) {
    return NextResponse.json({ error }, { status: 502 });
  }

  const report = buildMeteoraForecast(deviceId, rows);
  return NextResponse.json(report);
}
