"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BookOpen,
  Bot,
  Cable,
  ChartNoAxesCombined,
  CloudSun,
  CloudSunRain,
  Cpu,
  Database,
  FileText,
  GraduationCap,
  LogOut,
  MapPin,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Users,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import { BatteryTopbarPill } from "@/components/BatteryIndicator";
import FloatingAIAssistant, {
  dispatchOpenFloatingAi,
} from "@/components/FloatingAIAssistant";
import { createBrowserSupabase } from "@/lib/supabase/client";
import type { DeviceStatusInfo } from "@/lib/telemetry/types";
import { DEFAULT_DEVICE_ID } from "@/lib/telemetry/constants";

interface DashboardShellProps {
  title: string;
  subtitle: string;
  actions?: ReactNode;
  deviceStatus?: DeviceStatusInfo;
  aiTelemetryContext?: string;
  children: ReactNode;
}

export default function DashboardShell({
  title,
  subtitle,
  actions,
  deviceStatus,
  aiTelemetryContext,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [hoveredTip, setHoveredTip] = useState<{
    label: string;
    top: number;
    left: number;
  } | null>(null);

  function showTip(label: string, el: HTMLElement) {
    if (!collapsed) return;
    const rect = el.getBoundingClientRect();
    setHoveredTip({
      label,
      top: rect.top + rect.height / 2,
      left: rect.right + 12,
    });
  }

  function hideTip() {
    setHoveredTip(null);
  }

  async function handleLogout() {
    try {
      await createBrowserSupabase().auth.signOut();
    } catch {
      // ignore signOut errors and redirect
    }
    window.location.href = "/login";
  }

  const isDashboardRoot = pathname === "/dashboard";
  const deviceId = deviceStatus?.deviceId || DEFAULT_DEVICE_ID;
  const online = deviceStatus?.online ?? false;
  const hasTelemetry = deviceStatus?.hasAnyTelemetry ?? false;

  const statusText = !deviceStatus
    ? "Memeriksa status..."
    : !hasTelemetry
    ? "Meteora_1"
    : online
    ? "Meteora_1"
    : "Meteora_1 (Offline)";

  return (
    <div className={`m-shell ${collapsed ? "is-collapsed" : ""}`}>
      {mobileOpen && (
        <button
          type="button"
          className="m-mobile-backdrop"
          aria-label="Tutup navigasi"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside className={`m-sidebar ${mobileOpen ? "mobile-open" : ""}`}>
        <div className="m-sidebar-head">
          <Link href="/dashboard" className="m-brand">
            <img
              src="/icon.svg"
              alt="Logo METEORA"
              width={34}
              height={34}
              className="m-brand-svg-icon"
            />
            <span className="m-brand-text">
              <strong>METEORA</strong>
              <small>Weather Intelligence</small>
            </span>
          </Link>
          <button
            type="button"
            className="m-icon-btn m-sidebar-edge-toggle"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Perbesar sidebar" : "Perkecil sidebar"}
            title={collapsed ? "Perbesar sidebar" : "Perkecil sidebar"}
          >
            {collapsed ? (
              <PanelLeftOpen size={16} />
            ) : (
              <PanelLeftClose size={16} />
            )}
          </button>
          <button
            type="button"
            className="m-sidebar-close-mobile"
            onClick={() => setMobileOpen(false)}
            aria-label="Tutup menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav
          className="m-nav"
          aria-label="Navigasi Dashboard"
          onMouseLeave={hideTip}
          onScroll={hideTip}
        >
          <span className="m-nav-group">WEATHER INTELLIGENCE</span>
          <Link
            href="/dashboard"
            className={`m-nav-link m-ripple-nav ${isDashboardRoot ? "active" : ""}`}
            onMouseEnter={(e) => showTip("Overview", e.currentTarget)}
            onMouseLeave={hideTip}
            onClick={() => setMobileOpen(false)}
          >
            <Activity size={17} />
            <span>Overview</span>
          </Link>
          <Link
            href="/dashboard/charts"
            className={`m-nav-link m-ripple-nav ${pathname === "/dashboard/charts" ? "active" : ""}`}
            onMouseEnter={(e) => showTip("Grafik & Tren", e.currentTarget)}
            onMouseLeave={hideTip}
            onClick={() => setMobileOpen(false)}
          >
            <ChartNoAxesCombined size={17} />
            <span>Grafik & Tren</span>
          </Link>
          <Link
            href="/dashboard#forecast"
            className="m-nav-link m-ripple-nav"
            onMouseEnter={(e) => showTip("Weather Forecast", e.currentTarget)}
            onMouseLeave={hideTip}
            onClick={() => setMobileOpen(false)}
          >
            <CloudSunRain size={17} />
            <span>Weather Forecast</span>
          </Link>
          <Link
            href="/dashboard/maps"
            className={`m-nav-link m-ripple-nav ${pathname === "/dashboard/maps" ? "active" : ""}`}
            onMouseEnter={(e) => showTip("Geospatial GPS", e.currentTarget)}
            onMouseLeave={hideTip}
            onClick={() => setMobileOpen(false)}
          >
            <MapPin size={17} />
            <span>Geospatial GPS</span>
          </Link>

          <span className="m-nav-group">AI & ANALITIK</span>
          <button
            type="button"
            className="m-nav-link m-ripple-nav m-nav-action-btn"
            onMouseEnter={(e) => showTip("AI Data Assistant", e.currentTarget)}
            onMouseLeave={hideTip}
            onClick={() => {
              setMobileOpen(false);
              dispatchOpenFloatingAi("data");
            }}
          >
            <Database size={17} />
            <span>AI Data Assistant</span>
          </button>
          <button
            type="button"
            className="m-nav-link m-ripple-nav m-nav-action-btn"
            onMouseEnter={(e) => showTip("Gemini Live Chat", e.currentTarget)}
            onMouseLeave={hideTip}
            onClick={() => {
              setMobileOpen(false);
              dispatchOpenFloatingAi("gemini");
            }}
          >
            <Bot size={17} />
            <span>Gemini Live Chat</span>
          </button>
          <Link
            href="/dashboard/reports"
            className={`m-nav-link m-ripple-nav ${pathname === "/dashboard/reports" ? "active" : ""}`}
            onMouseEnter={(e) => showTip("Reports", e.currentTarget)}
            onMouseLeave={hideTip}
            onClick={() => setMobileOpen(false)}
          >
            <FileText size={17} />
            <span>Reports</span>
          </Link>

          <span className="m-nav-group">PERANGKAT & TIM</span>
          <Link
            href="/dashboard/equipment"
            className={`m-nav-link m-ripple-nav ${pathname === "/dashboard/equipment" ? "active" : ""}`}
            onMouseEnter={(e) => showTip("Perangkat & Sensor", e.currentTarget)}
            onMouseLeave={hideTip}
            onClick={() => setMobileOpen(false)}
          >
            <Cpu size={17} />
            <span>Perangkat & Sensor</span>
          </Link>
          <Link
            href="/dashboard/integration"
            className={`m-nav-link m-ripple-nav ${pathname === "/dashboard/integration" ? "active" : ""}`}
            onMouseEnter={(e) => showTip("Integrasi ESP32", e.currentTarget)}
            onMouseLeave={hideTip}
            onClick={() => setMobileOpen(false)}
          >
            <Cable size={17} />
            <span>Integrasi ESP32</span>
          </Link>
          <Link
            href="/dashboard/team"
            className={`m-nav-link m-ripple-nav ${pathname === "/dashboard/team" ? "active" : ""}`}
            onMouseEnter={(e) => showTip("Our Team (Group 5)", e.currentTarget)}
            onMouseLeave={hideTip}
            onClick={() => setMobileOpen(false)}
          >
            <GraduationCap size={17} />
            <span>Our Team (Group 5)</span>
          </Link>
          <Link
            href="/dashboard/users"
            className={`m-nav-link m-ripple-nav ${pathname === "/dashboard/users" ? "active" : ""}`}
            onMouseEnter={(e) => showTip("Pengguna", e.currentTarget)}
            onMouseLeave={hideTip}
            onClick={() => setMobileOpen(false)}
          >
            <Users size={17} />
            <span>Pengguna</span>
          </Link>
          <Link
            href="/dashboard/settings"
            className={`m-nav-link m-ripple-nav ${pathname === "/dashboard/settings" ? "active" : ""}`}
            onMouseEnter={(e) => showTip("Pengaturan", e.currentTarget)}
            onMouseLeave={hideTip}
            onClick={() => setMobileOpen(false)}
          >
            <Settings size={17} />
            <span>Pengaturan</span>
          </Link>
          <a
            href="/manual-penggunaan.pdf"
            target="_blank"
            rel="noreferrer"
            className="m-nav-link m-ripple-nav"
            onMouseEnter={(e) => showTip("Buku Panduan", e.currentTarget)}
            onMouseLeave={hideTip}
          >
            <BookOpen size={17} />
            <span>Buku Panduan</span>
          </a>
        </nav>

        <div className="m-sidebar-footer">
          <div className="m-station-card">
            <div className="m-station-row">
              <span
                className={`m-status-dot ${
                  !deviceStatus ? "neutral" : online ? "online" : "offline"
                }`}
              />
              <span className="m-station-label">{statusText}</span>
            </div>
            <strong>{deviceId}</strong>
            <small>ESP32 · Supabase Telemetry</small>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            onMouseEnter={(e) => showTip("Keluar", e.currentTarget)}
            onMouseLeave={hideTip}
            className="m-nav-link m-ripple-nav m-logout-btn"
          >
            <LogOut size={17} />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Lightweight Fixed Floating Name Popup when hovering Collapsed Icon Rail */}
      {collapsed && hoveredTip && (
        <div
          className="m-rail-tooltip"
          style={{ top: hoveredTip.top, left: hoveredTip.left }}
          role="tooltip"
        >
          {hoveredTip.label}
        </div>
      )}

      <div className="m-main">
        <header className="m-topbar">
          <div className="m-topbar-left">
            <button
              type="button"
              className="m-icon-btn m-mobile-menu-btn"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka menu navigasi"
            >
              <Menu size={18} />
            </button>
            <div className="m-topbar-title">
              <h1>{title}</h1>
              <p>{subtitle}</p>
            </div>
          </div>

          <div className="m-topbar-actions">
            {deviceStatus && (
              <>
                <span
                  className={`m-wifi-pill ${
                    online && deviceStatus.wifiConnected ? "is-on" : "is-off"
                  }`}
                  title={
                    online && deviceStatus.wifiConnected
                      ? `Wi-Fi: ${deviceStatus.wifiSsid || "Terhubung"}${
                          deviceStatus.wifiRssi !== null
                            ? ` (${deviceStatus.wifiRssi} dBm)`
                            : ""
                        }`
                      : "Wi-Fi tidak terhubung"
                  }
                >
                  {online && deviceStatus.wifiConnected ? (
                    <Wifi size={13} />
                  ) : (
                    <WifiOff size={13} />
                  )}
                  <span>
                    {online && deviceStatus.wifiConnected
                      ? deviceStatus.wifiSsid || "Wi-Fi"
                      : "Wi-Fi Off"}
                  </span>
                </span>
                <BatteryTopbarPill
                  online={online}
                  batteryAvailable={deviceStatus.batteryAvailable}
                  voltage={deviceStatus.batteryVoltage}
                />
                <span
                  className={`m-live-pill ${online ? "is-live" : "is-offline"}`}
                  title="Sinkronisasi otomatis Supabase Realtime"
                >
                  <i className="m-live-pill-dot" />
                  <span>{online ? "Live" : "Offline"}</span>
                </span>
              </>
            )}
            {actions}
            <ThemeToggle />
          </div>
        </header>

        <main className="m-content">{children}</main>
      </div>

      <FloatingAIAssistant
        deviceId={deviceId}
        telemetryContext={aiTelemetryContext}
      />
    </div>
  );
}
