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

const features = [
  {
    n: "01",
    title: "Pantau kondisi sekitar",
    desc: "Pantau suhu udara, arah dan kecepatan angin, serta intensitas radiasi ultraviolet (UV) menggunakan perangkat portabel.",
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
    desc: "Jelajahi grafik histori untuk membandingkan perubahan parameter dari waktu ke waktu.",
    icon: ChartNoAxesCombined,
  },
  {
    n: "04",
    title: "Klasifikasi kondisi cuaca",
    desc: "Klasifikasikan kondisi cuaca dari parameter sensor menggunakan pendekatan machine learning dan evaluasi dataset.",
    icon: BrainCircuit,
  },
];

const steps = [
  [
    "01",
    "Sensor membaca",
    "Sensor lingkungan mengukur parameter di sekitar lokasi pengamatan.",
  ],
  [
    "02",
    "ESP32 mengolah",
    "Pembacaan diperiksa dan disiapkan bersama waktu pengukuran.",
  ],
  [
    "03",
    "Lokasi ditautkan",
    "GPS/GNSS menambahkan koordinat saat modul memperoleh sinyal.",
  ],
  [
    "04",
    "Data ditampilkan",
    "Data dikirim melalui jaringan dan disajikan pada platform METEORA.",
  ],
];

const places = [
  {
    title: "Area persawahan",
    tag: "PERTANIAN",
    desc: "Amati perubahan suhu, kelembapan, dan angin di area terbuka yang mendukung kegiatan pertanian.",
    icon: Sprout,
    cls: "field-rice",
  },
  {
    title: "Kebun dan perkebunan",
    tag: "AGROFORESTRI",
    desc: "Lakukan pengamatan mikroklimat di sekitar tanaman, kebun, atau lahan penghijauan.",
    icon: Trees,
    cls: "field-garden",
  },
  {
    title: "Pekarangan rumah",
    tag: "LINGKUNGAN HUNIAN",
    desc: "Pantau kondisi lingkungan sekitar rumah atau fasilitas umum dengan penempatan alat yang aman.",
    icon: House,
    cls: "field-home",
  },
  {
    title: "Kawasan perkotaan",
    tag: "LINGKUNGAN KOTA",
    desc: "Bandingkan kondisi lingkungan di area permukiman atau ruang terbuka perkotaan.",
    icon: Building2,
    cls: "field-city",
  },
];

export default function LandingPage() {
  const [mobileOpen, setMobileOpen] = useState(false);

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

  const nav = [
    ["Beranda", "#beranda"],
    ["Tentang", "#tentang"],
    ["Lokasi", "#lokasi"],
    ["Cara Kerja", "#cara-kerja"],
    ["Fitur", "#fitur"],
  ];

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
          {nav.map(([label, href]) => (
            <a key={href} href={href} onClick={() => setMobileOpen(false)}>
              {label}
            </a>
          ))}
          <Link href="/manual-penggunaan.pdf" target="_blank">
            Panduan
          </Link>
        </nav>
        <Link className="nav-cta" href="/login">
          Masuk <ArrowRight size={16} />
        </Link>
        <button
          className="mobile-menu"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label="Buka menu"
        >
          {mobileOpen ? <X /> : <Menu />}
        </button>
      </header>

      <section id="beranda" className="hero-section">
        <div className="hero-backdrop" />
        <div className="hero-grid" />
        <div className="hero-copy reveal-on-scroll">
          <div className="eyebrow">
            <span className="eyebrow-dot" /> STASIUN CUACA PORTABEL BERBASIS AIoT
          </div>
          <h1>
            Stasiun Cuaca Portabel.
            <br />
            <em>Memahami kondisi atmosfer.</em>
          </h1>
          <p>
            Monitoring real-time suhu udara, kelembapan, arah &amp; kecepatan angin,
            serta radiasi UV berbasis ESP32 dengan klasifikasi cuaca Machine
            Learning dan peta geospasial interaktif.
          </p>
          <div className="hero-actions">
            <Link className="btn btn-primary" href="/login">
              Masuk ke Dashboard <ArrowRight size={17} />
            </Link>
            <a className="btn btn-ghost" href="#solusi">
              Kenali Sistem <ArrowDownRight size={17} />
            </a>
          </div>
          <div className="hero-trust">
            <span>
              <ShieldCheck size={15} /> Data sensor terstruktur
            </span>
            <span>
              <MapPinned size={15} /> Berbasis GPS
            </span>
            <span>
              <Activity size={15} /> Telemetry real-time
            </span>
          </div>
        </div>

        {/* Interactive 3D METEORA Portable Station Showcase */}
        <div className="hero-visual hero-station-visual reveal-on-scroll">
          <div className="landing-3d-frame">
            <Meteora3DStation />
          </div>
        </div>

        <div className="hero-bottom-note">
          <span>01 / PLATFORM PENGAMATAN LINGKUNGAN</span>
          <span>
            PORTABEL · BATERAI ISI ULANG · REALTIME AIoT <ArrowDownRight size={15} />
          </span>
        </div>
      </section>

      <section className="ticker">
        <span>MONITORING LINGKUNGAN</span>
        <i>✳</i>
        <span>GPS &amp; PEMETAAN</span>
        <i>✳</i>
        <span>ANALISIS HISTORIS</span>
        <i>✳</i>
        <span>KLASIFIKASI BERBASIS DATA</span>
      </section>

      <section id="tentang" className="about-section section-pad reveal-on-scroll">
        <div className="section-kicker">
          TENTANG METEORA <span>01 — 04</span>
        </div>
        <div className="about-grid">
          <h2>
            Lingkungan berubah.
            <br />
            <em>Data membantu kita memahami.</em>
          </h2>
          <div className="about-copy">
            <p>
              METEORA adalah konsep stasiun cuaca portabel yang menggabungkan
              pengukuran multi-sensor dan geolokasi untuk menyajikan informasi
              lingkungan secara ringkas.
            </p>
            <p>
              Dirancang sebagai perangkat yang mudah dibawa ke berbagai titik
              pengamatan. Sistem menggunakan baterai isi ulang tanpa memerlukan
              panel surya untuk penggunaan portabel.
            </p>
            <a className="text-link" href="#cara-kerja">
              Lihat cara kerja <ArrowRight size={16} />
            </a>
          </div>
        </div>
        <div className="about-banner">
          <div className="banner-text">
            <span>VISI SISTEM</span>
            <h3>
              Lebih dekat dengan kondisi nyata, lebih jelas dalam membaca data.
            </h3>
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
          DIBAWA KE LAPANGAN <span>AREA PENGGUNAAN</span>
        </div>
        <div className="field-heading">
          <div>
            <h2>
              Satu perangkat.
              <br />
              <em>Beragam lingkungan.</em>
            </h2>
            <p>
              METEORA dirancang untuk dibawa ke lokasi pengamatan yang berbeda.
              Pilih tempat yang aman, stabil, dan memberi ruang bagi sensor untuk
              membaca udara sekitar.
            </p>
          </div>
          <Link href="/dashboard/maps" className="text-link">
            Buka peta pengamatan <ArrowRight size={16} />
          </Link>
        </div>
        <div className="field-grid">
          {places.map((p) => {
            const Icon = p.icon;
            return (
              <article className={`field-card ${p.cls}`} key={p.title}>
                <div className="field-art">
                  <div className="field-sun" />
                  <div className="field-horizon" />
                  <div className="field-station">
                    <span>METEORA</span>
                    <i />
                  </div>
                  <div className="field-landmark">
                    <Icon size={43} />
                  </div>
                  <div className="field-tag">{p.tag}</div>
                </div>
                <div className="field-copy">
                  <span>{p.tag}</span>
                  <h3>{p.title}</h3>
                  <p>{p.desc}</p>
                </div>
              </article>
            );
          })}
        </div>
        <p className="field-note">
          Ilustrasi area penggunaan. Tempatkan alat di area terbuka dan aman;
          hindari hujan langsung apabila casing belum memiliki perlindungan cuaca
          yang sesuai.
        </p>
      </section>

      <section
        id="solusi"
        className="solutions-section section-pad reveal-on-scroll"
      >
        <div className="section-kicker">
          SOLUSI PLATFORM <span>02 — 04</span>
        </div>
        <div className="center-heading">
          <h2>
            Satu sistem.
            <br />
            <em>Monitoring, klasifikasi, dan visualisasi.</em>
          </h2>
          <p>
            Dari pengukuran lapangan hingga pemahaman pola, dalam alur yang
            saling terhubung.
          </p>
        </div>
        <div className="feature-grid">
          {features.map((f) => {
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
          CARA KERJA <span>03 — 04</span>
        </div>
        <div className="workflow-heading">
          <h2>
            Dari sensor ke wawasan,
            <br />
            <em>melalui empat langkah.</em>
          </h2>
          <p>
            Alur yang dirancang untuk menjaga pembacaan, lokasi, dan visualisasi
            data tetap terhubung.
          </p>
        </div>
        <div className="workflow-line">
          {steps.map((s) => (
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
            <span>RANCANGAN SENSOR</span>
          </div>
          <div className="sensor-chip">
            <Thermometer size={17} /> SHT31 <small>Suhu &amp; RH</small>
          </div>
          <div className="sensor-chip">
            <Wind size={17} /> Wind Vane <small>Arah angin</small>
          </div>
          <div className="sensor-chip">
            <Wind size={17} /> Cup Anemometer <small>Kecepatan</small>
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
          <span className="section-kicker">LANGKAH BERIKUTNYA</span>
          <h2>
            Mulai jelajahi data
            <br />
            <em>bersama METEORA.</em>
          </h2>
          <p>
            Masuk ke dashboard untuk melihat monitoring live, peta cuaca, grafik
            historis, dan asisten AI.
          </p>
          <div className="cta-actions">
            <Link className="btn btn-light" href="/login">
              Masuk / Daftar <ArrowRight size={17} />
            </Link>
            <a
              className="manual-cta-link"
              href="/manual-penggunaan.pdf"
              target="_blank"
            >
              <BookOpen size={16} /> Baca buku panduan penggunaan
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
            <p>
              Stasiun cuaca portabel untuk membaca kondisi lingkungan melalui
              sensor, GPS, dan analisis data.
            </p>
            <span className="footer-status">
              <i className="live-dot" /> PROTOTIPE PENGEMBANGAN
            </span>
          </div>
          <div className="footer-col">
            <b>JELAJAHI</b>
            {nav.map((n) => (
              <a key={n[0]} href={n[1]}>
                {n[0]}
              </a>
            ))}
          </div>
          <div className="footer-col">
            <b>TEKNOLOGI</b>
            <span>ESP32 &amp; Multi-Sensor</span>
            <span>Geolokasi GPS</span>
            <span>Visualisasi Historis</span>
            <span>Decision Tree / Machine Learning</span>
          </div>
          <div className="footer-col">
            <b>AKSES</b>
            <Link href="/dashboard/maps">Pemetaan satelit</Link>
            <Link href="/dashboard">Dashboard</Link>
            <a href="/manual-penggunaan.pdf" target="_blank">
              Buku panduan
            </a>
            <Link href="/login">Masuk ke Platform</Link>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© 2026 METEORA · Kelompok 5 Telkom University Purwokerto</span>
          <span>
            Telemetry aktual disinkronkan dari ESP32 melalui REST API dan
            Supabase.
          </span>
        </div>
      </footer>
    </main>
  );
}
