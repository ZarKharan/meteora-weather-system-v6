import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
 title: "METEORA — Stasiun Cuaca Portabel AIoT",
 description: "Stasiun Cuaca Portabel Berbasis AIoT untuk monitoring suhu udara, arah dan kecepatan angin, radiasi UV, klasifikasi cuaca berbasis Machine Learning, dan visualisasi geospasial.",
};
export default function RootLayout({children}:{children:React.ReactNode}) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var d=window.matchMedia('(prefers-color-scheme: dark)').matches;document.documentElement.dataset.theme=d?'dark':'light';}catch(e){}})();`,
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
