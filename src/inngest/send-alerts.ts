import { getAppEnv } from "@/env";
import { vapidFrom } from "@/server/alerts/push";
import { sendAlerts } from "@/server/alerts/send";
import { getDb } from "@/server/db";

import { inngest } from "./client";

// Les alertes (diagramme 5, étape 4.2) : une notification sur tes appareils quand une
// faille ou une version majeure touche un de tes sujets. Lancée par rank-items après les
// cartes, pour que la notification reprenne la carte en français ; ou à la main depuis
// Inngest (bouton « Invoke »).
export const sendAlertsFunction = inngest.createFunction(
  {
    id: "send-alerts",
    name: "Alertes",
    // Une à la fois : deux envois en même temps enverraient deux fois la même alerte.
    concurrency: 1,
    // Une alerte n'est notée qu'une fois livrée : un nouvel essai ne la renvoie pas, sauf
    // si la base lâche entre l'envoi et la note.
    retries: 1,
    timeouts: { finish: "2m" },
  },
  async ({ step, logger }) => {
    const alerts = await step.run("send", () => sendAlerts(getDb(), { now: new Date(), vapid: vapidFrom(getAppEnv()) }));
    for (const error of alerts.errors) logger.warn(`Push en échec : ${error}`);
    logger.info("Alertes", { ...alerts, errors: alerts.errors.length });
    return alerts;
  },
);
