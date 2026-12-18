"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BookOpen,
  Bot,
  Cable,
  ChartNoAxesCombined,
  ChevronLeft,
  CloudSun,
  CloudSunRain,
  Cpu,
  Database,
  FileText,
  GraduationCap,
  LogOut,
  MapPin,
  Menu,
  Palette,
  Search,
  Settings,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import { BatteryTopbarPill } from "@/components/BatteryIndicator";
import FloatingAIAssistant, {
  dispatchOpenFloatingAi,
} from "@/components/FloatingAIAssistant";
import { createBrowserSupabase } from "@/lib/supabase/client";
import type { DeviceStatusInfo } from "@/lib/telemetry/types";
import { DEFAULT_DEVICE_ID } from "@/lib/telemetry/constants";

type GlassTintKey = "ocean" | "merlot" | "emerald" | "indigo" | "sunset";

interface TintTheme {
  key: GlassTintKey;
  label: string;
  hue: number;
  sat: number;
  swatch: string;
}

const TINT_THEMES: TintTheme[] = [
  { key: "ocean", label: "Ocean Blue", hue: 204, sat: 0.92, swatch: "#0ea5e9" },
  { key: "merlot", label: "Merlot", hue: 345, sat: 0.92, swatch: "#be123c" },
  { key: "emerald", label: "Emerald", hue: 158, sat: 0.85, swatch: "#10b981" },
  { key: "indigo", label: "Indigo", hue: 244, sat: 0.88, swatch: "#6366f1" },
  { key: "sunset", label: "Sunset", hue: 24, sat: 0.94, swatch: "#f97316" },
];

interface NavItem {
  id: string;
  label: string;
  href?: string;
  external?: boolean;
  aiTab?: "data" | "gemini";
  icon: LucideIcon;
  matchExact?: string;
  showLiveDot?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: "overview", label: "Overview", href: "/dashboard", icon: Activity, matchExact: "/dashboard", showLiveDot: true },
  { id: "charts", label: "Grafik & Tren", href: "/dashboard/charts", icon: ChartNoAxesCombined, matchExact: "/dashboard/charts" },
  { id: "forecast", label: "Forecast", href: "/dashboard#forecast", icon: CloudSunRain },
  { id: "maps", label: "Peta GPS", href: "/dashboard/maps", icon: MapPin, matchExact: "/dashboard/maps" },
  { id: "reports", label: "Reports", href: "/dashboard/reports", icon: FileText, matchExact: "/dashboard/reports" },
  { id: "equipment", label: "Perangkat", href: "/dashboard/equipment", icon: Cpu, matchExact: "/dashboard/equipment" },
  { id: "integration", label: "ESP32", href: "/dashboard/integration", icon: Cable, matchExact: "/dashboard/integration" },
  { id: "team", label: "Our Team", href: "/dashboard/team", icon: GraduationCap, matchExact: "/dashboard/team" },
  { id: "users", label: "Pengguna", href: "/dashboard/users", icon: Users, matchExact: "/dashboard/users" },
  { id: "settings", label: "Pengaturan", href: "/dashboard/settings", icon: Settings, matchExact: "/dashboard/settings" },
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
  const [expanded, setExpanded] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [tintKey, setTintKey] = useState<GlassTintKey>("ocean");
  const [tintMenuOpen, setTintMenuOpen] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const sidebarRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setDrawn(true));
    try {
      const saved = window.localStorage.getItem("meteora-sidebar-tint") as GlassTintKey | null;
      if (saved && TINT_THEMES.some((t) => t.key === saved)) {
        setTintKey(saved);
      }
    } catch {
      // ignore storage errors
    }
    return () => window.cancelAnimationFrame(id);
  }, []);

  const activeTheme = useMemo(
    () => TINT_THEMES.find((t) => t.key === tintKey) || TINT_THEMES[0],
    [tintKey]
  );

  function selectTint(next: GlassTintKey) {
    setTintKey(next);
    setTintMenuOpen(false);
    try {
      window.localStorage.setItem("meteora-sidebar-tint", next);
    } catch {
      // ignore
    }
  }

  function handlePointerMove(e: PointerEvent<HTMLElement>) {
    const el = sidebarRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    el.style.setProperty("--my", `${e.clientY - rect.top}px`);
  }

  function handlePointerLeave() {
    const el = sidebarRef.current;
    if (!el) return;
    el.style.setProperty("--mx", "-300px");
    el.style.setProperty("--my", "-300px");
  }

  async function handleLogout() {
    try {
      await createBrowserSupabase().auth.signOut();
    } catch {
      // ignore
    }
    window.location.href = "/login";
  }

  const deviceId = deviceStatus?.deviceId || DEFAULT_DEVICE_ID;
  const online = deviceStatus?.online ?? false;
  const hasTelemetry = deviceStatus?.hasAnyTelemetry ?? false;

  const statusText = !deviceStatus
    ? "Memeriksa..."
    : !hasTelemetry
    ? "Menunggu data"
    : online
    ? "Online"
    : "Offline";

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return NAV_ITEMS;
    return NAV_ITEMS.filter((it) => it.label.toLowerCase().includes(q));
  }, [query]);

  const activeSectionLabel = useMemo(() => {
    const found = NAV_ITEMS.find((it) => it.matchExact && pathname === it.matchExact);
    return (found?.label || "METEORA").toUpperCase();
  }, [pathname]);

  const sidebarStyle = {
    "--gs-h": String(activeTheme.hue),
    "--gs-s": String(activeTheme.sat),
  } as CSSProperties;

  return (
    <div className={`m-shell gs-shell ${!expanded ? "is-collapsed" : ""}`}>
      {mobileOpen && (
        <button
          type="button"
          className="m-mobile-backdrop"
          aria-label="Tutup navigasi"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar v11 Liquid-Glass Capsule + Right White Action Strip */}
      <aside
        ref={sidebarRef}
        style={sidebarStyle}
        data-expanded={expanded ? "true" : "false"}
        data-drawn={drawn ? "true" : "false"}
        className={`m-sidebar gs-sidebar ${mobileOpen ? "mobile-open" : ""}`}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      >
        {/* Pointer-tracking 1px specular rim + inner liquid glow + grain + draw sweep beam */}
        <span className="gs-rim" aria-hidden="true" />
        <span className="gs-glow" aria-hidden="true" />
        <span className="gs-grain" aria-hidden="true" />
        <span className="gs-drawline" aria-hidden="true" />

        <div className="gs-body">
          {/* Left Liquid-Glass Navigation Column */}
          <div className="gs-nav-col">
            <div className="gs-head">
              <button
                type="button"
                className="gs-logo-bead"
                onClick={() => setExpanded((v) => !v)}
                aria-label={expanded ? "Ciutkan sidebar" : "Buka sidebar"}
                title={expanded ? "Ciutkan ke rail 84px" : "Buka panel penuh"}
              >
                <CloudSun size={20} />
              </button>

              <div className="gs-brand-meta">
                <strong>METEORA V3</strong>
                <small>Weather Workspace</small>
              </div>

              <button
                type="button"
                className="gs-collapse-bead"
                onClick={() => setExpanded(false)}
                aria-label="Ciutkan sidebar"
                title="Ciutkan sidebar"
              >
                <ChevronLeft size={15} />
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

            {/* Frosted Search Pill */}
            <div className="gs-search">
              <Search size={14} className="gs-search-ic" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari menu..."
                aria-label="Cari menu"
              />
              <kbd className="gs-kbd">/</kbd>
            </div>

            {/* Glass-Bead Nav Items with Stretched White Active Fusion Tab */}
            <nav className="gs-list" aria-label="Navigasi Dashboard">
              {filteredItems.map((item, idx) => {
                const Icon = item.icon;
                const isActive = item.matchExact ? pathname === item.matchExact : false;
                return (
                  <Link
                    key={item.id}
                    href={item.href || "/dashboard"}
                    className={`gs-item ${isActive ? "is-active" : ""}`}
                    style={{ "--i": idx } as CSSProperties}
                    data-tooltip={item.label}
                    onClick={() => setMobileOpen(false)}
                  >
                    <span className="gs-item-ic">
                      <Icon size={17} />
                    </span>
                    <span className="gs-item-label">{item.label}</span>
                    {item.showLiveDot && deviceStatus && (
                      <span
                        className={`gs-pulse-dot ${online ? "is-online" : ""}`}
                        title={statusText}
                      />
                    )}
                  </Link>
                );
              })}
            </nav>

            {/* Footer: Station Pill + Tint Colour Popover + Logout */}
            <div className="gs-footer">
              {tintMenuOpen && (
                <div className="gs-tint-pop" role="dialog" aria-label="Pilih warna kaca">
                  <span className="gs-tint-title">Glass Colour</span>
                  <div className="gs-tint-dots">
                    {TINT_THEMES.map((t) => (
                      <button
                        key={t.key}
                        type="button"
                        className={`gs-tint-dot ${tintKey === t.key ? "is-selected" : ""}`}
                        style={{ background: t.swatch }}
                        onClick={() => selectTint(t.key)}
                        title={t.label}
                        aria-label={`Ubah warna kaca ke ${t.label}`}
                      />
                    ))}
                  </div>
                </div>
              )}

              <div className="gs-profile-row">
                <button
                  type="button"
                  className="gs-avatar-bead"
                  onClick={() => setTintMenuOpen((o) => !o)}
                  title="Ganti warna Liquid Glass"
                  aria-label="Ganti warna Liquid Glass"
                >
                  <Palette size={16} />
                  <i className={`gs-avatar-status ${online ? "is-online" : ""}`} />
                </button>
                <div className="gs-profile-meta">
                  <strong>{deviceId}</strong>
                  <small>{statusText} · {activeTheme.label}</small>
                </div>
                <button
                  type="button"
                  className="gs-logout-mini"
                  onClick={handleLogout}
                  title="Keluar"
                  aria-label="Keluar"
                >
                  <LogOut size={15} />
                </button>
              </div>
            </div>
          </div>

          {/* Right White Fused Action Strip (Sidebar v11 Signature!) */}
          <div className="gs-ctx" aria-label="Aksi cepat">
            <button
              type="button"
              className="gs-ctx-btn is-main"
              onClick={() => {
                setMobileOpen(false);
                dispatchOpenFloatingAi("gemini");
              }}
              title="Gemini Live Chat AI"
              aria-label="Buka Gemini Live Chat AI"
            >
              <Bot size={18} />
            </button>
            <button
              type="button"
              className="gs-ctx-btn"
              onClick={() => {
                setMobileOpen(false);
                dispatchOpenFloatingAi("data");
              }}
              title="AI Data Assistant"
              aria-label="Buka AI Data Assistant"
            >
              <Database size={17} />
            </button>
            <Link
              href="/dashboard/maps"
              className="gs-ctx-btn"
              title="Buka Peta GPS"
              aria-label="Buka Peta GPS"
            >
              <MapPin size={17} />
            </Link>
            <a
              href="/manual-penggunaan.pdf"
              target="_blank"
              rel="noreferrer"
              className="gs-ctx-btn"
              title="Buku Panduan PDF"
              aria-label="Buka Buku Panduan PDF"
            >
              <BookOpen size={17} />
            </a>

            <span className="gs-ctx-vertical" aria-hidden="true">
              {activeSectionLabel}
            </span>
          </div>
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
