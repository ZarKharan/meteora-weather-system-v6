"use client";

import { useEffect, useState } from "react";

interface GeocodeResult {
  shortName: string; // e.g. "Purwokerto Selatan, Banyumas"
  fullName: string;
}

const geoCache = new Map<string, GeocodeResult>();

/**
 * Lightweight cached reverse geocoder using OpenStreetMap Nominatim.
 * Rounds coordinates to ~110m (3 decimals) so it fetches at most once per area.
 */
export function useReverseGeocode(
  lat: number | null | undefined,
  lng: number | null | undefined
): GeocodeResult | null {
  const [place, setPlace] = useState<GeocodeResult | null>(null);

  const key =
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    (Math.abs(lat) > 1e-5 || Math.abs(lng) > 1e-5)
      ? `${lat.toFixed(3)},${lng.toFixed(3)}`
      : null;

  useEffect(() => {
    if (!key || lat == null || lng == null) {
      setPlace(null);
      return;
    }

    const cached = geoCache.get(key);
    if (cached) {
      setPlace(cached);
      return;
    }

    let alive = true;
    const controller = new AbortController();

    fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(5)}&lon=${lng.toFixed(5)}&zoom=14&accept-language=id`,
      {
        headers: { Accept: "application/json" },
        signal: controller.signal,
      }
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!alive || !json) return;
        const addr = json.address || {};
        const local =
          addr.suburb ||
          addr.village ||
          addr.town ||
          addr.city_district ||
          addr.hamlet ||
          "";
        const region =
          addr.city ||
          addr.county ||
          addr.regency ||
          addr.state_district ||
          addr.state ||
          "";
        const parts = [local, region].filter(Boolean);
        const shortName =
          parts.length > 0
            ? parts.join(", ")
            : typeof json.display_name === "string"
            ? json.display_name.split(",").slice(0, 2).join(", ").trim()
            : "Lokasi Terdeteksi";
        const result: GeocodeResult = {
          shortName,
          fullName:
            typeof json.display_name === "string"
              ? json.display_name
              : shortName,
        };
        geoCache.set(key, result);
        setPlace(result);
      })
      .catch(() => {
        // Ignore network/rate-limit errors gracefully
      });

    return () => {
      alive = false;
      controller.abort();
    };
  }, [key, lat, lng]);

  return place;
}
