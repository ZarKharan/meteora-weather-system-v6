"use client";

import { useEffect, useRef, useState } from "react";
import {
  Compass,
  Download,
  Droplets,
  Plug,
  Radio,
  Satellite,
  Sun,
  Terminal,
  Thermometer,
  Trash2,
  Unplug,
  Wind,
} from "lucide-react";
import { degreesToCompass16 } from "@/lib/telemetry/utils";

interface SerialLogEntry {
  id: number;
  time: string;
  text: string;
  tone: "data" | "ok" | "warn" | "err" | "info";
}

interface LiveUsbSnapshot {
  tempC: string | null;
  humPct: string | null;
  freqHz: number | null;
  pulses: string | null;
  windDeg: number | null;
  windCode: string | null;
  uvVolt: number | null;
  uvRaw: string | null;
  gpsStatus: string | null;
  gpsSat: string | null;
  lastApi: string | null;
  updatedAt: string | null;
}

const EMPTY_SNAP: LiveUsbSnapshot = {
  tempC: null,
  humPct: null,
  freqHz: null,
  pulses: null,
  windDeg: null,
  windCode: null,
  uvVolt: null,
  uvRaw: null,
  gpsStatus: null,
  gpsSat: null,
  lastApi: null,
  updatedAt: null,
};

function classifyTone(text: string): SerialLogEntry["tone"] {
  if (/ERROR|FAIL|abort|watchdog/i.test(text)) return "err";
  if (/WARNING|Skip|offline/i.test(text)) return "warn";
  if (/\[API\].*OK|HTTP 201|HTTP 200/i.test(text)) return "ok";
  if (text.startsWith("[DATA]")) return "data";
  return "info";
}

function parseDataLine(line: string, prev: LiveUsbSnapshot, timeStr: string): LiveUsbSnapshot {
  if (line.startsWith("[API]")) {
    return { ...prev, lastApi: line.replace(/^\[API\]\s*/i, ""), updatedAt: timeStr };
  }
  if (!line.startsWith("[DATA]")) return prev;

  const tMatch = line.match(/T=([-0-9.]+|null)C/);
  const hMatch = line.match(/RH=([-0-9.]+|null)%/);
  const pMatch = line.match(/Pulses=(\d+)/);
  const fMatch = line.match(/Freq=([-0-9.]+)Hz/);
  const wvMatch = line.match(/WV=([-0-9.]+|null)deg\(code=(\d+)/);
  const uvRawMatch = line.match(/UV_raw=(\d+)/);
  const uvVMatch = line.match(/UV_V=([-0-9.]+)V/);
  const gpsMatch = line.match(/GPS=([A-Z-]+)\(sat=(-?\d+)/);

  const degNum =
    wvMatch && wvMatch[1] !== "null" ? Number(wvMatch[1]) : null;
  const freqNum = fMatch ? Number(fMatch[1]) : null;
  const uvVNum = uvVMatch ? Number(uvVMatch[1]) : null;

  return {
    ...prev,
    tempC: tMatch && tMatch[1] !== "null" ? tMatch[1] : null,
    humPct: hMatch && hMatch[1] !== "null" ? hMatch[1] : null,
    pulses: pMatch ? pMatch[1] : prev.pulses,
    freqHz: freqNum !== null && Number.isFinite(freqNum) ? freqNum : prev.freqHz,
    windDeg: degNum !== null && Number.isFinite(degNum) ? degNum : null,
    windCode: wvMatch ? wvMatch[2] : prev.windCode,
    uvRaw: uvRawMatch ? uvRawMatch[1] : prev.uvRaw,
    uvVolt: uvVNum !== null && Number.isFinite(uvVNum) ? uvVNum : prev.uvVolt,
    gpsStatus: gpsMatch ? gpsMatch[1] : prev.gpsStatus,
    gpsSat: gpsMatch ? gpsMatch[2] : prev.gpsSat,
    updatedAt: timeStr,
  };
}

export default function SerialMonitor() {
  const [connected, setConnected] = useState(false);
  const [baud, setBaud] = useState("115200");
  const [entries, setEntries] = useState<SerialLogEntry[]>([]);
  const [snap, setSnap] = useState<LiveUsbSnapshot>(EMPTY_SNAP);
  const [error, setError] = useState("");

  const portRef = useRef<any>(null);
  const readerRef = useRef<any>(null);
  const pipeClosedRef = useRef<Promise<void> | null>(null);
  const runningRef = useRef(false);
  const lineBufRef = useRef("");
  const seqRef = useRef(1);
  const outRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (outRef.current) {
      outRef.current.scrollTop = outRef.current.scrollHeight;
    }
  }, [entries]);

  async function connect() {
    try {
      const serial = (navigator as any).serial;
      if (!serial) {
        setError(
          "Web Serial tidak didukung browser ini. Gunakan Chrome atau Edge desktop melalui HTTPS."
        );
        return;
      }
      const p = await serial.requestPort();
      await p.open({ baudRate: Number(baud) });
      portRef.current = p;
      runningRef.current = true;
      lineBufRef.current = "";
      setConnected(true);
      setError("");

      const decoder = new TextDecoderStream();
      pipeClosedRef.current = p.readable.pipeTo(decoder.writable).catch(() => {});
      const r = decoder.readable.getReader();
      readerRef.current = r;

      while (runningRef.current) {
        const { value, done } = await r.read();
        if (done) break;
        if (!value) continue;

        lineBufRef.current += value;
        const parts = lineBufRef.current.split(/\r?\n/);
        // Keep trailing incomplete fragment in buffer until next newline arrives
        lineBufRef.current = parts.pop() ?? "";

        const completeLines = parts.map((s) => s.trim()).filter(Boolean);
        if (completeLines.length === 0) continue;

        const timeStr = new Date()
          .toLocaleTimeString("id-ID", { hour12: false })
          .replace(/\./g, ":");

        const batch: SerialLogEntry[] = completeLines.map((text) => ({
          id: seqRef.current++,
          time: timeStr,
          text,
          tone: classifyTone(text),
        }));

        setEntries((old) => [...old, ...batch].slice(-300));
        setSnap((prev) => {
          let next = prev;
          for (const line of completeLines) {
            next = parseDataLine(line, next, timeStr);
          }
          return next;
        });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal membuka serial port");
      setConnected(false);
    }
  }

  async function disconnect() {
    runningRef.current = false;
    try {
      await readerRef.current?.cancel();
    } catch {}
    try {
      await pipeClosedRef.current;
    } catch {}
    try {
      await portRef.current?.close();
    } catch {}
    readerRef.current = null;
    portRef.current = null;
    pipeClosedRef.current = null;
    lineBufRef.current = "";
    setConnected(false);
  }

  function clearLogs() {
    setEntries([]);
    setSnap(EMPTY_SNAP);
  }

  function download() {
    const content = entries.map((e) => `${e.time}  ${e.text}`).join("\n");
    const blob = new Blob([content], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "meteora-serial-log.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  const compass = degreesToCompass16(snap.windDeg);
  const windMs =
    snap.freqHz !== null ? (snap.freqHz * 1.5936).toFixed(2) : null;
  const uvIndexEst =
    snap.uvVolt !== null
      ? Math.max(0, snap.uvVolt * 3.35 - 0.27).toFixed(1)
      : null;

  return (
    <section className="serial-monitor">
      <header>
        <div>
          <span>
            <Terminal size={15} /> ESP32 USB LIVE MONITOR
          </span>
          <h3>Pembacaan Sensor USB Real-Time &amp; Serial Log</h3>
          <p>
            Hubungkan ESP32 lewat kabel USB untuk membaca nilai seluruh sensor
            secara langsung &amp; real-time di browser.
          </p>
        </div>
        <i className={connected ? "serial-online" : "serial-offline"} />
      </header>

      <div className="serial-toolbar">
        <label>
          Baud rate
          <select
            value={baud}
            onChange={(e) => setBaud(e.target.value)}
            disabled={connected}
          >
            <option>9600</option>
            <option>19200</option>
            <option>38400</option>
            <option>57600</option>
            <option>115200</option>
            <option>230400</option>
          </select>
        </label>
        {!connected ? (
          <button type="button" onClick={() => void connect()}>
            <Plug size={15} /> Hubungkan USB
          </button>
        ) : (
          <button type="button" onClick={() => void disconnect()}>
            <Unplug size={15} /> Putuskan
          </button>
        )}
        <button type="button" className="serial-secondary" onClick={clearLogs}>
          <Trash2 size={15} /> Bersihkan
        </button>
        <button
          type="button"
          className="serial-secondary"
          onClick={download}
          disabled={entries.length === 0}
        >
          <Download size={15} /> Simpan log
        </button>
      </div>

      {/* Real-Time Parsed USB Sensor Cards */}
      <div className={`serial-live-grid ${connected ? "is-live" : ""}`}>
        <div className="serial-live-card">
          <span className="sl-label">
            <Thermometer size={13} /> Suhu (SHT31)
          </span>
          <strong>{snap.tempC !== null ? `${snap.tempC} °C` : "—"}</strong>
          <small>{connected ? "USB Realtime" : "Belum terhubung"}</small>
        </div>

        <div className="serial-live-card">
          <span className="sl-label">
            <Droplets size={13} /> Kelembapan
          </span>
          <strong>{snap.humPct !== null ? `${snap.humPct} %` : "—"}</strong>
          <small>SHT31 I²C</small>
        </div>

        <div className="serial-live-card">
          <span className="sl-label">
            <Wind size={13} /> Kecepatan Angin
          </span>
          <strong>{windMs !== null ? `${windMs} m/s` : "—"}</strong>
          <small>
            {snap.freqHz !== null
              ? `${snap.freqHz.toFixed(2)} Hz · ${snap.pulses ?? "0"} pulsa`
              : "Cup Anemometer"}
          </small>
        </div>

        <div className="serial-live-card">
          <span className="sl-label">
            <Compass size={13} /> Arah Angin
          </span>
          <strong>
            {compass
              ? `${compass.normalizedDegrees.toFixed(0)}° ${compass.code}`
              : "—"}
          </strong>
          <small>
            {compass
              ? `${compass.labelId}${snap.windCode ? ` (*${snap.windCode})` : ""}`
              : "Wind Vane UART1"}
          </small>
        </div>

        <div className="serial-live-card">
          <span className="sl-label">
            <Sun size={13} /> Radiasi UV
          </span>
          <strong>{uvIndexEst !== null ? `UV ${uvIndexEst}` : "—"}</strong>
          <small>
            {snap.uvVolt !== null
              ? `${snap.uvVolt.toFixed(3)} V (ADC ${snap.uvRaw ?? "0"})`
              : "GUVA-S12SD"}
          </small>
        </div>

        <div className="serial-live-card">
          <span className="sl-label">
            <Satellite size={13} /> GPS NEO-M8N
          </span>
          <strong>{snap.gpsStatus ?? "—"}</strong>
          <small>
            {snap.gpsSat !== null ? `${snap.gpsSat} satelit` : "UART2 9600"}
          </small>
        </div>

        <div className="serial-live-card serial-live-api">
          <span className="sl-label">
            <Radio size={13} /> Status Kirim API
          </span>
          <strong>{snap.lastApi ?? (connected ? "Menunggu…" : "—")}</strong>
          <small>{snap.updatedAt ? `Terakhir ${snap.updatedAt}` : "HTTPS Telemetry"}</small>
        </div>
      </div>

      {/* Clean Line-Buffered Color-Coded Serial Output */}
      <div className="serial-output serial-output-clean" ref={outRef}>
        {entries.length === 0 ? (
          <div className="serial-placeholder">
            Menunggu koneksi serial… Hubungkan ESP32 melalui USB dan izinkan akses port.
          </div>
        ) : (
          entries.map((entry) => (
            <div key={entry.id} className={`serial-line tone-${entry.tone}`}>
              <span className="serial-ts">{entry.time}</span>
              <span className="serial-txt">{entry.text}</span>
            </div>
          ))
        )}
      </div>

      {error && <p className="serial-error">{error}</p>}
      <small>
        Catatan: browser meminta izin port USB. Tutup Serial Monitor Arduino IDE
        sebelum menghubungkan dari browser.
      </small>
    </section>
  );
}
