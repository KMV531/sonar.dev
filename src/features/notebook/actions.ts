"use server";

import { z } from "zod";

import { getDb } from "@/server/db";
import { verifySession } from "@/server/session";

import { cleanNote } from "./view";

// La note d'une histoire gardée (Carnet). Revérifie la session ; seule une histoire de ton
// carnet peut avoir une note.

export type NoteResult = { tone: "ok"; note: string | null } | { tone: "error"; message: string };

const input = z.object({ storyId: z.string().min(1).max(40), note: z.string().max(5000) });

export async function saveNoteAction(storyId: string, note: string): Promise<NoteResult> {
  const user = await verifySession();
  if (!user) return { tone: "error", message: "Ta session a expiré : reconnecte-toi." };
  const parsed = input.safeParse({ storyId, note });
  if (!parsed.success) return { tone: "error", message: "Cette note est illisible." };
  const clean = cleanNote(parsed.data.note);
  const { count } = await getDb().userStory.updateMany({
    where: { userId: user.id, storyId: parsed.data.storyId, status: "KEPT" },
    data: { note: clean },
  });
  return count > 0 ? { tone: "ok", note: clean } : { tone: "error", message: "Cette histoire n\u2019est plus dans ton carnet." };
}
