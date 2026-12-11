"use client";

import { Compass } from "lucide-react";
import {
  EMPTY_MESSAGES,
  WIND_DIRECTION_CONVENTION,
} from "@/lib/telemetry/constants";
import {
  degreesToCompass16,
  formatTimestamp,
  isFiniteNumber,
} from "@/lib/telemetry/utils";

interface WindCompassProps {
  online: boolean;
  degrees: number | null | undefined;
  windSpeed?: number | null;
  windVaneRaw?: number | null;
  updatedAt?: string | null;
  lastDegrees?: number | null;
  lastDegreesAt?: string | null;
  lastWindSpeedText?: string | null;
  lastWindSpeedAt?: string | null;
  circularMeanDeg?: number | null;
}

const MAJOR_LABELS = [
  { label: "N", angle: 0, primary: true },
  { label: "NE", angle: 45, primary: false },
  { label: "E", angle: 90, primary: true },
  { label: "SE", angle: 135, primary: false },
  { label: "S", angle: 180, primary: true },
  { label: "SW", angle: 225, primary: false },
  { label: "W", angle: 270, primary: true },
  { label: "NW", angle: 315, primary: false },
];

export default function WindCompass({
  online,
  degrees,
  windSpeed,
  windVaneRaw,
  updatedAt,
  lastDegrees,
  lastDegreesAt,
  lastWindSpeedText,
  lastWindSpeedAt,
  circularMeanDeg,
}: WindCompassProps) {
  const info = online ? degreesToCompass16(degrees) : null;
  const lastInfo = degreesToCompass16(lastDegrees ?? degrees);
  const meanInfo = degreesToCompass16(circularMeanDeg);

  return (
    <div className="m-compass-card">
      <div className="m-compass-visual">
        <svg
          viewBox="0 0 220 220"
          className="m-compass-svg"
          role="img"
          aria-label={
            !online
              ? "Kompas arah angin — perangkat offline (0 derajat)"
              : info
              ? `Kompas arah angin ${info.normalizedDegrees.toFixed(0)} derajat (${info.code} - ${info.labelId})`
              : "Kompas arah angin — data sensor tidak tersedia"
          }
        >
          <circle
            cx="110"
            cy="110"
            r="98"
            fill="var(--m-surface-2)"
            stroke="var(--m-border-strong)"
            strokeWidth="1.5"
          />
          <circle
            cx="110"
            cy="110"
            r="74"
            fill="none"
            stroke="var(--m-border)"
            strokeWidth="1"
            strokeDasharray="3 3"
          />

          {Array.from({ length: 16 }, (_, idx) => {
            const angle = idx * 22.5;
            const isMajor = idx % 2 === 0;
            const rad = ((angle - 90) * Math.PI) / 180;
            const rOuter = 94;
            const rInner = isMajor ? 84 : 89;
            return (
              <line
                key={angle}
                x1={110 + rInner * Math.cos(rad)}
                y1={110 + rInner * Math.sin(rad)}
                x2={110 + rOuter * Math.cos(rad)}
                y2={110 + rOuter * Math.sin(rad)}
                stroke={
                  isMajor ? "var(--m-text-muted)" : "var(--m-border-strong)"
                }
                strokeWidth={isMajor ? 1.5 : 1}
              />
            );
          })}

          {MAJOR_LABELS.map((item) => {
            const rad = ((item.angle - 90) * Math.PI) / 180;
            const rText = 64;
            const x = 110 + rText * Math.cos(rad);
            const y = 110 + rText * Math.sin(rad);
            return (
              <text
                key={item.label}
                x={x}
                y={y}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={item.primary ? "12" : "9.5"}
                fontWeight={item.primary ? "700" : "600"}
                fill={
                  item.label === "N"
                    ? "#0f5132"
                    : item.primary
                    ? "var(--m-text)"
                    : "var(--m-text-muted)"
                }
              >
                {item.label}
              </text>
            );
          })}

          {online && info ? (
            <g transform={`rotate(${info.normalizedDegrees} 110 110)`}>
              <polygon
                points="110,32 103,110 117,110"
                fill="#146c43"
                stroke="#0f5132"
                strokeWidth="0.75"
              />
              <polygon
                points="110,162 105,110 115,110"
                fill="var(--m-border-strong)"
              />
              <circle
                cx="110"
                cy="110"
                r="6"
                fill="var(--m-surface)"
                stroke="#146c43"
                strokeWidth="2.5"
              />
            </g>
          ) : (
            <g>
              <circle
                cx="110"
                cy="110"
                r="5"
                fill="var(--m-surface)"
                stroke="var(--m-border-strong)"
                strokeWidth="2"
              />
              <text
                x="110"
                y="134"
                textAnchor="middle"
                fontSize="10"
                fill="var(--m-text-muted)"
              >
                {online ? "No signal" : "Offline (0°)"}
              </text>
            </g>
          )}
        </svg>
      </div>

      <div className="m-compass-details">
        <div className="m-compass-heading">
          <Compass size={16} />
          <span>Wind Vane · 16-Point Compass</span>
        </div>

        {!online ? (
          <div className="m-empty-inline">
            <div className="m-compass-readout">
              <strong className="m-na">0°</strong>
              <span className="m-offline-tag">OFFLINE</span>
            </div>
            <p>
              {lastInfo
                ? `Riwayat terakhir: ${lastInfo.normalizedDegrees.toFixed(0)}° ${lastInfo.code} (${lastInfo.labelId}) · ${formatTimestamp(lastDegreesAt ?? updatedAt)}`
                : `Riwayat terakhir: Belum ada data arah angin`}
            </p>
          </div>
        ) : info ? (
          <>
            <div className="m-compass-readout">
              <strong>{info.normalizedDegrees.toFixed(0)}°</strong>
              <span className="m-compass-code">{info.code}</span>
              <span className="m-compass-name">{info.labelId}</span>
            </div>
            <p className="m-compass-sub">
              {info.normalizedDegrees.toFixed(1)}° → {info.code} ({info.labelId}{" "}
              / {info.labelEn})
            </p>
          </>
        ) : (
          <div className="m-empty-inline">
            <strong>—</strong>
            <p>{EMPTY_MESSAGES.sensorUnavailable}</p>
          </div>
        )}

        <dl className="m-tech-list">
          <div>
            <dt>Kecepatan saat ini</dt>
            <dd>
              {!online
                ? "0.00 m/s (Offline)"
                : isFiniteNumber(windSpeed)
                ? `${windSpeed.toFixed(2)} m/s`
                : "—"}
            </dd>
          </div>
          <div>
            <dt>Rata-rata melingkar (periode)</dt>
            <dd>
              {meanInfo
                ? `${meanInfo.normalizedDegrees.toFixed(0)}° (${meanInfo.code} · ${meanInfo.labelId})`
                : "—"}
            </dd>
          </div>
          <div>
            <dt>Wind Vane Raw ADC</dt>
            <dd>
              {!online
                ? "0 (Offline)"
                : isFiniteNumber(windVaneRaw)
                ? `${windVaneRaw}`
                : "—"}
            </dd>
          </div>
          <div>
            <dt>Riwayat angin terakhir</dt>
            <dd>
              {lastWindSpeedText
                ? `${lastWindSpeedText} · ${formatTimestamp(lastWindSpeedAt ?? updatedAt)}`
                : formatTimestamp(updatedAt)}
            </dd>
          </div>
        </dl>

        <p className="m-convention-note">{WIND_DIRECTION_CONVENTION}</p>
      </div>
    </div>
  );
}
