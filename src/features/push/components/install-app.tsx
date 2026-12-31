"use client";

import { useSyncExternalStore } from "react";

// Comment installer sonar sur cet appareil. Pas de bouton maison : le guide PWA de Next 16
// le déconseille (beforeinstallprompt n'existe pas sur Safari iOS). Sur iPhone, l'installation
// est obligatoire pour recevoir des notifications.

type Platform = "server" | "installed" | "ios" | "other";

const STANDALONE = "(display-mode: standalone)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(STANDALONE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function platform(): Platform {
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (window.matchMedia(STANDALONE).matches || iosStandalone) return "installed";
  // Les iPad récents se présentent comme un Mac : on les reconnaît à l'écran tactile.
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  return ios ? "ios" : "other";
}

const TEXTS: Record<Exclude<Platform, "server">, string> = {
  installed: "sonar est installé sur cet appareil : il s\u2019ouvre en plein écran, comme une appli.",
  ios: "Sur iPhone et iPad : dans Safari, touche le bouton Partager, puis «\u00a0Sur l\u2019écran d\u2019accueil\u00a0». C\u2019est indispensable pour recevoir les alertes.",
  other:
    "Dans Chrome ou Edge : l\u2019icône d\u2019installation au bout de la barre d\u2019adresse. Sur Android : le menu ⋮, puis «\u00a0Installer l\u2019application\u00a0».",
};

export function InstallApp() {
  const current = useSyncExternalStore(subscribe, platform, () => "server" as const);
  return <p className="min-h-10 text-sm text-subtle">{current === "server" ? null : TEXTS[current]}</p>;
}
