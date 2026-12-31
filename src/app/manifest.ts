import type { MetadataRoute } from "next";

// Le manifeste de la PWA (guide PWA de Next 16) : sonar s'installe sur l'écran d'accueil.
// Sur iPhone, c'est obligatoire pour recevoir des notifications (iOS 16.4 et plus).

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "sonar, ta veille techno",
    short_name: "sonar",
    description: "Ta veille techno : web, mobile et IA, triée pour toi.",
    lang: "fr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#050f12",
    theme_color: "#050f12",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
