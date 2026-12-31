"use client";

import { BatteryCharging, BatteryWarning, Zap } from "lucide-react";
import { EMPTY_MESSAGES } from "@/lib/telemetry/constants";
import { formatTimestamp, isFiniteNumber } from "@/lib/telemetry/utils";

export interface BatteryDisplayState {
  tone: "good" | "warn" | "critical" | "usb" | "offline" | "empty";
  fillPct: number;
  voltageText: string;
  percentText: string;
  badgeText: string;
  subText: string;
  modeLabel: string;
}

export function computeBatteryDisplayState(options: {
  online: boolean;
  batteryAvailable: boolean;
  voltage: number | null;
  lastTimestamp?: string | null;
}): BatteryDisplayState {
  const { online, batteryAvailable, voltage, lastTimestamp } = options;

  if (!online) {
    return {
      tone: "offline",
      fillPct: 0,
      voltageText: "0.00 V",
      percentText: "0%",
      badgeText: "Offline",
      modeLabel: "Perangkat Offline",
      subText:
        batteryAvailable && isFiniteNumber(voltage)
          ? `Riwayat terakhir: ${voltage.toFixed(2)} V · ${formatTimestamp(lastTimestamp)}`
          : EMPTY_MESSAGES.deviceOffline,
    };
  }

  if (!batteryAvailable || !isFiniteNumber(voltage)) {
    return {
      tone: "empty",
      fillPct: 0,
      voltageText: "—",
      percentText: "—",
      badgeText: "Belum Ada Data",
      modeLabel: "Menunggu Telemetry GPIO 36",
      subText: EMPTY_MESSAGES.batteryUnavailable,
    };
  }

  if (voltage < 5.25) {
    const usbPct = Math.max(0, Math.min(100, Math.round((voltage / 5.0) * 100)));
    return {
      tone: "usb",
      fillPct: usbPct,
      voltageText: `${voltage.toFixed(2)} V`,
      percentText: "USB 5V",
      badgeText: "Daya USB / 5V",
      modeLabel: "Suplai Eksternal 5 V",
      subText: "Perangkat berjalan pada suplai USB / 5V (skala 0–5.0 V)",
    };
  }

  // Non-linear 2S Li-Ion 18650 discharge lookup curve (6.20V cutoff = 0%, 8.40V full = 100%)
  const curve2s: Array<[number, number]> = [
    [6.2, 0],
    [6.6, 5],
    [7.0, 15],
    [7.3, 30],
    [7.48, 50],
    [7.74, 70],
    [8.04, 85],
    [8.4, 100],
  ];
  let pct = 0;
  if (voltage <= curve2s[0][0]) {
    pct = 0;
  } else if (voltage >= curve2s[curve2s.length - 1][0]) {
    pct = 100;
  } else {
    for (let i = 0; i < curve2s.length - 1; i++) {
      const [v0, p0] = curve2s[i];
      const [v1, p1] = curve2s[i + 1];
      if (voltage >= v0 && voltage <= v1) {
        pct = Math.round(p0 + ((voltage - v0) / (v1 - v0)) * (p1 - p0));
        break;
      }
    }
  }

  if (voltage < 6.6 || pct <= 20) {
    return {
      tone: "critical",
      fillPct: pct,
      voltageText: `${voltage.toFixed(2)} V`,
      percentText: `${pct}%`,
      badgeText: "Baterai Lemah",
      modeLabel: "2S Li-Ion (6.0–8.4 V)",
      subText: "Tegangan di bawah ambang 6.60 V — segera isi ulang baterai",
    };
  }

  if (pct < 50) {
    return {
      tone: "warn",
      fillPct: pct,
      voltageText: `${voltage.toFixed(2)} V`,
      percentText: `${pct}%`,
      badgeText: "Daya Sedang",
      modeLabel: "2S Li-Ion (6.0–8.4 V)",
      subText: "Baterai 2S Li-Ion aktif · kapasitas menengah",
    };
  }

  return {
    tone: "good",
    fillPct: pct,
    voltageText: `${voltage.toFixed(2)} V`,
    percentText: `${pct}%`,
    badgeText: "Normal",
    modeLabel: "2S Li-Ion (6.0–8.4 V)",
    subText: "Baterai 2S Li-Ion aktif · kondisi daya optimal",
  };
}

interface BatteryIconGraphicProps {
  tone: BatteryDisplayState["tone"];
  fillPct: number;
  size?: "sm" | "md" | "lg";
}

export function BatteryIconGraphic({
  tone,
  fillPct,
  size = "md",
}: BatteryIconGraphicProps) {
  const clamped = Math.max(0, Math.min(100, fillPct));
  return (
    <span
      className={`m-bat-graphic size-${size} tone-${tone}`}
      aria-hidden="true"
    >
      <span className="m-bat-body">
        <span className="m-bat-fill" style={{ width: `${clamped}%` }} />
        {size === "lg" && (
          <span className="m-bat-grid">
            <i />
            <i />
            <i />
          </span>
        )}
      </span>
      <span className="m-bat-cap" />
    </span>
  );
}

interface BatteryTileContentProps {
  online: boolean;
  batteryAvailable: boolean;
  voltage: number | null;
  lastTimestamp?: string | null;
}

export function BatteryTileContent({
  online,
  batteryAvailable,
  voltage,
  lastTimestamp,
}: BatteryTileContentProps) {
  const state = computeBatteryDisplayState({
    online,
    batteryAvailable,
    voltage,
    lastTimestamp,
  });

  return (
    <div className="m-bat-tile-inner">
      <div className="m-bat-tile-val-row">
        <BatteryIconGraphic tone={state.tone} fillPct={state.fillPct} size="md" />
        <strong
          className={
            state.tone === "offline" || state.tone === "empty"
              ? "text-muted"
              : state.tone === "critical"
              ? "text-crit"
              : ""
          }
        >
          {state.modeLabel === "Suplai Eksternal 5 V"
            ? `${state.voltageText} (USB)`
            : state.tone === "offline"
            ? "0.00 V (Offline)"
            : state.tone === "empty"
            ? "Tidak Tersedia"
            : `${state.voltageText} (${state.percentText})`}
        </strong>
        <span className={`m-bat-chip tone-${state.tone}`}>{state.badgeText}</span>
      </div>

      <div className="m-bat-bar-track" aria-hidden="true">
        <span
          className={`m-bat-bar-fill tone-${state.tone}`}
          style={{ width: `${state.fillPct}%` }}
        />
      </div>

      <small>{state.subText}</small>
    </div>
  );
}

export function BatteryTopbarPill({
  online,
  batteryAvailable,
  voltage,
}: {
  online: boolean;
  batteryAvailable: boolean;
  voltage: number | null;
}) {
  const state = computeBatteryDisplayState({
    online,
    batteryAvailable,
    voltage,
  });

  const IconComp =
    state.tone === "critical"
      ? BatteryWarning
      : state.tone === "usb"
      ? Zap
      : BatteryCharging;

  return (
    <span
      className={`m-bat-pill tone-${state.tone}`}
      title={`${state.badgeText}: ${state.voltageText} — ${state.subText}`}
    >
      <BatteryIconGraphic tone={state.tone} fillPct={state.fillPct} size="sm" />
      <IconComp size={12} className="m-bat-pill-ico" />
      <span>
        {state.tone === "offline"
          ? "Bat 0%"
          : state.tone === "empty"
          ? "Bat —"
          : state.tone === "usb"
          ? `USB ${state.voltageText}`
          : `${state.percentText} · ${state.voltageText}`}
      </span>
    </span>
  );
}
