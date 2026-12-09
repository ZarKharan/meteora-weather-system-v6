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
  const [lastFetchAt, setLastFetchAt] = useState<string | null>(null);
  const [latestData, setLatestData] = useState<TelemetryRow | null>(null);
  const [latestHeartbeat, setLatestHeartbeat] = useState<TelemetryRow | null>(null);
  const [latestEvent, setLatestEvent] = useState<TelemetryRow | null>(null);
  const [rows, setRows] = useState<TelemetryRow[]>([]);

  const abortRef = useRef<AbortController | null>(null);
  const hasLoadedOnce = useRef(false);

  // Sync settings from localStorage on mount & storage changes
  useEffect(() => {
    setSettings(loadDashboardSettings());
    const onStorage = () => setSettings(loadDashboardSettings());
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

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

      setConfigured(json.configured);
      setServerTime(json.server_time);
      setLastFetchAt(new Date().toISOString());
      setLatestData(json.latest_data ?? null);
      setLatestHeartbeat(json.latest_heartbeat ?? null);
      setLatestEvent(json.latest_event ?? null);
      // Store chronological order (oldest -> newest) for charts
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

  // Initial fetch & periodic polling (pauses when tab is hidden)
  useEffect(() => {
    void fetchTelemetry();

    if (!autoRefresh) {
      return () => {
        abortRef.current?.abort();
      };
    }

    const intervalMs = Math.max(
      5000,
      settings.refreshIntervalMs || DEFAULT_REFRESH_INTERVAL_MS
    );

    let timer: number | null = window.setInterval(() => {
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
      if (timer !== null) window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [fetchTelemetry, autoRefresh, settings.refreshIntervalMs]);

  const deviceStatus = useMemo(
    () =>
      computeDeviceStatus(
        settings.deviceId || DEFAULT_DEVICE_ID,
        latestHeartbeat,
        latestData,
        latestEvent,
        serverTime
      ),
    [settings.deviceId, latestHeartbeat, latestData, latestEvent, serverTime]
  );

  const gpsPosition = useMemo(() => {
    const direct = extractValidGps(latestData);
    if (direct) return direct;
    // Check most recent row in history with valid GPS fix
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      const candidate = extractValidGps(rows[i]);
      if (candidate) return candidate;
    }
    return null;
  }, [latestData, rows]);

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
    refresh: fetchTelemetry,
  };
}
