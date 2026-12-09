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
  Compass,
  Cpu,
  FileText,
  LogOut,
  MapPin,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sun,
  Users,
  X,
} from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import { createBrowserSupabase } from "@/lib/supabase/client";
import type { DeviceStatusInfo } from "@/lib/telemetry/types";
import { DEFAULT_DEVICE_ID } from "@/lib/telemetry/constants";

interface DashboardShellProps {
  title: string;
  subtitle: string;
  actions?: ReactNode;
  deviceStatus?: DeviceStatusInfo;
  children: ReactNode;
}

export default function DashboardShell({
  title,
  subtitle,
  actions,
  deviceStatus,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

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
    ? "Belum ada data"
    : online
    ? "Perangkat Online"
    : "Perangkat Offline";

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
            <span className="m-brand-mark">
              <CloudSun size={20} />
            </span>
            <span className="m-brand-text">
              <strong>METEORA</strong>
              <small>AIoT Weather Station</small>
            </span>
          </Link>
          <button
            type="button"
            className="m-sidebar-close-mobile"
            onClick={() => setMobileOpen(false)}
            aria-label="Tutup menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="m-nav" aria-label="Navigasi Dashboard">
          <span className="m-nav-group">PEMANTAUAN</span>
          <Link
            href="/dashboard"
            className={`m-nav-link ${isDashboardRoot ? "active" : ""}`}
            onClick={() => setMobileOpen(false)}
          >
            <Activity size={17} />
            <span>Ringkasan</span>
          </Link>
          <Link
            href="/dashboard#angin"
            className="m-nav-link"
            onClick={() => setMobileOpen(false)}
          >
            <Compass size={17} />
            <span>Analisis Angin</span>
          </Link>
          <Link
            href="/dashboard#uv"
            className="m-nav-link"
            onClick={() => setMobileOpen(false)}
          >
            <Sun size={17} />
            <span>Radiasi UV</span>
          </Link>
          <Link
            href="/dashboard/maps"
            className={`m-nav-link ${pathname === "/dashboard/maps" ? "active" : ""}`}
            onClick={() => setMobileOpen(false)}
          >
            <MapPin size={17} />
            <span>Pemetaan GPS</span>
          </Link>

          <span className="m-nav-group">ANALITIK & LAPORAN</span>
          <Link
            href="/dashboard#historis"
            className="m-nav-link"
            onClick={() => setMobileOpen(false)}
          >
            <ChartNoAxesCombined size={17} />
            <span>Data Historis</span>
          </Link>
          <Link
            href="/dashboard/reports"
            className={`m-nav-link ${pathname === "/dashboard/reports" ? "active" : ""}`}
            onClick={() => setMobileOpen(false)}
          >
            <FileText size={17} />
            <span>Laporan</span>
          </Link>
          <Link
            href="/dashboard#ai"
            className="m-nav-link"
            onClick={() => setMobileOpen(false)}
          >
            <Bot size={17} />
            <span>Asisten AI</span>
          </Link>

          <span className="m-nav-group">PERANGKAT & SISTEM</span>
          <Link
            href="/dashboard/equipment"
            className={`m-nav-link ${pathname === "/dashboard/equipment" ? "active" : ""}`}
            onClick={() => setMobileOpen(false)}
          >
            <Cpu size={17} />
            <span>Perangkat & Sensor</span>
          </Link>
          <Link
            href="/dashboard/integration"
            className={`m-nav-link ${pathname === "/dashboard/integration" ? "active" : ""}`}
            onClick={() => setMobileOpen(false)}
          >
            <Cable size={17} />
            <span>Integrasi ESP32</span>
          </Link>
          <Link
            href="/dashboard/users"
            className={`m-nav-link ${pathname === "/dashboard/users" ? "active" : ""}`}
            onClick={() => setMobileOpen(false)}
          >
            <Users size={17} />
            <span>Pengguna</span>
          </Link>
          <Link
            href="/dashboard/settings"
            className={`m-nav-link ${pathname === "/dashboard/settings" ? "active" : ""}`}
            onClick={() => setMobileOpen(false)}
          >
            <Settings size={17} />
            <span>Pengaturan</span>
          </Link>
          <a
            href="/manual-penggunaan.pdf"
            target="_blank"
            rel="noreferrer"
            className="m-nav-link"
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
            className="m-nav-link m-logout-btn"
          >
            <LogOut size={17} />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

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
            <button
              type="button"
              className="m-icon-btn m-collapse-btn"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? "Tampilkan sidebar" : "Ciutkan sidebar"}
              title={collapsed ? "Tampilkan sidebar" : "Ciutkan sidebar"}
            >
              {collapsed ? (
                <PanelLeftOpen size={17} />
              ) : (
                <PanelLeftClose size={17} />
              )}
            </button>
            <div className="m-topbar-title">
              <h1>{title}</h1>
              <p>{subtitle}</p>
            </div>
          </div>

          <div className="m-topbar-actions">
            {actions}
            <ThemeToggle />
          </div>
        </header>

        <main className="m-content">{children}</main>
      </div>
    </div>
  );
}
