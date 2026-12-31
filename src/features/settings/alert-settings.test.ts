// @vitest-environment node
import { describe, expect, test } from "vitest";

import { Prisma } from "@/generated/prisma/browser";

import { ALERT_CHOICES, alertInactiveReason, alertSummary, anyAlertOn, cleanAlerts, DEFAULT_ALERTS } from "./view";

describe("les réglages des alertes (étape 4.3)", () => {
  test("les cinq interrupteurs de la maquette sont des champs de User, avec ses valeurs de départ", () => {
    expect(ALERT_CHOICES.map((choice) => choice.id)).toEqual([
      "alertVulnerability",
      "alertMajorRelease",
      "alertBigNews",
      "quietHours",
      "criticalAtNight",
    ]);
    for (const { id } of ALERT_CHOICES) expect(Object.values(Prisma.UserScalarFieldEnum)).toContain(id);
    // Comme les @default du schéma : les grosses annonces sont coupées au départ.
    expect(DEFAULT_ALERTS).toEqual({
      alertVulnerability: true,
      alertMajorRelease: true,
      alertBigNews: false,
      quietHours: true,
      criticalAtNight: true,
    });
  });

  test("« même la nuit » n'a d'effet qu'avec les failles et les heures calmes", () => {
    expect(alertInactiveReason("criticalAtNight", DEFAULT_ALERTS)).toBeNull();
    expect(alertInactiveReason("criticalAtNight", { ...DEFAULT_ALERTS, quietHours: false })).toMatch(/passe déjà la nuit/);
    expect(alertInactiveReason("criticalAtNight", { ...DEFAULT_ALERTS, alertVulnerability: false })).toMatch(/rien à prévenir/);
    expect(alertInactiveReason("quietHours", { ...DEFAULT_ALERTS, alertVulnerability: false })).toBeNull();
  });

  test("rien ne sonne sans un type d'alerte : les heures calmes seules ne suffisent pas", () => {
    expect(anyAlertOn(DEFAULT_ALERTS)).toBe(true);
    expect(anyAlertOn({ ...DEFAULT_ALERTS, alertVulnerability: false, alertMajorRelease: false })).toBe(false);
    expect(anyAlertOn({ ...DEFAULT_ALERTS, alertVulnerability: false, alertMajorRelease: false, alertBigNews: true })).toBe(true);
  });

  test("ce que /bienvenue envoie est relu : un inconnu est ignoré, un absent garde sa valeur de départ", () => {
    expect(cleanAlerts({ alertBigNews: true, quietHours: "oui", role: "admin" })).toEqual({ ...DEFAULT_ALERTS, alertBigNews: true });
    expect(cleanAlerts({})).toEqual(DEFAULT_ALERTS);
  });

  test("le résumé de « Ton brief est prêt »", () => {
    expect(alertSummary(DEFAULT_ALERTS)).toBe(
      "Alertes : failles et versions majeures de tes sujets, rien entre 22 h et 8 h sauf une faille critique",
    );
    expect(alertSummary({ ...DEFAULT_ALERTS, alertMajorRelease: false, alertBigNews: true, criticalAtNight: false })).toBe(
      "Alertes : failles de tes sujets, grosses annonces de tes radars, rien entre 22 h et 8 h",
    );
    expect(alertSummary({ ...DEFAULT_ALERTS, alertVulnerability: false, quietHours: false })).toBe("Alertes : versions majeures de tes sujets");
    expect(alertSummary({ ...DEFAULT_ALERTS, alertVulnerability: false, alertMajorRelease: false })).toBe(
      "Aucune alerte : sonar attend que tu ouvres ton brief",
    );
  });
});
