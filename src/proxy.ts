import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

// Contrôle rapide, sans base : pas de cookie de session, direction /connexion.
// Ce n'est pas une protection : chaque page, route et server action vérifie la session
// elle-même (src/server/session.ts). Un cookie présent mais expiré passe ici, puis la
// page renvoie vers /connexion.

const publicPaths = new Set(["/connexion", "/inscription", "/mot-de-passe-oublie"]);

export function proxy(request: NextRequest) {
  if (publicPaths.has(request.nextUrl.pathname) || getSessionCookie(request)) {
    return NextResponse.next();
  }
  return NextResponse.redirect(new URL("/connexion", request.url));
}

export const config = {
  // Pas sur /api (les routes répondent 401 elles-mêmes), ni sur les fichiers statiques. Le
  // manifeste et les icônes de la PWA non plus : le navigateur les demande sans cookie.
  matcher: ["/((?!api|_next/static|_next/image|icon.svg|apple-icon.png|icons/|manifest.webmanifest|favicon.ico).*)"],
};
