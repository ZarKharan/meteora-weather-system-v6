import { NextResponse, type NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const rawLat = req.headers.get("x-vercel-ip-latitude");
  const rawLng = req.headers.get("x-vercel-ip-longitude");
  const rawCity = req.headers.get("x-vercel-ip-city");
  const rawRegion = req.headers.get("x-vercel-ip-country-region");

  const lat = rawLat ? Number(rawLat) : NaN;
  const lng = rawLng ? Number(rawLng) : NaN;

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180 ||
    (Math.abs(lat) < 1e-6 && Math.abs(lng) < 1e-6)
  ) {
    return NextResponse.json({ ok: false });
  }

  let city: string | null = null;
  if (rawCity) {
    try {
      city = decodeURIComponent(rawCity);
    } catch {
      city = rawCity;
    }
  }

  return NextResponse.json({
    ok: true,
    latitude: lat,
    longitude: lng,
    city,
    region: rawRegion || null,
    source: "wifi",
  });
}
