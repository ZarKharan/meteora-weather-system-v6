"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Cable,
  CheckCircle2,
  Copy,
  Cpu,
  Database,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import DashboardShell from "@/components/DashboardShell";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { isAdminAccount } from "@/lib/auth/roles";
import { useTelemetry } from "@/lib/telemetry/useTelemetry";

const ENDPOINT = "/api/device/telemetry";

export default function IntegrationPage() {
  const { deviceStatus, settings } = useTelemetry({
    range: "1h",
    limit: 5,
    autoRefresh: false,
    redirectOnUnauth: true,
  });

  const [copied, setCopied] = useState("");
  const [token, setToken] = useState("YOUR_DEVICE_API_TOKEN");
  const [deviceId, setDeviceId] = useState(settings.deviceId || "meteora-esp32-01");
  const [roleChecked, setRoleChecked] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    let alive = true;
    createBrowserSupabase()
      .auth.getUser()
      .then(({ data }) => {
        if (!alive || !data.user) return;
        const uname =
          typeof data.user.user_metadata?.username === "string"
            ? data.user.user_metadata.username
            : "";
        setIsAdmin(isAdminAccount({ username: uname, email: data.user.email }));
        setRoleChecked(true);
      })
      .catch(() => {
        if (alive) setRoleChecked(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  if (roleChecked && !isAdmin) {
    return (
      <DashboardShell
        title="Integrasi ESP32"
        subtitle="Halaman konfigurasi endpoint & token perangkat hanya tersedia untuk Administrator."
        deviceStatus={deviceStatus}
      >
        <section className="m-panel" style={{ padding: 28, textAlign: "center" }}>
          <ShieldCheck size={32} style={{ margin: "0 auto 12px", opacity: 0.7 }} />
          <h3 style={{ margin: "0 0 8px" }}>Akses Khusus Administrator</h3>
          <p style={{ margin: "0 0 18px", opacity: 0.78 }}>
            Konfigurasi API & integrasi perangkat keras dibatasi khusus untuk Administrator METEORA.
          </p>
          <Link href="/dashboard" className="m-btn m-btn-primary">
            Kembali ke Dashboard
          </Link>
        </section>
      </DashboardShell>
    );
  }

  const sampleDataPayload = {
    device_id: deviceId,
    event_type: "data",
    wifi_connected: true,
    device_on: true,
    temperature: 28.4,
    humidity: 72.5,
    wind_speed: 2.35,
    wind_direction: 135,
    wind_vane_raw: 1840,
    anemometer_pulses: 12,
    anemometer_frequency: 2.4,
    uv_index: null,
    uv_raw: 412,
    uv_voltage: 0.332,
    uv_calibrated: false,
    gps_fix: true,
    satellites: 7,
    latitude: -7.42412,
    longitude: 109.23915,
  };

  const sampleHeartbeatPayload = {
    device_id: deviceId,
    event_type: "heartbeat",
    wifi_connected: true,
    device_on: true,
  };

  async function copy(label: string, value: string) {
    await navigator.clipboard.writeText(value);
    setCopied(label);
    window.setTimeout(() => setCopied(""), 1800);
  }

  const dataJson = JSON.stringify(sampleDataPayload, null, 2);
  const heartbeatJson = JSON.stringify(sampleHeartbeatPayload, null, 2);
  const curlCommand = `curl -X POST https://YOUR_DOMAIN${ENDPOINT} \\\n  -H "Content-Type: application/json" \\\n  -H "x-device-token: ${token}" \\\n  -d '${JSON.stringify(sampleDataPayload)}'`;

  return (
    <DashboardShell
      title="Integrasi Perangkat ESP32"
      subtitle="Konfigurasi REST API, autentikasi token perangkat, format payload telemetry, dan skema Supabase."
      deviceStatus={deviceStatus}
    >
      <div className="integration-steps">
        <article>
          <Cpu />
          <b>1. ESP32 Dev Module</b>
          <small>
            Membaca SHT31, Wind Vane, Cup Anemometer, GUVA-S12SD, dan GPS
            NEO-M8N/M10 lalu mengirim JSON via Wi-Fi.
          </small>
        </article>
        <article>
          <Terminal />
          <b>2. Next.js Telemetry API</b>
          <small>
            Memvalidasi header <code>x-device-token</code>, tipe event (
            <code>data</code> / <code>heartbeat</code>), dan rentang numerik.
          </small>
        </article>
        <article>
          <Database />
          <b>3. Supabase PostgreSQL</b>
          <small>
            Menyimpan seluruh rekaman pada tabel{" "}
            <code>public.meteora_telemetry</code> dengan RLS aktif.
          </small>
        </article>
      </div>

      <section className="m-panel">
        <div className="m-panel-head">
          <div>
            <h2>Konfigurasi Contoh Request</h2>
            <p>
              Samakan Device ID dengan konfigurasi firmware dan token dengan
              environment variable <code>DEVICE_API_TOKEN</code> di server.
            </p>
          </div>
          <ShieldCheck size={18} />
        </div>
        <div className="report-filter-grid">
          <label>
            Device ID
            <input
              value={deviceId}
              onChange={(e) => setDeviceId(e.target.value)}
            />
          </label>
          <label>
            Device API Token (hanya untuk generator contoh cURL)
            <input value={token} onChange={(e) => setToken(e.target.value)} />
          </label>
        </div>
        <div className="m-alert m-alert-info" style={{ marginTop: 12 }}>
          Jangan publikasikan token asli pada repository publik. Simpan{" "}
          <code>SUPABASE_SERVICE_ROLE_KEY</code> dan{" "}
          <code>DEVICE_API_TOKEN</code> hanya pada server (tanpa prefix{" "}
          <code>NEXT_PUBLIC_</code>).
        </div>
      </section>

      <section className="m-panel">
        <div className="m-panel-head">
          <div>
            <h2>Endpoint API</h2>
            <p>Gunakan HTTPS pada domain deployment produksi.</p>
          </div>
          <Cable size={18} />
        </div>
        <div className="endpoint-row">
          <code>POST {ENDPOINT}</code>
          <button
            type="button"
            className="m-btn m-btn-secondary"
            onClick={() => void copy("post", ENDPOINT)}
          >
            <Copy size={14} /> {copied === "post" ? "Tersalin" : "Salin"}
          </button>
        </div>
        <div className="endpoint-row">
          <code>
            GET {ENDPOINT}?device_id={deviceId}&amp;range=24h&amp;limit=300
          </code>
          <button
            type="button"
            className="m-btn m-btn-secondary"
            onClick={() =>
              void copy(
                "get",
                `${ENDPOINT}?device_id=${deviceId}&range=24h&limit=300`
              )
            }
          >
            <Copy size={14} /> {copied === "get" ? "Tersalin" : "Salin"}
          </button>
        </div>
      </section>

      <div className="m-two-col">
        <section className="m-panel">
          <div className="m-panel-head">
            <div>
              <h2>Payload Event: data</h2>
              <p>
                Kirim <code>null</code> jika suatu sensor belum terbaca (jangan
                mengirim 0 sebagai pengganti null).
              </p>
            </div>
            <Terminal size={18} />
          </div>
          <pre className="integration-code">{dataJson}</pre>
          <button
            type="button"
            className="m-btn m-btn-secondary"
            onClick={() => void copy("data", dataJson)}
          >
            <Copy size={14} />{" "}
            {copied === "data" ? "Tersalin" : "Salin payload data"}
          </button>
        </section>

        <section className="m-panel">
          <div className="m-panel-head">
            <div>
              <h2>Payload Event: heartbeat</h2>
              <p>
                Kirim berkala (misal setiap 15–30 detik) untuk mempertahankan
                status perangkat Online dan Wi-Fi.
              </p>
            </div>
            <Terminal size={18} />
          </div>
          <pre className="integration-code">{heartbeatJson}</pre>
          <button
            type="button"
            className="m-btn m-btn-secondary"
            onClick={() => void copy("hb", heartbeatJson)}
          >
            <Copy size={14} />{" "}
            {copied === "hb" ? "Tersalin" : "Salin payload heartbeat"}
          </button>

          <div className="m-panel-head" style={{ marginTop: 20 }}>
            <div>
              <h2>Contoh Uji cURL</h2>
            </div>
          </div>
          <pre className="integration-code">{curlCommand}</pre>
          <button
            type="button"
            className="m-btn m-btn-secondary"
            onClick={() => void copy("curl", curlCommand)}
          >
            <Copy size={14} />{" "}
            {copied === "curl" ? "Tersalin" : "Salin perintah cURL"}
          </button>
        </section>
      </div>

      <section className="m-panel">
        <div className="m-panel-head">
          <div>
            <h2>Environment Variables Wajib</h2>
            <p>Konfigurasikan di `.env.local` (lokal) atau Vercel Settings.</p>
          </div>
          <CheckCircle2 size={18} />
        </div>
        <pre className="integration-code">{`NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=SERVER_ONLY_SECRET
DEVICE_API_TOKEN=LONG_RANDOM_DEVICE_TOKEN
AI_API_KEY=YOUR_PROVIDER_KEY
AI_BASE_URL=https://api.groq.com/openai/v1
AI_MODEL=llama-3.1-8b-instant`}</pre>
      </section>
    </DashboardShell>
  );
}
