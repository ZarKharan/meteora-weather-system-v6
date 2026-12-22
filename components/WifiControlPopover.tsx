"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  LoaderCircle,
  Lock,
  PowerOff,
  Radio,
  Trash2,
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
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [optimisticState, setOptimisticState] = useState<
    | { mode: "offline" }
    | { mode: "switching"; ssid: string }
    | null
  >(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open && optimisticState?.mode !== "switching") return;
    if (cmdStatus?.status !== "pending" && optimisticState?.mode !== "switching") return;
    let alive = true;
    const id = window.setInterval(async () => {
      try {
        const { data } = await createBrowserSupabase().auth.getSession();
        const token = data.session?.access_token;
        if (!alive || !token) return;
        const res = await fetch(
          `/api/device/wifi?deviceId=${encodeURIComponent(deviceId)}`,
          { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }
        );
        if (!alive || !res.ok) return;
        const json = (await res.json()) as {
          presets?: string[];
          command?: CommandStatus | null;
        };
        if (json.presets?.length) setPresets(json.presets);
        if (json.command) setCmdStatus(json.command);
      } catch {
        // ignore transient poll error
      }
    }, 1500);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [open, cmdStatus?.status, optimisticState?.mode, deviceId]);

  useEffect(() => {
    const activeTarget =
      optimisticState?.mode === "switching"
        ? optimisticState.ssid
        : cmdStatus?.status === "pending" &&
          (cmdStatus.action === "connect" || cmdStatus.action === "connect_preset")
        ? cmdStatus.ssid
        : null;

    if (optimisticState?.mode === "offline" && (!online || !wifiConnected)) {
      setOptimisticState(null);
      return;
    }

    if (
      activeTarget &&
      online &&
      wifiConnected &&
      wifiSsid &&
      wifiSsid.toLowerCase() === activeTarget.toLowerCase()
    ) {
      if (optimisticState) setOptimisticState(null);
      if (cmdStatus?.status === "pending") {
        setCmdStatus((prev) =>
          prev
            ? { ...prev, status: "delivered", deliveredAt: new Date().toISOString() }
            : prev
        );
      }
    }
  }, [optimisticState, cmdStatus, online, wifiConnected, wifiSsid]);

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
        // ignore
      });
    return () => {
      alive = false;
    };
  }, [open, deviceId]);

  async function sendCommand(payload: {
    action: "connect_preset" | "connect" | "wifi_off" | "set_priority";
    ssid?: string;
    password?: string;
    priority?: string[];
  }) {
    setBusy(true);
    try {
      const { data } = await createBrowserSupabase().auth.getSession();
      const token = data.session?.access_token;
      if (!token) return;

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
        presets?: string[];
        command?: CommandStatus;
      };
      if (!res.ok) return;
      if (json.presets?.length) setPresets(json.presets);
      if (json.command) setCmdStatus(json.command);

      if (payload.action === "wifi_off") {
        setOptimisticState({ mode: "offline" });
      } else if (payload.action === "connect" || payload.action === "connect_preset") {
        setOptimisticState({ mode: "switching", ssid: payload.ssid || "" });
        setCustomSsid("");
        setCustomPass("");
        setShowCustom(false);
      } else if (payload.action === "set_priority" && payload.priority?.[0]) {
        if (online && wifiConnected) {
          setOptimisticState({ mode: "switching", ssid: payload.priority[0] });
        }
      }
    } finally {
      setBusy(false);
    }
  }

  function handleDrop(targetIdx: number) {
    if (dragIdx === null || dragIdx === targetIdx) {
      setDragIdx(null);
      return;
    }
    const next = [...presets];
    const [moved] = next.splice(dragIdx, 1);
    next.splice(targetIdx, 0, moved);
    setDragIdx(null);
    setPresets(next);
    void sendCommand({ action: "set_priority", priority: next });
  }

  function handleDeleteSsid(ssidToDelete: string) {
    if (presets.length <= 1) return;
    const next = presets.filter((s) => s !== ssidToDelete);
    setPresets(next);
    void sendCommand({ action: "set_priority", priority: next });
  }

  const isWifiOn =
    optimisticState?.mode === "offline" ? false : online && wifiConnected;
  const rawSwitchingSsid =
    optimisticState?.mode === "switching"
      ? optimisticState.ssid
      : cmdStatus?.status === "pending" &&
        (cmdStatus.action === "connect" || cmdStatus.action === "connect_preset") &&
        cmdStatus.ssid
      ? cmdStatus.ssid
      : null;
  const switchAlreadyMatched = Boolean(
    isWifiOn &&
      wifiSsid &&
      rawSwitchingSsid &&
      wifiSsid.toLowerCase() === rawSwitchingSsid.toLowerCase()
  );
  const switchTimedOutOnFallback = Boolean(
    isWifiOn &&
      wifiSsid &&
      cmdStatus?.status === "pending" &&
      cmdStatus.createdAt &&
      Date.now() - new Date(cmdStatus.createdAt).getTime() > 35_000 &&
      optimisticState?.mode !== "switching"
  );
  const switchingSsid =
    switchAlreadyMatched || switchTimedOutOnFallback ? null : rawSwitchingSsid;
  const isSwitching = Boolean(switchingSsid);
  const displaySsid = switchingSsid ? `${switchingSsid}…` : wifiSsid || "Connected";

  return (
    <div className="m-wifi-control-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`m-wifi-pill m-wifi-trigger ${
          isSwitching ? "is-switching" : isWifiOn ? "is-on" : "is-off"
        } ${open ? "is-open" : ""}`}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        {isSwitching ? (
          <LoaderCircle size={13} className="m-spin" />
        ) : isWifiOn ? (
          <Wifi size={13} />
        ) : (
          <WifiOff size={13} />
        )}
        <span>{isSwitching ? displaySsid : isWifiOn ? displaySsid : "Wi-Fi Off"}</span>
        <ChevronDown size={11} className="m-wifi-caret" />
      </button>

      {open && (
        <div className="m-wifi-popover" role="dialog" aria-label="Wi-Fi Control">
          <div className="m-wifi-pop-head">
            <div className="m-wifi-pop-title">
              <Radio size={14} />
              <div>
                <strong>Wi-Fi · {deviceId}</strong>
                <small>
                  {isSwitching
                    ? `Connecting · ${switchingSsid}…`
                    : isWifiOn
                    ? `Connected · ${wifiSsid || "Active"}${
                        wifiRssi !== null ? ` (${wifiRssi} dBm)` : ""
                      }`
                    : "Disconnected"}
                </small>
              </div>
            </div>
            <button
              type="button"
              className="m-wifi-close"
              onClick={() => setOpen(false)}
              aria-label="Close Wi-Fi menu"
            >
              <X size={14} />
            </button>
          </div>

          {!isAdmin ? (
            <div className="m-wifi-readonly-note">
              <Lock size={13} />
              <span>Admin only</span>
            </div>
          ) : (
            <>
              <div className="m-wifi-section-label">NETWORKS</div>
              <div className="m-wifi-preset-list">
                {presets.map((ssid, idx) => {
                  const isCurrent =
                    isWifiOn &&
                    wifiSsid?.toLowerCase() === ssid.toLowerCase();
                  const isPendingTarget =
                    !isCurrent &&
                    Boolean(
                      switchingSsid &&
                        switchingSsid.toLowerCase() === ssid.toLowerCase()
                    );
                  return (
                    <div
                      key={ssid}
                      draggable={!busy}
                      onDragStart={() => setDragIdx(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => handleDrop(idx)}
                      onDragEnd={() => setDragIdx(null)}
                      title="Drag to reorder (#1 = Auto-connect)"
                      className={`m-wifi-net-row m-wifi-drag-row ${
                        isCurrent
                          ? "is-current"
                          : isPendingTarget
                          ? "is-connecting"
                          : ""
                      } ${dragIdx === idx ? "is-dragging" : ""}`}
                    >
                      <button
                        type="button"
                        className="m-wifi-row-main"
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
                            <Check size={12} /> Connected
                          </span>
                        ) : isPendingTarget ? (
                          <span className="m-wifi-connecting-tag">
                            <LoaderCircle size={12} className="spin" /> Connecting…
                          </span>
                        ) : (
                          <span className="m-wifi-connect-hint">Connect</span>
                        )}
                      </button>
                      {presets.length > 1 && (
                        <button
                          type="button"
                          className="m-wifi-del-btn"
                          disabled={busy}
                          onClick={() => handleDeleteSsid(ssid)}
                          aria-label={`Delete ${ssid}`}
                          title="Delete SSID"
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="m-wifi-custom-block">
                <button
                  type="button"
                  className="m-wifi-custom-toggle"
                  onClick={() => setShowCustom((v) => !v)}
                >
                  {showCustom ? "Cancel" : "+ Other network"}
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
                      placeholder="SSID"
                      maxLength={32}
                      required
                      disabled={busy}
                    />
                    <input
                      type="password"
                      value={customPass}
                      onChange={(e) => setCustomPass(e.target.value)}
                      placeholder="Password"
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
                      <span>Connect</span>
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
                <span>Disconnect</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
