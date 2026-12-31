"use server";

import { refresh } from "next/cache";

import type { BriefSize } from "@/generated/prisma/enums";
import { getDb } from "@/server/db";
import { verifySession } from "@/server/session";

import { ALERT_CHOICES, cleanRadars, RADAR_CHOICES, type SettingsResult, SIZE_CHOICES } from "./view";

// Les server actions des radars, de la taille du brief et des alertes (Réglages). Chacune
// revérifie la session. Le brief suit dès l'affichage suivant ; les cartes et les alertes,
// au passage suivant.

const SESSION_EXPIRED: SettingsResult = { tone: "error", message: "Ta session a expiré : reconnecte-toi." };

export async function updateRadarsAction(radars: string[]): Promise<SettingsResult> {
  const user = await verifySession();
  if (!user) return SESSION_EXPIRED;
  const kept = cleanRadars(radars);
  if (kept.length === 0) return { tone: "error", message: "Garde au moins un radar : c\u2019est ta culture générale." };
  await getDb().user.update({ where: { id: user.id }, data: { radars: kept } });
  refresh();
  const names = RADAR_CHOICES.filter((choice) => kept.includes(choice.id)).map((choice) => choice.label);
  return {
    tone: "ok",
    message: `Radars suivis : ${names.join(", ")}. Ce qui touche tes sujets reste dans le brief, quel que soit son radar.`,
  };
}

export async function updateBriefSizeAction(size: string): Promise<SettingsResult> {
  const user = await verifySession();
  if (!user) return SESSION_EXPIRED;
  const choice = SIZE_CHOICES.find((option) => option.id === size);
  if (!choice) return { tone: "error", message: "Cette taille n\u2019existe pas." };
  await getDb().user.update({ where: { id: user.id }, data: { briefSize: choice.id as BriefSize } });
  refresh();
  return { tone: "ok", message: `Brief ${choice.label.toLowerCase()} : ${choice.hint}.` };
}

export async function updateAlertSettingAction(id: string, on: boolean): Promise<SettingsResult> {
  const user = await verifySession();
  if (!user) return SESSION_EXPIRED;
  const choice = ALERT_CHOICES.find((option) => option.id === id);
  if (!choice || typeof on !== "boolean") return { tone: "error", message: "Ce réglage n\u2019existe pas." };
  await getDb().user.update({ where: { id: user.id }, data: { [choice.id]: on } });
  refresh();
  return { tone: "ok", message: `${on ? "Activé" : "Coupé"} : «\u00a0${choice.label}\u00a0». Ça vaut pour tous tes appareils.` };
}
