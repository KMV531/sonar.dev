"use server";

import { refresh } from "next/cache";

import { getAppEnv } from "@/env";
import { getDb } from "@/server/db";
import { cleanTopicName, prepareTopic } from "@/server/topics/prepare";
import { createTopic, findFollowedTopic, removeTopic, updateTopicTerms } from "@/server/topics/topics";
import { verifySession } from "@/server/session";

import { addedMessage, splitTerms } from "./view";

// Les server actions de « Tes sujets » (diagramme 6). Chacune revérifie la session : une
// server action se lance par une simple requête POST. Rien n'est lancé en fond : le passage
// suivant de la collecte (toutes les 30 minutes) lit les sources du sujet sur 7 jours.

export type TopicActionResult = { tone: "ok" | "info" | "error"; message: string };

/** Assez pour une vraie veille ; chaque sujet ajoute des requêtes à chaque passage. */
const MAX_TOPICS = 30;

const quoted = (name: string) => `«\u00a0${name}\u00a0»`;
const SESSION_EXPIRED: TopicActionResult = { tone: "error", message: "Ta session a expiré : reconnecte-toi." };

export async function addTopicAction(formData: FormData): Promise<TopicActionResult> {
  const user = await verifySession();
  if (!user) return SESSION_EXPIRED;
  const typed = cleanTopicName(String(formData.get("name") ?? ""));
  if (typed.length < 2) return { tone: "error", message: "Tape le nom d\u2019une techno, d\u2019une stack ou d\u2019un thème." };

  const db = getDb();
  const followed = await findFollowedTopic(db, user.id, typed);
  if (followed) return { tone: "info", message: `${quoted(followed.name)} est déjà dans tes sujets.` };
  if ((await db.topic.count({ where: { userId: user.id } })) >= MAX_TOPICS) {
    return { tone: "error", message: `Tu suis déjà ${MAX_TOPICS} sujets : retires-en un d\u2019abord.` };
  }

  const env = getAppEnv();
  const prepared = await prepareTopic(typed, { apiKey: env.GROQ_API_KEY, githubToken: env.GITHUB_TOKEN });
  // Groq a pu corriger le nom (« langchain » → « LangChain ») : il peut alors exister déjà.
  if (prepared.name !== typed && (await findFollowedTopic(db, user.id, prepared.name))) {
    return { tone: "info", message: `${quoted(prepared.name)} est déjà dans tes sujets.` };
  }
  const created = await createTopic(db, user.id, prepared, new Date());
  if (!created) return { tone: "info", message: `${quoted(prepared.name)} est déjà dans tes sujets.` };
  refresh();
  return { tone: "ok", message: addedMessage(prepared) };
}

export async function removeTopicAction(topicId: string): Promise<TopicActionResult> {
  const user = await verifySession();
  if (!user) return SESSION_EXPIRED;
  const name = await removeTopic(getDb(), user.id, topicId);
  if (!name) return { tone: "error", message: "Ce sujet n\u2019existe plus." };
  refresh();
  return { tone: "ok", message: `${quoted(name)} retiré de tes sujets : ses sources dédiées s\u2019arrêtent.` };
}

export async function updateTopicAction(topicId: string, aliases: string, contextTerms: string): Promise<TopicActionResult> {
  const user = await verifySession();
  if (!user) return SESSION_EXPIRED;
  const updated = await updateTopicTerms(getDb(), user.id, topicId, {
    aliases: splitTerms(aliases),
    contextTerms: splitTerms(contextTerms),
  });
  if (!updated) return { tone: "error", message: "Il faut au moins un alias de 2 à 40 caractères." };
  refresh();
  return {
    tone: "ok",
    message: `${quoted(updated.name)} enregistré. Les liens avec les histoires de la semaine suivent au prochain passage.`,
  };
}
