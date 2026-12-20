import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import AntiInspectGuard from "@/components/AntiInspectGuard";
import PwaRegister from "@/components/PwaRegister";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#0b2239",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "METEORA — Stasiun Cuaca Portabel AIoT",
  description:
    "Stasiun Cuaca Portabel Berbasis AIoT untuk monitoring suhu udara, arah dan kecepatan angin, radiasi UV, klasifikasi cuaca berbasis Machine Learning, dan visualisasi geospasial.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "METEORA",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    shortcut: "/icon.svg",
    apple: "/icon.svg",
  },
};
export default function RootLayout({children}:{children:React.ReactNode}) {
  return (
    <html
      lang="id"
      className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var d=window.matchMedia('(prefers-color-scheme: dark)').matches;document.documentElement.dataset.theme=d?'dark':'light';}catch(e){}})();`,
          }}
        />
      </head>
      <body>
        <AntiInspectGuard />
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
