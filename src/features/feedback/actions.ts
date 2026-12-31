"use server";

import { z } from "zod";

import { getDb } from "@/server/db";
import { type Feedback, setFeedback } from "@/server/feedback/feedback";
import { verifySession } from "@/server/session";

// Les server actions de « Garder » et « Pas pour moi ». Chacune revérifie la session. Pas
// de refresh() : la carte change d'elle-même, et le brief suivant tient compte du retour.

export type FeedbackResult = { tone: "ok" } | { tone: "error"; message: string };

const storyId = z.string().min(1).max(40);
const reason = z.enum(["ALREADY_KNEW", "NOT_INTERESTING", "TOO_TECHNICAL", "MARKETING"]).nullable();

async function save(id: unknown, feedback: Feedback): Promise<FeedbackResult> {
  const user = await verifySession();
  if (!user) return { tone: "error", message: "Ta session a expiré : reconnecte-toi." };
  const parsed = storyId.safeParse(id);
  if (!parsed.success) return { tone: "error", message: "Cette histoire n\u2019existe pas." };
  const found = await setFeedback(getDb(), user.id, parsed.data, feedback, new Date());
  return found ? { tone: "ok" } : { tone: "error", message: "Cette histoire n\u2019existe plus." };
}

/** Garder, ou retirer du carnet : la note et la date restent, pour « Annuler ». */
export async function keepStoryAction(id: string, keep: boolean): Promise<FeedbackResult> {
  return save(id, keep === true ? { status: "KEPT" } : { status: "SEEN" });
}

export async function dismissStoryAction(id: string, why: string | null): Promise<FeedbackResult> {
  const parsed = reason.safeParse(why);
  if (!parsed.success) return { tone: "error", message: "Cette raison n\u2019existe pas." };
  return save(id, { status: "DISMISSED", reason: parsed.data });
}

/** « Annuler » : l'histoire revient comme avant ton retour. */
export async function clearFeedbackAction(id: string): Promise<FeedbackResult> {
  return save(id, null);
}
