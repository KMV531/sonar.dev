import "server-only";

import { getDb } from "@/server/db";

/** Vrai dès que ton compte existe : la page d'inscription se ferme alors. */
export async function accountExists(): Promise<boolean> {
  return (await getDb().user.count()) > 0;
}
