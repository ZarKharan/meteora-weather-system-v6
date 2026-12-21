"use client";

import { useState } from "react";
import { CloudSun, ExternalLink, RefreshCw } from "lucide-react";

interface BmkgForecastRow {
  local_datetime?: string;
  datetime?: string;
  utc_datetime?: string;
  weather_desc?: string;
  weather_desc_en?: string;
  weather?: string;
  t?: number;
  hu?: number;
  ws?: number;
}

export default function BMKGReference() {
  const [adm4, setAdm4] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{
    fetchedAt: string;
    data?: { data?: Array<{ cuaca?: BmkgForecastRow[][] }>; prakiraan?: BmkgForecastRow[] };
  } | null>(null);
  const [error, setError] = useState("");

  async function load(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const r = await fetch(`/api/bmkg?adm4=${encodeURIComponent(adm4.trim())}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Gagal mengambil data BMKG");
      setResult(j);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan");
    } finally {
      setBusy(false);
    }
  }

  const root = result?.data;
  const groups = root?.data || root?.prakiraan || [];
  const flatten: BmkgForecastRow[] = Array.isArray(groups)
    ? groups.flatMap((g) => {
        if (g && typeof g === "object" && "cuaca" in g && Array.isArray(g.cuaca)) {
          return g.cuaca.flat();
        }
        return Array.isArray(g) ? g : [g as BmkgForecastRow];
      })
    : [];
  const rows = flatten.slice(0, 6);

  return (
    <section className="m-panel m-bmkg-panel">
      <div className="m-panel-head">
        <div>
          <h2>Referensi Prakiraan BMKG</h2>
          <p>Bandingkan pengukuran METEORA dengan prakiraan resmi wilayah</p>
        </div>
        <CloudSun size={18} />
      </div>

      <form className="m-bmkg-form" onSubmit={load}>
        <label className="m-bmkg-label">
          <span>Kode wilayah desa/kelurahan ADM4</span>
          <div className="m-bmkg-input-row">
            <input
              value={adm4}
              onChange={(e) => setAdm4(e.target.value)}
              placeholder="Contoh: 33.02.XX.XXXX"
              pattern="\d{2}\.\d{2}\.\d{2}\.\d{4}"
              required
            />
            <button
              type="submit"
              className="m-btn m-btn-primary m-bmkg-btn"
              disabled={busy}
            >
              {busy ? (
                <RefreshCw className="spin" size={14} />
              ) : (
                <CloudSun size={14} />
              )}
              <span>Ambil Data BMKG</span>
            </button>
          </div>
        </label>
      </form>

      {error && <div className="m-bmkg-error">{error}</div>}

      {result && (
        <div className="m-bmkg-results">
          <div className="m-bmkg-meta">
            <strong>Data resmi BMKG</strong>
            <small>
              Diambil {new Date(result.fetchedAt).toLocaleString("id-ID")}
            </small>
          </div>
          {rows.length > 0 ? (
            <div className="m-bmkg-row-list">
              {rows.map((r, i) => (
                <article key={i} className="m-bmkg-row-card">
                  <b>
                    {r.local_datetime ||
                      r.datetime ||
                      r.utc_datetime ||
                      `Prakiraan ${i + 1}`}
                  </b>
                  <span>
                    {r.weather_desc ||
                      r.weather_desc_en ||
                      r.weather ||
                      "Kondisi tidak tersedia"}
                  </span>
                  <strong>
                    {r.t != null ? `${r.t} °C` : "—"} ·{" "}
                    {r.hu != null ? `${r.hu}% RH` : "—"} ·{" "}
                    {r.ws != null ? `${r.ws} km/jam` : "—"}
                  </strong>
                </article>
              ))}
            </div>
          ) : (
            <pre className="m-bmkg-raw">
              {JSON.stringify(root, null, 2).slice(0, 1800)}
            </pre>
          )}
        </div>
      )}

      <p className="m-bmkg-attribution">
        Sumber:{" "}
        <a
          href="https://data.bmkg.go.id/prakiraan-cuaca/"
          target="_blank"
          rel="noreferrer"
        >
          BMKG · Data Prakiraan Cuaca Terbuka <ExternalLink size={11} />
        </a>
      </p>
    </section>
  );
}
