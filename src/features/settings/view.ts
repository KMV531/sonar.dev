import type { BriefSize, Radar } from "@/generated/prisma/enums";
import { BRIEF_SIZES } from "@/server/ranking/brief";

// Les choix des radars et de la taille du brief, partagés par Réglages et /bienvenue.

export const RADAR_CHOICES: { id: Radar; label: string; dot: string; description: string }[] = [
  { id: "WEB", label: "Web", dot: "bg-radar-web", description: "Langages, frameworks, navigateurs, hébergement, failles." },
  { id: "MOBILE", label: "Mobile", dot: "bg-radar-mobile", description: "iOS, Android, React Native, Flutter, règles des stores." },
  { id: "AI", label: "IA", dot: "bg-radar-ia", description: "Nouveaux modèles, outils pour développeurs, MCP, open source." },
];

export const SIZE_CHOICES: { id: BriefSize; label: string; hint: string }[] = (
  [
    ["SHORT", "Court"],
    ["NORMAL", "Normal"],
    ["LARGE", "Large"],
  ] as const
).map(([id, label]) => ({ id, label, hint: `${BRIEF_SIZES[id].min} à ${BRIEF_SIZES[id].max} par jour` }));

export type SettingsResult = { tone: "ok" | "error"; message: string };

/** Les radars dans l'ordre d'affichage, sans doublon ni inconnu. Rien si aucun n'est valide. */
export function cleanRadars(values: readonly string[]): Radar[] {
  return RADAR_CHOICES.map((choice) => choice.id).filter((id) => values.includes(id));
}
