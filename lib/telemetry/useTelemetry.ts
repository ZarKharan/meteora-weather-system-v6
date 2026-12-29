"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createBrowserSupabase } from "@/lib/supabase/client";
import {
  DEFAULT_DEVICE_ID,
  DEFAULT_REFRESH_INTERVAL_MS,
} from "./constants";
import type {
  DashboardSettings,
  DeviceStatusInfo,
  GpsPosition,
  TelemetryApiResponse,
  TelemetryRow,
  TimeRangeKey,
} from "./types";
import {
  computeDeviceStatus,
  extractValidGps,
  loadDashboardSettings,
} from "./utils";

export interface UseTelemetryOptions {
  range?: TimeRangeKey;
  fromIso?: string;
  toIso?: string;
  limit?: number;
  autoRefresh?: boolean;
  redirectOnUnauth?: boolean;
}

export interface UseTelemetryState {
  settings: DashboardSettings;
  configured: boolean;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  serverTime: string | null;
  lastFetchAt: string | null;
  latestData: TelemetryRow | null;
  latestHeartbeat: TelemetryRow | null;
  latestEvent: TelemetryRow | null;
  rows: TelemetryRow[];
  deviceStatus: DeviceStatusInfo;
  gpsPosition: GpsPosition | null;
  realtimeConnected: boolean;
  refresh: () => Promise<void>;
}

export function useTelemetry(options: UseTelemetryOptions = {}): UseTelemetryState {
  const {
    range = "24h",
    fromIso,
    toIso,
    limit = 300,
    autoRefresh = true,
    redirectOnUnauth = true,
  } = options;

  const [settings, setSettings] = useState<DashboardSettings>(() =>
    loadDashboardSettings()
  );
  const [configured, setConfigured] = useState(true);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serverTime, setServerTime] = useState<string | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [nowTickMs, setNowTickMs] = useState(() => Date.now());
  const [lastFetchAt, setLastFetchAt] = useState<string | null>(null);
  const [latestData, setLatestData] = useState<TelemetryRow | null>(null);
  const [latestHeartbeat, setLatestHeartbeat] = useState<TelemetryRow | null>(null);
  const [latestEvent, setLatestEvent] = useState<TelemetryRow | null>(null);
  const [rows, setRows] = useState<TelemetryRow[]>([]);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [wifiFallbackGps, setWifiFallbackGps] = useState<GpsPosition | null>(null);
  const wifiGeoAttemptedRef = useRef(false);

  const abortRef = useRef<AbortController | null>(null);
  const hasLoadedOnce = useRef(false);

  // Sync settings from localStorage on mount & storage changes
  useEffect(() => {
    setSettings(loadDashboardSettings());
    const onStorage = () => setSettings(loadDashboardSettings());
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // 1-second live watchdog clock so online/offline & age indicators update instantaneously every second
  useEffect(() => {
    if (!autoRefresh) return;
    const id = window.setInterval(() => {
      setNowTickMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [autoRefresh]);

  const fetchTelemetry = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (hasLoadedOnce.current) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const supabase = createBrowserSupabase();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        if (redirectOnUnauth) {
          window.location.replace("/login");
        }
        setError("Sesi login tidak ditemukan. Silakan masuk kembali.");
        return;
      }

      const params = new URLSearchParams();
      params.set("device_id", settings.deviceId || DEFAULT_DEVICE_ID);
      params.set("limit", String(limit));
      if (range === "custom") {
        if (fromIso) params.set("from", fromIso);
        if (toIso) params.set("to", toIso);
      } else {
        params.set("range", range);
      }

      const res = await fetch(`/api/device/telemetry?${params.toString()}`, {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
        cache: "no-store",
        signal: controller.signal,
      });

      const json = (await res.json()) as TelemetryApiResponse;

      if (res.status === 401 && redirectOnUnauth) {
        window.location.replace("/login");
        return;
      }

      if (!res.ok) {
        setConfigured(json.configured ?? true);
        throw new Error(json.error || `Gagal memuat telemetry (HTTP ${res.status}).`);
      }

      const fetchedNow = Date.now();
      const srvMs = json.server_time ? new Date(json.server_time).getTime() : fetchedNow;
      if (Number.isFinite(srvMs)) {
        setClockOffsetMs(srvMs - fetchedNow);
      }

      setConfigured(json.configured);
      setServerTime(json.server_time);
      setNowTickMs(fetchedNow);
      setLastFetchAt(new Date(fetchedNow).toISOString());
      setLatestData(json.latest_data ?? null);
      setLatestHeartbeat(json.latest_heartbeat ?? null);
      setLatestEvent(json.latest_event ?? null);
      const chronological = Array.isArray(json.rows) ? [...json.rows].reverse() : [];
      setRows(chronological);
      setError(null);
      hasLoadedOnce.current = true;
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setError(
        err instanceof Error
          ? err.message
          : "Gagal mengambil data telemetry dari server."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [settings.deviceId, limit, range, fromIso, toIso, redirectOnUnauth]);

  // Supabase Realtime instant push subscription for sub-second updates when ESP32 posts a row
  useEffect(() => {
    if (!autoRefresh) return;
    let active = true;
    const deviceId = settings.deviceId || DEFAULT_DEVICE_ID;

    let supabase: ReturnType<typeof createBrowserSupabase> | null = null;
    try {
      supabase = createBrowserSupabase();
    } catch {
      return;
    }

    const channel = supabase
      .channel(`meteora-live-${deviceId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "meteora_telemetry",
          filter: `device_id=eq.${deviceId}`,
        },
        (payload) => {
          if (!active) return;
          const incoming = payload.new as TelemetryRow | undefined;
          if (!incoming || typeof incoming.id !== "number") return;

          const now = Date.now();
          setNowTickMs(now);
          setLastFetchAt(new Date(now).toISOString());
          setLatestEvent(incoming);
          if (incoming.event_type === "heartbeat") {
            setLatestHeartbeat(incoming);
          } else if (incoming.event_type === "data") {
            setLatestData(incoming);
            setRows((prev) => {
              if (prev.some((r) => r.id === incoming.id)) return prev;
              const next = [...prev, incoming];
              return next.length > limit ? next.slice(next.length - limit) : next;
            });
          }
          setError(null);
        }
      )
      .subscribe((status) => {
        if (!active) return;
        setRealtimeConnected(status === "SUBSCRIBED");
      });

    return () => {
      active = false;
      setRealtimeConnected(false);
      if (supabase) {
        void supabase.removeChannel(channel);
      }
    };
  }, [autoRefresh, settings.deviceId, limit]);

  // Initial fetch & fast periodic fallback polling (pauses when tab is hidden)
  useEffect(() => {
    void fetchTelemetry();

    if (!autoRefresh) {
      return () => {
        abortRef.current?.abort();
      };
    }

    const intervalMs = realtimeConnected
      ? Math.max(5000, settings.refreshIntervalMs || DEFAULT_REFRESH_INTERVAL_MS)
      : Math.max(
          1500,
          Math.min(
            2000,
            settings.refreshIntervalMs || DEFAULT_REFRESH_INTERVAL_MS
          )
        );

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchTelemetry();
      }
    }, intervalMs);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void fetchTelemetry();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      abortRef.current?.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [fetchTelemetry, autoRefresh, settings.refreshIntervalMs, realtimeConnected]);

  // Re-evaluate device status every second against server-synced live clock
  const effectiveNowIso = useMemo(
    () => new Date(nowTickMs + clockOffsetMs).toISOString(),
    [nowTickMs, clockOffsetMs]
  );

  const deviceStatus = useMemo(
    () =>
      computeDeviceStatus(
        settings.deviceId || DEFAULT_DEVICE_ID,
        latestHeartbeat,
        latestData,
        latestEvent,
        effectiveNowIso
      ),
    [settings.deviceId, latestHeartbeat, latestData, latestEvent, effectiveNowIso]
  );

  const hardwareGps = useMemo(() => {
    const direct = extractValidGps(latestData);
    if (direct) return { ...direct, source: "gps" as const };
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      const candidate = extractValidGps(rows[i]);
      if (candidate) return { ...candidate, source: "gps" as const };
    }
    return null;
  }, [latestData, rows]);

  // Hybrid Geolocation: while device is online on Wi-Fi and hardware GPS has no fix yet,
  // resolve approximate Wi-Fi location:
  //   1. Browser Wi-Fi/GNSS Geolocation (accurate ~15-50m when permitted)
  //   2. Known Campus Wi-Fi SSID anchor (TelU-Connect / TelU-Guest -> Telkom Univ Purwokerto,
  //      avoiding Telkom ISP gateway mis-location in Jakarta)
  //   3. Vercel IP geolocation fallback for other networks
  // Automatically yields to hardwareGps the moment u-blox NEO locks satellites.
  useEffect(() => {
    if (!deviceStatus.online || !deviceStatus.wifiConnected || hardwareGps) return;
    if (wifiFallbackGps || wifiGeoAttemptedRef.current) return;
    wifiGeoAttemptedRef.current = true;

    let alive = true;
    const cacheKey = "meteora_wifi_geo_v2";
    const ssidLower = (deviceStatus.wifiSsid || "").toLowerCase();
    const isTeluPurwokertoWifi =
      ssidLower.includes("telu-connect") ||
      ssidLower.includes("telu-guest") ||
      ssidLower.includes("telu-iot") ||
      ssidLower.includes("tup-");

    try {
      const cachedRaw = window.sessionStorage.getItem(cacheKey);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw) as GpsPosition;
        if (
          parsed &&
          typeof parsed.latitude === "number" &&
          typeof parsed.longitude === "number"
        ) {
          setWifiFallbackGps({ ...parsed, source: "wifi" });
          return;
        }
      }
    } catch {
      // ignore storage errors
    }

    const saveAndSet = (lat: number, lng: number) => {
      if (!alive) return;
      const pos: GpsPosition = {
        latitude: lat,
        longitude: lng,
        gpsFix: false,
        satellites: 0,
        updatedAt: new Date().toISOString(),
        source: "wifi",
      };
      setWifiFallbackGps(pos);
      try {
        window.sessionStorage.setItem(cacheKey, JSON.stringify(pos));
      } catch {
        // ignore
      }
    };

    const fetchIpOrSsidFallback = async () => {
      // Telkom University Purwokerto Wi-Fi routes through Telkom Jakarta gateway,
      // so IP lookup returns Jakarta instead of Purwokerto. Use campus SSID anchor directly.
      if (isTeluPurwokertoWifi) {
        saveAndSet(-7.43526, 109.24909);
        return;
      }
      try {
        const res = await fetch("/api/geo/ip", { cache: "no-store" });
        if (!res.ok) return;
        const json = (await res.json()) as {
          ok?: boolean;
          latitude?: number;
          longitude?: number;
        };
        if (
          json.ok &&
          typeof json.latitude === "number" &&
          typeof json.longitude === "number"
        ) {
          saveAndSet(json.latitude, json.longitude);
        }
      } catch {
        // ignore
      }
    };

    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          saveAndSet(pos.coords.latitude, pos.coords.longitude);
        },
        () => {
          void fetchIpOrSsidFallback();
        },
        { enableHighAccuracy: true, timeout: 7000, maximumAge: 300_000 }
      );
    } else {
      void fetchIpOrSsidFallback();
    }

    return () => {
      alive = false;
    };
  }, [
    deviceStatus.online,
    deviceStatus.wifiConnected,
    deviceStatus.wifiSsid,
    hardwareGps,
    wifiFallbackGps,
  ]);

  const gpsPosition = useMemo(() => {
    if (hardwareGps) return hardwareGps;
    if (deviceStatus.online && deviceStatus.wifiConnected && wifiFallbackGps) {
      return wifiFallbackGps;
    }
    return null;
  }, [hardwareGps, deviceStatus.online, deviceStatus.wifiConnected, wifiFallbackGps]);

  return {
    settings,
    configured,
    loading,
    refreshing,
    error,
    serverTime,
    lastFetchAt,
    latestData,
    latestHeartbeat,
    latestEvent,
    rows,
    deviceStatus,
    gpsPosition,
    realtimeConnected,
    refresh: fetchTelemetry,
  };
}
