"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { getAppEnv } from "@/env";
import { getBrief } from "@/features/brief/queries";
import { cleanAlerts, cleanRadars, RADAR_CHOICES, SIZE_CHOICES } from "@/features/settings/view";
import type { BriefSize } from "@/generated/prisma/enums";
import { getDb } from "@/server/db";
import { verifySession } from "@/server/session";
import { topicSources } from "@/server/topics/sources";
import { setTopics } from "@/server/topics/topics";

import type { OnboardingResult } from "./view";

// La fin du premier lancement : tes radars, tes sujets, la taille du brief et tes alertes,
// enregistrés d'un coup. Les sujets du catalogue sont prêts tout de suite ; un sujet inconnu passe par
// Groq, comme dans Réglages. Le passage suivant de la collecte lit leurs sources sur 7 jours.

const inputSchema = z.object({
  radars: z.array(z.string()).max(3),
  topics: z.array(z.string().max(60)).max(40),
  briefSize: z.string(),
  alerts: z.record(z.string(), z.boolean()),
});

const quoted = (name: string) => `«\u00a0${name}\u00a0»`;

export async function completeOnboardingAction(input: z.infer<typeof inputSchema>): Promise<OnboardingResult> {
  const user = await verifySession();
  if (!user) return { tone: "error", message: "Ta session a expiré : reconnecte-toi." };
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { tone: "error", message: "Ces choix sont illisibles : recharge la page." };
  const radars = cleanRadars(parsed.data.radars);
  if (radars.length === 0) return { tone: "error", message: "Garde au moins un radar." };
  const size = SIZE_CHOICES.find((choice) => choice.id === parsed.data.briefSize);
  if (!size) return { tone: "error", message: "Choisis la taille de ton brief." };

  const db = getDb();
  const env = getAppEnv();
  const now = new Date();
  const { added, skipped } = await setTopics(db, user.id, parsed.data.topics, {
    apiKey: env.GROQ_API_KEY,
    githubToken: env.GITHUB_TOKEN,
    now,
  });
  const current = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { onboardedAt: true } });
  const settings = { radars, briefSize: size.id as BriefSize };
  await db.user.update({
    where: { id: user.id },
    data: { ...settings, ...cleanAlerts(parsed.data.alerts), onboardedAt: current.onboardedAt ?? now },
  });

  const topics = await db.topic.findMany({
    where: { userId: user.id, preparedAt: { not: null } },
    select: { id: true, name: true, radar: true, aliases: true, repo: true, packages: true, feed: true },
    orderBy: { name: "asc" },
  });
  const brief = await getBrief({ userId: user.id, settings, period: "today", catchUpSince: null, radar: null, showAll: false, now });

  const notes = [
    ...added
      .filter((topic) => topic.via !== "catalog")
      .map((topic) =>
        topic.via === "groq"
          ? `${quoted(topic.name)} préparé par l\u2019IA${topic.repo || topic.packages.length > 0 ? ", avec ses versions et ses failles" : ", pour les actus"}.`
          : `${quoted(topic.name)} gardé avec son seul nom : tu pourras compléter ses alias dans Réglages.`,
      ),
    ...(skipped.length > 0 ? [`Pas encore ajoutés (5 sujets inconnus à la fois) : ${skipped.join(", ")}. Ajoute-les depuis Réglages.`] : []),
  ];
  refresh();
  return {
    tone: "ok",
    radars: RADAR_CHOICES.filter((choice) => radars.includes(choice.id)).map((choice) => choice.label),
    topics: topics.map((topic) => topic.name),
    notes,
    dedicatedSources: topics.reduce((sum, topic) => sum + topicSources(topic).length, 0),
    brief: { total: brief.total, topics: brief.topicsCount },
  };
}
