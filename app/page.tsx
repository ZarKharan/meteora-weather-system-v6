"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  BookOpen,
  BrainCircuit,
  Building2,
  ChartNoAxesCombined,
  CloudSun,
  Globe,
  House,
  MapPinned,
  Menu,
  RadioTower,
  Satellite,
  ShieldCheck,
  Sprout,
  Thermometer,
  Trees,
  Wind,
  X,
} from "lucide-react";
import Meteora3DStation from "@/components/Meteora3DStation";
import { useLang } from "@/lib/i18n/useLang";

const CONTENT = {
  id: {
    nav: [
      ["Beranda", "#beranda"],
      ["Tentang", "#tentang"],
      ["Lokasi", "#lokasi"],
      ["Cara Kerja", "#cara-kerja"],
      ["Fitur", "#fitur"],
    ] as [string, string][],
    guide: "Panduan",
    loginBtn: "Masuk",
    eyebrow: "STASIUN CUACA PORTABEL BERBASIS AIoT",
    heroTitle1: "Stasiun Cuaca Portabel.",
    heroTitle2: "Memahami kondisi atmosfer.",
    heroDesc:
      "Monitoring real-time suhu udara, kelembapan, arah & kecepatan angin, serta radiasi UV berbasis ESP32 dengan klasifikasi cuaca adaptif dan peta geospasial interaktif.",
    ctaDashboard: "Masuk ke Dashboard",
    ctaExplore: "Kenali Sistem",
    trust: [
      "Data sensor terstruktur",
      "Berbasis GPS",
      "Telemetry real-time",
    ],
    heroBottomLeft: "01 / PLATFORM PENGAMATAN LINGKUNGAN",
    heroBottomRight: "PORTABEL · BATERAI ISI ULANG · REALTIME AIoT",
    ticker: [
      "MONITORING LINGKUNGAN",
      "GPS & PEMETAAN",
      "ANALISIS HISTORIS",
      "KLASIFIKASI BERBASIS DATA",
    ],
    aboutKicker: "TENTANG METEORA",
    aboutTitle1: "Lingkungan berubah.",
    aboutTitle2: "Data membantu kita memahami.",
    aboutP1:
      "METEORA adalah stasiun cuaca portabel yang menggabungkan pengukuran multi-sensor dan geolokasi untuk menyajikan informasi lingkungan secara ringkas dan presisi.",
    aboutP2:
      "Dirancang ringkas untuk dibawa ke berbagai titik pengamatan dengan baterai 2S Li-Ion isi ulang, mode hemat daya otomatis, serta penyimpanan offline LittleFS.",
    aboutLink: "Lihat cara kerja",
    visionTag: "VISI SISTEM",
    visionText:
      "Lebih dekat dengan kondisi nyata, lebih jelas dalam membaca data.",
    fieldKicker: "DIBAWA KE LAPANGAN",
    fieldKickerRight: "AREA PENGGUNAAN",
    fieldTitle1: "Satu perangkat.",
    fieldTitle2: "Beragam lingkungan.",
    fieldDesc:
      "METEORA dirancang untuk dibawa ke lokasi pengamatan yang berbeda. Pilih tempat yang aman, stabil, dan memberi ruang bagi sensor untuk membaca udara sekitar.",
    fieldLink: "Buka peta pengamatan",
    fieldNote:
      "Ilustrasi area penggunaan. Tempatkan alat di area terbuka dan aman; hindari hujan deras langsung apabila casing belum memiliki perlindungan cuaca penuh.",
    places: [
      {
        title: "Area persawahan",
        tag: "PERTANIAN",
        desc: "Amati perubahan suhu, kelembapan, dan angin di area terbuka yang mendukung kegiatan pertanian.",
        cls: "field-rice",
        img: "/images/field-rice.jpg",
        icon: Sprout,
      },
      {
        title: "Kebun dan perkebunan",
        tag: "AGROFORESTRI",
        desc: "Lakukan pengamatan mikroklimat di sekitar tanaman, kebun, atau lahan penghijauan.",
        cls: "field-garden",
        img: "/images/field-garden.jpg",
        icon: Trees,
      },
      {
        title: "Pekarangan rumah",
        tag: "LINGKUNGAN HUNIAN",
        desc: "Pantau kondisi lingkungan sekitar rumah atau fasilitas umum dengan penempatan alat yang aman.",
        cls: "field-home",
        img: "/images/field-home.jpg",
        icon: House,
      },
      {
        title: "Kawasan perkotaan",
        tag: "LINGKUNGAN KOTA",
        desc: "Bandingkan kondisi lingkungan di area permukiman atau ruang terbuka perkotaan.",
        cls: "field-city",
        img: "/images/field-city.jpg",
        icon: Building2,
      },
    ],
    solKicker: "SOLUSI PLATFORM",
    solTitle1: "Satu sistem.",
    solTitle2: "Monitoring, klasifikasi, dan visualisasi.",
    solDesc:
      "Dari pengukuran lapangan hingga pemahaman pola, dalam alur yang saling terhubung.",
    features: [
      {
        n: "01",
        title: "Pantau kondisi sekitar",
        desc: "Pantau suhu udara, kelembapan, arah & kecepatan angin, serta intensitas radiasi UV menggunakan perangkat portabel.",
        icon: CloudSun,
      },
      {
        n: "02",
        title: "Lokasi lebih terarah",
        desc: "Tempatkan titik pengamatan pada peta satelit atau gunakan koordinat GPS saat perangkat terhubung.",
        icon: MapPinned,
      },
      {
        n: "03",
        title: "Pahami pola pengukuran",
        desc: "Jelajahi grafik histori, ekspor laporan rentang waktu, dan bandingkan tren perubahan parameter.",
        icon: ChartNoAxesCombined,
      },
      {
        n: "04",
        title: "Klasifikasi & asisten AI",
        desc: "Klasifikasikan kondisi cuaca secara otomatis, prediksi 1 jam ke depan, serta konsultasi data lewat AI Assistant.",
        icon: BrainCircuit,
      },
    ],
    wfKicker: "CARA KERJA",
    wfTitle1: "Dari sensor ke wawasan,",
    wfTitle2: "melalui empat langkah.",
    wfDesc:
      "Alur yang dirancang untuk menjaga pembacaan, lokasi, dan visualisasi data tetap terhubung.",
    steps: [
      [
        "01",
        "Sensor membaca",
        "Sensor lingkungan mengukur parameter di sekitar lokasi pengamatan.",
      ],
      [
        "02",
        "ESP32 mengolah",
        "Pembacaan dikalibrasi, disaring dari noise, dan disiapkan bersama waktu pengukuran.",
      ],
      [
        "03",
        "Lokasi ditautkan",
        "GPS/GNSS menambahkan koordinat akurat saat modul memperoleh sinyal satelit.",
      ],
      [
        "04",
        "Data ditampilkan",
        "Data dikirim via Wi-Fi ke Supabase dan disajikan real-time pada platform METEORA.",
      ],
    ] as [string, string, string][],
    sensorStripTitle: "RANCANGAN SENSOR",
    ctaKicker: "LANGKAH BERIKUTNYA",
    ctaTitle1: "Mulai jelajahi data",
    ctaTitle2: "bersama METEORA.",
    ctaDesc:
      "Masuk ke dashboard untuk melihat monitoring live, peta cuaca, grafik historis, laporan, dan asisten AI.",
    ctaLogin: "Masuk / Daftar",
    ctaManual: "Baca buku panduan penggunaan",
    footerDesc:
      "Stasiun cuaca portabel untuk membaca kondisi lingkungan melalui sensor, GPS, dan analisis data.",
    footerStatus: "SISTEM AIoT AKTIF",
    footerCols: {
      explore: "JELAJAHI",
      tech: "TEKNOLOGI",
      access: "AKSES",
      maps: "Pemetaan satelit",
      dashboard: "Dashboard",
      manual: "Buku panduan",
      login: "Masuk ke Platform",
      bottomRight:
        "Telemetry aktual disinkronkan dari ESP32 melalui REST API dan Supabase.",
    },
  },
  en: {
    nav: [
      ["Home", "#beranda"],
      ["About", "#tentang"],
      ["Locations", "#lokasi"],
      ["How It Works", "#cara-kerja"],
      ["Features", "#fitur"],
    ] as [string, string][],
    guide: "Manual",
    loginBtn: "Sign In",
    eyebrow: "AIoT PORTABLE WEATHER STATION",
    heroTitle1: "Portable Weather Station.",
    heroTitle2: "Understand the atmosphere.",
    heroDesc:
      "Real-time monitoring of air temperature, humidity, wind speed & direction, and UV radiation powered by ESP32 with adaptive weather classification and interactive geospatial mapping.",
    ctaDashboard: "Open Dashboard",
    ctaExplore: "Explore System",
    trust: ["Structured sensor data", "GPS geo-tagged", "Real-time telemetry"],
    heroBottomLeft: "01 / ENVIRONMENTAL OBSERVATION PLATFORM",
    heroBottomRight: "PORTABLE · RECHARGEABLE BATTERY · REALTIME AIoT",
    ticker: [
      "ENVIRONMENTAL MONITORING",
      "GPS & MAPPING",
      "HISTORICAL ANALYTICS",
      "DATA-DRIVEN CLASSIFICATION",
    ],
    aboutKicker: "ABOUT METEORA",
    aboutTitle1: "Environments shift.",
    aboutTitle2: "Data helps us understand.",
    aboutP1:
      "METEORA is a portable weather station combining multi-sensor precision and GPS geolocation to deliver clear, actionable environmental intelligence.",
    aboutP2:
      "Built for rapid field deployment with a rechargeable 2S Li-Ion battery, adaptive power-saving mode, and local LittleFS offline buffering.",
    aboutLink: "See how it works",
    visionTag: "SYSTEM VISION",
    visionText: "Closer to real-world conditions, clearer in reading data.",
    fieldKicker: "FIELD DEPLOYMENT",
    fieldKickerRight: "USE ENVIRONMENTS",
    fieldTitle1: "One station.",
    fieldTitle2: "Diverse environments.",
    fieldDesc:
      "METEORA is engineered to travel across varied observation sites. Place it on a stable, open surface so sensors can sample ambient air accurately.",
    fieldLink: "Open observation map",
    fieldNote:
      "Deployment scenarios. Position the unit in an open, secure spot; protect from heavy direct rainfall when operating without a full weatherproof shroud.",
    places: [
      {
        title: "Agricultural Fields",
        tag: "AGRICULTURE",
        desc: "Track temperature, humidity, and wind shifts across open farmland to support precision agriculture.",
        cls: "field-rice",
        img: "/images/field-rice.jpg",
        icon: Sprout,
      },
      {
        title: "Plantations & Orchards",
        tag: "AGROFORESTRY",
        desc: "Measure microclimate variations around crops, plantations, and green conservation zones.",
        cls: "field-garden",
        img: "/images/field-garden.jpg",
        icon: Trees,
      },
      {
        title: "Residential Yards",
        tag: "RESIDENTIAL",
        desc: "Monitor local ambient conditions around homes, schools, or community facilities safely.",
        cls: "field-home",
        img: "/images/field-home.jpg",
        icon: House,
      },
      {
        title: "Urban Districts",
        tag: "URBAN CLIMATE",
        desc: "Compare microclimate conditions across urban neighborhoods and open city parks.",
        cls: "field-city",
        img: "/images/field-city.jpg",
        icon: Building2,
      },
    ],
    solKicker: "PLATFORM CAPABILITIES",
    solTitle1: "One unified system.",
    solTitle2: "Monitoring, classification, and visualization.",
    solDesc:
      "From field measurement to actionable insights in one connected pipeline.",
    features: [
      {
        n: "01",
        title: "Monitor ambient conditions",
        desc: "Track air temperature, humidity, wind speed & direction, and UV radiation from a compact portable unit.",
        icon: CloudSun,
      },
      {
        n: "02",
        title: "Geo-referenced mapping",
        desc: "Pinpoint observation sites on live satellite maps using built-in u-blox GPS coordinates.",
        icon: MapPinned,
      },
      {
        n: "03",
        title: "Explore historical trends",
        desc: "Inspect time-series charts, filter custom date-time reports, and export CSV/PDF datasets.",
        icon: ChartNoAxesCombined,
      },
      {
        n: "04",
        title: "Classification & AI assistant",
        desc: "Automatic weather condition classification, 1-hour nowcasting, and interactive AI telemetry analysis.",
        icon: BrainCircuit,
      },
    ],
    wfKicker: "HOW IT WORKS",
    wfTitle1: "From sensors to insight,",
    wfTitle2: "in four steps.",
    wfDesc:
      "An end-to-end architecture keeping sensor readings, GPS location, and visualization synchronized.",
    steps: [
      [
        "01",
        "Sensors sample",
        "Environmental sensors capture ambient parameters around the deployment site.",
      ],
      [
        "02",
        "ESP32 processes",
        "Readings are calibrated, noise-filtered, and timestamped on the microcontroller.",
      ],
      [
        "03",
        "GPS geo-tags",
        "Internal GNSS attaches exact coordinates whenever satellite fix is active.",
      ],
      [
        "04",
        "Live dashboard",
        "Telemetry syncs over Wi-Fi to Supabase and streams live into METEORA.",
      ],
    ] as [string, string, string][],
    sensorStripTitle: "SENSOR ARCHITECTURE",
    ctaKicker: "NEXT STEP",
    ctaTitle1: "Start exploring data",
    ctaTitle2: "with METEORA.",
    ctaDesc:
      "Sign in to the dashboard for live telemetry, satellite maps, historical charts, reports, and AI insights.",
    ctaLogin: "Sign In / Register",
    ctaManual: "Read user manual (PDF)",
    footerDesc:
      "Portable weather station for observing environmental conditions through multi-sensor telemetry, GPS, and analytics.",
    footerStatus: "ACTIVE AIoT SYSTEM",
    footerCols: {
      explore: "EXPLORE",
      tech: "TECHNOLOGY",
      access: "ACCESS",
      maps: "Satellite mapping",
      dashboard: "Dashboard",
      manual: "User manual",
      login: "Sign In to Platform",
      bottomRight:
        "Live telemetry synced from ESP32 via REST API and Supabase.",
    },
  },
};

export default function LandingPage() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { lang, setLang } = useLang();
  const t = CONTENT[lang];

  useEffect(() => {
    const nodes = document.querySelectorAll(".reveal-on-scroll");
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        }),
      { threshold: 0.12 }
    );
    nodes.forEach((n) => observer.observe(n));
    return () => observer.disconnect();
  }, []);

  return (
    <main className="landing">
      <header className="landing-nav">
        <a href="#beranda" className="logo-lockup m-landing-brand">
          <img
            src="/icon.svg"
            alt="Logo METEORA"
            width={34}
            height={34}
            className="m-landing-brand-icon"
          />
          <span className="m-landing-brand-text">METEORA</span>
        </a>
        <nav className={`nav-pill ${mobileOpen ? "nav-open" : ""}`}>
          {t.nav.map(([label, href]) => (
            <a key={href} href={href} onClick={() => setMobileOpen(false)}>
              {label}
            </a>
          ))}
          <Link href="/manual-penggunaan.pdf" target="_blank">
            {t.guide}
          </Link>
        </nav>
        <div className="landing-nav-right">
          <button
            type="button"
            className="m-lang-toggle"
            onClick={() => setLang(lang === "id" ? "en" : "id")}
            title={lang === "id" ? "Switch to English" : "Ganti ke Bahasa Indonesia"}
          >
            <Globe size={13} />
            <span className={lang === "id" ? "active" : ""}>ID</span>
            <i>/</i>
            <span className={lang === "en" ? "active" : ""}>EN</span>
          </button>
          <Link className="nav-cta" href="/login">
            {t.loginBtn} <ArrowRight size={16} />
          </Link>
        </div>
        <button
          className="mobile-menu"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label="Toggle menu"
        >
          {mobileOpen ? <X /> : <Menu />}
        </button>
      </header>

      <section id="beranda" className="hero-section">
        <div className="hero-backdrop" />
        <div className="hero-grid" />
        <div className="hero-copy reveal-on-scroll">
          <div className="eyebrow">
            <span className="eyebrow-dot" /> {t.eyebrow}
          </div>
          <h1>
            {t.heroTitle1}
            <br />
            <em>{t.heroTitle2}</em>
          </h1>
          <p>{t.heroDesc}</p>
          <div className="hero-actions">
            <Link className="btn btn-primary" href="/login">
              {t.ctaDashboard} <ArrowRight size={17} />
            </Link>
            <a className="btn btn-ghost" href="#solusi">
              {t.ctaExplore} <ArrowDownRight size={17} />
            </a>
          </div>
          <div className="hero-trust">
            <span>
              <ShieldCheck size={15} /> {t.trust[0]}
            </span>
            <span>
              <MapPinned size={15} /> {t.trust[1]}
            </span>
            <span>
              <Activity size={15} /> {t.trust[2]}
            </span>
          </div>
        </div>

        {/* Full-Black Interactive 3D METEORA Portable Station */}
        <div className="hero-visual hero-station-visual reveal-on-scroll">
          <div className="landing-3d-frame">
            <Meteora3DStation lang={lang} />
          </div>
        </div>

        <div className="hero-bottom-note">
          <span>{t.heroBottomLeft}</span>
          <span>
            {t.heroBottomRight} <ArrowDownRight size={15} />
          </span>
        </div>
      </section>

      <section className="ticker">
        <span>{t.ticker[0]}</span>
        <i>✳</i>
        <span>{t.ticker[1]}</span>
        <i>✳</i>
        <span>{t.ticker[2]}</span>
        <i>✳</i>
        <span>{t.ticker[3]}</span>
      </section>

      <section id="tentang" className="about-section section-pad reveal-on-scroll">
        <div className="section-kicker">
          {t.aboutKicker} <span>01 — 04</span>
        </div>
        <div className="about-grid">
          <h2>
            {t.aboutTitle1}
            <br />
            <em>{t.aboutTitle2}</em>
          </h2>
          <div className="about-copy">
            <p>{t.aboutP1}</p>
            <p>{t.aboutP2}</p>
            <a className="text-link" href="#cara-kerja">
              {t.aboutLink} <ArrowRight size={16} />
            </a>
          </div>
        </div>
        <div className="about-banner">
          <div className="banner-text">
            <span>{t.visionTag}</span>
            <h3>{t.visionText}</h3>
          </div>
          <div className="banner-art">
            <div className="banner-ring" />
            <CloudSun size={88} strokeWidth={1} />
            <div className="banner-coordinate">
              <MapPinned size={15} /> GEO-REFERENCED OBSERVATION
            </div>
          </div>
        </div>
      </section>

      <section id="lokasi" className="field-section section-pad reveal-on-scroll">
        <div className="section-kicker">
          {t.fieldKicker} <span>{t.fieldKickerRight}</span>
        </div>
        <div className="field-heading">
          <div>
            <h2>
              {t.fieldTitle1}
              <br />
              <em>{t.fieldTitle2}</em>
            </h2>
            <p>{t.fieldDesc}</p>
          </div>
          <Link href="/dashboard/maps" className="text-link">
            {t.fieldLink} <ArrowRight size={16} />
          </Link>
        </div>
        <div className="field-grid">
          {t.places.map((p) => (
            <article className={`field-card ${p.cls}`} key={p.title}>
              <div className="field-art">
                <img
                  src={p.img}
                  alt={p.title}
                  className="field-photo"
                  loading="lazy"
                  decoding="async"
                />
                <div className="field-tag">{p.tag}</div>
              </div>
              <div className="field-copy">
                <span>{p.tag}</span>
                <h3>{p.title}</h3>
                <p>{p.desc}</p>
              </div>
            </article>
          ))}
        </div>
        <p className="field-note">{t.fieldNote}</p>
      </section>

      <section
        id="solusi"
        className="solutions-section section-pad reveal-on-scroll"
      >
        <div className="section-kicker">
          {t.solKicker} <span>02 — 04</span>
        </div>
        <div className="center-heading">
          <h2>
            {t.solTitle1}
            <br />
            <em>{t.solTitle2}</em>
          </h2>
          <p>{t.solDesc}</p>
        </div>
        <div className="feature-grid">
          {t.features.map((f) => {
            const Icon = f.icon;
            return (
              <article className="feature-card" key={f.n}>
                <div className="feature-top">
                  <span>{f.n}</span>
                  <Icon size={23} />
                </div>
                <h3>{f.title}</h3>
                <p>{f.desc}</p>
                <div className="feature-arrow">
                  <ArrowDownRight size={18} />
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section
        id="cara-kerja"
        className="workflow-section section-pad reveal-on-scroll"
      >
        <div className="section-kicker">
          {t.wfKicker} <span>03 — 04</span>
        </div>
        <div className="workflow-heading">
          <h2>
            {t.wfTitle1}
            <br />
            <em>{t.wfTitle2}</em>
          </h2>
          <p>{t.wfDesc}</p>
        </div>
        <div className="workflow-line">
          {t.steps.map((s) => (
            <article className="step-card" key={s[0]}>
              <div className="step-number">{s[0]}</div>
              <h3>{s[1]}</h3>
              <p>{s[2]}</p>
            </article>
          ))}
        </div>
        <div className="sensor-strip">
          <div className="sensor-strip-title">
            <RadioTower size={20} />
            <span>{t.sensorStripTitle}</span>
          </div>
          <div className="sensor-chip">
            <Thermometer size={17} /> SHT31 <small>{lang === "en" ? "Temp & RH" : "Suhu & RH"}</small>
          </div>
          <div className="sensor-chip">
            <Wind size={17} /> Wind Vane <small>{lang === "en" ? "Direction" : "Arah angin"}</small>
          </div>
          <div className="sensor-chip">
            <Wind size={17} /> Cup Anemometer <small>{lang === "en" ? "Speed" : "Kecepatan"}</small>
          </div>
          <div className="sensor-chip">
            <Activity size={17} /> GUVA-S12SD <small>UV</small>
          </div>
          <div className="sensor-chip">
            <Satellite size={17} /> u-blox M8N/M10 <small>GPS</small>
          </div>
        </div>
      </section>

      <section id="fitur" className="cta-section reveal-on-scroll">
        <div className="cta-glow" />
        <div className="cta-content">
          <span className="section-kicker">{t.ctaKicker}</span>
          <h2>
            {t.ctaTitle1}
            <br />
            <em>{t.ctaTitle2}</em>
          </h2>
          <p>{t.ctaDesc}</p>
          <div className="cta-actions">
            <Link className="btn btn-light" href="/login">
              {t.ctaLogin} <ArrowRight size={17} />
            </Link>
            <a
              className="manual-cta-link"
              href="/manual-penggunaan.pdf"
              target="_blank"
            >
              <BookOpen size={16} /> {t.ctaManual}
            </a>
          </div>
        </div>
        <div className="cta-mark">
          <div className="cta-brand-lockup">
            <img
              src="/icon.svg"
              alt="Logo METEORA"
              width={56}
              height={56}
              className="cta-brand-icon"
            />
            <strong className="cta-brand-wordmark">METEORA</strong>
          </div>
          <span>PORTABLE AIoT WEATHER STATION</span>
        </div>
      </section>

      <footer className="site-footer">
        <div className="footer-main">
          <div className="footer-brand">
            <div className="m-landing-brand footer-brand-lockup">
              <img
                src="/icon.svg"
                alt="METEORA"
                width={32}
                height={32}
                className="m-landing-brand-icon"
              />
              <span className="m-landing-brand-text">METEORA</span>
            </div>
            <p>{t.footerDesc}</p>
            <span className="footer-status">
              <i className="live-dot" /> {t.footerStatus}
            </span>
          </div>
          <div className="footer-col">
            <b>{t.footerCols.explore}</b>
            {t.nav.map((n) => (
              <a key={n[0]} href={n[1]}>
                {n[0]}
              </a>
            ))}
          </div>
          <div className="footer-col">
            <b>{t.footerCols.tech}</b>
            <span>ESP32 &amp; Multi-Sensor</span>
            <span>GPS Geolocation</span>
            <span>Historical Analytics</span>
            <span>Adaptive Weather Classification</span>
          </div>
          <div className="footer-col">
            <b>{t.footerCols.access}</b>
            <Link href="/dashboard/maps">{t.footerCols.maps}</Link>
            <Link href="/dashboard">{t.footerCols.dashboard}</Link>
            <a href="/manual-penggunaan.pdf" target="_blank">
              {t.footerCols.manual}
            </a>
            <Link href="/login">{t.footerCols.login}</Link>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© 2026 METEORA · Kelompok 5 Telkom University Purwokerto</span>
          <span>{t.footerCols.bottomRight}</span>
        </div>
      </footer>
    </main>
  );
}
