import "server-only";

import { getDb } from "@/server/db";

import type { AlertSettings } from "./view";

// Tes réglages d'alertes, pour Réglages.
export async function getAlertSettings(userId: string): Promise<AlertSettings> {
  return getDb().user.findUniqueOrThrow({
    where: { id: userId },
    select: { alertVulnerability: true, alertMajorRelease: true, alertBigNews: true, quietHours: true, criticalAtNight: true },
  });
}
