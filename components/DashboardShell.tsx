"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  BookOpen,
  Cable,
  ChartNoAxesCombined,
  CloudSunRain,
  Cpu,
  Database,
  FileText,
  Globe,
  GraduationCap,
  LogOut,
  MapPin,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  Settings,
  Users,
  X,
} from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import { BatteryTopbarPill } from "@/components/BatteryIndicator";
import WifiControlPopover from "@/components/WifiControlPopover";
import FloatingAIAssistant, {
  dispatchOpenFloatingAi,
} from "@/components/FloatingAIAssistant";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { isAdminAccount } from "@/lib/auth/roles";
import { useLang } from "@/lib/i18n/useLang";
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
  const router = useRouter();
  const { lang, setLang } = useLang();
  const [collapsed, setCollapsed] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeHash, setActiveHash] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [orbState, setOrbState] = useState<{
    visible: boolean;
    label: string;
    top: number;
    left: number;
  }>({ visible: false, label: "", top: 0, left: 0 });

  useEffect(() => {
    const syncHash = () => setActiveHash(window.location.hash || "");
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, [pathname]);

  useEffect(() => {
    let alive = true;
    createBrowserSupabase()
      .auth.getUser()
      .then(({ data }) => {
        if (!alive || !data.user) return;
        const username =
          typeof data.user.user_metadata?.username === "string"
            ? data.user.user_metadata.username
            : "";
        setIsAdmin(isAdminAccount({ username, email: data.user.email }));
      })
      .catch(() => {
        // default false
      });
    return () => {
      alive = false;
    };
  }, []);

  function moveOrb(label: string, el: HTMLElement) {
    if (!collapsed || (typeof window !== "undefined" && window.innerWidth <= 820)) return;
    const rect = el.getBoundingClientRect();
    setOrbState({
      visible: true,
      label,
      top: rect.top + rect.height / 2,
      left: rect.left + rect.width / 2,
    });
  }

  function hideOrb() {
    setOrbState((prev) => (prev.visible ? { ...prev, visible: false } : prev));
  }

  function navigateTo(href: string) {
    setMobileOpen(false);
    hideOrb();
    const hashIdx = href.indexOf("#");
    const targetPath = hashIdx >= 0 ? href.slice(0, hashIdx) : href;
    const targetHash = hashIdx >= 0 ? href.slice(hashIdx) : "";
    setActiveHash(targetHash);
    if (targetPath === pathname) {
      if (targetHash) {
        window.history.replaceState(null, "", href);
        const el = document.getElementById(targetHash.slice(1));
        el?.scrollIntoView({ behavior: "smooth", block: "start" });
      } else {
        window.history.replaceState(null, "", targetPath);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      return;
    }
    router.push(href);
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
  const isOverviewActive = isDashboardRoot && activeHash !== "#forecast";
  const isForecastActive = isDashboardRoot && activeHash === "#forecast";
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

      <aside
        className={`m-sidebar ${mobileOpen ? "mobile-open" : ""}`}
        onMouseLeave={hideOrb}
      >
        <div className="m-sidebar-head">
          <button
            type="button"
            className="m-brand m-brand-btn"
            onClick={() => navigateTo("/dashboard")}
            onMouseEnter={(e) => moveOrb("METEORA", e.currentTarget)}
          >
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
          </button>
          <button
            type="button"
            className="m-icon-btn m-sidebar-edge-toggle"
            onClick={() => {
              hideOrb();
              setCollapsed((c) => !c);
            }}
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
          onScroll={hideOrb}
        >
          <span className="m-nav-group">WEATHER INTELLIGENCE</span>
          <button
            type="button"
            className={`m-nav-link m-rail-btn ${isOverviewActive ? "active" : ""}`}
            onMouseEnter={(e) => moveOrb("Overview", e.currentTarget)}
            onClick={() => navigateTo("/dashboard")}
          >
            <Activity size={17} />
            <span>Overview</span>
          </button>
          <button
            type="button"
            className={`m-nav-link m-rail-btn ${pathname === "/dashboard/charts" ? "active" : ""}`}
            onMouseEnter={(e) => moveOrb(lang === "en" ? "Charts & Trends" : "Grafik & Tren", e.currentTarget)}
            onClick={() => navigateTo("/dashboard/charts")}
          >
            <ChartNoAxesCombined size={17} />
            <span>{lang === "en" ? "Charts & Trends" : "Grafik & Tren"}</span>
          </button>
          <button
            type="button"
            className={`m-nav-link m-rail-btn ${isForecastActive ? "active" : ""}`}
            onMouseEnter={(e) => moveOrb("Weather Forecast", e.currentTarget)}
            onClick={() => navigateTo("/dashboard#forecast")}
          >
            <CloudSunRain size={17} />
            <span>Weather Forecast</span>
          </button>
          <button
            type="button"
            className={`m-nav-link m-rail-btn ${pathname === "/dashboard/maps" ? "active" : ""}`}
            onMouseEnter={(e) => moveOrb("Geospatial GPS", e.currentTarget)}
            onClick={() => navigateTo("/dashboard/maps")}
          >
            <MapPin size={17} />
            <span>Geospatial GPS</span>
          </button>

          <span className="m-nav-group">AI & ANALITIK</span>
          <button
            type="button"
            className="m-nav-link m-rail-btn m-nav-action-btn"
            onMouseEnter={(e) => moveOrb("AI Data Assistant", e.currentTarget)}
            onClick={() => {
              setMobileOpen(false);
              hideOrb();
              dispatchOpenFloatingAi("data");
            }}
          >
            <Database size={17} />
            <span>AI Data Assistant</span>
          </button>
          <button
            type="button"
            className={`m-nav-link m-rail-btn ${pathname === "/dashboard/reports" ? "active" : ""}`}
            onMouseEnter={(e) => moveOrb("Reports", e.currentTarget)}
            onClick={() => navigateTo("/dashboard/reports")}
          >
            <FileText size={17} />
            <span>Reports</span>
          </button>

          <span className="m-nav-group">{lang === "en" ? "DEVICES & TEAM" : "PERANGKAT & TIM"}</span>
          <button
            type="button"
            className={`m-nav-link m-rail-btn ${pathname === "/dashboard/devices" ? "active" : ""}`}
            onMouseEnter={(e) => moveOrb(lang === "en" ? "Devices" : "Daftar Perangkat", e.currentTarget)}
            onClick={() => navigateTo("/dashboard/devices")}
          >
            <Radio size={17} />
            <span>{lang === "en" ? "Devices" : "Daftar Perangkat"}</span>
          </button>
          <button
            type="button"
            className={`m-nav-link m-rail-btn ${pathname === "/dashboard/equipment" ? "active" : ""}`}
            onMouseEnter={(e) => moveOrb(lang === "en" ? "Hardware & Sensors" : "Perangkat & Sensor", e.currentTarget)}
            onClick={() => navigateTo("/dashboard/equipment")}
          >
            <Cpu size={17} />
            <span>{lang === "en" ? "Hardware & Sensors" : "Perangkat & Sensor"}</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              className={`m-nav-link m-rail-btn ${pathname === "/dashboard/integration" ? "active" : ""}`}
              onMouseEnter={(e) => moveOrb(lang === "en" ? "ESP32 Integration" : "Integrasi ESP32", e.currentTarget)}
              onClick={() => navigateTo("/dashboard/integration")}
            >
              <Cable size={17} />
              <span>{lang === "en" ? "ESP32 Integration" : "Integrasi ESP32"}</span>
            </button>
          )}
          <button
            type="button"
            className={`m-nav-link m-rail-btn ${pathname === "/dashboard/team" ? "active" : ""}`}
            onMouseEnter={(e) => moveOrb("Our Team (Group 5)", e.currentTarget)}
            onClick={() => navigateTo("/dashboard/team")}
          >
            <GraduationCap size={17} />
            <span>Our Team (Group 5)</span>
          </button>
          <button
            type="button"
            className={`m-nav-link m-rail-btn ${pathname === "/dashboard/users" ? "active" : ""}`}
            onMouseEnter={(e) => moveOrb(lang === "en" ? "Users" : "Pengguna", e.currentTarget)}
            onClick={() => navigateTo("/dashboard/users")}
          >
            <Users size={17} />
            <span>{lang === "en" ? "Users" : "Pengguna"}</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              className={`m-nav-link m-rail-btn ${pathname === "/dashboard/settings" ? "active" : ""}`}
              onMouseEnter={(e) => moveOrb(lang === "en" ? "Settings" : "Pengaturan", e.currentTarget)}
              onClick={() => navigateTo("/dashboard/settings")}
            >
              <Settings size={17} />
              <span>{lang === "en" ? "Settings" : "Pengaturan"}</span>
            </button>
          )}
          <button
            type="button"
            className="m-nav-link m-rail-btn"
            onMouseEnter={(e) => moveOrb(lang === "en" ? "User Manual" : "Buku Panduan", e.currentTarget)}
            onClick={() => {
              hideOrb();
              window.open("/manual-penggunaan.pdf", "_blank", "noopener,noreferrer");
            }}
          >
            <BookOpen size={17} />
            <span>{lang === "en" ? "User Manual" : "Buku Panduan"}</span>
          </button>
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
            onMouseEnter={(e) => moveOrb("Keluar", e.currentTarget)}
            className="m-nav-link m-rail-btn m-logout-btn"
          >
            <LogOut size={17} />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Single Smoothly-Gliding Liquid Circle + Merged Name Pill Follower */}
      {collapsed && (
        <div
          className={`m-liquid-follower ${orbState.visible ? "is-visible" : ""}`}
          style={{
            transform: `translate3d(${orbState.left - 23}px, ${orbState.top - 23}px, 0)`,
          }}
          aria-hidden="true"
        >
          <span className="m-liquid-circle" />
          <span className="m-liquid-bridge" />
          <span className="m-liquid-pill">{orbState.label}</span>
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
                <WifiControlPopover
                  deviceId={deviceId}
                  online={online}
                  wifiConnected={deviceStatus.wifiConnected}
                  wifiSsid={deviceStatus.wifiSsid}
                  wifiRssi={deviceStatus.wifiRssi}
                  isAdmin={isAdmin}
                />
                <BatteryTopbarPill
                  online={online || Boolean(deviceStatus.wifiDisconnected)}
                  batteryAvailable={deviceStatus.batteryAvailable}
                  voltage={deviceStatus.batteryVoltage}
                />
                <span
                  className={`m-live-pill ${
                    online
                      ? "is-live"
                      : deviceStatus.wifiDisconnected
                      ? "is-disconnected"
                      : "is-offline"
                  }`}
                  title="Sinkronisasi otomatis Supabase Realtime"
                >
                  <i className="m-live-pill-dot" />
                  <span>
                    {online
                      ? "Live"
                      : deviceStatus.wifiDisconnected
                      ? "Disconnect"
                      : "Offline"}
                  </span>
                </span>
              </>
            )}
            {actions}
            <button
              type="button"
              className="m-lang-toggle m-lang-topbar"
              onClick={() => setLang(lang === "id" ? "en" : "id")}
              title={lang === "id" ? "Switch to English" : "Ganti ke Bahasa Indonesia"}
            >
              <Globe size={12} />
              <span className={lang === "id" ? "active" : ""}>ID</span>
              <i>/</i>
              <span className={lang === "en" ? "active" : ""}>EN</span>
            </button>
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
