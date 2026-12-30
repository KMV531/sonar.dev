"use client";

import { useSyncExternalStore } from "react";

// La date du jour, dans le fuseau de ton appareil : le serveur, sur Vercel, vit en UTC.
// Rien côté serveur, la date s'affiche dès que la page est hydratée.

const noSubscription = () => () => {};

function today(): string {
  const label = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function TodayLabel() {
  const label = useSyncExternalStore(noSubscription, today, () => null);
  return <p className="h-5 text-[13px] text-muted-foreground">{label}</p>;
}
