import { getNotebook } from "@/features/notebook/queries";
import { exportFileName, toMarkdown } from "@/features/notebook/view";
import { verifySession } from "@/server/session";

// Le carnet en Markdown (étape 5.2), téléchargé depuis « Exporter en Markdown ». Le proxy
// laisse passer la requête si le cookie est là ; la session est vérifiée ici.

export async function GET() {
  const user = await verifySession();
  if (!user) return new Response("Ta session a expiré : reconnecte-toi.", { status: 401 });
  const now = new Date();
  const { entries, timeZone } = await getNotebook(user.id, now);
  return new Response(toMarkdown(entries, { now, timeZone }), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${exportFileName(now, timeZone)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
