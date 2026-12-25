"use client";

import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

/**
 * Prolonge la session à chaque visite. Les pages lisent la session sans la réécrire
 * (un Server Component ne peut pas poser de cookie) : cet appel à /api/auth/get-session
 * le fait, au plus une fois par jour côté Better Auth.
 */
export function SessionRefresh() {
  useEffect(() => {
    void authClient.getSession();
  }, []);
  return null;
}

export function SignOutButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <Button
      variant="ghost"
      className="h-10"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          await authClient.signOut();
          router.replace("/connexion");
          router.refresh();
        })
      }
    >
      {pending ? "Déconnexion…" : "Se déconnecter"}
    </Button>
  );
}
