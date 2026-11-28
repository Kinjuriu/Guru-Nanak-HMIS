import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "GNRSH HMIS",
    short_name: "GNRSH HMIS",
    description: "Hospital management system prototype for Guru Nanak Ramgarhia Sikh Hospital",
    start_url: "/",
    display: "standalone",
    theme_color: "#1F3A5F",
    background_color: "#F4F6F8",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
