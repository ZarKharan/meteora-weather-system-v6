import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "METEORA — Stasiun Cuaca Portabel AIoT",
    short_name: "METEORA",
    description:
      "Monitoring cuaca real-time berbasis ESP32, sensor lingkungan, peta GPS, dan asisten AI.",
    start_url: "/dashboard",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#071426",
    theme_color: "#0b2239",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };
}
