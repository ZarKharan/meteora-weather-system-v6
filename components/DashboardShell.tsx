"use client";

import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from "react";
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
  Search,
  Settings,
  Users,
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

type GlassTint = "ocean" | "emerald" | "indigo" | "merlot";

interface NavItem {
  id: string;
  label: string;
  href?: string;
  external?: boolean;
  aiTab?: "data" | "gemini";
  icon: ComponentType<{ size?: number }>;
  matchExact?: string;
  showLiveBadge?: boolean;
}

const NAV_SECTIONS: Array<{ group: string; items: NavItem[] }> = [
  {
    group: "WEATHER INTELLIGENCE",
    items: [
      { id: "overview", label: "Overview", href: "/dashboard", icon: Activity, matchExact: "/dashboard" },
      { id: "sensor", label: "Sensor Live", href: "/dashboard#sensor", icon: Activity, showLiveBadge: true },
      { id: "charts", label: "Grafik & Tren", href: "/dashboard/charts", icon: ChartNoAxesCombined, matchExact: "/dashboard/charts" },
      { id: "forecast", label: "Weather Forecast", href: "/dashboard#forecast", icon: CloudSunRain },
      { id: "maps", label: "Geospatial GPS", href: "/dashboard/maps", icon: MapPin, matchExact: "/dashboard/maps" },
    ],
  },
  {
    group: "AI & ANALITIK",
    items: [
      { id: "ai-data", label: "AI Data Assistant", aiTab: "data", icon: Database },
      { id: "ai-gemini", label: "Gemini Live Chat", aiTab: "gemini", icon: Bot },
      { id: "reports", label: "Reports", href: "/dashboard/reports", icon: FileText, matchExact: "/dashboard/reports" },
    ],
  },
  {
    group: "PERANGKAT & TIM",
    items: [
      { id: "equipment", label: "Perangkat & Sensor", href: "/dashboard/equipment", icon: Cpu, matchExact: "/dashboard/equipment" },
      { id: "integration", label: "Integrasi ESP32", href: "/dashboard/integration", icon: Cable, matchExact: "/dashboard/integration" },
      { id: "team", label: "Our Team (Group 5)", href: "/dashboard/team", icon: GraduationCap, matchExact: "/dashboard/team" },
      { id: "users", label: "Pengguna", href: "/dashboard/users", icon: Users, matchExact: "/dashboard/users" },
      { id: "settings", label: "Pengaturan", href: "/dashboard/settings", icon: Settings, matchExact: "/dashboard/settings" },
      { id: "manual", label: "Buku Panduan", href: "/manual-penggunaan.pdf", external: true, icon: BookOpen },
    ],
  },
];

const TINT_OPTIONS: Array<{ key: GlassTint; label: string; color: string }> = [
  { key: "ocean", label: "Ocean Blue", color: "#0ea5e9" },
  { key: "emerald", label: "Emerald", color: "#10b981" },
  { key: "indigo", label: "Midnight Indigo", color: "#6366f1" },
  { key: "merlot", label: "Merlot Glass", color: "#be123c" },
];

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
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [tint, setTint] = useState<GlassTint>("ocean");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("meteora-sidebar-tint") as GlassTint | null;
      if (saved && ["ocean", "emerald", "indigo", "merlot"].includes(saved)) {
        setTint(saved);
      }
    } catch {
      // ignore storage access issues
    }
  }, []);

  function selectTint(next: GlassTint) {
    setTint(next);
    try {
      window.localStorage.setItem("meteora-sidebar-tint", next);
    } catch {
      // ignore
    }
  }

  async function handleLogout() {
    try {
      await createBrowserSupabase().auth.signOut();
    } catch {
      // ignore signOut errors and redirect
    }
    window.location.href = "/login";
  }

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

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return NAV_SECTIONS;
    return NAV_SECTIONS.map((sec) => ({
      ...sec,
      items: sec.items.filter((it) => it.label.toLowerCase().includes(q)),
    })).filter((sec) => sec.items.length > 0);
  }, [query]);

  return (
    <div className={`m-shell v11-shell ${collapsed ? "is-collapsed" : ""}`}>
      {mobileOpen && (
        <button
          type="button"
          className="m-mobile-backdrop"
          aria-label="Tutup navigasi"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={`m-sidebar v11-glass ${mobileOpen ? "mobile-open" : ""}`}
        data-tint={tint}
      >
        <div className="m-sidebar-head v11-head">
          <Link href="/dashboard" className="m-brand">
            <span className="m-brand-mark v11-brand-bead">
              <CloudSun size={19} />
            </span>
            <span className="m-brand-text">
              <strong>METEORA V3</strong>
              <small>Weather Intelligence</small>
            </span>
          </Link>
          <button
            type="button"
            className="m-icon-btn m-sidebar-edge-toggle v11-toggle-bead"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Perbesar sidebar" : "Ciutkan ke rail"}
            title={collapsed ? "Perbesar sidebar" : "Ciutkan ke rail"}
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

        {/* Liquid-Glass Quick Search (hidden in 84px rail mode) */}
        <div className="v11-search-wrap">
          <Search size={14} className="v11-search-icon" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari menu…"
            aria-label="Cari menu navigasi"
          />
        </div>

        <nav className="m-nav v11-nav" aria-label="Navigasi Dashboard">
          {filteredSections.map((sec) => (
            <div key={sec.group} className="v11-nav-section">
              <span className="m-nav-group">{sec.group}</span>
              {sec.items.map((item) => {
                const Icon = item.icon;
                const isActive = item.matchExact ? pathname === item.matchExact : false;
                const badgeEl = item.showLiveBadge && deviceStatus ? (
                  <span className={`v11-bead-badge ${online ? "is-live" : ""}`}>
                    {online ? "Live" : "Off"}
                  </span>
                ) : null;

                if (item.aiTab) {
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className="m-nav-link v11-link m-nav-action-btn"
                      data-tooltip={item.label}
                      onClick={() => {
                        setMobileOpen(false);
                        dispatchOpenFloatingAi(item.aiTab!);
                      }}
                    >
                      <span className="v11-icon-bead">
                        <Icon size={17} />
                      </span>
                      <span className="v11-label">{item.label}</span>
                    </button>
                  );
                }

                if (item.external && item.href) {
                  return (
                    <a
                      key={item.id}
                      href={item.href}
                      target="_blank"
                      rel="noreferrer"
                      className="m-nav-link v11-link"
                      data-tooltip={item.label}
                    >
                      <span className="v11-icon-bead">
                        <Icon size={17} />
                      </span>
                      <span className="v11-label">{item.label}</span>
                    </a>
                  );
                }

                return (
                  <Link
                    key={item.id}
                    href={item.href || "/dashboard"}
                    className={`m-nav-link v11-link ${isActive ? "active" : ""}`}
                    data-tooltip={item.label}
                    onClick={() => setMobileOpen(false)}
                  >
                    <span className="v11-icon-bead">
                      <Icon size={17} />
                    </span>
                    <span className="v11-label">{item.label}</span>
                    {badgeEl}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="m-sidebar-footer v11-footer">
          {/* Signature Sidebar v11 Liquid-Glass Retint Dots */}
          <div className="v11-tint-row" role="group" aria-label="Pilih warna kaca sidebar">
            <span className="v11-tint-caption">Glass Tint</span>
            <div className="v11-tint-dots">
              {TINT_OPTIONS.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  className={`v11-tint-dot ${tint === t.key ? "is-selected" : ""}`}
                  style={{ background: t.color }}
                  onClick={() => selectTint(t.key)}
                  title={t.label}
                  aria-label={`Ubah warna kaca ke ${t.label}`}
                />
              ))}
            </div>
          </div>

          <div className="m-station-card v11-station-card">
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
            className="m-nav-link v11-link m-logout-btn"
            data-tooltip="Keluar"
          >
            <span className="v11-icon-bead">
              <LogOut size={17} />
            </span>
            <span className="v11-label">Keluar</span>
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
            <div className="m-topbar-title">
              <h1>{title}</h1>
              <p>{subtitle}</p>
            </div>
          </div>

          <div className="m-topbar-actions">
            {deviceStatus && (
              <>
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
