import type { BriefSize, Radar } from "@/generated/prisma/enums";
import { BRIEF_SIZES } from "@/server/ranking/brief";

// Les choix des radars, de la taille du brief et des alertes, partagés par Réglages et
// /bienvenue.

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

export type AlertSetting = "alertVulnerability" | "alertMajorRelease" | "alertBigNews" | "quietHours" | "criticalAtNight";

export type AlertSettings = Record<AlertSetting, boolean>;

/** Les cinq interrupteurs de la maquette, dans son ordre et avec ses mots. */
export const ALERT_CHOICES: { id: AlertSetting; label: string; hint: string }[] = [
  { id: "alertVulnerability", label: "Une faille sur un de tes sujets", hint: "Recommandé : c\u2019est l\u2019alerte qui protège tes projets." },
  { id: "alertMajorRelease", label: "Une version majeure d\u2019un de tes sujets", hint: "Quelques fois par an." },
  {
    id: "alertBigNews",
    label: "Une grosse annonce du domaine",
    hint: "Un nouveau modèle d\u2019IA phare, par exemple, dans tes radars. Une ou deux par semaine.",
  },
  { id: "quietHours", label: "Heures calmes, de 22 h à 8 h", hint: "Rien la nuit : ce qui attend arrive à 8 h." },
  {
    id: "criticalAtNight",
    label: "Faille critique : prévenir même la nuit",
    hint: "Passe outre les heures calmes, par exemple si un de tes sites est exposé.",
  },
];

export const DEFAULT_ALERTS: AlertSettings = {
  alertVulnerability: true,
  alertMajorRelease: true,
  alertBigNews: false,
  quietHours: true,
  criticalAtNight: true,
};

/** Pourquoi un interrupteur n'a pas d'effet avec les autres réglages, ou null. */
export function alertInactiveReason(id: AlertSetting, alerts: AlertSettings): string | null {
  if (id !== "criticalAtNight") return null;
  if (!alerts.alertVulnerability) return "Sans alerte de faille, rien à prévenir la nuit.";
  if (!alerts.quietHours) return "Sans heures calmes, une faille critique passe déjà la nuit.";
  return null;
}

/** Ce qui peut sonner : au moins un type d'alerte activé. */
export function anyAlertOn(alerts: AlertSettings): boolean {
  return alerts.alertVulnerability || alerts.alertMajorRelease || alerts.alertBigNews;
}

/** « Alertes : failles et versions majeures de tes sujets, rien entre 22 h et 8 h sauf une faille critique » */
export function alertSummary(alerts: AlertSettings): string {
  const onTopics = [alerts.alertVulnerability && "failles", alerts.alertMajorRelease && "versions majeures"].filter(Boolean);
  const kinds = [
    ...(onTopics.length > 0 ? [`${onTopics.join(" et ")} de tes sujets`] : []),
    ...(alerts.alertBigNews ? ["grosses annonces de tes radars"] : []),
  ];
  if (kinds.length === 0) return "Aucune alerte : sonar attend que tu ouvres ton brief";
  const night = !alerts.quietHours
    ? ""
    : alerts.alertVulnerability && alerts.criticalAtNight
      ? ", rien entre 22 h et 8 h sauf une faille critique"
      : ", rien entre 22 h et 8 h";
  return `Alertes : ${kinds.join(", ")}${night}`;
}

/** Les cinq réglages lus d'un objet quelconque : un inconnu ou un absent garde sa valeur de départ. */
export function cleanAlerts(values: Partial<Record<string, unknown>>): AlertSettings {
  return Object.fromEntries(
    ALERT_CHOICES.map(({ id }) => [id, typeof values[id] === "boolean" ? values[id] : DEFAULT_ALERTS[id]]),
  ) as AlertSettings;
}

export type SettingsResult = { tone: "ok" | "error"; message: string };

/** Les radars dans l'ordre d'affichage, sans doublon ni inconnu. Rien si aucun n'est valide. */
export function cleanRadars(values: readonly string[]): Radar[] {
  return RADAR_CHOICES.map((choice) => choice.id).filter((id) => values.includes(id));
}
