"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  LoaderCircle,
  Lock,
  PowerOff,
  Radio,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { createBrowserSupabase } from "@/lib/supabase/client";

interface WifiControlPopoverProps {
  deviceId: string;
  online: boolean;
  wifiConnected: boolean;
  wifiSsid: string | null;
  wifiRssi: number | null;
  isAdmin: boolean;
}

interface CommandStatus {
  id: string;
  action: "connect" | "connect_preset" | "wifi_off";
  ssid: string | null;
  status: "pending" | "delivered";
  createdAt: string;
  deliveredAt?: string | null;
}

const DEFAULT_PRESETS = ["TelU-Connect", "TelU-Guest", "home", "V"];

export default function WifiControlPopover({
  deviceId,
  online,
  wifiConnected,
  wifiSsid,
  wifiRssi,
  isAdmin,
}: WifiControlPopoverProps) {
  const [open, setOpen] = useState(false);
  const [presets, setPresets] = useState<string[]>(DEFAULT_PRESETS);
  const [cmdStatus, setCmdStatus] = useState<CommandStatus | null>(null);
  const [customSsid, setCustomSsid] = useState("");
  const [customPass, setCustomPass] = useState("");
  const [showCustom, setShowCustom] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDocDown(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDocDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    createBrowserSupabase()
      .auth.getSession()
      .then(async ({ data }) => {
        const token = data.session?.access_token;
        if (!alive || !token) return;
        const res = await fetch(
          `/api/device/wifi?deviceId=${encodeURIComponent(deviceId)}`,
          {
            headers: { Authorization: `Bearer ${token}` },
            cache: "no-store",
          }
        );
        if (!alive || !res.ok) return;
        const json = (await res.json()) as {
          presets?: string[];
          command?: CommandStatus | null;
        };
        if (json.presets?.length) setPresets(json.presets);
        setCmdStatus(json.command ?? null);
      })
      .catch(() => {
        // ignore transient network errors
      });
    return () => {
      alive = false;
    };
  }, [open, deviceId]);

  async function sendCommand(payload: {
    action: "connect_preset" | "connect" | "wifi_off";
    ssid?: string;
    password?: string;
  }) {
    setBusy(true);
    setFeedback(null);
    try {
      const { data } = await createBrowserSupabase().auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("Sesi login berakhir. Silakan masuk ulang.");

      const res = await fetch("/api/device/wifi", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ deviceId, ...payload }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        command?: CommandStatus;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Gagal mengirim perintah Wi-Fi.");
      }
      if (json.command) setCmdStatus(json.command);
      if (payload.action === "wifi_off") {
        setFeedback({
          type: "ok",
          text: "Perintah Matikan Wi-Fi terkirim. Alat akan memutus Wi-Fi pada siklus kirim berikutnya (tetap nyala & simpan log lokal).",
        });
      } else {
        setFeedback({
          type: "ok",
          text: `Perintah pindah ke "${payload.ssid}" terkirim. Menunggu ${deviceId} berpindah jaringan…`,
        });
        setCustomSsid("");
        setCustomPass("");
        setShowCustom(false);
      }
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal mengirim perintah Wi-Fi.",
      });
    } finally {
      setBusy(false);
    }
  }

  const isWifiOn = online && wifiConnected;

  return (
    <div className="m-wifi-control-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`m-wifi-pill m-wifi-trigger ${isWifiOn ? "is-on" : "is-off"} ${
          open ? "is-open" : ""
        }`}
        onClick={() => {
          setFeedback(null);
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={
          isWifiOn
            ? `Wi-Fi: ${wifiSsid || "Terhubung"}${
                wifiRssi !== null ? ` (${wifiRssi} dBm)` : ""
              } — Klik untuk atur Wi-Fi`
            : "Wi-Fi Off — Klik untuk atur Wi-Fi"
        }
      >
        {isWifiOn ? <Wifi size={13} /> : <WifiOff size={13} />}
        <span>{isWifiOn ? wifiSsid || "Wi-Fi" : "Wi-Fi Off"}</span>
        <ChevronDown size={11} className="m-wifi-caret" />
      </button>

      {open && (
        <div className="m-wifi-popover" role="dialog" aria-label="Kontrol Wi-Fi Perangkat">
          <div className="m-wifi-pop-head">
            <div className="m-wifi-pop-title">
              <Radio size={14} />
              <div>
                <strong>Wi-Fi {deviceId}</strong>
                <small>
                  {isWifiOn
                    ? `Terhubung · ${wifiSsid || "Aktif"}${
                        wifiRssi !== null ? ` (${wifiRssi} dBm)` : ""
                      }`
                    : "Perangkat sedang offline / Wi-Fi mati"}
                </small>
              </div>
            </div>
            <button
              type="button"
              className="m-wifi-close"
              onClick={() => setOpen(false)}
              aria-label="Tutup panel Wi-Fi"
            >
              <X size={14} />
            </button>
          </div>

          {!isAdmin ? (
            <div className="m-wifi-readonly-note">
              <Lock size={13} />
              <span>Kontrol ganti / matikan Wi-Fi khusus Administrator.</span>
            </div>
          ) : (
            <>
              <div className="m-wifi-section-label">PILIH JARINGAN TERSIMPAN</div>
              <div className="m-wifi-preset-list">
                {presets.map((ssid) => {
                  const isCurrent =
                    isWifiOn &&
                    wifiSsid?.toLowerCase() === ssid.toLowerCase();
                  return (
                    <button
                      key={ssid}
                      type="button"
                      className={`m-wifi-net-row ${isCurrent ? "is-current" : ""}`}
                      disabled={busy}
                      onClick={() =>
                        void sendCommand({ action: "connect_preset", ssid })
                      }
                    >
                      <span className="m-wifi-net-left">
                        <Wifi size={13} />
                        <span>{ssid}</span>
                      </span>
                      {isCurrent ? (
                        <span className="m-wifi-connected-tag">
                          <Check size={12} /> Aktif
                        </span>
                      ) : (
                        <span className="m-wifi-connect-hint">Hubungkan</span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="m-wifi-custom-block">
                <button
                  type="button"
                  className="m-wifi-custom-toggle"
                  onClick={() => setShowCustom((v) => !v)}
                >
                  {showCustom ? "Sembunyikan jaringan lain" : "+ Hubungkan ke Wi-Fi lain"}
                </button>
                {showCustom && (
                  <form
                    className="m-wifi-custom-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!customSsid.trim()) return;
                      void sendCommand({
                        action: "connect",
                        ssid: customSsid.trim(),
                        password: customPass,
                      });
                    }}
                  >
                    <input
                      type="text"
                      value={customSsid}
                      onChange={(e) => setCustomSsid(e.target.value)}
                      placeholder="Nama Wi-Fi (SSID)"
                      maxLength={32}
                      required
                      disabled={busy}
                    />
                    <input
                      type="password"
                      value={customPass}
                      onChange={(e) => setCustomPass(e.target.value)}
                      placeholder="Password Wi-Fi (kosongkan jika terbuka)"
                      maxLength={64}
                      disabled={busy}
                    />
                    <button
                      type="submit"
                      className="m-wifi-submit-btn"
                      disabled={busy || !customSsid.trim()}
                    >
                      {busy ? (
                        <LoaderCircle size={13} className="spin" />
                      ) : (
                        <Wifi size={13} />
                      )}
                      <span>Simpan &amp; Hubungkan</span>
                    </button>
                  </form>
                )}
              </div>

              <div className="m-wifi-divider" />

              <button
                type="button"
                className="m-wifi-off-btn"
                disabled={busy}
                onClick={() => void sendCommand({ action: "wifi_off" })}
              >
                <PowerOff size={14} />
                <span>Matikan Wi-Fi Alat (Mode Offline)</span>
              </button>
              <p className="m-wifi-off-note">
                Alat tetap menyala &amp; merekam sensor ke memori lokal tanpa Wi-Fi.
                Restart saklar power alat untuk menyalakan Wi-Fi kembali.
              </p>

              {cmdStatus && (
                <div className={`m-wifi-cmd-badge is-${cmdStatus.status}`}>
                  {cmdStatus.status === "pending"
                    ? `Menunggu alat: ${
                        cmdStatus.action === "wifi_off"
                          ? "Matikan Wi-Fi"
                          : `Pindah ke ${cmdStatus.ssid}`
                      }`
                    : `Terakhir diterima alat: ${
                        cmdStatus.action === "wifi_off"
                          ? "Wi-Fi Dimatikan"
                          : `Pindah ke ${cmdStatus.ssid}`
                      }`}
                </div>
              )}

              {feedback && (
                <div className={`m-wifi-feedback is-${feedback.type}`}>
                  {feedback.text}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
