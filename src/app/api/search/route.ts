import { search } from "@/features/palette/queries";
import { verifySession } from "@/server/session";

// La recherche de la palette ⌘K (étape 5.3) : GET /api/search?q=rust. Le proxy laisse passer
// /api sans regarder le cookie : la session est vérifiée ici. Rien n'est mis en cache, la
// réponse dépend de ton carnet.

export async function GET(request: Request) {
  const user = await verifySession();
  if (!user) return Response.json({ error: "Ta session a expiré : reconnecte-toi." }, { status: 401 });
  const query = new URL(request.url).searchParams.get("q") ?? "";
  return Response.json(await search(user.id, query, new Date()), { headers: { "Cache-Control": "private, no-store" } });
}
