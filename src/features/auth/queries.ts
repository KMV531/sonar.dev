import "server-only";

import { db } from "@/server/db";

/** Vrai dès que ton compte existe : la page d'inscription se ferme alors. */
export async function accountExists(): Promise<boolean> {
  return (await db.user.count()) > 0;
}
